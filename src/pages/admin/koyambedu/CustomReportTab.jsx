// Koyambedu Daily — Custom order report: any date range, exclude customers, pick categories / items,
// values and totals in every table; download as Excel, PDF or text.
import { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import api from '../../../utils/api';

const ist = (offset = 0) => new Date(Date.now() + 5.5 * 3600e3 + offset * 864e5).toISOString().slice(0, 10);
const inr = (n) => `₹${(Math.round(Number(n || 0) * 100) / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const num = (n) => Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
const monthStart = (back = 0) => { const d = new Date(Date.now() + 5.5 * 3600e3); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - back, 1)).toISOString().slice(0, 10); };
const monthEnd = (back = 0) => { const d = new Date(Date.now() + 5.5 * 3600e3); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - back + 1, 0)).toISOString().slice(0, 10); };

const VIEWS = ['Summary', 'By product', 'By category', 'By customer', 'By day', 'Orders', 'Item lines'];

export default function CustomReportTab() {
  const [from, setFrom] = useState(ist(-6)); const [to, setTo] = useState(ist(0)); const [basis, setBasis] = useState('delivery');
  const [excluded, setExcluded] = useState([]); const [uq, setUq] = useState(''); const [uHits, setUHits] = useState([]);
  const [cats, setCats] = useState([]); const [selCats, setSelCats] = useState([]);
  const [pq, setPq] = useState(''); const [pHits, setPHits] = useState([]); const [selProducts, setSelProducts] = useState([]);
  const [data, setData] = useState(null); const [loading, setLoading] = useState(false); const [view, setView] = useState('Summary'); const [busy, setBusy] = useState('');
  const t1 = useRef(); const t2 = useRef();

  useEffect(() => { api.get('/koyambedu/admin/reports/custom/options').then(({ data }) => setCats(data.categories || [])).catch(() => {}); }, []);
  useEffect(() => {
    clearTimeout(t1.current); if (uq.trim().length < 3) { setUHits([]); return; }
    t1.current = setTimeout(() => api.get('/koyambedu/admin/user-search', { params: { q: uq.trim() } }).then(({ data }) => setUHits(data.users || [])).catch(() => {}), 300);
  }, [uq]);
  useEffect(() => {
    clearTimeout(t2.current); if (pq.trim().length < 2) { setPHits([]); return; }
    t2.current = setTimeout(() => api.get('/koyambedu/admin/reports/custom/options', { params: { q: pq.trim() } }).then(({ data }) => setPHits(data.products || [])).catch(() => {}), 300);
  }, [pq]);

  const params = () => ({ from, to, basis, excludeUsers: excluded.map(u => u._id).join(','), categories: selCats.join(','), products: selProducts.map(p => p._id).join(',') });
  const run = async () => {
    if (!from || !to) return toast.error('Pick the dates');
    setLoading(true);
    try { const { data } = await api.get('/koyambedu/admin/reports/custom', { params: params() }); setData(data); setView('Summary'); }
    catch (e) { toast.error(e?.response?.data?.message || 'Could not build the report'); }
    finally { setLoading(false); }
  };
  const download = async (format) => {
    setBusy(format);
    try {
      const res = await api.get('/koyambedu/admin/reports/custom/export', { params: { ...params(), format }, responseType: 'blob' });
      const url = URL.createObjectURL(res.data); const a = document.createElement('a');
      a.href = url; a.download = `koyambedu-orders-${from}_to_${to}.${format}`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
    } catch { toast.error('Download failed'); } finally { setBusy(''); }
  };
  const quick = (a, b) => { setFrom(a); setTo(b); };
  const rootCats = cats.filter(c => !c.parent); const kidsOf = (id) => cats.filter(c => String(c.parent) === String(id));

  const Chip = ({ children, on, onClick }) => <button type="button" onClick={onClick} className={`px-2.5 py-1 rounded-full border text-xs font-bold ${on ? 'bg-green-600 border-green-600 text-white' : 'bg-white border-gray-200 text-gray-600'}`}>{children}</button>;
  const t = data?.totals;

  const Table = ({ cols, rows, total }) => (
    <div className="overflow-x-auto rounded-xl border border-gray-200">
      <table className="w-full text-xs">
        <thead className="bg-green-600 text-white"><tr>{cols.map(c => <th key={c.k} className={`px-2 py-2 font-bold ${c.n ? 'text-right' : 'text-left'}`}>{c.h}</th>)}</tr></thead>
        <tbody>
          {rows.length === 0 && <tr><td colSpan={cols.length} className="p-4 text-center text-gray-400">No orders match these filters</td></tr>}
          {rows.map((r, i) => <tr key={i} className="border-t border-gray-100">{cols.map(c => <td key={c.k} className={`px-2 py-1.5 ${c.n ? 'text-right tabular-nums' : ''}`}>{c.f ? c.f(r[c.k], r) : r[c.k]}</td>)}</tr>)}
          {rows.length > 0 && total && <tr className="border-t-2 border-amber-300 bg-amber-50 font-black">{cols.map(c => <td key={c.k} className={`px-2 py-2 ${c.n ? 'text-right tabular-nums' : ''}`}>{total[c.k] !== undefined ? (c.f ? c.f(total[c.k], total) : total[c.k]) : ''}</td>)}</tr>}
        </tbody>
      </table>
    </div>
  );
  const V = (k) => ({ k, n: 1, f: inr });
  const Q = (k) => ({ k, n: 1, f: num });

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-gray-200 p-4 space-y-3">
        <p className="text-xs font-bold text-gray-500 uppercase">Date range</p>
        <div className="grid grid-cols-2 gap-2">
          <label className="text-xs font-semibold text-gray-600">From<input type="date" value={from} onChange={e => setFrom(e.target.value)} className="w-full mt-1 border border-gray-200 rounded-xl px-3 py-2 text-sm" /></label>
          <label className="text-xs font-semibold text-gray-600">To<input type="date" value={to} onChange={e => setTo(e.target.value)} className="w-full mt-1 border border-gray-200 rounded-xl px-3 py-2 text-sm" /></label>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Chip onClick={() => quick(ist(0), ist(0))}>Today</Chip><Chip onClick={() => quick(ist(-1), ist(-1))}>Yesterday</Chip><Chip onClick={() => quick(ist(-6), ist(0))}>Last 7 days</Chip>
          <Chip onClick={() => quick(ist(-29), ist(0))}>Last 30 days</Chip><Chip onClick={() => quick(monthStart(0), ist(0))}>This month</Chip><Chip onClick={() => quick(monthStart(1), monthEnd(1))}>Last month</Chip>
        </div>
        <div className="flex gap-1.5 items-center text-xs"><span className="font-semibold text-gray-600">Dates are:</span>
          <Chip on={basis === 'delivery'} onClick={() => setBasis('delivery')}>Delivery date</Chip><Chip on={basis === 'order'} onClick={() => setBasis('order')}>Order placed date</Chip></div>

        <p className="text-xs font-bold text-gray-500 uppercase pt-1">Exclude customers</p>
        <div className="flex flex-wrap gap-1.5">{excluded.map(u => <span key={u._id} className="inline-flex items-center gap-1 bg-red-50 text-red-700 border border-red-200 rounded-full px-2.5 py-1 text-xs font-bold">{u.name || u.phone || u.email}<button onClick={() => setExcluded(x => x.filter(y => y._id !== u._id))}>✕</button></span>)}</div>
        <input value={uq} onChange={e => setUq(e.target.value)} placeholder="Search a customer by name, phone or email to exclude…" className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm" />
        {uHits.length > 0 && <div className="border rounded-xl divide-y">{uHits.filter(u => !excluded.some(x => x._id === u._id)).map(u => <button key={u._id} onClick={() => { setExcluded(x => [...x, u]); setUq(''); setUHits([]); }} className="w-full text-left px-3 py-2 text-sm hover:bg-gray-50">{u.name} <span className="text-gray-400 text-xs">{u.phone || u.email}</span></button>)}</div>}

        <p className="text-xs font-bold text-gray-500 uppercase pt-1">Items <span className="font-normal normal-case text-gray-400">(leave empty for everything)</span></p>
        <div className="flex flex-wrap gap-1.5">
          {rootCats.map(c => <Chip key={c._id} on={selCats.includes(String(c._id))} onClick={() => setSelCats(x => x.includes(String(c._id)) ? x.filter(y => y !== String(c._id)) : [...x, String(c._id)])}>{c.name}{kidsOf(c._id).length ? ' +' : ''}</Chip>)}
        </div>
        <div className="flex flex-wrap gap-1.5">{selProducts.map(p => <span key={p._id} className="inline-flex items-center gap-1 bg-green-50 text-green-700 border border-green-200 rounded-full px-2.5 py-1 text-xs font-bold">{p.name}<button onClick={() => setSelProducts(x => x.filter(y => y._id !== p._id))}>✕</button></span>)}</div>
        <input value={pq} onChange={e => setPq(e.target.value)} placeholder="Search an individual item (e.g. tomato, mango)…" className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm" />
        {pHits.length > 0 && <div className="border rounded-xl divide-y">{pHits.filter(p => !selProducts.some(x => x._id === p._id)).map(p => <button key={p._id} onClick={() => { setSelProducts(x => [...x, p]); setPq(''); setPHits([]); }} className="w-full text-left px-3 py-2 text-sm hover:bg-gray-50">{p.name} <span className="text-gray-400 text-xs">{p.unit}</span></button>)}</div>}

        <button onClick={run} disabled={loading} className="w-full bg-green-600 text-white font-bold py-2.5 rounded-xl disabled:opacity-50 active:scale-95 transition">{loading ? 'Generating…' : '▶ Generate Report'}</button>
      </div>

      {data && (
        <div className="bg-white rounded-2xl border border-gray-200 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div><p className="font-bold text-green-700 text-sm">📈 Custom Report</p><p className="text-xs text-gray-400">{data.filters.from} → {data.filters.to} · {data.filters.basis === 'order' ? 'order date' : 'delivery date'}</p></div>
            <div className="flex gap-1.5">
              {[['xlsx', '⬇ Excel'], ['pdf', '⬇ PDF'], ['txt', '⬇ Text']].map(([f, l]) => <button key={f} onClick={() => download(f)} disabled={!!busy} className="px-3 py-2 rounded-xl bg-gray-900 text-white text-xs font-bold disabled:opacity-50">{busy === f ? '…' : l}</button>)}
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {[['Orders', t.orders], ['Customers', t.customers], ['Items value', inr(t.itemsValue)], ['Order total', inr(t.orderTotal)]].map(([l, v]) => (
              <div key={l} className="rounded-xl bg-green-50 border border-green-100 p-3"><p className="text-[10px] font-bold text-green-700 uppercase">{l}</p><p className="text-lg font-black text-gray-900">{v}</p></div>
            ))}
          </div>
          <div className="flex gap-1.5 overflow-x-auto pb-1">{VIEWS.map(v => <Chip key={v} on={view === v} onClick={() => setView(v)}>{v}</Chip>)}</div>
          {data.itemFilterApplied && <p className="text-[11px] text-amber-700 bg-amber-50 rounded-lg px-2 py-1">Items value covers only the selected items. Delivery, fees and order total are for the whole order.</p>}

          {view === 'Summary' && <Table cols={[{ k: 'label', h: 'Measure' }, { k: 'value', h: 'Value', n: 1 }]} rows={[
            { label: 'Orders', value: t.orders, raw: 1 }, { label: 'Total quantity', value: t.qty, raw: 1 }, { label: 'Items value', value: t.itemsValue }, { label: 'Delivery charges', value: t.delivery },
            { label: 'Platform fees', value: t.platform }, { label: 'Packing', value: t.packing }, { label: 'Discounts', value: t.discount }].map(r => ({ ...r, value: r.raw ? num(r.value) : inr(r.value) }))}
            total={{ label: 'ORDER TOTAL', value: inr(t.orderTotal) }} />}
          {view === 'By product' && <Table cols={[{ k: 'product', h: 'Product' }, { k: 'category', h: 'Category' }, { k: 'unit', h: 'Unit' }, Q('qty'), V('value'), { k: 'orders', h: 'Orders', n: 1 }]} rows={data.byProduct} total={{ product: 'TOTAL', qty: t.qty, value: t.itemsValue, orders: t.orders }} />}
          {view === 'By category' && <Table cols={[{ k: 'category', h: 'Category' }, Q('qty'), V('value'), { k: 'orders', h: 'Orders', n: 1 }]} rows={data.byCategory} total={{ category: 'TOTAL', qty: t.qty, value: t.itemsValue, orders: t.orders }} />}
          {view === 'By customer' && <Table cols={[{ k: 'customer', h: 'Customer' }, Q('qty'), V('value'), { k: 'orders', h: 'Orders', n: 1 }]} rows={data.byCustomer} total={{ customer: 'TOTAL', qty: t.qty, value: t.itemsValue, orders: t.orders }} />}
          {view === 'By day' && <Table cols={[{ k: 'date', h: 'Date' }, Q('qty'), V('value'), { k: 'orders', h: 'Orders', n: 1 }]} rows={data.byDay} total={{ date: 'TOTAL', qty: t.qty, value: t.itemsValue, orders: t.orders }} />}
          {view === 'Orders' && <Table cols={[{ k: 'date', h: 'Date' }, { k: 'orderId', h: 'Order' }, { k: 'customer', h: 'Customer' }, V('itemsValue'), V('delivery'), V('platform'), V('discount'), V('orderTotal')]} rows={data.orders}
            total={{ date: 'TOTAL', itemsValue: t.itemsValue, delivery: t.delivery, platform: t.platform, discount: t.discount, orderTotal: t.orderTotal }} />}
          {view === 'Item lines' && <Table cols={[{ k: 'date', h: 'Date' }, { k: 'orderId', h: 'Order' }, { k: 'customer', h: 'Customer' }, { k: 'product', h: 'Product', f: (v, r) => `${v}${r.grade ? ' · ' + r.grade : ''}` }, { k: 'unit', h: 'Unit' }, Q('qty'), V('rate'), V('value')]} rows={data.lines}
            total={{ date: 'TOTAL', qty: t.qty, value: t.itemsValue }} />}
        </div>
      )}
    </div>
  );
}
