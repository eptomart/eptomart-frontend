// "Use my current location" — asks the phone for GPS and hands { lat, lng } back to the caller.
import { useState } from 'react';
import toast from 'react-hot-toast';
import { FiCrosshair } from 'react-icons/fi';
import { getDeviceLocation, locationErrorMessage } from '../../utils/deviceLocation';

export default function UseMyLocationButton({ onLocated, label = 'Use my current location', className = '', style, compact = false }) {
  const [busy, setBusy] = useState(false);
  const go = async () => {
    if (busy) return;
    setBusy(true);
    try { onLocated(await getDeviceLocation()); }
    catch (e) { toast.error(locationErrorMessage(e), { duration: 6000 }); }
    finally { setBusy(false); }
  };
  return (
    <button type="button" onClick={go} disabled={busy} aria-label={label}
      className={className || (compact
        ? 'w-11 h-11 rounded-full bg-white shadow-lg border border-gray-200 flex items-center justify-center text-indigo-600 active:scale-95 disabled:opacity-60'
        : 'w-full flex items-center justify-center gap-2 py-3 rounded-xl border-2 border-indigo-200 text-indigo-700 font-bold text-sm bg-indigo-50 active:scale-[.99] disabled:opacity-60')}
      style={style}>
      {busy
        ? <span className="w-4 h-4 rounded-full border-2 border-current border-t-transparent animate-spin" />
        : <FiCrosshair size={compact ? 20 : 16} />}
      {!compact && <span>{busy ? 'Finding you…' : label}</span>}
    </button>
  );
}
