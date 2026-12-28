// After a browser REFRESH, put the page back to the exact scroll position (the same "line") instead of the top.
// Positions are saved per page (path + ?tab) in sessionStorage; restoring waits for the content to load and stops if the user scrolls.
import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

export default function RefreshRestore() {
  const { pathname, search } = useLocation();
  const key = `scroll:${pathname}${search}`;

  useEffect(() => {
    let timer = null;
    const onScroll = () => {
      clearTimeout(timer);
      timer = setTimeout(() => { try { sessionStorage.setItem(key, String(Math.round(window.scrollY))); } catch { /* ignore */ } }, 120);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => { clearTimeout(timer); window.removeEventListener('scroll', onScroll); };
  }, [key]);

  useEffect(() => {
    if (window.__scrollRestoreDone) return undefined;
    window.__scrollRestoreDone = true;
    let isReload = false;
    try { isReload = performance.getEntriesByType('navigation')[0]?.type === 'reload'; } catch { /* ignore */ }
    let target = 0;
    try { target = Number(sessionStorage.getItem(key)) || 0; } catch { /* ignore */ }
    if (!isReload || target <= 0) return undefined;
    let tries = 0; let cancelled = false;
    const stop = () => { cancelled = true; };
    window.addEventListener('wheel', stop, { once: true, passive: true });
    window.addEventListener('touchstart', stop, { once: true, passive: true });
    const tick = () => {
      if (cancelled) return;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      if (max >= target - 2) { window.scrollTo(0, target); if (Math.abs(window.scrollY - target) < 4 || tries > 30) return; }
      if (++tries > 30) { window.scrollTo(0, Math.min(target, Math.max(0, max))); return; }
      setTimeout(tick, 150);
    };
    setTimeout(tick, 200);
    return undefined;
  }, []);   // eslint-disable-line react-hooks/exhaustive-deps

  return null;
}
