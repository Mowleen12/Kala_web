# Admin Portal Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An admin area at `?portal=admin` in the existing app, backed by a separate admin Supabase project, that can list/create/update/delete portal `profiles`, `opportunities`, and `applications` through a gated Edge Function, with an audit trail.

**Architecture:** Admin browser → admin-project JWT → `portal-gateway` Edge Function (admin project, `verify_jwt` on) → service-role REST calls to the untouched portal project. Admin-only data (`admin_audit_log`) lives in the admin project DB.

**Tech Stack:** React 19 + Vite + Tailwind 4, `@supabase/supabase-js` (2 clients), Supabase Edge Functions (Deno), node:test via `tsx`.

**Spec:** `docs/superpowers/specs/2026-12-21-admin-portal-design.md`

## Global Constraints

- Portal project schema/RLS: **zero changes** — service role only.
- No privileged keys in the browser; only `VITE_ADMIN_SUPABASE_URL` / `VITE_ADMIN_SUPABASE_ANON_KEY` (publishable).
- Gateway accepts only whitelisted entities/columns/actions; `audit_log` is list-only.
- Audit row written on every successful mutation.
- `npm run lint` (tsc) and `npm run test` must pass after every task; commit after each task.
- Follow existing code style: named exports, Tailwind utility classes, `#FAF8F5` / `#E45826` brand tokens, lucide-react icons.

## File Structure

| File | Responsibility |
|---|---|
| Create `supabase/admin-schema.sql` | Admin DB: `admin_audit_log` + RLS |
| Create `supabase/functions/portal-gateway/core.ts` | Entity/column/action whitelist + request parsing (Deno-free, unit-tested) |
| Create `supabase/functions/portal-gateway/index.ts` | `Deno.serve` handler: claim extraction, portal REST calls, audit writes |
| Create `src/lib/adminSupabase.ts` | Second Supabase client (admin project) + sign-out |
| Create `src/lib/adminGateway.ts` | Typed `invoke` wrapper + pure helpers |
| Test `src/lib/adminGateway.test.ts` | node:test for contract + wrapper |
| Create `src/admin/AdminApp.tsx` | Auth state machine: boot → sign-in → shell |
| Create `src/admin/AdminSignIn.tsx` | Email/password form (admin project) |
| Create `src/admin/AdminShell.tsx` | Sidebar nav + view switch + sign-out |
| Create `src/admin/ProfilesView.tsx` | Profiles CRUD screen |
| Create `src/admin/OpportunitiesView.tsx` | Opportunities CRUD screen |
| Create `src/admin/ApplicationsView.tsx` | Applications CRUD screen |
| Create `src/admin/AuditLogView.tsx` | Read-only audit list |
| Modify `src/App.tsx` (before `if (!authReady)`, ~line 1105) | `?portal=admin` early return to `<AdminApp/>` |
| Modify `.env.example`, `README.md` | New env vars + admin runbook |

---

### Task 1: Admin DB schema

**Files:** Create: `supabase/admin-schema.sql`

- [ ] **Step 1:** Write the schema (idempotent, paste-into-SQL-editor style — matches `supabase/schema.sql`):

```sql
-- Admin project only. Run in the ADMIN Supabase project's SQL editor.
-- Idempotent: safe to re-run.

create extension if not exists "pgcrypto";

create table if not exists public.admin_audit_log (
  id          uuid primary key default gen_random_uuid(),
  admin_id    uuid not null,
  admin_email text,
  entity      text not null check (entity in ('profiles','opportunities','applications')),
  action      text not null check (action in ('create','update','delete')),
  entity_id   text,
  detail      jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);

create index if not exists admin_audit_log_created_idx
  on public.admin_audit_log (created_at desc);

-- RLS on with NO policies: anon/authenticated are fully blocked;
-- only the gateway's service_role (bypassrls) can read/write.
alter table public.admin_audit_log enable row level security;
```

- [ ] **Step 2:** Verify: file parses as SQL (review); re-run semantics are idempotent by construction (`if not exists`, `create index if not exists`).
- [ ] **Step 3:** Commit: `feat(admin): admin audit log schema for separate admin database`

---

### Task 2: Gateway contract core (TDD — security boundary)

**Files:**
- Create: `supabase/functions/portal-gateway/core.ts`
- Test: `src/lib/adminGateway.test.ts`

**Interfaces:**
- Produces: `Entity`, `Action`, `GatewayRequest`, `ENTITY_COLUMNS`, `parseGatewayRequest(body: unknown)`, `isActionAllowed(entity, action)` — consumed by Task 3 `index.ts` and Task 4 wrapper.

- [ ] **Step 1: Write the failing test** (`src/lib/adminGateway.test.ts`):

```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseGatewayRequest,
  isActionAllowed,
  ENTITY_COLUMNS,
} from '../../supabase/functions/portal-gateway/core';

test('parse accepts a valid list request', () => {
  const r = parseGatewayRequest({ entity: 'profiles', action: 'list', search: 'ada', page: 2 });
  assert.equal(r.ok, true);
  if (r.ok) {
    assert.equal(r.request.entity, 'profiles');
    assert.equal(r.request.page, 2);
  }
});

test('parse rejects unknown entity and unknown action', () => {
  assert.equal(parseGatewayRequest({ entity: 'secrets', action: 'list' }).ok, false);
  assert.equal(parseGatewayRequest({ entity: 'profiles', action: 'drop' }).ok, false);
});

test('audit_log is list-only', () => {
  assert.equal(isActionAllowed('audit_log', 'list'), true);
  assert.equal(isActionAllowed('audit_log', 'delete'), false);
});

test('writable columns exclude ids, counts and timestamps', () => {
  assert.ok(!ENTITY_COLUMNS.opportunities.writable.includes('applicant_count'));
  assert.ok(!ENTITY_COLUMNS.opportunities.writable.includes('id'));
  assert.ok(!ENTITY_COLUMNS.applications.writable.includes('created_at'));
  assert.ok(ENTITY_COLUMNS.profiles.writable.includes('display_name'));
});

test('parse clamps pagination and drops unfilterable filters', () => {
  const r = parseGatewayRequest({
    entity: 'opportunities',
    action: 'list',
    page: -5,
    pageSize: 99999,
    filters: { status: 'active', hacker: '1' },
  });
  assert.equal(r.ok, true);
  if (r.ok) {
    assert.equal(r.request.page, 1);
    assert.equal(r.request.pageSize, 100);
    assert.deepEqual(r.request.filters, { status: 'active' });
  }
});

test('parse keeps only writable payload fields plus create pass-throughs', () => {
  const r = parseGatewayRequest({
    entity: 'profiles',
    action: 'create',
    payload: { email: 'a@b.c', password: 'secret1', full_name: 'A', role: 'artist', id: 'nope' },
  });
  assert.equal(r.ok, true);
  if (r.ok) {
    assert.equal(r.request.payload?.email, 'a@b.c');
    assert.equal(r.request.payload?.password, 'secret1');
    assert.equal(r.request.payload?.role, 'artist');
    assert.ok(!('id' in (r.request.payload ?? {})));
  }
});
```

