// Checkout extras (additive): "if an item isn't available", delivery instructions, landmark, best-coupon
// suggestion and a free-delivery nudge. Last choices are remembered on the device for a faster next checkout.
import { useEffect, useState } from 'react';
import api from '../../utils/api';

const KEY = 'express_checkout_prefs';
const SUBS = [['similar', 'Replace with similar'], ['call', 'Call me'], ['remove', 'Remove item']];
const CHIPS = [['leave_at_door', 'Leave at door'], ['call_before', 'Call before arriving'], ['no_bell', "Don't ring bell"], ['hand_to_me', 'Hand to me'], ['security', 'Give to security']];
const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { return {}; } };

export default function CheckoutExtras({ value, onChange, quote, couponApplied, onApplyCoupon }) {
  const [init] = useState(load);
  const [best, setBest] = useState(null);
  const v = value || {};

  useEffect(() => { // restore last choices once
    onChange({ substitutionPref: init.substitutionPref || 'call', deliveryInstructions: init.deliveryInstructions || [], deliveryNote: init.deliveryNote || '', landmark: init.landmark || '' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const set = (patch) => {
    const next = { ...v, ...patch }; onChange(next);
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* ignore */ }
  };

  const sub = quote?.subtotal;
  useEffect(() => {
    if (sub == null || couponApplied) { setBest(null); return; }
    let live = true;
    api.get(`/express/best-coupon?subtotal=${sub}`).then(r => live && setBest(r.data)).catch(() => {});
    return () => { live = false; };
  }, [sub, couponApplied]);

  const free = quote?.minOrderForFreeDelivery, toFree = free != null && quote?.valueFee > 0 && quote?.deliveryFee > 0 ? Math.max(0, Math.round(free - (quote.subtotal || 0))) : 0;
  const toggle = (k) => set({ deliveryInstructions: (v.deliveryInstructions || []).includes(k) ? v.deliveryInstructions.filter(x => x !== k) : [...(v.deliveryInstructions || []), k] });
  const next = best?.coupons?.find(c => !c.applicable && c.addMore > 0 && c.addMore <= 300);

  return (
    <div className="bg-white border rounded-xl p-4 mb-4 space-y-3">
      {toFree > 0 && (
        <div className="rounded-lg bg-emerald-50 border border-emerald-100 px-3 py-2">
          <p className="text-xs font-bold text-emerald-800">Add ₹{toFree} more for FREE delivery</p>
          <div className="h-1.5 rounded-full bg-emerald-100 mt-1.5 overflow-hidden"><div className="h-full bg-emerald-500" style={{ width: `${Math.min(100, Math.round(((quote.subtotal || 0) / free) * 100))}%` }} /></div>
        </div>
      )}
      {best?.best && !couponApplied && (
        <button type="button" onClick={() => onApplyCoupon(best.best.code)} className="w-full text-left rounded-lg bg-indigo-50 border border-indigo-100 px-3 py-2 active:scale-[0.99]">
          <span className="block text-xs font-black text-indigo-900">Best offer for you: {best.best.code} — save ₹{best.best.discount}</span>
          <span className="block text-[11px] text-indigo-600 font-bold">Tap to apply</span>
        </button>
      )}
      {next && !best?.best && <p className="text-[11px] font-bold text-indigo-700">Add ₹{next.addMore} more to unlock {next.code} (save ₹{next.discount})</p>}

      <div>
        <p className="text-xs font-black text-gray-700 mb-1.5">If an item isn’t available</p>
        <div className="flex gap-1.5 flex-wrap">
          {SUBS.map(([k, l]) => (
            <button key={k} type="button" onClick={() => set({ substitutionPref: k })}
              className={`px-3 py-1.5 rounded-full text-[11px] font-bold border ${v.substitutionPref === k ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-gray-600 border-gray-200'}`}>{l}</button>
          ))}
        </div>
      </div>
      <div>
        <p className="text-xs font-black text-gray-700 mb-1.5">Delivery instructions</p>
        <div className="flex gap-1.5 flex-wrap">
          {CHIPS.map(([k, l]) => (
            <button key={k} type="button" onClick={() => toggle(k)}
              className={`px-3 py-1.5 rounded-full text-[11px] font-bold border ${(v.deliveryInstructions || []).includes(k) ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-white text-gray-600 border-gray-200'}`}>{l}</button>
          ))}
        </div>
        <input value={v.landmark || ''} onChange={e => set({ landmark: e.target.value })} maxLength={120} placeholder="Landmark / gate / floor (optional)" className="mt-2 w-full border rounded-lg px-3 py-2 text-xs" />
        <input value={v.deliveryNote || ''} onChange={e => set({ deliveryNote: e.target.value })} maxLength={200} placeholder="Anything else for the delivery partner? (optional)" className="mt-2 w-full border rounded-lg px-3 py-2 text-xs" />
      </div>
    </div>
  );
}
