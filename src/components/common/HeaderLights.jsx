// Twinkling string lights hanging under the header (festival property "lights"). Decorative only.
import { useFestival } from '../../utils/theme';

export default function HeaderLights() {
  const t = useFestival();
  if (!t?.lights) return null;
  const cols = [t.primary, t.secondary || '#43a047', t.accent, '#ffd54f'].filter(Boolean);
  const n = 28;
  return (
    <div aria-hidden="true" className="absolute left-0 right-0 pointer-events-none overflow-hidden" style={{ top: '100%', height: 22, zIndex: 1 }}>
      <div className="absolute left-0 right-0" style={{ top: 0, height: 2, background: 'rgba(0,0,0,0.35)' }} />
      <div className="flex justify-between px-1">
        {Array.from({ length: n }).map((_, i) => (
          <span key={i} className="fx-bulb" style={{ background: cols[i % cols.length], boxShadow: `0 0 8px 2px ${cols[i % cols.length]}`, animationDelay: `${(i % 7) * 0.25}s`, marginTop: i % 2 ? 4 : 1 }} />
        ))}
      </div>
    </div>
  );
}
