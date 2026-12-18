// Procurement Manager login — user ID + password given by the Super Admin.
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import api, { setProcToken } from '../../utils/procurementApi';

export default function ProcurementLogin() {
  const nav = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setBusy(true);
    try {
      const { data } = await api.post('/koyambedu/procurement-portal/login', { username, password });
      setProcToken(data.token); localStorage.setItem('kbd_procurement_name', data.manager?.name || '');
      nav('/procurement', { replace: true });
    } catch (err) { toast.error(err?.response?.data?.message || 'Login failed'); }
    finally { setBusy(false); }
  };
  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 p-4 fit-screen">
      <form onSubmit={submit} className="w-full max-w-sm bg-white rounded-2xl shadow border p-6 space-y-4">
        <div className="text-center">
          <div className="text-4xl">📦</div>
          <h1 className="text-xl font-black text-gray-900 mt-1">Procurement Login</h1>
          <p className="text-xs text-gray-500">Koyambedu Daily · Eptomart</p>
        </div>
        <input value={username} onChange={e => setUsername(e.target.value)} autoCapitalize="none" autoCorrect="off" placeholder="User ID" className="w-full border rounded-xl px-3 py-3 text-base" />
        <input value={password} onChange={e => setPassword(e.target.value)} type="password" placeholder="Password" className="w-full border rounded-xl px-3 py-3 text-base" />
        <button disabled={busy || !username || !password} className="w-full py-3 rounded-xl bg-emerald-700 text-white font-black disabled:opacity-50">{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
    </div>
  );
}
