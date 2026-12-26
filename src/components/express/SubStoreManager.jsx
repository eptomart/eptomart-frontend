// Express sub-stores management — one component, two modes.
//   mode="admin": Super Admin — sub-store library (create/style/delete) + this store's settings, assignments and products.
//   mode="owner": Store owner — the sub-stores the admin assigned to THEIR store: banners (if permitted), moving products, sales.
import { useEffect, useMemo, useState, useCallback } from 'react';
import toast from 'react-hot-toast';
import api from '../../utils/api';
import expressManagerApi from '../../utils/expressManagerApi';
import { confirmDialog } from '../../utils/confirmDialog';

const inp = 'border border-gray-200 rounded-lg px-2.5 py-1.5 text-sm w-full bg-white';
const errMsg = (e, d) => e?.response?.data?.message || d;
const inr = (n) => `₹${Math.round(n || 0).toLocaleString('en-IN')}`;

function ImageField({ label, value, onChange, uploader }) {
  const [busy, setBusy] = useState(false);
  const pick = async (file) => {
    if (!file) return; setBusy(true);
    try { const fd = new FormData(); fd.append('image', file); const { data } = await uploader(fd); onChange(data.url); }
    catch (e) { toast.error(errMsg(e, 'Upload failed')); } finally { setBusy(false); }
  };
  return (
    <div className="text-[11px] font-semibold text-gray-500">{label}
      <div className="flex items-center gap-2 mt-1">
        {value ? <img src={value} alt="" className="w-14 h-10 object-cover rounded border" /> : <span className="w-14 h-10 rounded border border-dashed bg-gray-50" />}
        <label className="px-2.5 py-1.5 rounded-lg border text-xs font-bold text-indigo-600 cursor-pointer">{busy ? 'Uploading…' : (value ? 'Change' : 'Upload')}
          <input type="file" accept="image/*" className="hidden" onChange={e => { pick(e.target.files?.[0]); e.target.value = ''; }} /></label>
        {value && <button type="button" onClick={() => onChange('')} className="text-xs text-red-600 font-bold">Remove</button>}
      </div>
    </div>
  );
}