- [ ] **Step 2: Run to verify failure**

Run: `npm test`
Expected: FAIL — cannot resolve `../../supabase/functions/portal-gateway/core`

- [ ] **Step 3: Write `supabase/functions/portal-gateway/core.ts`:**

```ts
// Shared contract between the browser admin client and the Edge handler.
// Imported by index.ts (Deno) and by node:test — keep it Deno-free.

export type Entity = 'profiles' | 'opportunities' | 'applications' | 'audit_log';
export type Action = 'list' | 'get' | 'create' | 'update' | 'delete';

export interface GatewayRequest {
  entity: Entity;
  action: Action;
  id?: string;
  search?: string;
  filters?: Record<string, string | number | boolean>;
  page?: number;      // 1-based
  pageSize?: number;  // max 100
  payload?: Record<string, unknown>;
}

interface EntityColumns {
  readable: string[];
  writable: string[];
  searchable: string[];
  filterable: string[];
}

export const ENTITY_COLUMNS: Record<Entity, EntityColumns> = {
  profiles: {
    readable: ['id', 'role', 'display_name', 'avatar_url', 'updated_at'],
    writable: ['role', 'display_name', 'avatar_url'],
    searchable: ['display_name', 'role'],
    filterable: ['role'],
  },
  opportunities: {
    readable: [
      'id', 'organiser_id', 'organiser_name', 'organiser_avatar', 'title',
      'category', 'description', 'requirements', 'location', 'venue', 'city',
      'date_range', 'deadline', 'compensation', 'image_url', 'status',
      'featured', 'applicant_count', 'organiser_type', 'college_name',
      'fest_name', 'college_only', 'call_type', 'created_at', 'updated_at',
    ],
    writable: [
      'organiser_id', 'title', 'category', 'description', 'requirements',
      'location', 'venue', 'city', 'date_range', 'deadline', 'compensation',
      'image_url', 'status', 'featured', 'organiser_type', 'college_name',
      'fest_name', 'college_only', 'call_type',
    ],
    searchable: ['title', 'category', 'city'],
    filterable: ['status', 'category', 'call_type'],
  },
  applications: {
    readable: [
      'id', 'opportunity_id', 'applicant_id', 'applicant_name',
      'applicant_avatar', 'applicant_role', 'applicant_city', 'applicant_college',
      'skills', 'experience_years', 'statement', 'portfolio_url', 'reel_url',
      'file_name', 'media_attachments', 'status', 'rating', 'created_at',
      'updated_at',
    ],
    writable: [
      'opportunity_id', 'applicant_id', 'skills', 'experience_years',
      'statement', 'portfolio_url', 'reel_url', 'status', 'rating',
    ],
    searchable: ['applicant_name', 'skills'],
    filterable: ['status'],
  },
  audit_log: {
    readable: ['id', 'admin_id', 'admin_email', 'entity', 'action', 'entity_id', 'detail', 'created_at'],
    writable: [],
    searchable: ['admin_email', 'entity_id'],
    filterable: ['entity', 'action'],
  },
};

const ENTITIES = new Set<Entity>(['profiles', 'opportunities', 'applications', 'audit_log']);
const ACTIONS = new Set<Action>(['list', 'get', 'create', 'update', 'delete']);

export function isActionAllowed(entity: Entity, action: Action): boolean {
  if (!ACTIONS.has(action)) return false;
  if (entity === 'audit_log') return action === 'list';
  return true;
}

export function parseGatewayRequest(
  body: unknown
): { ok: true; request: GatewayRequest } | { ok: false; error: string } {
  if (typeof body !== 'object' || body === null) {
    return { ok: false, error: 'Request body must be an object.' };
  }
  const b = body as Record<string, unknown>;
  const entity = b.entity as Entity;
  const action = b.action as Action;
  if (!ENTITIES.has(entity)) return { ok: false, error: 'Unknown entity.' };
  if (!isActionAllowed(entity, action)) {
    return { ok: false, error: `Action not allowed for ${entity}.` };
  }
  if ((action === 'get' || action === 'update' || action === 'delete') && typeof b.id !== 'string') {
    return { ok: false, error: 'id is required for this action.' };
  }
  if ((action === 'create' || action === 'update') &&
      (typeof b.payload !== 'object' || b.payload === null)) {
    return { ok: false, error: 'payload is required for this action.' };
  }

  const cols = ENTITY_COLUMNS[entity];
  const request: GatewayRequest = {
    entity,
    action,
    page: typeof b.page === 'number' && b.page >= 1 ? Math.floor(b.page) : 1,
    pageSize:
      typeof b.pageSize === 'number' && b.pageSize >= 1
        ? Math.min(Math.floor(b.pageSize), 100)
        : 25,
  };
  if (typeof b.id === 'string') request.id = b.id;
  if (typeof b.search === 'string' && b.search.trim()) request.search = b.search.trim();

  if (typeof b.filters === 'object' && b.filters !== null) {
    const filters: Record<string, string | number | boolean> = {};
    for (const [k, v] of Object.entries(b.filters as Record<string, unknown>)) {
      if (cols.filterable.includes(k) &&
          (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean')) {
        filters[k] = v;
      }
    }
    if (Object.keys(filters).length) request.filters = filters;
  }

  if (action === 'create' || action === 'update') {
    const raw = b.payload as Record<string, unknown>;
    const payload: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(raw)) {
      if (cols.writable.includes(k)) payload[k] = v;
    }
    // Create-only pass-throughs that are not plain table columns.
    if (action === 'create' && entity === 'profiles') {
      for (const k of ['email', 'password', 'full_name'] as const) {
        if (typeof raw[k] === 'string') payload[k] = raw[k];
      }
    }
    if (action === 'create' && entity === 'opportunities' && typeof raw.organiser_id === 'string') {
      payload.organiser_id = raw.organiser_id;
    }
    if (action === 'create' && entity === 'applications') {
      if (typeof raw.applicant_id === 'string') payload.applicant_id = raw.applicant_id;
      if (typeof raw.opportunity_id === 'string') payload.opportunity_id = raw.opportunity_id;
    }
    if (Object.keys(payload).length === 0) {
      return { ok: false, error: 'No valid fields in payload.' };
    }
    request.payload = payload;
  }

  return { ok: true, request };
}
```

