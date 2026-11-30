// "Top picks today" — animated product strip under the home banners.
// Super Admin curates it (Dev Settings) and can switch it off entirely. Items can come
// from Koyambedu Daily or from an Express store; the customer is never told which —
// only a neutral "Today" / "Tomorrow" delivery chip is shown. Add goes to the right cart.
import { useEffect, useRef, useState, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import api from '../../utils/api';
import { imgCard } from '../../utils/cloudinary';
import { useKoyambeduCart } from '../../context/KoyambeduCartContext';
import { useExpressCart } from '../../context/ExpressCartContext';

const inr = (n) => `₹${Number(n % 1 ? n.toFixed(2) : n).toLocaleString('en-IN')}`;

function PickCard({ p, index, onAdd }) {
  const to = p.kind === 'express' ? `/express/product/${p.productId}` : `/koyambedu/product/${p.productId}`;
  return (
    <div className="tp-card shrink-0 w-[142px] bg-white rounded-2xl border-2 border-amber-200 overflow-hidden flex flex-col"
      style={{ '--d': `${index * 0.09}s`, boxShadow: '0 4px 14px rgba(0,0,0,0.07)' }}>
      <Link to={to} className="block relative">
        <div className="w-full aspect-square bg-gray-50">
          {p.image
            ? <img src={imgCard(p.image)} alt={p.name} loading="lazy" className="w-full h-full object-cover" />
            : <div className="w-full h-full flex items-center justify-center text-3xl">🥬</div>}
        </div>
        <span className="tp-shine" />
        <span className="tp-chip absolute top-1.5 left-1.5 bg-amber-400 text-amber-950 text-[9px] font-black px-1.5 py-0.5 rounded-full shadow">
          {p.chip === 'Today' ? '⚡ Today' : '🌙 Tomorrow'}
        </span>
        {p.discountPercent > 0 && (
          <span className="absolute top-1.5 right-1.5 bg-red-500 text-white text-[9px] font-black px-1.5 py-0.5 rounded-full shadow">{p.discountPercent}% off</span>
        )}
      </Link>
      <div className="p-2 flex flex-col flex-1">
        <Link to={to} className="block">
          <p className="text-[12px] font-bold text-gray-800 leading-tight line-clamp-2 min-h-[30px]">{p.name}</p>
          {p.nameTamil && <p className="text-[10px] text-gray-400 truncate">{p.nameTamil}</p>}
        </Link>
        <div className="mt-1 flex items-baseline gap-1">
          <span className="tp-price text-[13px] font-black text-green-700">{inr(p.price)}</span>
          <span className="text-[10px] text-gray-400">/{p.unit}</span>
          {p.mrp && <span className="text-[10px] text-gray-400 line-through ml-auto">{inr(p.mrp)}</span>}
        </div>
        {p.quickAdd ? (
          <button onClick={() => onAdd(p)} className="tp-add mt-1.5 w-full bg-green-600 text-white text-[11px] font-black py-1.5 rounded-lg active:scale-95 transition">Add</button>
        ) : (
          <Link to={to} className="mt-1.5 w-full bg-green-50 text-green-700 text-[11px] font-black py-1.5 rounded-lg text-center">View</Link>
        )}
      </div>
    </div>
  );
}

export default function HomeTopPicks() {
  const navigate = useNavigate();
  const { updateItem, getQty } = useKoyambeduCart();
  const { addToCart: addExpress, selectedStore } = useExpressCart();
  const [data, setData] = useState(null);
  const [loop, setLoop] = useState(false);   // true when the picks overflow the row → render twice for a seamless loop
  const rowRef = useRef(null);
  const pausedUntil = useRef(0);

  useEffect(() => {
    let alive = true;
    api.get('/home-picks', { params: selectedStore?._id ? { storeId: selectedStore._id } : {} })
      .then(({ data: d }) => { if (alive) setData(d); })
      .catch(() => { if (alive) setData({ enabled: false, picks: [] }); });
    return () => { alive = false; };
  }, [selectedStore?._id]);

  // Only loop (duplicate) when the picks are wider than the row
  useEffect(() => {
    const el = rowRef.current;
    if (!el || !data?.picks?.length) return;
    const measure = () => setLoop(prev => prev ? prev : el.scrollWidth > el.clientWidth + 8);
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [data]);

  // Continuous auto-scroll. scrollLeft is rounded by browsers (esp. iOS), so the exact position is kept in
  // a float and written back; the list is rendered twice so it loops seamlessly. Touching the row pauses it.
  useEffect(() => {
    const el = rowRef.current;
    if (!el || !data?.picks?.length || !loop) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    let raf, last = performance.now(), pos = el.scrollLeft;
    const onScroll = () => { if (Math.abs(el.scrollLeft - pos) > 2) pos = el.scrollLeft; };
    el.addEventListener('scroll', onScroll, { passive: true });
    const tick = (t) => {
      const dt = Math.min(64, t - last); last = t;
      const half = el.scrollWidth / 2;
      if (Date.now() > pausedUntil.current && half > el.clientWidth + 8) {
        pos += (42 * dt) / 1000;               // ~42 px per second
        if (pos >= half) pos -= half;
        el.scrollLeft = pos;
      } else if (half > 0 && el.scrollLeft >= half) {
        el.scrollLeft -= half; pos = el.scrollLeft;   // manual scroll past the loop point
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); el.removeEventListener('scroll', onScroll); };
  }, [data, loop]);
  const pause = () => { pausedUntil.current = Date.now() + 5000; };

  const done = useCallback((to) => toast.custom((t) => (
    <div className={`bg-gray-900 text-white text-sm font-semibold rounded-xl px-4 py-2.5 shadow-lg flex items-center gap-3 ${t.visible ? 'animate-enter' : 'animate-leave'}`}>
      <span>Added 🛒</span>
      <button onClick={() => { toast.dismiss(t.id); navigate(to); }} className="text-emerald-300 font-black underline">View cart</button>
    </div>
  ), { duration: 2500 }), [navigate]);

  const onAdd = async (p) => {
    if (p.kind === 'express') {
      if (await addExpress(p.productId, p.minQty || 1)) { /* context shows its own toast */ }
      return;
    }
    updateItem(p.productId, (getQty(p.productId) || 0) + 1, 'tomorrow', {
      silent: true,
      productData: { _id: p.productId, name: p.name, currentPrice: p.price, unit: p.unit, images: p.image ? [{ url: p.image, isPrimary: true }] : [] },
    });
    done('/koyambedu/cart');
  };

  if (!data?.enabled || !data.picks?.length) return null;

  return (
    <section className="mt-4" aria-label={data.title}>
      <style>{`
        @keyframes tpRise { from { opacity:0; transform: translateY(22px) scale(.92);} to { opacity:1; transform:none; } }
        @keyframes tpFloat { 0%,100% { transform: translateY(0);} 50% { transform: translateY(-4px);} }
        @keyframes tpGlow { 0%,100% { box-shadow: 0 0 0 0 rgba(251,191,36,.6);} 50% { box-shadow: 0 0 0 6px rgba(251,191,36,0);} }
        @keyframes tpSpark { 0%,100% { transform: scale(1) rotate(0);} 50% { transform: scale(1.35) rotate(18deg);} }
        @keyframes tpShine { 0% { transform: translateX(-140%) skewX(-20deg);} 55%,100% { transform: translateX(320%) skewX(-20deg);} }
        @keyframes tpPrice { 0%,100% { transform: scale(1);} 50% { transform: scale(1.12);} }
        @keyframes tpBtn { 0%,100% { box-shadow: 0 0 0 0 rgba(22,163,74,.55);} 50% { box-shadow: 0 0 0 6px rgba(22,163,74,0);} }
        @keyframes tpPanel { 0%,100% { box-shadow: 0 10px 30px rgba(245,158,11,.30), 0 0 0 2px rgba(245,158,11,.55);} 50% { box-shadow: 0 10px 34px rgba(245,158,11,.55), 0 0 0 3px rgba(251,191,36,.95);} }
        @keyframes tpBadge { 0%,100% { transform: translateY(0) rotate(-2deg);} 50% { transform: translateY(-2px) rotate(2deg);} }
        .tp-panel { background: linear-gradient(135deg,#fff7ed 0%,#fef3c7 45%,#dcfce7 100%); animation: tpPanel 2.8s ease-in-out infinite; }
        .tp-badge { display:inline-flex; animation: tpBadge 2.2s ease-in-out infinite; }
        .tp-card { opacity:0; animation: tpRise .55s cubic-bezier(.2,.8,.2,1) forwards, tpFloat 3.6s ease-in-out infinite; animation-delay: var(--d), calc(var(--d) + .6s); }
        .tp-chip { animation: tpGlow 2.2s ease-in-out infinite; }
        .tp-spark { display:inline-block; animation: tpSpark 1.6s ease-in-out infinite; }
        .tp-shine { position:absolute; inset:0; overflow:hidden; pointer-events:none; }
        .tp-shine::after { content:''; position:absolute; top:0; bottom:0; width:38%; background: linear-gradient(90deg, transparent, rgba(255,255,255,.55), transparent); animation: tpShine 3.6s ease-in-out infinite; animation-delay: var(--d); }
        .tp-price { display:inline-block; transform-origin:left center; animation: tpPrice 2.4s ease-in-out infinite; animation-delay: var(--d); }
        .tp-add { animation: tpBtn 2.2s ease-in-out infinite; animation-delay: var(--d); }
        @media (prefers-reduced-motion: reduce) { .tp-card { opacity:1; animation:none; } .tp-chip,.tp-spark,.tp-price,.tp-add,.tp-shine::after,.tp-panel,.tp-badge { animation:none; } }
      `}</style>
      <div className="tp-panel rounded-3xl p-3 pb-2">
        <div className="flex items-center justify-between gap-2 mb-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <span className="tp-badge items-center gap-1 bg-gradient-to-r from-red-500 to-orange-500 text-white text-[10px] font-black tracking-wider uppercase px-2.5 py-1 rounded-full shadow">
              <span className="tp-spark">🔥</span> Hot
            </span>
            <h2 className="font-black text-[17px] text-emerald-900 truncate">{data.title}</h2>
          </div>
          <span className="text-[10px] font-bold text-amber-700 bg-white/70 rounded-full px-2 py-0.5 shrink-0">Swipe →</span>
        </div>
        <div ref={rowRef} onTouchStart={pause} onPointerDown={pause} onWheel={pause}
          className="flex gap-2.5 overflow-x-auto scrollbar-hide pb-2">
          {(loop ? [...data.picks, ...data.picks] : data.picks).map((p, i) => (
            <div key={`${p.id}-${i}`} aria-hidden={i >= data.picks.length ? 'true' : undefined} className="shrink-0">
              <PickCard p={p} index={i % data.picks.length} onAdd={onAdd} />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
