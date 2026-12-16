// Express shop extras (all additive): Buy again strip, saved lists / weekly basket, out-of-stock "Notify me" + alternatives.
import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import api from '../../utils/api';

export function BuyAgainStrip({ storeId, user, onAdd }) {
  const [items, setItems] = useState([]);
  useEffect(() => {
    if (!user || !storeId) { setItems([]); return; }
    api.get(`/express/reorder/frequent?storeId=${storeId}`).then(r => setItems(r.data.items || [])).catch(() => setItems([]));
  }, [user, storeId]);
  if (!items.length) return null;
  return (
    <section className="mb-4">
      <h2 className="font-extrabold text-gray-900 text-sm mb-2">Buy again</h2>
      <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide">
        {items.map(i => (
          <button key={i.productId} onClick={() => onAdd(i.productId, i.quantity)} className="shrink-0 rounded-xl bg-white border border-indigo-100 px-3 py-2 text-left active:scale-95 transition">
            <span className="block text-xs font-bold text-gray-900 whitespace-nowrap">{i.name}</span>
            <span className="block text-[10px] font-bold text-indigo-600">+ Add · ordered {i.times}×</span>
          </button>
        ))}
      </div>
    </section>
  );
}

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export function SavedLists({ storeId, user, cartItems, onChanged }) {
  const [lists, setLists] = useState([]);
  const [open, setOpen] = useState(false);
  const load = () => api.get('/express/lists').then(r => setLists(r.data.lists || [])).catch(() => {});
  useEffect(() => { if (user) load(); }, [user]);
  if (!user) return null;
  const saveCart = async () => {
    if (!cartItems?.length) return toast.error('Add items to your cart first');
    const n = `My list ${lists.length + 1}`;
    try { await api.post('/express/lists', { name: n, store: storeId, items: cartItems.map(i => ({ product: i.product, name: i.name, unit: i.unit, quantity: i.quantity })) }); toast.success(`Saved as "${n}"`); load(); } catch { toast.error('Could not save'); }
  };
  const add = async (l) => {
    try {
      const { data } = await api.post(`/express/lists/${l._id}/add-to-cart`, { storeId });
      toast[data.skipped?.length ? 'error' : 'success'](data.skipped?.length ? `Added ${data.added.length}. Unavailable: ${data.skipped.map(s => s.split(' — ')[0]).join(', ')}` : 'List added to cart');
      onChanged && onChanged();
    } catch (e) { toast.error(e?.response?.data?.message || 'Could not add list'); }
  };
  const remind = async (l, patch) => { await api.put(`/express/lists/${l._id}`, { name: l.name, store: l.store, items: l.items, reminder: { ...l.reminder, ...patch } }).catch(() => toast.error('Could not update')); load(); };
  const del = async (l) => { await api.delete(`/express/lists/${l._id}`).catch(() => {}); load(); };
  return (
    <section className="mb-4">
      <button onClick={() => setOpen(o => !o)} className="w-full flex items-center justify-between rounded-xl bg-white border border-gray-100 px-3 py-2">
        <span className="text-sm font-extrabold text-gray-900">🧺 My lists &amp; weekly basket {lists.length ? `(${lists.length})` : ''}</span>
        <span className="text-xs font-bold text-indigo-600">{open ? 'Hide' : 'Open'}</span>
      </button>
      {open && (
        <div className="mt-2 space-y-2">
          {lists.map(l => (
            <div key={l._id} className="rounded-xl bg-white border border-gray-100 p-3">
              <div className="flex items-center gap-2">
                <p className="flex-1 min-w-0 text-sm font-bold text-gray-900 truncate">{l.name} <span className="text-[11px] font-semibold text-gray-400">· {l.items.length} items</span></p>
                <button onClick={() => add(l)} className="text-xs font-black px-3 py-1.5 rounded-lg bg-indigo-600 text-white">Add all</button>
                <button onClick={() => del(l)} className="text-xs font-bold text-gray-400" aria-label="Delete list">✕</button>
              </div>
              <label className="flex items-center gap-2 mt-2 text-[11px] text-gray-600 flex-wrap">
                <input type="checkbox" checked={!!l.reminder?.enabled} onChange={e => remind(l, { enabled: e.target.checked })} />
                Remind me every
                <select value={l.reminder?.dayOfWeek ?? 6} onChange={e => remind(l, { dayOfWeek: +e.target.value })} className="border rounded px-1 py-0.5">{DAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}</select>
                at
                <select value={l.reminder?.hour ?? 7} onChange={e => remind(l, { hour: +e.target.value })} className="border rounded px-1 py-0.5">{Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{h % 12 || 12} {h < 12 ? 'AM' : 'PM'}</option>)}</select>
              </label>
            </div>
          ))}
          <button onClick={saveCart} className="w-full text-xs font-black py-2 rounded-xl bg-indigo-50 text-indigo-700">+ Save current cart as a list</button>
          {!lists.length && <p className="text-[11px] text-gray-400 text-center">Save your regular shopping once, add it in one tap, and get a weekly reminder.</p>}
        </div>
      )}
    </section>
  );
}

export function NotifyMe({ storeId, productId, user, onAdd }) {
  const [state, setState] = useState('idle');   // idle | done
  const [alts, setAlts] = useState([]);
  const click = async () => {
    if (!user) return toast.error('Please log in to get a back-in-stock alert');
    try { await api.post('/express/stock-alerts', { storeId, productId }); setState('done'); toast.success("We'll message you when it's back"); } catch { toast.error('Could not set alert'); }
    api.get(`/express/stores/${storeId}/alternatives/${productId}`).then(r => setAlts(r.data.items || [])).catch(() => {});
  };
  return (
    <div className="mt-auto">
      <button onClick={click} disabled={state === 'done'} className="w-full py-2 rounded-lg bg-gray-100 text-gray-600 text-xs font-bold disabled:opacity-70">{state === 'done' ? '🔔 We\'ll notify you' : '🔔 Notify me'}</button>
      {alts.length > 0 && (
        <div className="mt-1.5"><p className="text-[10px] font-bold text-gray-500 mb-1">Try instead</p>
          <div className="flex flex-wrap gap-1">{alts.slice(0, 4).map(a => <button key={a.productId} onClick={() => onAdd(a.productId)} className="px-2 py-1 rounded-full bg-indigo-50 text-indigo-700 text-[10px] font-bold">+ {a.name}</button>)}</div>
        </div>
      )}
    </div>
  );
}