// ── Admin: the sub-store library ───────────────────────────────────────────
function Library({ onChanged }) {
  const [defs, setDefs] = useState([]); const [edit, setEdit] = useState(null); const [busy, setBusy] = useState(false);
  const up = (fd) => api.post('/express/admin/sub-stores/upload-image', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
  const load = useCallback(() => api.get('/express/admin/sub-stores').then(r => setDefs(r.data.subStores || [])).catch(() => toast.error('Could not load sub-stores')), []);
  useEffect(() => { load(); }, [load]);
  const blank = { name: '', description: '', emoji: '', accent: '#16a34a', banner: '', thumbnail: '', sortOrder: defs.length, isActive: true };
  const save = async () => {
    if (!edit.name.trim()) return toast.error('Give the sub-store a name');
    setBusy(true);
    try {
      let applied = 0;
      if (edit._id) { const r = await api.put(`/express/admin/sub-stores/${edit._id}`, { ...edit, applyToAll: edit.applyToAll !== false }); applied = r.data?.applied || 0; }
      else await api.post('/express/admin/sub-stores', edit);
      toast.success(applied ? `Saved · delivery rule applied to ${applied} store${applied > 1 ? 's' : ''}` : 'Saved'); setEdit(null); load(); onChanged?.();
    } catch (e) { toast.error(errMsg(e, 'Could not save')); } finally { setBusy(false); }
  };
  const del = async (d) => {
    if (!(await confirmDialog(`Delete "${d.name}"? It is removed from every store and its products go back to each store's main shop.`, { okText: 'Delete' }))) return;
    try { await api.delete(`/express/admin/sub-stores/${d._id}`); toast.success('Deleted'); load(); onChanged?.(); } catch (e) { toast.error(errMsg(e, 'Could not delete')); }
  };
  return (
    <div className="bg-white rounded-2xl border p-4 mb-4">
      <div className="flex items-center justify-between mb-2"><div><p className="font-extrabold text-gray-800 text-sm">Sub-store library</p><p className="text-[11px] text-gray-500">Create any category you like (Proteins, Flowers, Fruits &amp; Vegetables, Hampers…), then assign it to stores below.</p></div>
        <button onClick={() => setEdit({ ...blank })} className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-bold">+ New sub-store</button></div>
      <div className="grid gap-2">
        {defs.length === 0 && <p className="text-xs text-gray-400">No sub-stores yet.</p>}
        {defs.map(d => (
          <div key={d._id} className={`flex items-center gap-3 border rounded-xl p-2.5 ${d.isActive ? '' : 'opacity-60'}`}>
            {d.thumbnail || d.banner ? <img src={d.thumbnail || d.banner} alt="" className="w-12 h-12 rounded-lg object-cover" /> : <span className="w-12 h-12 rounded-lg flex items-center justify-center text-xl" style={{ background: d.accent + '22' }}>{d.emoji || '🛍️'}</span>}
            <div className="flex-1 min-w-0"><p className="font-bold text-sm text-gray-800 truncate">{d.emoji} {d.name} {!d.isActive && <span className="text-[10px] text-gray-400">(inactive)</span>}</p>
              <p className="text-[11px] text-gray-500 truncate">{d.usedBy?.length ? `Used by: ${d.usedBy.map(s => s.name).join(', ')}` : 'Not assigned to any store yet'}</p></div>
            <button onClick={() => setEdit({ ...d })} className="text-xs font-bold text-indigo-600">Edit</button>
            <button onClick={() => del(d)} className="text-xs font-bold text-red-600">Delete</button>
          </div>))}
      </div>
      {edit && (
        <div className="mt-3 border-t pt-3 grid gap-2.5">
          <div className="grid grid-cols-4 gap-2">
            <label className="text-[11px] font-semibold text-gray-500 col-span-3">Name<input className={inp} value={edit.name} maxLength={60} onChange={e => setEdit({ ...edit, name: e.target.value })} placeholder="e.g. Fruits & Vegetables" /></label>
            <label className="text-[11px] font-semibold text-gray-500">Emoji<input className={inp} value={edit.emoji} maxLength={4} onChange={e => setEdit({ ...edit, emoji: e.target.value })} /></label>
          </div>
          <label className="text-[11px] font-semibold text-gray-500">Description<input className={inp} value={edit.description} maxLength={200} onChange={e => setEdit({ ...edit, description: e.target.value })} placeholder="Shown on the card" /></label>
          <div className="grid grid-cols-2 gap-3">
            <ImageField label="Image (shown on the shop tile)" value={edit.thumbnail || edit.banner} onChange={v => setEdit({ ...edit, thumbnail: v, banner: '' })} uploader={up} />
          </div>
          <div className="grid grid-cols-3 gap-2 items-end">
            <label className="text-[11px] font-semibold text-gray-500">Accent colour<input type="color" className="h-9 w-full rounded border" value={edit.accent || '#16a34a'} onChange={e => setEdit({ ...edit, accent: e.target.value })} /></label>
            <label className="text-[11px] font-semibold text-gray-500">Display order<input type="number" className={inp} value={edit.sortOrder} onChange={e => setEdit({ ...edit, sortOrder: e.target.value })} /></label>
            <label className="flex items-center gap-2 text-xs font-semibold text-gray-700 pb-2"><input type="checkbox" checked={edit.isActive !== false} onChange={e => setEdit({ ...edit, isActive: e.target.checked })} />Active</label>
            <label className="flex items-center gap-2 text-xs font-semibold text-gray-700 pb-2"><input type="checkbox" checked={!!edit.askGiftMessage} onChange={e => setEdit({ ...edit, askGiftMessage: e.target.checked })} />Ask for a gift message at checkout</label>
          </div>
          {/* Delivery rule — default for this sub-store at EVERY store */}
          <div className="rounded-xl border border-indigo-100 bg-indigo-50/50 p-3">
            <p className="text-xs font-extrabold text-indigo-900">Delivery rule (all stores)</p>
            <p className="text-[11px] text-gray-500 mb-2">Choose how customers can order from this sub-store. Pre-book turns same-day delivery OFF for it.</p>
            <div className="flex gap-1.5">
              {[['same_day', '⚡ Same day'], ['prebook', '📅 Pre-orders only'], ['both', '⚡+📅 Both']].map(([k, l]) => (
                <button key={k} type="button" onClick={() => setEdit({ ...edit, deliveryMode: k })}
                  className={`flex-1 py-2 rounded-lg text-xs font-black border ${(edit.deliveryMode || 'same_day') === k ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-gray-600 border-gray-200'}`}>{l}</button>
              ))}
            </div>
            {(edit.deliveryMode === 'prebook' || edit.deliveryMode === 'both') && (
              <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] font-semibold text-gray-600">
                Earliest delivery
                <select className="border rounded px-1.5 py-1" value={edit.prebookMinDays || 1} onChange={e => setEdit({ ...edit, prebookMinDays: +e.target.value, prebookMaxDays: Math.max(+e.target.value, edit.prebookMaxDays || 3) })}>
                  {[1, 2, 3, 4, 5, 6, 7, 10, 14].map(n => <option key={n} value={n}>{n} day{n > 1 ? 's' : ''}</option>)}
                </select>
                after the order · latest
                <select className="border rounded px-1.5 py-1" value={edit.prebookMaxDays || 3} onChange={e => setEdit({ ...edit, prebookMaxDays: +e.target.value })}>
                  {[1, 2, 3, 5, 7, 10, 14, 21, 30].filter(n => n >= (edit.prebookMinDays || 1)).map(n => <option key={n} value={n}>{n} day{n > 1 ? 's' : ''}</option>)}
                </select>
                <span className="w-full text-[11px] text-gray-500">e.g. minimum {edit.prebookMinDays || 1} → someone ordering today can only pick a slot from {edit.prebookMinDays || 1} day{(edit.prebookMinDays || 1) > 1 ? 's' : ''} later.</span>
              </div>
            )}
            {edit._id && (
              <label className="mt-2 flex items-center gap-2 text-xs font-semibold text-gray-700">
                <input type="checkbox" checked={edit.applyToAll !== false} onChange={e => setEdit({ ...edit, applyToAll: e.target.checked })} />
                Apply this rule to every store that already uses this sub-store now
              </label>
            )}
            <p className="text-[10px] text-gray-400 mt-1">New stores that get this sub-store start with this rule. A store owner can still change their own store's rule from Availability.</p>
          </div>
          <div className="flex gap-2"><button onClick={() => setEdit(null)} className="px-4 py-2 rounded-lg border text-sm font-bold text-gray-500">Cancel</button>
            <button disabled={busy} onClick={save} className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-bold disabled:opacity-50">{busy ? 'Saving…' : 'Save sub-store'}</button></div>
        </div>
      )}
    </div>
  );
}

