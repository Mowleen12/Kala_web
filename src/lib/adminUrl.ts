export type AdminTab = 'profiles' | 'opportunities' | 'applications' | 'audit';

export interface AdminListState {
  tab: AdminTab;
  q: string;
  filter: string;
  page: number;
}

export type AdminListUpdate = (
  patch: Partial<AdminListState>,
  mode?: 'push' | 'replace'
) => void;

const TABS: AdminTab[] = ['profiles', 'opportunities', 'applications', 'audit'];

export function parseAdminUrl(search: string): AdminListState {
  const params = new URLSearchParams(search);
  const rawTab = params.get('tab');
  const tab = TABS.includes(rawTab as AdminTab) ? (rawTab as AdminTab) : 'profiles';
  const rawPage = Number.parseInt(params.get('page') ?? '', 10);
  return {
    tab,
    q: params.get('q') ?? '',
    filter: params.get('filter') ?? '',
    page: Number.isFinite(rawPage) && rawPage >= 1 ? rawPage : 1,
  };
}

export function buildAdminSearch(state: AdminListState): string {
  const params = new URLSearchParams();
  if (state.tab !== 'profiles') params.set('tab', state.tab);
  if (state.q) params.set('q', state.q);
  if (state.filter) params.set('filter', state.filter);
  if (state.page > 1) params.set('page', String(state.page));
  const query = params.toString();
  return query ? `?${query}` : '';
}

export function withAdminState(
  current: AdminListState,
  patch: Partial<AdminListState>
): AdminListState {
  const next: AdminListState = { ...current, ...patch };
  if (
    (patch.q !== undefined && patch.q !== current.q) ||
    (patch.filter !== undefined && patch.filter !== current.filter)
  ) {
    next.page = patch.page ?? 1;
  }
  next.page = Math.max(1, Math.floor(next.page || 1));
  return next;
}

export function updateAdminUrl(state: AdminListState, mode: 'push' | 'replace'): void {
  if (typeof window === 'undefined') return;
  const url = `${window.location.pathname}${buildAdminSearch(state)}${window.location.hash}`;
  if (mode === 'push') window.history.pushState(null, '', url);
  else window.history.replaceState(null, '', url);
}
