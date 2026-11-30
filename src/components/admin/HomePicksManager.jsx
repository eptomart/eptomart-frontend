// Super admin (Dev Settings): manage the home page "Top picks today" strip.
// Master switch, title, add Koyambedu / Express items from one search, reorder, schedule, remove.
import { useEffect, useState, useCallback } from 'react';
import toast from 'react-hot-toast';
import api from '../../utils/api';
import { imgThumb } from '../../utils/cloudinary';

const inp = 'border border-gray-200 rounded-lg px-2 py-1.5 text-base sm:text-sm bg-white focus:outline-none focus:border-emerald-500';
const toLocal = (d) => (d ? new Date(new Date(d).getTime() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '');
const Thumb = ({ src }) => (src ? <img src={imgThumb(src)} alt="" className="w-10 h-10 rounded-lg object-cover bg-gray-100 shrink-0" /> : <div className="w-10 h-10 rounded-lg bg-gray-100 shrink-0 flex items-center justify-center">🥬</div>);

export default function HomePicksManager() {
  const [settings, setSettings] = useState(null);
  const [picks, setPicks] = useState([]);
  const [q, setQ] = useState('');
  const [results, setResults] = useState([]);
  const [busy, setBusy] = useState(false);
  const [openId, setOpenId] = useState(null);

  const load = useCallback(() => api.get('/home-picks/admin').then(({ data }) => { setSettings(data.settings); setPicks(data.picks || []); }).catch(() => setSettings(false)), []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    if (q.trim().length < 2) { setResults([]); return; }
    const t = setTimeout(() => api.get('/home-picks/admin/search', { params: { q } }).then(({ data }) => setResults(data.results || [])).catch(() => {}), 250);
    return () => clearTimeout(t);
  }, [q]);

  const err = (e) => toast.error(e?.response?.data?.message || 'Something went wrong');
  const saveSettings = async (patch) => {
    setBusy(true);
    try { const { data } = await api.put('/home-picks/admin/settings', patch); setSettings(data.settings); toast.success('Saved'); } catch (e) { err(e); }
    setBusy(false);
  };
  const add = async (r) => {
    try { await api.post('/home-picks/admin', { kind: r.kind, refId: r.refId }); setQ(''); setResults([]); await load(); toast.success('Added to home page'); } catch (e) { err(e); }
  };
  const move = async (i, d) => {
    const next = [...picks]; const j = i + d; if (j < 0 || j >= next.length) return;
    [next[i], next[j]] = [next[j], next[i]]; setPicks(next);
    try { await api.put('/home-picks/admin/order', { ids: next.map(p => p._id) }); } catch (e) { err(e); load(); }
  };
  const patch = async (id, body) => { try { await api.patch(`/home-picks/admin/${id}`, body); await load(); } catch (e) { err(e); } };
  const remove = async (id) => { try { await api.delete(`/home-picks/admin/${id}`); setOpenId(null); await load(); } catch (e) { err(e); } };

  if (settings === false) return <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 text-xs text-amber-800">✨ Home picks could not load — the latest backend may not be deployed yet.</div>;
  if (!settings) return null;

  return (
    <div className="bg-white rounded-2xl border border-gray-200 p-4 space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="font-bold text-gray-700 text-sm">✨ Home page — Top picks</h3>
          <p className="text-[11px] text-gray-400">An animated row under the home banners. Customers can't tell whether an item is Koyambedu or Express; they only see "Today" / "Tomorrow". Express items show only to customers whose selected store matches and is open.</p>
        </div>
        <button disabled={busy} onClick={() => saveSettings({ enabled: !settings.enabled })}
          className={`shrink-0 relative w-12 h-7 rounded-full transition ${settings.enabled ? 'bg-green-500' : 'bg-gray-300'} disabled:opacity-50`}>
          <span className={`absolute top-0.5 w-6 h-6 bg-white rounded-full shadow transition ${settings.enabled ? 'left-5' : 'left-0.5'}`} />
        </button>
      </div>
      <p className="text-[11px] font-bold">{settings.enabled ? <span className="text-green-700">ON — visible on the home page</span> : <span className="text-gray-500">OFF — hidden from everyone</span>}</p>

      <div className="flex gap-2">
        <input className={`${inp} flex-1`} defaultValue={settings.title} maxLength={40} id="hp-title" placeholder="Section title" />
        <button onClick={() => saveSettings({ title: document.getElementById('hp-title').value })} className="bg-emerald-600 text-white font-bold text-xs px-4 rounded-lg active:scale-95">Save title</button>
      </div>

      <div>
        <input className={`${inp} w-full`} value={q} onChange={e => setQ(e.target.value)} placeholder="Search a Koyambedu product or an Express store item…" />
        {results.map(r => (
          <button key={r.kind + r.refId} onClick={() => add(r)} className="w-full flex items-center gap-2 text-left px-2 py-1.5 hover:bg-gray-50 rounded-lg">
            <Thumb src={r.image} />
            <span className="min-w-0 flex-1"><span className="block text-sm font-bold text-gray-800 truncate">{r.label}</span><span className="block text-[11px] text-gray-500 truncate">{r.sub} · ₹{r.price}/{r.unit}</span></span>
            <span className="text-xs font-black text-emerald-700">+ Add</span>
          </button>
        ))}
        {q.trim().length >= 2 && results.length === 0 && <p className="text-[11px] text-gray-400 px-1 pt-1">No match. Express items must be switched on in that store's online listings first.</p>}
      </div>

      {picks.length === 0 ? <p className="text-xs text-gray-400">No picks yet — search above to add some.</p> : (
        <div className="divide-y border border-gray-100 rounded-xl">
          {picks.map((p, i) => (
            <div key={p._id} className="p-2">
              <div className="flex items-center gap-2">
                <Thumb src={p.image} />
                <div className="min-w-0 flex-1">
                  <p className={`text-sm font-bold truncate ${p.isActive ? 'text-gray-800' : 'text-gray-400 line-through'}`}>{p.label}</p>
                  <p className="text-[11px] text-gray-500 truncate">{p.where}{p.price != null ? ` · ₹${p.price}/${p.unit || ''}` : ''}{(p.startsAt || p.endsAt) ? ' · scheduled' : ''}</p>
                </div>
                <button onClick={() => move(i, -1)} disabled={i === 0} className="px-2 text-gray-500 disabled:opacity-30" aria-label="Move up">▲</button>
                <button onClick={() => move(i, 1)} disabled={i === picks.length - 1} className="px-2 text-gray-500 disabled:opacity-30" aria-label="Move down">▼</button>
                <button onClick={() => setOpenId(openId === p._id ? null : p._id)} className="text-xs font-bold text-indigo-600">Edit</button>
              </div>
              {openId === p._id && (
                <div className="mt-2 grid grid-cols-2 gap-2 items-end">
                  <label className="text-[11px] text-gray-500">Show from<input type="datetime-local" className={`${inp} w-full mt-0.5`} defaultValue={toLocal(p.startsAt)} onBlur={e => patch(p._id, { startsAt: e.target.value || null })} /></label>
                  <label className="text-[11px] text-gray-500">Show until<input type="datetime-local" className={`${inp} w-full mt-0.5`} defaultValue={toLocal(p.endsAt)} onBlur={e => patch(p._id, { endsAt: e.target.value || null })} /></label>
                  <button onClick={() => patch(p._id, { isActive: !p.isActive })} className="text-xs font-bold py-1.5 rounded-lg bg-gray-100 text-gray-700">{p.isActive ? 'Hide this item' : 'Show this item'}</button>
                  <button onClick={() => remove(p._id)} className="text-xs font-bold py-1.5 rounded-lg bg-red-50 text-red-600">Remove</button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
