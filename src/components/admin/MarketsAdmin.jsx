// ============================================
// SUPER ADMIN — Wholesale markets: bird's-eye view, create, clone, status, owners, "open this market".
// ============================================
import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import api from '../../utils/api';
import { getAdminMarket, setAdminMarket } from '../../utils/market';

const inr = (n) => `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;
const STATUS = { draft: ['Draft', 'bg-gray-100 text-gray-600'], testing: ['Testing', 'bg-amber-100 text-amber-700'], live: ['Live', 'bg-green-100 text-green-700'], paused: ['Paused', 'bg-red-100 text-red-700'] };
const blank = { name: '', city: '', state: '', brandName: '', localName: '', tagline: 'Wholesale · Direct Delivery', heroImage: '', accent: '', cloneFrom: '', area: { pincodes: '', center: { lat: '', lng: '' }, radiusKm: 30 }, legal: { legalName: '', gstin: '', pan: '', address: '', pincode: '', invoicePrefix: '' } };

export default function MarketsAdmin({ onOpened }) {
  const [data, setData] = useState(null);
  const [form, setForm] = useState(null);       // null = closed, object = create/edit form
  const [editId, setEditId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [ownerPhone, setOwnerPhone] = useState({});
  const current = getAdminMarket();

  const load = () => api.get('/markets').then(({ data: d }) => setData(d)).catch(() => toast.error('Failed to load markets'));
  useEffect(() => { load(); }, []);

  const open = (m) => { setAdminMarket(m.isDefault ? null : m); toast.success(`Opening ${m.name}`); window.location.assign('/admin/koyambedu'); onOpened?.(); };
  const setStatus = async (m, status) => { try { await api.post(`/markets/${m._id}/status`, { status }); load(); } catch (e) { toast.error(e?.response?.data?.message || 'Failed'); } };
  const startEdit = (m) => { setEditId(m._id); setForm({ ...blank, ...m, cloneFrom: '', area: { pincodes: (m.area?.pincodes || []).join(', '), center: { lat: m.area?.center?.lat ?? '', lng: m.area?.center?.lng ?? '' }, radiusKm: m.area?.radiusKm || 30 }, legal: { ...blank.legal, ...(m.legal || {}) } }); };
  const set = (patch) => setForm(f => ({ ...f, ...patch }));
  const setArea = (patch) => setForm(f => ({ ...f, area: { ...f.area, ...patch } }));

  const uploadImage = async (file) => {
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData(); fd.append('image', file);
      const { data: d } = await api.post('/koyambedu/upload-image', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      set({ heroImage: d.url }); toast.success('Image uploaded');
    } catch { toast.error('Upload failed'); } finally { setUploading(false); }
  };
  const save = async () => {
    if (!form.name.trim() || !form.city.trim()) return toast.error('Enter the market name and city');
    setSaving(true);
    try {
      if (editId) await api.patch(`/markets/${editId}`, form); else await api.post('/markets', form);
      toast.success(editId ? 'Market saved' : 'Market created — it starts as a Draft'); setForm(null); setEditId(null); load();
    } catch (e) { toast.error(e?.response?.data?.message || 'Failed to save'); } finally { setSaving(false); }
  };
  const clone = async (m) => {
    const from = window.prompt ? null : null; void from;
    const src = data.markets.find(x => x.isDefault) || data.markets[0];
    if (!src || src._id === m._id) return toast.error('Pick another market to clone into');
    try { const { data: d } = await api.post(`/markets/${m._id}/clone`, { from: src._id }); toast.success(`Copied setup from ${src.name} (${Object.values(d.copied).reduce((a, b) => a + b, 0)} records)`); load(); }
    catch (e) { toast.error(e?.response?.data?.message || 'Clone failed'); }
  };
  const addOwner = async (m) => {
    try { await api.post(`/markets/${m._id}/owners`, { phone: ownerPhone[m._id] }); toast.success('Owner added'); setOwnerPhone(p => ({ ...p, [m._id]: '' })); load(); }
    catch (e) { toast.error(e?.response?.data?.message || 'Failed'); }
  };
  const removeOwner = async (m, u) => { try { await api.delete(`/markets/${m._id}/owners/${u._id}`); load(); } catch { toast.error('Failed'); } };

  if (!data) return <p className="text-sm text-gray-400 py-6 text-center">Loading markets…</p>;
  const ms = data.markets;
  const tot = ms.reduce((a, m) => ({ orders: a.orders + (m.stats?.ordersToday || 0), rev: a.rev + (m.stats?.revenueToday || 0), pend: a.pend + (m.stats?.pendingActions || 0) }), { orders: 0, rev: 0, pend: 0 });
  const inp = 'w-full border rounded-lg px-2.5 py-2 text-sm bg-white';
  const lab = 'block text-[10px] font-bold uppercase tracking-wide text-gray-400 mb-0.5';

  return (
    <div className="space-y-4">
      {!data.scoped && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 text-amber-900 text-xs p-3">
          <b>Markets are prepared but not switched on yet.</b> You can create and set up markets now. To separate data per market, set <code>MULTI_MARKET=on</code> on the backend host and redeploy (test on staging first). Until then everything keeps working as a single Koyambedu market.
        </div>
      )}
      {current && <div className="rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-900 text-xs p-3 flex items-center justify-between gap-2">You are viewing the admin of <b>{current.name}</b><button onClick={() => { setAdminMarket(null); window.location.reload(); }} className="px-3 py-1 rounded-lg bg-indigo-600 text-white font-bold">Back to Chennai</button></div>}

      {(() => {
        const ims = ms.map(m => m.stats?.impact).filter(Boolean);
        const sum = (k) => ims.reduce((a, i) => a + (Number(i[k]) || 0), 0);
        const r1 = (n) => Math.round(n * 10) / 10;
        const st = (k) => ms.reduce((a, m) => a + (Number(m.stats?.[k]) || 0), 0);
        const card = 'rounded-2xl border p-4';
        return (
          <>
            {ims.length > 0 && (
              <div className="rounded-3xl p-5 text-white" style={{ background: 'linear-gradient(135deg,#047857,#15803d 60%,#65a30d)' }}>
                <p className="text-[11px] font-bold tracking-[0.2em] uppercase text-green-100">All markets · our journey so far</p>
                <div className="grid grid-cols-2 gap-3 mt-2">
                  <div><p className="text-3xl font-black">{r1(sum('totalTonnes'))} <span className="text-base font-bold">tonnes</span></p><p className="text-xs text-green-100">of fresh veggies &amp; fruits delivered</p></div>
                  <div><p className="text-3xl font-black">{Math.round(sum('totalKm')).toLocaleString('en-IN')} <span className="text-base font-bold">km</span></p><p className="text-xs text-green-100">covered bringing it to doorsteps</p></div>
                </div>
                <div className="bg-white/15 rounded-2xl p-3 mt-3">
                  <p className="text-[10px] font-bold tracking-widest uppercase text-green-100">Total turnover so far</p>
                  <p className="text-3xl font-black">{inr(sum('turnover'))}</p>
                  <p className="text-xs text-green-100">This month: {inr(sum('monthTurnover'))} · {sum('paidOrders')} paid orders</p>
                </div>
                <div className="grid grid-cols-3 gap-2 mt-3 text-center">
                  {[['🥬 Vegetables', `${r1(sum('vegTonnes'))} t`], ['🍎 Fruits', `${r1(sum('fruitTonnes'))} t`], ['📦 Deliveries', sum('deliveries')]].map(([l, v]) => (
                    <div key={l} className="bg-white/15 rounded-xl py-2"><p className="text-[10px] text-green-100">{l}</p><p className="text-base font-black">{v}</p></div>
                  ))}
                </div>
              </div>
            )}
            <p className="font-black text-gray-800">Today&apos;s overview — all markets</p>
            <div className="grid grid-cols-2 gap-3">
              {[['Today orders', st('ordersToday'), 'bg-blue-50 border-blue-200'], ['Pending dispatch', st('pendingDispatch'), 'bg-yellow-50 border-yellow-200'],
                ['Delivered today', st('deliveredToday'), 'bg-green-50 border-green-200'], ['Today revenue', inr(st('revenueToday')), 'bg-purple-50 border-purple-200'],
                ['Open orders', st('pendingActions'), 'bg-orange-50 border-orange-200'], ['Sellers', st('sellers'), 'bg-gray-50 border-gray-200']].map(([l, v, c]) => (
                <div key={l} className={`${card} ${c}`}><p className="text-2xl font-black text-gray-900">{v}</p><p className="text-sm text-gray-500">{l}</p></div>
              ))}
            </div>
          </>
        );
      })()}

      <div className="flex justify-between items-center">
        <p className="font-black text-gray-800">{ms.length} market{ms.length === 1 ? '' : 's'}</p>
        <button onClick={() => { setEditId(null); setForm({ ...blank, cloneFrom: (ms.find(m => m.isDefault) || ms[0])?._id || '' }); }} className="px-4 py-2 rounded-xl bg-green-600 text-white text-sm font-bold">+ New market</button>
      </div>

      <div className="grid gap-3">
        {ms.map(m => {
          const [stLabel, stCls] = STATUS[m.status] || STATUS.draft;
          return (
            <div key={m._id} className="bg-white border rounded-2xl p-4">
              <div className="flex items-start gap-3">
                {m.heroImage ? <img src={m.heroImage} alt="" className="w-14 h-14 rounded-xl object-cover" /> : <span className="w-14 h-14 rounded-xl bg-emerald-100 flex items-center justify-center text-2xl">🥬</span>}
                <div className="flex-1 min-w-0">
                  <p className="font-black text-gray-900">{m.name} {m.isDefault && <span className="text-[10px] font-bold text-gray-400">· default</span>}</p>
                  <p className="text-xs text-gray-500">{m.brandName} · {m.city}{m.state ? `, ${m.state}` : ''}</p>
                </div>
                <span className={`text-[11px] font-bold px-2 py-1 rounded-full ${stCls}`}>{stLabel}</span>
              </div>
              {m.stats && (
                <div className="grid grid-cols-4 gap-2 mt-3 text-center">
                  {[['Orders today', m.stats.ordersToday], ['Revenue', inr(m.stats.revenueToday)], ['Open orders', m.stats.pendingActions], ['Sellers', m.stats.sellers]].map(([l, v]) => (
                    <div key={l} className="bg-gray-50 rounded-xl py-2"><p className="text-sm font-black text-gray-900">{v}</p><p className="text-[10px] text-gray-400">{l}</p></div>
                  ))}
                </div>
              )}
              {m.stats?.staleOpen > 0 && <p className="text-[11px] text-amber-700 bg-amber-50 rounded-lg px-2 py-1 mt-2">{m.stats.staleOpen} open order{m.stats.staleOpen === 1 ? ' is' : 's are'} older than 2 days — check Orders.</p>}
              <div className="flex flex-wrap items-center gap-2 mt-3">
                <button onClick={() => open(m)} className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-bold">Open this market</button>
                <button onClick={() => startEdit(m)} className="px-3 py-1.5 rounded-lg border text-xs font-bold text-gray-700">Edit</button>
                {!m.isDefault && <button onClick={() => clone(m)} className="px-3 py-1.5 rounded-lg border text-xs font-bold text-gray-700" title="Copy categories, slots and settings from the default market">Copy setup from Chennai</button>}
                {!m.isDefault && (
                  <select value={m.status} onChange={e => setStatus(m, e.target.value)} className="border rounded-lg px-2 py-1.5 text-xs bg-white ml-auto">
                    {Object.entries(STATUS).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}
                  </select>
                )}
              </div>
              <div className="mt-3 pt-3 border-t">
                <p className="text-[11px] font-bold text-gray-500 mb-1">Market owners</p>
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {m.owners?.length ? m.owners.map(u => (
                    <span key={u._id} className="inline-flex items-center gap-1 text-xs bg-gray-100 rounded-full px-2.5 py-1">{u.name || u.phone}
                      <button onClick={() => removeOwner(m, u)} className="text-gray-400 hover:text-red-500" aria-label="Remove">×</button></span>
                  )) : <span className="text-xs text-gray-400">{m.isDefault ? 'Existing Koyambedu admins' : 'No owner yet'}</span>}
                </div>
                <div className="flex gap-2">
                  <input value={ownerPhone[m._id] || ''} onChange={e => setOwnerPhone(p => ({ ...p, [m._id]: e.target.value.replace(/\D/g, '').slice(0, 10) }))} placeholder="Owner mobile number" inputMode="numeric" className="flex-1 border rounded-lg px-2.5 py-1.5 text-sm" />
                  <button onClick={() => addOwner(m)} disabled={(ownerPhone[m._id] || '').length !== 10} className="px-3 py-1.5 rounded-lg bg-gray-800 text-white text-xs font-bold disabled:opacity-40">Add owner</button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {form && (
        <div className="fixed inset-0 z-[9995] bg-black/50 flex items-end sm:items-center justify-center" onClick={() => setForm(null)}>
          <div className="bg-white w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl p-5 max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
            <p className="text-lg font-black mb-3">{editId ? 'Edit market' : 'New wholesale market'}</p>
            <div className="grid grid-cols-2 gap-2">
              <label className="col-span-2"><span className={lab}>Market name</span><input className={inp} value={form.name} onChange={e => set({ name: e.target.value })} placeholder="Bengaluru – KR Market" /></label>
              <label><span className={lab}>City</span><input className={inp} value={form.city} onChange={e => set({ city: e.target.value })} placeholder="Bengaluru" /></label>
              <label><span className={lab}>State</span><input className={inp} value={form.state} onChange={e => set({ state: e.target.value })} /></label>
              <label><span className={lab}>Title shown to customers</span><input className={inp} value={form.brandName} onChange={e => set({ brandName: e.target.value })} placeholder="KR Market Daily" /></label>
              <label><span className={lab}>Local-language name</span><input className={inp} value={form.localName} onChange={e => set({ localName: e.target.value })} /></label>
              <label className="col-span-2"><span className={lab}>Tagline</span><input className={inp} value={form.tagline} onChange={e => set({ tagline: e.target.value })} /></label>
              <div className="col-span-2">
                <span className={lab}>Title image (square, shown on the home page)</span>
                <div className="flex items-center gap-3">
                  {form.heroImage && <img src={form.heroImage} alt="" className="w-16 h-16 rounded-xl object-cover" />}
                  <label className="px-3 py-2 rounded-lg border text-xs font-bold cursor-pointer">{uploading ? 'Uploading…' : form.heroImage ? 'Change image' : 'Upload image'}
                    <input type="file" accept="image/*" className="hidden" disabled={uploading} onChange={e => uploadImage(e.target.files?.[0])} /></label>
                  <p className="text-[11px] text-gray-400">No image? A clean tile with the city name is used.</p>
                </div>
              </div>
              <p className="col-span-2 text-xs font-black text-gray-700 mt-2">Where this market delivers</p>
              <label className="col-span-2"><span className={lab}>Pincodes (comma separated)</span><input className={inp} value={form.area.pincodes} onChange={e => setArea({ pincodes: e.target.value })} placeholder="560002, 560004" /></label>
              <label><span className={lab}>Centre latitude</span><input className={inp} value={form.area.center.lat} onChange={e => setArea({ center: { ...form.area.center, lat: e.target.value } })} inputMode="decimal" /></label>
              <label><span className={lab}>Centre longitude</span><input className={inp} value={form.area.center.lng} onChange={e => setArea({ center: { ...form.area.center, lng: e.target.value } })} inputMode="decimal" /></label>
              <label><span className={lab}>Radius (km)</span><input className={inp} value={form.area.radiusKm} onChange={e => setArea({ radiusKm: e.target.value })} inputMode="decimal" /></label>
              <p className="col-span-2 text-xs font-black text-gray-700 mt-2">Legal entity (own GST &amp; invoices)</p>
              <label className="col-span-2"><span className={lab}>Legal name</span><input className={inp} value={form.legal.legalName} onChange={e => set({ legal: { ...form.legal, legalName: e.target.value } })} /></label>
              <label><span className={lab}>GSTIN</span><input className={inp} value={form.legal.gstin} onChange={e => set({ legal: { ...form.legal, gstin: e.target.value.toUpperCase() } })} /></label>
              <label><span className={lab}>Invoice prefix</span><input className={inp} value={form.legal.invoicePrefix} onChange={e => set({ legal: { ...form.legal, invoicePrefix: e.target.value.toUpperCase() } })} /></label>
              <label className="col-span-2"><span className={lab}>Address</span><input className={inp} value={form.legal.address} onChange={e => set({ legal: { ...form.legal, address: e.target.value } })} /></label>
              {!editId && (
                <label className="col-span-2"><span className={lab}>Start from</span>
                  <select className={inp} value={form.cloneFrom} onChange={e => set({ cloneFrom: e.target.value })}>
                    <option value="">Empty market</option>
                    {ms.map(m => <option key={m._id} value={m._id}>Copy setup of {m.name}</option>)}
                  </select></label>
              )}
            </div>
            <div className="flex gap-2 mt-4">
              <button onClick={() => setForm(null)} className="flex-1 border rounded-xl py-2.5 text-sm font-bold text-gray-600">Cancel</button>
              <button onClick={save} disabled={saving} className="flex-1 rounded-xl py-2.5 text-sm font-black text-white bg-green-600 disabled:opacity-50">{saving ? 'Saving…' : 'Save'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
