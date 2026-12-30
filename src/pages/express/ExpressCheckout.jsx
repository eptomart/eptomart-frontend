// ============================================
// EPTOMART EXPRESS — Checkout
// Address + delivery-slot selection + Razorpay payment. Mirrors the
// create→verify Razorpay pattern used by every other vertical's checkout
// (FruitBasketCheckout.jsx / KoyambeduCheckout.jsx are the reference
// implementations this was modeled on — neither is touched here).
//
// Address step now reuses the shared global SavedAddressPicker (the same
// component KoyambeduCheckout/FruitBasketCheckout/EptoFreshCheckout use)
// so a customer's already-saved addresses are one tap away, with a
// fallback manual-entry form for a new address.
//
// Delivery-slot step is Express-specific: unlike other verticals (which
// use a single admin-defined slot per day), Express offers several
// same-day windows (only ones still in the future) plus a next-day
// option, per the same-day-delivery business model.
// ============================================
import CheckoutExtras from '../../components/express/CheckoutExtras';
import { trackExpress } from '../../utils/expressTrack';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate, Link, useSearchParams } from 'react-router-dom';
import { FiSearch, FiZap, FiAlertTriangle, FiCheck, FiClock, FiPhoneCall, FiPauseCircle, FiChevronRight, FiEdit2 } from 'react-icons/fi';
import toast from 'react-hot-toast';
import api from '../../utils/api';
import { useExpressCart } from '../../context/ExpressCartContext';
import { useAuth } from '../../context/AuthContext';
import SavedAddressPicker from '../../components/common/SavedAddressPicker';
import { getDeliveryLocation, SOURCE_TEXT, reverseFull } from '../../utils/expressLocation';

// Geocoding (address text -> lat/lng) via Google Maps — same pattern as
// ExpressLocationPicker.jsx's own geocodeAddressText, duplicated locally
// rather than imported since that file doesn't export these. This is the
// PRIMARY source of coordinates for a manually-typed address, not a
// last-resort fallback: WKWebView's support for navigator.geolocation is
// known to be unreliable (the callback can simply never fire at all, no
// matter how correctly the Permissions-Policy header or JS code is
// written — see the watchdog-timeout workarounds elsewhere in this file
// and in ExpressShop.jsx). Geocoding the address text the customer already
// typed is a plain HTTPS API call with no device permission involved at
// all, so it works identically on every platform — Chrome, Android,
// iPhone — and needs nothing from the OS.
function loadGoogleMaps() {
  return new Promise((resolve, reject) => {
    if (window.google?.maps) { resolve(); return; }
    api.get('/eptofresh/maps/config')
      .then(({ data }) => {
        if (!data.key) { reject(new Error('No key')); return; }
        const cb = '__gmExpressCheckout_' + Date.now();
        window[cb] = () => { resolve(); delete window[cb]; };
        const s = document.createElement('script');
        s.src = `https://maps.googleapis.com/maps/api/js?key=${data.key}&libraries=places&callback=${cb}`;
        s.async = true;
        s.onerror = reject;
        document.head.appendChild(s);
      })
      .catch(reject);
  });
}
function geocodeAddressText({ addressLine, city, pincode }) {
  return loadGoogleMaps().then(() => new Promise(resolve => {
    const g = new window.google.maps.Geocoder();
    const text = [addressLine, city, pincode].filter(Boolean).join(', ');
    if (!text) { resolve(null); return; }
    g.geocode({ address: text }, (results, status) => {
      if (status !== 'OK' || !results?.length) { resolve(null); return; }
      const loc = results[0].geometry.location;
      resolve({ lat: loc.lat(), lng: loc.lng() });
    });
  })).catch(() => null);
}

function loadRazorpayScript() {
  return new Promise((resolve, reject) => {
    if (window.Razorpay) return resolve();
    const s = document.createElement('script');
    s.src = 'https://checkout.razorpay.com/v1/checkout.js';
    s.onload = resolve;
    s.onerror = () => reject(new Error('razorpay-script-failed'));
    document.body.appendChild(s);
  });
}

// Delivery windows + next-day availability are configured per store by the
// admin (ExpressStore.deliverySlots) so each store can offer only the
// windows it can actually staff, and opt in to next-day delivery
// independently of every other store. This fallback list is only used if a
// store hasn't got deliverySlots yet (e.g. a stale cached selection from
// before this feature existed) — it mirrors the schema's own defaults.
const DEFAULT_WINDOWS = [
  { startHour: 9,  endHour: 12, label: '9:00 AM - 12:00 PM', enabled: true },
  { startHour: 12, endHour: 15, label: '12:00 PM - 3:00 PM', enabled: true },
  { startHour: 15, endHour: 18, label: '3:00 PM - 6:00 PM', enabled: true },
  { startHour: 18, endHour: 21, label: '6:00 PM - 9:00 PM', enabled: true },
];

// Delivery windows (9am, 12pm, etc.) are defined in IST — the store's own
// timezone — but a customer's device clock/timezone can be set to anything
// (wrong system time, a phone set to a different region, etc.). Reading
// `new Date().getHours()` directly would then filter "today's" windows
// against the WRONG current hour and could silently leave zero slots
// available, with no obvious error to the customer. Computing the current
// IST wall-clock time explicitly, regardless of device settings, avoids that.
function getISTParts() {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hour12: false,
  });
  const parts = Object.fromEntries(fmt.formatToParts(new Date()).map(p => [p.type, p.value]));
  return {
    year: Number(parts.year), month: Number(parts.month), day: Number(parts.day),
    hourFraction: Number(parts.hour) + Number(parts.minute) / 60,
  };
}

function buildSlots(store) {
  const windows = (store?.deliverySlots?.windows?.length ? store.deliverySlots.windows : DEFAULT_WINDOWS)
    .filter(w => w.enabled !== false);
  // Defaults to true (not false) when a store has no deliverySlots saved yet
  // at all — matches the schema's own default and ensures an
  // admin-unconfigured store never dead-ends with zero delivery options.
  const nextDayEnabled = store?.deliverySlots?.nextDayEnabled ?? true;

  const { year, month, day, hourFraction } = getISTParts();
  const pad = (n) => String(n).padStart(2, '0');
  const todayStr = `${year}-${pad(month)}-${pad(day)}`;
  const tomorrow = new Date(Date.UTC(year, month - 1, day + 1));
  const tomorrowStr = tomorrow.toISOString().slice(0, 10);

  // Only windows still ahead of "now" (IST) are offered for today.
  // A window that has already STARTED (we're inside it) can't be promised any more — it stays visible
  // but disabled, so the customer sees why (Quick Delivery or the next window are the options).
  const todaySlots = windows
    .filter(w => w.endHour > hourFraction)
    .map(w => ({ date: todayStr, label: w.label, isNextDay: false, key: `today-${w.label}`, disabled: w.startHour <= hourFraction }));

  // Tomorrow offers every enabled window regardless of current time.
  const tomorrowSlots = nextDayEnabled
    ? windows.map(w => ({ date: tomorrowStr, label: w.label, isNextDay: true, key: `tomorrow-${w.label}` }))
    : [];

  return { todaySlots, tomorrowSlots, todayStr, nextDayEnabled };
}

