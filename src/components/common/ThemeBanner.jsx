// Slim festive strip at the very top of customer pages. Dismissible for the session.
import { useState } from 'react';
import { Link } from 'react-router-dom';

export default function ThemeBanner({ theme }) {
  const key = `eptomart_theme_banner_${theme._id || theme.name}_${theme.updatedAt || ''}`;
  const [closed, setClosed] = useState(() => { try { return sessionStorage.getItem(key) === '1'; } catch { return false; } });
  if (!theme.banner?.enabled || !theme.banner.text || closed) return null;
  const inner = <span className="truncate">{theme.emoji ? `${theme.emoji} ` : ''}{theme.banner.text}</span>;
  return (
    <div className="relative z-[60] text-white text-[12px] sm:text-sm font-semibold text-center px-8 py-1.5 flex items-center justify-center"
      style={{ background: `linear-gradient(90deg, rgb(var(--c-primary-600)), rgb(var(--c-primary-500)), rgb(var(--c-indigo-600)))` }}>
      {theme.banner.link
        ? (theme.banner.link.startsWith('http') ? <a href={theme.banner.link} className="truncate underline-offset-2 hover:underline">{inner}</a> : <Link to={theme.banner.link} className="truncate hover:underline">{inner}</Link>)
        : inner}
      <button aria-label="Dismiss" onClick={() => { try { sessionStorage.setItem(key, '1'); } catch { /* ignore */ } setClosed(true); }}
        className="absolute right-2 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full text-white/80 hover:bg-white/20 text-base leading-none">×</button>
    </div>
  );
}
