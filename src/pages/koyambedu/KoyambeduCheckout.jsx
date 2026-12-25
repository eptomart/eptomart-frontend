// ============================================
// KOYAMBEDU CHECKOUT
// Step 0: Delivery address form (manual entry)
// Step 1: Google Maps pin to confirm location
// Step 2: Date selection (8 AM cut-off)
// Step 3: Payment
// Privacy: buyer full address NEVER shown to sellers
// ============================================
import { useState, useEffect, useRef, useCallback, forwardRef, useImperativeHandle } from 'react';
import { useNavigate } from 'react-router-dom';
import { FiMapPin, FiCheck, FiArrowLeft, FiSearch, FiX, FiHome, FiShoppingBag, FiCrosshair } from 'react-icons/fi';
import api from '../../utils/api';
import { useKoyambeduCart } from '../../context/KoyambeduCartContext';
import { useAuth } from '../../context/AuthContext';
import SavedAddressPicker from '../../components/common/SavedAddressPicker';
import toast from 'react-hot-toast';
import { getDeviceLocation, locationErrorMessage } from '../../utils/deviceLocation';
import { reverseShort, reverseFull, setDeliveryLocation } from '../../utils/expressLocation';

// ── Test payment mode is now controlled by Super Admin via DB, not env vars.
// The checkout fetches /koyambedu/dev-settings/payment-test-mode on mount.
// The env var fallback is intentionally removed.

const KOYAMBEDU_LAT = 13.0748;
const KOYAMBEDU_LNG = 80.2136;
const DEFAULT_CENTER = { lat: 13.0389, lng: 80.1730 }; // Valasaravakkam, Chennai

const STEP_LABELS = ['Address', 'Map', 'Slot', 'Payment'];

// ── Haversine distance ─────────────────────
const haversineKm = (lat1, lon1, lat2, lon2) => {
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

// ── IST time helpers ──────────────────────
const getISTDate = () => {
  // IST = UTC+5:30
  const now = new Date();
  const utcMs = now.getTime() + now.getTimezoneOffset() * 60000;
  return new Date(utcMs + (5 * 60 + 30) * 60000);
};

const getISTHour = () => getISTDate().getHours();

const fmtDate = (d) => {
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const fmtDisplayDate = (d) =>
  d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

// "09:30" → "9:30 AM" — for displaying the admin-configurable same-day cutoff
const fmtCutoffDisplay = (hhmm) => {
  const [h, m] = (hhmm || '09:00').split(':').map(Number);
  const period = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${period}`;
};

// ── All 4 delivery slots ───────────────────
const ALL_SLOTS = [
  { key: 'slot1', label: '7 AM – 9 AM',   display: 'Slot 1  ·  7 AM – 9 AM' },
  { key: 'slot2', label: '9 AM – 12 PM',  display: 'Slot 2  ·  9 AM – 12 PM' },
  { key: 'slot3', label: '12 PM – 2 PM',  display: 'Slot 3  ·  12 PM – 2 PM' },
  { key: 'slot4', label: '2 PM – 4 PM',   display: 'Slot 4  ·  2 PM – 4 PM' },
];

// Return slot keys available for TODAY based on current IST hour and the
// admin-configurable same-day cutoff hour (decimal, e.g. 9.5 for "09:30").
// Slot is available if there is still time to place the order before that slot ends.
// Rule:
//   00:00–03:59        → slots 2, 3, 4 available (slot 1 already started before market opens)
//   04:00–<cutoffHour  → slots 3, 4 available   (slot 1 & 2 cutoff passed)
//   >=cutoffHour       → no same-day slots       (Today tab disabled)
const getTodayAvailableSlots = (istHour, cutoffHour = 9) => {
  if (istHour < 4)         return ['slot2', 'slot3', 'slot4'];
  if (istHour < cutoffHour) return ['slot3', 'slot4'];
  return [];
};

// ── Load Google Maps SDK (key from backend) ─
function loadGoogleMaps() {
  return new Promise((resolve, reject) => {
    if (window.google?.maps) { resolve(); return; }
    api.get('/eptofresh/maps/config')
      .then(({ data }) => {
        if (!data.key) { reject(new Error('No key')); return; }
        const cb = '__gmKbdCO_' + Date.now();
        window[cb] = () => { resolve(); delete window[cb]; };
        const s = document.createElement('script');
        s.src = `https://maps.googleapis.com/maps/api/js?key=${data.key}&libraries=places,geocoding&callback=${cb}`;
        s.async = true;
        s.onerror = reject;
        document.head.appendChild(s);
      })
      .catch(reject);
  });
}

// ── Geocode an address string → lat/lng ────
function geocodeAddress(address) {
  return new Promise(resolve => {
    if (!window.google?.maps) { resolve(null); return; }
    new window.google.maps.Geocoder().geocode(
      { address, componentRestrictions: { country: 'IN' } },
      (results, status) => {
        if (status === 'OK' && results?.[0]?.geometry?.location) {
          const loc = results[0].geometry.location;
          resolve({ lat: loc.lat(), lng: loc.lng() });
        } else {
          resolve(null);
        }
      }
    );
  });
}

// ── Reverse geocode lat/lng → area name ────
function reverseGeocode(lat, lng) {
  return new Promise(resolve => {
    if (!window.google?.maps) { resolve('Unknown area'); return; }
    new window.google.maps.Geocoder().geocode({ location: { lat, lng } }, (results, status) => {
      if (status !== 'OK' || !results?.length) { resolve('Unknown area'); return; }
      const c = results[0].address_components || [];
      const get = t => c.find(x => x.types.includes(t))?.long_name || '';
      const nb  = get('sublocality_level_2') || get('sublocality_level_1') || get('sublocality') || get('neighborhood');
      const loc = get('locality') || get('postal_town');
      resolve(nb ? `${nb}, ${loc}`.replace(/^, |, $/, '') : loc || results[0].formatted_address.split(',')[0]);
    });
  });
}

