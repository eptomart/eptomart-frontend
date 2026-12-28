// Express order detail used by the Super Admin and store owner/manager — same layout as the Koyambedu Daily admin order card:
// delivery slot, blue delivery-address box (Open in Maps + pin), yellow wallet history, then one row per item with Decline.
import { useState } from 'react';
import toast from 'react-hot-toast';
import { FiClock } from 'react-icons/fi';
import { confirmDialog } from '../../utils/confirmDialog';
import { mapUrl, pinCoords } from './OrderMapPin';
import { slotText, qtySummary, addressText, money } from '../../utils/expressOrderFormat';

const WALLET_LABEL = { wallet_applied: 'Wallet used', item_declined: 'Refund — item declined', order_cancelled: 'Refund — order cancelled', refund_fallback: 'Refund (to wallet)', moved_to_source: 'Moved to original payment', goodwill_credit: 'Goodwill credit', owner_credit: 'Added by store', admin_credit: 'Added by admin', manual_credit: 'Credit', manual_debit: 'Debit' };

export default function OrderDetailBlock({ order, client, base = '', onChanged }) {
  const a = order?.deliveryAddress || {};
  const slot = slotText(order);
  const maps = mapUrl(a);
  const coords = pinCoords(a);
  const phone = a.phone || order?.buyer?.phone;
  const items = order?.items || [];
  const p = order?.pricing || {};
  const [busy, setBusy] = useState(null);
  const canDecline = !!client && order.paymentStatus === 'paid' && ['placed', 'confirmed', 'preparing', 'packed'].includes(order.orderStatus)
    && items.filter(i => i.status !== 'declined').length > 0;

  const decline = async (it) => {
    setBusy(it._id);
    try {
      const { data: pv } = await client.get(`${base}/orders/${order._id}/decline-preview`, { params: { itemIds: it._id } });
      const where = pv.refundPreference === 'source' ? "the customer's original payment" : "the customer's wallet";
      if (!(await confirmDialog(`Decline ${it.name} and refund ₹${pv.amount} to ${where}?${pv.note ? ` ${pv.note}` : ''}`, { okText: 'Decline & refund' }))) return;
      const { data } = await client.post(`${base}/orders/${order._id}/decline-items`, { itemIds: [it._id], code: 'out_of_stock', reason: '' });
      toast.success(`Refunded ₹${data.refund.amount}`);
      onChanged?.();
    } catch (e) { toast.error(e?.response?.data?.message || 'Failed to decline item'); }
    finally { setBusy(null); }
  };

  return (
    <div className="-mx-1 space-y-0 rounded-xl overflow-hidden border border-gray-200">
      {slot && (
        <div className="px-3 py-2 bg-white text-[13px] font-bold text-blue-700 flex items-center gap-1.5"><FiClock size={13} /> {slot}</div>
      )}

      {qtySummary(order) && (
        <div className="px-3 py-2 bg-emerald-50 border-t border-emerald-100 text-[13px] font-black text-emerald-800">⚖️ Total: {qtySummary(order)}</div>
      )}

      <div className="px-3 py-2.5 bg-blue-50 border-t border-blue-100">
        <p className="text-[11px] font-black uppercase tracking-wide text-blue-700 mb-1">📍 Delivery address</p>
        <p className="text-sm text-gray-800 leading-snug">{a.name || order?.buyer?.name || 'Customer'}{phone ? ` · ${phone}` : ''}</p>
        <p className="text-sm text-gray-800 leading-snug">{addressText(a) || <span className="text-amber-600">No address saved for this order</span>}</p>
        <div className="flex flex-wrap items-center gap-2 mt-2">
          {maps && <a href={maps} target="_blank" rel="noreferrer" className="px-3 py-1.5 rounded-full bg-blue-600 text-white text-xs font-bold">Open in Maps ↗</a>}
          {phone && <a href={`tel:${phone}`} className="px-3 py-1.5 rounded-full border border-blue-300 bg-white text-blue-700 text-xs font-bold">Call</a>}
          {coords && <span className="text-[11px] text-gray-400">{coords}</span>}
        </div>
      </div>

      <div className="px-3 py-2.5 bg-amber-50 border-t border-amber-100">
        <p className="text-[11px] font-black uppercase tracking-wide text-amber-700 mb-1">💳 Wallet history</p>
        {(order?.walletTxns || []).length === 0
          ? <p className="text-sm text-gray-400">No wallet transactions for this order.</p>
          : order.walletTxns.map((t, i) => (
            <p key={i} className="flex justify-between text-xs text-gray-700 py-0.5">
              <span>{WALLET_LABEL[t.category] || t.category} · {new Date(t.at).toLocaleDateString('en-IN')}</span>
              <span className={`font-bold ${t.type === 'credit' ? 'text-green-700' : 'text-gray-800'}`}>{t.type === 'credit' ? '+' : '−'}{money(t.amount)}</span>
            </p>
          ))}
      </div>

      <div className="bg-white border-t border-gray-100">
        {items.map((it, i) => {
          const declined = it.status === 'declined';
          const amount = it.lineTotal ?? (Number(it.unitPrice) || 0) * (Number(it.quantity) || 0);
          return (
            <div key={it._id || i} className={`flex items-center gap-2 px-3 py-3 ${i ? 'border-t border-gray-100' : ''}`}>
              <div className="min-w-0 flex-1">
                <p className={`text-[15px] font-semibold leading-tight ${declined ? 'text-red-400 line-through' : 'text-gray-900'}`}>{it.name}
                  {it.subStoreName && <span className="ml-1.5 text-[9px] font-bold text-emerald-700 bg-emerald-50 rounded px-1 py-0.5 no-underline align-middle">{it.subStoreName}</span>}</p>
                <p className="text-xs text-gray-400">{it.quantity}{it.unit ? ` ${it.unit}` : ''} × {money(it.unitPrice)}{declined ? ' · declined' : ''}</p>
              </div>
              <p className={`text-base font-black shrink-0 ${declined ? 'text-red-300 line-through' : 'text-green-800'}`}>{money(amount)}</p>
              {canDecline && !declined && it._id && (
                <button type="button" disabled={busy === it._id} onClick={() => decline(it)}
                  className="px-3 py-1.5 rounded-xl border border-red-300 bg-red-50/40 text-red-600 text-xs font-bold shrink-0 disabled:opacity-50">{busy === it._id ? '…' : 'Decline'}</button>
              )}
            </div>
          );
        })}
        <div className="px-3 py-2 border-t bg-gray-50 text-[12px] text-gray-600 space-y-0.5">
          {p.subtotal != null && <p className="flex justify-between"><span>Items subtotal</span><span>{money(p.subtotal)}</span></p>}
          {p.deliveryFee > 0 && <p className="flex justify-between"><span>Delivery fee</span><span>{money(p.deliveryFee)}</span></p>}
          {p.platformFee > 0 && <p className="flex justify-between"><span>Platform fee</span><span>{money(p.platformFee)}</span></p>}
          {p.couponDiscount > 0 && <p className="flex justify-between text-green-700"><span>Coupon {p.couponCode || ''}</span><span>−{money(p.couponDiscount)}</span></p>}
          <p className="flex justify-between font-black text-gray-900 text-sm pt-1 border-t"><span>Total</span><span>{money(p.total)}</span></p>
        </div>
      </div>
    </div>
  );
}
