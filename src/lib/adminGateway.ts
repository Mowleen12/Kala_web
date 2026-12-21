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
