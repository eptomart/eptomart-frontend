// Full order view used in every Express order list (Super Admin, store owner/manager):
// delivery slot, complete delivery address with Call / Open in Maps, and every item with unit, unit price and line total.
import { FiMapPin, FiPhone, FiClock } from 'react-icons/fi';
import { mapUrl } from './OrderMapPin';
import { slotText, addressText, money } from '../../utils/expressOrderFormat';

export default function OrderDetailBlock({ order }) {
  const a = order?.deliveryAddress || {};
  const slot = slotText(order);
  const maps = mapUrl(a);
  const phone = a.phone || order?.buyer?.phone;
  const items = order?.items || [];
  const p = order?.pricing || {};
  return (
    <div className="space-y-2">
      {slot && (
        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-indigo-50 border border-indigo-100 text-[12px] font-black text-indigo-800">
          <FiClock size={13} /> Delivery slot: {slot}
        </div>
      )}

      <div className="rounded-xl border border-gray-200 bg-gray-50 p-2.5">
        <p className="text-[10px] font-bold uppercase tracking-wide text-gray-400 mb-0.5">Deliver to</p>
        <p className="text-sm font-bold text-gray-800">{a.name || order?.buyer?.name || 'Customer'}{phone ? ` · ${phone}` : ''}</p>
        <p className="text-xs text-gray-700 mt-0.5">{addressText(a) || <span className="text-amber-600">No address saved for this order</span>}</p>
        <div className="flex flex-wrap gap-1.5 mt-2">
          {maps && (
            <a href={maps} target="_blank" rel="noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-600 text-white text-[11px] font-bold"><FiMapPin size={12} /> Open in Maps</a>
          )}
          {phone && (
            <a href={`tel:${phone}`} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-gray-300 bg-white text-gray-700 text-[11px] font-bold"><FiPhone size={12} /> Call</a>
          )}
        </div>
      </div>

      <div className="rounded-xl border border-gray-200 overflow-x-auto">
        <table className="w-full text-xs min-w-[300px]">
          <thead className="bg-gray-50 text-[10px] uppercase tracking-wide text-gray-400">
            <tr><th className="text-left font-bold px-1.5 py-1.5">#  Item</th><th className="text-right font-bold px-1.5 py-1.5">Qty</th><th className="text-right font-bold px-1.5 py-1.5">Rate</th><th className="text-right font-bold px-1.5 py-1.5">Amount</th></tr>
          </thead>
          <tbody>
            {items.map((it, i) => {
              const declined = it.status === 'declined';
              const amount = it.lineTotal ?? (Number(it.unitPrice) || 0) * (Number(it.quantity) || 0);
              return (
                <tr key={i} className={`border-t ${declined ? 'text-red-400 line-through' : 'text-gray-700'}`}>
                  <td className="px-1.5 py-1.5 break-words"><span className="text-gray-400 mr-1">{i + 1}.</span>{it.name}{it.subStoreName && <span className="ml-1 no-underline text-[9px] font-bold text-emerald-700 bg-emerald-50 rounded px-1 py-0.5">{it.subStoreName}</span>}{declined && <span className="ml-1 no-underline text-[10px]">(declined)</span>}</td>
                  <td className="px-1.5 py-1.5 text-right whitespace-nowrap">{it.quantity}{it.unit ? ` ${it.unit}` : ''}</td>
                  <td className="px-1.5 py-1.5 text-right whitespace-nowrap">{money(it.unitPrice)}</td>
                  <td className="px-1.5 py-1.5 text-right font-bold whitespace-nowrap text-gray-900">{money(amount)}</td>
                </tr>
              );
            })}
          </tbody>
          <tfoot className="text-[11px] text-gray-600">
            {p.subtotal != null && <tr className="border-t"><td colSpan={3} className="px-2 py-1 text-right">Items subtotal</td><td className="px-2 py-1 text-right">{money(p.subtotal)}</td></tr>}
            {p.deliveryFee > 0 && <tr><td colSpan={3} className="px-2 py-0.5 text-right">Delivery fee</td><td className="px-2 py-0.5 text-right">{money(p.deliveryFee)}</td></tr>}
            {p.platformFee > 0 && <tr><td colSpan={3} className="px-2 py-0.5 text-right">Platform fee</td><td className="px-2 py-0.5 text-right">{money(p.platformFee)}</td></tr>}
            {p.couponDiscount > 0 && <tr><td colSpan={3} className="px-2 py-0.5 text-right text-green-700">Coupon {p.couponCode || ''}</td><td className="px-2 py-0.5 text-right text-green-700">-{money(p.couponDiscount)}</td></tr>}
            <tr className="border-t font-black text-gray-900 text-xs"><td colSpan={3} className="px-2 py-1.5 text-right">Total</td><td className="px-2 py-1.5 text-right">{money(p.total)}</td></tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}
