// Express daily store accounts. The server closes each day after midnight (Indian time) with one statement per store:
// order value − refunds − platform fee − Razorpay = payout. Rules: backend services/expressSettlementService.js.
//   AdminPayouts — super admin: every store, fee terms, record transfers
//   OwnerPayouts — owner / accountant: their own store, read-only
import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { FiChevronDown } from 'react-icons/fi';
import api from '../../utils/api';
import expressManagerApi from '../../utils/expressManagerApi';
import { confirmDialog } from '../../utils/confirmDialog';

const inr = (n) => { const v = Number(n) || 0; return `${v < 0 ? '−' : ''}₹${Math.abs(v).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`; };
const dayText = (iso) => new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const errMsg = (e, d) => e?.response?.data?.message || e?.message || d;
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const STATUS = { pending: ['To be paid', 'bg-amber-100 text-amber-800'], paid: ['Paid', 'bg-green-100 text-green-800'], nothing_due: ['Nothing due', 'bg-gray-100 text-gray-600'] };

function Breakdown({ t, feeLabel = 'Platform fee' }) {
  return (
    <div className="text-xs divide-y">
      {[['Order value', t.gross, true], ['Refunds for declined items', t.refunds], ['Freshness credits to customers', t.goodwill], ['Wallet money added by the store', t.credits], [feeLabel, t.fee, true], ['Razorpay charges', t.gateway, true]]
        .filter(([, v, always]) => always || v)
        .map(([l, v]) => <div key={l} className="flex justify-between py-1.5"><span className="text-gray-500">{l}</span><span className="font-semibold text-gray-800">{inr(v)}</span></div>)}
    </div>
  );
}

const KIND = { adjustment: 'Correction to an earlier day', owner_credit: 'Wallet money added by the store' };

// One day's statement. `client`/`base` say where its order lines are loaded from.
function Statement({ s, client, base, children }) {
  const [open, setOpen] = useState(false);
  const [lines, setLines] = useState(null);
  const toggle = () => {
    setOpen(o => !o);
    if (!lines) client.get(`${base}/${s._id}`).then(({ data }) => setLines(data.settlement.lines)).catch(() => toast.error('Failed to load the orders'));
  };
  const [label, cls] = STATUS[s.status];
  return (
    <div className="bg-white border rounded-xl p-4">
      <button type="button" onClick={toggle} aria-expanded={open} className="w-full flex items-start justify-between gap-3 text-left">
        <span>
          {s.store?.name && <span className="block font-bold text-gray-800">{s.store.name}</span>}
          <span className="block text-xs text-gray-500">{dayText(s.dateISO)} · {plural(s.orderCount, 'order')}</span>
          <span className={`inline-block mt-1.5 text-[11px] font-bold px-2 py-0.5 rounded-full ${cls}`}>{label}</span>
        </span>
        <span className="flex items-center gap-2 shrink-0"><span className="text-lg font-black text-indigo-900">{inr(s.payable)}</span><FiChevronDown className={`text-gray-400 transition-transform ${open ? 'rotate-180' : ''}`} /></span>
      </button>
      {s.paid && <p className="text-xs text-gray-500 mt-2">Paid {new Date(s.paid.at).toLocaleDateString('en-IN')} by {s.paid.mode === 'upi' ? 'UPI' : s.paid.mode} · ref {s.paid.reference}</p>}
      {open && (
        <div className="mt-3 border-t pt-2">
          <Breakdown t={s.totals} feeLabel={`Platform fee (${Math.round((s.feePct - s.discountPct) * 100) / 100}%${s.discountPct ? `: ${s.feePct}% less ${s.discountPct}%` : ''})`} />
          <div className="text-xs border-t">
            {s.broughtForward < 0 && <div className="flex justify-between py-1.5"><span className="text-gray-500">Owed from earlier days</span><span className="font-semibold">{inr(s.broughtForward)}</span></div>}
            <div className="flex justify-between py-1.5 font-black text-indigo-900"><span>Payout</span><span>{inr(s.payable)}</span></div>
            {s.carryForward < 0 && <p className="text-amber-700">{inr(-s.carryForward)} will be taken from the next payout.</p>}
          </div>
          <p className="font-bold text-xs text-gray-700 mt-3 mb-1">Orders</p>
          {!lines && <p className="text-xs text-gray-400">Loading…</p>}
          {(lines || []).map((l, i) => (
            <div key={i} className="flex justify-between gap-3 text-xs py-1.5 border-t">
              <span className="text-gray-600 min-w-0"><b className="text-gray-800">{l.orderId || KIND[l.kind]}</b>{l.orderId && KIND[l.kind] ? ` · ${KIND[l.kind]}` : ''}{l.state === 'cancelled' ? ' · cancelled' : ''}{l.kind === 'owner_credit' && l.note ? ` · ${l.note}` : ''}
                {l.orderId && <span className="block text-gray-400">{[['value', l.gross], ['refund', l.refunds], ['freshness', l.goodwill], ['fee', l.fee], ['Razorpay', l.gateway]].filter(([, v]) => v).map(([k, v]) => `${k} ${inr(v)}`).join(' · ')}</span>}</span>
              <span className="font-semibold shrink-0">{inr(l.net)}</span>
            </div>
          ))}
        </div>
      )}
      {children}
    </div>
  );
}

