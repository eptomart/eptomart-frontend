// The Eptomart logo with the live festival's touches: an emoji perched on the corner (🎅 Santa hat style)
// and a small "Holiday Season" style pill. Renders the plain logo when no theme (or no decoration) is live.
import { useFestival } from '../../utils/theme';

export default function FestiveLogo({ height = 34, showBadge = true }) {
  const t = useFestival();
  return (
    <span className="relative inline-flex items-center gap-1.5" style={{ lineHeight: 0 }}>
      <span className="relative inline-block" style={{ lineHeight: 0 }}>
        <img src="/logo-v3.png?v=3" alt="Eptomart" style={{ height, width: 'auto', objectFit: 'contain', display: 'block' }} />
        {t?.logoEmoji && (
          <span aria-hidden="true" className="absolute select-none" style={{ left: -height * 0.12, top: -height * 0.34, fontSize: height * 0.62, transform: 'rotate(-18deg)', lineHeight: 1 }}>{t.logoEmoji}</span>
        )}
      </span>
      {showBadge && t?.badge && (
        <span className="px-2 py-0.5 rounded-full text-[10px] sm:text-[11px] font-extrabold whitespace-nowrap text-white"
          style={{ lineHeight: 1.3, background: 'linear-gradient(135deg, var(--brand,#f4941c), rgb(var(--c-green-600,63 128 44)))' }}>{t.badge}</span>
      )}
    </span>
  );
}
