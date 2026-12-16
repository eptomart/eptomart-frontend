// Customer view of an Express store's sub-stores (Proteins, Flowers, Fruits & Vegetables…): the cards on the
// store home, and the small header (Back to store + switcher) once inside one. Renders nothing for stores
// without sub-stores, so existing stores look exactly as before.
// Compact rail (one row, swipe sideways) — takes ~90px of height instead of a feed of big banners.
const Tile = ({ s, layout, onOpen }) => {
  const img = s.thumbnail || s.banner;
  const wide = layout === 'banners';
  return (
    <button onClick={() => onOpen(s)} className={`shrink-0 snap-start text-center active:scale-95 transition ${wide ? 'w-[46%] sm:w-44' : 'w-[78px]'}`}>
      <span className={`block mx-auto overflow-hidden flex items-center justify-center text-2xl border ${wide ? 'w-full h-16 rounded-xl' : 'w-14 h-14 rounded-2xl'}`}
        style={{ background: s.accent + '1f', borderColor: s.accent + '55' }}>
        {img ? <img src={img} alt="" className="w-full h-full object-cover" loading="lazy" /> : (s.emoji || '🛍️')}
      </span>
      <span className="block mt-1 text-[11px] font-bold text-gray-800 leading-tight line-clamp-1">{s.name}</span>
      <span className="inline-block mt-0.5 text-[9px] font-extrabold text-white rounded-full px-2 py-0.5" style={{ background: s.accent }}>Shop now</span>
    </button>
  );
};

export function SubStoreCards({ subStores, onOpen }) {
  if (!subStores?.enabled || !subStores.items?.length) return null;
  const layout = subStores.layout || 'cards';
  return (
    <section className="mb-3" aria-label="Shop by section">
      <div className="flex gap-3 overflow-x-auto pb-1 -mx-4 px-4 snap-x scrollbar-hide">
        {subStores.items.map(s => <Tile key={s._id} s={s} layout={layout} onOpen={onOpen} />)}
      </div>
    </section>
  );
}

export function SubStoreBar({ subStores, active, onOpen, onBack, storeName }) {
  if (!subStores?.enabled || !active) return null;
  return (
    <div className="mb-4 -mx-1">
      <div className="flex items-center gap-2 px-1 mb-2">
        <button onClick={onBack} className="text-xs font-extrabold text-indigo-600">← {storeName || 'All'} home</button>
        <span className="text-gray-300">/</span><span className="text-sm font-extrabold text-gray-900 truncate">{active.emoji} {active.name}</span>
      </div>
      <div className="flex gap-1.5 overflow-x-auto px-1 pb-1" style={{ scrollbarWidth: 'none' }}>
        {subStores.items.map(s => (
          <button key={s._id} onClick={() => onOpen(s)} className="shrink-0 px-3 py-1.5 rounded-full text-xs font-bold border"
            style={s._id === active._id ? { background: s.accent, color: '#fff', borderColor: s.accent } : { background: '#fff', color: '#374151' }}>{s.emoji} {s.name}</button>))}
      </div>
    </div>
  );
}
