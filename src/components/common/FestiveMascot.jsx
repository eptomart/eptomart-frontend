// Santa pops up in the MIDDLE of the screen holding a "Tap me for gifts" board (festival theme "mascot").
// Tap him for the gift message. Appears now and then, never on staff screens, off for reduced-motion.
// Built from native emoji + CSS (no downloads); only Santa himself is tappable, the page stays usable around him.
import { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';

const STAY_MS = 9000;              // how long he waits to be tapped
const FIRST_MS = 1500;             // first appearance after load
const GAP_MS = [50000, 90000];     // random wait between visits
const MAX_PER_SESSION = 4;

// Built-in Santa: layered vector art (gradients, fluffy beard, blinking eyes, bobbing pom-pom) holding the board with both mittens.
function SantaArt() {
  return (
    <svg viewBox="0 -8 240 318" width="190" height="252" aria-hidden="true" className="xm-art">
      <defs>
        <linearGradient id="xmCoat" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ef5350" /><stop offset="1" stopColor="#b71c1c" /></linearGradient>
        <linearGradient id="xmHat" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#f44336" /><stop offset="1" stopColor="#a31515" /></linearGradient>
        <linearGradient id="xmSkin" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffe0c2" /><stop offset="1" stopColor="#f3b98d" /></linearGradient>
        <linearGradient id="xmFur" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffffff" /><stop offset="1" stopColor="#dfe8f3" /></linearGradient>
        <linearGradient id="xmWood" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff6d6" /><stop offset="1" stopColor="#ffe08a" /></linearGradient>
        <radialGradient id="xmAura" cx=".5" cy=".5" r=".5"><stop offset="0" stopColor="#ffe28a" stopOpacity=".9" /><stop offset="1" stopColor="#ffe28a" stopOpacity="0" /></radialGradient>
      </defs>
      <circle cx="120" cy="140" r="118" fill="url(#xmAura)" />
      {/* body */}
      <path d="M26 310 C26 208 62 168 120 168 C178 168 214 208 214 310 Z" fill="url(#xmCoat)" />
      <path d="M26 310 C26 250 40 214 62 192" stroke="#8e0f0f" strokeOpacity=".25" strokeWidth="10" fill="none" strokeLinecap="round" />
      <rect x="110" y="176" width="20" height="134" rx="10" fill="url(#xmFur)" />
      <path d="M36 246 H204 L206 268 H34 Z" fill="#2b2b33" /><rect x="104" y="241" width="32" height="34" rx="6" fill="#f6c945" /><rect x="112" y="249" width="16" height="18" rx="3" fill="#2b2b33" />
      {/* head */}
      <g className="xm-head">
        <ellipse cx="120" cy="116" rx="46" ry="44" fill="url(#xmSkin)" />
        <circle cx="86" cy="124" r="9" fill="#ff8a80" opacity=".55" /><circle cx="154" cy="124" r="9" fill="#ff8a80" opacity=".55" />
        <g className="xm-eyes"><ellipse cx="102" cy="108" rx="5" ry="6.5" fill="#26323f" /><ellipse cx="138" cy="108" rx="5" ry="6.5" fill="#26323f" /><circle cx="104" cy="105.5" r="1.8" fill="#fff" /><circle cx="140" cy="105.5" r="1.8" fill="#fff" /></g>
        <path d="M92 99 q10 -8 20 0 M128 99 q10 -8 20 0" stroke="#fff" strokeWidth="5.5" strokeLinecap="round" fill="none" />
        <circle cx="120" cy="121" r="8.5" fill="#f4887f" /><circle cx="117.5" cy="118.5" r="2.4" fill="#fff" opacity=".6" />
        {/* beard */}
        <g fill="url(#xmFur)" stroke="#cfd9e6" strokeWidth="1.2">
          <circle cx="82" cy="140" r="22" /><circle cx="158" cy="140" r="22" /><circle cx="98" cy="158" r="24" /><circle cx="142" cy="158" r="24" /><circle cx="120" cy="166" r="23" /><circle cx="104" cy="132" r="14" /><circle cx="136" cy="132" r="14" />
        </g>
        <path d="M110 144 q10 9 20 0" stroke="#c0392b" strokeWidth="3.4" strokeLinecap="round" fill="none" />
        {/* hat */}
        <path d="M72 82 C70 40 104 18 140 26 C166 32 176 54 172 82 Z" fill="url(#xmHat)" />
        <path d="M150 34 C186 34 204 56 202 84" stroke="#c62828" strokeWidth="22" strokeLinecap="round" fill="none" />
        <rect x="64" y="70" width="116" height="26" rx="13" fill="url(#xmFur)" stroke="#cfd9e6" strokeWidth="1.2" />
        <g className="xm-pom"><circle cx="203" cy="92" r="13" fill="url(#xmFur)" stroke="#cfd9e6" strokeWidth="1.2" /></g>
      </g>
      {/* board held with both mittens */}
      <g className="xm-board">
        <rect x="46" y="206" width="148" height="92" rx="14" fill="url(#xmWood)" stroke="#8d5a2b" strokeWidth="5" />
        <rect x="54" y="214" width="132" height="76" rx="9" fill="none" stroke="#e0b24e" strokeWidth="1.5" strokeDasharray="4 4" />
        <text x="120" y="248" textAnchor="middle" fontSize="27" fontWeight="900" fill="#c62828" fontFamily="system-ui,-apple-system,Segoe UI,Roboto,sans-serif" letterSpacing=".5">TAP ME</text>
        <text x="120" y="274" textAnchor="middle" fontSize="16" fontWeight="800" fill="#2e7d32" fontFamily="system-ui,-apple-system,Segoe UI,Roboto,sans-serif" letterSpacing="1.4">FOR GIFTS</text>
        <g transform="translate(168,276) rotate(14)"><rect x="-9" y="-6" width="18" height="14" rx="2" fill="#e53935" /><rect x="-9" y="-9" width="18" height="5" rx="2" fill="#c62828" /><rect x="-2" y="-9" width="4" height="17" fill="#ffd54f" /></g>
        <g className="xm-hand"><circle cx="50" cy="214" r="13" fill="url(#xmFur)" stroke="#cfd9e6" strokeWidth="1.2" /><circle cx="190" cy="214" r="13" fill="url(#xmFur)" stroke="#cfd9e6" strokeWidth="1.2" /></g>
      </g>
    </svg>
  );
}

export default function FestiveMascot({ message, image, preview = false, force = false }) {
  const [phase, setPhase] = useState('off');   // off | in | out
  const [bursts, setBursts] = useState([]);
  const count = useRef(0); const timers = useRef([]);
  const later = (fn, ms) => { const t = setTimeout(fn, ms); timers.current.push(t); return t; };

  useEffect(() => {
    if (typeof window === 'undefined' || (!force && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)) return undefined;
    // Previewing a theme: show Santa straight away and ignore the per-visit limit so the admin can see him
    const cap = preview ? 999 : MAX_PER_SESSION;
    if (!preview) { try { count.current = Number(sessionStorage.getItem('xm_count') || 0); } catch { /* ignore */ } }
    const schedule = (ms) => later(() => {
      if (document.hidden) return schedule(15000);
      if (count.current >= cap) return;
      count.current += 1; if (!preview) try { sessionStorage.setItem('xm_count', String(count.current)); } catch { /* ignore */ }
      setPhase('in');
      later(() => leave(), STAY_MS);
    }, ms);
    const leave = () => { setPhase('out'); later(() => { setPhase('off'); if (count.current < cap) schedule(preview ? 12000 : GAP_MS[0] + Math.random() * (GAP_MS[1] - GAP_MS[0])); }, 600); };
    leaveRef.current = leave;
    schedule(preview ? 1200 : FIRST_MS);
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
        <button type="button" onClick={tap} aria-label="Santa — tap me for gifts" className={`xm-santa-wrap ${force ? 'xm-force' : ''} ${phase === 'out' ? 'xm-out' : 'xm-in'}`}>
          <span className="xm-glow" aria-hidden="true" />
          <span className="xm-sp xm-sp1" aria-hidden="true">✨</span><span className="xm-sp xm-sp2" aria-hidden="true">⭐</span>
          <span className="xm-sp xm-sp3" aria-hidden="true">❄️</span><span className="xm-sp xm-sp4" aria-hidden="true">✨</span>
          {image
            ? <img src={image} alt="" className="xm-custom" draggable="false" />
            : <SantaArt />}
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
