// On/off switches for categories and sub-stores.
//   mode="admin" : Super Admin — switches apply to EVERY store; checkbox sets each sub-store's default "separate checkout"
//   mode="owner" : store admin — switches apply to THIS store only; checkbox overrides the default for this store.
// A switch the Super Admin turned off shows locked ("Off for all stores") in the store view.
import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import api from '../../utils/api';
import expressManagerApi from '../../utils/expressManagerApi';

const Switch = ({ on, disabled, onChange, label }) => (
  <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={() => onChange(!on)}
    className={`relative w-12 h-7 rounded-full transition shrink-0 ${on ? 'bg-emerald-500' : 'bg-gray-300'} ${disabled ? 'opacity-50' : ''}`}>
    <span className={`absolute top-0.5 w-6 h-6 bg-white rounded-full shadow transition-all ${on ? 'left-[22px]' : 'left-0.5'}`} />
  </button>
);

export default function AvailabilityPanel({ mode = 'owner' }) {
  const admin = mode === 'admin';
  const client = admin ? api : expressManagerApi;
  const url = admin ? '/express/admin/availability' : '/owner/availability';
  const [d, setD] = useState(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => client.get(url).then(r => setD(r.data)).catch(() => toast.error('Could not load switches')), [client, url]);
  useEffect(() => { load(); }, [load]);

  const send = async (body) => {
    setBusy(true);
    try { const r = await client.patch(url, body); setD(r.data); toast.success('Saved'); }
    catch (e) { toast.error(e?.response?.data?.message || 'Could not save'); }
    finally { setBusy(false); }
  };
  if (!d) return <p className="text-sm text-gray-400 p-4">Loading…</p>;
  const subs = admin ? d.subStores : (d.subStores?.items || []);

  return (
    <div className="space-y-5">
      <p className="text-[12px] text-gray-500">{admin
        ? 'Switch a category or sub-store off here to hide it in every Express store. Stores can then switch their own on or off, but cannot turn on what is off here.'
        : 'Switch categories and sub-stores on or off for your shop. Items stay in your catalogue — they are only hidden from customers.'}</p>

      <section className="bg-white border rounded-2xl p-3">
        <h3 className="font-black text-sm text-gray-900 mb-1">Categories</h3>
        {!d.categories.length && <p className="text-xs text-gray-400 py-2">No categories with online items yet.</p>}
        {d.categories.map(c => {
          const locked = !admin && c.globalOff;
          const on = admin ? c.isActive : (c.visible && !c.globalOff);
          return (
            <div key={c.name} className="flex items-center gap-3 py-2 border-t first:border-t-0">
              <span className="flex-1 min-w-0 text-sm font-bold text-gray-800 truncate">{c.name}{locked && <span className="ml-2 text-[10px] font-bold text-amber-600">Off for all stores</span>}</span>
              <Switch on={on} disabled={busy || locked} label={c.name}
                onChange={(v) => send(admin ? { category: { name: c.name, isActive: v } } : { category: { name: c.name, visible: v } })} />
            </div>
          );
        })}
      </section>

      {(admin || d.subStores?.enabled) && (
        <section className="bg-white border rounded-2xl p-3">
          <h3 className="font-black text-sm text-gray-900 mb-1">Sub-stores</h3>
          {!subs.length && <p className="text-xs text-gray-400 py-2">No sub-stores yet.</p>}
          {subs.map(s => {
            const locked = !admin && s.globalOff;
            const on = admin ? s.isActive : (s.visible && !s.globalOff);
            const sep = s.separateCheckout;
            return (
              <div key={s._id} className="py-2 border-t first:border-t-0">
                <div className="flex items-center gap-3">
                  <span className="flex-1 min-w-0 text-sm font-bold text-gray-800 truncate">{s.emoji} {s.name}{locked && <span className="ml-2 text-[10px] font-bold text-amber-600">Off for all stores</span>}</span>
                  <Switch on={on} disabled={busy || locked} label={s.name}
                    onChange={(v) => send(admin ? { subStore: { id: s._id, isActive: v } } : { subStore: { id: s._id, visible: v } })} />
                </div>
                {!admin && (
                  <div className="mt-2 rounded-xl bg-gray-50 border border-gray-100 p-2">
                    <p className="text-[11px] font-black text-gray-700 mb-1.5">Delivery for this sub-store</p>
                    <div className="flex gap-1.5">
                      {[['same_day', '⚡ Same day'], ['prebook', '📅 Pre-book'], ['both', '⚡+📅 Both']].map(([k, l]) => (
                        <button key={k} type="button" disabled={busy} onClick={() => send({ subStore: { id: s._id, deliveryMode: k } })}
                          className={`flex-1 py-2 rounded-lg text-xs font-black border ${s.deliveryMode === k ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-gray-600 border-gray-200'}`}>{l}</button>
                      ))}
                    </div>
                    {(s.deliveryMode === 'prebook' || s.deliveryMode === 'both') && (
                      <div className="flex items-center gap-2 mt-2 text-[12px] text-gray-600 flex-wrap">
                        Customers choose a date from
                        <select value={s.prebookMinDays} disabled={busy} onChange={e => send({ subStore: { id: s._id, prebookMinDays: +e.target.value, prebookMaxDays: Math.max(+e.target.value, s.prebookMaxDays) } })} className="border rounded px-1 py-0.5">
                          {[1, 2, 3, 4, 5, 7].map(n => <option key={n} value={n}>{n} day{n > 1 ? 's' : ''}</option>)}
                        </select>
                        to
                        <select value={s.prebookMaxDays} disabled={busy} onChange={e => send({ subStore: { id: s._id, prebookMinDays: s.prebookMinDays, prebookMaxDays: +e.target.value } })} className="border rounded px-1 py-0.5">
                          {[1, 2, 3, 5, 7, 10, 14, 21, 30].filter(n => n >= s.prebookMinDays).map(n => <option key={n} value={n}>{n} day{n > 1 ? 's' : ''}</option>)}
                        </select>
                        from the order day.{s.deliveryMode === 'prebook' ? ' No Quick Delivery or same-day slots.' : ' Customers can also choose same-day delivery.'}
                      </div>
                    )}
                  </div>
                )}
                <label className="flex items-center gap-2 mt-1.5 text-[12px] text-gray-600">
                  <input type="checkbox" checked={!!sep} disabled={busy || (!admin && s.deliveryMode === 'prebook')}
                    onChange={(e) => send({ subStore: { id: s._id, separateCheckout: e.target.checked } })} />
                  Treat orders from this sub-store as a separate checkout{!admin && s.deliveryMode === 'prebook' ? ' (always, for pre-book)' : ''}
                  {!admin && s.override !== null && (
                    <button type="button" onClick={() => send({ subStore: { id: s._id, separateCheckout: null } })} className="ml-auto text-[11px] font-bold text-indigo-600 underline">Use default ({s.defaultSeparate ? 'separate' : 'together'})</button>
                  )}
                </label>
              </div>
            );
          })}
          <p className="text-[11px] text-gray-400 mt-2">Separate checkout: the customer pays and receives these items as their own order; the rest of the cart stays for another checkout.</p>
        </section>
      )}
    </div>
  );
}
