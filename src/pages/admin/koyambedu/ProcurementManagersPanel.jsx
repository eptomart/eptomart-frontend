// Super Admin: create procurement-manager logins and share the User ID + password with the login link.
import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import api from '../../../utils/api';

const loginLink = () => `${window.location.origin}/procurement/login`;
const message = (c) => `Eptomart Procurement login\nLink: ${loginLink()}\nUser ID: ${c.username}\nPassword: ${c.password}`;

export default function ProcurementManagersPanel() {
  const [open, setOpen] = useState(false);
  const [list, setList] = useState([]);
  const [form, setForm] = useState({ name: '', username: '', password: '' });
  const [creds, setCreds] = useState(null);   // shown once after create / reset
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => api.get('/koyambedu/admin/procurement-managers').then(r => setList(r.data.managers || [])).catch(() => {}), []);
  useEffect(() => { if (open) load(); }, [open, load]);

  const create = async () => {
    setBusy(true);
    try { const { data } = await api.post('/koyambedu/admin/procurement-managers', form); setCreds(data.credentials); setForm({ name: '', username: '', password: '' }); load(); }
    catch (e) { toast.error(e?.response?.data?.message || 'Could not create'); }
    finally { setBusy(false); }
  };
  const patch = async (m, body) => {
    try { const { data } = await api.patch(`/koyambedu/admin/procurement-managers/${m._id}`, body); if (data.credentials) setCreds(data.credentials); load(); }
    catch (e) { toast.error(e?.response?.data?.message || 'Could not save'); }
  };
  const remove = async (m) => { try { await api.delete(`/koyambedu/admin/procurement-managers/${m._id}`); load(); } catch { toast.error('Could not delete'); } };
  const copy = async (c) => { try { await navigator.clipboard.writeText(message(c)); toast.success('Copied — paste it to share'); } catch { toast.error('Could not copy'); } };

  return (
    <div className="bg-white border border-gray-200 rounded-2xl p-3">
      <button onClick={() => setOpen(o => !o)} className="w-full flex items-center justify-between text-left">
        <span className="text-sm font-black text-gray-900">👤 Procurement managers</span>
        <span className="text-xs font-bold text-indigo-600">{open ? 'Hide' : 'Manage'}</span>
      </button>
      {open && (
        <div className="mt-3 space-y-3">
          <p className="text-[11px] text-gray-500">A procurement manager signs in at <b>{loginLink()}</b> and sees only the procurement list and order printing — no customer phone numbers, no sale prices, nothing else.</p>

          {creds && (
            <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-xs">
              <p className="font-black text-emerald-800 mb-1">Share these login details (the password is shown only now)</p>
              <pre className="whitespace-pre-wrap break-all text-[12px] text-gray-800">{message(creds)}</pre>
              <div className="flex gap-2 mt-2">
                <button onClick={() => copy(creds)} className="flex-1 py-2 rounded-lg bg-emerald-700 text-white font-bold">📋 Copy</button>
                <button onClick={() => window.open(`https://wa.me/?text=${encodeURIComponent(message(creds))}`, '_blank')} className="flex-1 py-2 rounded-lg bg-green-600 text-white font-bold">💬 WhatsApp</button>
                <button onClick={() => setCreds(null)} className="px-3 py-2 rounded-lg border font-bold text-gray-500">Done</button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="Name" className="border rounded-lg px-2 py-2 text-sm min-w-0" />
            <input value={form.username} onChange={e => setForm(f => ({ ...f, username: e.target.value }))} autoCapitalize="none" placeholder="User ID" className="border rounded-lg px-2 py-2 text-sm min-w-0" />
            <input value={form.password} onChange={e => setForm(f => ({ ...f, password: e.target.value }))} placeholder="Password (blank = auto)" className="border rounded-lg px-2 py-2 text-sm min-w-0" />
          </div>
          <button onClick={create} disabled={busy || !form.name.trim() || form.username.trim().length < 3} className="w-full py-2.5 rounded-xl bg-indigo-600 text-white font-black text-sm disabled:opacity-50">Create procurement manager</button>

          {list.map(m => (
            <div key={m._id} className="border rounded-xl p-2.5 flex items-center gap-2 flex-wrap">
              <div className="flex-1 min-w-0">
                <p className="text-sm font-bold text-gray-900 truncate">{m.name} <span className={`text-[10px] font-black ml-1 ${m.isActive ? 'text-emerald-600' : 'text-red-500'}`}>{m.isActive ? 'ACTIVE' : 'OFF'}</span></p>
                <p className="text-[11px] text-gray-500 truncate">ID: {m.username}{m.lastLoginAt ? ` · last login ${new Date(m.lastLoginAt).toLocaleDateString('en-IN')}` : ' · never logged in'}</p>
              </div>
              <button onClick={() => patch(m, { resetPassword: true })} className="text-[11px] font-bold text-indigo-600">New password</button>
              <button onClick={() => patch(m, { isActive: !m.isActive })} className="text-[11px] font-bold text-amber-600">{m.isActive ? 'Switch off' : 'Switch on'}</button>
              <button onClick={() => remove(m)} className="text-[11px] font-bold text-red-500">Delete</button>
            </div>
          ))}
          {!list.length && <p className="text-xs text-gray-400 text-center">No procurement managers yet.</p>}
        </div>
      )}
    </div>
  );
}
