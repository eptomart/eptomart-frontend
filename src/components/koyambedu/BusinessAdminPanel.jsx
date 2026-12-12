// Admin → Koyambedu → Business: master switch, enquiries (with "add to list"), and the business customer list
// with per-customer special discount and Pay-on-Delivery.
import { useEffect, useState, useCallback } from 'react';
import toast from 'react-hot-toast';
import api from '../../utils/api';

const inp = 'border border-gray-200 rounded-lg px-2.5 py-1.5 text-sm w-full bg-white';
const STATUS = { new: 'bg-red-100 text-red-700', contacted: 'bg-amber-100 text-amber-700', approved: 'bg-green-100 text-green-700', rejected: 'bg-gray-100 text-gray-500' };

function RulesEditor({ value, onChange }) {
  const v = value; const set = (k, val) => onChange({ ...v, [k]: val });
  return (
    <div className="grid gap-2">
      <div className="grid grid-cols-3 gap-2">
        <label className="text-[11px] font-semibold text-gray-500">Discount
          <select className={inp} value={v.discountType} onChange={e => set('discountType', e.target.value)}><option value="none">None</option><option value="percent">% off</option><option value="flat">Flat ₹ off</option></select></label>
        <label className="text-[11px] font-semibold text-gray-500">{v.discountType === 'percent' ? 'Percent' : 'Amount ₹'}
          <input className={inp} type="number" min="0" disabled={v.discountType === 'none'} value={v.discountValue} onChange={e => set('discountValue', e.target.value)} /></label>
        <label className="text-[11px] font-semibold text-gray-500">Max ₹ off (% only)
          <input className={inp} type="number" min="0" disabled={v.discountType !== 'percent'} placeholder="no cap" value={v.maxDiscount || ''} onChange={e => set('maxDiscount', e.target.value)} /></label>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <label className="text-[11px] font-semibold text-gray-500">Discount from order value ₹
          <input className={inp} type="number" min="0" value={v.minOrderValue || ''} placeholder="any" onChange={e => set('minOrderValue', e.target.value)} /></label>
        <label className="text-[11px] font-semibold text-gray-500">Pay-on-delivery limit ₹ / order
          <input className={inp} type="number" min="0" disabled={!v.payOnDelivery} placeholder="no limit" value={v.podMaxOrderValue || ''} onChange={e => set('podMaxOrderValue', e.target.value)} /></label>
      </div>
      <label className="flex items-center gap-2 text-sm font-semibold text-gray-700">
        <input type="checkbox" checked={!!v.payOnDelivery} onChange={e => set('payOnDelivery', e.target.checked)} /> 🚚 Allow Pay on Delivery
      </label>
      <input className={inp} placeholder="Internal notes" value={v.notes || ''} onChange={e => set('notes', e.target.value)} />
    </div>
  );
}
const rulesOf = (c) => ({ discountType: c.discountType || 'none', discountValue: c.discountValue || 0, maxDiscount: c.maxDiscount || 0, minOrderValue: c.minOrderValue || 0, payOnDelivery: !!c.payOnDelivery, podMaxOrderValue: c.podMaxOrderValue || 0, notes: c.notes || '' });
const summary = (c) => [c.discountType === 'percent' ? `${c.discountValue}% off${c.maxDiscount ? ` (max ₹${c.maxDiscount})` : ''}` : c.discountType === 'flat' ? `₹${c.discountValue} off` : 'No discount',
  c.payOnDelivery ? `Pay on delivery${c.podMaxOrderValue ? ` ≤ ₹${c.podMaxOrderValue}` : ''}` : 'Online payment only'].join(' · ');

