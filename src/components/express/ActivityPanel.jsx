// Super Admin: everyone browsing Express — who, where, when, what is in their cart (with the date added) — with filters.
import { Fragment, useCallback, useEffect, useState } from 'react';
import api from '../../utils/api';

const fmt = (d) => d ? new Date(d).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—';
const today = () => new Date().toISOString().slice(0, 10);
const daysAgo = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
const GROUPS = [['', 'All'], ['browsing', 'Browsing'], ['cart', 'Cart'], ['checkout', 'Checkout'], ['orders', 'Orders']];

export default function ActivityPanel({ stores = [] }) {
  const [f, setF] = useState({ from: daysAgo(7), to: today(), store: '', location: '', search: '', hasCart: false, group: '' });
  const [view, setView] = useState('users');
  const [rows, setRows] = useState(null);
  const [events, setEvents] = useState(null);
  const [open, setOpen] = useState(null);
  const [loading, setLoading] = useState(false);

  const params = useCallback(() => {
    const p = {}; ['from', 'to', 'store', 'location', 'search', 'group'].forEach(k => { if (f[k]) p[k] = f[k]; }); if (f.hasCart) p.hasCart = '1'; return p;
  }, [f]);
  const load = useCallback(() => {
    setLoading(true);
    const done = () => setLoading(false);
    if (view === 'users') api.get('/express/admin/activity/users', { params: params() }).then(r => setRows(r.data.users || [])).catch(() => setRows([])).finally(done);
    else api.get('/express/admin/activity/feed', { params: { ...params(), limit: 120 } }).then(r => setEvents(r.data.events || [])).catch(() => setEvents([])).finally(done);
  }, [view, params]);
  useEffect(() => { load(); }, [view]);   // eslint-disable-line react-hooks/exhaustive-deps

  const set = (k, v) => setF(s => ({ ...s, [k]: v }));
  const inp = 'border rounded-lg px-2.5 py-1.5 text-xs bg-white';
  return (
    <div className="mt-6 bg-white border rounded-2xl p-4">
      <div className="flex items-center gap-2 mb-3 flex-wrap">
        <h2 className="font-black text-indigo-900">Customers browsing Express</h2>
        <div className="ml-auto flex gap-1">
          {[['users', 'Users'], ['feed', 'Activity feed']].map(([k, l]) => <button key={k} onClick={() => setView(k)} className={`px-3 py-1.5 rounded-full text-xs font-bold ${view === k ? 'bg-indigo-600 text-white' : 'bg-gray-100 text-gray-600'}`}>{l}</button>)}
        </div>
      </div>

      <div className="flex flex-wrap items-end gap-2 mb-3">
        <label className="text-[10px] font-bold text-gray-500">From<input type="date" value={f.from} onChange={e => set('from', e.target.value)} className={`${inp} block`} /></label>
        <label className="text-[10px] font-bold text-gray-500">To<input type="date" value={f.to} onChange={e => set('to', e.target.value)} className={`${inp} block`} /></label>
        <label className="text-[10px] font-bold text-gray-500">Store
          <select value={f.store} onChange={e => set('store', e.target.value)} className={`${inp} block`}><option value="">All stores</option>{stores.map(s => <option key={s._id} value={s._id}>{s.name}</option>)}</select></label>
        <label className="text-[10px] font-bold text-gray-500">Location<input value={f.location} onChange={e => set('location', e.target.value)} placeholder="City / pincode" className={`${inp} block w-32`} /></label>
        <label className="text-[10px] font-bold text-gray-500">Customer<input value={f.search} onChange={e => set('search', e.target.value)} placeholder="Name / phone" className={`${inp} block w-32`} /></label>
        {view === 'users'
          ? <label className="flex items-center gap-1.5 text-xs font-bold text-gray-600 pb-1.5"><input type="checkbox" checked={f.hasCart} onChange={e => set('hasCart', e.target.checked)} />Has items in cart</label>
          : <label className="text-[10px] font-bold text-gray-500">Type<select value={f.group} onChange={e => set('group', e.target.value)} className={`${inp} block`}>{GROUPS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>}
        <button onClick={load} className="px-4 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-black">Apply</button>
        {[['Today', 0], ['7 days', 7], ['30 days', 30]].map(([l, n]) => <button key={l} onClick={() => { setF(s => ({ ...s, from: daysAgo(n), to: today() })); setTimeout(load, 0); }} className="px-2.5 py-1.5 rounded-lg bg-gray-100 text-[11px] font-bold text-gray-600">{l}</button>)}
      </div>

      {loading && <p className="text-xs text-gray-400 py-4">Loading…</p>}

      {view === 'users' && rows && !loading && (
        <div className="overflow-x-auto">
          <p className="text-[11px] text-gray-500 mb-1">{rows.length} customer{rows.length === 1 ? '' : 's'} active in this period</p>
          <table className="w-full text-xs">
            <thead><tr className="text-left text-gray-500 border-b"><th className="py-2 pr-2">Customer</th><th className="pr-2">Location</th><th className="pr-2">Store(s)</th><th className="pr-2">Last active</th><th className="pr-2">Activity</th><th className="pr-2">Cart</th><th>Orders</th></tr></thead>
            <tbody>
              {rows.map(r => (<Fragment key={r.userId}>
                <tr onClick={() => setOpen(open === r.userId ? null : r.userId)} className="border-b cursor-pointer hover:bg-indigo-50/40">
                  <td className="py-2 pr-2"><p className="font-bold text-gray-800">{r.name}</p><p className="text-[10px] text-gray-400">{r.phone}</p></td>
                  <td className="pr-2 text-gray-600">{[r.city, r.pincode].filter(Boolean).join(' ') || '—'}</td>
                  <td className="pr-2 text-gray-600">{r.stores.join(', ') || '—'}</td>
                  <td className="pr-2 whitespace-nowrap">{fmt(r.lastAt)}</td>
                  <td className="pr-2 text-gray-600">{r.pageViews} pages · {r.productViews} items · {r.searches} searches</td>
                  <td className="pr-2">{r.cart ? <span className="font-bold text-amber-700">{r.cart.itemCount} · ₹{r.cart.value}</span> : '—'}</td>
                  <td>{r.orders ? `${r.orders.count} · ₹${r.orders.total}` : '—'}</td>
                </tr>
                {open === r.userId && r.cart && (
                  <tr className="bg-amber-50/50"><td colSpan={7} className="px-3 py-2">
                    <p className="font-black text-[11px] text-amber-900 mb-1">In cart at {r.cart.storeName} (updated {fmt(r.cart.updatedAt)})</p>
                    {r.cart.items.map((i, k) => <p key={k} className="text-[11px] text-gray-700">{i.name} × {i.quantity}{i.unit ? ` ${i.unit}` : ''} — ₹{i.price * i.quantity} · <b>added {fmt(i.addedAt)}</b></p>)}
                  </td></tr>
                )}
              </Fragment>))}
              {!rows.length && <tr><td colSpan={7} className="py-6 text-center text-gray-400">No customers match these filters.</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {view === 'feed' && events && !loading && (
        <div className="space-y-1">
          {events.map((e, i) => (
            <div key={i} className="flex gap-3 text-xs border-b py-1.5">
              <span className="w-28 shrink-0 text-gray-400 whitespace-nowrap">{fmt(e.at)}</span>
              <span className="w-28 shrink-0 font-bold text-gray-800 truncate">{e.userName}</span>
              <span className="flex-1 min-w-0 text-gray-600"><b>{e.label}</b>{e.detail ? ` — ${e.detail}` : ''}{e.quantity ? ` × ${e.quantity}` : ''}{e.store ? ` · ${e.store}` : ''}</span>
            </div>
          ))}
          {!events.length && <p className="text-center text-gray-400 py-6 text-xs">No activity for these filters.</p>}
        </div>
      )}
      <p className="text-[10px] text-gray-400 mt-3">Browsing is recorded for signed-in customers from now on (kept 180 days). Carts show the date each item was added.</p>
    </div>
  );
}
