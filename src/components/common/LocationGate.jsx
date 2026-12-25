// App-wide delivery-location onboarding, the way the best quick-commerce apps do it:
//  1. First visit (signed in or not): a friendly "why we need it" sheet BEFORE the system permission prompt
//     (a cold browser prompt gets denied far more often).
//  2. Allowed → current location becomes the delivery location and stays fresh quietly while it is "current".
//  3. Denied / unavailable → a calm sheet with "Choose on map" instead of a dead end.
//  4. A saved address / map pin the customer picked is never overwritten; asked again at most once a week.
import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { getDeliveryLocation, setDeliveryLocation, reverseShort } from '../../utils/expressLocation';
import { getDeviceLocation, locationPermission, locationErrorMessage } from '../../utils/deviceLocation';

const SKIP = /^\/(admin|owner|procurement|seller|login|register|express\/location|koyambedu\/location)/;
const ASKED_KEY = 'loc_gate_asked';
const WEEK = 7 * 24 * 60 * 60 * 1000;
const askedRecently = () => { try { return Date.now() - Number(localStorage.getItem(ASKED_KEY) || 0) < WEEK; } catch { return false; } };
const markAsked = () => { try { localStorage.setItem(ASKED_KEY, String(Date.now())); } catch { /* ignore */ } };

export default function LocationGate() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [sheet, setSheet] = useState(null); // null | 'ask' | 'denied'
  const [busy, setBusy] = useState(false);
  const ran = useRef(false);

  const locate = async ({ quiet = false } = {}) => {
    try {
      const { lat, lng } = await getDeviceLocation({ timeout: 8000, maximumAge: 5 * 60 * 1000, highAccuracy: false });
      const label = await reverseShort(lat, lng);
      const again = getDeliveryLocation();
      if (again && again.source !== 'current') return true;               // they chose something else meanwhile
      const changed = !again || again.label !== (label || again.label);
      setDeliveryLocation({ source: 'current', label: label || again?.label || 'Current location', lat, lng, auto: true });
      if (!quiet || changed) toast.success(`Delivering to ${label || 'your current location'}`);
      return true;
    } catch (e) {
      if (!quiet) toast.error(locationErrorMessage(e));
      return e?.code === 'denied' ? 'denied' : false;
    }
  };

  useEffect(() => {
    if (SKIP.test(pathname) || ran.current) return;
    ran.current = true;
    (async () => {
      const cur = getDeliveryLocation();
      if (cur && cur.source !== 'current') return;                         // their own choice stays
      const perm = await locationPermission();                             // 'granted' | 'denied' | 'prompt' | null (unknown)
      if (cur && Date.now() - (cur.at || 0) < 10 * 60 * 1000) return;      // fresh enough
      if (perm === 'granted' || cur) { locate({ quiet: true }); return; }  // already allowed / refreshing → no sheet
      if (askedRecently()) return;
      setSheet(perm === 'denied' ? 'denied' : 'ask');
    })();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  const close = () => { markAsked(); setSheet(null); };
  const allow = async () => {
    setBusy(true);
    const r = await locate();
    setBusy(false);
    if (r === true) { markAsked(); setSheet(null); } else setSheet('denied');
  };
  const manual = () => { markAsked(); setSheet(null); navigate('/express/location'); };

  if (!sheet) return null;
  return (
    <div className="fixed inset-0 z-[9995] flex items-end justify-center bg-black/45" onClick={close}>
      <div className="w-full max-w-md bg-white rounded-t-3xl px-5 pt-5 shadow-2xl" onClick={e => e.stopPropagation()}
        style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 20px)' }}>
        <div className="mx-auto mb-4 w-10 h-1 rounded-full bg-gray-200" />
        <div className="w-14 h-14 rounded-2xl bg-indigo-50 flex items-center justify-center text-3xl mb-3">📍</div>
        {sheet === 'ask' ? (
          <>
            <h2 className="text-lg font-black text-gray-900">Find shops near you</h2>
            <p className="text-sm text-gray-500 mt-1">Allow location so we can show the closest shops, real delivery times and accurate delivery charges. We only use it while you shop.</p>
            <button onClick={allow} disabled={busy} className="mt-4 w-full py-3 rounded-xl bg-indigo-600 text-white font-black text-sm active:scale-[0.98] disabled:opacity-60">
              {busy ? 'Finding you…' : 'Use my current location'}
            </button>
          </>
        ) : (
          <>
            <h2 className="text-lg font-black text-gray-900">Location is off</h2>
            <p className="text-sm text-gray-500 mt-1">Turn it on in your phone's Settings → Eptomart → Location to see nearby shops automatically. You can also pick your delivery spot on the map.</p>
            <button onClick={allow} disabled={busy} className="mt-4 w-full py-3 rounded-xl bg-indigo-600 text-white font-black text-sm active:scale-[0.98] disabled:opacity-60">
              {busy ? 'Checking…' : 'I turned it on — try again'}
            </button>
          </>
        )}
        <button onClick={manual} className="mt-2 w-full py-3 rounded-xl border border-gray-200 text-gray-800 font-bold text-sm active:scale-[0.98]">Choose on map / saved address</button>
        <button onClick={close} className="mt-1 w-full py-2.5 text-xs font-semibold text-gray-400">Not now</button>
      </div>
    </div>
  );
}
