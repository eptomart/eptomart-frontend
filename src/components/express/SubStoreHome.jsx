// Customer view of an Express store's sub-stores (Proteins, Flowers, Fruits & Vegetables…): the cards on the
// store home, and the small header (Back to store + switcher) once inside one. Renders nothing for stores
// without sub-stores, so existing stores look exactly as before.
const Card = ({ s, layout, onOpen }) => {
  const img = s.banner || s.thumbnail;
  if (layout === 'grid') return (
    <button onClick={() => onOpen(s)} className="flex flex-col items-center gap-1.5 active:scale-95 transition">
      <span className="w-16 h-16 rounded-2xl overflow-hidden flex items-center justify-center text-2xl border" style={{ background: s.accent + '1f', borderColor: s.accent + '55' }}>
        {s.thumbnail || s.banner ? <img src={s.thumbnail || s.banner} alt="" className="w-full h-full object-cover" loading="lazy" /> : (s.emoji || '🛍️')}</span>
      <span className="text-[11px] font-bold text-gray-800 text-center leading-tight">{s.name}</span>
      <span className="text-[10px] font-extrabold text-white rounded-full px-2.5 py-0.5" style={{ background: s.accent }}>Shop now</span>
    </button>);
  if (layout === 'banners') return (
    <button onClick={() => onOpen(s)} className="relative w-full h-28 rounded-2xl overflow-hidden text-left active:scale-[0.99] transition" style={{ background: `linear-gradient(135deg, ${s.accent}, ${s.accent}aa)` }}>
      {img && <img src={img} alt="" className="absolute inset-0 w-full h-full object-cover" loading="lazy" />}
      <span className="absolute inset-0" style={{ background: 'linear-gradient(90deg, rgba(0,0,0,.55), rgba(0,0,0,.05))' }} />
      <span className="absolute left-4 bottom-3 right-4 text-white"><span className="block font-extrabold text-lg leading-tight">{s.emoji} {s.name}</span>
        {s.description && <span className="block text-xs opacity-90 line-clamp-1">{s.description}</span>}</span>
      <span className="absolute right-3 bottom-3 text-[11px] font-extrabold bg-white rounded-full px-3 py-1.5 shadow" style={{ color: s.accent }}>Shop now →</span>
      {s.featured && <span className="absolute top-2 right-2 text-[10px] font-black bg-amber-400 text-amber-950 rounded-full px-2 py-0.5">FEATURED</span>}
    </button>);
  return (
    <button onClick={() => onOpen(s)} className="relative rounded-2xl overflow-hidden bg-white border text-left active:scale-[0.98] transition" style={{ borderColor: s.accent + '44' }}>
      <span className="block h-24 relative" style={{ background: `linear-gradient(135deg, ${s.accent}33, ${s.accent}66)` }}>
        {img ? <img src={img} alt="" className="absolute inset-0 w-full h-full object-cover" loading="lazy" /> : <span className="absolute inset-0 flex items-center justify-center text-4xl">{s.emoji || '🛍️'}</span>}
        {s.featured && <span className="absolute top-1.5 right-1.5 text-[9px] font-black bg-amber-400 text-amber-950 rounded-full px-2 py-0.5">FEATURED</span>}
      </span>
      <span className="block p-2.5"><span className="block font-extrabold text-sm text-gray-900 leading-tight">{s.emoji} {s.name}</span>
        <span className="block text-[11px] text-gray-500 line-clamp-1">{s.description || `${s.productCount} items`}</span>
        <span className="inline-block mt-1.5 text-[11px] font-extrabold text-white rounded-full px-3 py-1" style={{ background: s.accent }}>Shop now →</span></span>
    </button>);
};

export function SubStoreCards({ subStores, onOpen, storeName }) {
  if (!subStores?.enabled || !subStores.items?.length) return null;
  const layout = subStores.layout || 'cards';
  return (
    <section className="mb-5" aria-label="Shop by section">
      <h2 className="font-extrabold text-gray-900 text-base mb-2">Welcome to {storeName || 'Express'}</h2>
      <div className={layout === 'grid' ? 'grid grid-cols-4 gap-3' : layout === 'banners' ? 'grid gap-2.5' : 'grid grid-cols-2 gap-2.5'}>
        {subStores.items.map(s => <Card key={s._id} s={s} layout={layout} onOpen={onOpen} />)}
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
