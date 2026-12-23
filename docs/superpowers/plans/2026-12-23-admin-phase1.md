# Admin Phase 1 — Review Workspace, Roles, URL State & Bulk Actions Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give the admin portal a real application review workspace backed by existing jury data, server-enforced admin roles, URL-persisted navigation/filters, and bulk status actions.

**Architecture:** All authorization moves into `portal-gateway` via an `admin_members` table in the admin project. Existing portal tables (`judge_event_submissions`) are read-only through the gateway; review notes live in the admin project. The browser renders controls based on the permission map returned by the `session` endpoint.

**Tech Stack:** React 19, Vite, Tailwind 4, `@supabase/supabase-js`, Supabase Edge Functions (Deno), node:test via `tsx`, lucide-react.

**Spec:** Admin gap review, 2026-12-23 (Phase 1).

## Global Constraints

- Portal project schema is untouched. Only `supabase/admin-schema.sql` changes.
- Every gateway action is authorized server-side; the UI permission map is convenience only.
- Any authenticated admin-project user without a row in `admin_members` is denied (`403` with JSON error).
- Reviewer writes are limited to `applications.status`, `applications.rating`, and creating `review_notes`.
- `npm run lint`, `npm run test`, `npm run build` must pass after every task; commit after each task.
- Existing visual tokens: `#FAF8F5` page, `#E45826` brand, cards `rounded-[24px] border-[#EDE7DF]`.
- Bulk mutations reuse single-row `gatewayUpdate` calls so each row gets an audit entry.
- No new dependencies.

## Deferred (not part of Phase 1)

Server-side aggregate stats, inbox/notifications, audit action/date filters, role management UI, moderation (suspend/verify/password reset), sign-in redesign, E2E test framework.

## File Structure

| File | Responsibility |
|---|---|
| `supabase/admin-schema.sql` | `admin_members`, `admin_review_notes`, updated audit entity constraint |
| `supabase/functions/portal-gateway/core.ts` | Entities, action rules, role matrix, payload scoping, request parsing |
| `supabase/functions/portal-gateway/index.ts` | Role lookup, `session`, `jury_submissions`, `review_notes`, actor context |
| `src/lib/adminGateway.ts` | Browser gateway wrapper, typed entities, `gatewaySession`, HTTP error extraction |
| `src/lib/adminJury.ts` (+ `.test.ts`) | Normalize juror submission rows, per-application score summary |
| `src/lib/adminUrl.ts` (+ `.test.ts`) | Pure parse/serialize for `tab`, `q`, `filter`, `page` |
| `src/lib/adminBulk.ts` (+ `.test.ts`) | Concurrency-capped bulk mutation runner |
| `src/admin/useAdminUrlState.ts` | History-backed URL state hook |
| `src/admin/ReviewDrawer.tsx` | Application dossier, jury scores, status/rating, notes |
| `src/admin/AdminApp.tsx` | Session → role fetch → shell; URL state owner |
| `src/admin/AdminShell.tsx` | Permission-derived tabs, role label |
| `src/admin/ProfilesView.tsx` | Role-gated CRUD, URL list state |
| `src/admin/OpportunitiesView.tsx` | Role-gated CRUD, URL list state, bulk status |
| `src/admin/ApplicationsView.tsx` | Role-gated CRUD, URL list state, bulk status, Dossier → drawer |
| `src/admin/AuditLogView.tsx` | URL list state, `review_notes` labels |
| `src/lib/adminGateway.test.ts` | Contract + client helper tests |
| `README.md` | Role bootstrap SQL, deploy + QA runbook |

---

### Task 1: Admin-project schema

**Files:**
- Modify: `supabase/admin-schema.sql`
- Modify: `README.md` (append Admin roles runbook after the existing admin section)

**Interfaces:**
- Produces tables `public.admin_members(user_id uuid pk, email text, role text, created_at timestamptz)` and `public.admin_review_notes(id uuid pk, application_id uuid, author_id uuid, author_email text, body text, created_at timestamptz)`.
- Produces audit entity value `'review_notes'` for `admin_audit_log`.

- [ ] **Step 1: Update the schema file**

Append to `supabase/admin-schema.sql`:

```sql
-- Role assignments for admin-project auth users. RLS on with no policies:
-- only the gateway's service_role can read/write.
create table if not exists public.admin_members (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  email      text,
  role       text not null check (role in ('admin','reviewer','auditor')),
  created_at timestamptz not null default now()
);
alter table public.admin_members enable row level security;

-- Internal admin notes keyed to portal applications (application_id is the
-- portal project's uuid; there is intentionally no cross-project FK).
create table if not exists public.admin_review_notes (
  id             uuid primary key default gen_random_uuid(),
  application_id uuid not null,
  author_id      uuid not null,
  author_email   text,
  body           text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at     timestamptz not null default now()
);
create index if not exists admin_review_notes_application_idx
  on public.admin_review_notes (application_id, created_at desc);
alter table public.admin_review_notes enable row level security;

-- Review-note mutations are audited alongside portal mutations.
alter table public.admin_audit_log drop constraint if exists admin_audit_log_entity_check;
alter table public.admin_audit_log add constraint admin_audit_log_entity_check
  check (entity in ('profiles','opportunities','applications','review_notes'));
```

Add above the tables as a comment:

```sql
-- Bootstrap the first admin after running this file (SQL editor):
-- insert into public.admin_members (user_id, email, role)
-- select id, email, 'admin' from auth.users where email = 'you@example.com'
-- on conflict (user_id) do update set role = excluded.role, email = excluded.email;
```

- [ ] **Step 2: Update README**

Add an "Admin roles" subsection documenting the bootstrap SQL, role matrix (`admin`: all CRUD; `reviewer`: read portal data, update application status/rating, add notes; `auditor`: read-only including audit log), and deploying the gateway (`supabase functions deploy portal-gateway`). Note that existing admin accounts are denied until inserted into `admin_members`.

