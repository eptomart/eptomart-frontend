import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import { Toaster } from 'react-hot-toast';
import App from './App';
import './index.css';

// ============================================
// CHUNK-LOAD FAILURE AUTO-RECOVERY
// After a new deploy, a browser tab that already has the app open (or one
// serving a stale cached index.html) can try to fetch a hashed JS chunk
// filename that no longer exists (e.g. "Home-<oldhash>.js"), throwing
// "Failed to fetch dynamically imported module". Previously this only ever
// surfaced as the ErrorBoundary's static "App Error" card below, requiring
// the user to notice and tap Reload themselves.
//
// This is purely a client-side safety net — it does one automatic reload
// (guarded by sessionStorage so it can never loop) and otherwise falls
// through to the same ErrorBoundary UI unchanged if the reload doesn't help.
// ============================================
// Different browsers phrase a stale-chunk failure differently:
//  - Chrome/Edge/Firefox: "Failed to fetch dynamically imported module" / "Loading chunk ... failed"
//  - Safari/iOS (incl. PWA/WebKit webview): "'text/html' is not a valid JavaScript MIME type" —
//    Vercel's catch-all rewrite serves index.html (200, text/html) for a missing hashed chunk
//    file, and Safari reports that as a MIME-type error rather than a fetch failure.
const CHUNK_ERROR_PATTERN = /dynamically imported module|loading chunk|failed to fetch|not a valid javascript mime type|mime type|unexpected token '<'/i;
const CHUNK_RELOAD_FLAG = 'eptomart_chunk_reload_attempted';

function isChunkLoadError(error) {
  const msg = error?.message || String(error || '');
  return CHUNK_ERROR_PATTERN.test(msg);
}

// A plain location.reload() in an iOS WKWebView / home-screen app often
// re-serves the SAME cached index.html (which points at JS chunk files a new
// deploy has deleted -> "'text/html' is not a valid JavaScript MIME type").
// Navigating to the same URL with a throw-away query param forces a genuinely
// fresh index.html, after clearing service workers + Cache Storage.
function hardReload() {
  const go = () => {
    try {
      const u = new URL(window.location.href);
      u.searchParams.set('_r', Date.now().toString(36));
      window.location.replace(u.toString());
    } catch { window.location.reload(); }
  };
  const jobs = [];
  if ('serviceWorker' in navigator) {
    jobs.push(navigator.serviceWorker.getRegistrations().then(r => Promise.all(r.map(x => x.unregister()))).catch(() => {}));
  }
  if ('caches' in window) {
    jobs.push(caches.keys().then(k => Promise.all(k.map(x => caches.delete(x)))).catch(() => {}));
  }
  Promise.race([Promise.all(jobs), new Promise(res => setTimeout(res, 1500))]).then(go);
}

function tryAutoReloadOnce() {
  try {
    // Loop guard: no second automatic reload within a minute. (It used to be once per SESSION, so an app left open for days
    // used its single retry on the first deploy and showed the error card on every later one.)
    const last = Number(sessionStorage.getItem(CHUNK_RELOAD_FLAG)) || 0;
    if (last && Date.now() - last < 60000) return false;
    sessionStorage.setItem(CHUNK_RELOAD_FLAG, String(Date.now()));

    // Don't just reload — if a stale service worker (from before this app's
    // caching fixes) is what's actually serving the broken chunk, a plain
    // reload re-requests through that SAME worker and gets the SAME stale
    // response forever. Unregister any SW and wipe its caches first so the
    // reload below is guaranteed to be a real, uncontrolled network fetch.
    // Best-effort and non-blocking: fire the reload immediately regardless
    // of whether this cleanup finishes, so a hung/unsupported API can never
    // delay recovery.
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.getRegistrations()
        .then(regs => Promise.all(regs.map(r => r.unregister())))
        .catch(() => {});
    }
    if ('caches' in window) {
      caches.keys().then(keys => Promise.all(keys.map(k => caches.delete(k)))).catch(() => {});
    }

    hardReload();
    return true;
  } catch {
    return false; // sessionStorage unavailable (e.g. private mode) — fall through to manual UI
  }
}

