// Express delivery location — "Delivering to …" like every quick-commerce app.
// Default is the customer's CURRENT location; saved address / map pin are the alternatives.
import api from './api';
import { getDeviceLocation } from './deviceLocation';

const KEY = 'express_delivery_loc';
export const SOURCE_TEXT = { current: 'Current location', saved: 'Saved address', pin: 'Pinned on map' };

export const getDeliveryLocation = () => { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; } };
// ONE delivery location for the whole app: Express and Koyambedu Daily share it (kbd_coords / kbd_area mirror it),
// so the customer sets it once and it stays until they change it.
export const setDeliveryLocation = (loc) => {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...loc, at: Date.now() }));
    if (loc?.lat != null && loc?.lng != null) {
      localStorage.setItem('kbd_coords', JSON.stringify({ lat: loc.lat, lng: loc.lng }));
      if (loc.label) localStorage.setItem('kbd_area', loc.label);
    }
    window.dispatchEvent(new Event('express-loc'));
  } catch { /* ignore */ }
};

let mapsPromise = null;
function loadMaps() {
  if (window.google?.maps) return Promise.resolve();
  if (mapsPromise) return mapsPromise;
  mapsPromise = api.get('/eptofresh/maps/config').then(({ data }) => new Promise((resolve, reject) => {
    if (!data.key) return reject(new Error('No key'));
    const cb = '__gmExpressLoc_' + Date.now();
    window[cb] = () => { resolve(); delete window[cb]; };
    const s = document.createElement('script');
    s.src = `https://maps.googleapis.com/maps/api/js?key=${data.key}&libraries=places&callback=${cb}`;
    s.async = true; s.onerror = reject; document.head.appendChild(s);
  })).catch((e) => { mapsPromise = null; throw e; });
  return mapsPromise;
}

// "Valasaravakkam, Chennai" from coordinates (null when it can't be worked out)
export function reverseShort(lat, lng) {
  return loadMaps().then(() => new Promise((resolve) => {
    new window.google.maps.Geocoder().geocode({ location: { lat, lng } }, (results, status) => {
      if (status !== 'OK' || !results?.length) return resolve(null);
      const comps = results[0].address_components || [];
      const pick = (...types) => comps.find(c => types.some(t => c.types.includes(t)))?.long_name;
      const area = pick('sublocality_level_1', 'sublocality', 'neighborhood') || pick('locality');
      const city = pick('locality');
      resolve([area, city && city !== area ? city : null].filter(Boolean).join(', ') || null);
    });
  })).catch(() => null);
}

// Full postal address from coordinates (street, area, city, state, PINCODE) — used to pre-fill new addresses so the
// customer never has to type what the phone already knows. Returns null if it can't be worked out.
export function reverseFull(lat, lng) {
  return loadMaps().then(() => new Promise((resolve) => {
    new window.google.maps.Geocoder().geocode({ location: { lat, lng } }, (results, status) => {
      if (status !== 'OK' || !results?.length) return resolve(null);
      // the first result with a postal code is the most complete one
      const best = results.find(r => (r.address_components || []).some(c => c.types.includes('postal_code'))) || results[0];
      const comps = best.address_components || [];
      const pick = (...types) => comps.find(c => types.some(t => c.types.includes(t)))?.long_name || '';
      const street = [pick('street_number'), pick('route')].filter(Boolean).join(' ');
      const premise = pick('premise', 'subpremise');
      const area = pick('sublocality_level_1', 'sublocality', 'neighborhood');
      const city = pick('locality') || pick('administrative_area_level_2');
      const state = pick('administrative_area_level_1');
      const pincode = pick('postal_code');
      resolve({
        line1: [premise, street].filter(Boolean).join(', ') || area || (best.formatted_address || '').split(',')[0],
        line2: street || premise ? area : '',
        area, city, state, pincode,
        label: [area, city && city !== area ? city : null].filter(Boolean).join(', ') || city || null,
        formatted: best.formatted_address || '',
      });
    });
  })).catch(() => null);
}

// GPS → nearest OPEN store (nearest first from the server). Saves the location as "Current location".
export async function locateNearest(opts) {
  const { lat, lng } = await getDeviceLocation({ timeout: 8000, ...opts });
  const [{ data }, label] = await Promise.all([api.get('/express/active-stores', { params: { lat, lng } }), reverseShort(lat, lng)]);
  const list = data.stores || [];
  const store = list[0] || null; // nearest store, open or closed — never silently swapped for another (shop page suggests open ones)
  const loc = { source: 'current', label: label || 'Current location', lat, lng };
  setDeliveryLocation(loc);
  return { loc, store };
}

// Fallback when GPS is off/denied: the customer's saved (default) address
export async function locateFromSavedAddress(addresses = [], { auto = true } = {}) {
  const addr = addresses.find(a => a.isDefault && a.lat != null && a.lng != null) || addresses.find(a => a.lat != null && a.lng != null);
  if (!addr) return null;
  const { data } = await api.get('/express/active-stores', { params: { lat: addr.lat, lng: addr.lng } });
  const list = data.stores || [];
  const store = list[0] || null;
  const loc = { source: 'saved', label: [addr.label, addr.areaName].filter(Boolean).join(' · ') || addr.addressLine1 || 'Saved address', lat: addr.lat, lng: addr.lng, auto };
  setDeliveryLocation(loc);
  return { loc, store };
}

// ~metres between two points (for "has the customer moved?")
export function metresBetween(a, b) {
  const R = 6371000, rad = (x) => x * Math.PI / 180;
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