- [ ] **Step 3: Commit**

```bash
git add supabase/admin-schema.sql README.md
git commit -m "feat(admin): admin roles and review notes schema"
```

---

### Task 2: Gateway contract and role matrix (TDD)

**Files:**
- Modify: `supabase/functions/portal-gateway/core.ts`
- Test: `src/lib/adminGateway.test.ts`

**Interfaces:**
- Produces:
  - `type Entity = 'profiles'|'opportunities'|'applications'|'audit_log'|'jury_submissions'|'review_notes'|'session'`
  - `type AdminRole = 'admin'|'reviewer'|'auditor'`
  - `can(role: AdminRole, entity: Entity, action: Action): boolean`
  - `permissionsFor(role: AdminRole): Partial<Record<Entity, Action[]>>`
  - `restrictPayloadForRole(role: AdminRole, entity: Entity, payload: Record<string, unknown>): Record<string, unknown>`
- `ENTITY_COLUMNS.jury_submissions` readable: `['submission_id','opportunity_id','judge_id','submission','updated_at']`, filterable `['opportunity_id']`.
- `ENTITY_COLUMNS.review_notes` readable: `['id','application_id','author_id','author_email','body','created_at']`, writable `['body']`, filterable `['application_id']`.

- [ ] **Step 1: Write failing tests** in `src/lib/adminGateway.test.ts` (import the new exports):

```ts
test('agent entities are action-restricted', () => {
  assert.equal(isActionAllowed('jury_submissions', 'list'), true);
  assert.equal(isActionAllowed('jury_submissions', 'update'), false);
  assert.equal(isActionAllowed('review_notes', 'create'), true);
  assert.equal(isActionAllowed('review_notes', 'update'), false);
  assert.equal(isActionAllowed('session', 'get'), true);
  assert.equal(isActionAllowed('session', 'list'), false);
});

test('role matrix enforces least privilege', () => {
  assert.equal(can('admin', 'profiles', 'delete'), true);
  assert.equal(can('reviewer', 'applications', 'update'), true);
  assert.equal(can('reviewer', 'applications', 'delete'), false);
  assert.equal(can('reviewer', 'opportunities', 'update'), false);
  assert.equal(can('reviewer', 'audit_log', 'list'), false);
  assert.equal(can('auditor', 'applications', 'list'), true);
  assert.equal(can('auditor', 'applications', 'update'), false);
  assert.equal(can('auditor', 'audit_log', 'list'), true);
  assert.deepEqual(permissionsFor('reviewer').audit_log, undefined);
});

test('reviewer payloads are restricted to status and rating', () => {
  assert.deepEqual(
    restrictPayloadForRole('reviewer', 'applications', {
      status: 'shortlisted',
      portfolio_url: 'https://evil.example',
      rating: 4,
    }),
    { status: 'shortlisted', rating: 4 }
  );
  assert.deepEqual(
    restrictPayloadForRole('admin', 'applications', { status: 'selected' }),
    { status: 'selected' }
  );
});

test('session get needs no id; review note create validates body', () => {
  const s = parseGatewayRequest({ entity: 'session', action: 'get' });
  assert.equal(s.ok, true);
  const good = parseGatewayRequest({
    entity: 'review_notes',
    action: 'create',
    payload: { application_id: 'app-1', body: '  Strong stage presence  ' },
  });
  assert.equal(good.ok, true);
  if (good.ok) assert.deepEqual(good.request.payload, { body: 'Strong stage presence', application_id: 'app-1' });
  const bad = parseGatewayRequest({
    entity: 'review_notes',
    action: 'create',
    payload: { application_id: 'app-1', body: '   ' },
  });
  assert.equal(bad.ok, false);
});
```

- [ ] **Step 2: Run tests to verify failure**

Run: `npm run test`
Expected: FAIL — new exports are missing / `jury_submissions` unknown.

- [ ] **Step 3: Implement in `core.ts`**

Updates:
1. Extend `Entity` and `GatewayRequest` types.
2. Add `AdminRole`, `ROLE_PERMISSIONS`:
```ts
export type AdminRole = 'admin' | 'reviewer' | 'auditor';
const PORTAL_READ: Action[] = ['list', 'get'];
export const ROLE_PERMISSIONS: Record<AdminRole, Partial<Record<Entity, Action[]>>> = {
  admin: {
    profiles: ['list', 'get', 'create', 'update', 'delete'],
    opportunities: ['list', 'get', 'create', 'update', 'delete'],
    applications: ['list', 'get', 'create', 'update', 'delete'],
    audit_log: ['list'],
    jury_submissions: ['list'],
    review_notes: ['list', 'create', 'delete'],
    session: ['get'],
  },
  reviewer: {
    profiles: PORTAL_READ,
    opportunities: PORTAL_READ,
    applications: ['list', 'get', 'update'],
    jury_submissions: ['list'],
    review_notes: ['list', 'create'],
    session: ['get'],
  },
  auditor: {
    profiles: PORTAL_READ,
    opportunities: PORTAL_READ,
    applications: PORTAL_READ,
    audit_log: ['list'],
    jury_submissions: ['list'],
    review_notes: ['list'],
    session: ['get'],
  },
};
export function can(role: AdminRole, entity: Entity, action: Action): boolean {
  return ROLE_PERMISSIONS[role]?.[entity]?.includes(action) ?? false;
}
export function permissionsFor(role: AdminRole): Partial<Record<Entity, Action[]>> {
  return ROLE_PERMISSIONS[role] ?? {};
}
export function restrictPayloadForRole(
  role: AdminRole, entity: Entity, payload: Record<string, unknown>
): Record<string, unknown> {
  if (role === 'admin' || entity !== 'applications') return payload;
  const out: Record<string, unknown> = {};
  for (const k of ['status', 'rating'] as const) {
    if (k in payload) out[k] = payload[k];
  }
  return out;
}
```
3. `ENTITY_COLUMNS` add entries:
```ts
jury_submissions: {
  readable: ['submission_id', 'opportunity_id', 'judge_id', 'submission', 'updated_at'],
  writable: [],
  searchable: [],
  filterable: ['opportunity_id'],
},
review_notes: {
  readable: ['id', 'application_id', 'author_id', 'author_email', 'body', 'created_at'],
  writable: ['body'],
  searchable: [],
  filterable: ['application_id'],
},
session: { readable: [], writable: [], searchable: [], filterable: [] },
```
4. `isActionAllowed`:
```ts
export function isActionAllowed(entity: Entity, action: Action): boolean {
  if (!ACTIONS.has(action)) return false;
  if (entity === 'audit_log') return action === 'list';
  if (entity === 'jury_submissions') return action === 'list';
  if (entity === 'session') return action === 'get';
  if (entity === 'review_notes') return action === 'list' || action === 'create' || action === 'delete';
  return true;
}
```
5. `parseGatewayRequest`:
- `ENTITIES` set includes new entities.
- id requirement: skip when `entity === 'session' && action === 'get'`; review_notes create/delete require id only for delete.
- Add after `search` handling:
```ts
if (action === 'create' && entity === 'review_notes') {
  const raw = b.payload as Record<string, unknown>;
  const applicationId = typeof raw.application_id === 'string' ? raw.application_id.trim() : '';
  const body = typeof raw.body === 'string' ? raw.body.trim() : '';
  if (!applicationId || !body || body.length > 2000) {
    return { ok: false, error: 'application_id and a body of 1–2000 characters are required.' };
  }
  return { ok: true, request: { entity, action, page: request.page, pageSize: request.pageSize, payload: { application_id: applicationId, body } } };
}
```
Place this before generic payload handling; for all other entities keep existing logic.

