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

// Plain coordinates of the pin the customer dropped, e.g. "13.082700, 80.270700" (null when no exact pin was saved)
export const pinCoords = (addr = {}) => {
  const lat = Number(addr.lat), lng = Number(addr.lng);
  return Number.isFinite(lat) && Number.isFinite(lng) && (lat || lng) ? `${lat.toFixed(6)}, ${lng.toFixed(6)}` : null;
};

export default function OrderMapPin({ order, compact = false }) {
  const addr = order?.deliveryAddress || {};
  const coords = pinCoords(addr);
  const addrText = [addr.addressLine, addr.city, addr.pincode].filter(Boolean).join(', ');
  if (!coords && !addrText) return null;
  const line = [addr.name, addr.phone].filter(Boolean).join(' · ');
  const shareText = `Delivery ${order.orderId || ''}${line ? ` — ${line}` : ''}\n${addrText}${coords ? `\n📍 ${coords}` : ''}`.trim();
  const copyCoords = async () => (await copyText(coords)) ? toast.success('Coordinates copied') : toast.error('Could not copy');
  // "Copy location" copies ONLY the delivery address (no name / phone / coordinates)
  const addressOnly = [addr.addressLine, addr.landmark && `Landmark: ${addr.landmark}`, addr.city, addr.pincode].filter(Boolean).join(', ');
  const copyAll = async () => (await copyText(addressOnly || addrText)) ? toast.success('Address copied') : toast.error('Could not copy');
  const share = async () => {
    if (navigator.share) { try { await navigator.share({ title: `Delivery ${order.orderId || ''}`, text: shareText }); return; } catch (e) { if (e?.name === 'AbortError') return; } }
    window.location.href = `https://wa.me/?text=${encodeURIComponent(shareText)}`;
  };
  const btn = 'inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-bold bg-white';
  return (
    <div className={`flex flex-wrap items-center gap-1.5 ${compact ? '' : 'mb-2'}`}>
      {coords ? (
        <button type="button" onClick={copyCoords} title="Tap to copy" className={`${btn} text-indigo-800 border-indigo-200 font-mono`}><FiMapPin size={12} /> {coords}</button>
      ) : <span className="text-[10px] text-amber-600">No exact pin saved — see the address</span>}
      {mapUrl(addr) && <a href={mapUrl(addr)} target="_blank" rel="noreferrer" className={`${btn} text-blue-700 border-blue-200`}><FiMapPin size={12} /> Open in Maps</a>}
      <button type="button" onClick={copyAll} className={`${btn} text-gray-700`}><FiCopy size={12} /> Copy address</button>
      <button type="button" onClick={share} className={`${btn} text-green-700 border-green-200`}><FiShare2 size={12} /> Send to rider</button>
    </div>
  );
}
