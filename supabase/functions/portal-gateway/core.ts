// Shared contract between the browser admin client and the Edge handler.
// Imported by index.ts (Deno) and by node:test — keep it Deno-free.

export type Entity =
  | 'profiles'
  | 'opportunities'
  | 'applications'
  | 'audit_log'
  | 'jury_submissions'
  | 'review_notes'
  | 'session';
export type Action = 'list' | 'get' | 'create' | 'update' | 'delete';
export type AdminRole = 'admin' | 'reviewer' | 'auditor';

export interface GatewayRequest {
  entity: Entity;
  action: Action;
  id?: string;
  search?: string;
  filters?: Record<string, string | number | boolean>;
  dateFrom?: string;  // ISO timestamp, inclusive
  dateTo?: string;    // ISO timestamp, inclusive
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
};

export const DATE_COLUMNS: Partial<Record<Entity, string>> = {
  profiles: 'updated_at',
  opportunities: 'created_at',
  applications: 'created_at',
  audit_log: 'created_at',
};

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
  role: AdminRole,
  entity: Entity,
  payload: Record<string, unknown>
): Record<string, unknown> {
  if (role === 'admin' || entity !== 'applications') return payload;
  const out: Record<string, unknown> = {};
  for (const k of ['status', 'rating'] as const) {
    if (k in payload) out[k] = payload[k];
  }
  return out;
}

const ENTITIES = new Set<Entity>([
  'profiles',
  'opportunities',
  'applications',
  'audit_log',
  'jury_submissions',
  'review_notes',
  'session',
]);
const ACTIONS = new Set<Action>(['list', 'get', 'create', 'update', 'delete']);

export function isActionAllowed(entity: Entity, action: Action): boolean {
  if (!ACTIONS.has(action)) return false;
  if (entity === 'audit_log') return action === 'list';
  if (entity === 'jury_submissions') return action === 'list';
  if (entity === 'session') return action === 'get';
  if (entity === 'review_notes') {
    return action === 'list' || action === 'create' || action === 'delete';
  }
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
  if (entity === 'session' && action === 'get') {
    return { ok: true, request: { entity, action } };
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

  if (action === 'list' && DATE_COLUMNS[entity]) {
    for (const key of ['dateFrom', 'dateTo'] as const) {
      const value = b[key];
      if (value === undefined || value === null) continue;
      if (typeof value !== 'string' || Number.isNaN(Date.parse(value))) {
        return { ok: false, error: `${key} must be an ISO timestamp.` };
      }
      request[key] = value;
    }
  }

  if (entity === 'review_notes' && action === 'create') {
    const raw = b.payload as Record<string, unknown>;
    const applicationId = typeof raw.application_id === 'string' ? raw.application_id.trim() : '';
    const noteBody = typeof raw.body === 'string' ? raw.body.trim() : '';
    if (!applicationId || !noteBody || noteBody.length > 2000) {
      return {
        ok: false,
        error: 'application_id and a body of 1–2000 characters are required.',
      };
    }
    request.payload = { application_id: applicationId, body: noteBody };
    return { ok: true, request };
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