- [ ] **Step 4: Run tests to verify pass**

Run: `npm run test && npm run lint`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add supabase/functions/portal-gateway/core.ts src/lib/adminGateway.test.ts
git commit -m "feat(admin): gateway role matrix and review entities"
```

---

### Task 3: Gateway enforcement and new endpoints

**Files:**
- Modify: `supabase/functions/portal-gateway/index.ts`

**Interfaces:**
- Consumes `can`, `permissionsFor`, `restrictPayloadForRole`, `AdminRole` from `./core.ts`.
- `session` get returns `{ row: { admin_id, email, role, permissions } }`.
- `jury_submissions` list queries portal `judge_event_submissions`.
- `review_notes` list/create/delete use admin `admin_review_notes`; create injects `author_id`/`author_email` from the JWT.

- [ ] **Step 1: Update imports and role lookup**

```ts
import {
  parseGatewayRequest, ENTITY_COLUMNS, can, permissionsFor,
  restrictPayloadForRole, type GatewayRequest, type AdminRole,
} from './core.ts';
```

In `Deno.serve`, after env checks and JWT decode:
```ts
  let adminEmail: string | null = null;
  // ...existing decode (keep email variable; then)
  const portal = createClient(portalUrl, portalServiceKey, { auth: { persistSession: false } });
  const admin = createClient(adminUrl, adminServiceKey, { auth: { persistSession: false } });

  const { data: member, error: memberError } = await admin
    .from('admin_members')
    .select('role, email')
    .eq('user_id', adminId)
    .maybeSingle();
  if (memberError) return json({ error: 'Admin role lookup failed.' }, 500);
  if (!member) return json({ error: 'Your account has no admin role. Ask an owner to add you.' }, 403);
  const role = member.role as AdminRole;
  adminEmail = adminEmail ?? member.email ?? null;
```

- [ ] **Step 2: Parse, authorize, scope**

After `const request = parsed.request;` (remove duplicate client creation):
```ts
  if (request.entity === 'session' && request.action === 'get') {
    return json({
      row: { admin_id: adminId, email: adminEmail, role, permissions: permissionsFor(role) },
    });
  }
  if (!can(role, request.entity, request.action)) {
    return json({ error: 'Your role cannot perform this action.' }, 403);
  }
  if (request.payload) {
    request.payload = restrictPayloadForRole(role, request.entity, request.payload);
    if (!Object.keys(request.payload).length) {
      return json({ error: 'No permitted fields for your role.' }, 403);
    }
  }
```

- [ ] **Step 3: Route new entities + actor context in `handle`**

Call: `const result = await handle(portal, admin, request, { id: adminId, email: adminEmail });`

In `handle(...)` add `actor: { id: string; email: string | null }` parameter; table routing:
```ts
  const isAudit = req.entity === 'audit_log';
  const isNotes = req.entity === 'review_notes';
  const isJury = req.entity === 'jury_submissions';
  const db = isAudit || isNotes ? admin : portal;
  const table = isAudit ? 'admin_audit_log'
    : isNotes ? 'admin_review_notes'
    : isJury ? 'judge_event_submissions'
    : req.entity;
```
Order column:
```ts
  const orderCol = req.entity === 'profiles' || isJury ? 'updated_at' : 'created_at';
```
Create branch for review notes before profiles create:
```ts
  if (req.entity === 'review_notes') {
    const { data, error } = await admin
      .from('admin_review_notes')
      .insert({
        application_id: String(req.payload!.application_id),
        body: String(req.payload!.body),
        author_id: actor.id,
        author_email: actor.email,
      })
      .select(ENTITY_COLUMNS.review_notes.readable.join(','));
    if (error) return { error: error.message };
    return { row: data?.[0] ?? null };
  }