- [ ] **Step 4: Run test to verify pass**

Run: `npm test`
Expected: all tests PASS (including pre-existing tests)

- [ ] **Step 5: Commit** — `feat(admin): gateway contract core with entity/column whitelists`

---

### Task 3: Edge Function handler

**Files:** Create: `supabase/functions/portal-gateway/index.ts`
**Interfaces:**
- Consumes: `parseGatewayRequest`, `ENTITY_COLUMNS` from `./core.ts`
- Produces: `POST /functions/v1/portal-gateway` → `{ rows?, row?, count?, error? }` (always HTTP 200 except 405/500/401; client checks `error`)

- [ ] **Step 1:** Write the handler:

```ts
import { createClient, jwtDecode } from 'npm:@supabase/supabase-js@2';
import { parseGatewayRequest, ENTITY_COLUMNS, type GatewayRequest } from './core.ts';

const portalUrl = Deno.env.get('PORTAL_SUPABASE_URL') ?? '';
const portalServiceKey = Deno.env.get('PORTAL_SERVICE_ROLE_KEY') ?? '';
const adminServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const adminUrl = Deno.env.get('SUPABASE_URL') ?? '';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'Method not allowed.' }, 405);
  if (!portalUrl || !portalServiceKey || !adminServiceKey || !adminUrl) {
    return json({ error: 'Gateway secrets are not configured.' }, 500);
  }

  // verify_jwt (platform) already proved this is an admin-project session;
  // decode the same token only for audit identity.
  let adminId = 'unknown';
  let adminEmail: string | undefined;
  try {
    const auth = req.headers.get('Authorization') ?? '';
    const claims = jwtDecode(auth.replace(/^Bearer\s+/i, ''));
    adminId = (claims as Record<string, unknown>).sub as string ?? 'unknown';
    adminEmail = (claims as Record<string, unknown>).email as string | undefined;
  } catch {
    return json({ error: 'Invalid session.' }, 401);
  }

  let parsed;
  try {
    parsed = parseGatewayRequest(await req.json());
  } catch {
    return json({ error: 'Invalid JSON body.' });
  }
  if (!parsed.ok) return json({ error: parsed.error });
  const request = parsed.request;

  const portal = createClient(portalUrl, portalServiceKey, { auth: { persistSession: false } });
  const admin = createClient(adminUrl, adminServiceKey, { auth: { persistSession: false } });

  try {
    const result = await handle(portal, admin, request);
    if (result.error) return json({ error: result.error });

    if (request.action === 'create' || request.action === 'update' || request.action === 'delete') {
      await admin.from('admin_audit_log').insert({
        admin_id: adminId,
        admin_email: adminEmail,
        entity: request.entity,
        action: request.action,
        entity_id: request.id ?? (result.row?.id as string | undefined) ?? null,
        detail: { payload: request.payload ?? {}, result: result.row ?? null },
      });
    }

    return json(result);
  } catch (err) {
    console.error('[portal-gateway]', err);
    return json({ error: 'Gateway request failed.' });
  }
});

type HandlerResult = {
  rows?: Record<string, unknown>[];
  row?: Record<string, unknown> | null;
  count?: number | null;
  error?: string;
};

async function handle(
  portal: ReturnType<typeof createClient>,
  admin: ReturnType<typeof createClient>,
  req: GatewayRequest
): Promise<HandlerResult> {
  const cols = ENTITY_COLUMNS[req.entity];
  // audit rows live in the ADMIN project; everything else in the portal project.
  const db = req.entity === 'audit_log' ? admin : portal;
  const table = req.entity === 'audit_log' ? 'admin_audit_log' : req.entity;

  if (req.action === 'list') {
    // profiles has no created_at — order by updated_at there.
    const orderCol = req.entity === 'profiles' ? 'updated_at' : 'created_at';
    const from = ((req.page ?? 1) - 1) * (req.pageSize ?? 25);
    let q = db
      .from(table)
      .select(cols.readable.join(','), { count: 'exact' })
      .range(from, from + (req.pageSize ?? 25) - 1)
      .order(orderCol, { ascending: false });

    if (req.search && cols.searchable.length) {
      const term = req.search.replace(/[%_,()]/g, '');
      q = q.or(cols.searchable.map((c) => `${c}.ilike.%${term}%`).join(','));
    }
    for (const [k, v] of Object.entries(req.filters ?? {})) q = q.eq(k, v);

    const { data, error, count } = await q;
    if (error) return { error: error.message };
    return { rows: data ?? [], count };
  }

  if (req.action === 'get') {
    const { data, error } = await db
      .from(table)
      .select(cols.readable.join(','))
      .eq('id', req.id!)
      .maybeSingle();
    if (error) return { error: error.message };
    if (!data) return { error: 'Not found.' };
    return { row: data };
  }

  if (req.action === 'update') {
    const { data, error } = await db
      .from(table)
      .update({ ...req.payload, updated_at: new Date().toISOString() })
      .eq('id', req.id!)
      .select(cols.readable.join(','));
    if (error) return { error: error.message };
    if (!data?.length) return { error: 'Not found.' };
    return { row: data[0] };
  }

  if (req.action === 'delete') {
    if (req.entity === 'profiles') {
      // FKs cascade from auth.users — this is the only correct delete path.
      const { error } = await portal.auth.admin.deleteUser(req.id!);
      if (error) return { error: error.message };
      return { row: { id: req.id } };
    }
    const { data, error } = await db.from(table).delete().eq('id', req.id!).select('id');
    if (error) return { error: error.message };
    if (!data?.length) return { error: 'Not found.' };
    return { row: data[0] };
  }

  // ---- create ----
  if (req.entity === 'profiles') {
    const p = req.payload!;
    const { data, error } = await portal.auth.admin.createUser({
      email: String(p.email),
      password: String(p.password),
      email_confirm: true,
      user_metadata: {
        full_name: String(p.full_name ?? ''),
        role: String(p.role ?? 'artist'),
      },
    });
    if (error) return { error: error.message };
    const { data: profile, error: pErr } = await portal
      .from('profiles')
      .upsert(
        {
          id: data.user.id,
          role: String(p.role ?? 'artist'),
          display_name: String(p.full_name ?? ''),
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'id' }
      )
      .select();
    if (pErr) return { error: pErr.message };
    return { row: profile?.[0] ?? { id: data.user.id } };
  }

  if (req.entity === 'opportunities') {
    const p = { ...req.payload! };
    // NOT NULL columns with safe defaults (schema backfills legacy rows the same way).
    p.venue = p.venue ?? '';
    p.city = p.city ?? '';
    p.date_range = p.date_range ?? '';
    p.description = p.description ?? '';
    p.image_url = p.image_url ||
      'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=700&q=80';
    const { data: org } = await portal
      .from('profiles')
      .select('display_name, avatar_url')
      .eq('id', String(p.organiser_id))
      .maybeSingle();
    p.organiser_name = org?.display_name ?? null;
    p.organiser_avatar = org?.avatar_url ?? null;
    const { data, error } = await portal.from('opportunities').insert(p).select();
    if (error) return { error: error.message };
    return { row: data?.[0] };
  }

  if (req.entity === 'applications') {
    const p = { ...req.payload! };
    const { data: applicant } = await portal
      .from('profiles')
      .select('display_name, avatar_url, role')
      .eq('id', String(p.applicant_id))
      .maybeSingle();
    if (!applicant) return { error: 'Applicant profile not found.' };
    p.applicant_name = applicant.display_name ?? 'Unknown';
    p.applicant_avatar = applicant.avatar_url ?? null;
    p.applicant_role = applicant.role ?? null;
    p.media_attachments = p.media_attachments ?? { photographs: [], videos: [], scripts: [] };
    const { data, error } = await portal.from('applications').insert(p).select();
    if (error) return { error: error.message };
    return { row: data?.[0] };
  }

  return { error: 'Unhandled request.' };
}
```