// ── Embedded Google Maps picker ─────────────
// EmbeddedMapPicker — the Confirm button lives in the parent's fixed bottom bar
// to avoid being covered by it. The child notifies the parent of its button state
// via onStateChange({ disabled, label }) and exposes triggerConfirm via ref.
const EmbeddedMapPicker = forwardRef(function EmbeddedMapPicker({ initialCenter, onLocationConfirmed, onStateChange }, ref) {
  const mapDivRef  = useRef(null);
  const mapRef     = useRef(null);
  const geoTimer   = useRef(null);
  const acRef      = useRef(null);
  const tokenRef   = useRef(null);

  const [mapReady,   setMapReady]   = useState(false);
  const [loadError,  setLoadError]  = useState(false);
  const [center,     setCenter]     = useState(initialCenter || DEFAULT_CENTER);
  const [shortAddr,  setShortAddr]  = useState('');
  const [mapMoving,  setMapMoving]  = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [query,       setQuery]       = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [showSugg,    setShowSugg]    = useState(false);

  // ── Address search (Places autocomplete) ──
  useEffect(() => {
    if (!query || query.length < 2 || !acRef.current) { setSuggestions([]); return; }
    const t = setTimeout(() => {
      acRef.current.getPlacePredictions(
        { input: query, sessionToken: tokenRef.current, componentRestrictions: { country: 'in' }, types: ['geocode', 'establishment'] },
        (preds, status) => {
          if (status === window.google.maps.places.PlacesServiceStatus.OK && preds?.length) {
            setSuggestions(preds); setShowSugg(true);
          } else setSuggestions([]);
        },
      );
    }, 350);
    return () => clearTimeout(t);
  }, [query]);

  const pickSuggestion = useCallback((pred) => {
    setQuery(pred.structured_formatting?.main_text || pred.description);
    setSuggestions([]); setShowSugg(false);
    const svc = new window.google.maps.places.PlacesService(mapRef.current);
    svc.getDetails(
      { placeId: pred.place_id, fields: ['geometry'], sessionToken: tokenRef.current },
      (place, status) => {
        tokenRef.current = new window.google.maps.places.AutocompleteSessionToken();
        if (status !== window.google.maps.places.PlacesServiceStatus.OK || !place?.geometry) {
          toast.error('Could not load that location'); return;
        }
        mapRef.current.panTo(place.geometry.location);
        mapRef.current.setZoom(16);
      },
    );
  }, []);

  // 📍 Jump the map to where the customer is right now
  const [locating, setLocating] = useState(false);
  const locateMe = async () => {
    if (!mapRef.current) return;
    setLocating(true);
    try {
      const { lat, lng } = await getDeviceLocation({ timeout: 8000 });
      mapRef.current.panTo({ lat, lng });
      mapRef.current.setZoom(17);
    } catch (e) { toast.error(locationErrorMessage(e), { duration: 6000 }); }
    finally { setLocating(false); }
  };

  const distKm = center
    ? Math.round(haversineKm(center.lat, center.lng, KOYAMBEDU_LAT, KOYAMBEDU_LNG) * 10) / 10
    : null;

  useEffect(() => {
    let alive = true;
    const startCenter = initialCenter || DEFAULT_CENTER;

    loadGoogleMaps()
      .then(() => {
        if (!alive || !mapDivRef.current) return;
        const map = new window.google.maps.Map(mapDivRef.current, {
          center:           startCenter,
          zoom:             15,
          disableDefaultUI: true,
          gestureHandling:  'greedy',
          clickableIcons:   false,
          styles: [{ featureType: 'poi', elementType: 'labels', stylers: [{ visibility: 'off' }] }],
        });

        map.addListener('dragstart', () => setMapMoving(true));
        map.addListener('idle', () => {
          setMapMoving(false);
          const c = map.getCenter();
          const pos = { lat: c.lat(), lng: c.lng() };
          setCenter(pos);
          clearTimeout(geoTimer.current);
          geoTimer.current = setTimeout(() => {
            reverseGeocode(pos.lat, pos.lng).then(name => {
              if (alive) setShortAddr(name);
            });
          }, 400);
        });

        mapRef.current  = map;
        acRef.current   = new window.google.maps.places.AutocompleteService();
        tokenRef.current= new window.google.maps.places.AutocompleteSessionToken();
        reverseGeocode(startCenter.lat, startCenter.lng).then(name => {
          if (alive) setShortAddr(name);
        });
        setMapReady(true);
      })
      .catch(() => { if (alive) setLoadError(true); });

    return () => { alive = false; clearTimeout(geoTimer.current); };
  }, []);

  // Push button state up to parent so the fixed bottom bar re-renders correctly
  useEffect(() => {
    onStateChange?.({
      disabled: !mapReady || mapMoving || confirming,
      label:    confirming ? 'Checking…' : mapMoving ? 'Adjusting…' : 'Confirm Location',
    });
  }, [mapReady, mapMoving, confirming, onStateChange]);

  // Expose only the trigger action via ref (state is pushed via onStateChange)
  useImperativeHandle(ref, () => ({
    triggerConfirm: () => handleConfirm(),
  }));

  const handleConfirm = async () => {
    if (!center || mapMoving || confirming) return;
    setConfirming(true);
    try {
      const { data } = await api.post('/koyambedu/check-delivery', { lat: center.lat, lng: center.lng });
      if (!data.available) {
        toast.error(data.message || 'Delivery not available in your area');
        setConfirming(false);
        return;
      }
      onLocationConfirmed({
        lat:          center.lat,
        lng:          center.lng,
        areaName:     shortAddr,
        deliveryCharge:         data.deliveryCharge ?? 149,
        originalDeliveryCharge: data.originalDeliveryCharge ?? null,
        platformFee:            data.platformFee ?? 75,
        originalPlatformFee:    data.originalPlatformFee ?? null,
        baseDeliveryCharge:     data.baseDeliveryCharge ?? null,
        basePlatformFee:        data.basePlatformFee ?? null,
        offers:                 data.offers || [],
        packingCharge:          data.packingCharge ?? 0,
        isSmallOrder:           data.isSmallOrder ?? false,
        distanceKm:   data.distanceKm ?? distKm,
        hubName:      data.hubName ?? null,
      });
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Could not check delivery availability');
      setConfirming(false);
    }
  };

  if (loadError) return (
    <div className="rounded-2xl p-6 text-center" style={{ background: '#fef2f2', border: '1px solid #fecaca' }}>
      <FiMapPin size={28} className="text-red-400 mx-auto mb-2" />
      <p className="font-bold text-red-700 text-sm">Map unavailable</p>
      <p className="text-red-400 text-xs mt-1">Google Maps API key not configured on the server.</p>
    </div>
  );

  return (
    <div className="space-y-3">
      {/* ── Address search ── */}
      <div className="relative">
        <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none text-gray-400" size={16} />
        <input
          type="text"
          value={query}
          onChange={e => { setQuery(e.target.value); setShowSugg(true); }}
          onFocus={() => suggestions.length && setShowSugg(true)}
          placeholder="Search area, street or landmark…"
          disabled={!mapReady}
          className="w-full py-3 pl-10 pr-9 rounded-2xl text-gray-800 placeholder-gray-400 outline-none border border-green-200 focus:border-green-500 bg-white"
          style={{ fontSize: '16px' }}
        />
        {query && (
          <button type="button" onClick={() => { setQuery(''); setSuggestions([]); setShowSugg(false); }}
            className="absolute right-3 top-1/2 -translate-y-1/2">
            <FiX size={16} className="text-gray-400" />
          </button>
        )}
        {showSugg && suggestions.length > 0 && (
          <div className="absolute left-0 right-0 top-full mt-1 z-30 rounded-2xl overflow-hidden bg-white"
            style={{ boxShadow: '0 4px 24px rgba(0,0,0,0.18)' }}>
            {suggestions.map((pred, i) => (
              <button key={pred.place_id} type="button" onClick={() => pickSuggestion(pred)}
                className="w-full flex items-start gap-3 px-4 py-3 text-left active:bg-gray-50"
                style={{ borderBottom: i < suggestions.length - 1 ? '1px solid #f3f4f6' : 'none' }}>
                <FiMapPin size={14} className="text-green-600 shrink-0 mt-1" />
                <div className="min-w-0">
                  <p className="text-gray-800 text-sm font-semibold truncate">
                    {pred.structured_formatting?.main_text || pred.description.split(',')[0]}
                  </p>
                  {pred.structured_formatting?.secondary_text && (
                    <p className="text-gray-400 text-xs truncate mt-0.5">{pred.structured_formatting.secondary_text}</p>
                  )}
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Map container */}
      <div className="relative rounded-2xl overflow-hidden" style={{ height: 300, border: '2px solid #bbf7d0' }}>
        <div ref={mapDivRef} style={{ width: '100%', height: '100%' }} />

        {/* Loading overlay */}
        {!mapReady && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3" style={{ background: '#F5F4F2' }}>
            <div className="w-10 h-10 rounded-full border-4 border-green-500 border-t-transparent animate-spin" />
            <p className="text-gray-400 text-xs">Loading map…</p>
          </div>
        )}

        {/* Fixed centre pin */}
        {mapReady && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none" style={{ paddingBottom: 50 }}>
            <div className="flex flex-col items-center">
              <div className="transition-all duration-200"
                style={{ transform: mapMoving ? 'translateY(-10px) scale(1.1)' : 'translateY(0) scale(1)' }}>
                <div className="w-10 h-10 rounded-full flex items-center justify-center"
                  style={{
                    background: 'var(--brand-2,#16a34a)', border: '3px solid #fff',
                    boxShadow: mapMoving
                      ? '0 8px 24px rgba(22,163,74,0.6)'
                      : '0 4px 14px rgba(22,163,74,0.5)',
                  }}>
                  <FiMapPin className="text-white" size={18} />
                </div>
                <div className="w-0.5 h-3 mx-auto" style={{ background: 'linear-gradient(var(--brand-2,#16a34a), transparent)' }} />
              </div>
              <div className="rounded-full"
                style={{ width: mapMoving ? 4 : 12, height: mapMoving ? 2 : 4, background: 'rgba(0,0,0,0.18)', filter: 'blur(2px)', marginTop: -1 }} />
            </div>
          </div>
        )}

        {/* Distance badge */}
        {mapReady && distKm !== null && (
          <div className="absolute top-2 right-2 z-10 bg-white rounded-xl px-2.5 py-1.5 shadow-md flex items-center gap-1.5">
            <span className="text-xs font-black text-green-600">
              {distKm} km
            </span>
            <span className="text-gray-400 text-[10px]">from market</span>
          </div>
        )}

        {/* Use my current location */}
        {mapReady && (
          <button type="button" onClick={locateMe} disabled={locating}
            className="absolute bottom-10 right-2 z-10 flex items-center gap-1.5 bg-white rounded-full pl-2.5 pr-3 py-2 shadow-lg border border-green-200 text-xs font-black text-green-700 active:scale-95 disabled:opacity-60">
            <FiCrosshair size={15} className={locating ? 'animate-spin' : ''} /> {locating ? 'Finding you…' : 'My location'}
          </button>
        )}

        {/* Hint */}
        {mapReady && (
          <div className="absolute bottom-2 left-1/2 -translate-x-1/2 z-10 bg-white/90 backdrop-blur-sm rounded-xl px-3 py-1 text-[10px] text-gray-500 whitespace-nowrap">
            Drag the map to fine-tune your location
          </div>
        )}
      </div>

      {/* Address preview */}
      {shortAddr && (
        <div className="flex items-center gap-2.5 rounded-xl px-3 py-2.5"
          style={{ background: '#f0fdf4', border: '1px solid #bbf7d0' }}>
          <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0" style={{ background: '#dcfce7' }}>
            <FiMapPin size={15} className="text-green-600" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-[10px] text-gray-400 font-semibold uppercase tracking-wider">
              {mapMoving ? 'Adjusting…' : 'Pinned location'}
            </p>
            <p className="font-bold text-gray-800 text-sm truncate">
              {mapMoving ? 'Keep dragging…' : shortAddr}
            </p>
            {distKm !== null && !mapMoving && (
              <p className="text-xs mt-0.5 font-medium text-green-600">
                {distKm} km from Koyambedu market
              </p>
            )}
          </div>
        </div>
      )}

    </div>
  );
});

// ═══════════════════════════════════════════
// MAIN CHECKOUT
// ═══════════════════════════════════════════
export default function KoyambeduCheckout() {
  const {
    cart, subtotal, clearCart, fetchCart,
    userLocation, setUserLocation,
    locationLabel, setLocationLabel,
    minQtyIssues,
  } = useKoyambeduCart();
  const { user, loadUser }  = useAuth();
  const navigate  = useNavigate();

  const [step,           setStep]    = useState(0);
  const [loading,        setLoading] = useState(false);
  const [placedOrder,    setPlaced]  = useState(null);
  const [saveAddrChecked, setSaveAddrChecked] = useState(true); // default: save new addresses

  // ── Address ────────────────────────────────
  const [selectedSavedAddrId, setSelectedSavedAddrId] = useState(null);
  const hasAutoSelectedAddr = useRef(false); // run address auto-select only once on mount
  const mapPickerRef        = useRef(null);  // access EmbeddedMapPicker triggerConfirm
  const [mapBtnState, setMapBtnState] = useState({ disabled: true, label: 'Confirm Location' });

  // Pre-fill from localStorage cache (works for guests too)
  const cachedAddr = (() => {
    try { return JSON.parse(localStorage.getItem('kbd_last_addr') || 'null'); } catch { return null; }
  })();

  const [addr, setAddr] = useState({
    fullName:     user?.name          || cachedAddr?.fullName     || '',
    phone:        user?.phone         || cachedAddr?.phone        || '',
    addressLine1: cachedAddr?.addressLine1 || '',
    addressLine2: cachedAddr?.addressLine2 || '',
    city:         cachedAddr?.city         || 'Chennai',
    pincode:      cachedAddr?.pincode      || '',
    landmark:     '',
  });

  // Auto-select default saved address on first load (logged-in users).
  // Runs only once — guarded by hasAutoSelectedAddr so that subsequent
  // changes to userLocation / locationLabel don't reset a user-chosen address.
  useEffect(() => {
    if (hasAutoSelectedAddr.current) return; // already ran — don't override user's choice
    const saved = user?.addresses || [];
    if (!saved.length) return;
    hasAutoSelectedAddr.current = true;
    const def = saved.find(a => a.isDefault) || saved[0];
    setSelectedSavedAddrId(String(def._id));
    setAddr({
      fullName:     def.fullName     || user?.name  || '',
      phone:        def.phone        || user?.phone || '',
      addressLine1: def.addressLine1 || '',
      addressLine2: def.addressLine2 || '',
      city:         def.city         || 'Chennai',
      pincode:      def.pincode      || '',
      landmark:     '',
    });
    // Skip address form — go straight to map if address is complete
    if (def.fullName && def.addressLine1 && def.pincode && def.phone) {
      // The pin saved WITH this address wins; the old shared pin is only a fallback
      // for older addresses that were saved before pins were stored with them.
      const pin = (def.lat != null && def.lng != null)
        ? { lat: def.lat, lng: def.lng, areaName: def.areaName || '' }
        : (userLocation ? { lat: userLocation.lat, lng: userLocation.lng, areaName: locationLabel || '' } : null);
      if (pin) {
        // Location already pinned — skip map step too.
        // Pre-populate locationData and jump straight to slot selection.
        setLocationData(prev => (def.lat != null ? null : prev) ?? { lat: pin.lat, lng: pin.lng, areaName: pin.areaName, deliveryCharge: 149 });
        if (def.lat != null) { setUserLocation({ lat: pin.lat, lng: pin.lng }); setLocationLabel(pin.areaName); }
        // Refresh delivery charge silently in the background.
        api.post('/koyambedu/check-delivery', { lat: pin.lat, lng: pin.lng })
          .then(({ data }) => {
            if (data.available) setLocationData(ld => ({
              ...ld,
              deliveryCharge:         data.deliveryCharge ?? 149,
              originalDeliveryCharge: data.originalDeliveryCharge ?? null,
              platformFee:            data.platformFee ?? 75,
              originalPlatformFee:    data.originalPlatformFee ?? null,
        baseDeliveryCharge:     data.baseDeliveryCharge ?? null,
        basePlatformFee:        data.basePlatformFee ?? null,
        offers:                 data.offers || [],
              packingCharge:          data.packingCharge ?? 0,
              isSmallOrder:           data.isSmallOrder ?? false,
              distanceKm:             data.distanceKm,
              hubName:                data.hubName ?? null,
            }));
          })
          .catch(() => {});
        setStep(2);
      } else {
        setStep(1);
      }
    }
  }, [user, userLocation, locationLabel]);

  // ── Address + pin are saved TOGETHER ──────────────────────────
  // Picking a saved address uses the pin stored with it, so the map is only
  // asked for a brand-new address (or one whose text was edited).
  const manualAddrRef = useRef(false);
  const sameAddress = (a) => !!a
    && (addr.addressLine1 || '').trim().toLowerCase() === (a.addressLine1 || '').trim().toLowerCase()
    && String(addr.pincode || '').trim() === String(a.pincode || '').trim();
  // 📍 One-tap "Use my current location": pins delivery here and pre-fills the area; the customer adds house / flat details.
  const [curBusy, setCurBusy] = useState(false);
  const [curConfirm, setCurConfirm] = useState(null); // { text, pincode } — shown for a one-tap "Yes, deliver here"
  const useCurrentForAddress = async () => {
    setCurBusy(true);
    try {
      const { lat, lng } = await getDeviceLocation({ timeout: 8000 });
      const full = await reverseFull(lat, lng);
      const label = full?.label || (await reverseShort(lat, lng)) || 'Current location';
      manualAddrRef.current = true;
      setSelectedSavedAddrId(null);
      // Fill everything the phone can work out — street, area, city AND pincode. The customer only confirms (and may add flat no.)
      setAddr(a => ({
        fullName: a.fullName || user?.name || '', phone: a.phone || user?.phone || '',
        addressLine1: full?.line1 || '', addressLine2: full?.line2 || '',
        city: full?.city || 'Chennai', pincode: full?.pincode || '', landmark: '',
      }));
      setDeliveryLocation({ source: 'current', label, lat, lng });
      const ok = await applyPin(lat, lng, label);
      if (!ok) { toast.error('Sorry, we do not deliver to your current location yet.'); return; }
      const nm = (addr.fullName || user?.name || '').trim(), ph = String(addr.phone || user?.phone || '').trim();
      if (full?.pincode && full?.line1 && nm && ph) {
        // everything is known — just ask the customer to confirm
        setCurConfirm({ text: [full.line1, full.line2, full.city].filter(Boolean).join(', '), pincode: full.pincode });
      } else {
        toast.success(`Delivering to ${label} — please complete the missing details`);
      }
    } catch (e) { toast.error(locationErrorMessage(e), { duration: 6000 }); }
    finally { setCurBusy(false); }
  };
  const applyPin = async (lat, lng, areaName) => {
    setLocationData({ lat, lng, areaName: areaName || '', deliveryCharge: 149 });
    setUserLocation({ lat, lng }); setLocationLabel(areaName || '');
    try {
      const { data } = await api.post('/koyambedu/check-delivery', { lat, lng });
      if (!data.available) return false;
      setLocationData(ld => ({
        ...ld,
        deliveryCharge:         data.deliveryCharge ?? 149,
        originalDeliveryCharge: data.originalDeliveryCharge ?? null,
        platformFee:            data.platformFee ?? 75,
        originalPlatformFee:    data.originalPlatformFee ?? null,
        baseDeliveryCharge:     data.baseDeliveryCharge ?? null,
        basePlatformFee:        data.basePlatformFee ?? null,
        offers:                 data.offers || [],
        packingCharge:          data.packingCharge ?? 0,
        isSmallOrder:           data.isSmallOrder ?? false,
        distanceKm:             data.distanceKm,
        hubName:                data.hubName ?? null,
      }));
      return true;
    } catch { return false; }
  };

  // A cart tagged to an address (named carts) selects that address + its pin on arrival.
  useEffect(() => {
    if (!user || manualAddrRef.current || step !== 0 && step !== 2) return;
    const tagged = (user.addresses || []).find(a => cart?.addressId && String(a._id) === String(cart.addressId));
    if (!tagged || String(tagged._id) === String(selectedSavedAddrId)) return;
    hasAutoSelectedAddr.current = true;
    setSelectedSavedAddrId(String(tagged._id));
    setAddr({
      fullName: tagged.fullName || user?.name || '', phone: tagged.phone || user?.phone || '',
      addressLine1: tagged.addressLine1 || '', addressLine2: tagged.addressLine2 || '',
      city: tagged.city || 'Chennai', pincode: tagged.pincode || '', landmark: '',
    });
    if (tagged.fullName && tagged.addressLine1 && tagged.pincode && tagged.phone) {
      if (tagged.lat != null && tagged.lng != null) {
        applyPin(tagged.lat, tagged.lng, tagged.areaName).then(ok => setStep(ok ? 2 : 1));
      } else setStep(0);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cart?.addressId, user]);

  // ── Fetch wallet balance when user reaches Step 3 ─────────────
  useEffect(() => {
    if (step === 3 && user) {
      api.get('/koyambedu/wallet')
        .then(({ data }) => setWalletData(data.wallet))
        .catch(() => {});
    }
  }, [step, user]);

  // ── Re-sync cart (price + minimum quantity) right before payment ──────
  // getCart on the backend always refreshes each item's price against the
  // live product and flags any item that has fallen below its current
  // minQty — re-fetching here (in addition to whatever loaded the cart page
  // earlier) means the numbers shown at the exact moment of payment are
  // never stale, even if a price/minQty changed while the user was filling
  // in their address/slot on the earlier steps.
  useEffect(() => {
    if (step === 3 && user) fetchCart();
  }, [step, user, fetchCart]);

  // ── Location (set after map step) ─────────
  const [locationData, setLocationData] = useState(
    userLocation
      ? { lat: userLocation.lat, lng: userLocation.lng, areaName: locationLabel || '', deliveryCharge: 149 }
      : null
  );

  // Center the map on the entered pincode when step 1 opens
  const [mapInitCenter, setMapInitCenter] = useState(userLocation || DEFAULT_CENTER);
  const geocodedRef = useRef(false);

  const goToMapStep = async () => {
    // Try to geocode the pincode for a better initial map center
    if (!geocodedRef.current && addr.pincode && window.google?.maps) {
      const coords = await geocodeAddress(`${addr.pincode}, ${addr.city}, India`);
      if (coords) setMapInitCenter(coords);
      geocodedRef.current = true;
    }
    setStep(1);
  };

  const handleLocationConfirmed = (data) => {
    setLocationData(data);
    setUserLocation({ lat: data.lat, lng: data.lng });
    setLocationLabel(data.areaName);
    // Save the pin WITH the address so it is never asked again for this address.
    try {
      const saved = (user?.addresses || []).find(a => String(a._id) === String(selectedSavedAddrId));
      if (user && saved && sameAddress(saved)) {
        api.put(`/auth/address/${saved._id}`, { lat: data.lat, lng: data.lng, areaName: data.areaName || '' })
          .then(() => loadUser()).catch(() => {});
      }
    } catch { /* non-blocking */ }
    toast.success(`Delivering to ${data.areaName}`);
    setStep(2);
  };

  // Pre-load Google Maps in background when checkout opens
  useEffect(() => { loadGoogleMaps().catch(() => {}); }, []);

  // ── Same-day delivery settings (Super Admin controlled) ──────────
  // Defaults match the previous hardcoded behaviour (enabled, 9 AM cutoff)
  // so nothing changes until the fetch resolves, and it fails safe (same
  // default) if the request errors.
  const [sameDaySettings, setSameDaySettings] = useState({ enabled: true, cutoffTime: '09:00' });
  useEffect(() => {
    api.get('/koyambedu/dev-settings/same-day-delivery')
      .then(r => { if (r.data?.success) setSameDaySettings({ enabled: r.data.enabled, cutoffTime: r.data.cutoffTime }); })
      .catch(() => {});
  }, []);

  // ── Combo / Flash Sale (Super Admin controlled) ──────────────────────
  // Combos are NOT a separate checkout — they ride the same cart/checkout
  // as every other Koyambedu Daily item. This only swaps in the combo-
  // specific same-day cutoff + slots (fetched below) when BOTH the feature
  // toggle is on AND the cart actually contains a combo item; otherwise
  // every value below falls back to the normal sameDaySettings/slots exactly
  // as before.
  const [comboStatus, setComboStatus] = useState(null);
  useEffect(() => {
    api.get('/koyambedu/combos/status')
      .then(r => { if (r.data?.success) setComboStatus(r.data); })
      .catch(() => {});
  }, []);
  const cartHasCombo = !!cart?.items?.some(it => it.product?.isCombo);
  const comboActive  = !!(comboStatus?.featureEnabled && cartHasCombo);
  const effectiveSameDay = comboActive
    ? { enabled: comboStatus.sameDayDelivery?.enabled !== false, cutoffTime: comboStatus.sameDayDelivery?.cutoffTime || '14:00' }
    : sameDaySettings;

  const cutoffHourDecimal = (() => {
    const [h, m] = (effectiveSameDay.cutoffTime || '09:00').split(':').map(Number);
    return h + (m || 0) / 60;
  })();

  // ── Delivery slot state (API-driven) ─────────
  const istNow        = getISTDate();
  const istHour       = getISTHour();
  const istHourExact  = istHour + istNow.getMinutes() / 60;
  const todayDisabled = !effectiveSameDay.enabled || istHourExact >= cutoffHourDecimal;

  // Date values
  const todayIST    = new Date(istNow); todayIST.setHours(0,0,0,0);
  const tomorrowIST = new Date(todayIST); tomorrowIST.setDate(todayIST.getDate() + 1);
  const todayValue    = fmtDate(todayIST);
  const tomorrowValue = fmtDate(tomorrowIST);

  const [deliveryTab,  setDeliveryTab]  = useState(todayDisabled ? 'tomorrow' : 'today');
  // Pre-booking: dates beyond tomorrow the admin has opened (booking window / specific dates)
  const [laterDates, setLaterDates] = useState([]);
  const [laterDate,  setLaterDate]  = useState(null);   // 'YYYY-MM-DD' when deliveryTab === 'later'
  const [advanceDays, setAdvanceDays] = useState(2);
  useEffect(() => {
    api.get('/koyambedu/schedule/config')
      .then(r => { setLaterDates(r.data?.laterDates || []); if (r.data?.advanceDays) setAdvanceDays(r.data.advanceDays); })
      .catch(() => {});
  }, []);
  const [selectedSlot, setSelectedSlot] = useState(null);

  // API-fetched available slots per date
  const [availableSlots,    setAvailableSlots]    = useState(null); // null = loading
  const [scheduleStatus,    setScheduleStatus]    = useState('open');
  const [slotsLoading,      setSlotsLoading]      = useState(false);

  // sameDaySettings loads async (see fetch above) — it starts with a
  // same-day-enabled default so nothing flashes before the real value
  // arrives, which means deliveryTab's initial useState can be computed
  // BEFORE we know same-day is actually disabled. If that fetch later
  // reveals same-day is closed while the tab is still stuck on 'today',
  // force it over to 'tomorrow' so the heading, the date card, and the
  // actual slot-fetch (selectedDate below) all agree — otherwise the
  // page fetches/shows TODAY's slots while every other label on screen
  // says "tomorrow".
  useEffect(() => {
    if (todayDisabled && deliveryTab === 'today') {
      setDeliveryTab('tomorrow');
      setSelectedSlot(null);
      setAvailableSlots(null);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [todayDisabled]);

  // Derive the delivery date from the active tab
  const selectedDate = deliveryTab === 'today' ? todayValue
    : deliveryTab === 'later' && laterDate ? laterDate
    : tomorrowValue;
  const selectedDateObj = deliveryTab === 'today' ? todayIST
    : deliveryTab === 'later' && laterDate ? new Date(laterDate + 'T00:00:00')
    : tomorrowIST;
  const selectedDayName = deliveryTab === 'today' ? 'Today'
    : deliveryTab === 'later' && laterDate ? selectedDateObj.toLocaleDateString('en-IN', { weekday: 'long' })
    : 'Tomorrow';

  // Fetch available slots from backend whenever date tab changes.
  // When a combo is active, use the Super-Admin-managed combo slot list
  // instead of the general Koyambedu schedule — no network call needed
  // since comboStatus was already fetched on mount.
  useEffect(() => {
    if (comboActive) {
      const comboSlots = (comboStatus.deliverySlots || []).map(s => ({
        key: s.key, label: s.label, display: s.label,
      }));
      setAvailableSlots(comboSlots);
      setScheduleStatus('open');
      if (selectedSlot && !comboSlots.find(s => s.key === selectedSlot)) {
        setSelectedSlot(null);
      }
      return;
    }
    const fetchSlots = async () => {
      setSlotsLoading(true);
      try {
        const { data } = await api.get(`/koyambedu/schedule/available?date=${selectedDate}`);
        setAvailableSlots(data.available || []);
        setScheduleStatus(data.scheduleStatus || 'open');
        // If currently selected slot is no longer available, clear it
        if (selectedSlot && !data.available?.find(s => s.key === selectedSlot)) {
          setSelectedSlot(null);
        }
      } catch {
        // Fallback: show all slots (don't block checkout on network error)
        setAvailableSlots(ALL_SLOTS.map(s => ({ ...s, remaining: 100 })));
        setScheduleStatus('open');
      } finally {
        setSlotsLoading(false);
      }
    };
    fetchSlots();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedDate, comboActive, comboStatus]);

  // Slots to render — from API response (which already filters by enabled + capacity + time)
  const visibleSlots = availableSlots || [];

  // Reset slot selection when tab changes
  const handleTabChange = (tab) => {
    if (tab === deliveryTab) return; // already on this tab — don't wipe slots
    setDeliveryTab(tab);
    setSelectedSlot(null);
    setAvailableSlots(null);
  };
  const pickLaterDate = (iso) => {
    if (deliveryTab === 'later' && laterDate === iso) return;
    setLaterDate(iso);
    setDeliveryTab('later');
    setSelectedSlot(null);
    setAvailableSlots(null);
  };

  // ── Payment ────────────────────────────────
  const [paymentMethod, setPaymentMethod] = useState('razorpay');
  const [couponCode,    setCouponCode]    = useState('');
  const [couponApplied, setCouponApplied] = useState(null);
  const [business, setBusiness] = useState(null);   // registered-business profile (null for everyone else)
  useEffect(() => { api.get('/koyambedu/business/me').then(({ data }) => setBusiness(data.business || null)).catch(() => {}); }, []);
  const [couponLoading, setCouponLoading] = useState(false);

  // ── Wallet ─────────────────────────────────
  const [walletData, setWalletData] = useState(null);

  // ── Test payment mode — fetched from Super Admin DB setting ──────
  const [testPayEnabled, setTestPayEnabled]  = useState(false);
  const [testPayFailed,  setTestPayFailed]   = useState(false);

  useEffect(() => {
    // Fire-and-forget — if it fails, default is false (buttons hidden)
    api.get('/koyambedu/dev-settings/payment-test-mode')
      .then(r => setTestPayEnabled(r.data?.enabled === true))
      .catch(() => {});
  }, []);

  // ── Customer-selectable offers (free delivery / free platform fee) ──
  // Super Admin sets the minimum cart value; the customer opts in when eligible.
  const [pickedOffers, setPickedOffers] = useState([]);
  // Below the Koyambedu minimum → steer the customer to Eptomart Express (small orders, same-day) instead of a dead-end error
  const [serverMin, setServerMin] = useState(0);
  const minOrderValue = Math.max(Number(locationData?.minOrderValue) || 0, serverMin);
  const belowMin = minOrderValue > 0 && subtotal < minOrderValue;
  const offerList = locationData?.offers || [];
  const offerState = offerList.map(o => ({ ...o, eligible: subtotal >= o.minOrder, shortBy: Math.max(0, Math.ceil(o.minOrder - subtotal)) }));
  const activeOffers = pickedOffers.filter(k => offerState.find(o => o.key === k && o.eligible));
  const offerPct = (key) => activeOffers.includes(key) ? (offerState.find(o => o.key === key)?.percent || 100) : 0;
  const toggleOffer = (k) => setPickedOffers(p => p.includes(k) ? p.filter(x => x !== k) : [...p, k]);
  const srvDelivery = locationData?.deliveryCharge ?? 249;
  const srvOrigDelivery = locationData?.originalDeliveryCharge ?? null;
  const baseDelivery = locationData?.baseDeliveryCharge ?? srvDelivery;
  const dPct = offerPct('delivery');
  const offerDelivery = dPct > 0 ? Math.round(baseDelivery * (1 - dPct / 100) * 100) / 100 : null;
  const deliveryCharge         = offerDelivery != null ? Math.min(srvDelivery, offerDelivery) : srvDelivery;
  const originalDeliveryCharge = (offerDelivery != null && deliveryCharge < srvDelivery && baseDelivery > 0) ? (srvOrigDelivery ?? baseDelivery) : srvOrigDelivery;
  const distanceKm     = locationData?.distanceKm ?? null;
  const hubName        = locationData?.hubName ?? null;
  const srvPlatform    = locationData?.platformFee ?? 75; // ₹75 incl. 18% GST (SAC 9985), or ₹25 for small orders
  const srvOrigPlatform = locationData?.originalPlatformFee ?? null;
  const basePlatform   = locationData?.basePlatformFee ?? srvPlatform;
  const pPct = offerPct('platform');
  const offerPlatform  = pPct > 0 ? Math.round(basePlatform * (1 - pPct / 100) * 100) / 100 : null;
  const platformFee    = offerPlatform != null ? Math.min(srvPlatform, offerPlatform) : srvPlatform;
  const originalPlatformFee = (offerPlatform != null && platformFee < srvPlatform && basePlatform > 0) ? (srvOrigPlatform ?? basePlatform) : srvOrigPlatform;
  const packingCharge  = locationData?.packingCharge ?? 0; // flat ₹35 for small orders only
  const isSmallOrder   = locationData?.isSmallOrder ?? false;
  const couponOnlyDiscount = couponApplied?.discount || 0;
  // Registered-business special discount (server re-computes and enforces it on the order)
  const businessDiscount = (() => {
    const b = business; if (!b || !b.discountValue || b.discountType === 'none' || subtotal < (b.minOrderValue || 0)) return 0;
    let d = b.discountType === 'percent' ? (subtotal * b.discountValue) / 100 : b.discountValue;
    if (b.discountType === 'percent' && b.maxDiscount > 0) d = Math.min(d, b.maxDiscount);
    return Math.round(Math.min(d, Math.max(0, subtotal - couponOnlyDiscount)) * 100) / 100;
  })();
  const couponDiscount = parseFloat((couponOnlyDiscount + businessDiscount).toFixed(2));
  const baseTotal      = parseFloat((subtotal + deliveryCharge + platformFee + packingCharge - couponDiscount).toFixed(2));

  // Mirror backend wallet logic: positive = discount, negative = extra charge
  // Only AVAILABLE balance (total − reserved) can be applied at checkout.
  const walletBalance    = walletData?.balance ?? 0;
  const walletReserved   = walletData?.reservedBalance ?? 0;
  const availableBalance = parseFloat(Math.max(0, walletBalance - walletReserved).toFixed(2));
  const walletAdjustment = availableBalance > 0
    ? Math.min(availableBalance, baseTotal)        // positive → discount
    : walletBalance < 0
      ? parseFloat(walletBalance.toFixed(2))       // negative → debt recovery
      : 0;
  const total = parseFloat((baseTotal - walletAdjustment).toFixed(2));

  // ── Coupon ─────────────────────────────────
  // Accepts an optional explicit code (used by the low-weight promo popup's
  // Apply button) — falls back to whatever's typed in the manual input.
  const handleValidateCoupon = async (codeOverride) => {
    const codeToApply = (codeOverride || couponCode).trim();
    if (!codeToApply) return;
    setCouponLoading(true);
    try {
      const { data } = await api.post('/coupon/validate', {
        code: codeToApply, orderAmount: subtotal, platform: 'koyambedu',
      });
      if (data.success) {
        setCouponApplied({ code: data.coupon.code, discount: data.discount });
        setCouponCode(data.coupon.code);
        toast.success(`Coupon applied! ₹${data.discount.toFixed(2)} off`);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Invalid coupon');
      setCouponApplied(null);
    } finally { setCouponLoading(false); }
  };

  // ── Low weight order promo ──────────────────
  // Total gross weight of everything in the cart, in kg. product.weightKg
  // is "kg per 1 unit" regardless of the unit (kg, piece, bunch, box, etc.)
  // — same convention used for the admin order weight summary.
  const cartWeightKg = (cart.items || []).reduce((sum, it) => {
    const weightPerUnit = it.product?.weightKg ?? 1;
    return sum + (it.quantity || 0) * weightPerUnit;
  }, 0);

  const [lowWeightPromo,      setLowWeightPromo]      = useState(null); // { enabled, thresholdKg, couponCode, discountType, discountValue, maxDiscount, description }
  const [showLowWeightPopup,  setShowLowWeightPopup]  = useState(false);
  const [lowWeightDismissed,  setLowWeightDismissed]  = useState(false);
  const [lowWeightApplying,   setLowWeightApplying]   = useState(false);

  useEffect(() => {
    api.get('/koyambedu/dev-settings/low-weight-promo')
      .then(r => { if (r.data?.success) setLowWeightPromo(r.data); })
      .catch(() => {});
  }, []);

  // Show once, only at the payment step, only while no coupon is already
  // applied and the user hasn't dismissed it this session — never auto-applies,
  // just surfaces the offer like Swiggy/Zomato's "available coupons" prompt.
  useEffect(() => {
    if (step !== 3) return;
    if (!lowWeightPromo?.enabled || !lowWeightPromo.couponCode) return;
    if (couponApplied) return;
    if (lowWeightDismissed) return;
    if (cartWeightKg > 0 && cartWeightKg < lowWeightPromo.thresholdKg) {
      setShowLowWeightPopup(true);
    }
  }, [step, lowWeightPromo, cartWeightKg, couponApplied, lowWeightDismissed]);

  const applyLowWeightPromo = async () => {
    if (!lowWeightPromo?.couponCode) return;
    setLowWeightApplying(true);
    await handleValidateCoupon(lowWeightPromo.couponCode);
    setLowWeightApplying(false);
    setShowLowWeightPopup(false);
  };

  // ── Place order ────────────────────────────
  const handlePlaceOrder = async () => {
    if (!addr.fullName || !addr.addressLine1 || !addr.pincode || !addr.phone) {
      toast.error('Please fill all address fields'); return;
    }
    if (!locationData?.lat) { toast.error('Please confirm your delivery location on the map'); return; }
    if (minQtyIssues.length > 0) {
      toast.error('Please update your cart — some items no longer meet the minimum order quantity');
      return;
    }
    setLoading(true);
    try {
      const slotObj = [...(availableSlots || []), ...ALL_SLOTS].find(s => s.key === selectedSlot);

      // If wallet covers the full order, skip Razorpay entirely.
      // Razorpay rejects ₹0 orders (minimum ₹1). Instead we pass paymentMethod: 'wallet_full'
      // which the backend treats as immediately confirmed with wallet deduction.
      const effectivePaymentMethod = total <= 0 ? 'wallet_full' : paymentMethod;

      const { data } = await api.post('/koyambedu/orders', {
        shippingAddress: addr,
        paymentMethod:   effectivePaymentMethod,
        deliverySlot:    slotObj?.label || '',
        deliverySlotKey: selectedSlot,
        deliveryDate:    selectedDate,
        buyerLocation: {
          lat:      locationData.lat,
          lng:      locationData.lng,
          areaName: locationData.areaName || '',
          city:     addr.city,
          pincode:  addr.pincode,
        },
        couponCode: couponApplied?.code || undefined,
        offers: activeOffers.length ? activeOffers : undefined,
      });

      // ── Wallet-only flow (total = ₹0) ──────────────────────────────────────
      // Backend already confirmed the order and deducted the wallet in placeOrder.
      if (effectivePaymentMethod === 'wallet_full') {
        await clearCart();
        setPlaced(data.order);
        toast.success('Order placed! Wallet balance applied in full.');
        return;
      }

      // ── Pay on delivery (registered business): order is already placed by the server ──
      if (effectivePaymentMethod === 'cod') {
        await clearCart();
        setPlaced(data.order);
        toast.success('Order placed! Pay on delivery.');
        return;
      }

      // ── Razorpay flow ───────────────────────────────────────────────────────
      const { data: rzp } = await api.post('/koyambedu/orders/create-razorpay', { orderId: data.order._id });
      const pendingOrderId = data.order._id;

      // Demo/review account — backend already marked this order paid on a
      // fake gateway id (see koyambeduController.createRazorpayOrder). Skip
      // the real widget and confirm it the same way the handler below does.
      if (rzp.demoMode) {
        try {
          await api.post('/koyambedu/orders/verify-payment', {
            orderId: pendingOrderId,
            razorpayOrderId: rzp.rzpOrderId,
            razorpayPaymentId: `demo_pay_${Date.now()}`,
            razorpaySignature: 'demo',
          });
          await clearCart();
          setPlaced(data.order);
          toast.success('Payment confirmed!');
        } catch {
          toast.error('Demo payment confirmation failed');
          setLoading(false);
        }
        return;
      }

      const launch = () => {
        // Guards against a real Razorpay/UPI race condition: on UPI intent
        // payments (customer switches to a UPI app and back), Razorpay's
        // checkout.js can fire `ondismiss` even though the payment is still
        // being processed and later succeeds — this order was NOT actually
        // cancelled. Previously `ondismiss` (and the verify-payment failure
        // handler) hard-deleted the pending order, which meant that when the
        // payment *did* go through moments later, there was nothing left in
        // our system to attach it to (money captured by Razorpay, customer's
        // cart still full, no order anywhere) — exactly what happened here.
        // Fix, matching the safe pattern already used by every other
        // checkout flow in the app (see Checkout.jsx): never delete the
        // order from the client. If it's genuinely abandoned it just sits as
        // payment_pending (visible/reconcilable by admin); if the payment
        // actually completes, the Razorpay webhook confirms it automatically.
        let handlerCalled = false;
        const rzpModal = new window.Razorpay({
          key:      rzp.keyId,
          amount:   rzp.amount * 100,
          currency: 'INR',
          name:     'Koyambedu Daily',
          description: `Order #${data.order.orderId}`,
          order_id: rzp.rzpOrderId,
          handler: async (resp) => {
            handlerCalled = true;
            try {
              await api.post('/koyambedu/orders/verify-payment', {
                orderId:           pendingOrderId,
                razorpayOrderId:   resp.razorpay_order_id,
                razorpayPaymentId: resp.razorpay_payment_id,
                razorpaySignature: resp.razorpay_signature,
              });
              // Cart cleared on backend in verifyPayment; sync local state
              await clearCart();
              setPlaced(data.order);
              toast.success('Payment confirmed!');
            } catch {
              // Verification call itself failed (network blip, etc.) — the
              // payment may still be genuinely captured on Razorpay's side.
              // Leave the order as payment_pending rather than deleting it;
              // the webhook will reconcile it if the payment did go through.
              toast.error('Could not confirm payment right now — if money was deducted, it will be verified automatically shortly. Please check My Orders in a few minutes before retrying.');
              setLoading(false);
            }
          },
          modal: {
            ondismiss: () => {
              // Only treat this as a genuine cancellation if the success
              // handler above never fired for this same checkout session.
              if (handlerCalled) return;
              toast('Payment cancelled — your cart is saved', { icon: '🛒' });
              setLoading(false);
            },
          },
          prefill: { name: addr.fullName, contact: addr.phone, email: user?.email || '' },
          theme:   { color: 'var(--brand-2,#16a34a)' },
        });
        rzpModal.open();
      };
      if (!window.Razorpay) {
        const s = document.createElement('script');
        s.src = 'https://checkout.razorpay.com/v1/checkout.js';
        s.onload = launch;
        document.body.appendChild(s);
      } else { launch(); }
    } catch (err) {
      if (err?.response?.data?.suggestExpress) setServerMin(Number(err.response.data.minOrderValue) || 0);   // shows the 'order on Express' card
      const violations = err?.response?.data?.minQtyViolations;
      if (violations?.length) {
        // The backend is the final authority — if it still rejected this
        // (e.g. a price/minQty change landed between our pre-payment fetch
        // and this submit), re-sync the cart so the banner above reflects
        // it immediately rather than leaving the user stuck on a generic error.
        await fetchCart();
        toast.error(`${violations.length} item${violations.length > 1 ? 's' : ''} below minimum quantity — please update your cart`);
      } else {
        toast.error(err?.response?.data?.message || 'Failed to place order');
      }
    } finally { setLoading(false); }
  };

  // ─────────────────────────────────────────────────────────────────
  // DEV-ONLY: Test payment handlers
  // Removed before production. Controlled by VITE_ENABLE_TEST_PAYMENT_BUTTONS.
  // ─────────────────────────────────────────────────────────────────
  const handleTestPaySuccess = async () => {
    if (!addr.fullName || !addr.addressLine1 || !addr.pincode || !addr.phone) {
      toast.error('Please fill all address fields'); return;
    }
    if (!locationData?.lat) { toast.error('Please confirm your delivery location on the map'); return; }
    setLoading(true);
    try {
      const slotObj = [...(availableSlots || []), ...ALL_SLOTS].find(s => s.key === selectedSlot);
      const { data } = await api.post('/koyambedu/orders', {
        shippingAddress: addr,
        paymentMethod:   'razorpay',
        deliverySlot:    slotObj?.label || '',
        deliverySlotKey: selectedSlot,
        deliveryDate:    selectedDate,
        buyerLocation: {
          lat:      locationData.lat,
          lng:      locationData.lng,
          areaName: locationData.areaName || '',
          city:     addr.city,
          pincode:  addr.pincode,
        },
        couponCode: couponApplied?.code || undefined,
        offers: activeOffers.length ? activeOffers : undefined,
      });
      // Bypass Razorpay — call dev test endpoint (mirrors verifyPayment without signature)
      await api.post('/koyambedu/orders/test-payment', { orderId: data.order._id });
      await clearCart();
      setPlaced(data.order);
      toast.success('[TEST] Payment simulated as successful!');
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Test payment failed');
    } finally { setLoading(false); }
  };

  const handleTestPayFailure = () => {
    // Mirror the Razorpay dismiss flow: no order created, cart preserved, show failure state.
    setTestPayFailed(true);
    toast.error('[TEST] Payment simulated as rejected.', { duration: 4000 });
  };

  // ── Test-payment failure screen ─────────────
  if (testPayFailed) return (
    <div className="min-h-screen flex flex-col items-center justify-center p-6 text-center" style={{ background: '#fef2f2' }}>
      <div className="w-20 h-20 rounded-full flex items-center justify-center mb-4 text-4xl" style={{ background: '#fee2e2' }}>❌</div>
      <h2 className="font-black text-2xl text-red-700 mb-1">Payment Failed</h2>
      <p className="text-gray-600 text-sm mb-1 font-semibold">[DEV] Simulated payment rejection</p>
      <p className="text-gray-500 text-xs mb-6 max-w-xs">
        This is a test-mode failure. Your cart is intact. Try again or use the real payment flow.
      </p>
      <button
        onClick={() => setTestPayFailed(false)}
        className="w-full max-w-xs py-3 rounded-2xl font-extrabold text-white mb-3"
        style={{ background: 'linear-gradient(135deg, var(--brand-2,#16a34a), #059669)' }}>
        Retry Payment
      </button>
      <button onClick={() => navigate('/koyambedu/cart')} className="text-gray-500 text-sm font-semibold">
        Back to Cart
      </button>
    </div>
  );

  // ── Success screen ─────────────────────────
  if (placedOrder) return (
    <div className="min-h-screen flex flex-col items-center justify-center p-6 text-center" style={{ background: '#f0fdf4' }}>
      <div className="w-20 h-20 rounded-full flex items-center justify-center mb-4 text-4xl"
        style={{ background: '#dcfce7' }}>✅</div>
      <h2 className="font-black text-2xl text-green-700 mb-1">Order Placed!</h2>
      <p className="text-gray-700 text-sm mb-1">Order ID: <strong className="text-gray-900">{placedOrder.orderId}</strong></p>
      <p className="text-gray-600 text-xs mb-4">
        {selectedDayName} · {fmtDisplayDate(selectedDateObj)}<br />
        {ALL_SLOTS.find(s => s.key === selectedSlot)?.display || ''}
      </p>
      <p className="text-gray-700 text-sm mb-6">WhatsApp updates at each stage.</p>
      <button onClick={() => navigate('/koyambedu/orders')}
        className="bg-green-600 text-white font-bold px-8 py-3 rounded-xl w-full max-w-xs">
        Track My Order
      </button>
      <button onClick={() => navigate('/koyambedu')} className="mt-3 text-green-600 text-sm font-semibold">
        Continue Shopping
      </button>
    </div>
  );

  return (
    <div className="min-h-screen" style={{ background: '#F5F4F2', paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 80px)' }}>

      {/* Header */}
      <div className="sticky top-0 z-20"
        style={{
          background: 'linear-gradient(135deg, #064e3b 0%, #065f46 50%, #059669 100%)',
          boxShadow: '0 4px 24px rgba(6,95,70,0.3)',
          paddingTop: 'env(safe-area-inset-top)',
        }}>
        <div className="px-4 py-3.5 flex items-center gap-3">
          <button onClick={() => step > 0 ? setStep(s => s - 1) : navigate(-1)}
            className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
            style={{ background: 'rgba(255,255,255,0.2)' }}>
            <FiArrowLeft size={16} className="text-white" />
          </button>
          <div className="flex-1">
            <h1 className="text-white font-extrabold text-base leading-tight">Checkout</h1>
            <p className="text-emerald-100 text-[10px] opacity-80">Koyambedu Daily</p>
          </div>
          {/* Quick exits — cart is preserved either way, nothing is lost by leaving */}
          <button onClick={() => navigate('/koyambedu/shop')}
            title="Add more products"
            className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
            style={{ background: 'rgba(255,255,255,0.2)' }}>
            <FiShoppingBag size={15} className="text-white" />
          </button>
          <button onClick={() => navigate('/koyambedu')}
            title="Go to Home"
            className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
            style={{ background: 'rgba(255,255,255,0.2)' }}>
            <FiHome size={16} className="text-white" />
          </button>
        </div>

        {/* Step indicator */}
        <div className="flex items-center justify-center gap-1 px-4 pb-3 overflow-x-auto">
          {STEP_LABELS.map((label, i) => (
            <div key={i} className="flex items-center gap-1 shrink-0">
              <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition
                ${i < step ? 'bg-white text-green-700' : i === step ? 'bg-white text-green-700' : 'text-white'}
              `} style={{ background: i <= step ? '#fff' : 'rgba(255,255,255,0.2)' }}>
                {i < step ? <FiCheck size={13} /> : i + 1}
              </div>
              <span className={`text-[10px] font-semibold whitespace-nowrap ${i === step ? 'text-white' : 'text-emerald-200'}`}>
                {label}
              </span>
              {i < STEP_LABELS.length - 1 && (
                <span className="text-emerald-300 mx-0.5 text-sm shrink-0">›</span>
              )}
            </div>
          ))}
        </div>
      </div>

      <div className="px-4 mt-4 space-y-4">

        {/* ═════ STEP 0 — ADDRESS FORM ═════ */}
        {step === 0 && (
          <div className="space-y-4 pb-24">
            {curConfirm && (
              <div className="rounded-2xl border-2 border-green-300 bg-green-50 p-4" style={{ boxShadow: '0 2px 16px rgba(22,163,74,0.15)' }}>
                <p className="text-[10px] font-black uppercase tracking-wide text-green-700">Is this your delivery address?</p>
                <p className="text-sm font-bold text-gray-900 mt-1">{curConfirm.text}</p>
                <p className="text-xs text-gray-500">Pincode {curConfirm.pincode}</p>
                <div className="flex gap-2 mt-3">
                  <button onClick={() => { setCurConfirm(null); setStep(2); }}
                    className="flex-1 py-2.5 rounded-xl bg-green-600 text-white text-sm font-black active:scale-[0.98]">Yes, deliver here</button>
                  <button onClick={() => setCurConfirm(null)}
                    className="px-4 py-2.5 rounded-xl border border-green-300 bg-white text-green-700 text-sm font-bold active:scale-[0.98]">Edit</button>
                </div>
              </div>
            )}
            <SavedAddressPicker
              addresses={user?.addresses || []}
              selectedId={selectedSavedAddrId}
              onUseCurrent={useCurrentForAddress}
              currentBusy={curBusy}
              onDeleted={(a) => { if (String(a._id) === selectedSavedAddrId) { manualAddrRef.current = true; setSelectedSavedAddrId(null); setAddr({ fullName: user?.name || '', phone: user?.phone || '', addressLine1: '', addressLine2: '', city: 'Chennai', pincode: '', landmark: '' }); } }}
              onSelect={a => {
                manualAddrRef.current = true;
                setSelectedSavedAddrId(String(a._id));
                setAddr({
                  fullName:     a.fullName     || '',
                  phone:        a.phone        || '',
                  addressLine1: a.addressLine1 || '',
                  addressLine2: a.addressLine2 || '',
                  city:         a.city         || 'Chennai',
                  pincode:      a.pincode      || '',
                  landmark:     '',
                });
              }}
              onNewAddress={() => {
                manualAddrRef.current = true;
                setSelectedSavedAddrId(null);
                setAddr({ fullName: user?.name || '', phone: user?.phone || '', addressLine1: '', addressLine2: '', city: 'Chennai', pincode: '', landmark: '' });
              }}
            />

            <div className="bg-white rounded-2xl p-4 space-y-3"
              style={{ boxShadow: '0 2px 16px rgba(0,0,0,0.07)' }}>
              <h2 className="font-bold text-gray-800 text-sm">
                {selectedSavedAddrId ? 'Confirm Address' : 'Delivery Address'}
              </h2>

              <div>
                <label className="text-xs text-gray-700 font-semibold">Full Name *</label>
                <input
                  type="text" value={addr.fullName}
                  onChange={e => setAddr(a => ({ ...a, fullName: e.target.value }))}
                  placeholder="Your full name"
                  className="w-full mt-1 border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-green-400"
                />
              </div>

              <div>
                <label className="text-xs text-gray-700 font-semibold">Phone Number *</label>
                <input
                  type="tel" inputMode="numeric" value={addr.phone}
                  onChange={e => setAddr(a => ({ ...a, phone: e.target.value.replace(/\D/g,'').slice(0,10) }))}
                  placeholder="10-digit mobile number"
                  className={`w-full mt-1 border rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 ${
                    addr.phone && !/^[6-9]\d{9}$/.test(addr.phone)
                      ? 'border-red-300 focus:ring-red-300'
                      : 'border-gray-200 focus:ring-green-400'
                  }`}
                />
                {addr.phone && !/^[6-9]\d{9}$/.test(addr.phone) && (
                  <p className="text-xs text-red-500 mt-0.5">Valid 10-digit Indian number required</p>
                )}
              </div>

              <div>
                <label className="text-xs text-gray-700 font-semibold">Door No / Street *</label>
                <input
                  type="text" value={addr.addressLine1}
                  onChange={e => setAddr(a => ({ ...a, addressLine1: e.target.value }))}
                  placeholder="Door number, street name"
                  className="w-full mt-1 border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-green-400"
                />
              </div>

              <div>
                <label className="text-xs text-gray-700 font-semibold">Address Line 2</label>
                <input
                  type="text" value={addr.addressLine2}
                  onChange={e => setAddr(a => ({ ...a, addressLine2: e.target.value }))}
                  placeholder="Apartment, colony, area"
                  className="w-full mt-1 border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-green-400"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-gray-700 font-semibold">City</label>
                  <input
                    type="text" value={addr.city}
                    onChange={e => setAddr(a => ({ ...a, city: e.target.value }))}
                    className="w-full mt-1 border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-green-400"
                  />
                </div>
                <div>
                  <label className="text-xs text-gray-700 font-semibold">Pincode *</label>
                  <input
                    type="number" inputMode="numeric" value={addr.pincode}
                    onChange={e => setAddr(a => ({ ...a, pincode: e.target.value.slice(0,6) }))}
                    placeholder="6-digit pincode"
                    className="w-full mt-1 border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-green-400"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs text-gray-700 font-semibold">Landmark (optional)</label>
                <input
                  type="text" value={addr.landmark}
                  onChange={e => setAddr(a => ({ ...a, landmark: e.target.value }))}
                  placeholder="Near bus stop, temple, etc."
                  className="w-full mt-1 border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-green-400"
                />
              </div>
            </div>

            <div className="rounded-xl px-3 py-2.5 text-[11px] leading-relaxed"
              style={{ background: '#eff6ff', border: '1px solid #bfdbfe', color: '#1d4ed8' }}>
              🔒 Your exact address is <strong>never</strong> shared with sellers. Only your area name is visible to them.
            </div>

            {/* Save address checkbox — only shown when entering a new address */}
            {user && !selectedSavedAddrId && (
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={saveAddrChecked}
                  onChange={e => setSaveAddrChecked(e.target.checked)}
                  className="w-4 h-4 accent-green-600"
                />
                <span className="text-xs text-gray-600 font-medium">Save this address to my account</span>
              </label>
            )}

          </div>
        )}

        {/* ═════ STEP 1 — MAP ═════ */}
        {step === 1 && (
          <div className="space-y-4 pb-24">
            <div className="bg-white rounded-2xl p-4 space-y-1"
              style={{ boxShadow: '0 2px 16px rgba(0,0,0,0.07)' }}>
              <h2 className="font-bold text-gray-800 text-sm">Pin Your Location</h2>
              <p className="text-xs text-gray-600">
                Drag the map so the green pin sits exactly on your building, then tap Confirm.
              </p>
            </div>

            <EmbeddedMapPicker
              ref={mapPickerRef}
              initialCenter={mapInitCenter}
              onLocationConfirmed={handleLocationConfirmed}
              onStateChange={setMapBtnState}
            />

          </div>
        )}

        {/* ═════ STEP 2 — DELIVERY SLOT ═════ */}
        {step === 2 && (
          <div className="space-y-4 pb-24">

            {/* Delivery address summary */}
            <div className="bg-white rounded-2xl p-4"
              style={{ boxShadow: '0 2px 16px rgba(0,0,0,0.07)', border: '1.5px solid #d1fae5' }}>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2.5 flex-1 min-w-0">
                  <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5"
                    style={{ background: '#dcfce7' }}>
                    <FiMapPin size={15} className="text-green-600" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-[10px] font-bold text-green-700 uppercase tracking-wider mb-0.5">Delivering to</p>
                    <p className="text-sm font-bold text-gray-800">
                      {addr.fullName}{addr.phone ? ` · ${addr.phone}` : ''}
                    </p>
                    <p className="text-xs text-gray-600 mt-0.5 leading-relaxed">
                      {[addr.addressLine1, addr.addressLine2, addr.city, addr.pincode].filter(Boolean).join(', ')}
                    </p>
                    {locationData?.areaName && (
                      <p className="text-[11px] text-green-600 font-semibold mt-1">
                        📌 {locationData.areaName}
                      </p>
                    )}
                  </div>
                </div>
                <button
                  onClick={() => setStep(0)}
                  className="shrink-0 text-xs font-bold text-green-700 border border-green-200 px-3 py-1.5 rounded-xl bg-green-50 active:scale-95 transition">
                  Change
                </button>
              </div>
            </div>

            {/* Market hours notice */}
            {effectiveSameDay.enabled && (
              <div className="px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 flex items-center gap-2">
                <span className="text-amber-500 text-sm shrink-0">🕘</span>
                <p className="text-amber-700 text-[11px] leading-snug">
                  Orders for the current day must be placed before <strong>{fmtCutoffDisplay(effectiveSameDay.cutoffTime)}</strong> — Koyambedu wholesale market closes early.
                </p>
              </div>
            )}

            {/* Header */}
            <div className="bg-white rounded-2xl p-4"
              style={{ boxShadow: '0 2px 16px rgba(0,0,0,0.07)' }}>
              <h2 className="font-bold text-gray-800 text-sm">Choose Delivery Date & Slot</h2>
              <p className="text-xs text-gray-400 mt-0.5">
                {!effectiveSameDay.enabled
                  ? 'Same-day delivery is currently unavailable. Showing tomorrow\'s slots.'
                  : todayDisabled
                  ? `Same-day booking closed (after ${fmtCutoffDisplay(effectiveSameDay.cutoffTime)}). Showing tomorrow's slots.`
                  : 'Select a delivery date and time slot.'}
              </p>
            </div>

            {/* ── Today / Tomorrow tabs ── */}
            <div className="bg-white rounded-2xl overflow-hidden"
              style={{ boxShadow: '0 2px 16px rgba(0,0,0,0.07)' }}>
              <div className="flex">
                {/* Today tab — hidden entirely when same-day delivery is globally off */}
                {effectiveSameDay.enabled && (
                <button
                  disabled={todayDisabled}
                  onClick={() => handleTabChange('today')}
                  className="flex-1 py-4 flex flex-col items-center gap-0.5 transition relative"
                  style={{
                    background: deliveryTab === 'today' ? '#f0fdf4' : '#fff',
                    borderBottom: `3px solid ${deliveryTab === 'today' ? 'var(--brand-2,#16a34a)' : 'transparent'}`,
                    opacity: todayDisabled ? 0.4 : 1,
                    cursor: todayDisabled ? 'not-allowed' : 'pointer',
                  }}>
                  <span className="text-xs font-black tracking-wide uppercase"
                    style={{ color: deliveryTab === 'today' ? '#166534' : '#6b7280' }}>
                    Today
                  </span>
                  <span className="text-[11px] font-semibold"
                    style={{ color: deliveryTab === 'today' ? 'var(--brand-2,#16a34a)' : '#9ca3af' }}>
                    {fmtDisplayDate(todayIST)}
                  </span>
                  {todayDisabled && (
                    <span className="text-[9px] font-bold text-red-400 mt-0.5">CLOSED</span>
                  )}
                </button>
                )}

                {/* Divider */}
                {effectiveSameDay.enabled && <div className="w-px bg-gray-100 self-stretch" />}

                {/* Tomorrow tab — hidden when the admin limits booking to today only */}
                {(advanceDays >= 2 || comboActive) && (
                <button
                  onClick={() => handleTabChange('tomorrow')}
                  className="flex-1 py-4 flex flex-col items-center gap-0.5 transition"
                  style={{
                    background: deliveryTab === 'tomorrow' ? '#f0fdf4' : '#fff',
                    borderBottom: `3px solid ${deliveryTab === 'tomorrow' ? 'var(--brand-2,#16a34a)' : 'transparent'}`,
                  }}>
                  <span className="text-xs font-black tracking-wide uppercase"
                    style={{ color: deliveryTab === 'tomorrow' ? '#166534' : '#6b7280' }}>
                    Tomorrow
                  </span>
                  <span className="text-[11px] font-semibold"
                    style={{ color: deliveryTab === 'tomorrow' ? 'var(--brand-2,#16a34a)' : '#9ca3af' }}>
                    {fmtDisplayDate(tomorrowIST)}
                  </span>
                </button>
                )}
              </div>
            </div>

            {/* ── Pre-book: later dates opened by admin ── */}
            {!comboActive && laterDates.length > 0 && (
              <div className="bg-white rounded-2xl px-4 py-3" style={{ boxShadow: '0 2px 16px rgba(0,0,0,0.07)' }}>
                <p className="text-[11px] font-bold text-gray-500 uppercase tracking-wider mb-2">📆 Book in advance</p>
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {laterDates.map(({ dateISO }) => {
                    const d = new Date(dateISO + 'T00:00:00');
                    const active = deliveryTab === 'later' && laterDate === dateISO;
                    return (
                      <button key={dateISO} onClick={() => pickLaterDate(dateISO)}
                        className="shrink-0 rounded-xl px-3 py-2 text-center transition"
                        style={{ background: active ? '#f0fdf4' : '#f9fafb', border: `2px solid ${active ? 'var(--brand-2,#16a34a)' : '#e5e7eb'}` }}>
                        <span className="block text-[10px] font-black uppercase" style={{ color: active ? '#166534' : '#6b7280' }}>{d.toLocaleDateString('en-IN', { weekday: 'short' })}</span>
                        <span className="block text-xs font-bold" style={{ color: active ? 'var(--brand-2,#16a34a)' : '#374151' }}>{d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* ── Slot list ── */}
            <div className="bg-white rounded-2xl p-4 space-y-2"
              style={{ boxShadow: '0 2px 16px rgba(0,0,0,0.07)' }}>
              <p className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-3">
                Available Delivery Slots — {fmtDisplayDate(selectedDateObj)}
              </p>

              {/* Loading state */}
              {slotsLoading ? (
                <div className="flex justify-center py-6">
                  <div className="w-6 h-6 border-3 border-green-500 border-t-transparent rounded-full animate-spin" />
                </div>
              ) : scheduleStatus === 'closed' ? (
                /* Date closed by admin */
                <div className="text-center py-6">
                  <span className="text-3xl">🚫</span>
                  <p className="text-sm font-bold text-gray-700 mt-2">No deliveries on this date</p>
                  <p className="text-xs text-gray-400 mt-1">This delivery date is currently unavailable. Please choose another date.</p>
                  <button onClick={() => handleTabChange(deliveryTab === 'tomorrow' && !todayDisabled ? 'today' : 'tomorrow')}
                    className="mt-3 text-green-600 text-sm font-bold underline">
                    Switch to {deliveryTab === 'tomorrow' && !todayDisabled ? 'Today' : 'Tomorrow'} →
                  </button>
                </div>
              ) : visibleSlots.length === 0 ? (
                /* No slots available (time cutoff or all full/disabled) */
                <div className="text-center py-6">
                  <span className="text-3xl">⏰</span>
                  <p className="text-sm font-bold text-gray-700 mt-2">
                    {deliveryTab === 'today' ? 'No same-day slots available' : 'No slots available for this date'}
                  </p>
                  <p className="text-xs text-gray-400 mt-1">
                    {deliveryTab === 'today' ? 'Please select Tomorrow to book your delivery.' : 'All slots are either full or disabled.'}
                  </p>
                  {deliveryTab === 'today' && (
                    <button onClick={() => handleTabChange('tomorrow')}
                      className="mt-3 text-green-600 text-sm font-bold underline">
                      Switch to Tomorrow →
                    </button>
                  )}
                </div>
              ) : (
                visibleSlots.map(sl => {
                  const isFull = sl.remaining !== undefined && sl.remaining <= 0;
                  const isAlmostFull = sl.remaining !== undefined && sl.remaining > 0 && sl.remaining <= 10;
                  return (
                    <button key={sl.key} onClick={() => !isFull && setSelectedSlot(sl.key)}
                      disabled={isFull}
                      className="w-full flex items-center gap-3 px-4 py-3.5 rounded-xl text-sm font-semibold transition-all active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed"
                      style={{
                        background: selectedSlot === sl.key ? '#f0fdf4' : '#f9fafb',
                        border: `2px solid ${selectedSlot === sl.key ? 'var(--brand-2,#16a34a)' : '#e5e7eb'}`,
                        color: selectedSlot === sl.key ? '#166534' : '#374151',
                      }}>
                      <div className="w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 transition"
                        style={{
                          borderColor: selectedSlot === sl.key ? 'var(--brand-2,#16a34a)' : '#d1d5db',
                          background: selectedSlot === sl.key ? 'var(--brand-2,#16a34a)' : 'white',
                        }}>
                        {selectedSlot === sl.key && <div className="w-2 h-2 rounded-full bg-white" />}
                      </div>
                      <span className="flex-1 text-left">{sl.display}</span>
                      {isFull && <span className="text-[10px] font-bold text-red-500 bg-red-50 px-2 py-0.5 rounded-full">Full</span>}
                      {isAlmostFull && !isFull && <span className="text-[10px] font-bold text-amber-600 bg-amber-50 px-2 py-0.5 rounded-full">{sl.remaining} left</span>}
                      {selectedSlot === sl.key && <FiCheck size={16} className="text-green-600 shrink-0" />}
                    </button>
                  );
                })
              )}
            </div>

            {/* ── Tomorrow-only: Market Price Notice ── */}
            {deliveryTab !== 'today' && (
              <div className="rounded-2xl px-4 py-3.5 space-y-2.5"
                style={{ background: '#fffbf0', border: '1.5px solid #fed7aa' }}>
                {/* Header */}
                <div className="flex items-center gap-2">
                  <span className="text-base">📋</span>
                  <p className="text-orange-900 font-black text-sm">Prices are today's estimates</p>
                </div>
                <p className="text-orange-700 text-xs leading-relaxed">
                  We source fresh from Koyambedu market tomorrow morning. The final price may be slightly different from what you see now.
                </p>
                {/* Two outcome pills */}
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center gap-2 rounded-xl px-3 py-2" style={{ background: 'rgba(22,163,74,0.08)' }}>
                    <span className="text-base shrink-0">💚</span>
                    <p className="text-green-800 text-xs font-semibold leading-snug">
                      Price drops? — Savings go straight to your Wallet
                    </p>
                  </div>
                  <div className="flex items-center gap-2 rounded-xl px-3 py-2" style={{ background: 'rgba(217,119,6,0.08)' }}>
                    <span className="text-base shrink-0">⚡</span>
                    <p className="text-amber-800 text-xs font-semibold leading-snug">
                      Price rises? — Small difference adjusted in your next order
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Validation hint */}
            {!selectedSlot && visibleSlots.length > 0 && (
              <p className="text-xs text-center text-amber-600 font-semibold">
                Select a delivery slot to continue.
              </p>
            )}
          </div>
        )}

        {/* Floating bottom bar — Step 0 */}
        {step === 0 && (
          <div className="fixed bottom-0 left-0 right-0 above-bottom-nav bg-white border-t border-gray-100 px-4 pt-3 z-[9970]"
            style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 12px)', boxShadow: '0 -4px 20px rgba(0,0,0,0.08)' }}>
            <button
              onClick={async () => {
                if (!addr.fullName || !addr.addressLine1 || !addr.pincode || !addr.phone) {
                  toast.error('Please fill all required fields'); return;
                }
                if (!/^[6-9]\d{9}$/.test(addr.phone)) {
                  toast.error('Enter a valid 10-digit Indian mobile number'); return;
                }
                try {
                  localStorage.setItem('kbd_last_addr', JSON.stringify({
                    fullName: addr.fullName, phone: addr.phone,
                    addressLine1: addr.addressLine1, addressLine2: addr.addressLine2,
                    city: addr.city, pincode: addr.pincode,
                  }));
                } catch { /* non-blocking */ }
                if (user && !selectedSavedAddrId && saveAddrChecked) {
                  try {
                    const { data: added } = await api.post('/auth/add-address', {
                      fullName: addr.fullName, phone: addr.phone,
                      addressLine1: addr.addressLine1, addressLine2: addr.addressLine2,
                      city: addr.city, pincode: addr.pincode,
                    });
                    // remember which saved address this is, so the pin we are about to
                    // ask for gets stored WITH it
                    const mine = (added?.addresses || []).find(a => sameAddress(a));
                    if (mine) setSelectedSavedAddrId(String(mine._id));
                    await loadUser();
                  } catch { /* non-blocking */ }
                }
                // Saved address that already has its pin → no map step.
                const savedSel = (user?.addresses || []).find(a => String(a._id) === String(selectedSavedAddrId));
                if (savedSel && savedSel.lat != null && savedSel.lng != null && sameAddress(savedSel)) {
                  const ok = await applyPin(savedSel.lat, savedSel.lng, savedSel.areaName);
                  if (ok) { setStep(2); return; }
                  toast.error('Please re-confirm the delivery location on the map');
                }
                goToMapStep();
              }}
              className="w-full py-3.5 rounded-2xl font-extrabold text-white text-sm transition active:scale-[0.98]"
              style={{ background: 'linear-gradient(135deg, var(--brand-2,#16a34a), #059669)', boxShadow: '0 4px 16px rgba(22,163,74,0.4)' }}>
              Next: Pin Location on Map →
            </button>
          </div>
        )}

        {/* Floating bottom bar — Step 1 (map pin) */}
        {step === 1 && (
          <div className="fixed bottom-0 left-0 right-0 above-bottom-nav bg-white border-t border-gray-100 px-4 pt-3 z-[9970]"
            style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 12px)', boxShadow: '0 -4px 20px rgba(0,0,0,0.08)' }}>
            <div className="flex gap-3">
              <button onClick={() => setStep(0)}
                className="flex-shrink-0 px-4 py-3.5 rounded-2xl font-bold text-green-700 text-sm border-2 border-green-200 bg-white transition active:scale-[0.98]">
                ← Back
              </button>
              <button
                onClick={() => mapPickerRef.current?.triggerConfirm()}
                disabled={mapBtnState.disabled}
                className="flex-1 py-3.5 rounded-2xl font-extrabold text-white text-sm flex items-center justify-center gap-2 transition active:scale-[0.98] disabled:opacity-50"
                style={{
                  background: mapBtnState.disabled
                    ? '#d1d5db'
                    : 'linear-gradient(135deg,var(--brand-2,#16a34a),#059669)',
                  boxShadow: mapBtnState.disabled
                    ? 'none'
                    : '0 4px 16px rgba(22,163,74,0.4)',
                }}>
                <FiCheck size={16} />
                {mapBtnState.label}
              </button>
            </div>
          </div>
        )}

        {/* Floating bottom bar — Step 2 */}
        {step === 2 && (
          <div className="fixed bottom-0 left-0 right-0 above-bottom-nav bg-white border-t border-gray-100 px-4 pt-3 z-[9970]"
            style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 12px)', boxShadow: '0 -4px 20px rgba(0,0,0,0.08)' }}>
            <div className="flex gap-3">
              <button onClick={() => setStep(1)}
                className="flex-1 border-2 border-green-200 text-green-700 font-bold py-3 rounded-xl text-sm bg-white">
                ← Back
              </button>
              <button
                onClick={() => {
                  if (!selectedSlot) { toast.error('Please select a delivery slot.'); return; }
                  setStep(3);
                }}
                disabled={!selectedSlot}
                className="flex-1 text-white font-bold py-3 rounded-xl text-sm disabled:opacity-40 transition"
                style={{ background: selectedSlot ? 'linear-gradient(135deg, var(--brand-2,#16a34a), #059669)' : '#9ca3af' }}>
                {selectedSlot ? 'Continue to Payment →' : 'Select a Slot First'}
              </button>
            </div>
          </div>
        )}

        {/* ═════ STEP 3 — PAYMENT ═════ */}
        {step === 3 && (
          <div className="space-y-4 pb-24">
            {/* Minimum-quantity violations — must be resolved before payment */}
            {minQtyIssues.length > 0 && (
              <div className="bg-red-50 border-2 border-red-200 rounded-2xl p-4">
                <p className="font-black text-red-700 text-sm mb-1">⚠️ Cart needs an update before you can pay</p>
                <p className="text-red-600 text-xs mb-3">
                  The minimum order quantity has changed for {minQtyIssues.length === 1 ? 'this item' : 'these items'} since you added {minQtyIssues.length === 1 ? 'it' : 'them'} to your cart:
                </p>
                <div className="space-y-2 mb-3">
                  {minQtyIssues.map((it, i) => (
                    <div key={i} className="bg-white rounded-xl p-2.5 border border-red-100 flex items-center justify-between">
                      <div>
                        <p className="text-xs font-bold text-gray-800">{it.name}{it.gradeName ? ` (${it.gradeName})` : ''}</p>
                        <p className="text-[11px] text-red-500">In cart: {it.quantity} {it.unit} · Needs at least {it.minQty} {it.unit}</p>
                      </div>
                    </div>
                  ))}
                </div>
                <button onClick={() => navigate('/cart')}
                  className="w-full bg-red-600 text-white font-bold text-xs py-2.5 rounded-xl active:scale-95 transition">
                  Update Cart
                </button>
              </div>
            )}

            {/* Summary pills */}
            <div className="bg-white rounded-2xl p-4 space-y-2.5"
              style={{ boxShadow: '0 2px 16px rgba(0,0,0,0.07)' }}>
              <h2 className="font-bold text-gray-800 text-sm mb-1">Order Summary</h2>
              <div className="flex items-center justify-between text-sm border-b border-gray-50 pb-2">
                <span className="text-gray-600 flex items-center gap-1.5"><FiMapPin size={13} /> Area</span>
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-gray-700">{locationData?.areaName || '—'}</span>
                  <button onClick={() => setStep(1)} className="text-green-500 text-xs underline">Change</button>
                </div>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-gray-600">📅 Delivery</span>
                <div className="flex items-center gap-2">
                  <div className="text-right">
                    <p className="font-semibold text-gray-700 text-xs">
                      {selectedDayName} · {fmtDisplayDate(selectedDateObj)}
                    </p>
                    <p className="text-[11px] text-green-600 font-medium">
                      {ALL_SLOTS.find(s => s.key === selectedSlot)?.display || '—'}
                    </p>
                  </div>
                  <button onClick={() => setStep(2)} className="text-green-500 text-xs underline">Change</button>
                </div>
              </div>
            </div>

            {/* Payment method */}
            <div className="bg-white rounded-2xl p-4 space-y-3"
              style={{ boxShadow: '0 2px 16px rgba(0,0,0,0.07)' }}>
              <h2 className="font-bold text-gray-800 text-sm">Payment Method</h2>
              {[
                { val: 'razorpay', label: 'Online Payment',   sub: 'Card / UPI / NetBanking', icon: '💳' },
                // Pay on delivery appears ONLY for registered businesses the admin enabled it for
                ...(business?.payOnDelivery && total > 0 && !(business.podMaxOrderValue > 0 && total > business.podMaxOrderValue)
                  ? [{ val: 'cod', label: 'Pay on Delivery', sub: 'Pay cash / UPI when your order arrives', icon: '🚚' }] : []),
              ].map(opt => (
                <button key={opt.val} onClick={() => setPaymentMethod(opt.val)}
                  className="w-full p-3.5 rounded-xl text-left flex items-center gap-3 transition"
                  style={{
                    background: paymentMethod === opt.val ? '#f0fdf4' : '#f9fafb',
                    border: `2px solid ${paymentMethod === opt.val ? 'var(--brand-2,#16a34a)' : '#e5e7eb'}`,
                  }}>
                  <span className="text-2xl">{opt.icon}</span>
                  <div className="flex-1">
                    <p className="font-semibold text-gray-800 text-sm">{opt.label}</p>
                    <p className="text-xs text-gray-600">{opt.sub}</p>
                  </div>
                  {paymentMethod === opt.val && <FiCheck size={18} className="text-green-600" />}
                </button>
              ))}
            </div>

            {/* ── Wallet balance card ── */}
            {walletData !== null && (walletBalance !== 0 || walletReserved > 0) && (
              <div className="rounded-2xl px-4 py-3 flex items-start gap-3"
                style={{
                  background: availableBalance > 0 ? '#f0fdf4' : walletBalance < 0 ? '#fffbeb' : '#f9fafb',
                  border: `1.5px solid ${availableBalance > 0 ? '#bbf7d0' : walletBalance < 0 ? '#fde68a' : '#e5e7eb'}`,
                }}>
                <span className="text-xl shrink-0 mt-0.5">
                  {availableBalance > 0 ? '💚' : walletBalance < 0 ? '⚠️' : '🔒'}
                </span>
                <div className="flex-1">
                  {availableBalance > 0 ? (
                    <>
                      <p className="text-green-800 text-sm font-bold leading-snug">
                        ₹{availableBalance.toFixed(2)} Wallet Credit will be applied
                      </p>
                      {walletReserved > 0 && (
                        <p className="text-amber-600 text-xs mt-0.5">
                          ₹{walletReserved.toFixed(2)} reserved for pending refund (not usable here)
                        </p>
                      )}
                      {walletReserved === 0 && (
                        <p className="text-green-600 text-xs mt-0.5">
                          Auto-applied as a discount on your order.
                        </p>
                      )}
                    </>
                  ) : walletBalance < 0 ? (
                    <>
                      <p className="text-amber-800 text-sm font-bold leading-snug">
                        Wallet Adjustment: ₹{Math.abs(walletBalance).toFixed(2)} due
                      </p>
                      <p className="text-amber-600 text-xs mt-0.5">
                        A previous price difference will be recovered in this order.
                      </p>
                    </>
                  ) : (
                    <>
                      <p className="text-gray-700 text-sm font-bold leading-snug">
                        Wallet Balance Reserved
                      </p>
                      <p className="text-gray-500 text-xs mt-0.5">
                        ₹{walletBalance.toFixed(2)} is reserved for your pending refund request — not available for purchases.
                      </p>
                    </>
                  )}
                </div>
              </div>
            )}

            {/* Offers the customer can opt into */}
            {offerState.length > 0 && (() => {
              const dO = offerState.find(o => o.key === 'delivery'), pO = offerState.find(o => o.key === 'platform');
              const bundle = !!(dO && pO && dO.eligible && pO.eligible);
              const bundleOn = bundle && activeOffers.includes('delivery') && activeOffers.includes('platform');
              const toggleBundle = () => setPickedOffers(p => bundleOn ? p.filter(x => x !== 'delivery' && x !== 'platform') : [...new Set([...p, 'delivery', 'platform'])]);
              const full = (o) => o.percent >= 100;
              return bundle ? (
              <div className={`rounded-2xl p-4 border-2 ${bundleOn ? 'border-green-500 bg-green-50' : 'border-amber-300 bg-gradient-to-r from-amber-50 to-orange-50'}`} style={{ boxShadow: '0 2px 16px rgba(0,0,0,0.07)' }}>
                <p className="text-[11px] font-black tracking-wide text-orange-600 uppercase">🎁 Special offer just for you</p>
                <p className="text-sm font-bold text-gray-800 mt-0.5">
                  {full(dO) ? 'Free delivery' : `${dO.percent}% off delivery`} + {full(pO) ? 'free platform fee' : `${pO.percent}% off platform fee`}
                </p>
                <p className="text-[11px] text-gray-500 mb-2">{bundleOn ? 'Offer applied — you are saving on both charges. This is separate from promo codes.' : 'One tap to waive both charges on this order. You can still use a promo code as well.'}</p>
                <button type="button" onClick={toggleBundle}
                  className={`w-full font-bold text-sm py-2.5 rounded-xl active:scale-95 transition ${bundleOn ? 'bg-green-600 text-white' : 'bg-orange-500 text-white'}`}>
                  {bundleOn ? '✓ Offer applied · Tap to remove' : 'Claim special offer'}
                </button>
              </div>
              ) : (
              <div className="bg-white rounded-2xl p-4 space-y-2" style={{ boxShadow: '0 2px 16px rgba(0,0,0,0.07)' }}>
                <h2 className="font-bold text-gray-800 text-sm">🎁 Special offers just for you</h2>
                {offerState.map(o => {
                  const on = activeOffers.includes(o.key);
                  return (
                    <div key={o.key} className={`flex items-center justify-between gap-2 rounded-xl border p-2.5 ${o.eligible ? (on ? 'border-green-500 bg-green-50' : 'border-green-200 bg-white') : 'border-gray-200 bg-gray-50'}`}>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-gray-800">{o.title}{o.percent < 100 ? ` (${o.percent}% off)` : ''}</p>
                        <p className="text-[11px] text-gray-500">{o.eligible ? (on ? 'Offer applied' : `Available on orders of ₹${o.minOrder}+`) : `Add ₹${o.shortBy} more to unlock (orders of ₹${o.minOrder}+)`}</p>
                      </div>
                      <button type="button" disabled={!o.eligible} onClick={() => toggleOffer(o.key)}
                        className={`shrink-0 text-xs font-bold px-3 py-1.5 rounded-lg ${on ? 'bg-green-600 text-white' : o.eligible ? 'bg-green-100 text-green-700' : 'bg-gray-200 text-gray-400'}`}>
                        {on ? '✓ Applied' : 'Apply'}
                      </button>
                    </div>
                  );
                })}
              </div>
              );
            })()}

            {/* Price breakdown */}
            <div className="bg-white rounded-2xl p-4"
              style={{ boxShadow: '0 2px 16px rgba(0,0,0,0.07)' }}>
              <h2 className="font-bold text-gray-800 text-sm mb-3">Bill Details</h2>
              {cart.items?.map((it, idx) => (
                <div key={idx} className="flex justify-between text-xs text-gray-700 mb-1.5">
                  <span>{it.name}{it.gradeKey ? ` - ${it.gradeName || it.gradeKey}` : ''} × {it.quantity} {it.unit}</span>
                  <span>₹{((it.unitPrice || 0) * it.quantity).toFixed(0)}</span>
                </div>
              ))}
              <div className="border-t border-gray-100 mt-2 pt-2 space-y-1.5 text-sm">
                <div className="flex justify-between text-gray-700 font-medium"><span>Products Total</span><span>₹{subtotal.toFixed(2)}</span></div>
                <div className="flex justify-between text-gray-700 font-medium">
                  <span className="flex items-center gap-1">
                    {hubName ? 'Delivery Charges from nearest hub' : 'Delivery Charges'}
                    {distanceKm !== null && (
                      <span className="text-[10px] bg-green-50 text-green-600 font-semibold px-1.5 py-0.5 rounded-full">
                        {distanceKm} km{hubName ? ` · ${hubName}` : ''}
                      </span>
                    )}
                    {isSmallOrder && (
                      <span className="text-[10px] bg-orange-50 text-orange-500 font-bold px-1.5 py-0.5 rounded-full">Small order deal</span>
                    )}
                  </span>
                  <span>
                    {originalDeliveryCharge != null && (
                      <span className="text-gray-400 line-through mr-1.5">₹{originalDeliveryCharge}</span>
                    )}
                    <span className={originalDeliveryCharge != null ? 'text-green-600 font-bold' : ''}>₹{deliveryCharge}</span>
                  </span>
                </div>
                <div className="flex justify-between text-gray-700 font-medium">
                  <span>Platform Fee</span>
                  <span>
                    {originalPlatformFee != null && (
                      <span className="text-gray-400 line-through mr-1.5">₹{originalPlatformFee}</span>
                    )}
                    <span className={originalPlatformFee != null ? 'text-green-600 font-bold' : ''}>₹{platformFee}</span>
                  </span>
                </div>
                {packingCharge > 0 && (
                  <div className="flex justify-between text-gray-700 font-medium"><span>Packing Charge</span><span>₹{packingCharge}</span></div>
                )}
                {couponOnlyDiscount > 0 && (
                  <div className="flex justify-between font-semibold text-green-600">
                    <span>Promo ({couponApplied?.code})</span><span>−₹{couponOnlyDiscount.toFixed(2)}</span>
                  </div>
                )}
                {businessDiscount > 0 && (
                  <div className="flex justify-between font-semibold text-green-600">
                    <span>🏢 Business discount</span><span>−₹{businessDiscount.toFixed(2)}</span>
                  </div>
                )}
                {walletAdjustment > 0 && (
                  <div className="flex justify-between font-semibold text-green-600">
                    <span className="flex items-center gap-1">💚 Wallet Credit <span className="text-[10px] font-normal text-green-500">(auto-applied)</span></span>
                    <span>−₹{walletAdjustment.toFixed(2)}</span>
                  </div>
                )}
                {walletAdjustment < 0 && (
                  <div className="flex justify-between font-semibold text-amber-600">
                    <span className="flex items-center gap-1">⚠️ Wallet Recovery <span className="text-[10px] font-normal text-amber-500">(price adjustment)</span></span>
                    <span>+₹{Math.abs(walletAdjustment).toFixed(2)}</span>
                  </div>
                )}
                <div className="flex justify-between font-bold text-gray-800 border-t border-gray-100 pt-2">
                  <span>Grand Total</span><span className="text-green-700">₹{total.toFixed(2)}</span>
                </div>
              </div>

              {/* Coupon */}
              <div className="mt-3">
                {couponApplied ? (
                  <div className="flex items-center justify-between rounded-xl px-3 py-2"
                    style={{ background: '#f0fdf4', border: '1px solid #bbf7d0' }}>
                    <span className="text-green-600 text-xs font-bold">🎉 {couponApplied.code} — −₹{couponApplied.discount.toFixed(2)}</span>
                    <button onClick={() => { setCouponApplied(null); setCouponCode(''); }} className="text-xs text-red-400 font-semibold">Remove</button>
                  </div>
                ) : (
                  <div className="flex gap-2">
                    <input
                      type="text" value={couponCode}
                      onChange={e => setCouponCode(e.target.value.toUpperCase())}
                      onKeyDown={e => e.key === 'Enter' && handleValidateCoupon()}
                      placeholder="Promo code"
                      className="flex-1 border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-green-500"
                    />
                    <button onClick={() => handleValidateCoupon()} disabled={couponLoading || !couponCode.trim()}
                      className="px-4 py-2 rounded-xl text-sm font-bold text-white bg-green-600 disabled:opacity-50">
                      {couponLoading ? '...' : 'Apply'}
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* ── Development Payment Testing ───────────────────────────────
                 Shown only when Super Admin has enabled Payment Test Mode in
                 the Admin Panel → Dev Settings tab. Hidden in normal operation.
            ──────────────────────────────────────────────────────────── */}
            {testPayEnabled && (
              <div className="rounded-2xl p-4 space-y-3"
                style={{ background: '#1e1b4b', border: '2px dashed #6366f1' }}>
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-yellow-300 text-sm">⚠️</span>
                  <p className="text-indigo-200 text-[11px] font-black uppercase tracking-wider">
                    Development Payment Testing
                  </p>
                </div>
                <p className="text-indigo-300 text-[10px] leading-relaxed">
                  These buttons bypass the Razorpay gateway and simulate payment responses.
                  This feature is temporarily enabled by the Super Admin for testing purposes.
                </p>
                <div className="flex gap-3">
                  <button
                    onClick={handleTestPaySuccess}
                    disabled={loading}
                    className="flex-1 py-3 rounded-xl font-bold text-sm transition active:scale-[0.97] disabled:opacity-50"
                    style={{ background: 'var(--brand-2,#16a34a)', color: '#fff' }}>
                    {loading ? 'Processing…' : '✅ Complete Payment (Test)'}
                  </button>
                  <button
                    onClick={handleTestPayFailure}
                    disabled={loading}
                    className="flex-1 py-3 rounded-xl font-bold text-sm transition active:scale-[0.97] disabled:opacity-50"
                    style={{ background: '#dc2626', color: '#fff' }}>
                    ❌ Reject Payment (Test)
                  </button>
                </div>
              </div>
            )}

            {/* ⚠ Processing warning — shown while payment is in progress */}
            {loading && (
              <div className="rounded-2xl px-4 py-3 flex items-center gap-3"
                style={{ background: '#fffbeb', border: '1.5px solid #fde68a' }}>
                <span className="text-amber-500 text-lg shrink-0">⚠️</span>
                <p className="text-amber-800 text-xs font-semibold leading-snug">
                  Payment is processing — <strong>do not refresh, go back, or close this page</strong> until you see the confirmation screen.
                </p>
              </div>
            )}

          </div>
        )}

        {belowMin && (
          <div className="mb-3 rounded-2xl border border-indigo-200 bg-indigo-50 p-4">
            <p className="font-black text-indigo-900 text-sm">Koyambedu Daily needs a minimum order of ₹{minOrderValue.toLocaleString('en-IN')}</p>
            <p className="text-xs text-indigo-800 mt-1">Your cart is ₹{Math.ceil(subtotal).toLocaleString('en-IN')} — ₹{Math.ceil(minOrderValue - subtotal).toLocaleString('en-IN')} short. Add more items, or shop on <b>Eptomart Express</b> for smaller same-day orders.</p>
            <div className="flex gap-2 mt-3">
              <button onClick={() => navigate('/koyambedu')} className="flex-1 py-2.5 rounded-xl border-2 border-green-300 text-green-700 font-bold text-xs bg-white">Add more items</button>
              <button onClick={() => navigate('/express')} className="flex-1 py-2.5 rounded-xl bg-indigo-600 text-white font-bold text-xs">Order on Express ⚡</button>
            </div>
          </div>
        )}

        {/* ── Floating Place Order bar (Step 3) ── */}
        {step === 3 && (
          <div className="fixed bottom-0 left-0 right-0 z-[9970] bg-white"
            style={{
              boxShadow: '0 -4px 24px rgba(0,0,0,0.12)',
              paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 12px)',
              paddingTop: 12,
              paddingLeft: 16,
              paddingRight: 16,
            }}>
            <div className="flex gap-3">
              <button onClick={() => setStep(2)}
                className="border-2 border-green-200 text-green-700 font-bold py-3 px-5 rounded-xl text-sm bg-white active:scale-95 transition shrink-0">
                ← Back
              </button>
              {user ? (
                belowMin ? (
                <button onClick={() => navigate('/express')}
                  className="flex-1 text-white font-black py-3 rounded-xl text-sm active:scale-95"
                  style={{ background: 'linear-gradient(135deg,#4338ca,#7c3aed)' }}>
                  Order on Express instead ⚡
                </button>
                ) :
                <button onClick={handlePlaceOrder} disabled={loading || minQtyIssues.length > 0}
                  className="flex-1 text-white font-black py-3 rounded-xl disabled:opacity-60 transition text-sm active:scale-95"
                  style={{ background: 'linear-gradient(135deg,#064e3b,#059669)', boxShadow: '0 4px 16px rgba(22,163,74,0.4)' }}>
                  {loading ? 'Placing Order…' : minQtyIssues.length > 0 ? 'Update Cart to Continue' : total <= 0 ? 'Place Order · 💚 Wallet' : `Place Order · ₹${total.toFixed(2)}`}
                </button>
              ) : (
                <button onClick={() => navigate('/login', { state: { from: '/koyambedu/checkout' } })}
                  className="flex-1 text-white font-black py-3 rounded-xl transition text-sm active:scale-95"
                  style={{ background: 'linear-gradient(135deg,#064e3b,#059669)', boxShadow: '0 4px 16px rgba(22,163,74,0.4)' }}>
                  Login to Place Order
                </button>
              )}
            </div>
          </div>
        )}

        {/* ── Low weight order promo popup — Swiggy/Zomato-style "available offer" prompt.
             Only ever applies the coupon when the user explicitly taps Apply. ── */}
        {showLowWeightPopup && lowWeightPromo?.enabled && (
          <div className="fixed inset-0 z-[9990] flex items-end justify-center" style={{ background: 'rgba(0,0,0,0.5)' }}
            onClick={() => { setShowLowWeightPopup(false); setLowWeightDismissed(true); }}>
            <div className="bg-white rounded-t-3xl w-full max-w-lg p-5 space-y-4"
              style={{ paddingBottom: 'calc(1.25rem + env(safe-area-inset-bottom))' }}
              onClick={e => e.stopPropagation()}>
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-2xl">🎁</span>
                  <h3 className="font-black text-gray-800 text-base">Add a little more, save a little extra!</h3>
                </div>
                <button onClick={() => { setShowLowWeightPopup(false); setLowWeightDismissed(true); }} className="text-gray-400 p-1">
                  <FiX size={20} />
                </button>
              </div>
              <p className="text-sm text-gray-500">
                Your order is under {lowWeightPromo.thresholdKg} kg. Here's a promo you can apply right now:
              </p>
              <div className="rounded-2xl p-4 flex items-center justify-between gap-3"
                style={{ background: '#f0fdf4', border: '2px dashed var(--brand-2,#16a34a)' }}>
                <div className="min-w-0">
                  <p className="font-black text-green-700 text-lg tracking-wide">{lowWeightPromo.couponCode}</p>
                  <p className="text-xs text-gray-600">
                    {lowWeightPromo.discountType === 'flat' ? `₹${lowWeightPromo.discountValue} off` : `${lowWeightPromo.discountValue}% off${lowWeightPromo.maxDiscount ? ` (up to ₹${lowWeightPromo.maxDiscount})` : ''}`}
                    {lowWeightPromo.description ? ` — ${lowWeightPromo.description}` : ''}
                  </p>
                </div>
                <button onClick={applyLowWeightPromo} disabled={lowWeightApplying}
                  className="shrink-0 bg-green-600 text-white font-bold text-sm px-5 py-2.5 rounded-xl active:scale-95 transition disabled:opacity-60">
                  {lowWeightApplying ? '...' : 'Apply'}
                </button>
              </div>
              <button onClick={() => { setShowLowWeightPopup(false); setLowWeightDismissed(true); }}
                className="w-full text-gray-400 text-xs font-semibold py-1">
                Maybe later
              </button>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
