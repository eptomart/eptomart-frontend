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
  const [reasons, setReasons] = useState([]);
  const [ask, setAsk] = useState(null);      // { body, title } waiting for a reason before switching OFF
  const [newReason, setNewReason] = useState('');
  const rUrl = admin ? '/express/admin/closure-reasons' : '/owner/closure-reasons';
  useEffect(() => { client.get(rUrl).then(r => setReasons(r.data.reasons || [])).catch(() => {}); }, [client, rUrl]);
  const saveReason = (req) => req.then(r => setReasons(r.data.reasons || [])).catch(e => toast.error(e?.response?.data?.message || 'Could not save'));
  const load = useCallback(() => client.get(url).then(r => setD(r.data)).catch(() => toast.error('Could not load switches')), [client, url]);
  useEffect(() => { load(); }, [load]);

  const send = async (body) => {
    setBusy(true);
    try { const r = await client.patch(url, body); setD(r.data); toast.success('Saved'); }
    catch (e) { toast.error(e?.response?.data?.message || 'Could not save'); }
    finally { setBusy(false); }
  };
  // Switching OFF needs one of the Super Admin's predefined reasons; switching ON goes straight through
  const toggle = (turnOn, body, title) => { if (turnOn) return send(body); setAsk({ body, title }); };
  const pick = async (id) => { const b = ask.body; setAsk(null); await send({ ...b, reason: id }); };
  if (!d) return <p className="text-sm text-gray-400 p-4">Loading…</p>;
  const subs = admin ? d.subStores : (d.subStores?.items || []);

  return (
    <div className="space-y-5">
      <p className="text-[12px] text-gray-500">{admin
        ? 'Switch a category or sub-store off here to hide it in every Express store. Stores can then switch their own on or off, but cannot turn on what is off here.'
        : 'Switch categories and sub-stores on or off for your shop. Items stay in your catalogue — they are only hidden from customers.'}</p>

      {d.mainDelivery && (() => {
        const m = d.mainDelivery;
        const setMain = (patch) => send({ mainDelivery: { mode: m.mode, minDays: m.minDays, maxDays: m.maxDays, ...patch } });
        return (
          <section className="bg-white border rounded-2xl p-3">
            <h3 className="font-black text-sm text-gray-900 mb-0.5">Main shop delivery{admin ? ' (all stores)' : ''}</h3>
            <p className="text-[11px] text-gray-500 mb-2">
              {admin ? 'One switch for every Express store. ' : ''}Turn same-day delivery OFF and accept pre-orders only, or let customers choose. Sub-stores can have their own rule below.
              {admin && m.mixed ? ' Stores currently have different settings — choosing here sets them all the same.' : ''}
            </p>
            <div className="flex gap-1.5">
              {[['same_day', '⚡ Same day'], ['prebook', '📅 Pre-orders only'], ['both', '⚡+📅 Both']].map(([k, l]) => (
                <button key={k} type="button" disabled={busy} onClick={() => setMain({ mode: k })}
                  className={`flex-1 py-2 rounded-lg text-xs font-black border ${m.mode === k && !(admin && m.mixed) ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-gray-600 border-gray-200'}`}>{l}</button>
              ))}
            </div>
            {(m.mode === 'prebook' || m.mode === 'both') && (
              <div className="flex items-center gap-2 mt-2 text-[12px] text-gray-600 flex-wrap">
                Earliest delivery
                <select value={m.minDays} disabled={busy} onChange={e => setMain({ minDays: +e.target.value, maxDays: Math.max(+e.target.value, m.maxDays) })} className="border rounded px-1 py-0.5">
                  {[1, 2, 3, 4, 5, 6, 7, 10, 14].map(n => <option key={n} value={n}>{n} day{n > 1 ? 's' : ''}</option>)}
                </select>
                after the order · latest
                <select value={m.maxDays} disabled={busy} onChange={e => setMain({ maxDays: +e.target.value })} className="border rounded px-1 py-0.5">
                  {[1, 2, 3, 5, 7, 10, 14, 21, 30].filter(n => n >= m.minDays).map(n => <option key={n} value={n}>{n} day{n > 1 ? 's' : ''}</option>)}
                </select>
                <span className="w-full text-[11px] text-gray-500">{m.mode === 'prebook' ? `No same-day slots or Quick Delivery. Ordering today → earliest delivery is ${m.minDays} day${m.minDays > 1 ? 's' : ''} later.` : 'Customers can also choose same-day delivery.'}</span>
              </div>
            )}
          </section>
        );
      })()}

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
                onChange={(v) => toggle(v, admin ? { category: { name: c.name, isActive: v } } : { category: { name: c.name, visible: v } }, c.name)} />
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
                    onChange={(v) => toggle(v, admin ? { subStore: { id: s._id, isActive: v } } : { subStore: { id: s._id, visible: v } }, s.name)} />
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

      {admin && (
        <section className="bg-white border rounded-2xl p-3">
          <h3 className="font-black text-sm text-gray-900 mb-1">Reasons for switching off</h3>
          <p className="text-[11px] text-gray-500 mb-2">Store owners must pick one of these when they switch a category or sub-store off. Customers see it in their cart.</p>
          {reasons.map(r => (
            <div key={r._id} className="flex items-center gap-2 py-1.5 border-t first:border-t-0">
              <span className={`flex-1 min-w-0 text-sm break-words ${r.isActive ? 'text-gray-800' : 'text-gray-400 line-through'}`}>{r.text}</span>
              <button type="button" onClick={() => saveReason(client.patch(`${rUrl}/${r._id}`, { isActive: !r.isActive }))} className="text-[11px] font-bold text-indigo-600">{r.isActive ? 'Disable' : 'Enable'}</button>
              <button type="button" onClick={() => saveReason(client.delete(`${rUrl}/${r._id}`))} className="text-[11px] font-bold text-red-500">Delete</button>
            </div>
          ))}
          <div className="flex gap-2 mt-2">
            <input value={newReason} onChange={e => setNewReason(e.target.value)} maxLength={120} placeholder="Add a reason, e.g. Closed for festival" className="flex-1 min-w-0 border rounded-lg px-2 py-1.5 text-sm" />
            <button type="button" disabled={!newReason.trim()} onClick={() => { saveReason(client.post(rUrl, { text: newReason })); setNewReason(''); }} className="px-3 rounded-lg bg-indigo-600 text-white text-sm font-bold disabled:opacity-40">Add</button>
          </div>
        </section>
      )}

      {ask && (
        <div className="fixed inset-0 z-[9990] bg-black/40 flex items-end sm:items-center justify-center p-3" onClick={() => setAsk(null)}>
          <div className="bg-white rounded-2xl w-full max-w-sm p-4" onClick={e => e.stopPropagation()}>
            <p className="font-black text-gray-900 mb-1">Why is “{ask.title}” being switched off?</p>
            <p className="text-[12px] text-gray-500 mb-3">Customers who have it in their cart will see this reason.</p>
            {!reasons.filter(r => r.isActive).length && <p className="text-sm text-amber-600 mb-2">No reasons are set up yet. Ask Eptomart admin to add some.</p>}
            <div className="space-y-2 max-h-[50vh] overflow-y-auto">
              {reasons.filter(r => r.isActive).map(r => (
                <button key={r._id} type="button" onClick={() => pick(r._id)} className="w-full text-left px-3 py-2.5 rounded-xl border border-gray-200 text-sm font-semibold text-gray-800 active:bg-indigo-50">{r.text}</button>
              ))}
            </div>
            <button type="button" onClick={() => setAsk(null)} className="w-full mt-3 py-2 text-sm font-bold text-gray-500">Cancel</button>
          </div>
        </div>
      )}
    </div>
  );
}
