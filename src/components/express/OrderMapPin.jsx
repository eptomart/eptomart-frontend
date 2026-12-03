// Delivery map pin for an Express order — open in Maps, copy, or share with the rider.
// Uses the exact lat/lng the customer dropped at checkout (falls back to a text search of the address).
import toast from 'react-hot-toast';
import { FiMapPin, FiCopy, FiShare2 } from 'react-icons/fi';

export const mapUrl = (addr = {}) => {
  const lat = Number(addr.lat), lng = Number(addr.lng);
  if (Number.isFinite(lat) && Number.isFinite(lng) && (lat || lng)) return `https://www.google.com/maps?q=${lat},${lng}`;
  const text = [addr.addressLine, addr.city, addr.pincode].filter(Boolean).join(', ');
  return text ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(text)}` : null;
};

async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* fall through */ }
  try {
    const ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select(); const ok = document.execCommand('copy'); ta.remove(); return ok;
  } catch { return false; }
}

export default function OrderMapPin({ order, compact = false }) {
  const addr = order?.deliveryAddress || {};
  const url = mapUrl(addr);
  if (!url) return null;
  const exact = Number.isFinite(Number(addr.lat)) && Number.isFinite(Number(addr.lng)) && (Number(addr.lat) || Number(addr.lng));
  const line = [addr.name, addr.phone].filter(Boolean).join(' · ');
  const shareText = `Delivery ${order.orderId || ''}${line ? ` — ${line}` : ''}\n${[addr.addressLine, addr.city, addr.pincode].filter(Boolean).join(', ')}\n📍 ${url}`.trim();
  const copy = async () => (await copyText(shareText)) ? toast.success('Location copied — paste it to the rider') : toast.error('Could not copy');
  const share = async () => {
    if (navigator.share) { try { await navigator.share({ title: `Delivery ${order.orderId || ''}`, text: shareText }); return; } catch (e) { if (e?.name === 'AbortError') return; } }
    window.location.href = `https://wa.me/?text=${encodeURIComponent(shareText)}`;
  };
  const btn = 'inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-bold bg-white';
  return (
    <div className={`flex flex-wrap items-center gap-1.5 ${compact ? '' : 'mb-2'}`}>
      <a href={url} target="_blank" rel="noopener noreferrer" className={`${btn} text-indigo-700 border-indigo-200`}><FiMapPin size={12} /> {exact ? 'Map pin' : 'Find on map'}</a>
      <button type="button" onClick={copy} className={`${btn} text-gray-700`}><FiCopy size={12} /> Copy location</button>
      <button type="button" onClick={share} className={`${btn} text-green-700 border-green-200`}><FiShare2 size={12} /> Send to rider</button>
      {!exact && <span className="text-[10px] text-amber-600">No exact pin saved — approximate</span>}
    </div>
  );
}
