// Post-delivery feedback: delivery stars + "was it fresh?" per item. Unfresh items earn an automatic wallet credit.
import { useState } from 'react';
import toast from 'react-hot-toast';
import api from '../../utils/api';

export default function RateOrder({ order, onDone }) {
  const [open, setOpen] = useState(false);
  const [stars, setStars] = useState(0);
  const [fresh, setFresh] = useState({});
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const items = (order.items || []).filter(i => i.status !== 'declined');

  if (order.rating?.at) return (
    <p className="mt-2 text-[11px] text-gray-500">You rated this order {order.rating.delivery ? `${order.rating.delivery}★` : ''}{order.rating.creditGiven > 0 ? ` · ₹${order.rating.creditGiven} credited to your wallet` : ''}. Thank you!</p>
  );
  if (!open) return <button onClick={() => setOpen(true)} className="mt-2 text-xs font-bold px-3 py-1.5 rounded-lg bg-amber-50 text-amber-800 border border-amber-200">⭐ Rate this order</button>;

  const submit = async () => {
    if (!stars) return toast.error('Please rate the delivery');
    setBusy(true);
    try {
      const { data } = await api.post(`/express/orders/${order._id}/rating`, { delivery: stars, comment, items: items.filter(i => fresh[i.product] !== undefined).map(i => ({ product: i.product, fresh: fresh[i.product] })) });
      toast.success(data.creditGiven > 0 ? `Thanks! ₹${data.creditGiven} added to your wallet` : 'Thanks for your feedback!');
      onDone && onDone();
    } catch (e) { toast.error(e?.response?.data?.message || 'Could not save'); } finally { setBusy(false); }
  };
  return (
    <div className="mt-2 rounded-xl border border-amber-200 bg-amber-50/50 p-3">
      <p className="text-xs font-black text-gray-800 mb-1">How was the delivery?</p>
      <div className="flex gap-1 mb-2">{[1, 2, 3, 4, 5].map(n => <button key={n} onClick={() => setStars(n)} className={`text-2xl leading-none ${n <= stars ? 'text-amber-500' : 'text-gray-300'}`} aria-label={`${n} star`}>★</button>)}</div>
      <p className="text-xs font-black text-gray-800 mb-1">Were the items fresh?</p>
      {items.map(i => (
        <div key={i.product} className="flex items-center justify-between text-xs py-1">
          <span className="text-gray-700 truncate pr-2">{i.name}</span>
          <span className="shrink-0 flex gap-1">
            <button onClick={() => setFresh(f => ({ ...f, [i.product]: true }))} className={`px-2.5 py-1 rounded-full font-bold border ${fresh[i.product] === true ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-white text-gray-600'}`}>Fresh</button>
            <button onClick={() => setFresh(f => ({ ...f, [i.product]: false }))} className={`px-2.5 py-1 rounded-full font-bold border ${fresh[i.product] === false ? 'bg-red-500 text-white border-red-500' : 'bg-white text-gray-600'}`}>Not fresh</button>
          </span>
        </div>
      ))}
      <textarea value={comment} onChange={e => setComment(e.target.value)} maxLength={500} placeholder="Anything to add? (optional)" className="mt-1 w-full border rounded-lg px-3 py-2 text-xs" rows={2} />
      <p className="text-[10px] text-gray-500 mb-2">If something wasn’t fresh we credit your wallet automatically.</p>
      <button disabled={busy} onClick={submit} className="px-4 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-bold disabled:opacity-50">{busy ? 'Sending…' : 'Submit'}</button>
    </div>
  );
}
