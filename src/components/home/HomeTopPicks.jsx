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
    <div className="tp-card shrink-0 w-[132px] bg-white rounded-2xl border border-gray-100 overflow-hidden snap-start flex flex-col"
      style={{ animationDelay: `${index * 0.07}s`, boxShadow: '0 4px 14px rgba(0,0,0,0.07)' }}>
      <Link to={to} className="block relative">
        <div className="w-full aspect-square bg-gray-50">
          {p.image
            ? <img src={imgCard(p.image)} alt={p.name} loading="lazy" className="w-full h-full object-cover" />
            : <div className="w-full h-full flex items-center justify-center text-3xl">🥬</div>}
        </div>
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
          <span className="text-[13px] font-black text-green-700">{inr(p.price)}</span>
          <span className="text-[10px] text-gray-400">/{p.unit}</span>
          {p.mrp && <span className="text-[10px] text-gray-400 line-through ml-auto">{inr(p.mrp)}</span>}
        </div>
        {p.quickAdd ? (
          <button onClick={() => onAdd(p)} className="mt-1.5 w-full bg-green-600 text-white text-[11px] font-black py-1.5 rounded-lg active:scale-95 transition">Add</button>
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
  const rowRef = useRef(null);
  const pausedUntil = useRef(0);

  useEffect(() => {
    let alive = true;
    api.get('/home-picks', { params: selectedStore?._id ? { storeId: selectedStore._id } : {} })
      .then(({ data: d }) => { if (alive) setData(d); })
      .catch(() => { if (alive) setData({ enabled: false, picks: [] }); });
    return () => { alive = false; };
  }, [selectedStore?._id]);

  // gentle auto-scroll that backs off as soon as the customer touches the row
  useEffect(() => {
    const el = rowRef.current;
    if (!el || !data?.picks?.length) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    let dir = 1, raf;
    const tick = () => {
      if (Date.now() > pausedUntil.current && el.scrollWidth > el.clientWidth + 4) {
        el.scrollLeft += 0.4 * dir;
        if (el.scrollLeft + el.clientWidth >= el.scrollWidth - 1) dir = -1;
        else if (el.scrollLeft <= 0) dir = 1;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [data]);
  const pause = () => { pausedUntil.current = Date.now() + 6000; };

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
        @keyframes tpRise { from { opacity:0; transform: translateY(14px) scale(.96);} to { opacity:1; transform:none; } }
        @keyframes tpGlow { 0%,100% { box-shadow: 0 0 0 0 rgba(251,191,36,.55);} 50% { box-shadow: 0 0 0 5px rgba(251,191,36,0);} }
        @keyframes tpSpark { 0%,100% { transform: scale(1) rotate(0);} 50% { transform: scale(1.25) rotate(12deg);} }
        .tp-card { opacity:0; animation: tpRise .5s ease-out forwards; }
        .tp-chip { animation: tpGlow 2.4s ease-in-out infinite; }
        .tp-spark { display:inline-block; animation: tpSpark 1.8s ease-in-out infinite; }
        @media (prefers-reduced-motion: reduce) { .tp-card { opacity:1; animation:none; } .tp-chip,.tp-spark { animation:none; } }
      `}</style>
      <div className="flex items-center gap-1.5 mb-2">
        <span className="tp-spark text-base">✨</span>
        <h2 className="font-black text-gray-800 text-[15px]">{data.title}</h2>
      </div>
      <div ref={rowRef} onTouchStart={pause} onPointerDown={pause} onWheel={pause}
        className="flex gap-2.5 overflow-x-auto snap-x scrollbar-hide pb-2 -mx-4 px-4">
        {data.picks.map((p, i) => <PickCard key={p.id} p={p} index={i} onAdd={onAdd} />)}
      </div>
    </section>
  );
}
