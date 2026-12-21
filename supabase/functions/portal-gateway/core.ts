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
