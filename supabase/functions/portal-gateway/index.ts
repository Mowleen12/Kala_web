import { createClient } from 'npm:@supabase/supabase-js@2';
// supabase-js does not re-export jwtDecode (auth-js dropped it) — named-import
// failure here links the module graph wrong and the function never boots.
import { jwtDecode } from 'npm:jwt-decode@4';
import {
  parseGatewayRequest,
  ENTITY_COLUMNS,
  DATE_COLUMNS,
  can,
  permissionsFor,
  restrictPayloadForRole,
  type GatewayRequest,
  type AdminRole,
} from './core.ts';

const portalUrl = Deno.env.get('PORTAL_SUPABASE_URL') ?? '';
const portalServiceKey = Deno.env.get('PORTAL_SERVICE_ROLE_KEY') ?? '';
const adminServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const adminUrl = Deno.env.get('SUPABASE_URL') ?? '';

// Browser calls come from the admin site on another origin — every response
// (including the OPTIONS preflight) must carry CORS headers.
const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...CORS_HEADERS },
  });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }
  if (req.method !== 'POST') return json({ error: 'Method not allowed.' }, 405);
  if (!portalUrl || !portalServiceKey || !adminServiceKey || !adminUrl) {
    return json({ error: 'Gateway secrets are not configured.' }, 500);
  }

  // verify_jwt (platform) already proved this is an admin-project session.
  // Decode it for the audit identity, then require an explicit role row.
  let adminId = 'unknown';
  let decodedEmail: string | undefined;
  try {
    const auth = req.headers.get('Authorization') ?? '';
    const claims = jwtDecode(auth.replace(/^Bearer\s+/i, ''));
    adminId = (claims as Record<string, unknown>).sub as string ?? 'unknown';
    decodedEmail = (claims as Record<string, unknown>).email as string | undefined;
  } catch {
    return json({ error: 'Invalid session.' }, 401);
  }

  const portal = createClient(portalUrl, portalServiceKey, { auth: { persistSession: false } });
  const admin = createClient(adminUrl, adminServiceKey, { auth: { persistSession: false } });

  const { data: member, error: memberError } = await admin
    .from('admin_members')
    .select('role, email')
    .eq('user_id', adminId)
    .maybeSingle();
  if (memberError) return json({ error: 'Admin role lookup failed.' }, 500);
  if (!member) {
    return json({ error: 'Your account has no admin role. Ask an owner to add you.' }, 403);
  }
  const role = member.role as AdminRole;
  const adminEmail: string | null = decodedEmail ?? (member.email as string | null) ?? null;

  let parsed;
  try {
    parsed = parseGatewayRequest(await req.json());
  } catch {
    return json({ error: 'Invalid JSON body.' });
  }
  if (!parsed.ok) return json({ error: parsed.error });
  const request = parsed.request;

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

  try {
    const result = await handle(portal, admin, request, { id: adminId, email: adminEmail });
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
  req: GatewayRequest,
  actor: { id: string; email: string | null }
): Promise<HandlerResult> {
  const cols = ENTITY_COLUMNS[req.entity];
  // audit rows and review notes live in the ADMIN project; portal reads and
  // writes use the portal project.
  const isAudit = req.entity === 'audit_log';
  const isNotes = req.entity === 'review_notes';
  const isJury = req.entity === 'jury_submissions';
  const db = isAudit || isNotes ? admin : portal;
  const table = isAudit ? 'admin_audit_log'
    : isNotes ? 'admin_review_notes'
    : isJury ? 'judge_event_submissions'
    : req.entity;

  if (req.action === 'list') {
    // profiles and jury submissions have no created_at — order by updated_at there.
    const orderCol = req.entity === 'profiles' || isJury ? 'updated_at' : 'created_at';
    const pageSize = req.pageSize ?? 25;
    const from = ((req.page ?? 1) - 1) * pageSize;
    let q = db
      .from(table)
      .select(cols.readable.join(','), { count: 'exact' })
      .range(from, from + pageSize - 1)
      .order(orderCol, { ascending: false });

    if (req.search && cols.searchable.length) {
      const term = req.search.replace(/[%_,()]/g, '');
      q = q.or(cols.searchable.map((c) => `${c}.ilike.%${term}%`).join(','));
    }
    for (const [k, v] of Object.entries(req.filters ?? {})) q = q.eq(k, v);
    const dateCol = DATE_COLUMNS[req.entity];
    if (dateCol && req.dateFrom) q = q.gte(dateCol, req.dateFrom);
    if (dateCol && req.dateTo) q = q.lte(dateCol, req.dateTo);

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
