// One place that asks the phone for its current location — used by every "Use my current location" button.
// Works in the browser, the Android app (Trusted Web Activity) and the iPhone app (WKWebView).
//  • never hangs: some in-app web views never call back, so a timer of our own always settles the promise
//  • remembers the last fix (localStorage) so nearby shops can show instantly next time
const KEY = 'eptomart_device_loc';

export const getCachedLocation = (maxAgeMs = 30 * 60 * 1000) => {
  try { const v = JSON.parse(localStorage.getItem(KEY) || 'null'); return v && Date.now() - v.at < maxAgeMs ? { lat: v.lat, lng: v.lng } : null; } catch { return null; }
};

export function getDeviceLocation({ timeout = 10000, maximumAge = 60000, highAccuracy = true } = {}) {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) return reject({ code: 'unsupported' });
    let done = false;
    const finish = (fn, v) => { if (done) return; done = true; clearTimeout(watchdog); fn(v); };
    const watchdog = setTimeout(() => finish(reject, { code: 'timeout' }), timeout + 3000);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const loc = { lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy };
        try { localStorage.setItem(KEY, JSON.stringify({ lat: loc.lat, lng: loc.lng, at: Date.now() })); } catch { /* ignore */ }
        finish(resolve, loc);
      },
      (err) => finish(reject, { code: err?.code === 1 ? 'denied' : err?.code === 3 ? 'timeout' : 'unavailable' }),
      { enableHighAccuracy: highAccuracy, timeout, maximumAge },
    );
  });
}

// Is location already allowed? (true / false / null = unknown — Safari/iOS app can't tell)
export async function locationPermission() {
  try { const s = await navigator.permissions?.query({ name: 'geolocation' }); return s ? s.state : null; } catch { return null; }
}

const isIOS = () => /iPhone|iPad|iPod/i.test(navigator.userAgent);
export function locationErrorMessage(err) {
  switch (err?.code) {
    case 'denied':
      return isIOS()
        ? 'Location is switched off for Eptomart. Open Settings → Eptomart → Location and choose “While Using the App”.'
        : 'Location is switched off for Eptomart. Open Settings → Apps → Eptomart → Permissions → Location and allow it.';
    case 'timeout': return 'Could not get your location in time. Please go to an open area or turn on GPS, then try again.';
    case 'unsupported': return 'This device cannot share its location. Please search your area instead.';
    default: return 'Could not find your location. Please turn on GPS / Location and try again.';
  }
}