```
Keep audit insert unchanged — it now logs `entity: 'review_notes'`, allowed by schema. Generic delete branch already works for `review_notes` (admin role only).

- [ ] **Step 4: Verify**

Run: `npm run lint && npm run test`
Expected: PASS.
Manual: run admin schema SQL in admin project and seed your admin user; deploy gateway before live browser testing.

- [ ] **Step 5: Commit**

```bash
git add supabase/functions/portal-gateway/index.ts
git commit -m "feat(admin): enforce roles and expose jury/review endpoints"
```

---

### Task 4: Client session and permission-aware shell

**Files:**
- Modify: `src/lib/adminGateway.ts`
- Modify: `src/admin/AdminApp.tsx`
- Modify: `src/admin/AdminShell.tsx`
- Test: `src/lib/adminGateway.test.ts`

**Interfaces:**
- Produces `gatewaySession(): Promise<{ session: AdminSession | null; error: string | null }>`
- Produces `AdminSession = { admin_id: string; email: string | null; role: AdminRole; permissions: Partial<Record<GatewayEntity, GatewayAction[]>> }`
- Produces `canSession(session: AdminSession | null, entity: GatewayEntity, action: GatewayAction): boolean`.

- [ ] **Step 1: Write failing client tests** in `src/lib/adminGateway.test.ts`:

```ts
import { buildInvokeBody, gatewayErrorFrom, extractHttpError, canSession } from './adminGateway';

test('extractHttpError reads JSON error from a functions error context', async () => {
  const err = { message: 'Edge Function returned a non-2xx status code',
    context: { json: async () => ({ error: 'Your account has no admin role.' }) } };
  assert.equal(await extractHttpError(err), 'Your account has no admin role.');
});

test('extractHttpError falls back when context has no JSON', async () => {
  assert.equal(await extractHttpError({ message: 'network down' }), 'network down');
});

test('canSession checks the gateway permission map', () => {
  const s = {
    admin_id: 'a', email: null, role: 'reviewer' as const,
    permissions: { applications: ['list', 'get', 'update'] as const },
  };
  assert.equal(canSession({ ...s, permissions: { applications: ['list', 'get', 'update'] } }, 'applications', 'update'), true);
  assert.equal(canSession({ ...s, permissions: { applications: ['list'] } }, 'applications', 'update'), false);
  assert.equal(canSession(null, 'applications', 'list'), false);
});
```

- [ ] **Step 2: Run to verify failure**

Run: `npm run test`
Expected: FAIL — `extractHttpError`/`canSession`/`gatewaySession` missing.

- [ ] **Step 3: Implement `adminGateway.ts`**

```ts
export type GatewayEntity =
  | 'profiles' | 'opportunities' | 'applications' | 'audit_log'
  | 'jury_submissions' | 'review_notes' | 'session';
export type AdminRole = 'admin' | 'reviewer' | 'auditor';
export interface AdminSession {
  admin_id: string;
  email: string | null;
  role: AdminRole;
  permissions: Partial<Record<GatewayEntity, GatewayAction[]>>;
}
export function canSession(
  session: AdminSession | null, entity: GatewayEntity, action: GatewayAction
): boolean {
  return session?.permissions?.[entity]?.includes(action) ?? false;
}
export async function extractHttpError(err: unknown): Promise<string> {
  const e = err as { message?: string; context?: { json?: () => Promise<unknown> } };
  const fallback = e?.message || 'Something went wrong.';
  if (typeof e?.context?.json === 'function') {
    try {
      return gatewayErrorFrom(await e.context.json(), fallback);
    } catch {
      return fallback;
    }
  }
  return fallback;
}
```
In `invoke`, replace `if (error) return { data: null, error: gatewayErrorFrom(null, error.message) };` with:
```ts
  if (error) return { data: null, error: await extractHttpError(error) };
```
Add:
```ts
export async function gatewaySession(): Promise<{ session: AdminSession | null; error: string | null }> {
  const { data, error } = await invoke('session', 'get');
  return { session: (data?.row as AdminSession) ?? null, error };
}
```
Note: `invoke`'s entity param type `GatewayEntity`; existing calls remain.

- [ ] **Step 4: Update `AdminApp.tsx`**

- Track `roleLoading`, `sessionInfo`, `roleError`. When `session` changes, if `session` is null reset; else call `gatewaySession()`.
- While `roleLoading` show the shared centered loading message `Checking admin access…`.
- If `roleError`, show centered card with the error and a "Sign out" button calling `adminSignOut()`.
- When ready render `<AdminShell email={...} role={sessionInfo.role} session={sessionInfo} ... />` (tab/URL wiring added in Task 5; for now keep local tab state in shell or temporary state).
- `AdminShell` new props `role: AdminRole`, `session: AdminSession`, `tab: AdminTabId`, `onTab(tab)`, `renderView(tab)`. Replace "Network Admin" with `ROLE_LABEL[role]` (`Admin`, `Reviewer`, `Auditor`) and keep email. Tabs filtered by `canSession(session, entityOnTab, 'list')`: profiles→profiles, opportunities→opportunities, applications→applications, audit→audit_log.

- [ ] **Step 5: Run tests/lint/build**

Run: `npm run test && npm run lint && npm run build`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/lib/adminGateway.ts src/lib/adminGateway.test.ts src/admin/AdminApp.tsx src/admin/AdminShell.tsx
git commit -m "feat(admin): role-aware shell and session loading"
```

---

### Task 5: URL-persisted tab, search, filter, page

**Files:**
- Create: `src/lib/adminUrl.ts`
- Create: `src/lib/adminUrl.test.ts`
- Create: `src/admin/useAdminUrlState.ts`
- Modify: `src/admin/AdminApp.tsx`, `src/admin/AdminShell.tsx`, `src/admin/ProfilesView.tsx`, `src/admin/OpportunitiesView.tsx`, `src/admin/ApplicationsView.tsx`, `src/admin/AuditLogView.tsx`

**Interfaces:**
- Produces `AdminTabId`, `AdminListState = { tab: AdminTabId; q: string; filter: string; page: number }`
- Produces `parseAdminListState(search: string): AdminListState`, `serializeAdminListState(state: AdminListState): string`, `defaultAdminListState(): AdminListState`
- `useAdminUrlState(): [AdminListState, (patch: Partial<AdminListState>, opts?: { push?: boolean }) => void]`

