// ============================================
// A88 — Koyambedu-side super store (Super Admin)
// Stock · Daily purchase · Daily settlement (landing cost) · Stores · Bills
// Talks only to /koyambedu/a88/* (see backend routes/a88.js).
// ============================================
import { useState, useEffect, useCallback } from 'react';
import api from '../../../utils/api';
import toast from 'react-hot-toast';

const todayStr = () => new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
const money = (n) => `₹${(Number(n) || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const errMsg = (e, d) => e?.response?.data?.message || d;
const inputCls = 'border rounded-lg px-2.5 py-1.5 text-sm w-full';
const btn = 'px-3 py-1.5 rounded-lg text-sm font-bold disabled:opacity-50';
const SECTIONS = [['purchase', '🛒 Purchase'], ['settle', '🧮 Settlement'], ['stock', '📦 Stock'], ['stores', '🏬 Stores'], ['bills', '🧾 Bills']];

function Purchase({ date, setDate }) {
  const [data, setData] = useState({ purchases: [], totalKg: 0, totalCost: 0, settlement: null });
  const [q, setQ] = useState(''); const [results, setResults] = useState([]);
  const [prod, setProd] = useState(null);
  const [f, setF] = useState({ purchasedQty: '', weightBefore: '', rate: '' });
  const [after, setAfter] = useState({}); const [busy, setBusy] = useState(false);
  const load = useCallback(async () => { try { const { data: d } = await api.get(`/koyambedu/a88/purchases?date=${date}`); setData(d); } catch (e) { toast.error(errMsg(e, 'Failed to load')); } }, [date]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    if (!q.trim() || prod) { setResults([]); return; }
    const t = setTimeout(async () => { try { const { data: d } = await api.get(`/koyambedu/a88/catalog?q=${encodeURIComponent(q)}`); setResults(d.products || []); } catch { /* ignore */ } }, 250);
    return () => clearTimeout(t);
  }, [q, prod]);
  const pick = (p) => { setProd(p); setQ(p.name); setResults([]); setAfter({}); };
  const graded = prod && prod.grades.length > 1;
  const locked = !!data.settlement;
  const gradedSum = graded ? Object.values(after).reduce((s, v) => s + (Number(v) || 0), 0) : Number(f.weightBefore) || 0;
  const loss = Math.max(0, (Number(f.weightBefore) || 0) - gradedSum);
  const save = async () => {
    if (!prod) return toast.error('Search and pick an item');
    setBusy(true);
    try {
      const grades = prod.grades.length > 1 ? prod.grades.map(g => ({ gradeKey: g.gradeKey, weightAfter: after[g.gradeKey] })) : [{ gradeKey: prod.grades[0].gradeKey, weightAfter: after[prod.grades[0].gradeKey] || f.weightBefore }];
      await api.post('/koyambedu/a88/purchases', { date, productId: prod._id, purchasedQty: f.purchasedQty || f.weightBefore, weightBefore: f.weightBefore, rate: f.rate, grades });
      toast.success('Purchase added to A88 stock');
      setProd(null); setQ(''); setF({ purchasedQty: '', weightBefore: '', rate: '' }); setAfter({}); load();
    } catch (e) { toast.error(errMsg(e, 'Failed to save')); } finally { setBusy(false); }
  };
  const del = async (id) => { if (!window.confirm('Delete this purchase?')) return; try { await api.delete(`/koyambedu/a88/purchases/${id}`); load(); } catch (e) { toast.error(errMsg(e, 'Failed')); } };
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2"><label className="text-sm font-semibold">Date</label><input type="date" value={date} onChange={e => setDate(e.target.value)} className="border rounded-lg px-2.5 py-1.5 text-sm" /></div>
      {locked && <p className="text-sm bg-amber-50 border border-amber-200 text-amber-800 rounded-lg px-3 py-2">This day is settled — purchases are locked. Re-open it in Settlement to change.</p>}
      {!locked && (
        <div className="bg-white border rounded-xl p-3 space-y-3">
          <div className="relative">
            <input value={q} onChange={e => { setQ(e.target.value); setProd(null); }} placeholder="Search item (inherited from Koyambedu Daily)…" className={inputCls} />
            {results.length > 0 && (
              <div className="absolute z-10 left-0 right-0 bg-white border rounded-lg shadow max-h-56 overflow-auto mt-1">
                {results.map(p => <button key={p._id} onClick={() => pick(p)} className="block w-full text-left px-3 py-2 text-sm hover:bg-green-50">{p.name} <span className="text-gray-400">· {p.unit}</span></button>)}
              </div>
            )}
          </div>
          {prod && (
            <>
              <div className="rounded-lg border border-orange-200 bg-orange-50/50 p-2.5">
                <p className="text-xs font-black text-orange-800 mb-1.5">1 · Raw stock — as bought, before grading</p>
                <div className="grid grid-cols-2 gap-2">
                  <label className="text-xs text-gray-600">Raw weight (kg)<input type="number" inputMode="decimal" min="0" step="any" value={f.weightBefore} onChange={e => setF({ ...f, weightBefore: e.target.value, purchasedQty: e.target.value })} className={inputCls} /></label>
                  <label className="text-xs text-gray-600">Buying rate ₹ / kg<input type="number" inputMode="decimal" min="0" step="any" value={f.rate} onChange={e => setF({ ...f, rate: e.target.value })} className={inputCls} /></label>
                </div>
                {Number(f.weightBefore) > 0 && Number(f.rate) >= 0 && f.rate !== '' && <p className="text-xs text-gray-500 mt-1">Purchase cost: {money(Number(f.weightBefore) * Number(f.rate))}</p>}
              </div>
              <div className="rounded-lg border border-green-200 bg-green-50/50 p-2.5">
                <p className="text-xs font-black text-green-800 mb-1.5">2 · Graded stock — after grading{graded ? ' (kg per grade)' : ' (no grades for this item)'}</p>
                <div className="grid grid-cols-3 gap-2">
                  {prod.grades.map(g => (
                    <label key={g.gradeKey} className="text-xs text-gray-600">{graded ? g.name : 'Good weight (kg)'}
                      <input type="number" inputMode="decimal" min="0" step="any" value={after[g.gradeKey] ?? (graded ? '' : f.weightBefore)} onChange={e => setAfter({ ...after, [g.gradeKey]: e.target.value })} className={inputCls} />
                    </label>
                  ))}
                </div>
                {Number(f.weightBefore) > 0 && <p className="text-xs text-gray-600 mt-1.5">Graded total <b>{gradedSum.toFixed(2)} kg</b> · wastage <b className={loss > 0 ? 'text-red-600' : ''}>{loss.toFixed(2)} kg</b> · cost is spread over the good kg</p>}
              </div>
              <button disabled={busy || !f.weightBefore || f.rate === '' || gradedSum > Number(f.weightBefore) + 0.001} onClick={save} className={`${btn} bg-green-600 text-white`}>Add to A88 stock</button>
              {gradedSum > Number(f.weightBefore) + 0.001 && <p className="text-xs text-red-600">Graded weight cannot be more than the raw weight.</p>}
            </>
          )}
        </div>
      )}
      <div className="bg-white border rounded-xl divide-y">
        {data.purchases.length === 0 && <p className="p-3 text-sm text-gray-400">No purchases for this day.</p>}
        {data.purchases.map(p => (
          <div key={p._id} className="p-3 text-sm flex items-center gap-2">
            <div className="flex-1 min-w-0">
              <p className="font-bold">{p.name}</p>
              <p className="text-xs text-gray-500">Bought {p.purchasedQty} kg · before grading {p.weightBefore} kg @ {money(p.rate)} = {money(p.totalCost)}</p>
              <p className="text-xs text-gray-500">After grading: {p.lines.map(l => `${l.gradeKey || 'all'} ${l.weightAfter} kg`).join(', ')}</p>
            </div>
            {!locked && <button onClick={() => del(p._id)} className="text-xs text-red-600 font-bold">Delete</button>}
          </div>
        ))}
        {data.purchases.length > 0 && <div className="p-3 text-sm font-bold flex justify-between"><span>Total {data.totalKg} kg</span><span>{money(data.totalCost)}</span></div>}
      </div>
    </div>
  );
}

function Settlement({ date, setDate }) {
  const [p, setP] = useState(null);
  const [e, setE] = useState({ loadman: '', eb: '', rent: '', other: '' });
  const [busy, setBusy] = useState(false); const [out, setOut] = useState(null);
  const qs = new URLSearchParams({ date, ...Object.fromEntries(Object.entries(e).map(([k, v]) => [k, v || 0])) }).toString();
  const load = useCallback(async () => { try { const { data } = await api.get(`/koyambedu/a88/settlement?${qs}`); setP(data); } catch (err) { toast.error(errMsg(err, 'Failed')); } }, [qs]);
  useEffect(() => { const t = setTimeout(load, 200); return () => clearTimeout(t); }, [load]);
  useEffect(() => { if (p?.settlement) setE({ loadman: p.settlement.loadman || '', eb: p.settlement.eb || '', rent: p.settlement.rent || '', other: p.settlement.other || '' }); }, [p?.settlement?._id]); // eslint-disable-line
  const act = async (fn, ok) => { setBusy(true); try { const r = await fn(); if (ok) toast.success(ok(r)); load(); } catch (err) { toast.error(errMsg(err, 'Failed')); } finally { setBusy(false); } };
  const settled = !!p?.settlement;
  return (
    <div className="space-y-3 max-w-xl">
      <div className="flex items-center gap-2"><label className="text-sm font-semibold">Date</label><input type="date" value={date} onChange={ev => setDate(ev.target.value)} className="border rounded-lg px-2.5 py-1.5 text-sm" /></div>
      <div className="bg-white border rounded-xl p-3 space-y-3">
        <div className="grid grid-cols-2 gap-2">
          {[['loadman', 'Loadman charges ₹'], ['eb', 'EB charges ₹'], ['rent', 'Rent ₹'], ['other', 'Other ₹']].map(([k, label]) => (
            <label key={k} className="text-xs text-gray-500">{label}<input type="number" min="0" disabled={p?.billed} value={e[k]} onChange={ev => setE({ ...e, [k]: ev.target.value })} className={inputCls} /></label>
          ))}
        </div>
        <div className="rounded-lg bg-green-50 border border-green-200 p-3 text-sm">
          <p>Total expenses <b>{money(p?.totalExpense)}</b> ÷ total purchased <b>{p?.totalKg || 0} kg</b></p>
          <p className="text-lg font-black text-green-800 mt-1">+ {money(p?.perKg)} per kg added to every graded kg</p>
          <p className="text-xs text-gray-500 mt-1">Landing cost = purchase cost per good kg + this amount.</p>
        </div>
        {settled && <p className="text-xs text-green-700 font-bold">✓ Settled {new Date(p.settlement.settledAt).toLocaleString('en-IN')}</p>}
        <div className="flex flex-wrap gap-2">
          <button disabled={busy || p?.billed} onClick={() => act(() => api.post('/koyambedu/a88/settlement', { date, ...e }), () => 'Landing cost saved')} className={`${btn} bg-indigo-600 text-white`}>{settled ? 'Update expenses' : 'Save expenses'}</button>
          <button disabled={busy || !settled} onClick={() => act(async () => (await api.post('/koyambedu/a88/bills/generate', { date })).data, r => { setOut(r); return `${r.bills.length} bill(s) generated`; })} className={`${btn} bg-green-600 text-white`}>Generate bills</button>
          {settled && !p.billed && <button disabled={busy} onClick={() => act(() => api.post('/koyambedu/a88/settlement/reopen', { date }), () => 'Day re-opened')} className={`${btn} border`}>Re-open day</button>}
        </div>
        {p?.billed && <p className="text-xs text-gray-500">Bills exist for this day, so expenses are locked.</p>}
        {out && out.skipped?.length > 0 && <p className="text-xs text-amber-700">Not billed yet (stock from an unsettled day): {out.skipped.join(', ')}</p>}
      </div>
    </div>
  );
}

function Pending() {
  const [d, setD] = useState({ moves: [], need: [] });
  const load = useCallback(async () => { try { const { data } = await api.get('/koyambedu/a88/pending'); setD(data); } catch { /* ignore */ } }, []);
  useEffect(() => { load(); }, [load]);
  const cancel = async (m) => {
    const reason = window.prompt(`Reason for cancelling order ${m.orderId || ''} (required)`);
    if (!reason || reason.trim().length < 3) return;
    try { await api.post(`/koyambedu/a88/pending/${m._id}/cancel`, { reason }); toast.success('Order cancelled and stock restored'); load(); }
    catch (e) { toast.error(errMsg(e, 'Failed')); }
  };
  if (!d.moves.length) return null;
  return (
    <div className="bg-amber-50 border border-amber-300 rounded-xl p-3 space-y-2">
      <p className="text-sm font-black text-amber-900">⚠ Needs refill — {d.moves.length} order(s) waiting for A88 stock</p>
      <p className="text-xs text-amber-800">Add the items in Purchase and the waiting orders are filled automatically, oldest first. Cancel only with a reason.</p>
      <div className="text-sm">{d.need.map(n => <span key={n.name} className="inline-block bg-white border border-amber-200 rounded-full px-2.5 py-0.5 mr-1.5 mb-1">{n.name}: <b>{n.short} {n.unit}</b></span>)}</div>
      <div className="divide-y divide-amber-200">
        {d.moves.map(m => (
          <div key={m._id} className="py-1.5 text-xs flex items-center gap-2">
            <span className="flex-1">{m.orderId || 'Order'} · {m.party?.name} · {m.lines.filter(l => l.short > 0).map(l => `${l.name} ${l.short}`).join(', ')}</span>
            <button onClick={() => cancel(m)} className="text-red-600 font-bold">Cancel…</button>
          </div>
        ))}
      </div>
    </div>
  );
}

function Stock() {
  const [items, setItems] = useState([]); const [q, setQ] = useState(''); const [only, setOnly] = useState(true);
  const load = useCallback(async () => { try { const { data } = await api.get(`/koyambedu/a88/items?q=${encodeURIComponent(q)}${only ? '&inStock=1' : ''}`); setItems(data.items || []); } catch (e) { toast.error(errMsg(e, 'Failed')); } }, [q, only]);
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);
  const sync = async () => { try { const { data } = await api.post('/koyambedu/a88/sync'); toast.success(`Synced ${data.items} items from Koyambedu Daily`); load(); } catch (e) { toast.error(errMsg(e, 'Failed')); } };
  return (
    <div className="space-y-3">
      <Pending />
      <div className="flex flex-wrap gap-2 items-center">
        <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search stock…" className="border rounded-lg px-2.5 py-1.5 text-sm flex-1 min-w-[160px]" />
        <label className="text-xs flex items-center gap-1"><input type="checkbox" checked={only} onChange={e => setOnly(e.target.checked)} /> In stock only</label>
        <button onClick={sync} className={`${btn} border`}>Sync from Koyambedu</button>
      </div>
      <div className="bg-white border rounded-xl divide-y">
        {items.length === 0 && <p className="p-3 text-sm text-gray-400">No items. Use “Sync from Koyambedu” to inherit all products.</p>}
        {items.map(i => (
          <details key={i._id} className="p-2.5 text-sm">
            <summary className="flex items-center gap-2 cursor-pointer list-none">
              <span className="flex-1 font-semibold">{i.name}{i.gradeKey ? <span className="text-xs text-gray-400 font-normal"> · {i.gradeKey}</span> : null}</span>
              <span className="w-24 text-right">{i.stockQty} {i.unit}</span>
              <span className="w-28 text-right text-xs">{i.landing != null ? <>{money(i.landing)}/{i.unit}{i.provisional && <span className="text-amber-600" title="Day not settled yet"> *</span>}</> : '—'}</span>
            </summary>
            {(i.lots || []).length > 0 && (
              <div className="mt-2 ml-1 text-xs text-gray-500 space-y-0.5">
                <p className="font-bold text-gray-600">Stock by purchase day (older stock is sold first)</p>
                {i.lots.map((l, n) => <p key={n}>{l.date === todayStr() ? 'Today' : l.date}: {l.qtyLeft} {i.unit} @ {money(l.landing)}{l.provisional ? ' *' : ''}</p>)}
              </div>
            )}
          </details>
        ))}
      </div>
      <p className="text-xs text-gray-400">* landing cost is provisional until that day's expenses are saved in Settlement.</p>
    </div>
  );
}

function Stores() {
  const [stores, setStores] = useState([]); const [exp, setExp] = useState([]);
  const [f, setF] = useState({ name: '', kind: 'koyambedu', mobiles: '', expressStore: '' });
  const [tx, setTx] = useState(null); // express store being supplied
  const load = useCallback(async () => {
    try { const [a, b] = await Promise.all([api.get('/koyambedu/a88/stores'), api.get('/koyambedu/a88/express-stores')]); setStores(a.data.stores || []); setExp(b.data.stores || []); }
    catch (e) { toast.error(errMsg(e, 'Failed')); }
  }, []);
  useEffect(() => { load(); }, [load]);
  const create = async () => {
    try { await api.post('/koyambedu/a88/stores', { ...f, mobiles: f.mobiles.split(/[\s,]+/).filter(Boolean) }); toast.success('Store created'); setF({ name: '', kind: 'koyambedu', mobiles: '', expressStore: '' }); load(); }
    catch (e) { toast.error(errMsg(e, 'Failed')); }
  };
  const toggle = async (s) => { try { await api.patch(`/koyambedu/a88/stores/${s._id}`, { isActive: !s.isActive }); load(); } catch (e) { toast.error(errMsg(e, 'Failed')); } };
  const editMobiles = async (s) => {
    const v = window.prompt('Mobile numbers (comma separated)', s.mobiles.join(', '));
    if (v === null) return;
    try { await api.patch(`/koyambedu/a88/stores/${s._id}`, { mobiles: v.split(/[\s,]+/).filter(Boolean) }); load(); } catch (e) { toast.error(errMsg(e, 'Failed')); }
  };
  return (
    <div className="space-y-4">
      <div className="bg-white border rounded-xl p-3 space-y-2">
        <p className="text-sm font-bold">New super store</p>
        <div className="grid grid-cols-2 gap-2">
          <input placeholder="Store name" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} className={inputCls} />
          <select value={f.kind} onChange={e => setF({ ...f, kind: e.target.value })} className={inputCls}>
            <option value="koyambedu">Eptomart store</option>
            <option value="express">Express store</option>
          </select>
        </div>
        {f.kind === 'koyambedu'
          ? <input placeholder="Mobile numbers of this store's staff, comma separated — their orders skip payment and use A88 stock" value={f.mobiles} onChange={e => setF({ ...f, mobiles: e.target.value })} className={inputCls} />
          : <select value={f.expressStore} onChange={e => setF({ ...f, expressStore: e.target.value })} className={inputCls}><option value="">Select Express store…</option>{exp.map(s => <option key={s._id} value={s._id}>{s.name}</option>)}</select>}
        <button onClick={create} disabled={!f.name.trim()} className={`${btn} bg-green-600 text-white`}>Create</button>
      </div>
      <div className="bg-white border rounded-xl divide-y">
        {stores.length === 0 && <p className="p-3 text-sm text-gray-400">No super stores yet.</p>}
        {stores.map(s => (
          <div key={s._id} className="p-3 text-sm flex flex-wrap items-center gap-2">
            <div className="flex-1 min-w-0">
              <p className="font-bold">{s.name} <span className="text-[10px] uppercase bg-gray-100 rounded px-1.5 py-0.5 ml-1">{s.kind}</span></p>
              <p className="text-xs text-gray-500">{s.kind === 'express' ? `Express: ${s.expressStore?.name || '—'}` : (s.mobiles.join(', ') || 'No mobiles')}</p>
            </div>
            {s.kind === 'koyambedu' && <button onClick={() => editMobiles(s)} className={`${btn} border`}>Mobiles</button>}
            {s.kind === 'express' && <button onClick={() => setTx(s)} className={`${btn} bg-indigo-600 text-white`}>Supply stock</button>}
            <button onClick={() => toggle(s)} className={`${btn} border ${s.isActive ? 'text-green-700' : 'text-gray-400'}`}>{s.isActive ? 'Active' : 'Off'}</button>
          </div>
        ))}
      </div>
      {tx && <Supply store={tx} onClose={() => setTx(null)} />}
    </div>
  );
}

// Super Admin sends A88 stock to a linked Express store (becomes that store's stock; POS sells from it)
function Supply({ store, onClose }) {
  const [q, setQ] = useState(''); const [items, setItems] = useState([]); const [lines, setLines] = useState([]); const [busy, setBusy] = useState(false);
  useEffect(() => {
    const t = setTimeout(async () => { try { const { data } = await api.get(`/koyambedu/a88/items?inStock=1&q=${encodeURIComponent(q)}`); setItems(data.items || []); } catch { /* ignore */ } }, 250);
    return () => clearTimeout(t);
  }, [q]);
  const add = (i) => { if (!lines.find(l => l.item === i._id)) setLines([...lines, { item: i._id, name: i.name, unit: i.unit, max: i.stockQty, qty: '' }]); };
  const send = async () => {
    setBusy(true);
    try { await api.post('/koyambedu/a88/transfer', { partyId: store._id, lines: lines.filter(l => Number(l.qty) > 0).map(l => ({ item: l.item, qty: Number(l.qty) })) }); toast.success('Stock sent to ' + store.name); onClose(); }
    catch (e) { toast.error(errMsg(e, 'Failed')); } finally { setBusy(false); }
  };
  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-end sm:items-center justify-center p-2" onClick={onClose}>
      <div className="bg-white rounded-2xl w-full max-w-lg max-h-[88vh] overflow-auto p-4 space-y-3" onClick={e => e.stopPropagation()}>
        <div className="flex justify-between items-center"><p className="font-black">Supply stock → {store.name}</p><button onClick={onClose} className="text-gray-400 text-xl">×</button></div>
        <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search A88 stock…" className={inputCls} />
        <div className="border rounded-lg max-h-40 overflow-auto divide-y">
          {items.map(i => <button key={i._id} onClick={() => add(i)} className="w-full text-left px-3 py-1.5 text-sm hover:bg-green-50 flex justify-between"><span>{i.name}</span><span className="text-gray-400">{i.stockQty} {i.unit}</span></button>)}
        </div>
        {lines.map((l, idx) => (
          <div key={l.item} className="flex items-center gap-2 text-sm">
            <span className="flex-1">{l.name}</span>
            <input type="number" min="0" max={l.max} step="any" value={l.qty} onChange={e => setLines(lines.map((x, i) => i === idx ? { ...x, qty: e.target.value } : x))} className="border rounded-lg px-2 py-1 w-24" />
            <span className="text-xs text-gray-400 w-8">{l.unit}</span>
            <button onClick={() => setLines(lines.filter((_, i) => i !== idx))} className="text-red-500">×</button>
          </div>
        ))}
        <button disabled={busy || !lines.some(l => Number(l.qty) > 0)} onClick={send} className={`${btn} bg-indigo-600 text-white w-full`}>Send stock</button>
      </div>
    </div>
  );
}

function Bills() {
  const [bills, setBills] = useState([]); const [outstanding, setOut] = useState(0); const [filter, setFilter] = useState('0'); const [open, setOpen] = useState(null);
  const load = useCallback(async () => { try { const { data } = await api.get(`/koyambedu/a88/bills${filter === 'all' ? '' : `?settled=${filter}`}`); setBills(data.bills || []); setOut(data.outstanding || 0); } catch (e) { toast.error(errMsg(e, 'Failed')); } }, [filter]);
  useEffect(() => { load(); }, [load]);
  const tick = async (b) => { try { await api.patch(`/koyambedu/a88/bills/${b._id}/settle`, { settled: !b.settled }); load(); } catch (e) { toast.error(errMsg(e, 'Failed')); } };
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 flex-wrap">
        {[['0', 'Unsettled'], ['1', 'Settled'], ['all', 'All']].map(([k, l]) => <button key={k} onClick={() => setFilter(k)} className={`${btn} border ${filter === k ? 'bg-gray-900 text-white' : ''}`}>{l}</button>)}
        <span className="ml-auto text-sm font-bold">Outstanding: {money(outstanding)}</span>
      </div>
      <div className="bg-white border rounded-xl divide-y">
        {bills.length === 0 && <p className="p-3 text-sm text-gray-400">No bills.</p>}
        {bills.map(b => (
          <div key={b._id} className="p-3 text-sm">
            <div className="flex items-center gap-2">
              <input type="checkbox" checked={b.settled} onChange={() => tick(b)} className="w-5 h-5" title="Tick when this store has paid A88" />
              <button onClick={() => setOpen(open === b._id ? null : b._id)} className="flex-1 text-left">
                <p className="font-bold">{b.partyName} <span className="text-xs text-gray-400 font-normal">· {b.billNo}</span></p>
                <p className="text-xs text-gray-500">{b.date}{b.settled && b.settledAt ? ` · settled ${new Date(b.settledAt).toLocaleDateString('en-IN')}` : ''}</p>
              </button>
              <span className="font-black">{money(b.total)}</span>
            </div>
            {open === b._id && (
              <table className="w-full text-xs mt-2"><thead><tr className="text-gray-400 text-left"><th>Item</th><th className="text-right">Qty</th><th className="text-right">Rate</th><th className="text-right">Amount</th></tr></thead>
                <tbody>{b.lines.map((l, i) => <tr key={i}><td>{l.name}</td><td className="text-right">{l.qty} {l.unit}</td><td className="text-right">{money(l.rate)}</td><td className="text-right">{money(l.amount)}</td></tr>)}</tbody></table>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export default function A88Tab() {
  const [sec, setSec] = useState('purchase'); const [date, setDate] = useState(todayStr());
  return (
    <div className="space-y-4">
      <div><h2 className="text-lg font-black">A88 Super Store</h2><p className="text-xs text-gray-500">Central Koyambedu-side inventory. Every store's stock and billing goes through here at landing cost.</p></div>
      <div className="flex gap-1.5 overflow-x-auto scrollbar-hide">
        {SECTIONS.map(([k, l]) => <button key={k} onClick={() => setSec(k)} className={`${btn} whitespace-nowrap ${sec === k ? 'bg-green-600 text-white' : 'bg-white border'}`}>{l}</button>)}
      </div>
      {sec === 'purchase' && <Purchase date={date} setDate={setDate} />}
      {sec === 'settle' && <Settlement date={date} setDate={setDate} />}
      {sec === 'stock' && <Stock />}
      {sec === 'stores' && <Stores />}
      {sec === 'bills' && <Bills />}
    </div>
  );
}
