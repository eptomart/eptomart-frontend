// Koyambedu Daily — Delivery Hubs (Super Admin)
// Delivery distance/charge is measured from the NEAREST active hub. Hubs can be
// mapped from Express stores (coordinates follow the store) or added as custom pins.
import { useEffect, useState } from 'react';
import api from '../../../utils/api';
import toast from 'react-hot-toast';

export default function HubsTab() {
  const [hubs, setHubs] = useState([]);
  const [stores, setStores] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [maxKm, setMaxKm] = useState('');
  const [tq, setTq] = useState(''); const [tres, setTres] = useState(null); const [tbusy, setTbusy] = useState(false);
  const testAddress = async () => {
    const m = tq.match(/(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)/);
    if (!m) return toast.error('Paste coordinates like 13.07, 80.21 or a Google Maps link');
    setTbusy(true);
    try { const { data } = await api.get('/koyambedu/admin/hubs/explain', { params: { lat: m[1], lng: m[2] } }); setTres(data); }
    catch (e) { toast.error(e?.response?.data?.message || 'Could not check'); } finally { setTbusy(false); }
  };
  const [custom, setCustom] = useState({ name: '', lat: '', lng: '' });

  useEffect(() => {
    api.get('/koyambedu/admin/hubs')
      .then(({ data }) => { setHubs(data.hubs || []); setMaxKm(data.maxDeliveryKm ? String(data.maxDeliveryKm) : ''); setStores(data.expressStores || []); })
      .catch(() => toast.error('Failed to load hubs'))
      .finally(() => setLoading(false));
  }, []);

  const hubForStore = (id) => hubs.find(h => String(h.expressStore) === String(id));
  const addStoreHub = (s) => setHubs(h => [...h, { name: '', lat: s.lat, lng: s.lng, expressStore: s._id, isActive: true }]);
  const storeName = (h) => stores.find(s => String(s._id) === String(h.expressStore))?.name || '';
  const needsName = (h) => !h.name.trim() && !h.expressStore; // Express-mapped hubs fall back to the shop name
  const rename = (i, name) => setHubs(h => h.map((x, k) => k === i ? { ...x, name } : x));
  const remove = (i) => setHubs(h => h.filter((_, k) => k !== i));
  // Delivery tiers per hub: rows of { upToKm, charge }; ranges are derived from the previous row
  const setTiers = (i, fn) => setHubs(list => list.map((x, k) => k === i ? { ...x, deliveryTiers: fn(x.deliveryTiers || []) } : x));
  const addTier = (i) => setTiers(i, t => { const last = Math.max(0, ...t.map(r => Number(r.upToKm) || 0)); return [...t, { upToKm: last + 5, charge: '' }]; });
  const editTier = (i, j, k, v) => setTiers(i, t => t.map((r, n) => n === j ? { ...r, [k]: v } : r));
  const removeTier = (i, j) => setTiers(i, t => t.filter((_, n) => n !== j));
  const sampleTiers = (i) => setTiers(i, () => [{ upToKm: 5, charge: 0 }, { upToKm: 10, charge: 60 }, { upToKm: 20, charge: 120 }]);
  const rangeLabel = (tiers, j) => { const from = j === 0 ? 0 : Number(tiers[j - 1].upToKm) || 0; return `${from}–${Number(tiers[j].upToKm) || '?'} km`; };
  const toggle = (i) => {
    if (!hubs[i].isActive && needsName(hubs[i])) return toast.error('Give this hub a name before turning it on');
    setHubs(h => h.map((x, k) => k === i ? { ...x, isActive: !x.isActive } : x));
  };

  const useMyLocation = () => {
    if (!navigator.geolocation) return toast.error('Location not available');
    navigator.geolocation.getCurrentPosition(
      p => setCustom(c => ({ ...c, lat: p.coords.latitude.toFixed(6), lng: p.coords.longitude.toFixed(6) })),
      () => toast.error('Could not get location'), { enableHighAccuracy: true, timeout: 10000 });
  };
  // Accepts "13.07, 80.21" or a Google Maps link containing @lat,lng or q=lat,lng
  const parseCoords = (txt) => {
    const m = txt.match(/(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)/);
    if (m) setCustom(c => ({ ...c, lat: m[1], lng: m[2] }));
  };
  const addCustom = () => {
    const lat = Number(custom.lat), lng = Number(custom.lng);
    if (!custom.name.trim() || !Number.isFinite(lat) || !Number.isFinite(lng)) return toast.error('Enter a name, latitude and longitude');
    setHubs(h => [...h, { name: custom.name.trim(), lat, lng, expressStore: null, isActive: true }]);
    setCustom({ name: '', lat: '', lng: '' });
  };

  const save = async () => {
    const bad = hubs.find(h => h.isActive && needsName(h));
    if (bad) return toast.error('Custom hubs need a name — customers see it at checkout');
    setSaving(true);
    try {
      const { data } = await api.put('/koyambedu/admin/hubs', { hubs, maxDeliveryKm: maxKm === '' ? 0 : Number(maxKm) });
      setHubs(data.hubs.map(h => ({ _id: h._id, name: h.name, lat: h.lat, lng: h.lng, expressStore: h.expressStore, isActive: h.isActive, freeDeliveryKm: h.freeDeliveryKm, freePlatformKm: h.freePlatformKm, deliveryTiers: h.deliveryTiers || [] })));
      toast.success('Hubs saved — new orders measure distance from the nearest active hub');
    } catch (e) { toast.error(e?.response?.data?.message || 'Save failed'); }
    finally { setSaving(false); }
  };

  if (loading) return <p className="text-sm text-gray-400">Loading…</p>;
  const activeCount = hubs.filter(h => h.isActive).length;

  return (
    <div className="space-y-5 max-w-3xl">
      <div>
        <h2 className="text-lg font-black text-gray-900">📍 Delivery Hubs</h2>
        <p className="text-sm text-gray-500">Delivery distance and charge are measured from the <b>nearest active hub</b>. The name you give each hub is shown to customers ("Delivery charges from nearest hub: <i>name</i>").
          {activeCount === 0 && ' No active hub yet — distance is currently measured from Koyambedu market.'}</p>
      </div>

      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3">
        <label className="text-sm font-black text-amber-900">Maximum delivery distance (km)
          <input type="number" inputMode="decimal" min="0" value={maxKm} onChange={e => setMaxKm(e.target.value)} placeholder="blank = no limit"
            className="w-full mt-1 border border-amber-300 rounded-lg px-3 py-2 text-base sm:text-sm font-normal bg-white" />
        </label>
        <p className="text-[11px] text-amber-800 mt-1">Customers farther than this from their nearest active hub cannot place an order. “Free delivery within” defaults to 30 km when left blank.</p>
      </div>

      <div className="rounded-2xl border border-indigo-200 bg-indigo-50/60 p-3 space-y-2">
        <p className="text-sm font-black text-indigo-900">🔎 Test an address — why is delivery free / charged?</p>
        <div className="flex gap-2">
          <input value={tq} onChange={e => setTq(e.target.value)} placeholder="Paste the customer's pin: 13.07, 80.21 or a Google Maps link" className="flex-1 min-w-0 border border-indigo-200 rounded-lg px-3 py-2 text-base sm:text-sm bg-white" />
          <button onClick={testAddress} disabled={tbusy} className="px-4 rounded-lg bg-indigo-600 text-white text-xs font-bold disabled:opacity-50">{tbusy ? '…' : 'Check'}</button>
        </div>
        {tres && (
          <div className="bg-white rounded-xl p-3 text-xs space-y-1.5">
            <p><b>{tres.distanceKm} km</b> from nearest hub <b>{tres.hubName}</b> · hub free-delivery limit: <b>{tres.hubFreeDeliveryKm ?? 'blank (uses offer default ' + (tres.offerDefaultKm || 30) + ' km)'}</b></p>
            <p>Charge for a light order: <b>₹{tres.lightOrderCharge}</b> · normal order: <b>₹{tres.normalOrderCharge}</b></p>
            {tres.reasons.map((r, i) => <p key={i} className="text-gray-600">• {r}</p>)}
            <p className="text-gray-400">All hubs: {tres.allHubs.map(h => `${h.name}${h.active ? '' : ' (off)'} – free ${h.freeDeliveryKm ?? 'blank'}`).join(' · ')}</p>
          </div>
        )}
      </div>

      <div className="rounded-2xl border border-gray-200 bg-white divide-y">
        {hubs.length === 0 && <p className="p-4 text-sm text-gray-400">No hubs added.</p>}
        {hubs.map((h, i) => (
          <div key={i} className="p-3 flex items-center gap-3">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <input value={h.name} onChange={e => rename(i, e.target.value)} placeholder={h.expressStore ? `Shop name: ${storeName(h)} (leave blank to use)` : 'Hub name shown to customers'}
                  className={`flex-1 min-w-0 border rounded-lg px-2 py-1 text-sm font-bold ${needsName(h) ? 'border-red-400 bg-red-50' : 'border-gray-300'}`} />
                <span className={`shrink-0 text-[10px] font-black px-1.5 py-0.5 rounded-full ${h.expressStore ? 'bg-indigo-100 text-indigo-700' : 'bg-gray-100 text-gray-600'}`}>{h.expressStore ? 'Express store' : 'Custom'}</span>
              </div>
              <p className="text-[11px] text-indigo-700 font-semibold mt-0.5">
                Customers see: “{h.name.trim() || storeName(h) || '— name needed —'}”
                {h.expressStore && storeName(h) && h.name.trim() !== storeName(h) && <span className="text-gray-400 font-normal"> · retail shop: {storeName(h)}</span>}
              </p>
              <p className="text-[11px] text-gray-400">{Number(h.lat).toFixed(5)}, {Number(h.lng).toFixed(5)}</p>
              <div className="grid grid-cols-2 gap-2 mt-1.5">
                {[['freeDeliveryKm', 'Free delivery within (km)'], ['freePlatformKm', 'Free platform fee within (km)']].map(([k, label]) => (
                  <label key={k} className="text-[10px] text-gray-500">{label}
                    <input type="number" inputMode="decimal" min="0" placeholder="default"
                      value={h[k] ?? ''}
                      onChange={e => setHubs(list => list.map((x, j) => j === i ? { ...x, [k]: e.target.value === '' ? null : Number(e.target.value) } : x))}
                      className="w-full mt-0.5 border border-gray-300 rounded-lg px-2 py-1 text-base sm:text-xs" />
                  </label>
                ))}
              </div>
              <div className="mt-2 rounded-xl border border-gray-200 bg-gray-50 p-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-black text-gray-700">Delivery charge by distance from this hub</p>
                  <div className="flex gap-1.5">
                    {!(h.deliveryTiers || []).length && <button type="button" onClick={() => sampleTiers(i)} className="text-[10px] font-bold px-2 py-1 rounded-md border bg-white text-gray-600">Use example</button>}
                    <button type="button" onClick={() => addTier(i)} className="text-[10px] font-bold px-2 py-1 rounded-md bg-gray-900 text-white">+ Add tier</button>
                  </div>
                </div>
                {!(h.deliveryTiers || []).length
                  ? <p className="text-[11px] text-gray-400 mt-1">No tiers — the standard delivery charges apply. Add tiers to set your own (e.g. 0–5 km free, 5–10 km ₹60).</p>
                  : (() => {
                    const tiers = h.deliveryTiers;  // order kept while typing; the server sorts on save
                    return (
                    <div className="mt-1.5 space-y-1.5">
                      {tiers.map((t, j) => (
                        <div key={j} className="flex items-center gap-2">
                          <span className="w-24 shrink-0 text-[11px] font-bold text-indigo-700">{rangeLabel(tiers, j)}</span>
                          <label className="flex-1 text-[10px] text-gray-500">Up to (km)
                            <input type="number" inputMode="decimal" min="0" value={t.upToKm ?? ''} onChange={e => editTier(i, j, 'upToKm', e.target.value)} className="w-full mt-0.5 border border-gray-300 rounded-lg px-2 py-1 text-base sm:text-xs" /></label>
                          <label className="flex-1 text-[10px] text-gray-500">Charge (₹, 0 = free)
                            <input type="number" inputMode="decimal" min="0" value={t.charge ?? ''} onChange={e => editTier(i, j, 'charge', e.target.value)} className="w-full mt-0.5 border border-gray-300 rounded-lg px-2 py-1 text-base sm:text-xs" /></label>
                          <button type="button" onClick={() => removeTier(i, j)} className="text-xs text-red-500 font-bold px-1 mt-3">✕</button>
                        </div>
                      ))}
                      <p className="text-[10px] text-gray-400">Beyond {Number(tiers[tiers.length - 1].upToKm) || 0} km the standard charges apply.</p>
                    </div>);
                  })()}
              </div>
            </div>
            <button onClick={() => toggle(i)} className={`text-xs font-bold px-3 py-1.5 rounded-lg ${h.isActive ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>{h.isActive ? 'Active' : 'Off'}</button>
            <button onClick={() => remove(i)} className="text-xs font-bold px-3 py-1.5 rounded-lg bg-red-50 text-red-600">Remove</button>
          </div>
        ))}
      </div>

      <div className="rounded-2xl border border-indigo-100 bg-indigo-50/50 p-3">
        <p className="text-sm font-black text-indigo-900 mb-2">Map from an Express store <span className="font-normal text-indigo-700">(add a name above, or leave blank to use the shop name)</span></p>
        <div className="space-y-1.5 max-h-56 overflow-y-auto">
          {stores.map(s => (
            <div key={s._id} className="flex items-center gap-2 bg-white rounded-lg px-3 py-2">
              <p className="flex-1 min-w-0 text-sm font-bold text-gray-800 truncate">{s.name}{s.city ? <span className="text-gray-400 font-normal"> · {s.city}</span> : null}</p>
              {hubForStore(s._id)
                ? <span className="text-xs font-bold text-green-600">✓ Hub</span>
                : <button onClick={() => addStoreHub(s)} className="text-xs font-bold px-3 py-1 rounded-lg bg-indigo-600 text-white">Add as hub</button>}
            </div>
          ))}
          {stores.length === 0 && <p className="text-sm text-gray-400">No Express stores found.</p>}
        </div>
      </div>

      <div className="rounded-2xl border border-gray-200 bg-white p-3 space-y-2">
        <p className="text-sm font-black text-gray-900">Or add a custom hub</p>
        <input value={custom.name} onChange={e => setCustom(c => ({ ...c, name: e.target.value }))} placeholder="Hub name (e.g. Tambaram warehouse)" className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm" />
        <input onChange={e => parseCoords(e.target.value)} placeholder="Paste coordinates or a Google Maps link (optional)" className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm" />
        <div className="flex gap-2">
          <input value={custom.lat} onChange={e => setCustom(c => ({ ...c, lat: e.target.value }))} placeholder="Latitude" className="flex-1 min-w-0 border border-gray-300 rounded-lg px-3 py-2 text-sm" />
          <input value={custom.lng} onChange={e => setCustom(c => ({ ...c, lng: e.target.value }))} placeholder="Longitude" className="flex-1 min-w-0 border border-gray-300 rounded-lg px-3 py-2 text-sm" />
        </div>
        <div className="flex gap-2">
          <button onClick={useMyLocation} className="text-xs font-bold px-3 py-2 rounded-lg border border-gray-300 text-gray-600">📍 Use my current location</button>
          <button onClick={addCustom} className="text-xs font-bold px-3 py-2 rounded-lg bg-gray-900 text-white">Add hub</button>
        </div>
      </div>

      <button onClick={save} disabled={saving} className="w-full sm:w-auto text-sm font-black px-6 py-3 rounded-xl bg-green-600 text-white disabled:opacity-50">{saving ? 'Saving…' : 'Save hubs'}</button>
    </div>
  );
}
