// Add money to a customer's Express wallet.
//   mode="owner" → store credit: spendable ONLY at this owner's store
//   mode="admin" → universal credit: spendable at every Express store
import { useState } from 'react';
import toast from 'react-hot-toast';
import api from '../../utils/api';
import expressManagerApi from '../../utils/expressManagerApi';

export default function WalletTopUp({ mode = 'owner' }) {
  const owner = mode === 'owner';
  const client = owner ? expressManagerApi : api;
  const base = owner ? '/owner/wallet' : '/express/admin/wallet';
  const [phone, setPhone] = useState('');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [found, setFound] = useState(null);
  const [busy, setBusy] = useState(false);

  const lookup = async () => {
    setFound(null);
    try { const { data } = await client.get(`${base}/lookup`, { params: { phone } }); setFound(data); }
    catch (e) { toast.error(e?.response?.data?.message || 'Customer not found'); }
  };
  const add = async () => {
    if (!(Number(amount) > 0)) return toast.error('Enter an amount');
    setBusy(true);
    try {
      const { data } = await client.post(`${base}/credit`, { phone, amount: Number(amount), note });
      toast.success(data.message); setAmount(''); setNote(''); lookup();
    } catch (e) { toast.error(e?.response?.data?.message || 'Failed to add money'); }
    finally { setBusy(false); }
  };
  const inr = (n) => `₹${Math.round((Number(n) || 0) * 100) / 100}`;
  return (
    <div className="bg-white border rounded-xl p-4 max-w-md">
      <p className="font-bold text-gray-800 mb-1">Add money to a customer's wallet</p>
      <p className="text-xs text-gray-500 mb-3">{owner ? 'Money you add can be spent only at your store.' : 'Money you add can be spent at every Express store.'}</p>
      <div className="flex gap-2 mb-2">
        <input value={phone} onChange={e => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))} inputMode="numeric" placeholder="Customer mobile (10 digits)" className="flex-1 border rounded-lg px-3 py-2 text-sm" />
        <button onClick={lookup} disabled={phone.length !== 10} className="px-3 py-2 rounded-lg border text-sm font-bold text-indigo-700 disabled:opacity-40">Find</button>
      </div>
      {found && (
        <div className="rounded-lg bg-indigo-50 border border-indigo-100 p-2.5 mb-3 text-xs text-indigo-900">
          <p className="font-bold">{found.customer.name || 'Customer'} · {found.customer.phone}</p>
          <p>Universal wallet: {inr(found.general)}{owner ? ` · Your store credit: ${inr(found.thisStoreCredit)}` : ''}</p>
          {!owner && found.storeCredits?.length > 0 && <p>Store-only credits: {found.storeCredits.map(c => inr(c.balance)).join(', ')}</p>}
        </div>
      )}
      <div className="grid grid-cols-2 gap-2 mb-2">
        <input value={amount} onChange={e => setAmount(e.target.value)} type="number" inputMode="decimal" placeholder="Amount ₹" className="border rounded-lg px-3 py-2 text-sm" />
        <input value={note} onChange={e => setNote(e.target.value)} placeholder="Note (optional)" className="border rounded-lg px-3 py-2 text-sm" />
      </div>
      <button onClick={add} disabled={busy || !found} className="w-full py-2.5 rounded-lg bg-indigo-600 text-white text-sm font-bold disabled:opacity-40">{busy ? 'Adding…' : 'Add to wallet'}</button>
      {!found && <p className="text-[11px] text-gray-400 mt-1">Find the customer first.</p>}
    </div>
  );
}