// Once the app has stayed up for a while the last recovery clearly worked — forget it so the next deploy can recover too.
setTimeout(() => { try { sessionStorage.removeItem(CHUNK_RELOAD_FLAG); } catch { /* ignore */ } }, 20000);

// Vite fires this on the window when a dynamic import() it manages fails to
// load — catches cases that never reach a React render (e.g. route preloading).
window.addEventListener('vite:preloadError', (event) => {
  console.warn('[Eptomart] vite:preloadError — attempting one automatic reload', event.payload);
  if (tryAutoReloadOnce()) event.preventDefault();
});

// ============================================
// STALE SERVICE-WORKER AUTO-UPDATE
// This project previously shipped service workers with a cache-first
// strategy. Any device that installed/opened the app while one of those was
// active can be stuck forever: the old SW intercepts EVERY request —
// including the reload triggered above — and keeps serving its own cached
// (now-broken) index.html + JS chunks, regardless of what's actually
// deployed. A plain reload does nothing for these users because it never
// leaves the old SW's cache.
//
// The current public/sw.js (v3+) is network-first and self-cleaning on
// install/activate, but that only helps once the browser actually swaps
// the OLD worker out for it. This forces that check on every load and,
// the moment a new worker takes control, does exactly one reload so the
// tab picks up current code instead of the user being stuck on the "App
// Error" card indefinitely.
// ============================================
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.getRegistrations()
    .then(regs => regs.forEach(reg => reg.update().catch(() => {})))
    .catch(() => {});

  let swControllerChanged = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (swControllerChanged) return; // never loop
    swControllerChanged = true;
    console.warn('[Eptomart] New service worker took control — reloading to pick up current build');
    window.location.reload();
  });
}

// ============================================
// ERROR BOUNDARY — catches ALL React crashes
// Shows visible error instead of blank page
// ============================================
class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, info) {
    console.error('[Eptomart] React crash:', error, info);
    // A failed lazy()/dynamic-import chunk surfaces here as a normal render
    // error. Try one silent auto-reload before falling back to the visible
    // "App Error" card — most users hitting this never need to see it at all.
    if (isChunkLoadError(error)) {
      tryAutoReloadOnce();
    }
  }

  render() {
    if (this.state.hasError) {
      const msg = this.state.error?.message || String(this.state.error);
      const stack = this.state.error?.stack || '';
      return (
        <div style={{
          padding: '24px',
          fontFamily: 'monospace',
          background: '#fee2e2',
          color: '#991b1b',
          borderRadius: '8px',
          margin: '20px',
          maxWidth: '600px',
        }}>
          <h2 style={{ margin: '0 0 12px', fontSize: '18px' }}>⚠️ App Error</h2>
          <p style={{ margin: '0 0 8px', fontWeight: 'bold', fontSize: '14px' }}>{msg}</p>
          <pre style={{
            margin: '0',
            fontSize: '11px',
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-all',
            maxHeight: '200px',
            overflow: 'auto',
            background: '#fecaca',
            padding: '8px',
            borderRadius: '4px',
          }}>{stack.slice(0, 800)}</pre>
          <button
            onClick={() => { try { sessionStorage.removeItem(CHUNK_RELOAD_FLAG); } catch {} hardReload(); }}
            style={{
              marginTop: '16px',
              padding: '10px 20px',
              background: '#f97316',
              color: 'white',
              border: 'none',
              borderRadius: '6px',
              fontSize: '14px',
              cursor: 'pointer',
            }}
          >
            Reload Page
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

// Hide splash after minimum display time
if (typeof window.__hideSplash === 'function') window.__hideSplash();

ReactDOM.createRoot(document.getElementById('root')).render(
  <ErrorBoundary>
    <HelmetProvider>
      <BrowserRouter>
        <App />
        <Toaster
          position="top-center"
          reverseOrder={false}
          gutter={8}
          toastOptions={{
            duration: 3000,
            style: { fontSize: '14px', maxWidth: '350px' },
            success: { iconTheme: { primary: '#f97316', secondary: '#fff' } },
          }}
        />
      </BrowserRouter>
    </HelmetProvider>
  </ErrorBoundary>
);
