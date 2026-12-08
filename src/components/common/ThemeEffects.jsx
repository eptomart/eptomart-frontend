// Light festive animation over the page: snow, confetti, sparkles, lanterns, hearts, flowers.
// Pure CSS, a few dozen elements, never blocks taps, paused when the tab is hidden, hidden for reduced-motion.
import { useEffect, useMemo, useState } from 'react';

const GLYPHS = {
  snow: ['❄', '❅', '❆'], sparkle: ['✨', '⭐', '✦'], lanterns: ['🪔', '✨', '🏮'], hearts: ['❤️', '💖', '💗'], flowers: ['🌸', '🌼', '🌺'],
};
const CONFETTI = ['#ef4444', '#f59e0b', '#22c55e', '#3b82f6', '#a855f7', '#ec4899'];
const rand = (a, b) => a + Math.random() * (b - a);

export default function ThemeEffects({ effect, intensity = 'low' }) {
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    const on = () => setPaused(document.hidden);
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, []);

  const items = useMemo(() => {
    if (!effect || effect === 'none') return [];
    const small = typeof window !== 'undefined' && window.innerWidth < 500;
    const n = Math.max(4, Math.round((intensity === 'medium' ? 12 : 6) * (small ? 0.7 : 1)));   // a gentle sprinkle, not a blizzard
    const rising = effect === 'lanterns' || effect === 'hearts';
    return Array.from({ length: n }, (_, i) => ({
      id: i, up: rising,
      left: rand(0, 100), delay: -rand(0, 14), dur: rand(effect === 'confetti' ? 9 : 16, effect === 'confetti' ? 14 : 26),
      size: effect === 'confetti' ? rand(5, 8) : rand(9, 15), drift: rand(-40, 40), spin: rand(-540, 540),
      glyph: effect === 'confetti' ? null : GLYPHS[effect]?.[i % (GLYPHS[effect]?.length || 1)],
      color: CONFETTI[i % CONFETTI.length],
    }));
  }, [effect, intensity]);

  if (!items.length) return null;
  return (
    <div className={`fx-layer ${effect === 'snow' ? 'fx-snow' : ''} ${paused ? 'fx-paused' : ''}`} aria-hidden="true">
      {items.map(p => (
        <span key={p.id} className={`fx-p ${p.up ? 'fx-up' : ''}`}
          style={{ left: `${p.left}%`, animationDuration: `${p.dur}s`, animationDelay: `${p.delay}s`, fontSize: p.size, '--fx-drift': `${p.drift}px`, '--fx-spin': `${p.spin}deg`,
            ...(effect === 'snow' && p.id % 2 === 1 ? { width: p.size * 0.55, height: p.size * 0.55, background: '#fff', borderRadius: '50%', boxShadow: '0 0 4px 1px rgba(255,255,255,.9), 0 0 0 1px rgba(150,180,225,.45)' } : (p.glyph ? {} : { width: p.size, height: p.size * 0.55, background: p.color, borderRadius: 2 })) }}>
          {effect === 'snow' && p.id % 2 === 1 ? null : p.glyph}
        </span>
      ))}
    </div>
  );
}
