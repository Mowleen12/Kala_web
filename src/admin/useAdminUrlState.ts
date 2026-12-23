import { useCallback, useEffect, useRef, useState } from 'react';
import {
  parseAdminUrl,
  updateAdminUrl,
  withAdminState,
  type AdminListState,
  type AdminListUpdate,
} from '../lib/adminUrl';

export function useAdminUrlState(): [AdminListState, AdminListUpdate] {
  const [state, setState] = useState<AdminListState>(() =>
    parseAdminUrl(typeof window === 'undefined' ? '' : window.location.search)
  );
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    const onPop = () => {
      const next = parseAdminUrl(window.location.search);
      stateRef.current = next;
      setState(next);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const update = useCallback<AdminListUpdate>((patch, mode) => {
    const prev = stateRef.current;
    const next = withAdminState(prev, patch);
    stateRef.current = next;
    const resolved = mode ?? (patch.tab !== undefined && patch.tab !== prev.tab ? 'push' : 'replace');
    updateAdminUrl(next, resolved);
    setState(next);
  }, []);

  return [state, update];
}