// ── Move products into sub-stores (both modes) ─────────────────────────────
function ProductAssigner({ base, client, assignments, canMove }) {
  const [rows, setRows] = useState([]); const [picked, setPicked] = useState(new Set()); const [target, setTarget] = useState('');
  const [q, setQ] = useState(''); const [filter, setFilter] = useState('all'); const [busy, setBusy] = useState(false);
  const load = useCallback(() => client.get(`${base}/products`).then(r => setRows(r.data.products || [])).catch(() => toast.error('Could not load products')), [base, client]);
  useEffect(() => { load(); }, [load]);
  const nameOf = useMemo(() => Object.fromEntries(assignments.map(a => [a.subStore, a.name])), [assignments]);
  const shown = rows.filter(r => (!q || r.name.toLowerCase().includes(q.toLowerCase())) && (filter === 'all' || (filter === 'main' ? !r.subStore : r.subStore === filter)));
  const tog = (id) => setPicked(p => { const n = new Set(p); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const move = async () => {
    if (!picked.size) return toast.error('Pick at least one product');
    setBusy(true);
    try { await client.patch(`${base}/products`, { productIds: [...picked], subStoreId: target || null }); toast.success(target ? `Moved to ${nameOf[target]}` : 'Moved to the main shop'); setPicked(new Set()); load(); }
    catch (e) { toast.error(errMsg(e, 'Could not move')); } finally { setBusy(false); }
  };
  return (
    <div className="bg-white rounded-2xl border p-4">
      <p className="font-extrabold text-gray-800 text-sm mb-2">Products &amp; sub-stores</p>
      {!canMove && <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 mb-2">Moving products between sub-stores is managed by the admin for your store.</p>}
      <div className="flex flex-wrap gap-2 mb-2">
        <input className={`${inp} flex-1 min-w-[140px]`} placeholder="Search products" value={q} onChange={e => setQ(e.target.value)} />
        <select className={`${inp} w-auto`} value={filter} onChange={e => setFilter(e.target.value)}><option value="all">All products</option><option value="main">Main shop only</option>{assignments.map(a => <option key={a.subStore} value={a.subStore}>{a.name}</option>)}</select>
      </div>
      {canMove && (
        <div className="flex flex-wrap items-center gap-2 mb-2 bg-indigo-50 rounded-lg p-2">
          <span className="text-xs font-bold text-indigo-800">{picked.size} selected → move to</span>
          <select className={`${inp} w-auto`} value={target} onChange={e => setTarget(e.target.value)}><option value="">Main shop (no sub-store)</option>{assignments.map(a => <option key={a.subStore} value={a.subStore}>{a.name}</option>)}</select>
          <button disabled={busy} onClick={move} className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-bold disabled:opacity-50">{busy ? 'Moving…' : 'Move'}</button>
          <button onClick={() => setPicked(new Set(shown.map(r => r.productId)))} className="text-xs font-bold text-indigo-600">Select all shown</button>
        </div>)}
      <div className="grid gap-1 max-h-[420px] overflow-y-auto">
        {shown.length === 0 && <p className="text-xs text-gray-400 p-2">No products.</p>}
        {shown.map(r => (
          <label key={r.productId} className="flex items-center gap-2.5 border rounded-lg px-2.5 py-1.5">
            {canMove && <input type="checkbox" checked={picked.has(r.productId)} onChange={() => tog(r.productId)} />}
            {r.image ? <img src={r.image} alt="" className="w-8 h-8 rounded object-cover" /> : <span className="w-8 h-8 rounded bg-gray-100" />}
            <span className="flex-1 min-w-0"><span className="block text-sm font-semibold text-gray-800 truncate">{r.name}</span><span className="block text-[10px] text-gray-400">{r.category}</span></span>
            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${r.subStore ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-100 text-gray-500'}`}>{r.subStore ? (nameOf[r.subStore] || 'Sub-store') : 'Main shop'}</span>
          </label>))}
      </div>
    </div>
  );
}

function Report({ url, client }) {
  const [data, setData] = useState(null); const [from, setFrom] = useState(''); const [to, setTo] = useState('');
  useEffect(() => { client.get(url, { params: { from: from || undefined, to: to || undefined } }).then(r => setData(r.data)).catch(() => {}); }, [url, client, from, to]);
  return (
    <div className="bg-white rounded-2xl border p-4 mt-4">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2"><p className="font-extrabold text-gray-800 text-sm">Sales by sub-store</p>
        <div className="flex gap-1.5 items-center text-xs"><input type="date" className={`${inp} w-auto`} value={from} onChange={e => setFrom(e.target.value)} /><span>to</span><input type="date" className={`${inp} w-auto`} value={to} onChange={e => setTo(e.target.value)} /></div></div>
      {!data ? <p className="text-xs text-gray-400">Loading…</p> : data.rows.length === 0 ? <p className="text-xs text-gray-400">No paid orders in this period.</p> : (
        <div className="grid gap-1.5">{data.rows.map(r => (
          <div key={r.subStore || 'main'} className="flex items-center justify-between border rounded-lg px-3 py-2 text-sm"><span className="font-semibold text-gray-800">{r.name}</span>
            <span className="text-xs text-gray-500">{r.orders} orders · {r.units} units · <b className="text-gray-800">{inr(r.sales)}</b></span></div>))}
          <p className="text-right text-xs font-bold text-gray-700 mt-1">Total {inr(data.totalSales)}</p></div>)}
    </div>
  );
}

// ── Admin: move the old Fruit Baskets & Hampers catalogue into this store as sub-stores ──
function BasketImport({ store, onDone }) {
  const base = `/express/admin/stores/${store._id}/import-baskets`;
  const [open, setOpen] = useState(false); const [data, setData] = useState(null); const [pick, setPick] = useState({}); const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState('prebook');
  const load = () => api.get(base).then(r => { setData(r.data); const p = {}; r.data.products.forEach(x => { p[x._id] = x.imported ? 'skip' : x.suggested; }); setPick(p); }).catch(() => toast.error('Could not load the baskets'));
  useEffect(() => { if (open && !data) load(); }, [open]);   // eslint-disable-line react-hooks/exhaustive-deps
  const run = async () => {
    const picks = Object.entries(pick).filter(([, v]) => v !== 'skip').map(([id, target]) => ({ id, target }));
    if (!picks.length) return toast.error('Nothing selected');
    setBusy(true);
    try { const r = await api.post(base, { picks, deliveryMode: mode, prebookMinDays: 1, prebookMaxDays: 7 }); toast.success(`Imported ${r.data.created}${r.data.skipped ? `, skipped ${r.data.skipped}` : ''}`); setData(null); load(); onDone && onDone(); }
    catch (e) { toast.error(e?.response?.data?.message || 'Import failed'); } finally { setBusy(false); }
  };
  return (
    <div className="bg-white rounded-2xl border p-4">
      <button onClick={() => setOpen(o => !o)} className="w-full flex items-center justify-between text-left">
        <span><span className="block font-extrabold text-gray-800 text-sm">🧺🎁 Fruit Baskets &amp; Gift Hampers</span><span className="block text-[11px] text-gray-500">Move the old Baskets &amp; Hampers products into {store.name} as sub-stores</span></span>
        <span className="text-xs font-bold text-indigo-600">{open ? 'Hide' : 'Open'}</span>
      </button>
      {open && (!data ? <p className="text-sm text-gray-400 mt-3">Loading…</p> : (
        <div className="mt-3 space-y-2">
          {!data.products.length && <p className="text-sm text-gray-500">No Fruit Basket / Hamper products found.</p>}
          {data.products.map(p => (
            <div key={p._id} className="flex items-center gap-2 border rounded-xl p-2">
              {p.image ? <img src={p.image} alt="" className="w-10 h-10 rounded-lg object-cover" /> : <span className="w-10 h-10 rounded-lg bg-gray-100 flex items-center justify-center">🧺</span>}
              <span className="flex-1 min-w-0"><span className="block text-sm font-bold text-gray-800 truncate">{p.name}</span><span className="block text-[11px] text-gray-500">₹{p.price}{p.imported ? ' · already imported' : ''}{p.active ? '' : ' · inactive'}</span></span>
              <select value={pick[p._id] || 'skip'} disabled={p.imported} onChange={e => setPick(s => ({ ...s, [p._id]: e.target.value }))} className="border rounded-lg px-2 py-1.5 text-xs font-bold">
                <option value="fruit-baskets">Fruit Baskets</option><option value="gift-hampers">Gift Hampers</option><option value="skip">Skip</option>
              </select>
            </div>
          ))}
          <div className="flex items-center gap-2 text-xs text-gray-600 flex-wrap">Delivery:
            {[['prebook', '📅 Pre-book (1–7 days)'], ['same_day', '⚡ Same day']].map(([k, l]) => <button key={k} onClick={() => setMode(k)} className={`px-3 py-1.5 rounded-full font-bold border ${mode === k ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-gray-600'}`}>{l}</button>)}
            <span className="text-[11px] text-gray-400">The store owner can change this later.</span>
          </div>
          <button disabled={busy} onClick={run} className="w-full py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-black disabled:opacity-50">{busy ? 'Importing…' : 'Import selected'}</button>
          <p className="text-[11px] text-gray-400">Products keep their price, photos and contents. The old Baskets &amp; Hampers section and its past orders are not changed — switch it off from its own admin page when you are ready.</p>
        </div>
      ))}
    </div>
  );
}

// ── Admin: one store's sub-store settings ─────────────────────────────────
function AdminStoreConfig({ store, library }) {
  const [cfg, setCfg] = useState(null); const [busy, setBusy] = useState(false);
  const base = `/express/admin/stores/${store._id}/sub-stores`;
  const reportClient = useMemo(() => ({ get: (u, o) => api.get(u, { ...o, params: { ...(o?.params || {}), storeId: store._id } }) }), [store._id]);
  const up = (fd) => api.post('/express/admin/sub-stores/upload-image', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
  const load = useCallback(() => api.get(base).then(r => setCfg(r.data.config)).catch(() => toast.error('Could not load store settings')), [base]);
  useEffect(() => { load(); }, [load, library]);
  if (!cfg) return <p className="text-sm text-gray-400 p-3">Loading…</p>;
  const save = async (patch, ok = 'Saved') => {
    setBusy(true);
    try { const { data } = await api.put(base, patch); setCfg(data.config); toast.success(ok); } catch (e) { toast.error(errMsg(e, 'Could not save')); } finally { setBusy(false); }
  };
  const asPayload = (list) => list.map((a, i) => ({ subStore: a.subStore, isVisible: a.isVisible, featured: a.featured, sortOrder: i, banner: a.banner, thumbnail: a.thumbnail }));
  const patchA = (id, p) => setCfg(c => ({ ...c, assignments: c.assignments.map(a => a.subStore === id ? { ...a, ...p } : a) }));
  const move = (i, d) => setCfg(c => { const l = [...c.assignments]; const j = i + d; if (j < 0 || j >= l.length) return c; [l[i], l[j]] = [l[j], l[i]]; return { ...c, assignments: l }; });
  const available = library.filter(d => !cfg.assignments.some(a => a.subStore === d._id));
  return (
    <div className="grid gap-4">
      <BasketImport store={store} onDone={load} />
      <div className="bg-white rounded-2xl border p-4">
        <div className="flex items-center justify-between gap-3">
          <div><p className="font-extrabold text-gray-800 text-sm">Sub-stores for {store.name}</p><p className="text-[11px] text-gray-500">OFF = the store looks and works exactly as before.</p></div>
          <button disabled={busy} onClick={() => save({ enabled: !cfg.enabled }, cfg.enabled ? 'Sub-stores turned off' : 'Sub-stores turned on')} className={`px-4 py-2 rounded-full text-sm font-extrabold ${cfg.enabled ? 'bg-green-600 text-white' : 'bg-gray-200 text-gray-600'}`}>{cfg.enabled ? 'ON' : 'OFF'}</button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-3 items-end">
          <label className="text-[11px] font-semibold text-gray-500">Customer layout
            <select className={inp} value={cfg.layout} onChange={e => save({ layout: e.target.value })}><option value="cards">Cards (2 per row)</option><option value="banners">Full-width banners</option><option value="grid">Compact icon grid</option></select></label>
          <label className="flex items-center gap-2 text-xs font-semibold text-gray-700"><input type="checkbox" checked={cfg.ownerCanEditBanner} onChange={e => save({ ownerCanEditBanner: e.target.checked })} />Owner can change banners</label>
          <label className="flex items-center gap-2 text-xs font-semibold text-gray-700"><input type="checkbox" checked={cfg.ownerCanMoveProducts} onChange={e => save({ ownerCanMoveProducts: e.target.checked })} />Owner can move products</label>
        </div>
      </div>

      <div className="bg-white rounded-2xl border p-4">
        <p className="font-extrabold text-gray-800 text-sm mb-2">Sub-stores in this store</p>
        {cfg.assignments.length === 0 && <p className="text-xs text-gray-400 mb-2">None assigned yet — add some below.</p>}
        <div className="grid gap-2">
          {cfg.assignments.map((a, i) => (
            <div key={a.subStore} className="border rounded-xl p-2.5">
              <div className="flex items-start gap-2">
                <div className="flex flex-col"><button onClick={() => move(i, -1)} className="text-[10px] leading-none text-gray-400">▲</button><button onClick={() => move(i, 1)} className="text-[10px] leading-none text-gray-400">▼</button></div>
                <p className="flex-1 min-w-0 font-bold text-sm text-gray-800 break-words">{a.emoji} {a.name} <span className="text-[10px] font-normal text-gray-400">· {a.productCount} products{!a.defActive ? ' · inactive' : ''}</span></p>
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 mt-1.5 pl-5">
                <label className="text-[11px] font-semibold text-gray-600 flex items-center gap-1"><input type="checkbox" checked={a.isVisible} onChange={e => patchA(a.subStore, { isVisible: e.target.checked })} />Visible</label>
                <label className="text-[11px] font-semibold text-gray-600 flex items-center gap-1"><input type="checkbox" checked={a.featured} onChange={e => patchA(a.subStore, { featured: e.target.checked })} />Featured</label>
                <button onClick={async () => { if (await confirmDialog(`Remove "${a.name}" from ${store.name}? Its products here go back to the main shop.`, { okText: 'Remove' })) save({ assignments: asPayload(cfg.assignments.filter(x => x.subStore !== a.subStore)) }, 'Removed'); }} className="text-xs font-bold text-red-600">Remove</button>
              </div>
              <div className="mt-2">
                <ImageField label="Image for this store (optional — otherwise the default image)" value={a.thumbnail || a.banner || ''} onChange={v => patchA(a.subStore, { thumbnail: v, banner: '' })} uploader={up} />
              </div>
            </div>))}
        </div>
        <div className="flex flex-wrap gap-2 mt-3 items-center">
          {cfg.assignments.length > 0 && <button disabled={busy} onClick={() => save({ assignments: asPayload(cfg.assignments) })} className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-bold disabled:opacity-50">Save order &amp; visibility</button>}
          {available.length > 0 && (
            <select className={`${inp} w-auto`} value="" onChange={e => e.target.value && save({ assignments: [...asPayload(cfg.assignments), { subStore: e.target.value, isVisible: true, sortOrder: cfg.assignments.length }] }, 'Added')}>
              <option value="">+ Add a sub-store…</option>{available.map(d => <option key={d._id} value={d._id}>{d.emoji} {d.name}</option>)}</select>)}
        </div>
      </div>

      {cfg.assignments.length > 0 && <ProductAssigner base={base} client={api} assignments={cfg.assignments} canMove />}
      <Report url="/express/admin/sub-stores/report" client={reportClient} />
    </div>
  );
}

export default function SubStoreManager({ mode = 'owner', store = null }) {
  const [library, setLibrary] = useState([]); const [tick, setTick] = useState(0);
  const [cfg, setCfg] = useState(null);
  const loadLib = useCallback(() => api.get('/express/admin/sub-stores').then(r => setLibrary(r.data.subStores || [])).catch(() => {}), []);
  useEffect(() => { if (mode === 'admin') loadLib(); }, [mode, loadLib, tick]);
  const loadOwner = useCallback(() => expressManagerApi.get('/owner/sub-stores').then(r => setCfg(r.data.config)).catch(() => toast.error('Could not load sub-stores')), []);
  useEffect(() => { if (mode === 'owner') loadOwner(); }, [mode, loadOwner]);

  if (mode === 'admin') return (<div><Library onChanged={() => setTick(t => t + 1)} />{store ? <AdminStoreConfig key={store._id} store={store} library={library} /> : <p className="text-xs text-gray-500">Pick a store in "Manage a Store" to assign sub-stores to it.</p>}</div>);

  if (!cfg) return <p className="text-sm text-gray-400 p-4">Loading…</p>;
  if (!cfg.enabled) return <p className="text-sm text-gray-500 p-4">Sub-stores are not enabled for your store. Ask the admin to switch them on.</p>;
  const up = (fd) => expressManagerApi.post('/owner/upload-image', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
  const setBanner = async (id, p) => { try { const { data } = await expressManagerApi.patch(`/owner/sub-stores/${id}/banner`, p); setCfg(data.config); toast.success('Saved'); } catch (e) { toast.error(errMsg(e, 'Could not save')); } };
  return (
    <div className="grid gap-4">
      <div className="bg-white rounded-2xl border p-4">
        <p className="font-extrabold text-gray-800 text-sm mb-2">Your sub-stores</p>
        {cfg.assignments.length === 0 ? <p className="text-xs text-gray-400">The admin hasn't assigned any sub-stores to your store yet.</p> : (
          <div className="grid gap-2">{cfg.assignments.map(a => (
            <div key={a.subStore} className="border rounded-xl p-2.5">
              <div className="flex items-center gap-2"><p className="flex-1 font-bold text-sm text-gray-800">{a.emoji} {a.name} <span className="text-[10px] font-normal text-gray-400">· {a.productCount} products{!a.isVisible ? ' · hidden by admin' : ''}</span></p></div>
              {cfg.ownerCanEditBanner && (
                <div className="grid grid-cols-2 gap-3 mt-2">
                  <ImageField label="Image" value={a.thumbnail || a.banner || a.defThumbnail || a.defBanner} onChange={v => setBanner(a.subStore, { thumbnail: v, banner: '' })} uploader={up} />
                </div>)}
            </div>))}</div>)}
      </div>
      {cfg.assignments.length > 0 && <ProductAssigner base="/owner/sub-stores" client={expressManagerApi} assignments={cfg.assignments} canMove={cfg.ownerCanMoveProducts} />}
      <Report url="/owner/sub-stores/report" client={expressManagerApi} />
    </div>
  );
}
