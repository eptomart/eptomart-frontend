// Procurement Manager login — Eptomart branded, with a warm welcome. User ID + password come from the Super Admin.
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { FiEye, FiEyeOff, FiUser, FiLock } from 'react-icons/fi';
import api, { setProcToken } from '../../utils/procurementApi';

const greeting = () => {
  const h = new Date(Date.now() + 5.5 * 3600e3).getUTCHours();   // IST
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};

export default function ProcurementLogin() {
  const nav = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault(); setBusy(true);
    try {
      const { data } = await api.post('/koyambedu/procurement-portal/login', { username: username.trim(), password });
      setProcToken(data.token); localStorage.setItem('kbd_procurement_name', data.manager?.name || '');
      nav('/procurement', { replace: true });
    } catch (err) { toast.error(err?.response?.data?.message || 'Login failed'); }
    finally { setBusy(false); }
  };

  return (
    <div className="min-h-screen fit-screen flex flex-col" style={{ background: 'linear-gradient(135deg,#064e3b 0%,#065f46 50%,#059669 100%)' }}>
      <div className="flex-1 flex flex-col items-center justify-center p-5">
        <div className="bg-white rounded-2xl px-5 py-3 shadow-lg mb-5">
          <img src="/logo-v3.png?v=3" alt="Eptomart" style={{ height: 44, width: 'auto', display: 'block' }} />
        </div>

        <div className="text-center text-white mb-5 max-w-sm">
          <h1 className="text-2xl font-black leading-tight">{greeting()}! 🌿</h1>
          <p className="mt-2 text-[15px] text-emerald-50 leading-snug">
            Welcome to the Eptomart family. Every fresh basket that reaches a customer’s kitchen starts with the care you put in at the market — thank you for being the heart of it.
          </p>
        </div>

        <form onSubmit={submit} className="w-full max-w-sm bg-white rounded-3xl shadow-2xl p-6 space-y-4">
          <div>
            <p className="text-lg font-black text-gray-900">Procurement sign in</p>
            <p className="text-xs text-gray-500">Koyambedu Daily · use the User ID and password shared with you</p>
          </div>

          <label className="block">
            <span className="text-[11px] font-bold text-gray-500">User ID</span>
            <div className="mt-1 flex items-center gap-2 border rounded-xl px-3 focus-within:border-emerald-600">
              <FiUser className="text-gray-400 shrink-0" />
              <input value={username} onChange={e => setUsername(e.target.value)} autoCapitalize="none" autoCorrect="off" autoComplete="username" placeholder="Enter your User ID" className="flex-1 min-w-0 py-3 text-base outline-none bg-transparent" />
            </div>
          </label>

          <label className="block">
            <span className="text-[11px] font-bold text-gray-500">Password</span>
            <div className="mt-1 flex items-center gap-2 border rounded-xl px-3 focus-within:border-emerald-600">
              <FiLock className="text-gray-400 shrink-0" />
              <input value={password} onChange={e => setPassword(e.target.value)} type={show ? 'text' : 'password'} autoComplete="current-password" placeholder="Enter your password" className="flex-1 min-w-0 py-3 text-base outline-none bg-transparent" />
              <button type="button" onClick={() => setShow(s => !s)} aria-label={show ? 'Hide password' : 'Show password'} className="text-gray-400 p-1">{show ? <FiEyeOff /> : <FiEye />}</button>
            </div>
          </label>

          <button disabled={busy || !username.trim() || !password} className="w-full py-3.5 rounded-xl text-white font-black text-base disabled:opacity-50 active:scale-[.99] transition" style={{ background: 'linear-gradient(135deg,#064e3b,var(--brand-2,#16a34a))' }}>
            {busy ? 'Signing you in…' : 'Sign in'}
          </button>
          <p className="text-[11px] text-center text-gray-400">Trouble signing in? Please ask the Eptomart admin team — we’re happy to help.</p>
        </form>
      </div>
      <p className="text-center text-[11px] text-emerald-100/80 pb-4">Fresh from Koyambedu · Eptomart</p>
    </div>
  );
}
