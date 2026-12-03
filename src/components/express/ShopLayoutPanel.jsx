// How the store's Express shop looks to customers: card layout, category style, category order, hide/show.
// Store owner (or admin acting as the store). Backend: /express/manager/owner/shop-layout
import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import expressManagerApi from '../../utils/expressManagerApi';

const pill = (on) => `px-3 py-2 rounded-xl text-xs font-bold border ${on ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-gray-600'}`;

export default function ShopLayoutPanel({ categoryNames = [], onClose }) {
  const [layout, setLayout] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { expressManagerApi.get('/owner/shop-layout').then(({ data }) => setLayout(data.layout)).catch(() => toast.error('Could not load layout')); }, []);
  if (!layout) return <div className="bg-white border rounded-xl p-3 mb-3 text-sm text-gray-400">Loading layout…</div>;

  // all names: saved order first, then any others
  const names = [...new Set([...(layout.categoryOrder || []).filter(n => categoryNames.includes(n)), ...categoryNames])];
  const hidden = new Set(layout.hiddenCategories || []);
  const patch = (changes) => setLayout(l => ({ ...l, ...changes }));
  const move = (i, d) => { const a = [...names]; const j = i + d; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; patch({ categoryOrder: a }); };
  const toggle = (n) => { const h = new Set(hidden); h.has(n) ? h.delete(n) : h.add(n); patch({ hiddenCategories: [...h] }); };
  const save = async () => {
    setBusy(true);
    try {
      const { data } = await expressManagerApi.patch('/owner/shop-layout', { view: layout.view, columns: layout.columns, categoryStyle: layout.categoryStyle, categoryOrder: names, hiddenCategories: [...hidden] });
      setLayout(data.layout); toast.success('Shop layout saved — customers see it within a minute');
    } catch (e) { toast.error(e?.response?.data?.message || 'Could not save'); } finally { setBusy(false); }
  };

  return (
    <div className="bg-white border rounded-xl p-3 mb-3">
      <div className="flex items-center justify-between mb-2">
        <p className="text-xs font-bold text-indigo-900">Shop layout (what customers see)</p>
        <button onClick={onClose} className="text-xs text-gray-400">Close</button>
      </div>

      <p className="text-[11px] text-gray-500 mb-1">Products</p>
      <div className="flex flex-wrap gap-2 mb-3">
        <button className={pill(layout.view === 'grid' && layout.columns === 2)} onClick={() => patch({ view: 'grid', columns: 2 })}>Grid · 2 per row</button>
        <button className={pill(layout.view === 'grid' && layout.columns === 3)} onClick={() => patch({ view: 'grid', columns: 3 })}>Compact · 3 per row</button>
        <button className={pill(layout.view === 'list')} onClick={() => patch({ view: 'list' })}>Large · 1 per row</button>
      </div>

      <p className="text-[11px] text-gray-500 mb-1">Categories</p>
      <div className="flex flex-wrap gap-2 mb-1">
        <button className={pill(layout.categoryStyle === 'chips')} onClick={() => patch({ categoryStyle: 'chips' })}>Filter chips</button>
        <button className={pill(layout.categoryStyle === 'tiles')} onClick={() => patch({ categoryStyle: 'tiles' })}>Picture tiles</button>
        <button className={pill(layout.categoryStyle === 'sections')} onClick={() => patch({ categoryStyle: 'sections' })}>All categories, one page</button>
      </div>
      <p className="text-[11px] text-gray-400 mb-3">
        {layout.categoryStyle === 'chips' && 'A row of category buttons; customers tap one to filter.'}
        {layout.categoryStyle === 'tiles' && 'A row of picture tiles (uses a product photo from each category).'}
        {layout.categoryStyle === 'sections' && 'Every category is shown one after another with a heading, so customers just scroll.'}
      </p>

      <p className="text-[11px] text-gray-500 mb-1">Order & visibility</p>
      <div className="divide-y border rounded-lg mb-3">
        {names.length === 0 && <p className="p-3 text-xs text-gray-400">Add products to your store to arrange their categories.</p>}
        {names.map((n, i) => (
          <div key={n} className="flex items-center gap-2 px-3 py-2 text-sm">
            <span className={`flex-1 truncate ${hidden.has(n) ? 'text-gray-300 line-through' : ''}`}>{n}</span>
            <button onClick={() => move(i, -1)} disabled={i === 0} className="px-2 text-gray-500 disabled:opacity-30" aria-label="Move up">↑</button>
            <button onClick={() => move(i, 1)} disabled={i === names.length - 1} className="px-2 text-gray-500 disabled:opacity-30" aria-label="Move down">↓</button>
            <label className="flex items-center gap-1 text-[11px] text-gray-500"><input type="checkbox" checked={!hidden.has(n)} onChange={() => toggle(n)} /> Show</label>
          </div>
        ))}
      </div>
      <button disabled={busy} onClick={save} className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-bold disabled:opacity-50">{busy ? 'Saving…' : 'Save layout'}</button>
    </div>
  );
}
