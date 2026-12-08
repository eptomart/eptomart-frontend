// Santa's sleigh flies across the screen now and then (festival theme "mascot"). Tap it for a surprise message.
// Self-contained SVG + CSS (no downloads), pointer-events only on the sleigh, never over staff screens, off for reduced-motion.
import { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';

const FLIGHT_MS = 9000;            // one crossing
const FIRST_MS = 7000;             // first appearance after load
const GAP_MS = [45000, 80000];     // random wait between flights
const MAX_PER_SESSION = 5;

// Made from native emoji (crisp, polished art on iPhone and Android): reindeer lead, Santa rides the sleigh, sparkles trail behind.
// Flies right → left so the reindeer face the way they travel.
const Sleigh = () => (
  <span className="xm-rig" aria-hidden="true">
    <span className="xm-deer">🦌</span>
    <span className="xm-deer xm-deer2">🦌</span>
    <span className="xm-sled">🛷<span className="xm-santa">🎅</span><span className="xm-gift">🎁</span></span>
    <span className="xm-trail"><i>✨</i><i>⭐</i><i>✨</i><i>❄️</i></span>
  </span>
);

export default function FestiveMascot({ message }) {
  const [flying, setFlying] = useState(false);
  const [bursts, setBursts] = useState([]);
  const count = useRef(0); const timer = useRef(null);

  useEffect(() => {
    if (typeof window === 'undefined' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined;
    try { count.current = Number(sessionStorage.getItem('xm_count') || 0); } catch { /* ignore */ }
    const schedule = (ms) => {
      timer.current = setTimeout(() => {
        if (document.hidden || count.current >= MAX_PER_SESSION) { if (count.current < MAX_PER_SESSION) schedule(15000); return; }
        count.current += 1; try { sessionStorage.setItem('xm_count', String(count.current)); } catch { /* ignore */ }
        setFlying(true);
        timer.current = setTimeout(() => { setFlying(false); if (count.current < MAX_PER_SESSION) schedule(GAP_MS[0] + Math.random() * (GAP_MS[1] - GAP_MS[0])); }, FLIGHT_MS + 200);
      }, ms);
    };
    schedule(FIRST_MS);
    return () => clearTimeout(timer.current);
  }, []);

  const tap = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    const id = Date.now();
    setBursts(b => [...b, { id, x: r.left + r.width / 2, y: r.top + r.height / 2 }]);
    setTimeout(() => setBursts(b => b.filter(x => x.id !== id)), 1600);
    try { navigator.vibrate?.(15); } catch { /* ignore */ }
    toast(message || '🎅 Ho ho ho! Merry Christmas!', { icon: '🎁', duration: 4500 });
  };

  if (!flying && !bursts.length) return null;
  return (
    <>
      {flying && (
        <button type="button" onClick={tap} aria-label="Santa — tap for a surprise" className="xm-fly" style={{ animationDuration: `${FLIGHT_MS}ms` }}>
          <Sleigh />
        </button>
      )}
      {bursts.map(b => (
        <div key={b.id} aria-hidden="true" className="xm-burst" style={{ left: b.x, top: b.y }}>
          {['🎁', '⭐', '❄️', '🎄', '✨', '🔔', '🎁', '⭐'].map((e, i) => <span key={i} style={{ '--a': `${i * 45}deg`, animationDelay: `${i * 20}ms` }}>{e}</span>)}
        </div>
      ))}
    </>
  );
}