export default function BusinessAdminPanel({ isSuperAdmin }) {
  const [cfg, setCfg] = useState(null); const [leads, setLeads] = useState([]); const [custs, setCusts] = useState([]);
  const [view, setView] = useState('leads'); const [adding, setAdding] = useState(null); const [editing, setEditing] = useState(null);
  const [manual, setManual] = useState({ phone: '', name: '', businessName: '' });

  const load = useCallback(async () => {
    try {
      const [c, l, u] = await Promise.all([api.get('/koyambedu/admin/business/config'), api.get('/koyambedu/admin/business/leads'), api.get('/koyambedu/admin/business/customers')]);
      setCfg(c.data.config); setLeads(l.data.leads || []); setCusts(u.data.customers || []);
    } catch { toast.error('Could not load business programme'); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const saveCfg = async (patch) => {
    try { const { data } = await api.put('/koyambedu/admin/business/config', patch); setCfg(data.config); toast.success('Saved'); }
    catch (e) { toast.error(e?.response?.data?.message || 'Only a super admin can change this'); }
  };
  const act = async (fn, ok) => { try { await fn(); if (ok) toast.success(ok); load(); } catch (e) { toast.error(e?.response?.data?.message || 'Failed'); } };
  const newCount = leads.filter(l => l.status === 'new').length;
  if (!cfg) return <p className="text-sm text-gray-400 p-4">Loading…</p>;

  return (
    <div className="grid gap-4">
      <div className="bg-white rounded-2xl p-4 border">
        <div className="flex items-center justify-between gap-3">
          <div><p className="font-extrabold text-gray-800">🏢 Registered business programme</p>
            <p className="text-xs text-gray-500">Master switch. OFF = banner, enquiry form, business discounts and Pay on Delivery are all disabled for everyone.</p></div>
          <button disabled={!isSuperAdmin} onClick={() => saveCfg({ enabled: !cfg.enabled })}
            className={`shrink-0 px-4 py-2 rounded-full text-sm font-extrabold ${cfg.enabled ? 'bg-green-600 text-white' : 'bg-gray-200 text-gray-600'} disabled:opacity-50`}>{cfg.enabled ? 'ON' : 'OFF'}</button>
        </div>
        {isSuperAdmin && (
          <div className="mt-3">
            <p className="text-[11px] font-semibold text-gray-500 mb-1.5">Banner style on the home screens</p>
            <div className="flex flex-wrap gap-1.5">
              {[['hero', 'Hero card'], ['strip', 'Slim strip'], ['tile', 'Home tile'], ['carousel', 'Sliding promo'], ['floating', 'Floating button']].map(([k, l]) => (
                <button key={k} onClick={() => saveCfg({ bannerStyle: k })}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border ${(cfg.bannerStyle || 'hero') === k ? 'bg-green-700 text-white border-green-700' : 'bg-white text-gray-600'}`}>{l}</button>))}
            </div>
          </div>
        )}
        {isSuperAdmin && (
          <div className="grid sm:grid-cols-2 gap-2 mt-3">
            <input className={inp} maxLength={80} defaultValue={cfg.bannerTitle} onBlur={e => e.target.value !== cfg.bannerTitle && saveCfg({ bannerTitle: e.target.value })} placeholder="Banner title" />
            <input className={inp} maxLength={160} defaultValue={cfg.bannerText} onBlur={e => e.target.value !== cfg.bannerText && saveCfg({ bannerText: e.target.value })} placeholder="Banner text" />
          </div>
        )}
      </div>

      <div className="flex gap-2">
        {[['leads', `Enquiries${newCount ? ` (${newCount} new)` : ''}`], ['customers', `Business customers (${custs.length})`]].map(([k, l]) => (
          <button key={k} onClick={() => setView(k)} className={`px-3 py-1.5 rounded-xl text-xs font-bold ${view === k ? 'bg-green-700 text-white' : 'bg-white border text-gray-600'}`}>{l}</button>))}
      </div>

      {view === 'leads' && (
        <div className="grid gap-2">
          {leads.length === 0 && <p className="text-sm text-gray-400 p-4 bg-white rounded-2xl border">No enquiries yet.</p>}
          {leads.map(l => (
            <div key={l._id} className="bg-white rounded-2xl p-3.5 border">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0"><p className="font-bold text-gray-800 text-sm">{l.businessName} <span className="font-normal text-gray-400">· {l.businessType}</span></p>
                  <p className="text-xs text-gray-600">{l.contactName} · <a className="text-blue-600" href={`tel:${l.phone}`}>{l.phone}</a>{l.email ? ` · ${l.email}` : ''}</p>
                  <p className="text-[11px] text-gray-400">{[l.city, l.gstin && `GSTIN ${l.gstin}`, l.monthlyVolume && `~${l.monthlyVolume}/mo`].filter(Boolean).join(' · ')} · {new Date(l.createdAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</p>
                  {l.message && <p className="text-xs text-gray-600 mt-1">“{l.message}”</p>}</div>
                <span className={`shrink-0 text-[10px] font-black uppercase px-2 py-0.5 rounded-full ${STATUS[l.status]}`}>{l.status}</span>
              </div>
              <div className="flex flex-wrap gap-2 mt-2">
                {l.status !== 'approved' && <button onClick={() => setAdding({ lead: l, rules: rulesOf({}) })} className="px-3 py-1.5 rounded-lg bg-green-600 text-white text-xs font-bold">＋ Add to business list</button>}
                {l.status === 'new' && <button onClick={() => act(() => api.patch(`/koyambedu/admin/business/leads/${l._id}`, { status: 'contacted' }))} className="px-3 py-1.5 rounded-lg border text-xs font-bold text-amber-700">Mark contacted</button>}
                {l.status !== 'rejected' && l.status !== 'approved' && <button onClick={() => act(() => api.patch(`/koyambedu/admin/business/leads/${l._id}`, { status: 'rejected' }))} className="px-3 py-1.5 rounded-lg border text-xs font-bold text-gray-500">Reject</button>}
              </div>
            </div>
          ))}
        </div>
      )}

      {view === 'customers' && (
        <div className="grid gap-2">
          <div className="bg-white rounded-2xl p-3.5 border grid sm:grid-cols-4 gap-2 items-end">
            <input className={inp} placeholder="Phone (10 digits)" inputMode="tel" value={manual.phone} onChange={e => setManual(m => ({ ...m, phone: e.target.value }))} />
            <input className={inp} placeholder="Contact name" value={manual.name} onChange={e => setManual(m => ({ ...m, name: e.target.value }))} />
            <input className={inp} placeholder="Business name" value={manual.businessName} onChange={e => setManual(m => ({ ...m, businessName: e.target.value }))} />
            <button onClick={() => manual.phone.replace(/\D/g, '').length >= 10 ? setAdding({ lead: null, manual, rules: rulesOf({}) }) : toast.error('Enter a valid phone number')} className="px-3 py-2 rounded-lg bg-green-600 text-white text-xs font-bold">＋ Add customer</button>
          </div>
          {custs.length === 0 && <p className="text-sm text-gray-400 p-4 bg-white rounded-2xl border">No business customers yet — add one from an enquiry or by phone.</p>}
          {custs.map(c => (
            <div key={c._id} className={`bg-white rounded-2xl p-3.5 border ${c.isActive ? '' : 'opacity-60'}`}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0"><p className="font-bold text-gray-800 text-sm">{c.businessName || c.name || c.phone}</p>
                  <p className="text-xs text-gray-600">{c.name} · {c.phone} {c.hasAccount ? '' : <span className="text-amber-600 font-semibold">· no account yet</span>}</p>
                  <p className="text-xs font-semibold text-green-700 mt-0.5">{summary(c)}</p>{c.notes && <p className="text-[11px] text-gray-400">{c.notes}</p>}</div>
                <button onClick={() => act(() => api.patch(`/koyambedu/admin/business/customers/${c._id}`, { isActive: !c.isActive }))} className={`shrink-0 text-[10px] font-black px-2 py-1 rounded-full ${c.isActive ? 'bg-green-100 text-green-700' : 'bg-gray-200 text-gray-500'}`}>{c.isActive ? 'ACTIVE' : 'PAUSED'}</button>
              </div>
              <div className="flex gap-2 mt-2">
                <button onClick={() => setEditing({ id: c._id, rules: rulesOf(c) })} className="px-3 py-1.5 rounded-lg border text-xs font-bold text-indigo-600">Edit offer / POD</button>
                <button onClick={() => window.confirm('Remove this customer from the business list?') && act(() => api.delete(`/koyambedu/admin/business/customers/${c._id}`), 'Removed')} className="px-3 py-1.5 rounded-lg border text-xs font-bold text-red-600">Remove</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {(adding || editing) && (
        <div className="fixed inset-0 z-[9990] bg-black/50 flex items-end sm:items-center justify-center" onClick={() => { setAdding(null); setEditing(null); }}>
          <div className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl p-5 max-h-[92vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
            <p className="font-extrabold text-gray-800 mb-1">{adding ? `Add ${adding.lead?.businessName || adding.manual.businessName || adding.manual.phone} to business list` : 'Edit special offer'}</p>
            <p className="text-[11px] text-gray-400 mb-3">Matched to the customer’s account by phone number. Applies only while the master switch is ON.</p>
            <RulesEditor value={(adding || editing).rules} onChange={(r) => (adding ? setAdding(a => ({ ...a, rules: r })) : setEditing(x => ({ ...x, rules: r })))} />
            <div className="flex gap-2 mt-4">
              <button onClick={() => { setAdding(null); setEditing(null); }} className="flex-1 py-2 rounded-xl border text-sm font-bold text-gray-500">Cancel</button>
              <button onClick={() => act(async () => {
                if (adding) await api.post('/koyambedu/admin/business/customers', { ...adding.rules, ...(adding.lead ? { leadId: adding.lead._id } : adding.manual) });
                else await api.patch(`/koyambedu/admin/business/customers/${editing.id}`, editing.rules);
                setAdding(null); setEditing(null); if (adding && !adding.lead) setManual({ phone: '', name: '', businessName: '' });
              }, 'Saved')} className="flex-1 py-2 rounded-xl bg-green-600 text-white text-sm font-bold">Save</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
