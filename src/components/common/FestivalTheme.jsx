// Mounts the festival theme for the whole app: fetches the live theme, applies its colours instantly,
// shows the festive banner and the light animation. Renders nothing when no theme is live.
import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import api from '../../utils/api';
import { applyTheme, clearTheme, readCache, writeCache, getPreview, setPreview, publishTheme } from '../../utils/theme';
import ThemeBanner from './ThemeBanner';
import ThemeEffects from './ThemeEffects';
import FestiveMascot from './FestiveMascot';

// Staff / admin work screens stay plain (no banner or falling confetti over work tools)
const plainScreen = (p) => p.startsWith('/admin') || p.startsWith('/seller') || p.startsWith('/express/manager') || p.startsWith('/express/owner') || p.startsWith('/express/pos') || p.startsWith('/procurement')
  || p.startsWith('/koyambedu/seller') || p.startsWith('/eptofresh/seller');

export default function FestivalTheme() {
  const { pathname } = useLocation();
  const [theme, setTheme] = useState(() => getPreview() || readCache()?.theme || null);

  useEffect(() => {
    const preview = getPreview();
    if (preview) { applyTheme(preview); setTheme(preview); publishTheme(preview); return; }
    const cached = readCache()?.theme; if (cached) { applyTheme(cached); publishTheme(cached); }   // (index.html already did this before paint)
    let off = false;
    api.get('/theme/active').then(({ data }) => {
      if (off) return;
      const t = data.theme || null;
      if (JSON.stringify(t) !== JSON.stringify(cached || null)) { t ? applyTheme(t) : clearTheme(); }
      writeCache(t); setTheme(t); publishTheme(t);
    }).catch(() => {});
    return () => { off = true; };
  }, []);

  // ?santa=1 forces Santa on (for testing, even without a live theme)
  const forceSanta = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('santa') === '1';
  if (!theme && !forceSanta) return null;
  const preview = !!getPreview();
  if (!theme) return <FestiveMascot preview force />;   // ?santa=1 with no live theme: just test Santa
  return (
    <>
      {preview && (
        <div className="fixed top-0 inset-x-0 z-[9999] bg-black text-white text-xs text-center py-1.5 flex items-center justify-center gap-3">
          Previewing “{theme.name}” on this device only
          <button onClick={() => { setPreview(null); clearTheme(); window.location.reload(); }} className="underline font-bold">Exit preview</button>
        </div>
      )}
      {!plainScreen(pathname) && <ThemeBanner theme={theme} />}
      {/* falling effect only on the landing screens — never over product lists, carts or checkout */}
      {['/', '/express', '/koyambedu'].includes(pathname.replace(/\/+$/, '') || '/') && <ThemeEffects effect={theme.effect} intensity={theme.effectIntensity} />}
      {!plainScreen(pathname) && (theme.mascot === 'santa' || forceSanta) && <FestiveMascot message={theme.mascotMessage} image={theme.mascotImage} preview={preview || forceSanta} force={forceSanta} />}
    </>
  );
}
