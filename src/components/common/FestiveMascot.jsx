// Santa pops up in the MIDDLE of the screen holding a "Tap me for gifts" board (festival theme "mascot").
// Tap him for the gift message. Appears now and then, never on staff screens, off for reduced-motion.
// Built from native emoji + CSS (no downloads); only Santa himself is tappable, the page stays usable around him.
import { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';

const STAY_MS = 9000;              // how long he waits to be tapped
const FIRST_MS = 6000;             // first appearance after load
const GAP_MS = [50000, 90000];     // random wait between visits
const MAX_PER_SESSION = 4;

export default function FestiveMascot({ message }) {
  const [phase, setPhase] = useState('off');   // off | in | out
  const [bursts, setBursts] = useState([]);
  const count = useRef(0); const timers = useRef([]);
  const later = (fn, ms) => { const t = setTimeout(fn, ms); timers.current.push(t); return t; };

  useEffect(() => {
    if (typeof window === 'undefined' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined;
    try { count.current = Number(sessionStorage.getItem('xm_count') || 0); } catch { /* ignore */ }
    const schedule = (ms) => later(() => {
      if (document.hidden) return schedule(15000);
      if (count.current >= MAX_PER_SESSION) return;
      count.current += 1; try { sessionStorage.setItem('xm_count', String(count.current)); } catch { /* ignore */ }
      setPhase('in');
      later(() => leave(), STAY_MS);
    }, ms);
    const leave = () => { setPhase('out'); later(() => { setPhase('off'); if (count.current < MAX_PER_SESSION) schedule(GAP_MS[0] + Math.random() * (GAP_MS[1] - GAP_MS[0])); }, 600); };
    leaveRef.current = leave;
    schedule(FIRST_MS);
    return () => timers.current.forEach(clearTimeout);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const leaveRef = useRef(() => {});

  const tap = (e) => {
    const r = e.currentTarget.getBoundingClientRect(); const id = Date.now();
    setBursts(b => [...b, { id, x: r.left + r.width / 2, y: r.top + r.height / 2 }]);
    later(() => setBursts(b => b.filter(x => x.id !== id)), 1600);
    try { navigator.vibrate?.([15, 40, 15]); } catch { /* ignore */ }
    toast(message || '🎅 Ho ho ho! Merry Christmas!', { icon: '🎁', duration: 5000 });
    later(() => leaveRef.current(), 700);   // he waves and heads off after the gift
  };

  if (phase === 'off' && !bursts.length) return null;
  return (
    <>
      {phase !== 'off' && (
        <button type="button" onClick={tap} aria-label="Santa — tap me for gifts" className={`xm-santa-wrap ${phase === 'out' ? 'xm-out' : 'xm-in'}`}>
          <span className="xm-glow" aria-hidden="true" />
          <span className="xm-sp xm-sp1" aria-hidden="true">✨</span><span className="xm-sp xm-sp2" aria-hidden="true">⭐</span>
          <span className="xm-sp xm-sp3" aria-hidden="true">❄️</span><span className="xm-sp xm-sp4" aria-hidden="true">✨</span>
          <span className="xm-santa-face" aria-hidden="true">🎅</span>
          <span className="xm-sign" aria-hidden="true">
            <b>Tap me</b><i>for gifts</i> <span className="xm-sign-gift">🎁</span>
          </span>
        </button>
      )}
      {bursts.map(b => (
        <div key={b.id} aria-hidden="true" className="xm-burst" style={{ left: b.x, top: b.y }}>
          {['🎁', '⭐', '❄️', '🎄', '✨', '🔔', '🎁', '⭐', '🍬', '✨'].map((e, i) => <span key={i} style={{ '--a': `${i * 36}deg`, animationDelay: `${i * 18}ms` }}>{e}</span>)}
        </div>
      ))}
    </>
  );
}