- [ ] **Step 1: Write failing tests** `src/lib/adminUrl.test.ts`:

```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseAdminListState, serializeAdminListState, defaultAdminListState } from './adminUrl';

test('defaults when query is empty or malformed', () => {
  assert.deepEqual(parseAdminListState(''), defaultAdminListState());
  assert.deepEqual(parseAdminListState('?tab=nope&page=-2&q=%20hi%20'), {
    tab: 'profiles', q: 'hi', filter: '', page: 1,
  });
});

test('round-trips encoded search and filter', () => {
  const state = { tab: 'applications' as const, q: 'voice & stage', filter: 'shortlisted', page: 3 };
  const qs = serializeAdminListState(state);
  assert.deepEqual(parseAdminListState(`?${qs}`), state);
});

test('serializer omits defaults and invalid page normalizes to 1', () => {
  assert.equal(serializeAdminListState(defaultAdminListState()), '');
  assert.equal(parseAdminListState('?page=abc').page, 1);
});
```

- [ ] **Step 2: Run to verify failure**

Run: `npm run test`
Expected: FAIL — module missing.

- [ ] **Step 3: Implement `adminUrl.ts`**

```ts
export const ADMIN_TAB_IDS = ['profiles', 'opportunities', 'applications', 'audit'] as const;
export type AdminTabId = (typeof ADMIN_TAB_IDS)[number];
export interface AdminListState {
  tab: AdminTabId; q: string; filter: string; page: number;
}
export function defaultAdminListState(): AdminListState {
  return { tab: 'profiles', q: '', filter: '', page: 1 };
}
export function parseAdminListState(search: string): AdminListState {
  const p = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  const tabRaw = p.get('tab') as AdminTabId | null;
  const tab = tabRaw && (ADMIN_TAB_IDS as readonly string[]).includes(tabRaw) ? tabRaw : 'profiles';
  const pageRaw = Number.parseInt(p.get('page') ?? '1', 10);
  const page = Number.isFinite(pageRaw) && pageRaw >= 1 ? pageRaw : 1;
  return { tab, q: (p.get('q') ?? '').trim(), filter: (p.get('filter') ?? '').trim(), page };
}
export function serializeAdminListState(state: AdminListState): string {
  const p = new URLSearchParams();
  if (state.tab !== 'profiles') p.set('tab', state.tab);
  if (state.q.trim()) p.set('q', state.q.trim());
  if (state.filter.trim()) p.set('filter', state.filter.trim());
  if (state.page > 1) p.set('page', String(state.page));
  return p.toString();
}
```

- [ ] **Step 4: Implement hook** `src/admin/useAdminUrlState.ts`:

```ts
import { useCallback, useEffect, useRef, useState } from 'react';
import { parseAdminListState, serializeAdminListState, type AdminListState } from '../lib/adminUrl';

export function useAdminUrlState(): [AdminListState, (patch: Partial<AdminListState>, opts?: { push?: boolean }) => void] {
  const [state, setState] = useState<AdminListState>(() => parseAdminListState(window.location.search));
  const stateRef = useRef(state);
  const apply = useCallback((next: AdminListState) => {
    stateRef.current = next;
    setState(next);
  }, []);
  useEffect(() => {
    const onPop = () => apply(parseAdminListState(window.location.search));
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [apply]);
  const update = useCallback((patch: Partial<AdminListState>, opts?: { push?: boolean }) => {
    const next = { ...stateRef.current, ...patch };
    const clean = parseAdminListState(`?${serializeAdminListState(next)}`);
    apply(clean);
    const qs = serializeAdminListState(clean);
    const url = `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash}`;
    if (opts?.push) window.history.pushState(null, '', url);
    else window.history.replaceState(null, '', url);
  }, [apply]);
  return [state, update];
}
```

- [ ] **Step 5: Wire views**

- `AdminApp`: create inner `SignedInAdmin` component (hooks rule) that calls `useAdminUrlState()`, computes `tabs = ADMIN_TAB_IDS.filter(tab => canSession(session, tabEntity[tab], 'list'))`, effective `tab = tabs.includes(state.tab) ? state.tab : 'profiles'`, passes `tab`/`onTab` to shell and `state`/`update`/`session` to views. `onTab` calls `update({ tab, q: '', filter: '', page: 1 }, { push: true })`. If `effectiveTab !== state.tab`, render using `effectiveTab` and view state; no need to write URL on initial render.
- `AdminShell`: accept `tab`, `onTab`, `tabs` (or filter internally with session) and use button `onClick={() => onTab(id)}`; remove local `useState`.
- Each view receives `{ state, update, session }`:
  - ProfilesView: `search` = `state.q`; `role` filter = `state.filter`; `page` = `state.page`. Inputs call `update({ q: value, page: 1 })`, `update({ filter: value, page: 1 })`, pagination `update({ page })`. Keep existing fetch debounce on `state.q`.
  - OpportunitiesView: same with `status` → `state.filter`.
  - ApplicationsView: same with `status` → `state.filter`.
  - AuditLogView: `search` → `state.q`, `category` → `state.filter`, `page` → `state.page`.
  - Remove per-view `useState` for those list params; keep other local state (modals, errors, overview data).

- [ ] **Step 6: Run tests/lint/build**

Run: `npm run test && npm run lint && npm run build`
Expected: PASS. Manual: change tab/filters/page, refresh URL restores them; Back returns to prior tab.

- [ ] **Step 7: Commit**

```bash
git add src/lib/adminUrl.ts src/lib/adminUrl.test.ts src/admin/useAdminUrlState.ts src/admin/AdminApp.tsx src/admin/AdminShell.tsx src/admin/ProfilesView.tsx src/admin/OpportunitiesView.tsx src/admin/ApplicationsView.tsx src/admin/AuditLogView.tsx
git commit -m "feat(admin): persist admin navigation state in URL"
```

