// Santa pops up at the BOTTOM of the screen holding a "Tap me for gift" board (festival theme "mascot").
// Tap him: Merry Christmas wishes (written by the admin) + one random promo code from the theme's gifts.
// Appears now and then, never on staff screens, off for reduced-motion. Only Santa is tappable; the page stays usable.
import { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import api from '../../utils/api';

const STAY_MS = 15000;             // how long he waits to be tapped
const FIRST_MS = 1000;             // first appearance after load
const GAP_MS = [50000, 90000];     // random wait between visits
const MAX_PER_SESSION = 4;
const DEFAULT_ART = '/santa-gift.webp';
const WISH = '🎅 Ho ho ho! Merry Christmas from Eptomart!';

const copyText = async (txt) => {
  try { await navigator.clipboard.writeText(txt); return true; } catch { /* fall through */ }
  try { const t = document.createElement('textarea'); t.value = txt; document.body.appendChild(t); t.select(); const ok = document.execCommand('copy'); t.remove(); return ok; } catch { return false; }
};

export default function FestiveMascot({ message, image, preview = false, force = false }) {
  const [phase, setPhase] = useState('off');   // off | in | out
  const [bursts, setBursts] = useState([]);
  const [card, setCard] = useState(null);      // { gift|null, loading }
  const count = useRef(0); const timers = useRef([]); const cardOpen = useRef(false);
  const later = (fn, ms) => { const t = setTimeout(fn, ms); timers.current.push(t); return t; };
  const leaveRef = useRef(() => {});

  useEffect(() => {
    if (typeof window === 'undefined' || (!force && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)) return undefined;
    const cap = preview ? 999 : MAX_PER_SESSION;   // previewing a theme ignores the per-visit limit
    if (!preview) { try { count.current = Number(sessionStorage.getItem('xm_count') || 0); } catch { /* ignore */ } }
    const schedule = (ms) => later(() => {
      if (document.hidden) return schedule(15000);
      if (count.current >= cap) return;
      count.current += 1; if (!preview) try { sessionStorage.setItem('xm_count', String(count.current)); } catch { /* ignore */ }
      setPhase('in');
      later(() => { if (cardOpen.current) return; leave(); }, STAY_MS);
    }, ms);
    const leave = () => { setPhase('out'); later(() => { setPhase('off'); if (count.current < cap) schedule(preview ? 12000 : GAP_MS[0] + Math.random() * (GAP_MS[1] - GAP_MS[0])); }, 600); };
    leaveRef.current = leave;
    schedule(preview ? 1200 : FIRST_MS);
    return () => timers.current.forEach(clearTimeout);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const closeCard = () => { cardOpen.current = false; setCard(null); later(() => leaveRef.current(), 300); };

  // Fetch a gift. renew=true opens a NEW one after the customer agreed (their previous gift had expired unused).
  const openGift = async (renew = false) => {
    setCard({ loading: true, gift: null });
    let gift = null; let already = '';
    try {
      // Logged in: the server returns their personal coupon (same one every tap). Logged out: one code per browser session.
      const loggedIn = !!localStorage.getItem('eptomart_token');
      const saved = !loggedIn && !renew ? JSON.parse(sessionStorage.getItem('xm_gift') || 'null') : null;
      if (saved?.code) {
        if (new Date(saved.validTo) > new Date()) gift = saved; else already = 'expired';   // expired → ask before opening another
      } else {
        const { data } = await api.post('/theme/santa-gift', renew ? { renew: true } : {});
        gift = data?.gift || null; already = data?.already || '';
        if (!loggedIn) { if (gift) sessionStorage.setItem('xm_gift', JSON.stringify(gift)); else if (renew) sessionStorage.removeItem('xm_gift'); }
      }
    } catch { /* wishes only */ }
    setCard({ loading: false, gift, already, loggedIn: !!localStorage.getItem('eptomart_token') });
  };

  const tap = async (e) => {
    const r = e.currentTarget.getBoundingClientRect(); const id = Date.now();
    setBursts(b => [...b, { id, x: r.left + r.width / 2, y: r.top + r.height / 3 }]);
    later(() => setBursts(b => b.filter(x => x.id !== id)), 1600);
    try { navigator.vibrate?.([15, 40, 15]); } catch { /* ignore */ }
    if (cardOpen.current) return;
    cardOpen.current = true;
    openGift(false);
  };

  const copy = async () => { toast((await copyText(card.gift.code)) ? `Code ${card.gift.code} copied — use it at checkout` : `Your code: ${card.gift.code}`, { icon: '🎁', duration: 4000 }); };

  if (phase === 'off' && !bursts.length && !card) return null;
  return (
    <>
      {card && (
        <div className="xm-card-back" onClick={closeCard}>
          <div className="xm-card" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Santa's gift">
            <button type="button" className="xm-card-x" onClick={closeCard} aria-label="Close">✕</button>
            <p className="xm-card-wish">{message || WISH}</p>
            {card.loading ? <p className="xm-card-sub">Unwrapping your gift…</p>
              : card.gift ? (
                <>
                  <p className="xm-card-sub">🎁 {card.gift.label}</p>
                  <button type="button" onClick={copy} className="xm-code" aria-label="Copy code">{card.gift.code}<span>Tap to copy</span></button>
                  <p className="xm-card-fine">{card.loggedIn ? 'Your personal code — works only on your account' : 'Log in at checkout to use it'} · valid for this session (till {new Date(card.gift.validTo).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}) · one use</p>
                </>
              ) : <p className="xm-card-sub">{card.already === 'used' ? '🎁 You’ve already unwrapped Santa’s gift this season — thank you!' : card.already === 'expired' ? '⏰ Your gift has expired.' : '🎄 Wishing you joy and fresh feasts this season!'}</p>}
              {!card.loading && !card.gift && card.already === 'expired' && (
                <div className="xm-ask"><p>Would you like Santa to open a new gift for you?</p>
                  <button type="button" className="xm-yes" onClick={() => openGift(true)}>🎁 Yes, open a new gift</button>
                  <button type="button" className="xm-no" onClick={closeCard}>Not now</button></div>)}
          </div>
        </div>
      )}
      {phase !== 'off' && (
        <button type="button" onClick={tap} aria-label="Santa — tap me for gift" className={`xm-santa-wrap ${force ? 'xm-force' : ''} ${phase === 'out' ? 'xm-out' : 'xm-in'}`}>
          <span className="xm-glow" aria-hidden="true" />
          <span className="xm-sp xm-sp1" aria-hidden="true">✨</span><span className="xm-sp xm-sp2" aria-hidden="true">⭐</span>
          <span className="xm-sp xm-sp3" aria-hidden="true">❄️</span><span className="xm-sp xm-sp4" aria-hidden="true">✨</span>
          <img src={image || DEFAULT_ART} alt="" className="xm-custom" draggable="false" />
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