Notes:
- `verify-jwt` is on by default at deploy; unauthenticated requests never reach the handler.
- Deploy-time validation happens in Task 10 (local `tsc` does not cover Deno files).

- [ ] **Step 2:** `npm run lint` → PASS (confirms nothing else broke)
- [ ] **Step 3: Commit** — `feat(admin): portal-gateway edge function with audit logging`

---

### Task 4: Admin client + gateway wrapper (TDD)

**Files:**
- Create: `src/lib/adminSupabase.ts`
- Create: `src/lib/adminGateway.ts`
- Test: `src/lib/adminGateway.test.ts` (append to Task 2's file)

**Interfaces:**
- Produces: `adminSupabase`, `isAdminSupabaseConfigured`, `adminSignOut()`; `buildInvokeBody`, `gatewayErrorFrom`, `gatewayList`, `gatewayGet`, `gatewayCreate`, `gatewayUpdate`, `gatewayDelete` — consumed by all `src/admin/*` views.

- [ ] **Step 1: Add failing wrapper tests** (append to `src/lib/adminGateway.test.ts`):

```ts
import { buildInvokeBody, gatewayErrorFrom } from './adminGateway';

test('buildInvokeBody maps list options to the gateway contract', () => {
  const body = buildInvokeBody('opportunities', 'list', {
    search: 'stage',
    filters: { status: 'active' },
    page: 2,
    pageSize: 50,
  });
  assert.deepEqual(body, {
    entity: 'opportunities',
    action: 'list',
    search: 'stage',
    filters: { status: 'active' },
    page: 2,
    pageSize: 50,
  });
});

test('buildInvokeBody omits undefined option keys', () => {
  const body = buildInvokeBody('profiles', 'delete', { id: 'p1' });
  assert.deepEqual(body, { entity: 'profiles', action: 'delete', id: 'p1' });
});

test('gatewayErrorFrom prefers the gateway error field', () => {
  assert.equal(gatewayErrorFrom({ error: 'Not found.' }), 'Not found.');
  assert.equal(gatewayErrorFrom(null, 'network down'), 'network down');
  assert.equal(gatewayErrorFrom(null, null), 'Something went wrong.');
});
```

- [ ] **Step 2: Run to verify failure** — `npm test` → FAIL (`buildInvokeBody` not exported)

- [ ] **Step 3: Write `src/lib/adminSupabase.ts`:**

```ts
import { createClient, SupabaseClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_ADMIN_SUPABASE_URL || '';
const anonKey = import.meta.env.VITE_ADMIN_SUPABASE_ANON_KEY || '';

export const isAdminSupabaseConfigured: boolean = Boolean(
  url && anonKey && !url.includes('placeholder') && url.startsWith('http')
);

let instance: SupabaseClient | null = null;
if (isAdminSupabaseConfigured) {
  instance = createClient(url, anonKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
  });
}

export const adminSupabase = instance;

export async function adminSignOut(): Promise<void> {
  if (instance) {
    try {
      await instance.auth.signOut();
    } catch {
      // signing out of a dead session is still a signed-out session
    }
  }
}
```

- [ ] **Step 4: Write `src/lib/adminGateway.ts`:**

```ts
import { adminSupabase } from './adminSupabase';

export type GatewayEntity = 'profiles' | 'opportunities' | 'applications' | 'audit_log';
export type GatewayAction = 'list' | 'get' | 'create' | 'update' | 'delete';

export interface ListOptions {
  search?: string;
  filters?: Record<string, string | number | boolean>;
  page?: number;
  pageSize?: number;
}

export function buildInvokeBody(
  entity: GatewayEntity,
  action: GatewayAction,
  opts: { id?: string; payload?: Record<string, unknown> } & ListOptions = {}
): Record<string, unknown> {
  const body: Record<string, unknown> = { entity, action };
  if (opts.id) body.id = opts.id;
  if (opts.search) body.search = opts.search;
  if (opts.filters && Object.keys(opts.filters).length) body.filters = opts.filters;
  if (opts.page) body.page = opts.page;
  if (opts.pageSize) body.pageSize = opts.pageSize;
  if (opts.payload) body.payload = opts.payload;
  return body;
}

export function gatewayErrorFrom(payload: unknown, fallback?: string | null): string {
  if (payload && typeof payload === 'object' &&
      typeof (payload as { error?: unknown }).error === 'string') {
    return (payload as { error: string }).error;
  }
  return fallback || 'Something went wrong.';
}

async function invoke(
  entity: GatewayEntity,
  action: GatewayAction,
  opts: { id?: string; payload?: Record<string, unknown> } & ListOptions = {}
): Promise<{ data: Record<string, unknown> | null; error: string | null }> {
  if (!adminSupabase) return { data: null, error: 'Admin database is not configured.' };
  const { data, error } = await adminSupabase.functions.invoke('portal-gateway', {
    body: buildInvokeBody(entity, action, opts),
  });
  if (error) return { data: null, error: gatewayErrorFrom(null, error.message) };
  if (data && typeof data === 'object' && typeof (data as { error?: string }).error === 'string') {
    return { data: null, error: (data as { error: string }).error };
  }
  return { data: data as Record<string, unknown>, error: null };
}

export async function gatewayList<T = Record<string, unknown>>(
  entity: GatewayEntity,
  opts: ListOptions = {}
): Promise<{ rows: T[]; count: number; error: string | null }> {
  const { data, error } = await invoke(entity, 'list', opts);
  return {
    rows: (data?.rows as T[]) ?? [],
    count: (data?.count as number) ?? 0,
    error,
  };
}

export async function gatewayGet<T = Record<string, unknown>>(
  entity: GatewayEntity,
  id: string
): Promise<{ row: T | null; error: string | null }> {
  const { data, error } = await invoke(entity, 'get', { id });
  return { row: (data?.row as T) ?? null, error };
}

export async function gatewayCreate<T = Record<string, unknown>>(
  entity: GatewayEntity,
  payload: Record<string, unknown>
): Promise<{ row: T | null; error: string | null }> {
  const { data, error } = await invoke(entity, 'create', { payload });
  return { row: (data?.row as T) ?? null, error };
}

export async function gatewayUpdate<T = Record<string, unknown>>(
  entity: GatewayEntity,
  id: string,
  payload: Record<string, unknown>
): Promise<{ row: T | null; error: string | null }> {
  const { data, error } = await invoke(entity, 'update', { id, payload });
  return { row: (data?.row as T) ?? null, error };
}

export async function gatewayDelete(
  entity: GatewayEntity,
  id: string
): Promise<{ error: string | null }> {
  const { error } = await invoke(entity, 'delete', { id });
  return { error };
}
```

- [ ] **Step 5: Run tests** — `npm test` → PASS
- [ ] **Step 6: Commit** — `feat(admin): admin supabase client and gateway wrapper`

---

### Task 5: Admin app shell + sign-in

**Files:**
- Create: `src/admin/AdminApp.tsx`, `src/admin/AdminSignIn.tsx`, `src/admin/AdminShell.tsx`

**Interfaces:**
- Consumes: `adminSupabase`, `isAdminSupabaseConfigured`, `adminSignOut` (Task 4), `authErrorMessage` from `../lib/supabase` (pure string mapper — safe to reuse).
- Produces: `<AdminApp />` mounted by Task 9.

- [ ] **Step 1: `src/admin/AdminSignIn.tsx`:**

```tsx
import React, { useState } from 'react';
import { Lock } from 'lucide-react';
import { adminSupabase } from '../lib/adminSupabase';
import { authErrorMessage } from '../lib/supabase';

export function AdminSignIn({ onSuccess }: { onSuccess: () => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminSupabase) {
      setError('Admin database is not configured.');
      return;
    }
    setBusy(true);
    setError(null);
    const { error: err } = await adminSupabase.auth.signInWithPassword({ email, password });
    setBusy(false);
    if (err) setError(authErrorMessage(err.message));
    else onSuccess();
  };

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-zinc-900 flex items-center justify-center px-4">
      <form
        onSubmit={submit}
        className="w-full max-w-sm bg-white rounded-2xl border border-zinc-200 p-8 shadow-sm flex flex-col gap-4"
      >
        <div className="flex flex-col items-center gap-1 mb-2">
          <Lock className="w-5 h-5 text-[#E45826]" />
          <div className="text-2xl font-serif tracking-[0.3em]">KALĀ</div>
          <div className="text-[10px] uppercase tracking-[0.35em] text-zinc-500">Admin</div>
        </div>
        <input
          type="email"
          required
          placeholder="Admin email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="rounded-xl border border-zinc-200 px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#E45826]/40"
        />
        <input
          type="password"
          required
          placeholder="Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="rounded-xl border border-zinc-200 px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#E45826]/40"
        />
        {error && <div className="text-xs text-red-600">{error}</div>}
        <button
          type="submit"
          disabled={busy}
          className="rounded-xl bg-[#E45826] text-white py-3 text-sm font-medium hover:bg-[#d04d1f] disabled:opacity-60"
        >
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
    </div>
  );
}
```

- [ ] **Step 2: `src/admin/AdminShell.tsx`** — owns the active tab; renders the active view via `renderView`:

```tsx
import React, { useState } from 'react';
import { Users, Megaphone, FileText, History, LogOut } from 'lucide-react';

export type AdminTab = 'profiles' | 'opportunities' | 'applications' | 'audit';

const TABS: { id: AdminTab; label: string; icon: React.ElementType }[] = [
  { id: 'profiles', label: 'Profiles', icon: Users },
  { id: 'opportunities', label: 'Opportunities', icon: Megaphone },
  { id: 'applications', label: 'Applications', icon: FileText },
  { id: 'audit', label: 'Audit log', icon: History },
];

export function AdminShell({
  email,
  onSignOut,
  renderView,
}: {
  email: string;
  onSignOut: () => void;
  renderView: (tab: AdminTab) => React.ReactNode;
}) {
  const [tab, setTab] = useState<AdminTab>('profiles');
  return (
    <div className="min-h-screen bg-[#FAF8F5] text-zinc-900 flex">
      <aside className="w-56 shrink-0 border-r border-zinc-200 bg-white flex flex-col">
        <div className="px-5 py-5 border-b border-zinc-100">
          <div className="text-lg font-serif tracking-[0.3em]">KALĀ</div>
          <div className="text-[10px] uppercase tracking-[0.3em] text-zinc-500">Admin</div>
        </div>
        <nav className="flex-1 p-3 flex flex-col gap-1">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-left transition ${
                tab === id
                  ? 'bg-[#E45826]/10 text-[#E45826] font-medium'
                  : 'text-zinc-600 hover:bg-zinc-50'
              }`}
            >
              <Icon className="w-4 h-4" /> {label}
            </button>
          ))}
        </nav>
        <div className="p-3 border-t border-zinc-100">
          <div className="px-3 text-xs text-zinc-500 truncate mb-2">{email}</div>
          <button
            onClick={onSignOut}
            className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-zinc-600 hover:bg-zinc-50 w-full"
          >
            <LogOut className="w-4 h-4" /> Sign out
          </button>
        </div>
      </aside>
      <main className="flex-1 min-w-0 overflow-x-hidden">{renderView(tab)}</main>
    </div>
  );
}
```

- [ ] **Step 3: `src/admin/AdminApp.tsx`:**

```tsx
import React, { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { adminSupabase, isAdminSupabaseConfigured, adminSignOut } from '../lib/adminSupabase';
import { AdminSignIn } from './AdminSignIn';
import { AdminShell, AdminTab } from './AdminShell';

export function AdminApp() {
  const [booting, setBooting] = useState(true);
  const [session, setSession] = useState<Session | null>(null);

  useEffect(() => {
    if (!adminSupabase) {
      setBooting(false);
      return;
    }
    adminSupabase.auth.getSession().then(({ data }) => {
      setSession(data.session ?? null);
      setBooting(false);
    });
    const { data: sub } = adminSupabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  if (!isAdminSupabaseConfigured) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center px-6 text-center text-sm text-zinc-500">
        Set VITE_ADMIN_SUPABASE_URL and VITE_ADMIN_SUPABASE_ANON_KEY to use the admin area.
      </div>
    );
  }
  if (booting) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center text-sm text-zinc-500">
        Loading admin…
      </div>
    );
  }
  if (!session) return <AdminSignIn onSuccess={() => {}} />;
  return (
    <AdminShell
      email={session.user.email ?? ''}
      onSignOut={() => {
        adminSignOut();
      }}
      renderView={(tab: AdminTab) => (
        <div className="p-8 text-sm text-zinc-500">{tab} — coming next task</div>
      )}
    />
  );
}
```

- [ ] **Step 4:** `npm run lint` && `npm test` → PASS
- [ ] **Step 5: Commit** — `feat(admin): admin sign-in and shell`

---

### Task 6: Profiles CRUD view

**Files:** Create: `src/admin/ProfilesView.tsx`
**Interfaces:** Consumes `gatewayList/gatewayCreate/gatewayUpdate/gatewayDelete` with `entity='profiles'`.

Shared UI conventions for all CRUD views (established here):
- Page padding `p-8`, title row with count + primary "New …" button (`bg-[#E45826] text-white rounded-xl px-4 py-2 text-sm`).
- Toolbar: search input (debounced 300 ms), filter selects, error strip (`bg-red-50 text-red-700 rounded-xl px-4 py-2 text-xs`).
- Table: `w-full text-sm` with `thead` zinc-500 uppercase text-[10px] tracking-wide, rows `border-t border-zinc-100 hover:bg-zinc-50`, action buttons as text buttons (`text-[#E45826]` Edit, `text-red-600` Delete).
- Empty state: centered `text-zinc-400 text-sm py-16`.
- Pagination footer: Prev/Next + `Page X of Y` (pageSize 25).
- Modal: fixed inset-0 bg-black/30 flex center, white rounded-2xl p-6 w-full max-w-lg, field label text-xs uppercase tracking-wide text-zinc-500, inputs `rounded-xl border border-zinc-200 px-3 py-2 text-sm w-full`.
- Delete confirm modal states the cascade consequence.

- [ ] **Step 1:** Write `src/admin/ProfilesView.tsx`:

```tsx
import React, { useCallback, useEffect, useState } from 'react';
import { Pencil, Trash2, Plus, Search } from 'lucide-react';
import {
  gatewayList,
  gatewayCreate,
  gatewayUpdate,
  gatewayDelete,
} from '../lib/adminGateway';

interface ProfileRow {
  id: string;
  role: string | null;
  display_name: string | null;
  avatar_url: string | null;
  updated_at: string;
}

const PAGE_SIZE = 25;

export function ProfilesView() {
  const [rows, setRows] = useState<ProfileRow[]>([]);
  const [count, setCount] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<ProfileRow | 'new' | null>(null);
  const [deleting, setDeleting] = useState<ProfileRow | null>(null);

  const load = useCallback(async () => {
    const filters = role ? { role } : undefined;
    const { rows, count, error } = await gatewayList<ProfileRow>('profiles', {
      search,
      filters,
      page,
      pageSize: PAGE_SIZE,
    });
    if (error) setError(error);
    else {
      setRows(rows);
      setCount(count);
      setError(null);
    }
  }, [search, role, page]);

  useEffect(() => {
    const t = setTimeout(load, 300);
    return () => clearTimeout(t);
  }, [load]);

  const pages = Math.max(1, Math.ceil(count / PAGE_SIZE));

  return (
    <div className="p-8">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-xl font-serif tracking-wide">Profiles</h1>
          <div className="text-xs text-zinc-500">{count} total</div>
        </div>
        <button
          onClick={() => setEditing('new')}
          className="flex items-center gap-2 bg-[#E45826] text-white rounded-xl px-4 py-2 text-sm font-medium hover:bg-[#d04d1f]"
        >
          <Plus className="w-4 h-4" /> New profile
        </button>
      </div>

      <div className="flex gap-3 mb-4">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
          <input
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            placeholder="Search name or role…"
            className="w-full rounded-xl border border-zinc-200 pl-9 pr-3 py-2 text-sm"
          />
        </div>
        <select
          value={role}
          onChange={(e) => {
            setPage(1);
            setRole(e.target.value);
          }}
          className="rounded-xl border border-zinc-200 px-3 py-2 text-sm"
        >
          <option value="">All roles</option>
          <option value="artist">artist</option>
          <option value="organiser">organiser</option>
        </select>
      </div>

      {error && (
        <div className="bg-red-50 text-red-700 rounded-xl px-4 py-2 text-xs mb-4">{error}</div>
      )}

      <div className="bg-white rounded-2xl border border-zinc-200 overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-[10px] uppercase tracking-wide text-zinc-500">
              <th className="px-4 py-3">Name</th>
              <th className="px-4 py-3">Role</th>
              <th className="px-4 py-3">ID</th>
              <th className="px-4 py-3">Updated</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-t border-zinc-100 hover:bg-zinc-50">
                <td className="px-4 py-3 flex items-center gap-2">
                  {r.avatar_url ? (
                    <img src={r.avatar_url} alt="" className="w-6 h-6 rounded-full object-cover" />
                  ) : (
                    <div className="w-6 h-6 rounded-full bg-zinc-100" />
                  )}
                  {r.display_name || '—'}
                </td>
                <td className="px-4 py-3">
                  <span
                    className={`text-[10px] uppercase tracking-wide px-2 py-0.5 rounded-full ${
                      r.role === 'organiser'
                        ? 'bg-[#E45826]/10 text-[#E45826]'
                        : 'bg-zinc-100 text-zinc-600'
                    }`}
                  >
                    {r.role ?? 'unknown'}
                  </span>
                </td>
                <td className="px-4 py-3 text-xs text-zinc-400 font-mono">{r.id.slice(0, 8)}…</td>
                <td className="px-4 py-3 text-xs text-zinc-500">
                  {new Date(r.updated_at).toLocaleDateString()}
                </td>
                <td className="px-4 py-3 text-right whitespace-nowrap">
                  <button
                    onClick={() => setEditing(r)}
                    className="text-[#E45826] text-xs font-medium mr-3 inline-flex items-center gap-1"
                  >
                    <Pencil className="w-3 h-3" /> Edit
                  </button>
                  <button
                    onClick={() => setDeleting(r)}
                    className="text-red-600 text-xs font-medium inline-flex items-center gap-1"
                  >
                    <Trash2 className="w-3 h-3" /> Delete
                  </button>
                </td>
              </tr>
            ))}
            {!rows.length && (
              <tr>
                <td colSpan={5} className="text-center text-zinc-400 text-sm py-16">
                  No profiles found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-end gap-3 mt-4 text-xs text-zinc-500">
        <button
          disabled={page <= 1}
          onClick={() => setPage((p) => p - 1)}
          className="px-3 py-1.5 rounded-lg border border-zinc-200 disabled:opacity-40"
        >
          Prev
        </button>
        <span>
          Page {page} of {pages}
        </span>
        <button
          disabled={page >= pages}
          onClick={() => setPage((p) => p + 1)}
          className="px-3 py-1.5 rounded-lg border border-zinc-200 disabled:opacity-40"
        >
          Next
        </button>
      </div>

      {editing && (
        <ProfileForm
          row={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            load();
          }}
        />
      )}
      {deleting && (
        <ConfirmDelete
          title={`Delete ${deleting.display_name || 'profile'}?`}
          body="This deletes the account and everything it owns: their opportunities, applications, and messages. This cannot be undone."
          onCancel={() => setDeleting(null)}
          onConfirm={async () => {
            const { error } = await gatewayDelete('profiles', deleting.id);
            if (error) setError(error);
            setDeleting(null);
            load();
          }}
        />
      )}
    </div>
  );
}

function ProfileForm({
  row,
  onClose,
  onSaved,
}: {
  row: ProfileRow | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const isCreate = !row;
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState(row?.display_name ?? '');
  const [role, setRole] = useState(row?.role ?? 'artist');
  const [avatarUrl, setAvatarUrl] = useState(row?.avatar_url ?? '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error } = isCreate
      ? await gatewayCreate('profiles', { email, password, full_name: fullName, role })
      : await gatewayUpdate('profiles', row.id, {
          display_name: fullName,
          role,
          avatar_url: avatarUrl || null,
        });
    setBusy(false);
    if (error) setError(error);
    else onSaved();
  };

  return (
    <div className="fixed inset-0 bg-black/30 flex items-center justify-center z-50 px-4">
      <form
        onSubmit={submit}
        className="bg-white rounded-2xl p-6 w-full max-w-lg flex flex-col gap-4 max-h-[90vh] overflow-y-auto"
      >
        <h2 className="font-serif text-lg">{isCreate ? 'New profile' : 'Edit profile'}</h2>
        {isCreate && (
          <>
            <Field label="Email">
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
              />
            </Field>
            <Field label="Password (min 6 chars)">
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
              />
            </Field>
          </>
        )}
        <Field label="Display name">
          <input
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
          />
        </Field>
        <Field label="Role">
          <select
            value={role}
            onChange={(e) => setRole(e.target.value)}
            className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
          >
            <option value="artist">artist</option>
            <option value="organiser">organiser</option>
          </select>
        </Field>
        {!isCreate && (
          <Field label="Avatar URL">
            <input
              value={avatarUrl}
              onChange={(e) => setAvatarUrl(e.target.value)}
              placeholder="https://…"
              className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
            />
          </Field>
        )}
        {error && <div className="text-xs text-red-600">{error}</div>}
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm rounded-xl border border-zinc-200"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy}
            className="px-4 py-2 text-sm rounded-xl bg-[#E45826] text-white font-medium disabled:opacity-60"
          >
            {busy ? 'Saving…' : 'Save'}
          </button>
        </div>
      </form>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-xs uppercase tracking-wide text-zinc-500">{label}</span>
      {children}
    </label>
  );
}

export function ConfirmDelete({
  title,
  body,
  onCancel,
  onConfirm,
}: {
  title: string;
  body: string;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <div className="fixed inset-0 bg-black/30 flex items-center justify-center z-50 px-4">
      <div className="bg-white rounded-2xl p-6 w-full max-w-md flex flex-col gap-4">
        <h2 className="font-serif text-lg">{title}</h2>
        <p className="text-sm text-zinc-600">{body}</p>
        <div className="flex justify-end gap-2">
          <button
            onClick={onCancel}
            className="px-4 py-2 text-sm rounded-xl border border-zinc-200"
          >
            Cancel
          </button>
          <button
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              await onConfirm();
              setBusy(false);
            }}
            className="px-4 py-2 text-sm rounded-xl bg-red-600 text-white font-medium disabled:opacity-60"
          >
            {busy ? 'Deleting…' : 'Delete'}
          </button>
        </div>
      </div>
    </div>
  );
}
```

- [ ] **Step 2:** `npm run lint` → PASS
- [ ] **Step 3: Commit** — `feat(admin): profiles CRUD screen`

---

### Task 7: Opportunities CRUD view

**Files:** Create: `src/admin/OpportunitiesView.tsx`
**Interfaces:** Consumes gateway `entity='opportunities'`; organiser picker via `gatewayList('profiles', { filters: { role: 'organiser' }, pageSize: 100 })`. Reuses `ConfirmDelete` and `Field` exported from `ProfilesView.tsx`.

- [ ] **Step 1:** Write `src/admin/OpportunitiesView.tsx` with the same structure as ProfilesView:

Toolbar: search (title/category/city), status filter (`active`/`closed`), "New opportunity" button.
Table columns: Title, Category, Organiser, Status badge, Featured (★ or —), Deadline, Applicants, Actions.
Form fields (create requires organiser select; edit hides it):

| Field | Control | Notes |
|---|---|---|
| title | text, required | 3–300 chars |
| category | text, required | |
| organiser | select (create only) | from profiles role=organiser |
| call_type | select | audition/competition/event/showcase/festival/exhibition/stage_production/residency/workshop/commission + empty |
| status | select | active/closed |
| featured | checkbox | |
| description | textarea | |
| requirements | textarea | one per line → `text[]` |
| location, venue, city, date_range, compensation, image_url, organiser_type, college_name, fest_name | text | |
| college_only | checkbox | |
| deadline | datetime-local | → ISO via `new Date(v).toISOString()` |

Helpers in-file:

```ts
const CALL_TYPES = ['audition','competition','event','showcase','festival','exhibition','stage_production','residency','workshop','commission'];

function toIso(v: string): string | null {
  return v ? new Date(v).toISOString() : null;
}
function fromIso(v: string | null): string {
  if (!v) return '';
  const d = new Date(v);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
```

Payload build on submit:

```ts
const payload: Record<string, unknown> = {
  title, category, call_type: callType || null, status, featured,
  description, requirements: requirements.split('\n').map((s) => s.trim()).filter(Boolean),
  location, venue, city, date_range, compensation, image_url,
  organiser_type: organiserType || null, college_name, fest_name, college_only,
  deadline: toIso(deadline),
};
if (isCreate) payload.organiser_id = organiserId;
```

Validation: create requires `organiserId`; title/category/venue/city/date_range/description required (NOT NULL columns — prefill `''` defaults for venue/city/date_range/description in state).

- [ ] **Step 2:** `npm run lint` → PASS
- [ ] **Step 3: Commit** — `feat(admin): opportunities CRUD screen`

---

### Task 8: Applications CRUD view

**Files:** Create: `src/admin/ApplicationsView.tsx`
**Interfaces:** Consumes gateway `entity='applications'`; opportunity titles via `gatewayList('opportunities', { pageSize: 100 })` map; applicant picker via `gatewayList('profiles', { search })`. Reuses `ConfirmDelete`, `Field` from `ProfilesView.tsx`.

- [ ] **Step 1:** Write `src/admin/ApplicationsView.tsx`:

Toolbar: search (applicant name/skills), status filter (6 schema values), "New application".
Table: Applicant, Opportunity (title from map, fallback truncated id), Status badge, Rating (`★ n` or —), Created, Actions.
Status badge colors: under_review zinc, interview/sky, shortlisted amber, selected green, rejected red, withdrawn zinc.
Form (edit): status select, rating select (empty + 1–5), statement textarea, skills text, experience_years number 0–80, portfolio_url, reel_url.
Form (create): + applicant (search input → dropdown of matching profiles, click to select) + opportunity select (from titles map).
Create payload:

```ts
const payload: Record<string, unknown> = {
  applicant_id: applicantId,
  opportunity_id: opportunityId,
  status, rating: rating || null, statement, skills,
  experience_years: experienceYears === '' ? null : Number(experienceYears),
  portfolio_url: portfolioUrl || null, reel_url: reelUrl || null,
};
```

Validation: create requires applicantId + opportunityId; experience_years 0–80.

- [ ] **Step 2:** `npm run lint` → PASS
- [ ] **Step 3: Commit** — `feat(admin): applications CRUD screen`

---

### Task 9: Audit viewer + wire `?portal=admin` + docs

**Files:**
- Create: `src/admin/AuditLogView.tsx`
- Modify: `src/App.tsx` — import + early return before `if (!authReady)` (~line 1105)
- Modify: `.env.example`, `README.md`

- [ ] **Step 1: `src/admin/AuditLogView.tsx`** — read-only list via `gatewayList('audit_log', { page, pageSize: 25 })`:
  - Columns: When (`new Date(created_at).toLocaleString()`), Admin (email), Entity badge, Action badge, Entity ID (mono truncated), Detail (button toggles `<pre className="text-xs bg-zinc-50 rounded-xl p-3 overflow-x-auto">` showing `JSON.stringify(detail, null, 2)`).
  - Entity/Action badges reuse the ProfileView badge style; action colors: create green, update amber, delete red.
  - Same pagination footer pattern; no mutations.

- [ ] **Step 2: Wire `src/App.tsx`:**
  - Add `import { AdminApp } from './admin/AdminApp';` with the other component imports.
  - Inside `App`, with the other state:

```tsx
const [isAdminMode] = useState(
  () => new URLSearchParams(window.location.search).get('portal') === 'admin'
);
```

  - Immediately before the `if (!authReady) { return (…); }` block (~line 1105):

```tsx
// Admin area runs its own auth against the separate admin database —
// it must not wait on (or share) the portal session.
if (isAdminMode) {
  return <AdminApp />;
}
```

- [ ] **Step 3: `.env.example`** — append:

```bash
# =============================================================================
# ADMIN AREA (separate Supabase project — create a 2nd project for admins)
# =============================================================================
VITE_ADMIN_SUPABASE_URL=
VITE_ADMIN_SUPABASE_ANON_KEY=
```

- [ ] **Step 4: README** — add an "Admin area" section after "Run locally":

```markdown
## Admin area

Visit `http://localhost:3000/?portal=admin` and sign in with an admin account
(accounts live in a **separate** Supabase project, not the portal one).

One-time setup:

1. Create a second Supabase project (the admin project).
2. Run `supabase/admin-schema.sql` in the admin project's SQL editor.
3. Create the first admin account (Authentication → Add user → email/password, auto-confirm).
4. Deploy the gateway to the admin project and set its portal secrets:

   ```bash
   supabase functions deploy portal-gateway --project-ref <ADMIN_REF>
   supabase secrets set PORTAL_SUPABASE_URL=<portal url> PORTAL_SERVICE_ROLE_KEY=<portal service key> --project-ref <ADMIN_REF>
   ```

5. Fill `VITE_ADMIN_SUPABASE_URL` / `VITE_ADMIN_SUPABASE_ANON_KEY` in `.env`.

The gateway is the only bridge to the portal database (service-role, audited);
the portal project itself is never modified.
```

- [ ] **Step 5:** `npm run lint` && `npm test` → PASS; commit `feat(admin): audit viewer and ?portal=admin routing`

---

### Task 10: Verify end-to-end

- [ ] **1.** `npm run lint` && `npm test` → PASS.
- [ ] **2.** Manual/deploy checks (require user's Supabase projects): admin project schema run, first admin account, `supabase functions deploy portal-gateway` + `secrets set` (verify CLI flags with `supabase --version` / `--help` first — never guess).
- [ ] **3.** Gateway smoke test: signed-in `curl` POST list → `{rows:[…]}`; no token → 401.
- [ ] **4.** Browser E2E at `?portal=admin`: sign in → create profile → visible in portal project → edit opportunity → audit rows accumulate → delete test profile → cascade verified.
- [ ] **5.** Final `git status` clean, all commits on `feat/admin-portal`.

## Self-Review

1. **Spec coverage:** separate DB (T1), gated portal access (T2–T3), CRUD core three (T6–T8), audit (T1/T3/T9), route-in-app (T9), admin auth (T5) — all mapped.
2. **Placeholders:** none — every task carries full code or exact field tables.
3. **Type consistency:** `GatewayRequest`/`parseGatewayRequest` identical T2→T3; `gatewayList/Get/Create/Update/Delete` signatures identical T4→T6–T9; `AdminShell({email,onSignOut,renderView})` consistent T5→T9; `ConfirmDelete`/`Field` exported from `ProfilesView.tsx` and reused in T7–T8.