---

### Task 6: Review workspace with jury scores and notes

**Files:**
- Create: `src/lib/adminJury.ts`, `src/lib/adminJury.test.ts`
- Create: `src/admin/ReviewDrawer.tsx`
- Modify: `src/admin/ApplicationsView.tsx`, `src/admin/AuditLogView.tsx`

**Interfaces:**
- Produces `normalizeJurySubmissions(rows: unknown[]): JudgeEvaluationSubmission[]`
- Produces `summarizeApplicationJury(applicationId: string, submissions: JudgeEvaluationSubmission[]): ApplicationJurySummary`
```ts
export interface ApplicationJuryJudge {
  judgeId: string; judgeName: string; judgeTitle?: string;
  score: number; maxScore: number; percentage: number; rating: number;
  decision: string; feedback: string; strengths?: string; recommendations?: string; evaluatedAt: string;
}
export interface ApplicationJurySummary {
  averageScore: number; maxScore: number; percentage: number;
  ratingsCount: number; shortlistCount: number; selectCount: number;
  judges: ApplicationJuryJudge[];
}
```

- [ ] **Step 1: Write failing tests** `src/lib/adminJury.test.ts`:

```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeJurySubmissions, summarizeApplicationJury } from './adminJury';

const raw = {
  submission_id: 'opp1_judge1', opportunity_id: 'opp1', judge_id: 'judge1', updated_at: '2026-12-20T10:00:00Z',
  submission: {
    id: 'opp1_judge1', opportunityId: 'opp1', opportunityTitle: 'Call', judgeId: 'judge1', judgeName: 'A. Rao',
    judgeTitle: 'Maestro', judgeAccessCode: 'JDG-X', isSubmitted: true,
    evaluations: {
      'app-1': {
        candidateId: 'app-1', candidateName: 'Gagan', totalScore: 34, maxTotalScore: 40, percentage: 85,
        rating: 5, selectionStatus: 'shortlisted', feedback: 'Excellent', evaluatedAt: '2026-12-20T09:00:00Z',
        scores: [],
      },
    },
    shortlistedCandidateIds: ['app-1'], topSelectedRemarks: [], updatedAt: '2026-12-20T10:00:00Z',
  },
};

test('normalizeJurySubmissions ignores malformed rows', () => {
  assert.equal(normalizeJurySubmissions([raw, null, { submission: 'nope' }]).length, 1);
});

test('summarizeApplicationJury aggregates judges for one application', () => {
  const subs = normalizeJurySubmissions([raw]);
  const s = summarizeApplicationJury('app-1', subs);
  assert.equal(s.ratingsCount, 1);
  assert.equal(s.averageScore, 34);
  assert.equal(s.maxScore, 40);
  assert.equal(s.percentage, 85);
  assert.equal(s.shortlistCount, 1);
  assert.equal(s.judges[0].judgeName, 'A. Rao');
  assert.equal(s.judges[0].decision, 'shortlisted');
});

test('summarizeApplicationJury returns empty summary for unrated application', () => {
  const s = summarizeApplicationJury('missing', normalizeJurySubmissions([raw]));
  assert.equal(s.ratingsCount, 0);
  assert.equal(s.averageScore, 0);
  assert.deepEqual(s.judges, []);
});
```

- [ ] **Step 2: Run to verify failure**

Run: `npm run test`
Expected: FAIL — module missing.

- [ ] **Step 3: Implement `adminJury.ts`**

```ts
import type { CandidateEvaluation, JudgeEvaluationSubmission } from '../types';

function asObject(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>) : null;
}

export function normalizeJurySubmissions(rows: unknown[]): JudgeEvaluationSubmission[] {
  const out: JudgeEvaluationSubmission[] = [];
  for (const raw of rows) {
    const row = asObject(raw);
    const sub = asObject(row?.submission);
    if (!sub || typeof sub.judgeId !== 'string' || typeof sub.judgeName !== 'string') continue;
    const evaluations = asObject(sub.evaluations);
    if (!evaluations) continue;
    out.push(sub as unknown as JudgeEvaluationSubmission);
  }
  return out;
}

export function summarizeApplicationJury(
  applicationId: string, submissions: JudgeEvaluationSubmission[]
): ApplicationJurySummary {
  let total = 0, maxTotal = 0, ratingsCount = 0, shortlistCount = 0, selectCount = 0;
  const judges: ApplicationJuryJudge[] = [];
  for (const sub of submissions) {
    const evalRaw = sub.evaluations?.[applicationId] as CandidateEvaluation | undefined;
    if (!evalRaw || typeof evalRaw.totalScore !== 'number') continue;
    const maxScore = evalRaw.maxTotalScore || 40;
    total += evalRaw.totalScore;
    maxTotal += maxScore;
    ratingsCount += 1;
    if (evalRaw.selectionStatus === 'shortlisted') shortlistCount += 1;
    if (evalRaw.selectionStatus === 'selected') selectCount += 1;
    judges.push({
      judgeId: sub.judgeId, judgeName: sub.judgeName, judgeTitle: sub.judgeTitle,
      score: evalRaw.totalScore, maxScore,
      percentage: evalRaw.percentage ?? (maxScore > 0 ? Math.round((evalRaw.totalScore / maxScore) * 100) : 0),
      rating: evalRaw.rating, decision: evalRaw.selectionStatus, feedback: evalRaw.feedback ?? '',
      strengths: evalRaw.strengths, recommendations: evalRaw.recommendations,
      evaluatedAt: evalRaw.evaluatedAt ?? sub.updatedAt,
    });
  }
  const averageScore = ratingsCount ? Math.round((total / ratingsCount) * 10) / 10 : 0;
  const maxScore = ratingsCount ? maxTotal / ratingsCount : 40;
  return {
    averageScore, maxScore,
    percentage: ratingsCount && maxScore > 0 ? Math.round((averageScore / maxScore) * 100) : 0,
    ratingsCount, shortlistCount, selectCount, judges,
  };
}
```
Ensure `ApplicationJuryJudge`/`ApplicationJurySummary` exported above.