export default function ExpressCheckout() {
  const navigate = useNavigate();
  const { selectedStore, setSelectedStore, cart, fetchCart, clearCart } = useExpressCart();
  const { user } = useAuth();
  // Sub-stores set to "separate checkout": the cart is paid in parts, one group at a time (?group=main | <subStoreId>)
  const [groupParams, setGroupParams] = useSearchParams();
  const group = groupParams.get('group') || (cart.groups?.length === 1 ? cart.groups[0].key : null);

  const [selectedAddrId, setSelectedAddrId] = useState(null);
  const [address, setAddress] = useState({ name: '', phone: '', addressLine: '', city: '', pincode: '' });
  const [showManualForm, setShowManualForm] = useState(true);

  // re-evaluate which windows have started, once a minute (declared BEFORE the memo that depends on it)
  const [clockTick, setClockTick] = useState(0);
  useEffect(() => { const t = setInterval(() => setClockTick(n => n + 1), 60000); return () => clearInterval(t); }, []);
  const { todaySlots, tomorrowSlots, todayStr, nextDayEnabled } = useMemo(() => buildSlots(selectedStore), [selectedStore, clockTick]);
  const [slot, setSlot] = useState(null);

  // Device location, captured once on mount as a fallback source of
  // coordinates for customers who type a manual address (which has no
  // lat/lng fields at all) and have no saved address with coordinates
  // either — without this, the delivery-address lat/lng silently fell back
  // all the way to the STORE's own location (see getQuote/placeOrder
  // below), which always computes as ~0 km from the store regardless of
  // where the customer actually is, and also means the ETA-fallback effect
  // below never has real coordinates to call /eta with, so "Quick
  // Delivery" never appears for these customers. Uses the same
  // watchdog-timeout pattern as ExpressShop's own ETA refresh, since
  // getCurrentPosition's callback can simply never fire in the installed
  // app's WKWebView when permission was never requested via a direct tap.
  const [deviceCoords, setDeviceCoords] = useState(null);
  useEffect(() => {
    if (!navigator.geolocation) return;
    let cancelled = false;
    const watchdog = setTimeout(() => {}, 4000); // no fallback needed here — just avoid a hanging callback
    navigator.geolocation.getCurrentPosition(
      (pos) => { clearTimeout(watchdog); if (!cancelled) setDeviceCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude }); },
      () => clearTimeout(watchdog),
      { maximumAge: 5 * 60 * 1000, timeout: 5000 },
    );
    return () => { cancelled = true; clearTimeout(watchdog); };
  }, []);

  // Geocode the typed/selected address text itself — the PRIMARY source of
  // coordinates (ahead of device geolocation), since it needs no device
  // permission at all and works identically on every platform. Debounced so
  // it doesn't fire on every keystroke while the customer is still typing.
  const [geocodedCoords, setGeocodedCoords] = useState(null);
  useEffect(() => {
    if (address.lat != null && address.lng != null) { setGeocodedCoords(null); return; } // already have real coords, nothing to geocode
    if (!address.addressLine) return;
    let cancelled = false;
    const t = setTimeout(() => {
      geocodeAddressText(address).then(coords => { if (!cancelled && coords) setGeocodedCoords(coords); });
    }, 600);
    return () => { cancelled = true; clearTimeout(t); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [address.addressLine, address.city, address.pincode, address.lat, address.lng]);

  // Admin's distance-based quick-delivery estimate for this store (e.g.
  // "~30 min") — shown as the fast, recommended path, with the specific
  // time-window slots below it as the alternative for anyone who wants to
  // schedule for later today instead.
  //
  // Deliberately NOT auto-selected: every checkout should land the customer
  // on the slot-selection screen first and require an explicit tap (Quick
  // Delivery or a specific window) before moving on to the address step —
  // auto-picking Quick Delivery the instant its ETA loaded used to skip
  // straight past this screen for anyone with a known ETA, which is the
  // normal case, so most customers never actually saw it as a real choice.
  // Pre-book sections: customer picks a FUTURE date (owner-set window) + time window — no Quick Delivery, no same-day
  const groupInfo = cart.groups?.find(g => g.key === group) || null;
  const prebook = groupInfo?.mode === 'prebook' ? groupInfo : null;          // future date only
  const both = groupInfo?.mode === 'both' ? groupInfo : null;                // same-day OR a future date
  const prebookDays = useMemo(() => {
    const pb = prebook || both;
    if (!pb) return [];
    const windows = (selectedStore?.deliverySlots?.windows?.length ? selectedStore.deliverySlots.windows : DEFAULT_WINDOWS).filter(w => w.enabled !== false);
    const { year, month, day } = getISTParts();
    const out = [];
    for (let n = pb.minDays || 1; n <= (pb.maxDays || 3); n++) {
      const d = new Date(Date.UTC(year, month - 1, day + n));
      const date = d.toISOString().slice(0, 10);
      const dayLabel = d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
      out.push({ date, dayLabel, slots: windows.map(w => ({ date, label: w.label, isNextDay: true, dayLabel, key: `pre-${date}-${w.label}` })) });
    }
    return out;
  }, [prebook?.minDays, prebook?.maxDays, both?.minDays, both?.maxDays, selectedStore]);
  const quickEtaMinutes = selectedStore?.estimatedDeliveryMinutes ?? null;
  const quickSlot = !prebook && quickEtaMinutes != null
    ? { key: 'quick', label: `Quick Delivery (~${quickEtaMinutes} min)`, date: todayStr, isNextDay: false, isQuick: true }
    : null;

  // Best available coordinates, recomputed fresh every render rather than
  // ever being written INTO address.lat/lng — the first version of this fix
  // baked the fallback directly into handleSelectSaved's setAddress call,
  // which meant a saved address with no coordinates got permanently
  // "poisoned" with the store's own location the moment it was selected
  // (usually on mount, before device geolocation had any chance to
  // resolve). Once address.lat held a non-null value, the old effect's
  // `address.lat == null` guard was false forever, so it could never
  // switch to the better deviceCoords source even after geolocation
  // resolved a few seconds later — silently killing the Quick Delivery ETA
  // for exactly the customers this was meant to fix. Deriving it fresh each
  // render instead means it automatically improves as better sources
  // become available: saved/typed coordinates > geocoded address text >
  // device location (least reliable in WKWebView) > store's own location
  // as the very last resort.
  // The ORDER is priced / range-checked on the DELIVERY ADDRESS only — never on the customer's phone position or the
  // store's own location (that always measured ~0 km and let out-of-range addresses order). No coordinates → the
  // server asks them to pin the address.
  const effectiveLat = address.lat ?? geocodedCoords?.lat;
  const effectiveLng = address.lng ?? geocodedCoords?.lng;
  // (ETA badge only: fall back to where the phone is, purely for display)
  const etaLat = effectiveLat ?? deviceCoords?.lat ?? selectedStore?.location?.lat;
  const etaLng = effectiveLng ?? deviceCoords?.lng ?? selectedStore?.location?.lng;

  // If the store's ETA was never populated (e.g. the customer reached
  // checkout without ExpressShop's own ETA refresh ever resolving — common
  // in the installed app's WKWebView, where navigator.geolocation's
  // callback can simply never fire if permission was never requested via a
  // direct user tap), fall back to the actual delivery address coordinates
  // the moment they're known here. This is more reliable than device
  // geolocation anyway, since it's the real delivery point.
  useEffect(() => {
    if (!selectedStore?._id || selectedStore.estimatedDeliveryMinutes != null) return;
    if (etaLat == null || etaLng == null) return;
    api.get(`/express/stores/${selectedStore._id}/eta`, { params: { lat: etaLat, lng: etaLng } })
      .then(({ data }) => setSelectedStore({ ...selectedStore, distanceKm: data.distanceKm, estimatedDeliveryMinutes: data.estimatedDeliveryMinutes }))
      .catch(() => {});
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedStore?._id, selectedStore?.estimatedDeliveryMinutes, etaLat, etaLng]);

  // Coupon — same universal /coupon/validate flow every other vertical's
  // checkout uses (Koyambedu/FruitBasket/EptoFresh), scoped to
  // platform: 'express'. The quote endpoint re-validates it server-side too,
  // so a stale/expired code typed here never over/under-charges the actual
  // amount paid.
  const [couponCode, setCouponCode] = useState('');
  const [couponApplied, setCouponApplied] = useState(null); // { code, discount }
  const [couponLoading, setCouponLoading] = useState(false);
  const [extras, setExtras] = useState({ substitutionPref: 'call', deliveryInstructions: [], deliveryNote: '', landmark: '' });
  const [giftMessage, setGiftMessage] = useState('');
  useEffect(() => { if (selectedStore?._id) trackExpress(user, 'checkout_view', { storeId: selectedStore._id, page: '/express/checkout' }); }, [user, selectedStore?._id]);

  // Express wallet (refunds from declined items land here) + where future
  // refunds should go: back to the wallet (instant) or the original payment.
  const [useWallet, setUseWallet] = useState(false);
  const refundPreference = 'wallet'; // refunds always land in the wallet; the customer can send them to the original payment from My Orders

  const [quote, setQuote] = useState(null);
  const [quoting, setQuoting] = useState(false);
  const [placing, setPlacing] = useState(false);
  // Special-case errors from /express/quote and /express/orders/create-razorpay:
  // outOfRange -> show a "call us for a custom order" CTA instead of a generic toast;
  // storePaused -> show a busy banner instead of a generic toast.
  const [checkoutBlock, setCheckoutBlock] = useState(null); // { type: 'outOfRange'|'storePaused', message, distanceKm, maxDeliveryDistanceKm, customOrderPhone }

  // `cart` defaults to itemCount: 0 until fetchCart() resolves — without
  // cartChecked gating the redirect below, a fresh mount of this page (page
  // reload, deep link, webview reload) would read that default as "cart is
  // empty" and bounce straight to /express/shop before the fetch could prove
  // otherwise, even when the customer genuinely has items in their cart.
  const [cartChecked, setCartChecked] = useState(false);
  useEffect(() => { fetchCart().finally(() => setCartChecked(true)); }, []);

  // Load the Razorpay widget script as soon as this page opens rather than
  // waiting for the Pay tap — on a slow mobile connection that first script
  // fetch could otherwise add a visible delay (or, worse, briefly make a tap
  // on Pay look like it did nothing) between the tap and the payment sheet
  // actually appearing. By the time the customer reaches Pay, window.Razorpay
  // is normally already available and loadRazorpayScript() below resolves
  // instantly.
  useEffect(() => { loadRazorpayScript().catch(() => {}); }, []);

  // Live hold status + visit beacon. The hold banner used to appear only after
  // an address AND slot were filled and a quote was attempted — most customers
  // never saw it. Fetch the store's live status on open and show it at once.
  const [liveHold, setLiveHold] = useState(null); // { message } | null
  // Checkout is always for the store the CART belongs to (that's what the
  // server prices and gates on), which can differ from the store currently
  // being browsed if the customer switched stores without adding anything.
  const cartStoreId = String(cart.store?._id || cart.store || '');
  const storeMismatch = !!cartStoreId && !!selectedStore?._id && cartStoreId !== String(selectedStore._id) && cart.itemCount > 0;
  useEffect(() => {
    api.post('/express/visit', { page: '/checkout' }).catch(() => {});
    const checkId = cartStoreId || selectedStore?._id;
    if (!checkId) return;
    api.get('/express/active-stores')
      .then(({ data }) => {
        const s = (data.stores || []).find(x => String(x._id) === String(checkId));
        setLiveHold(s?.isPaused ? { message: s.pauseMessage } : null);
      })
      .catch(() => {});
  }, [selectedStore?._id, cartStoreId]);

  useEffect(() => {
    if (!selectedStore?._id) { navigate('/express/location'); return; }
    if (cartChecked && !cart.itemCount) navigate('/express/shop');
  }, [selectedStore, cart.itemCount, cartChecked]);

  // Default to the customer's saved default address, if any, so most
  // customers never have to type an address at all.
  // "Delivering to" from the shop screen. When it is the customer's CURRENT location (or a map pin), that is the
  // default delivery point here too — they only add flat/house details; saved addresses stay one tap away.
  const deliveryLoc = getDeliveryLocation();
  const useLocDefault = !!deliveryLoc && (deliveryLoc.source === 'current' || deliveryLoc.source === 'pin') && deliveryLoc.lat != null && deliveryLoc.lng != null;
  const handleSelectCurrent = () => {
    const addrs = user?.addresses || [];
    const def = addrs.find(a => a.isDefault) || addrs[0] || {};
    const parts = String(deliveryLoc?.label || '').split(',').map(s => s.trim()).filter(Boolean);
    setSelectedAddrId('current');
    setShowManualForm(true);
    setAddress({
      name: def.fullName || user?.name || '', phone: def.phone || user?.phone || '',
      addressLine: deliveryLoc?.label || '', city: parts.length > 1 ? parts[parts.length - 1] : (def.city || ''), pincode: '',
      lat: deliveryLoc.lat, lng: deliveryLoc.lng,
    });
    setQuote(null);
    // then fill the full street address + PINCODE from the coordinates, so nothing needs typing
    reverseFull(deliveryLoc.lat, deliveryLoc.lng).then(full => {
      if (!full) return;
      setAddress(a => (a.lat === deliveryLoc.lat && a.lng === deliveryLoc.lng && !a.pincode)
        ? { ...a, addressLine: [full.line1, full.line2].filter(Boolean).join(', ') || a.addressLine, city: full.city || a.city, pincode: full.pincode || a.pincode }
        : a);
    });
  };
  useEffect(() => {
    const addrs = user?.addresses || [];
    if (useLocDefault) { handleSelectCurrent(); return; }
    if (!addrs.length) { setShowManualForm(true); return; }
    const def = addrs.find(a => a.isDefault) || addrs[0];
    setShowManualForm(false);
    handleSelectSaved(def);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const handleSelectSaved = (addr) => {
    setSelectedAddrId(String(addr._id));
    setShowManualForm(false);
    setAddress({
      name: addr.fullName || '', phone: addr.phone || '',
      addressLine: [addr.addressLine1, addr.addressLine2].filter(Boolean).join(', '),
      city: addr.city || '', pincode: addr.pincode || '',
      // Deliberately NOT falling back to store/device coordinates here —
      // keep address.lat/lng exactly what this saved address actually has
      // (possibly undefined), so effectiveLat/effectiveLng above can keep
      // substituting a better source as one becomes available instead of
      // this being locked in permanently the moment the address is picked.
      lat: addr.lat, lng: addr.lng,
    });
    setQuote(null);
  };

  const handleNewAddress = () => {
    setSelectedAddrId(null);
    setShowManualForm(true);
    setAddress({ name: '', phone: '', addressLine: '', city: '', pincode: '' });
    setQuote(null);
  };

  // Price is fetched automatically (see the debounced effect below) the
  // moment the address is filled in and a slot is picked — there's nothing
  // left for the customer to decide by pressing a separate "Get Price"
  // button, so that extra step was removed. silent=true (the auto-trigger
  // path) skips the "please fill this in" toasts, since those fields are
  // simply not ready yet rather than something the customer did wrong.
  const getQuote = async ({ silent = false } = {}) => {
    if (!address.addressLine || !address.phone || !address.name) {
      if (!silent) toast.error('Please fill in name, phone and address');
      return;
    }
    if (!slot) {
      if (!silent) toast.error('Please pick a delivery slot');
      return;
    }
    setQuoting(true);
    setCheckoutBlock(null);
    try {
      const { data } = await api.post('/express/quote', {
        deliveryAddress: { ...address, lat: effectiveLat, lng: effectiveLng },
        couponCode: couponApplied?.code || undefined,
        useWallet, group: group || undefined,
      });
      setQuote(data);
      // Server is the source of truth — if the coupon didn't actually apply
      // (expired/limit reached since it was validated), drop it from the UI
      // too instead of showing a discount that isn't real.
      if (couponApplied && !data.couponCode) setCouponApplied(null);
    } catch (err) {
      const d = err?.response?.data;
      if (d?.outOfRange) {
        setCheckoutBlock({ type: 'outOfRange', message: d.message, distanceKm: d.distanceKm, maxDeliveryDistanceKm: d.maxDeliveryDistanceKm, customOrderPhone: d.customOrderPhone });
      } else if (d?.storePaused) {
        setCheckoutBlock({ type: 'storePaused', message: d.message });
      } else {
        // Every other failure (network drop/timeout, 401, 500, a plain
        // validation error from the backend) used to fall through to a
        // toast that was suppressed on the auto-trigger path (silent=true)
        // — leaving the customer staring at a blank screen with no
        // feedback at all once "Calculating price…" disappeared, which is
        // far more likely to happen on a flaky mobile connection (in-app)
        // than on a desktop Chrome tab. Always render something persistent
        // instead of relying on a toast that can be missed or suppressed.
        setCheckoutBlock({
          type: 'error',
          message: !err.response
            ? 'Could not reach the server — check your internet connection and try again.'
            : (d?.message || 'Could not price your order. Please try again.'),
        });
      }
    } finally {
      setQuoting(false);
    }
  };

  const handleApplyCoupon = async (forced) => {
    const code = (typeof forced === 'string' ? forced : couponCode).trim();
    if (!code) return;
    setCouponLoading(true);
    try {
      const { data } = await api.post('/coupon/validate', {
        code, orderAmount: quote?.subtotal || 0, platform: 'express',
      });
      if (data.success) {
        setCouponApplied({ code: data.coupon.code, discount: data.discount });
        setCouponCode(data.coupon.code);
        toast.success(`Coupon applied! ₹${data.discount.toFixed(2)} off`);
      }
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Invalid coupon');
      setCouponApplied(null);
    } finally {
      setCouponLoading(false);
    }
  };

  const removeCoupon = () => { setCouponApplied(null); setCouponCode(''); };

  // Auto-price as soon as name + phone + address + a delivery slot are all
  // in place — debounced so it doesn't fire on every keystroke while the
  // customer is still typing their address.
  useEffect(() => {
    if (!address.name || !address.phone || !address.addressLine || !slot) return;
    const t = setTimeout(() => { getQuote({ silent: true }); }, 600);
    return () => clearTimeout(t);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [address.name, address.phone, address.addressLine, address.city, address.pincode, slot, couponApplied, useWallet]);

  const placeOrder = async () => {
    if (!quote) return toast.error('Please get a quote first');
    if (!slot) return toast.error('Please pick a delivery slot');
    setPlacing(true);
    try {
      const { data } = await api.post('/express/orders/create-razorpay', {
        deliveryAddress: { ...address, landmark: extras.landmark, lat: effectiveLat, lng: effectiveLng },
        notes: giftMessage.trim() ? `Gift message: ${giftMessage.trim()}` : undefined,
        substitutionPref: extras.substitutionPref, deliveryInstructions: extras.deliveryInstructions, deliveryNote: extras.deliveryNote,
        deliverySlot: { date: slot.date, label: slot.label, isNextDay: slot.isNextDay },
        couponCode: couponApplied?.code || undefined,
        useWallet, refundPreference, group: group || undefined,
      });

      // Fully paid from the Express wallet — no card payment needed
      if (data.walletOnly) {
        toast.success('Order placed using your wallet!');
        navigate('/express/my-orders');
        return;
      }

      if (data.demoMode) {
        await api.post('/express/orders/verify-payment', {
          orderId: data.orderId, razorpayOrderId: data.rzpOrderId,
          razorpayPaymentId: `demo_pay_${Date.now()}`, razorpaySignature: 'demo',
        });
        toast.success('Order placed!');
        navigate('/express/my-orders');
        return;
      }

      try {
        await loadRazorpayScript();
      } catch {
        // Most likely cause on a phone: no/flaky internet right at this
        // moment, or the script request got blocked (ad/tracker blocker,
        // restrictive network). Surface this distinctly from a generic
        // failure so it's clear retrying (once online) is the fix.
        toast.error('Could not load the payment screen — check your internet connection and try again.');
        setPlacing(false);
        return;
      }
      if (!window.Razorpay) {
        // Script reported success but the global still isn't there — treat
        // the same as a load failure rather than letting the tap silently
        // do nothing.
        toast.error('Payment screen failed to load. Please try again.');
        setPlacing(false);
        return;
      }

      let settled = false;
      // The payment can succeed while the app never hears back (UPI app switch, flaky network). Ask the server to re-check with
      // Razorpay a few times so the order confirms itself instead of sitting at "payment pending".
      const syncUntilPaid = async () => {
        for (let i = 0; i < 8; i++) {
          try {
            const { data: r } = await api.post(`/express/orders/${data.orderId}/sync-payment`);
            if (r.paymentStatus === 'paid') return true;
          } catch { /* retry */ }
          await new Promise(res => setTimeout(res, 3000));
        }
        return false;
      };
      const rzp = new window.Razorpay({
        key: data.keyId,
        amount: Math.round(data.amount * 100),
        currency: data.currency,
        order_id: data.rzpOrderId,
        name: 'Eptomart Express',
        description: 'Same-day delivery order',
        handler: async (resp) => {
          settled = true;
          try {
            await api.post('/express/orders/verify-payment', {
              orderId: data.orderId,
              razorpayOrderId: resp.razorpay_order_id,
              razorpayPaymentId: resp.razorpay_payment_id,
              razorpaySignature: resp.razorpay_signature,
            });
            toast.success('Order placed!');
            navigate('/express/my-orders');
          } catch {
            toast('Confirming your payment…', { icon: '⏳' });
            if (await syncUntilPaid()) { toast.success('Order placed!'); navigate('/express/my-orders'); }
            else { toast('Payment is being confirmed — it will update in My Orders shortly', { icon: 'ℹ️' }); navigate('/express/my-orders'); }
          } finally {
            setPlacing(false);
          }
        },
        modal: {
          // Without this, `placing` stayed true forever if the customer
          // closed the payment sheet without paying (button stuck showing
          // "Placing order…" until they refreshed the page).
          ondismiss: () => { if (!settled) { setPlacing(false); syncUntilPaid().then(ok => { if (ok) { toast.success('Payment received — order placed!'); navigate('/express/my-orders'); } }); } },
        },
        // Razorpay rejects some methods (UPI/cards) if the contact isn't a
        // clean number — normalise to +91XXXXXXXXXX like a typed-in phone.
        prefill: {
          name: address.name,
          contact: (() => { const d = String(address.phone || user?.phone || '').replace(/\D/g, '').slice(-10); return d.length === 10 ? `+91${d}` : undefined; })(),
          email: user?.email || undefined,
        },
        theme: { color: '#4f46e5' },
      });
      // Surface the REAL reason when Razorpay declines a payment (it used to
      // fail silently inside the sheet with nothing logged on our side).
      rzp.on('payment.failed', (resp) => {
        const e = resp?.error || {};
        console.error('[Razorpay payment.failed]', e);
        const reason = [e.description, e.reason && `(${e.reason})`, e.code && `[${e.code}]`].filter(Boolean).join(' ');
        toast.error(reason || 'Payment failed — please try another method', { duration: 8000 });
      });
      // Keep the button disabled (via `placing`, still true here) while the
      // payment sheet is open, instead of flipping back to normal the
      // instant open() returns — matches every other vertical's checkout
      // and avoids a tap landing on "Pay" again mid-flow.
      rzp.open();
    } catch (err) {
      const d = err?.response?.data;
      if (d?.outOfRange) {
        setCheckoutBlock({ type: 'outOfRange', message: d.message, distanceKm: d.distanceKm, maxDeliveryDistanceKm: d.maxDeliveryDistanceKm, customOrderPhone: d.customOrderPhone });
        setQuote(null);
      } else if (d?.storePaused) {
        setCheckoutBlock({ type: 'storePaused', message: d.message });
        setQuote(null);
      } else if (d?.belowMinOrder) {   // the store changed its minimum after this quote was made
        setQuote(q => q && ({ ...q, minOrderValue: d.minOrderValue, minOrderShortBy: d.minOrderShortBy }));
        toast.error(d.message);
      } else {
        console.error('[ExpressCheckout.placeOrder]', err);
        toast.error(d?.message || 'Failed to start checkout');
      }
      setPlacing(false);
    }
  };

  const SlotButton = ({ s }) => (
    <button
      disabled={s.disabled}
      onClick={() => { if (s.disabled) return; setSlot(s); setQuote(null); }}
      className={`px-3 py-2 rounded-xl border-2 text-xs font-bold text-left transition ${
        s.disabled ? 'border-gray-100 bg-gray-50 text-gray-300 cursor-not-allowed'
          : slot?.key === s.key ? 'border-indigo-500 bg-indigo-50 text-indigo-700' : 'border-gray-100 bg-white text-gray-600 hover:border-indigo-200'
      }`}
    >
      <span className={s.disabled ? 'line-through' : ''}>{s.label}</span>
      {s.disabled && <span className="block text-[9px] font-semibold normal-case text-gray-400 no-underline">Slot in progress</span>}
    </button>
  );

  if (cart.splitCheckout && !group) {
    return (
      <div className="max-w-lg mx-auto p-4 pb-6">
        <h1 className="text-xl font-black text-indigo-900 mb-1">Choose what to check out</h1>
        <p className="text-xs text-gray-500 mb-4">Some items in your cart are delivered as separate orders. Check out one at a time — the rest stay in your cart.</p>
        <div className="space-y-2.5">
          {cart.groups.map(g => (
            <button key={g.key} onClick={() => setGroupParams({ group: g.key })} className="w-full text-left bg-white border-2 border-indigo-100 rounded-2xl p-4 active:scale-[0.99] transition flex items-center gap-3">
              <span className="flex-1 min-w-0"><span className="block font-black text-gray-900">{g.name}</span><span className="block text-xs text-gray-500">{g.itemCount} item{g.itemCount > 1 ? 's' : ''} · ₹{g.subtotal}</span></span>
              <span className="text-xs font-black text-white bg-indigo-600 rounded-full px-4 py-2">Check out →</span>
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-lg mx-auto p-4 pb-6 fit-screen">
      <div className="flex items-center gap-2 mb-4">
        <FiZap className="text-amber-500" size={20} />
        <h1 className="text-xl font-black text-indigo-900">Checkout</h1>
        <Link to="/express?search=1" aria-label="Search Express" className="ml-auto w-9 h-9 rounded-full bg-indigo-50 flex items-center justify-center shrink-0"><FiSearch size={16} className="text-indigo-700" /></Link>
      </div>

      {/* ── Step 1: pick a delivery slot first — nothing else in checkout
          (address, pricing, payment) shows until this is chosen. ── */}
      {!slot ? (
        <div className="bg-white border rounded-xl p-4 mb-4">
          <h2 className="font-bold text-gray-700 text-sm mb-1 flex items-center gap-1.5"><FiClock size={14} /> Delivery Slot</h2>
          <p className="text-xs text-gray-400 mb-3">Select a delivery slot to continue to checkout.</p>

          {prebook && (
            <div className="mb-3">
              <p className="text-[11px] font-bold text-indigo-700 bg-indigo-50 rounded-lg px-3 py-2 mb-3">📅 {groupInfo.name} is delivered by pre-booking — choose the day and time you want it.</p>
              {prebookDays.map(d => (
                <div key={d.date} className="mb-3">
                  <p className="text-[10px] font-black uppercase tracking-wide text-gray-400 mb-1.5">{d.dayLabel}</p>
                  <div className="grid grid-cols-2 gap-2">{d.slots.map(s => <SlotButton key={s.key} s={s} />)}</div>
                </div>
              ))}
              {!prebookDays.length && <p className="text-xs text-gray-400">No pre-book dates are available right now.</p>}
            </div>
          )}

          {quickSlot && (
            <button onClick={() => { setSlot(quickSlot); setQuote(null); }}
              className="w-full mb-3 flex items-center gap-3 px-3 py-3 rounded-xl border-2 text-left transition border-emerald-100 bg-emerald-50/40 hover:border-emerald-300">
              <span className="w-9 h-9 rounded-full bg-emerald-500 flex items-center justify-center shrink-0">
                <FiZap size={16} className="text-white" />
              </span>
              <span>
                <span className="block font-black text-sm text-emerald-800">Quick Delivery</span>
                <span className="block text-xs text-emerald-600">Ready in ~{quickEtaMinutes} min — recommended</span>
              </span>
            </button>
          )}

          {prebook ? null : todaySlots.some(s => !s.disabled) ? (
            <div>
              <p className="text-[10px] font-black uppercase tracking-wide text-gray-400 mb-1.5">
                {quickSlot ? 'Or pick a time today' : 'Today'}
              </p>
              <div className="grid grid-cols-2 gap-2">
                {todaySlots.map(s => <SlotButton key={s.key} s={s} />)}
              </div>
            </div>
          ) : !quickSlot && (
            <p className="text-xs text-gray-400 mt-2">
              {nextDayEnabled ? 'No more same-day delivery windows left for today.' : 'No more same-day delivery windows left for today — please check back tomorrow.'}
            </p>
          )}

          {!prebook && !both && tomorrowSlots.length > 0 && (
            <div className={todaySlots.length > 0 || quickSlot ? 'mt-3 pt-3 border-t border-gray-100' : ''}>
              <p className="text-[10px] font-black uppercase tracking-wide text-gray-400 mb-1.5">Tomorrow</p>
              <div className="grid grid-cols-2 gap-2">
                {tomorrowSlots.map(s => <SlotButton key={s.key} s={s} />)}
              </div>
            </div>
          )}

          {both && prebookDays.length > 0 && (
            <div className="mt-3 pt-3 border-t border-gray-100">
              <p className="text-[11px] font-bold text-indigo-700 bg-indigo-50 rounded-lg px-3 py-2 mb-3">📅 Or pre-book for a later date</p>
              {prebookDays.map(d => (
                <div key={d.date} className="mb-3">
                  <p className="text-[10px] font-black uppercase tracking-wide text-gray-400 mb-1.5">{d.dayLabel}</p>
                  <div className="grid grid-cols-2 gap-2">{d.slots.map(s => <SlotButton key={s.key} s={s} />)}</div>
                </div>
              ))}
            </div>
          )}

          {!prebook && !both && !quickSlot && todaySlots.length === 0 && tomorrowSlots.length === 0 && (
            <p className="text-xs text-gray-400 mt-2">No delivery slots are available right now — please check back later.</p>
          )}
        </div>
      ) : (
        <>
          {/* Chosen slot, shown as a compact confirmation bar once checkout
              has moved on — tap to come back and change it. */}
          <button onClick={() => { setSlot(null); setQuote(null); }}
            className="w-full mb-4 flex items-center justify-between gap-2 px-4 py-3 rounded-xl border-2 border-indigo-100 bg-indigo-50 text-left">
            <span className="flex items-center gap-2 min-w-0">
              <FiClock size={15} className="text-indigo-600 shrink-0" />
              <span className="text-sm font-bold text-indigo-900 truncate">
                {slot.isQuick ? `Quick Delivery (~${quickEtaMinutes} min)` : `${slot.dayLabel || (slot.isNextDay ? 'Tomorrow' : 'Today')}, ${slot.label}`}
              </span>
            </span>
            <span className="flex items-center gap-1 text-xs font-bold text-indigo-600 shrink-0">
              <FiEdit2 size={12} /> Change
            </span>
          </button>

          <div className="bg-white border rounded-xl p-4 mb-4">
            <h2 className="font-bold text-gray-700 text-sm mb-2">Delivery Address</h2>
            {deliveryLoc && (
              <div className="flex items-center justify-between gap-2 bg-indigo-50 border border-indigo-100 rounded-lg px-3 py-2 mb-3">
                <div className="min-w-0">
                  <p className="text-[10px] font-semibold text-indigo-400 uppercase tracking-wide">Delivering to · {SOURCE_TEXT[deliveryLoc.source] || 'Your location'}</p>
                  <p className="text-sm font-bold text-gray-800 truncate">{deliveryLoc.label}</p>
                </div>
                <Link to="/express/shop" className="text-xs font-bold text-indigo-600 shrink-0">Change</Link>
              </div>
            )}
            {useLocDefault && (
              <button type="button" onClick={handleSelectCurrent}
                className={`w-full text-left border rounded-lg px-3 py-2 mb-2 text-sm font-semibold ${selectedAddrId === 'current' ? 'border-indigo-500 bg-indigo-50 text-indigo-700' : 'border-gray-200 text-gray-700'}`}>
                📍 Deliver to my current location{selectedAddrId === 'current' ? ' — add your flat / house no. & pincode below' : ''}
              </button>
            )}
            <SavedAddressPicker
              addresses={user?.addresses || []}
              selectedId={selectedAddrId}
              onSelect={handleSelectSaved}
              onNewAddress={handleNewAddress}
            />

            {showManualForm && (
              <div className="grid gap-3">
                <input placeholder="Full name" value={address.name} onChange={e => setAddress(a => ({ ...a, name: e.target.value }))} className="border rounded-lg px-3 py-2 text-sm" />
                <input placeholder="Phone" value={address.phone} onChange={e => setAddress(a => ({ ...a, phone: e.target.value }))} className="border rounded-lg px-3 py-2 text-sm" />
                <input placeholder="Address" value={address.addressLine} onChange={e => setAddress(a => ({ ...a, addressLine: e.target.value }))} className="border rounded-lg px-3 py-2 text-sm" />
                <div className="grid grid-cols-2 gap-3">
                  <input placeholder="City" value={address.city} onChange={e => setAddress(a => ({ ...a, city: e.target.value }))} className="border rounded-lg px-3 py-2 text-sm" />
                  <input placeholder="Pincode" value={address.pincode} onChange={e => setAddress(a => ({ ...a, pincode: e.target.value }))} className="border rounded-lg px-3 py-2 text-sm" />
                </div>
              </div>
            )}
          </div>
        </>
      )}

      {slot && quoting && (
        <div className="w-full mb-4 px-4 py-2.5 rounded-xl text-xs font-bold text-indigo-600 bg-indigo-50 flex items-center justify-center gap-2">
          <span className="w-3.5 h-3.5 rounded-full border-2 border-indigo-300 border-t-indigo-600 animate-spin" />
          Calculating price…
        </div>
      )}
      {!quoting && !quote && !checkoutBlock && slot && (!address.name || !address.phone || !address.addressLine) && (
        <p className="text-xs text-gray-400 mb-4 text-center">Add your delivery address above to see the price.</p>
      )}

      {storeMismatch && (
        <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 mb-4">
          <p className="font-bold text-blue-900 text-sm">Your cart is from a different store</p>
          <p className="text-xs text-blue-800 mt-0.5">
            These items were added from <b>{cart.storeName || 'another store'}</b>{cart.storeIsPaused ? ', which is on hold right now' : ''}, so checkout is for that store.
            You're now browsing <b>{selectedStore?.name}</b>. To order from {selectedStore?.name}, start a fresh cart.
          </p>
          <button onClick={async () => { await clearCart(); navigate('/express/shop'); }}
            className="mt-2 px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-bold">
            Clear cart &amp; shop {selectedStore?.name}
          </button>
        </div>
      )}

      {liveHold && checkoutBlock?.type !== 'storePaused' && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 mb-4 flex items-start gap-3">
          <FiPauseCircle className="text-amber-600 shrink-0 mt-0.5" size={18} />
          <div>
            <p className="font-bold text-amber-800 text-sm">Orders are on hold for now</p>
            <p className="text-xs text-amber-700 mt-0.5">{liveHold.message || 'This store is not taking orders at the moment. Your cart is saved — you can check out once we are back.'}</p>
            <button onClick={() => navigate('/koyambedu')}
              className="mt-2 text-xs font-black px-3 py-1.5 rounded-lg bg-green-600 text-white active:scale-95 transition">
              🛒 Order in bulk — Koyambedu Daily Wholesale
            </button>
          </div>
        </div>
      )}

      {checkoutBlock?.type === 'storePaused' && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 mb-4 flex items-start gap-3">
          <FiPauseCircle className="text-amber-600 shrink-0 mt-0.5" size={18} />
          <div>
            <p className="font-bold text-amber-800 text-sm">Orders are on hold for now</p>
            <p className="text-xs text-amber-700 mt-0.5">{checkoutBlock.message}</p>
            <p className="text-xs text-amber-600 mt-1.5">We've noted you're waiting — we'll call you once we're back online.</p>
            <button onClick={() => navigate('/koyambedu')}
              className="mt-2 text-xs font-black px-3 py-1.5 rounded-lg bg-green-600 text-white active:scale-95 transition">
              🛒 Order in bulk — Koyambedu Daily Wholesale
            </button>
          </div>
        </div>
      )}

      {slot && checkoutBlock?.type === 'error' && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 mb-4 flex items-start gap-3">
          <FiAlertTriangle className="text-red-600 shrink-0 mt-0.5" size={18} />
          <div className="flex-1">
            <p className="font-bold text-red-800 text-sm">Couldn't get your price</p>
            <p className="text-xs text-red-700 mt-0.5">{checkoutBlock.message}</p>
            <button onClick={() => getQuote()} className="mt-2 text-xs font-bold text-red-700 underline">
              Try again
            </button>
          </div>
        </div>
      )}

      {slot && checkoutBlock?.type === 'outOfRange' && (
        <div className="bg-indigo-50 border border-indigo-200 rounded-xl p-4 mb-4">
          <p className="font-bold text-indigo-900 text-sm">You're a bit far for regular delivery</p>
          <p className="text-xs text-indigo-700 mt-0.5">{checkoutBlock.message}</p>
          {checkoutBlock.customOrderPhone && (
            <a href={`tel:${checkoutBlock.customOrderPhone.replace(/\s+/g, '')}`}
              className="mt-3 inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-bold">
              <FiPhoneCall size={14} /> Call for a custom order: {checkoutBlock.customOrderPhone}
            </a>
          )}
        </div>
      )}

      {quote && (
        <div className="bg-white border rounded-xl p-4 mb-4">
          <div className="flex items-center justify-between mb-2">
            <h2 className="font-bold text-gray-700 text-sm">Order Summary</h2>
            {quote.estimatedDeliveryMinutes != null && (
              <span className="text-[11px] font-bold px-2 py-1 rounded-full bg-emerald-50 text-emerald-600">
                Delivery in ~{quote.estimatedDeliveryMinutes} min
              </span>
            )}
          </div>
          {quote.items.map((it, i) => (
            <div key={i} className="flex justify-between text-sm text-gray-600 mb-1">
              <span>{it.name} × {it.quantity}</span>
              <span>₹{it.lineTotal}</span>
            </div>
          ))}
          <div className="flex justify-between text-sm text-gray-600 pt-2 border-t mt-2">
            <span>Subtotal</span>
            <span>₹{quote.subtotal}</span>
          </div>
          <div className="flex justify-between text-sm text-gray-600 mb-1">
            <span>Delivery Fee{quote.distanceKm != null ? ` (${quote.distanceKm} km)` : ''}</span>
            <span>{quote.deliveryFee > 0 ? `₹${quote.deliveryFee}` : 'FREE'}</span>
          </div>
          {quote.deliveryFee > 0 && quote.minOrderForFreeDelivery != null && quote.valueFee > 0 && (
            <p className="text-[11px] text-gray-400 mb-1">
              Orders below ₹{quote.minOrderForFreeDelivery} carry a ₹{quote.deliveryFeeBelowMinimum} delivery fee — order ₹{quote.minOrderForFreeDelivery}+ for free delivery.
            </p>
          )}
          {/* Distance surcharge breakdown — only shown when this store has one
              configured (distanceChargePerStep > 0) and it's actually kicked in
              for this order, so the explanation always matches a non-zero charge. */}
          {quote.distanceSurcharge > 0 && (
            <p className="text-[11px] text-gray-400 mb-1">
              Includes ₹{quote.distanceSurcharge} distance charge: first {quote.freeDeliveryDistanceKm} km free, then ₹{quote.distanceChargePerStep} for every {quote.distanceStepKm} km beyond that
              {quote.distanceKm != null ? ` (you're ${quote.distanceKm} km away)` : ''}.
            </p>
          )}
          {quote.platformFee > 0 && (
            <div className="flex justify-between text-sm text-gray-600 mb-1">
              <span>Platform Fee</span>
              <span>₹{quote.platformFee}</span>
            </div>
          )}
          {quote.couponDiscount > 0 && (
            <div className="flex justify-between text-sm mb-1">
              <span className="text-gray-600">Coupon ({quote.couponCode})</span>
              <span className="font-semibold text-emerald-600">− ₹{quote.couponDiscount}</span>
            </div>
          )}

          <div className="pt-2 border-t mt-2">
            {couponApplied ? (
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-emerald-700 flex items-center gap-1">
                  <FiCheck size={13} /> {couponApplied.code} applied
                </span>
                <button onClick={removeCoupon} className="text-xs font-bold text-gray-400 hover:text-gray-600">Remove</button>
              </div>
            ) : (
              <div className="flex gap-2">
                <input
                  type="text" value={couponCode}
                  onChange={e => setCouponCode(e.target.value.toUpperCase())}
                  placeholder="Enter coupon code"
                  className="flex-1 border rounded-lg px-3 py-2 text-xs uppercase"
                />
                <button onClick={() => handleApplyCoupon()} disabled={couponLoading || !couponCode.trim()}
                  className="px-4 py-2 rounded-lg bg-indigo-50 text-indigo-700 text-xs font-bold disabled:opacity-50">
                  {couponLoading ? '…' : 'Apply'}
                </button>
              </div>
            )}
          </div>

          {groupInfo?.gift && (
            <div className="bg-pink-50 border border-pink-200 rounded-xl p-3 mb-4">
              <p className="text-xs font-black text-pink-900 mb-1.5">🎁 Gift message (optional)</p>
              <textarea value={giftMessage} onChange={e => setGiftMessage(e.target.value.slice(0, 250))} rows={3} placeholder="Happy Birthday! … (we'll add this as a card note)" className="w-full border rounded-lg px-3 py-2 text-sm bg-white" />
              <p className="text-[10px] text-pink-700 mt-1">{giftMessage.length}/250</p>
            </div>
          )}

          <CheckoutExtras value={extras} onChange={setExtras} quote={quote} couponApplied={couponApplied} onApplyCoupon={(c) => handleApplyCoupon(c)} />

          {(quote.walletBalance > 0 || useWallet) && (
            <label className="flex items-center justify-between gap-2 mt-2 pt-2 border-t text-sm text-gray-700">
              <span className="flex items-center gap-2">
                <input type="checkbox" checked={useWallet} onChange={e => { setUseWallet(e.target.checked); setQuote(null); }} />
                Use Express wallet <span className="text-xs text-gray-400">(₹{quote.walletBalance} available)</span>
              </span>
              {quote.walletApplied > 0 && <span className="font-semibold text-emerald-600">− ₹{quote.walletApplied}</span>}
            </label>
          )}

          <div className="flex justify-between font-bold text-gray-800 pt-2 border-t mt-2">
            <span>Total ({quote.totalWeightKg} kg)</span>
            <span>₹{quote.total}</span>
          </div>
          {quote.walletApplied > 0 && (
            <div className="flex justify-between font-bold text-indigo-700 mt-1">
              <span>To pay now</span>
              <span>₹{quote.payable}</span>
            </div>
          )}

          <p className="text-[11px] text-gray-500 mt-3 pt-3 border-t">If a store can't supply an item, its value is credited to your Eptomart wallet instantly and used automatically at your next Express checkout. You can send it back to your original payment from My Orders.</p>
          {slot && (
            <p className="text-xs text-indigo-600 font-semibold mt-2">
              Delivering {slot.isNextDay ? 'tomorrow' : 'today'}, {slot.label}
            </p>
          )}
          {quote.minOrderShortBy > 0 && (
            <div className="mt-3 p-2 rounded-lg bg-amber-50 border border-amber-200 flex items-start gap-2">
              <FiAlertTriangle className="text-amber-600 shrink-0 mt-0.5" size={14} />
              <p className="text-xs text-amber-800">Minimum order for your distance{quote.distanceKm != null ? ` (${quote.distanceKm} km)` : ''} is ₹{quote.minOrderValue}, before delivery and other charges. Please add items worth ₹{quote.minOrderShortBy} more.</p>
            </div>
          )}
          {quote.largeOrderWarning && (
            <div className="mt-3 p-2 rounded-lg bg-amber-50 border border-amber-200 flex items-start gap-2">
              <FiAlertTriangle className="text-amber-600 shrink-0 mt-0.5" size={14} />
              <p className="text-xs text-amber-800">This is a large order. Consider Koyambedu Daily for better availability.</p>
            </div>
          )}
        </div>
      )}

      {/* Pay bar: `sticky` (not `fixed`) so it can never be pushed off-screen by iOS Safari / in-app
          browsers (transformed ancestors, dynamic toolbars, keyboard) — worst case it sits at the end
          of the page where it is always reachable by scrolling. Sits above the bottom nav + safe area. */}
      <div className="sticky z-[9970] mt-4" style={{ bottom: 'calc(var(--bottom-nav-h, 0px) + env(safe-area-inset-bottom, 0px) + 12px)' }}>
        {quote?.minOrderShortBy > 0 ? (
          <button type="button" onClick={() => navigate('/express/shop')} className="w-full py-4 rounded-2xl font-extrabold text-white text-base bg-amber-600 shadow-2xl">
            Add ₹{quote.minOrderShortBy} more to order
          </button>
        ) : quote ? (
          <button onClick={placeOrder} disabled={placing}
            className="w-full py-4 rounded-2xl font-extrabold text-white text-base flex items-center justify-center gap-2 disabled:opacity-50 shadow-2xl"
            style={{ background: 'linear-gradient(135deg, #4f46e5, #4338ca)' }}>
            {placing
              ? <span className="w-5 h-5 rounded-full border-2 border-white/40 border-t-white animate-spin" />
              : <FiCheck size={20} />}
            {placing ? 'Placing order…' : (quote.walletApplied > 0 && quote.payable <= 0 ? `Pay ₹${quote.total} from wallet` : `Pay ₹${quote.payable ?? quote.total}`)}
          </button>
        ) : (
          <button type="button" disabled className="w-full py-4 rounded-2xl font-extrabold text-white text-base bg-gray-400 opacity-70">
            Pay — choose a delivery slot and address first
          </button>
        )}
      </div>
    </div>
  );
}
