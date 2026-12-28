// Collapsed summary row for an Express order. Tap to expand (the parent keeps only ONE order open at a time).
import { FiChevronDown, FiClock } from 'react-icons/fi';
import { slotText, qtySummary } from '../../utils/expressOrderFormat';

export default function OrderRowHeader({ order, open, onToggle, statusLabel, statusClass, statusStyle, extra }) {
  const o = order;
  const n = (o.items || []).filter(i => i.status !== 'declined').length;
  const slot = slotText(o);
  const qty = qtySummary(o);
  return (
    <button type="button" onClick={onToggle} aria-expanded={open} className="w-full text-left flex items-start gap-2">
      <div className="min-w-0 flex-1">
        <p className="font-bold text-sm text-gray-800 truncate">{o.orderId}{extra ? <span className="text-gray-400 font-normal"> · {extra}</span> : null}</p>
        <p className="text-xs text-gray-500 truncate">{o.buyer?.name || o.deliveryAddress?.name || 'Customer'} · {n} item{n === 1 ? '' : 's'} · {new Date(o.createdAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</p>
        {qty && <p className="text-[11px] font-bold text-emerald-700 mt-0.5">⚖️ {qty}</p>}
        {slot && <p className="text-[11px] font-semibold text-indigo-700 flex items-center gap-1 mt-0.5"><FiClock size={11} /> {slot}</p>}
      </div>
      <div className="flex flex-col items-end gap-1 shrink-0">
        <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${statusClass || ''}`} style={statusStyle}>{statusLabel}</span>
        <span className="font-black text-sm text-gray-800">₹{o.pricing?.total ?? 0}</span>
      </div>
      <FiChevronDown size={16} className={`mt-1 text-gray-400 transition-transform ${open ? 'rotate-180' : ''}`} />
    </button>
  );
}