function PayForm({ s, onDone }) {
  const [form, setForm] = useState({ reference: '', mode: 'bank' });
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try { await api.post(`/express/admin/settlements/${s._id}/paid`, form); toast.success(`${inr(s.payable)} marked as paid`); onDone(); }
    catch (err) { toast.error(errMsg(err, 'Could not save')); setBusy(false); }
  };
  return (
    <form onSubmit={submit} className="mt-3 flex flex-wrap gap-2">
      <select aria-label="Paid by" value={form.mode} onChange={e => setForm(f => ({ ...f, mode: e.target.value }))} className="border rounded-lg px-2 py-2 text-sm"><option value="bank">Bank</option><option value="upi">UPI</option><option value="cash">Cash</option></select>
      <input required aria-label="Transfer reference" placeholder="UTR / transaction no." value={form.reference} onChange={e => setForm(f => ({ ...f, reference: e.target.value }))} className="border rounded-lg px-2 py-2 text-sm flex-1 min-w-[140px]" />
      <button disabled={busy} className="px-3 py-2 rounded-lg bg-green-600 text-white text-sm font-semibold disabled:opacity-50">Mark paid</button>
    </form>
  );
}

function StoreTerms({ row, minFeePct, onSaved }) {
  const [form, setForm] = useState({ feePct: row.feePct, discountPct: row.discountPct });
  const [busy, setBusy] = useState(false);
  const charged = Math.round((Number(form.feePct) - Number(form.discountPct)) * 100) / 100;
  const changed = Number(form.feePct) !== row.feePct || Number(form.discountPct) !== row.discountPct;
  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try { await api.patch(`/express/admin/stores/${row.storeId}/platform-fee`, form); toast.success(`${row.name}: ${charged}% platform fee`); onSaved(); }
    catch (err) { toast.error(errMsg(err, 'Could not save')); }
    setBusy(false);
  };
  const field = (k, label, min) => (
    <label className="text-[11px] text-gray-500">{label}
      <input type="number" step="0.01" min={min} max="100" required value={form[k]} onChange={e => setForm(f => ({ ...f, [k]: e.target.value }))} className="block w-24 border rounded-lg px-2 py-1.5 text-sm text-gray-800" /></label>
  );
  return (
    <form onSubmit={save} className="flex flex-wrap items-end gap-2 mt-3">
      {field('feePct', 'Platform fee %', minFeePct)}{field('discountPct', 'Discount %', 0)}
      <p className="text-xs text-gray-600 pb-2">This store pays <b>{Number.isFinite(charged) ? charged : '–'}%</b></p>
      {changed && <button disabled={busy} className="px-3 py-2 rounded-lg bg-indigo-600 text-white text-xs font-semibold disabled:opacity-50">Save</button>}
    </form>
  );
}

