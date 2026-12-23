import { adminSupabase } from './adminSupabase';

export type GatewayEntity =
  | 'profiles'
  | 'opportunities'
  | 'applications'
  | 'audit_log'
  | 'jury_submissions'
  | 'review_notes'
  | 'session';
export type GatewayAction = 'list' | 'get' | 'create' | 'update' | 'delete';
export type AdminRole = 'admin' | 'reviewer' | 'auditor';

export interface AdminSession {
  admin_id: string;
  email: string | null;
  role: AdminRole;
  permissions: Partial<Record<GatewayEntity, GatewayAction[]>>;
}

export interface ListOptions {
  search?: string;
  filters?: Record<string, string | number | boolean>;
  dateFrom?: string;
  dateTo?: string;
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
  if (opts.dateFrom) body.dateFrom = opts.dateFrom;
  if (opts.dateTo) body.dateTo = opts.dateTo;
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

export function canSession(
  session: AdminSession | null,
  entity: GatewayEntity,
  action: GatewayAction
): boolean {
  return session?.permissions?.[entity]?.includes(action) ?? false;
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
  if (error) return { data: null, error: await extractHttpError(error) };
  if (data && typeof data === 'object' && typeof (data as { error?: string }).error === 'string') {
    return { data: null, error: (data as { error: string }).error };
  }
  return { data: data as Record<string, unknown>, error: null };
}

export async function gatewaySession(): Promise<{
  session: AdminSession | null;
  error: string | null;
}> {
  const { data, error } = await invoke('session', 'get');
  return { session: (data?.row as AdminSession) ?? null, error };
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

export async function gatewayListAll<T = Record<string, unknown>>(
  entity: GatewayEntity,
  opts: ListOptions = {},
  cap = 1000
): Promise<{ rows: T[]; count: number; error: string | null }> {
  const rows: T[] = [];
  let count = 0;
  for (let page = 1; page <= 20; page += 1) {
    const res = await gatewayList<T>(entity, { ...opts, page, pageSize: 100 });
    if (res.error) return { rows, count: res.count || count, error: res.error };
    rows.push(...res.rows);
    count = res.count;
    // ponytail: cap at 1000 rows for browser charts; aggregate in SQL if lists grow past that.
    if ((count > 0 && rows.length >= count) || res.rows.length < 100 || rows.length >= cap) break;
  }
  return { rows, count, error: null };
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
