// Santa's sleigh flies across the screen now and then (festival theme "mascot"). Tap it for a surprise message.
// Self-contained SVG + CSS (no downloads), pointer-events only on the sleigh, never over staff screens, off for reduced-motion.
import { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';

const FLIGHT_MS = 9000;            // one crossing
const FIRST_MS = 7000;             // first appearance after load
const GAP_MS = [45000, 80000];     // random wait between flights
const MAX_PER_SESSION = 5;

const Sleigh = () => (
  <svg viewBox="0 0 260 110" width="190" height="80" aria-hidden="true" style={{ display: 'block', filter: 'drop-shadow(0 4px 6px rgba(0,0,0,.25))' }}>
    {/* reindeer */}
    <g>
      <ellipse cx="42" cy="62" rx="20" ry="11" fill="#8d5a2b" /><circle cx="22" cy="52" r="8" fill="#8d5a2b" /><circle cx="15" cy="52" r="3.2" fill="#e53935" className="xm-nose" />
      <path d="M22 45 l-5 -12 m5 12 l6 -11 M16 38 l-7 -3" stroke="#5d3a1a" strokeWidth="2.4" strokeLinecap="round" fill="none" />
      <g className="xm-legs"><path d="M34 70 l-6 18 M50 70 l8 16" stroke="#5d3a1a" strokeWidth="3" strokeLinecap="round" /></g>
    </g>
    {/* reins */}
    <path d="M60 60 C 85 55, 100 62, 125 68" stroke="#6d4c41" strokeWidth="1.6" fill="none" />
    {/* sleigh */}
    <path d="M118 62 h92 q16 0 16 -14 v-4 h-12 v6 h-96 z" fill="#b71c1c" />
    <path d="M112 72 h118 q10 0 12 -10 h-14 q-3 6 -10 6 h-96 z" fill="#8e0f0f" />
    <path d="M108 88 h126 q14 0 14 -12" stroke="#d4af37" strokeWidth="3.2" fill="none" strokeLinecap="round" />
    <path d="M108 88 q-8 0 -6 -9" stroke="#d4af37" strokeWidth="3.2" fill="none" strokeLinecap="round" />
    <rect x="150" y="34" width="26" height="22" rx="4" fill="#2e7d32" /><path d="M150 45 h26 M163 34 v22" stroke="#ffd54f" strokeWidth="2.4" />
    {/* santa */}
    <circle cx="198" cy="42" r="10" fill="#ffd8b5" />
    <path d="M187 38 q11 -20 22 0 z" fill="#d32f2f" /><circle cx="209" cy="28" r="3.4" fill="#fff" /><rect x="187" y="37" width="22" height="4.5" rx="2" fill="#fff" />
    <path d="M190 47 q8 12 16 0 q-4 4 -8 4 q-4 0 -8 -4z" fill="#fff" />
    <rect x="186" y="50" width="26" height="14" rx="6" fill="#d32f2f" />
  </svg>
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