// Loads statements page by page. `fetchPage(before)` resolves to { settlements, hasMore }.
function useStatements(fetchPage, key) {
  const [list, setList] = useState(null);
  const [more, setMore] = useState(false);
  const load = (before) => fetchPage(before).then((d) => {
    setList(l => (before ? [...l, ...d.settlements.filter(s => !l.some(x => x._id === s._id))] : d.settlements)); setMore(d.hasMore);
  }).catch((e) => toast.error(errMsg(e, 'Failed to load the statements')));
  useEffect(() => { setList(null); load(); }, [key]);   // eslint-disable-line react-hooks/exhaustive-deps
  // The next page starts at the last day shown (inclusive), as a page can end in the middle of a day
  return { list, more, reload: () => load(), next: () => load(list[list.length - 1].dateISO) };
}

export function AdminPayouts() {
  const [data, setData] = useState(null);
  const [filter, setFilter] = useState({ status: 'pending', storeId: '' });
  const [start, setStart] = useState('');
  const loadOverview = () => api.get('/express/admin/settlements/overview').then(({ data: d }) => { setData(d); setStart(d.startISO); }).catch((e) => toast.error(errMsg(e, 'Failed to load the accounts')));
  useEffect(() => { loadOverview(); }, []);
  const st = useStatements((to) => api.get('/express/admin/settlements', { params: { ...filter, to } }).then(r => r.data), `${filter.status}|${filter.storeId}`);
  const refresh = () => { loadOverview(); st.reload(); };

  const saveStart = async () => {
    try { await api.patch('/express/admin/settlements/start', { startISO: start }); toast.success('Start date saved'); loadOverview(); } catch (e) { toast.error(errMsg(e, 'Could not save')); }
  };
  const undo = async (s) => {
    if (!(await confirmDialog(`Undo "paid" for ${s.store?.name}, ${dayText(s.dateISO)}?`, { okText: 'Undo' }))) return;
    try { await api.post(`/express/admin/settlements/${s._id}/unpaid`); refresh(); } catch (e) { toast.error(errMsg(e, 'Could not undo')); }
  };
  if (!data) return <p className="text-sm text-gray-400">Loading…</p>;
  const toPay = data.rows.reduce((a, r) => a + r.pendingAmount, 0);
  const storeName = (id) => data.rows.find(r => r.storeId === String(id))?.name || 'Store';
  return (
    <div>
      <div className="bg-indigo-900 text-white rounded-2xl p-4 mb-4">
        <p className="text-xs text-indigo-200">To be paid to stores</p>
        <p className="text-3xl font-black">{inr(toPay)}</p>
        <p className="text-xs text-indigo-200 mt-1">{data.lastClosedISO ? `Closed up to ${dayText(data.lastClosedISO)}.` : 'The first day closes tonight.'} Each day closes by itself after midnight. Transfer the money yourself, then mark it paid here.</p>
      </div>

      {!data.lastClosedISO && (
        <div className="bg-white border rounded-xl p-3 mb-4 flex flex-wrap items-end gap-2">
          <label className="text-[11px] text-gray-500">Settle orders placed from
            <input type="date" value={start} onChange={e => setStart(e.target.value)} className="block border rounded-lg px-2 py-1.5 text-sm text-gray-800" /></label>
          {start !== data.startISO && <button onClick={saveStart} className="px-3 py-2 rounded-lg bg-indigo-600 text-white text-xs font-semibold">Save</button>}
          <p className="text-[11px] text-gray-500 pb-2">Fixed once the first day closes. Leave out days you have already paid the stores for.</p>
        </div>
      )}

      {data.held.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 mb-4 text-xs text-amber-900">
          <p className="font-bold mb-1">{plural(data.held.length, 'cancelled order')} not refunded to the customer. Left out of store payouts.</p>
          {data.held.map(h => <p key={h._id}>{h.orderId} · {storeName(h.store)} · {inr(h.amount)}</p>)}
        </div>
      )}

      <p className="font-bold text-sm text-gray-700 mb-2">Stores</p>
      <div className="grid md:grid-cols-2 gap-3 mb-5">
        {data.rows.map(r => (
          <div key={r.storeId} className="bg-white border rounded-xl p-4">
            <div className="flex justify-between gap-3">
              <div><p className="font-bold text-gray-800">{r.name}</p><p className="text-xs text-gray-500">Not closed yet: {plural(r.open.orderCount, 'order')}, {inr(r.open.totals.net)}</p></div>
              <div className="text-right"><p className="text-[11px] text-gray-400">To be paid</p><p className="font-black text-indigo-900">{inr(r.pendingAmount)}</p></div>
            </div>
            {r.carryForward < 0 && <p className="text-[11px] text-amber-700 mt-1">{inr(-r.carryForward)} to be taken from the next payout</p>}
            <StoreTerms key={`${r.feePct}|${r.discountPct}`} row={r} minFeePct={data.minFeePct} onSaved={loadOverview} />
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2 mb-2">
        <p className="font-bold text-sm text-gray-700 flex-1">Daily statements</p>
        <select aria-label="Status" value={filter.status} onChange={e => setFilter(f => ({ ...f, status: e.target.value }))} className="border rounded-lg px-2 py-1.5 text-sm">
          <option value="pending">To be paid</option><option value="paid">Paid</option><option value="">All</option></select>
        <select aria-label="Store" value={filter.storeId} onChange={e => setFilter(f => ({ ...f, storeId: e.target.value }))} className="border rounded-lg px-2 py-1.5 text-sm max-w-[180px]">
          <option value="">All stores</option>{data.rows.map(r => <option key={r.storeId} value={r.storeId}>{r.name}</option>)}</select>
      </div>
      <div className="grid gap-2">
        {(st.list || []).map(s => (
          <Statement key={s._id} s={s} client={api} base="/express/admin/settlements">
            {s.status === 'pending' && <PayForm s={s} onDone={refresh} />}
            {s.status === 'paid' && <button onClick={() => undo(s)} className="text-xs text-gray-500 underline mt-2">Undo paid</button>}
          </Statement>
        ))}
        {st.list?.length === 0 && <p className="text-sm text-gray-400 py-4 text-center">{filter.status === 'pending' ? 'Nothing waiting to be paid.' : 'No statements yet.'}</p>}
        {st.more && <button onClick={st.next} className="py-2 text-sm font-semibold text-indigo-700">Show older</button>}
      </div>
      <p className="text-[11px] text-gray-400 mt-3">Payout = delivered online orders (items + delivery − coupon) − refunds − wallet credits − platform fee − Razorpay (₹{data.razorpayPct.toFixed(2)} per ₹100 paid online). The platform fee customers pay at checkout stays with Eptomart. Counter sales are not included.</p>
    </div>
  );
}

export function OwnerPayouts() {
  const [info, setInfo] = useState(null);
  const st = useStatements((before) => expressManagerApi.get('/owner/settlements', { params: { before } }).then(({ data }) => { setInfo(data); return data; }), 'mine');
  if (!info) return null;
  return (
    <div className="mb-5">
      <p className="font-bold text-sm text-gray-700 mb-2">Daily payouts from Eptomart</p>
      <div className="bg-white border rounded-xl p-4 mb-2">
        <p className="text-xs text-gray-500 mb-1">Not closed yet · {plural(info.open.orderCount, 'delivered order')}</p>
        <Breakdown t={info.open.totals} feeLabel={`Platform fee (${info.chargedPct}%)`} />
        <div className="flex justify-between text-sm font-black text-indigo-900 border-t pt-2"><span>So far</span><span>{inr(info.open.totals.net)}</span></div>
      </div>
      <div className="grid gap-2">
        {(st.list || []).map(s => <Statement key={s._id} s={{ ...s, store: null }} client={expressManagerApi} base="/owner/settlements" />)}
        {st.more && <button onClick={st.next} className="py-2 text-sm font-semibold text-indigo-700">Show older</button>}
      </div>
    </div>
  );
}
