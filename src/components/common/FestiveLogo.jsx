// The Eptomart logo with the live festival's touches: an emoji perched on the corner (🎅 Santa hat style)
// and a small "Holiday Season" style pill (large screens only — on phones/tablets it would push the Login button off the header). Renders the plain logo when no theme (or no decoration) is live.
import { useFestival } from '../../utils/theme';

export default function FestiveLogo({ height = 34, showBadge = true }) {
  const t = useFestival();
  return (
    <span className="relative inline-flex items-center gap-1 min-w-0" style={{ lineHeight: 0 }}>
      <span className="relative inline-block" style={{ lineHeight: 0 }}>
        <img src="/logo-v3.png?v=3" alt="Eptomart" style={{ height, width: 'auto', objectFit: 'contain', display: 'block' }} />
      </span>
      {t?.logoEmoji && (
        <span aria-hidden="true" className="select-none xm-logo-emoji" style={{ fontSize: height * 0.62, lineHeight: 1 }}>{t.logoEmoji}</span>
      )}
      {showBadge && t?.badge && (
        <span className="hidden lg:inline-block px-2 py-0.5 rounded-full text-[11px] font-extrabold whitespace-nowrap text-white"
          style={{ lineHeight: 1.3, background: 'linear-gradient(135deg, var(--brand,#f4941c), rgb(var(--c-green-600,63 128 44)))' }}>{t.badge}</span>
      )}
    </span>
  );
}
