// ============================================
// EPTOMART EXPRESS — Owner product card (one place for everything about an item)
// Channels (online / counter), cost → margin → price, stock (add / set / loss / empty),
// A88 supply + auto-refill, POS code, photo, remove. Mobile-first: big tap targets,
// stacked inputs, no horizontal scrolling. Backend: /express/manager/owner/*
// ============================================
import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import expressManagerApi from '../../utils/expressManagerApi';
import NameFields from './NameFields';
import AiDescription from './AiDescription';
import { EXPRESS_UNITS } from '../../utils/expressUnits';
import { confirmDialog } from '../../utils/confirmDialog';

const inr = (n) => `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;
const errMsg = (e, d) => e?.response?.data?.message || d;
const num = (v) => (v === '' || v === null || v === undefined ? NaN : Number(v));
const REASONS = ['Spoiled / rotten', 'Damaged', 'Expired', 'Weight loss (drying)', 'Count correction', 'Other'];
const field = 'border rounded-xl px-3 py-2.5 text-sm w-full bg-white';
const pill = (on) => `flex-1 py-2.5 rounded-xl text-sm font-bold border ${on ? 'bg-green-600 text-white border-green-600' : 'bg-white text-gray-500'}`;
const primary = 'px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-bold disabled:opacity-50';

const priceFrom = (cost, mode, m) => {
  const c = num(cost), v = num(m);
  if (!(c >= 0) || !(v >= 0)) return NaN;
  return Math.round(mode === 'rupees' ? c + v : c * (1 + v / 100));
};
const marginOf = (cost, price, mode) => {
  const c = num(cost), p = num(price);
  if (!(c > 0) || !(p >= 0)) return null;
  return mode === 'rupees' ? Math.round((p - c) * 100) / 100 : Math.round(((p - c) / c) * 1000) / 10;
};

export default function OwnerProductCard({ it, onSaved, uploadPhoto, categories = [], alwaysInStock = false, isAdmin = false }) {
  const a88 = it.a88?.linked ? it.a88 : null;
  const a88Item = !!(a88 && !a88.notStocked);          // stocked from A88
  const cost = a88Item ? a88.landing : it.costPrice;
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [costIn, setCostIn] = useState(it.costPrice ?? '');
  const [mode, setMode] = useState(it.marginMode || 'percent');
  const [marginIn, setMarginIn] = useState(it.marginValue ?? '');
  const [offline, setOffline] = useState(it.offlinePrice ?? '');
  const [online, setOnline] = useState(it.onlinePrice ?? '');
  const [sameOnline, setSameOnline] = useState(it.onlinePrice == null || it.onlinePrice === it.offlinePrice);
  const [sMode, setSMode] = useState(a88Item ? 'a88' : 'add');
  const [qty, setQty] = useState(''); const [reason, setReason] = useState(''); const [other, setOther] = useState('');
  const [refill, setRefill] = useState(it.autoRefillTo ?? '');
  const [plu, setPlu] = useState(it.plu ?? '');
  const [minQ, setMinQ] = useState(it.minQty ?? ''); const [maxQ, setMaxQ] = useState(it.maxQty ?? '');
  const [desc, setDesc] = useState(it.description || '');
  const [nm, setNm] = useState({ nameTamil: it.nameTamil || '', nameTanglish: it.nameTanglish || '' });
  const effCost = a88Item ? (a88.landing ?? '') : costIn;

  useEffect(() => {
    setCostIn(it.costPrice ?? ''); setMode(it.marginMode || 'percent'); setMarginIn(it.marginValue ?? '');
    setOffline(it.offlinePrice ?? ''); setOnline(it.onlinePrice ?? ''); setSameOnline(it.onlinePrice == null || it.onlinePrice === it.offlinePrice);
    setRefill(it.autoRefillTo ?? ''); setPlu(it.plu ?? '');
    setMinQ(it.minQty ?? ''); setMaxQ(it.maxQty ?? '');
  }, [it.minQty, it.maxQty, it.costPrice, it.marginMode, it.marginValue, it.offlinePrice, it.onlinePrice, it.autoRefillTo, it.plu]);

  const ref = it.source === 'koyambedu' ? { koyambeduProductId: it.koyambeduProductId } : { expressProductId: it.expressProductId };
  const run = async (fn, ok) => { setBusy(true); try { await fn(); if (ok) toast.success(ok); onSaved(); } catch (e) { toast.error(errMsg(e, 'Failed')); } finally { setBusy(false); } };
  // own product → free edit; shared product → owner gets a private copy on first edit; admin edits the product itself; Koyambedu items → admin only
  const canEdit = !!it.isOwn || !!(it.productId && it.inStore && (isAdmin || it.source !== 'koyambedu'));
  const sharedNote = it.isOwn ? '' : (isAdmin ? '\n\nThis is a shared product — the change applies to EVERY store that sells it.' : '\n\nThis makes your own copy of the product; other stores keep the original.');
  const [pname, setPname] = useState(it.name || '');
  const savePatch = (payload, ok, what) => run(async () => { await expressManagerApi.patch(`/owner/products/${it.productId}`, payload); }, ok);
  const post = (payload, ok) => run(() => expressManagerApi.post('/owner/items', { ...ref, ...payload }), ok);

  // margin ⇄ price: typing cost/margin recomputes the counter price; typing the price recomputes the margin
  const applyMargin = () => { const p = priceFrom(effCost, mode, marginIn); if (Number.isFinite(p)) { setOffline(p); if (sameOnline) setOnline(p); } else toast.error('Enter cost and margin first'); };
  const shownMargin = useMemo(() => marginOf(effCost, offline, mode), [effCost, offline, mode]);

  const savePrices = () => {
    if (alwaysInStock) { if (!Number.isFinite(num(online))) return toast.error('Enter the price'); return post({ offlinePrice: num(online), onlinePrice: num(online), ...(Number.isFinite(num(costIn)) ? { costPrice: num(costIn) } : {}), marginMode: mode }, 'Price saved'); }
    if (!Number.isFinite(num(offline))) return toast.error('Enter the counter price');
    const onlineVal = sameOnline ? offline : online;
    if (!Number.isFinite(num(onlineVal))) return toast.error('Enter the online price');
    post({
      offlinePrice: num(offline), onlinePrice: num(onlineVal),
      ...(a88Item ? {} : (Number.isFinite(num(costIn)) ? { costPrice: num(costIn) } : {})),
      marginMode: mode, ...(Number.isFinite(num(marginIn)) ? { marginValue: num(marginIn) } : (shownMargin != null ? { marginValue: Math.max(0, shownMargin) } : {})),
    }, 'Prices saved');
  };

  const stockAction = () => {
    const why = (reason === 'Other' ? other : reason).trim();
    const body = { action: sMode, qty: num(qty), reason: why };
    if (['loss', 'set', 'empty'].includes(sMode) && !why && !(sMode === 'set')) return toast.error('Pick a reason');
    run(async () => {
      const { data } = await expressManagerApi.post(`/owner/items/${it.productId}/stock`, body);
      if (sMode === 'a88' && data.short > 0) toast(`A88 only had ${data.supplied} ${it.unit} — supplied that`, { icon: 'ℹ️' });
      setQty(''); setReason(''); setOther('');
    }, sMode === 'a88' ? 'Stock received from A88' : 'Stock updated');
  };
  const confirmEmpty = async () => { if (await confirmDialog(`Write off all ${it.stockQty} ${it.unit} of "${it.name}" as a loss?`, { okText: 'Write off' })) stockAction(); };

  const saveLimits = () => {
    const a = num(minQ), b = num(maxQ);
    if (minQ !== '' && !(a > 0)) return toast.error('Minimum must be more than 0');
    if (maxQ !== '' && !(b > 0)) return toast.error('Maximum must be more than 0');
    if (minQ !== '' && maxQ !== '' && b < a) return toast.error('Maximum cannot be less than the minimum');
    run(() => expressManagerApi.patch(`/owner/items/${it.productId}/limits`, { min: minQ === '' ? null : a, max: maxQ === '' ? null : b }), 'Order limits saved');
  };
  const savePlu = (value) => run(async () => { const r = await expressManagerApi.patch(`/owner/items/${it.productId}/plu`, { plu: value }); setPlu(r.data?.plu ?? ''); }, value === null ? 'Back to system code' : 'Code saved');
  const changePhoto = (file) => file && run(async () => { const url = await uploadPhoto(file); await expressManagerApi.patch(`/owner/products/${it.productId}`, { image: url }); }, 'Photo updated');
  const remove = async () => { if (await confirmDialog(`Remove "${it.name}" from your store? It disappears online and at the counter. Other stores are not affected.`, { okText: 'Remove' })) run(() => expressManagerApi.delete(`/owner/items/${it.productId}`), 'Removed from your store'); };
  // a product THIS store created can be deleted for good (shared Koyambedu / company products can only be removed from the store)
  const deleteForever = async () => { if (await confirmDialog(`Delete "${it.name}" permanently?\n\nIt is removed from your store, the online shop and any carts. Past orders keep their record. This cannot be undone.`, { okText: 'Delete permanently' })) run(() => expressManagerApi.delete(`/owner/products/${it.productId}`), 'Product deleted'); };

  const channel = !it.inStore ? '' : it.isOnline && it.sellOffline ? 'Online + Counter' : it.isOnline ? 'Online only' : it.sellOffline ? 'Counter only' : 'Hidden';
  const stockCls = it.stockQty > 0 ? 'bg-indigo-50 text-indigo-700' : 'bg-red-50 text-red-600';

  return (
    <div className="bg-white border rounded-2xl overflow-hidden">
      <button type="button" onClick={() => setOpen(o => !o)} className="w-full text-left p-3 flex items-start gap-3">
        {it.image ? <img src={it.image} alt="" className="w-14 h-14 rounded-xl object-cover shrink-0" /> : <div className="w-14 h-14 rounded-xl bg-indigo-50 shrink-0" />}
        <div className="flex-1 min-w-0">
          <p className="font-bold text-[15px] text-gray-800 leading-tight">{it.name}</p>
          {(it.nameTamil || it.nameTanglish) && <p className="text-[11px] text-gray-500 leading-tight">{[it.nameTamil, it.nameTanglish].filter(Boolean).join(' · ')}</p>}
          <p className="text-[11px] text-gray-400 mt-0.5">per {it.unit}{it.category ? ` · ${it.category}` : ''}{it.isOwn && <span className="ml-1 px-1.5 py-0.5 rounded bg-amber-100 text-amber-700 font-bold">My product</span>}
            {it.approvalStatus === 'pending' && <span className="ml-1 px-1.5 py-0.5 rounded bg-yellow-100 text-yellow-800 font-bold">Awaiting approval</span>}
            {it.approvalStatus === 'rejected' && <span className="ml-1 px-1.5 py-0.5 rounded bg-red-100 text-red-700 font-bold">Rejected{it.approvalNote ? `: ${it.approvalNote}` : ''}</span>}
          </p>
          {it.inStore ? (
            <div className="flex flex-wrap gap-1.5 mt-1.5 text-[11px] font-bold">
              {alwaysInStock
                ? <span className={`px-2 py-0.5 rounded-lg ${it.manualOut ? 'bg-red-50 text-red-600' : 'bg-green-50 text-green-700'}`}>{it.manualOut ? 'Stocked out' : 'In stock'}</span>
                : <><span className={`px-2 py-0.5 rounded-lg ${stockCls}`}>Stock {it.stockQty}</span>
                  <span className="px-2 py-0.5 rounded-lg bg-gray-100 text-gray-700">Counter {it.offlinePrice != null ? inr(it.offlinePrice) : '—'}</span></>}
              <span className="px-2 py-0.5 rounded-lg bg-gray-100 text-gray-700">Online {it.onlinePrice != null ? inr(it.onlinePrice) : '—'}</span>
              <span className={`px-2 py-0.5 rounded-lg ${(alwaysInStock ? !it.isOnline : channel === 'Hidden') ? 'bg-gray-100 text-gray-400' : 'bg-green-100 text-green-700'}`}>{alwaysInStock ? (it.isOnline ? 'Online · ON' : 'OFF') : channel}</span>
              {a88 && !a88.notStocked && <span className="px-2 py-0.5 rounded-lg bg-emerald-50 text-emerald-700">A88 {a88.available}{a88.landing != null ? ` @ ${inr(a88.landing)}` : ''}</span>}
            </div>
          ) : (
            <p className="text-[11px] text-indigo-600 font-bold mt-1.5">{a88Item ? `In A88: ${a88.available} ${it.unit}${a88.landing != null ? ` · landing ${inr(a88.landing)}` : ''}` : 'Tap to add to your store'}</p>
          )}
        </div>
        <span className="text-gray-400 text-lg leading-none mt-1">{open ? '▴' : '▾'}</span>
      </button>

      {open && (
        <div className="border-t p-3 space-y-4 bg-gray-50/60">
          {/* 1 · where it sells */}
          {it.inStore && (
            <section>
              <p className="text-xs font-black text-gray-500 uppercase mb-1.5">Where it sells</p>
              <div className="flex gap-2">
                <button disabled={busy} onClick={() => post({ isOnline: !it.isOnline }, it.isOnline ? 'Hidden from online' : 'Now online')} className={pill(it.isOnline)}>{it.isOnline ? '✓ Online' : 'Online'}</button>
                {!alwaysInStock && <button disabled={busy} onClick={() => post({ sellOffline: !it.sellOffline }, it.sellOffline ? 'Off at counter' : 'On at counter')} className={pill(it.sellOffline)}>{it.sellOffline ? '✓ Counter / POS' : 'Counter / POS'}</button>}
              </div>
              <p className="text-[11px] text-gray-400 mt-1">{alwaysInStock ? 'This is an online-only store: turn the item ON to sell it, OFF to hide it. There is no counter selling.' : 'Turn both on for everywhere, one for a single channel.'}</p>
            </section>
          )}

          {/* 2 · price */}
          <section>
            <p className="text-xs font-black text-gray-500 uppercase mb-1.5">Price</p>
            <div className="grid grid-cols-2 gap-2">
              <label className="text-[11px] text-gray-500">{a88Item ? 'Cost (A88 landing)' : 'Your cost / ' + it.unit}
                <input type="number" min="0" step="any" disabled={a88Item} value={effCost} onChange={e => setCostIn(e.target.value)} placeholder={it.source === 'koyambedu' && it.wholesalePrice ? `Koyambedu ${inr(it.wholesalePrice)}` : '₹'} className={`${field} ${a88Item ? 'bg-gray-100' : ''}`} />
              </label>
              <label className="text-[11px] text-gray-500">Margin
                <div className="flex gap-1">
                  <input type="number" min="0" step="any" value={marginIn} onChange={e => setMarginIn(e.target.value)} onBlur={applyMargin} className={field} placeholder={mode === 'percent' ? '%' : '₹'} />
                  <button type="button" onClick={() => setMode(m => m === 'percent' ? 'rupees' : 'percent')} className="px-3 rounded-xl border bg-white text-sm font-black shrink-0">{mode === 'percent' ? '%' : '₹'}</button>
                </div>
              </label>
            </div>
            {a88Item && a88.provisional && <p className="text-[11px] text-amber-600 mt-1">A88 cost is provisional until today's expenses are settled.</p>}
            <div className="grid grid-cols-2 gap-2 mt-2">
              {!alwaysInStock && <label className="text-[11px] text-gray-500">Counter price (POS)
                <input type="number" min="0" value={offline} onChange={e => { setOffline(e.target.value); if (sameOnline) setOnline(e.target.value); }} className={field} placeholder="₹" />
              </label>}
              <label className="text-[11px] text-gray-500">Online price
                <input type="number" min="0" disabled={sameOnline && !alwaysInStock} value={alwaysInStock ? online : (sameOnline ? offline : online)} onChange={e => setOnline(e.target.value)} className={`${field} ${sameOnline ? 'bg-gray-100' : ''}`} placeholder="₹" />
              </label>
            </div>
            {!alwaysInStock && <label className="flex items-center gap-2 text-xs text-gray-600 mt-2"><input type="checkbox" checked={sameOnline} onChange={e => { setSameOnline(e.target.checked); if (e.target.checked) setOnline(offline); }} /> Online price same as counter</label>}
            <div className="flex items-center gap-3 mt-2">
              <button disabled={busy} onClick={savePrices} className={primary}>{it.inStore ? 'Save prices' : 'Add to my store'}</button>
              {shownMargin != null && <span className={`text-xs font-bold ${shownMargin < 0 ? 'text-red-600' : 'text-green-700'}`}>Margin {mode === 'percent' ? `${shownMargin}%` : inr(shownMargin)}{Number.isFinite(num(effCost)) && Number.isFinite(num(offline)) ? ` · ${inr(num(offline) - num(effCost))}/${it.unit}` : ''}</span>}
            </div>
          </section>

          {/* 3 · stock */}
          {/* 3 · stock */}
          {it.inStore && alwaysInStock && (
            <section>
              <p className="text-xs font-black text-gray-500 uppercase mb-1.5">Availability</p>
              <p className={`text-sm font-black mb-2 ${it.manualOut ? 'text-red-600' : 'text-green-700'}`}>{it.manualOut ? 'Stocked out — customers cannot order it' : 'Always in stock — it never runs out by itself'}</p>
              <button disabled={busy} onClick={() => run(() => expressManagerApi.post(`/owner/items/${it.productId}/stock`, { action: it.manualOut ? 'in' : 'out' }), it.manualOut ? 'Back in stock' : 'Stocked out')}
                className={`${primary} w-full ${it.manualOut ? '' : '!bg-red-600'}`}>{it.manualOut ? 'Back in stock' : 'Stock out'}</button>
              <p className="text-[11px] text-gray-400 mt-1">Stock is not counted for this store. Only you or the admin can stock an item out, and it stays out until you turn it back on.</p>
            </section>
          )}
          {it.inStore && !alwaysInStock && (
            <section>
              <div className="flex items-baseline justify-between mb-1.5">
                <p className="text-xs font-black text-gray-500 uppercase">Stock</p>
                <p className="text-lg font-black text-gray-800">{it.stockQty} <span className="text-xs font-semibold text-gray-400">{it.unit}</span></p>
              </div>
              <div className="grid grid-cols-4 gap-1.5 mb-2">
                {[...(a88Item ? [['a88', 'From A88']] : [['add', 'Add']]), ['set', 'Set'], ['loss', 'Loss'], ['empty', 'Empty']].map(([k, l]) => (
                  <button key={k} onClick={() => setSMode(k)} className={`py-2 rounded-xl text-xs font-bold border ${sMode === k ? 'bg-gray-900 text-white border-gray-900' : 'bg-white text-gray-600'}`}>{l}</button>
                ))}
              </div>
              {sMode !== 'empty' && <input type="number" min="0" step="any" value={qty} onChange={e => setQty(e.target.value)} placeholder={sMode === 'set' ? `New stock (${it.unit})` : `Quantity (${it.unit})`} className={field} />}
              {(sMode === 'loss' || sMode === 'empty' || sMode === 'set') && (
                <div className="mt-2 space-y-2">
                  <select value={reason} onChange={e => setReason(e.target.value)} className={field}><option value="">{sMode === 'set' ? 'Reason (needed if lowering)…' : 'Reason…'}</option>{REASONS.map(r => <option key={r}>{r}</option>)}</select>
                  {reason === 'Other' && <input value={other} onChange={e => setOther(e.target.value)} placeholder="Describe" className={field} />}
                </div>
              )}
              <button disabled={busy || (sMode !== 'empty' && !(num(qty) >= 0 && qty !== ''))} onClick={sMode === 'empty' ? confirmEmpty : stockAction} className={`${primary} w-full mt-2 ${sMode === 'empty' || sMode === 'loss' ? '!bg-red-600' : ''}`}>
                {{ add: 'Add stock', a88: 'Get from A88', set: 'Set stock', loss: 'Record loss', empty: 'Empty out & record loss' }[sMode]}
              </button>
              {sMode === 'a88' && <p className="text-[11px] text-gray-400 mt-1">A88 has {a88?.available ?? 0} {it.unit}. It is billed to your store at landing cost.</p>}
              <p className="text-[11px] text-gray-400 mt-1">Stock goes down automatically on every counter and online sale.</p>
            </section>
          )}

          {/* 4 · A88 auto refill */}
          {it.inStore && a88Item && (
            <section>
              <p className="text-xs font-black text-gray-500 uppercase mb-1.5">A88 auto-refill</p>
              <div className="flex gap-2">
                <input type="number" min="0" step="any" value={refill} onChange={e => setRefill(e.target.value)} placeholder={`Keep ${it.unit} on shelf (0 = off)`} className={field} />
                <button disabled={busy} onClick={() => post({ autoRefillTo: refill === '' ? 0 : num(refill) }, 'Refill level saved')} className={`${primary} shrink-0`}>Save</button>
              </div>
              <p className="text-[11px] text-gray-400 mt-1">After each sale the shelf is topped back up to this quantity from A88.</p>
            </section>
          )}

          {/* 5 · more */}
          {it.inStore && (
            <section className="space-y-2">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[11px] text-gray-500 w-20">Order limit ({it.unit})</span>
                <input type="number" inputMode="decimal" min="0" step="any" value={minQ} onChange={e => setMinQ(e.target.value)} placeholder="Min" className={`${field} !w-20`} />
                <span className="text-xs text-gray-400">to</span>
                <input type="number" inputMode="decimal" min="0" step="any" value={maxQ} onChange={e => setMaxQ(e.target.value)} placeholder="Max" className={`${field} !w-20`} />
                <button disabled={busy} onClick={saveLimits} className="px-3 py-2.5 rounded-xl border text-xs font-bold disabled:opacity-50">Save</button>
                {(it.minQtyCustom || it.maxQtyCustom) && <button disabled={busy} onClick={() => run(() => expressManagerApi.patch(`/owner/items/${it.productId}/limits`, { min: null, max: null }), 'Back to default limits')} className="px-3 py-2.5 rounded-xl border text-xs text-gray-600">Reset</button>}
              </div>
              <p className="text-[11px] text-gray-400 -mt-1">Customers must order at least the minimum and at most the maximum per order. Leave a box blank to use the standard limit.</p>
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-gray-500 w-20">POS code{it.systemPlu ? ` (system ${it.systemPlu})` : ''}</span>
                <input type="number" min="1" max="9999" value={plu} onChange={e => setPlu(e.target.value)} className={`${field} !w-24`} />
                <button disabled={busy || plu === '' || Number(plu) === Number(it.plu)} onClick={() => savePlu(Number(plu))} className="px-3 py-2.5 rounded-xl border text-xs font-bold disabled:opacity-50">Save</button>
                {it.pluIsCustom && <button disabled={busy} onClick={() => savePlu(null)} className="px-3 py-2.5 rounded-xl border text-xs text-gray-600">Reset</button>}
              </div>
              {canEdit && (
                <div>
                  <p className="text-[11px] text-gray-500 mb-1">Product name</p>
                  <div className="flex gap-2">
                    <input value={pname} onChange={e => setPname(e.target.value)} className={`${field} flex-1`} />
                    {pname.trim() && pname.trim() !== it.name && <button disabled={busy} onClick={async () => { if (await confirmDialog(`Rename "${it.name}" to "${pname.trim()}"?${sharedNote}`, { okText: 'Rename', danger: false })) savePatch({ name: pname.trim() }, 'Name saved'); }} className="px-3 py-2 rounded-lg bg-indigo-600 text-white text-xs font-bold">Save</button>}
                  </div>
                </div>
              )}
              {it.isOwn && (
                <div>
                  <p className="text-[11px] text-gray-500 mb-1">Name in Tamil & Tanglish</p>
                  <NameFields name={it.name} category={it.category} nameTamil={nm.nameTamil} nameTanglish={nm.nameTanglish} onChange={p => setNm(n => ({ ...n, ...p }))} />
                  {(nm.nameTamil !== (it.nameTamil || '') || nm.nameTanglish !== (it.nameTanglish || '')) && <button disabled={busy} onClick={() => run(() => expressManagerApi.patch(`/owner/products/${it.productId}`, nm), 'Names saved')} className="mt-1 px-3 py-1.5 rounded-lg border text-xs font-bold">Save names</button>}
                </div>
              )}
              {it.isOwn && (
                <div>
                  <p className="text-[11px] text-gray-500 mb-1">Description (shown to customers)</p>
                  <AiDescription value={desc} onChange={setDesc} name={it.name} category={it.category} unit={it.unit} rows={3} />
                  {desc !== (it.description || '') && <button disabled={busy} onClick={() => run(() => expressManagerApi.patch(`/owner/products/${it.productId}`, { description: desc }), 'Description saved')} className="mt-1 px-3 py-1.5 rounded-lg border text-xs font-bold">Save description</button>}
                </div>
              )}
              {canEdit && (
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-gray-500 w-20">Sold per</span>
                    <select disabled={busy} value={it.unit} onChange={async e => { const u = e.target.value; if (u !== it.unit && await confirmDialog(`Change "${it.name}" from per ${it.unit} to per ${u}?\n\nYour prices and order limits stay as they are — please check them after the change.${sharedNote}`, { okText: 'Change unit', danger: false })) run(() => expressManagerApi.patch(`/owner/products/${it.productId}`, { unit: u }), 'Unit changed'); }} className={`${field} flex-1`}>
                      {[...new Set([...EXPRESS_UNITS, it.unit])].map(u => <option key={u} value={u}>{u}</option>)}
                    </select>
                  </div>
                </div>
              )}
              {it.isOwn && (
                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-gray-500 w-20">Category</span>
                  <select disabled={busy} value={it.category || ''} onChange={e => run(() => expressManagerApi.patch(`/owner/products/${it.productId}`, { category: e.target.value }), 'Category updated')} className={`${field} flex-1`}>
                    <option value="">None</option>
                    {[...new Set([...categories.map(c => c.name), it.category].filter(Boolean))].map(n => <option key={n} value={n}>{n}</option>)}
                  </select>
                </div>
              )}
              <div className="flex gap-2">
                {it.isOwn && (
                  <label className="px-3 py-2.5 rounded-xl border text-xs font-bold cursor-pointer text-indigo-600 bg-white">{it.image ? 'Change photo' : 'Add photo'}
                    <input type="file" accept="image/*" className="hidden" disabled={busy} onChange={e => changePhoto(e.target.files?.[0])} />
                  </label>
                )}
                <button disabled={busy} onClick={remove} className="px-3 py-2.5 rounded-xl border border-red-200 text-red-600 text-xs font-bold bg-white ml-auto">Remove from store</button>
                {it.isOwn && <button disabled={busy} onClick={deleteForever} className="px-3 py-2.5 rounded-xl bg-red-600 text-white text-xs font-bold">Delete product</button>}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
