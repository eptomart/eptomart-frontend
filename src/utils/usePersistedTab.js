// Keeps the selected tab across a browser refresh: remembered in the URL (?tab=) and in sessionStorage.
import { useCallback, useState } from 'react';

export default function usePersistedTab(key, initial, allowed) {
  const [tab, setTabState] = useState(() => {
    let v = null;
    try { v = new URLSearchParams(window.location.search).get('tab') || sessionStorage.getItem(`tab:${key}`); } catch { /* ignore */ }
    return v && (!allowed || allowed.includes(v)) ? v : initial;
  });
  const setTab = useCallback((t) => {
    setTabState(t);
    try {
      sessionStorage.setItem(`tab:${key}`, t);
      const u = new URL(window.location.href); u.searchParams.set('tab', t);
      window.history.replaceState(window.history.state, '', u);
    } catch { /* ignore */ }
  }, [key]);
  return [tab, setTab];
}
