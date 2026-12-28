// ============================================
// EPTOMART EXPRESS — Purchases & day P&L (store owner, and admin acting as a store)
// Every item that went out in paid orders for the chosen days, with MRP, online price, unit, min, max and purchase cost all editable
// in one mobile-friendly list (the item name is read-only). Saving also re-stamps those orders' cost so the P&L matches.
// ============================================
import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { FiSave, FiRefreshCw } from 'react-icons/fi';
import expressManagerApi from '../../utils/expressManagerApi';
import { istDay } from './OrderSearch';

const UNIT_OPTIONS = ['kg', 'gram', 'litre', 'ml', 'piece', 'dozen', 'bunch', 'string', 'box', 'pack', 'bag', 'crate', 'tray', 'bottle', 'leaf'];
const inr = (n) => `₹${(Math.round((Number(n) || 0) * 100) / 100).toLocaleString('en-IN')}`;
const RANGES = [['Today', () => [istDay(0), istDay(0)]], ['Yesterday', () => [istDay(-1), istDay(-1)]], ['7 days', () => [istDay(-6), istDay(0)]], ['All so far', () => ['all', 'all']]];
const num = (v) => (v === '' || v == null ? '' : v);

export default function PurchasesPanel() {
  const [range, setRange] = useState(() => RANGES[0][1]());
  const [report, setReport] = useState(null);
  const [catalog, setCatalog] = useState({});
  const [edits, setEdits] = useState({});     // productId -> { field: value }
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = () => {
    setLoading(true);
    Promise.all([
      expressManagerApi.get('/owner/purchases', { params: { from: range[0], to: range[1] } }),
      expressManagerApi.get('/owner/catalog'),
    ]).then(([r, c]) => {
      setReport(r.data);
      setCatalog(Object.fromEntries((c.data.items || []).filter(i => i.productId).map(i => [String(i.productId), i])));
      setEdits({});
    }).catch((e) => toast.error(e?.response?.data?.message || 'Failed to load purchases'))
      .finally(() => setLoading(false));
  };
  useEffect(() => { load(); }, [range[0], range[1]]);   // eslint-disable-line react-hooks/exhaustive-deps

  const rows = useMemo(() => (report?.items || []).map(r => {
    const c = catalog[r.productId] || {};
    return { ...r, base: { mrp: c.mrp ?? '', price: c.onlinePrice ?? c.price ?? '', unit: c.unit || r.unit || 'kg', min: c.minQty ?? '', max: c.maxQty ?? '', cost: c.costPrice ?? r.cost ?? '' } };
  }), [report, catalog]);

  const val = (r, f) => (edits[r.productId] && f in edits[r.productId]) ? edits[r.productId][f] : r.base[f];
  const setF = (r, f, v) => setEdits(e => ({ ...e, [r.productId]: { ...e[r.productId], [f]: v } }));
  const dirtyIds = Object.keys(edits).filter(id => Object.keys(edits[id] || {}).length);

  const saveAll = async () => {
    if (!dirtyIds.length) return toast('Nothing changed');
    setSaving(true);
    let failed = 0;
    for (const id of dirtyIds) {
      const e = edits[id];
      try {
        const body = { expressProductId: id };
        if ('mrp' in e) body.mrp = e.mrp === '' ? null : Number(e.mrp);
        if ('price' in e && e.price !== '') body.onlinePrice = Number(e.price);
        if ('cost' in e && e.cost !== '') body.costPrice = Number(e.cost);
        if (Object.keys(body).length > 1) await expressManagerApi.post('/owner/items', body);
        if ('min' in e || 'max' in e) {
          const lim = {}; if ('min' in e) lim.min = e.min === '' ? null : Number(e.min); if ('max' in e) lim.max = e.max === '' ? null : Number(e.max);
          await expressManagerApi.patch(`/owner/items/${id}/limits`, lim);
        }
        if ('unit' in e) await expressManagerApi.patch(`/owner/products/${id}`, { unit: e.unit });
      } catch (err) { failed++; toast.error(`${rows.find(r => r.productId === id)?.name || 'Item'}: ${err?.response?.data?.message || err.message || 'failed'}`); }
    }
    try { await expressManagerApi.post('/owner/purchases/apply-costs', { from: range[0] === 'all' ? undefined : range[0], to: range[1] === 'all' ? undefined : range[1] }); } catch { /* P&L refresh is best-effort */ }
    setSaving(false);
    if (!failed) toast.success('Saved — P&L updated');
    load();
  };

  const s = report?.summary;
  const inp = 'w-full border rounded-lg px-2 py-1.5 text-sm bg-white';
  const lab = 'block text-[10px] font-bold uppercase tracking-wide text-gray-400 mb-0.5';
  const active = RANGES.find(([, fn]) => { const [f, t] = fn(); return f === range[0] && t === range[1]; })?.[0];

  return (
    <div className="pb-24">
      <div className="flex flex-wrap items-center gap-1.5 mb-3">
        {RANGES.map(([label, fn]) => (
          <button key={label} onClick={() => setRange(fn())} className={`px-3 py-1 rounded-full text-[11px] font-bold ${active === label ? 'bg-indigo-600 text-white' : 'bg-gray-100 text-gray-600'}`}>{label}</button>
        ))}
        <input type="date" value={range[0] === 'all' ? '' : range[0]} onChange={e => setRange([e.target.value, range[1] === 'all' ? e.target.value : range[1]])} className="border rounded-lg px-2 py-1 text-xs bg-white" />
        <input type="date" value={range[1] === 'all' ? '' : range[1]} onChange={e => setRange([range[0] === 'all' ? e.target.value : range[0], e.target.value])} className="border rounded-lg px-2 py-1 text-xs bg-white" />
        <button onClick={load} className="p-1.5 rounded-lg border text-gray-500" title="Reload"><FiRefreshCw size={13} /></button>
      </div>

      {s && (
        <div className="rounded-xl p-3 mb-3 text-white" style={{ background: 'linear-gradient(135deg,#312e81,#4f46e5)' }}>
          <p className="text-[11px] text-indigo-200 mb-1">{report.orderCount} paid order{report.orderCount === 1 ? '' : 's'} · profit after items, packing, transport &amp; fees</p>
          <p className={`text-2xl font-black ${s.profit < 0 ? 'text-red-300' : ''}`}>{inr(s.profit)}</p>
          <div className="grid grid-cols-2 gap-x-4 gap-y-0.5 mt-2 text-[11px] text-indigo-100">
            <span>Items sold</span><span className="text-right">{inr(s.itemsRevenue)}</span>
            <span>Delivery + platform fee</span><span className="text-right">{inr(s.delivery + s.platform)}</span>
            {s.coupon > 0 && <><span>Coupons</span><span className="text-right">− {inr(s.coupon)}</span></>}
            <span>Purchase cost</span><span className="text-right">− {inr(s.purchaseCost)}</span>
            <span>Packing</span><span className="text-right">− {inr(s.packing)}</span>
            <span>Transport</span><span className="text-right">− {inr(s.transport)}</span>
            {s.riderCost > 0 && <><span>Rider / delivery partner</span><span className="text-right">− {inr(s.riderCost)}</span></>}
            {s.razorpayFee > 0 && <><span>Payment fees</span><span className="text-right">− {inr(s.razorpayFee)}</span></>}
          </div>
          {report.missingCost > 0 && <p className="mt-2 text-[11px] text-amber-200">⚠ {report.missingCost} item(s) have no purchase cost yet — enter it below for an accurate profit.</p>}
          <p className="mt-1 text-[10px] text-indigo-300">Packing &amp; transport per bill are entered on each order (Orders tab).</p>
        </div>
      )}

      {loading ? <p className="text-sm text-gray-400 text-center py-6">Loading…</p>
        : rows.length === 0 ? <p className="text-sm text-gray-400 text-center py-6">No items sold in this period.</p>
        : (
          <div className="grid gap-2">
            {rows.map(r => {
              const changed = !!(edits[r.productId] && Object.keys(edits[r.productId]).length);
              return (
                <div key={r.productId} className={`bg-white border rounded-xl p-3 ${changed ? 'border-indigo-400' : ''} ${val(r, 'cost') === '' ? 'border-amber-300' : ''}`}>
                  <div className="flex items-baseline justify-between gap-2 mb-2">
                    <p className="font-bold text-sm text-gray-800">{r.name}</p>
                    <p className="text-[11px] text-gray-500 shrink-0">sold {r.qtySold} {r.unit} · {inr(r.revenue)}</p>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <label><span className={lab}>MRP ₹</span><input className={inp} type="number" inputMode="decimal" value={num(val(r, 'mrp'))} onChange={e => setF(r, 'mrp', e.target.value)} /></label>
                    <label><span className={lab}>Online ₹</span><input className={inp} type="number" inputMode="decimal" value={num(val(r, 'price'))} onChange={e => setF(r, 'price', e.target.value)} /></label>
                    <label><span className={lab}>Unit</span>
                      <select className={inp} value={val(r, 'unit')} onChange={e => setF(r, 'unit', e.target.value)}>
                        {[...new Set([val(r, 'unit'), ...UNIT_OPTIONS])].map(u => <option key={u} value={u}>{u}</option>)}
                      </select></label>
                    <label><span className={lab}>Min qty</span><input className={inp} type="number" inputMode="decimal" value={num(val(r, 'min'))} onChange={e => setF(r, 'min', e.target.value)} /></label>
                    <label><span className={lab}>Max qty</span><input className={inp} type="number" inputMode="decimal" value={num(val(r, 'max'))} onChange={e => setF(r, 'max', e.target.value)} /></label>
                    <label><span className={`${lab} text-amber-600`}>Purchase ₹</span><input className={`${inp} border-amber-300`} type="number" inputMode="decimal" value={num(val(r, 'cost'))} onChange={e => setF(r, 'cost', e.target.value)} placeholder="cost" /></label>
                  </div>
                </div>
              );
            })}
          </div>
        )}

      <div className="fixed left-0 right-0 bottom-16 z-[9990] px-4 pointer-events-none">
        <div className="max-w-3xl mx-auto pointer-events-auto">
          <button onClick={saveAll} disabled={saving || !dirtyIds.length}
            className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-indigo-600 text-white text-sm font-black shadow-lg disabled:opacity-40">
            <FiSave size={15} /> {saving ? 'Saving…' : dirtyIds.length ? `Save ${dirtyIds.length} change${dirtyIds.length === 1 ? '' : 's'} & update P&L` : 'No changes'}
          </button>
        </div>
      </div>
    </div>
  );
}