- [ ] **Step 4: Build `ReviewDrawer.tsx`**

Props:
```ts
export function ReviewDrawer({
  application, opportunityTitle, session, onClose, onChanged,
}: {
  application: { id: string; applicant_name: string; skills?: string | null; status: string; rating: number | null; opportunity_id: string };
  opportunityTitle: string;
  session: AdminSession;
  onClose: () => void;
  onChanged: () => void;
})
```
Behavior:
- Use `canSession(session, 'applications', 'update')`, `canSession(session, 'review_notes', 'create')`, `canSession(session, 'review_notes', 'delete')`.
- On mount + `reloadKey`: run in parallel:
  - `gatewayGet<ApplicationFull>('applications', application.id)`
  - `gatewayList<JuryRow>('jury_submissions', { filters: { opportunity_id: application.opportunity_id }, pageSize: 100 })`
  - `gatewayList<ReviewNote>('review_notes', { filters: { application_id: application.id }, pageSize: 100 })`
  - set errors individually/inline; set loading false.
- `useEffect` keydown Escape → `onClose`; focus the close button via `ref` on mount (and on unmount return focus to `document.activeElement` saved on mount).
- Derived `jury = summarizeApplicationJury(application.id, normalizeJurySubmissions(juryRows))`.
- Media links: define `function mediaLinks(raw: unknown)` local that reads object with arrays `photographs` (strings), `videos`/`scripts` (`{url,title}`) and returns `{label,url}[]`; render as anchor list with `target="_blank" rel="noreferrer"`. Only render valid `https://` or `http://` URLs.
- Status/rating state initialized from fetched row; `saveReview`:
```ts
const { error } = await gatewayUpdate('applications', application.id, {
  status, rating: ratingValue === '' ? null : Number(ratingValue),
});
```
then `setReloadKey(k => k + 1); onChanged();`
- Add note:
```ts
const { error } = await gatewayCreate('review_notes', { application_id: application.id, body: noteBody.trim() });
```
validate 1..2000 chars; clear on success; reload notes; `onChanged()` (audit/list not essential but okay).
- Delete note: `gatewayDelete('review_notes', noteId)` then reload + onChanged.
- Layout: fixed inset overlay `bg-black/30`, right panel `fixed right-0 top-0 h-full w-full max-w-[600px] overflow-y-auto bg-white shadow-xl`, header with applicant avatar/name/opportunity/status pill + X close (`X` icon), sections with Tailwind tokens from existing `ui.tsx` (`Pill`, `Avatar`, `PrimaryButton`, `Field` imports? Import `Avatar`, `Pill`, `PrimaryButton` from `./ui`; define field labels locally). Responsive full width on mobile. `role="dialog" aria-modal="true" aria-label="Application review"`.

- [ ] **Step 5: Wire ApplicationsView**

- Add `reviewing` state (`ApplicationRow | null`).
- Dossier RowAction: `onClick={() => setReviewing(r)}` (always visible for `canSession(session,'applications','get')`, which all roles with the tab have).
- Keep full edit modal as Edit RowAction (Pencil icon) only if `canSession(session,'applications','update')` (admin). Delete destroyed only if `delete`.
- Render `<ReviewDrawer application={reviewing} opportunityTitle={oppTitle(reviewing.opportunity_id)} session={session} onClose={() => setReviewing(null)} onChanged={() => { load(); loadOverview(); }} />`.
- Ensure `ApplicationRow` type contains applicant_name etc. (it does).

- [ ] **Step 6: AuditView labels**

In `AuditLogView.tsx`: import `MessageSquare` icon; add `review_notes: 'MessageSquare'` handling: `ENTITY_LABEL.review_notes = 'review note'`, `ENTITY_ICON.review_notes = MessageSquare`, `portalFor('review_notes')` → `'Admin Portal'` (already default), `eventTitle`: create → `'Added review note'`, delete → `'Deleted review note'`; `categoryMeta`: create → `{label:'Review Note', tone:'orange'}`, delete → `{label:'Note Delete', tone:'red'}`.

- [ ] **Step 7: Run tests/lint/build**

Run: `npm run test && npm run lint && npm run build`
Expected: PASS.

- [ ] **Step 8: Commit**

```bash
git add src/lib/adminJury.ts src/lib/adminJury.test.ts src/admin/ReviewDrawer.tsx src/admin/ApplicationsView.tsx src/admin/AuditLogView.tsx
git commit -m "feat(admin): application review drawer with jury scores and notes"
```

---

### Task 7: Role-gated controls and bulk actions

**Files:**
- Create: `src/lib/adminBulk.ts`, `src/lib/adminBulk.test.ts`
- Modify: `src/admin/ProfilesView.tsx`, `src/admin/OpportunitiesView.tsx`, `src/admin/ApplicationsView.tsx`, `src/admin/ui.tsx` (checkbox styling optional; no new dependency)

**Interfaces:**
- Produces `runBulk(ids: string[], worker: (id: string) => Promise<{ error: string | null }>, concurrency = 4): Promise<{ succeeded: string[]; failed: { id: string; error: string }[] }>`

- [ ] **Step 1: Write failing tests** `src/lib/adminBulk.test.ts`:

```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runBulk } from './adminBulk';

test('runBulk succeeds for all ids', async () => {
  const res = await runBulk(['a', 'b', 'c'], async () => ({ error: null }));
  assert.deepEqual(res, { succeeded: ['a', 'b', 'c'], failed: [] });
});

test('runBulk records failures and continues', async () => {
  const res = await runBulk(['a', 'b', 'c'], async (id) =>
    id === 'b' ? { error: 'forbidden' } : { error: null });
  assert.deepEqual(res.succeeded, ['a', 'c']);
  assert.deepEqual(res.failed, [{ id: 'b', error: 'forbidden' }]);
});

test('runBulk respects concurrency cap', async () => {
  let active = 0, peak = 0;
  await runBulk(['1', '2', '3', '4', '5', '6'], async () => {
    active += 1; peak = Math.max(peak, active);
    await new Promise((r) => setTimeout(r, 5));
    active -= 1; return { error: null };
  }, 2);
  assert.ok(peak <= 2);
});
```

- [ ] **Step 2: Run to verify failure**

Run: `npm run test`
Expected: FAIL — module missing.

- [ ] **Step 3: Implement `adminBulk.ts`**

```ts
export async function runBulk(
  ids: string[],
  worker: (id: string) => Promise<{ error: string | null }>,
  concurrency = 4
): Promise<{ succeeded: string[]; failed: { id: string; error: string }[] }> {
  const succeeded: string[] = [];
  const failed: { id: string; error: string }[] = [];
  let cursor = 0;
  const size = Math.max(1, Math.min(concurrency, ids.length || 1));
  await Promise.all(Array.from({ length: size }, async () => {
    while (cursor < ids.length) {
      const id = ids[cursor++];
      const { error } = await worker(id);
      if (error) failed.push({ id, error }); else succeeded.push(id);
    }
  }));
  return { succeeded, failed };
}
```

- [ ] **Step 4: Permission-gate views**

- ProfilesView: `New profile` button only when `canSession(session,'profiles','create')`; Edit RowAction only when `canSession(session,'profiles','update')`; Delete icon only when `canSession(session,'profiles','delete')`. If no row actions are permitted, omit Actions `<Th>`/`<Td>` and decrement `colSpan`.
- OpportunitiesView: `Publish call` only when create; `Inspect` only when update (opens OpportunityForm); delete only when delete; adjust Actions column/colSpan if no actions.
- ApplicationsView: `New application` only when create; `Edit` only when update; delete icon only when delete (keep Dossier always).
- AuditLogView: no mutations; unchanged.
- Note the existing "Export summary"/"Download log" remain available (list permission).

- [ ] **Step 5: Applications bulk status**

In ApplicationsView:
- `const [selected, setSelected] = useState<Set<string>>(new Set());`
- Clear selection whenever `state.tab` leaves applications or `state.q/state.filter/state.page` changes: `useEffect(() => setSelected(new Set()), [state.q, state.filter, state.page]);` (page reset on search/filter already).
- If `canUpdate = canSession(session, 'applications', 'update')`: add leading checkbox `<Th>` and `<Td>` with row checkbox; header checkbox checked when all current rows selected, `aria-label="Select all applications on this page"`; row checkbox `aria-label={`Select ${r.applicant_name}`}`.
- Toolbar above table when `selected.size > 0`:
  - text `{selected.size} selected`
  - buttons `Shortlist`, `Select`, `Reject`, `Clear` (`PrimaryButton`/existing styles)
  - `applyBulk(status)`: disable buttons while busy; `const res = await runBulk([...selected], (id) => gatewayUpdate('applications', id, { status }));`; clear selection; if `res.failed.length` set error `${res.failed.length} updates failed: ${res.failed[0].error}`; else setError(null); reload list + overview.
- Increase `Table minWidth` and `EmptyRow colSpan` by 1 when checkbox column present.

- [ ] **Step 6: Opportunities bulk status**

In OpportunitiesView:
- Same selection state; clear on `state.q/state.filter/state.page` change.
- If `canSession(session,'opportunities','update')`: checkbox column + toolbar buttons `Close` (`closed`) and `Reopen` (`active`) using `runBulk(ids, id => gatewayUpdate('opportunities', id, { status }))`; reload list/overview; error handling identical.

- [ ] **Step 7: Run tests/lint/build**

Run: `npm run test && npm run lint && npm run build`
Expected: PASS.

- [ ] **Step 8: Commit**

```bash
git add src/lib/adminBulk.ts src/lib/adminBulk.test.ts src/admin/ProfilesView.tsx src/admin/OpportunitiesView.tsx src/admin/ApplicationsView.tsx
git commit -m "feat(admin): role-gated controls and bulk status actions"
```

---

### Task 8: Final verification and runbook check

**Files:**
- Modify: `README.md` (if not fully covered in Task 1)

- [ ] **Step 1: Run full checks**

Run: `npm run lint && npm run test && npm run build`
Expected: all pass, tests include new `adminUrl`, `adminJury`, `adminBulk`, and gateway contract cases.

- [ ] **Step 2: Confirm runbook contains**

- bootstrap SQL for `admin_members`
- role capability matrix
- `supabase functions deploy portal-gateway`
- manual QA steps: unseeded account denied; reviewer has no Audit tab and cannot delete notes; auditor read-only; admin full; URL refresh/back; drawer jury scores; bulk status.

- [ ] **Step 3: Final commit**

```bash
git add README.md
git commit -m "docs(admin): Phase 1 role setup and verification checklist"
```

---

## Manual QA matrix (after gateway deploy + admin SQL)

| Check | Admin | Reviewer | Auditor | Unseeded |
|---|---|---|---|---|
| Session loads | yes | yes | yes | error screen |
| Audit tab visible | yes | no | yes | n/a |
| Create/edit/delete profiles | yes | no | no | n/a |
| Create/edit opportunities | yes | no | no | n/a |
| Application Dossier drawer | yes | yes | yes | n/a |
| Save application status/rating | yes | yes | no | n/a |
| Add review note | yes | yes | no | n/a |
| Delete review note | yes | no | no | n/a |
| Bulk application status | yes | yes | no | n/a |
| Bulk opportunity close/reopen | yes | no | no | n/a |
| URL state survives refresh/back | yes | yes | yes | n/a |
