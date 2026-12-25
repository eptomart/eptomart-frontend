// ============================================
// EPTOMART EXPRESS — Shop
// Shows the nearest active store's catalogue (customer never sees which
// store is fulfilling them beyond a light mention — spec section 8). If no
// store has been selected yet (first visit, or cleared), redirects to the
// location picker. Surfaces the 12kg large-order warning inline in the
// cart summary (spec section 10). No checkout yet — Phase 3.
// ============================================
import { useEffect, useMemo, useRef, useState } from 'react';
import { SubStoreCards, SubStoreBar } from '../../components/express/SubStoreHome';
import { QuickRow, NotifyMe } from '../../components/express/ShopExtras';
import { trackExpress } from '../../utils/expressTrack';
import TabMenu from '../../components/express/TabMenu';
import { Helmet } from 'react-helmet-async';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { FiSearch, FiX, FiZap, FiMapPin, FiShoppingCart, FiPlus, FiMinus, FiAlertTriangle, FiPauseCircle } from 'react-icons/fi';
import toast from 'react-hot-toast';
import api from '../../utils/api';
import { useExpressCart } from '../../context/ExpressCartContext';
import { useAuth } from '../../context/AuthContext';
import { imgCard, cloudinaryUrl } from '../../utils/cloudinary';
import { locationErrorMessage } from '../../utils/deviceLocation';
import { getDeliveryLocation, setDeliveryLocation, SOURCE_TEXT, locateNearest, locateFromSavedAddress, metresBetween } from '../../utils/expressLocation';

// Geocoding (address text -> lat/lng) via Google Maps — same helper
// duplicated in ExpressCheckout.jsx (and the original in
// ExpressLocationPicker.jsx). A saved address frequently has no lat/lng at
// all (the global address book's manual-entry form never collected it),
// so geocoding the text is what actually gets most customers a working ETA
// badge — navigator.geolocation alone is not reliable enough in WKWebView
// to be the only path.
function loadGoogleMaps() {
  return new Promise((resolve, reject) => {
    if (window.google?.maps) { resolve(); return; }
    api.get('/eptofresh/maps/config')
      .then(({ data }) => {
        if (!data.key) { reject(new Error('No key')); return; }
        const cb = '__gmExpressShop_' + Date.now();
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
function geocodeAddressText(addr) {
  return loadGoogleMaps().then(() => new Promise(resolve => {
    const g = new window.google.maps.Geocoder();
    const text = [addr.addressLine1, addr.addressLine2, addr.city, addr.pincode].filter(Boolean).join(', ');
    if (!text) { resolve(null); return; }
    g.geocode({ address: text }, (results, status) => {
      if (status !== 'OK' || !results?.length) { resolve(null); return; }
      const loc = results[0].geometry.location;
      resolve({ lat: loc.lat(), lng: loc.lng() });
    });
  })).catch(() => null);
}

// Weight sub-unit options for kg-priced produce — lets the customer pick a
// smaller pack size than a full kilogram before adding to cart. Built per
// product from its admin-configured minOrderQty (e.g. radish starts at
// 0.25 kg) rather than one fixed 250g/500g/1kg set for every product, so a
// product the admin has set to only sell from, say, 1 kg upward never
// offers a smaller option, while a product with a lower minimum still
// offers that minimum plus a couple of larger steps and a 1 kg option.
const formatWeight = (kg) => (kg < 1 ? `${Math.round(kg * 1000)} g` : `${kg % 1 === 0 ? kg : kg.toFixed(2)} kg`);
const weightOptionsFor = (minOrderQty) => {
  const base = Number(minOrderQty) > 0 ? Number(minOrderQty) : 0.25;
  const candidates = [base, base * 2, base * 4, 1].filter(v => v >= base);
  const rounded = candidates.map(v => Math.round(v * 1000) / 1000);
  const unique = Array.from(new Set(rounded)).sort((a, b) => a - b);
  return unique.map(kg => ({ kg, label: formatWeight(kg) }));
};

// Exact-quantity choices for a kg item already in the cart: every multiple of
// the admin's minimum up to the ceiling (stock / per-order max), always
// including 1 kg and the quantity currently in the cart. Lets a customer jump
// straight from 250 g to 1 kg instead of tapping + four times.
const qtyOptionsFor = (min, ceiling, current) => {
  const m = Number(min) > 0 ? Number(min) : 0.25;
  const set = new Set();
  const limit = Math.min(ceiling, 25);
  for (let q = m; q <= limit + 1e-9 && set.size < 60; q = Math.round((q + m) * 1000) / 1000) set.add(q);
  if (1 >= m && 1 <= ceiling) set.add(1);
  if (current > 0) set.add(current);
  return [...set].sort((a, b) => a - b);
};

export default function ExpressShop() {
  const navigate = useNavigate();
  const [urlParams, setUrlParams] = useSearchParams();
  const [search, setSearch] = useState(() => urlParams.get('q') || '');
  const { selectedStore, setSelectedStore, cart, fetchCart, addToCart, updateItem, isAdding } = useExpressCart();
  // 📍 "Delivering to …": defaults to the customer's CURRENT location; saved address / map pin are the alternatives
  const [locMenu, setLocMenu] = useState(false);
  const [locBusy, setLocBusy] = useState(false);
  const [deliveryLoc, setDeliveryLocState] = useState(() => getDeliveryLocation());
  useEffect(() => { const f = () => setDeliveryLocState(getDeliveryLocation()); window.addEventListener('express-loc', f); return () => window.removeEventListener('express-loc', f); }, []);
  const [suggestStore, setSuggestStore] = useState(null);
  const announceStore = (near) => `Nearest store: ${near.name}${near.distanceKm != null ? ` · ${near.distanceKm} km away` : ''}`;
  const useMyLocation = async () => {
    setLocBusy(true);
    try {
      const { store: near } = await locateNearest();
      if (!near) { toast.error('No Express stores are active right now.'); return; }
      if (String(near._id) === String(selectedStore?._id)) toast.success(`Delivering to your current location${near.distanceKm != null ? ` · ${near.distanceKm} km from ${near.name}` : ''}`);
      else { setSelectedStore(near); toast.success(announceStore(near)); window.scrollTo({ top: 0, behavior: 'smooth' }); }
      setLocMenu(false);
    } catch (e) { toast.error(locationErrorMessage(e), { duration: 6000 }); }
    finally { setLocBusy(false); }
  };
  const useSavedAddress = async (addr) => {
    setLocBusy(true);
    try {
      const r = await locateFromSavedAddress([{ ...addr, lat: addr.lat, lng: addr.lng }], { auto: false });
      if (!r) { setLocMenu(false); navigate('/express/location'); return; }   // saved without coordinates → let the picker locate it
      if (r.store && String(r.store._id) !== String(selectedStore?._id)) { setSelectedStore(r.store); toast.success(announceStore(r.store)); }
      else toast.success(`Delivering to ${r.loc.label}`);
      setLocMenu(false);
    } catch { toast.error('Could not use that address'); }
    finally { setLocBusy(false); }
  };

  const { user } = useAuth();
  // Last catalogue for this store is shown instantly while the fresh one loads
  const catCacheKey = selectedStore?._id ? `express_cat_${selectedStore._id}` : null;
  const [catalogue, setCatalogue] = useState(() => {
    try { return catCacheKey ? (JSON.parse(localStorage.getItem(catCacheKey) || 'null') || []) : []; } catch { return []; }
  });
  const catalogueRef = useRef([]);
  // Sub-stores (Proteins, Flowers…): arrive with the catalogue, only for stores the admin enabled them on
  const [subStores, setSubStores] = useState(() => { try { return JSON.parse(localStorage.getItem(`express_subs_${selectedStore?._id}`) || 'null') || { enabled: false, items: [] }; } catch { return { enabled: false, items: [] }; } });
  const DEFAULT_LAYOUT = { view: 'grid', columns: 2, categoryStyle: 'chips', homeStyle: 'classic', animations: true, categoryOrder: [], hiddenCategories: [] };
  const [layout, setLayout] = useState(() => { try { return { ...DEFAULT_LAYOUT, ...(JSON.parse(localStorage.getItem(`express_layout_${selectedStore?._id}`) || 'null') || {}) }; } catch { return DEFAULT_LAYOUT; } });
  const [loading, setLoading] = useState(() => { try { return !(catCacheKey && localStorage.getItem(catCacheKey)); } catch { return true; } });
  // isPaused/pauseMessage come fresh from the online-catalogue response (not
  // the possibly-stale selectedStore in context) so a store put on hold
  // after the customer picked it is still reflected without a refetch of
  // the store list.
  const [storeStatus, setStoreStatus] = useState({ isPaused: false, pauseMessage: null });
  // Other stores, so a customer on a closed store can see which ones are open
  // right now and switch in one tap. showReason = tap-to-expand "why closed"
  // (touch devices have no hover).
  const [allStores, setAllStores] = useState([]);
  const [showReason, setShowReason] = useState(false);
  // Visit beacon so Admin → Visitors lists Express shop views with the user.
  useEffect(() => { api.post('/express/visit', { page: '/shop' }).catch(() => {}); }, []);
  useEffect(() => {
    api.get('/express/active-stores').then(({ data }) => setAllStores(data.stores || [])).catch(() => {});
  }, [selectedStore?._id, storeStatus.isPaused]);
  // productId -> chosen kg step (default 1kg). Only relevant for unit==='kg'
  // products; once an item is in the cart its stepper increments/decrements
  // by whatever step is currently selected here.
  const [weightStep, setWeightStep] = useState({});
  // Admin-created hero banners (flash sale / lowest-price / custom) — see
  // ExpressAdmin's Hero Banners tab. Independent of the store/catalogue
  // fetch below since banners aren't store-specific.
  const [banners, setBanners] = useState([]);
  // Category filter chips, derived live from whatever categories are
  // actually present in this store's catalogue (both native Express
  // categories and whatever a linked Koyambedu product carries) — never a
  // hardcoded list, so a store with no combos simply shows no Combos chip.
  const [activeCategory, setActiveCategory] = useState(() => urlParams.get('category') || 'All');   // ?category=Name deep link (Categories tab)
  const productGridRef = useRef(null);
  // Hero banner carousel — auto-advances every 4.5s, pauses while the
  // customer is actively swiping/touching it, resumes after they let go.
  const [bannerIndex, setBannerIndex] = useState(0);
  const bannerScrollRef = useRef(null);
  const bannerCardRefs = useRef([]);
  const bannerTimerRef = useRef(null);

  useEffect(() => {
    if (!selectedStore?._id) {
      // No store yet: default to the customer's CURRENT location, then their saved address, then the picker.
      let gone = false;
      (async () => {
        try { const { store } = await locateNearest(); if (!gone && store) { setSelectedStore(store); return; } } catch { /* GPS off / denied → saved address */ }
        try { const r = await locateFromSavedAddress(user?.addresses || []); if (!gone && r?.store) { setSelectedStore(r.store); return; } } catch { /* ignore */ }
        if (!gone) navigate('/express/location');
      })();
      return () => { gone = true; };
    }
    let cancelled = false;
    // Quiet background refresh: only touches state when something actually changed, so the page never
    // flickers or re-lays-out while the customer is browsing. The skeleton shows only when nothing is cached.
    const sameJson = (a, b) => { try { return JSON.stringify(a) === JSON.stringify(b); } catch { return false; } };
    const loadCatalogue = (showSpinner) => {
      if (showSpinner) setLoading(true);
      api.get(`/express/stores/${selectedStore._id}/online-catalogue`)
        .then(({ data }) => {
          if (cancelled) return;
          const next = data.catalogue || [];
          setCatalogue(prev => (sameJson(prev, next) ? prev : next));
          const subs = data.subStores || { enabled: false, items: [] };
          setSubStores(prev => (sameJson(prev, subs) ? prev : subs));
          try { localStorage.setItem(`express_subs_${selectedStore._id}`, JSON.stringify(subs)); } catch { /* ignore */ }
          try { localStorage.setItem(`express_cat_${selectedStore._id}`, JSON.stringify(next)); } catch { /* storage full */ }
          const st = { isPaused: !!data.store?.isPaused, pauseMessage: data.store?.pauseMessage || null };
          setStoreStatus(prev => (prev.isPaused === st.isPaused && prev.pauseMessage === st.pauseMessage ? prev : st));
          if (data.layout) {
            setLayout(prev => (sameJson(prev, data.layout) ? prev : data.layout));
            try { localStorage.setItem(`express_layout_${selectedStore._id}`, JSON.stringify(data.layout)); } catch { /* ignore */ }
          }
        })
        .catch(() => { if (!cancelled && showSpinner) toast.error('Failed to load products'); })
        .finally(() => { if (!cancelled) setLoading(false); });
    };
    loadCatalogue(catalogueRef.current.length === 0);
    fetchCart();
    api.get('/express/banners', { params: { storeId: selectedStore._id } }).then(({ data }) => setBanners(data.banners || [])).catch(() => {});

    // A customer already browsing when admin pauses/un-pauses the store
    // (or flips the master switch) previously never saw that change — the
    // catalogue/pause status was fetched exactly once, on mount, so the
    // "we'll be back soon" banner only appeared after a reload. Poll
    // quietly in the background (no spinner, no error toast — a single
    // missed poll isn't worth bothering the customer about) so it shows up
    // within a shop visit instead of requiring one.
    const poll = setInterval(() => loadCatalogue(false), 30000);
    return () => { cancelled = true; clearInterval(poll); };
  }, [selectedStore?._id]);

  // Keep "Delivering to" on the customer's CURRENT location by default (quiet refresh on each visit). A saved address / map pin they
  // chose themselves is respected; the store only switches automatically when the cart is empty.
  useEffect(() => {
    if (!selectedStore?._id) return;
    let gone = false;
    (async () => {
      const stored = getDeliveryLocation();
      if (stored && stored.source !== 'current' && !stored.auto) return;
      try {
        const { loc, store } = await locateNearest({ timeout: 6000, maximumAge: 120000 });
        if (gone) return;
        const moved = !stored || stored.source !== 'current' || metresBetween(stored, loc) > 300;
        // never switch the store behind the customer's back — just suggest the nearer one (they tap to switch)
        if (store && moved && String(store._id) !== String(selectedStore._id)) setSuggestStore(store);
      } catch {
        if (gone || stored) return;
        try { await locateFromSavedAddress(user?.addresses || []); } catch { /* no saved address either */ }
      }
    })();
    return () => { gone = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedStore?._id]);

  // The "Delivery in ~X min" badge was computed once, at the moment the
  // customer picked their store (or picked from the list with no location
  // known at all, in which case it was never computed and the badge just
  // never showed) — then cached in localStorage indefinitely. Returning
  // customers could be shown a stale estimate, or none at all. Here we
  // silently refresh it from the browser's location.
  //
  // This used to be gated behind navigator.permissions.query({name:
  // 'geolocation'}) so it would never surface a permission prompt — but
  // Safari/WebKit (which is what the installed app's webview runs on)
  // doesn't support the Permissions API for geolocation at all, so that
  // check was silently bailing out on every single load there, even though
  // it worked fine in Chrome. getCurrentPosition itself doesn't need the
  // Permissions API — it just won't prompt again once the customer has
  // already granted (or denied) location access, which they did already
  // when picking a store, so dropping the gate is safe.
  useEffect(() => {
    if (!selectedStore?._id) return;
    let cancelled = false;

    const fetchEta = (lat, lng) => {
      if (cancelled) return;
      api.get(`/express/stores/${selectedStore._id}/eta`, { params: { lat, lng } })
        .then(({ data }) => {
          if (cancelled) return;
          if (selectedStore.distanceKm !== data.distanceKm || selectedStore.estimatedDeliveryMinutes !== data.estimatedDeliveryMinutes) {
            setSelectedStore({ ...selectedStore, distanceKm: data.distanceKm, estimatedDeliveryMinutes: data.estimatedDeliveryMinutes });
          }
        })
        .catch(() => {});
    };

    // Fall back to the customer's saved default address coordinates if
    // geolocation doesn't come through — some WKWebView builds (the
    // installed app) never fire getCurrentPosition's success OR error
    // callback at all when the OS permission prompt was never triggered by
    // a direct user tap (store selection via the saved-address or map-pin
    // flow never touches navigator.geolocation), so relying on that
    // callback alone can leave the ETA badge blank forever in the app even
    // though it works fine in Chrome.
    const fallbackToSavedAddress = () => {
      if (cancelled) return;
      const addrs = user?.addresses || [];
      const def = addrs.find(a => a.isDefault) || addrs[0];
      if (!def) return;
      if (def.lat != null && def.lng != null) { fetchEta(def.lat, def.lng); return; }
      // Most saved addresses have no lat/lng at all (the address-book's
      // manual-entry form never collected it) — geocode the address text
      // itself rather than giving up. This needs no device permission at
      // all, so it's the most reliable path in the installed app.
      geocodeAddressText(def).then(coords => { if (!cancelled && coords) fetchEta(coords.lat, coords.lng); });
    };

    if (!navigator.geolocation) {
      fallbackToSavedAddress();
      return () => { cancelled = true; };
    }

    // Our own timer, independent of the `timeout` option below — some
    // WKWebView builds don't honor that option and simply never call either
    // callback, which would otherwise leave this effect (and the badge)
    // hanging indefinitely.
    const watchdog = setTimeout(fallbackToSavedAddress, 4000);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        clearTimeout(watchdog);
        if (cancelled) return;
        fetchEta(pos.coords.latitude, pos.coords.longitude);
      },
      () => { clearTimeout(watchdog); fallbackToSavedAddress(); }, // denied/unavailable
      { maximumAge: 5 * 60 * 1000, timeout: 5000 },
    );
    return () => { cancelled = true; clearTimeout(watchdog); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedStore?._id, user]);

  // "Combos" is always surfaced as its own chip whenever any combo exists,
  // even if a particular combo's category text isn't literally "Combos"
  // (e.g. a Koyambedu-linked combo) — matched by isCombo, not just the
  // category string, so it never silently disappears.
  catalogueRef.current = catalogue;
  const hiddenSet = useMemo(() => new Set(layout.hiddenCategories || []), [layout]);
  // Sub-store scoping: inside a sub-store only its products; on the store home the products that aren't in any
  // sub-store (so existing content is unchanged); while searching, everything. No sub-stores → no change at all.
  const activeSub = subStores.enabled ? subStores.items.find(s => s.slug === urlParams.get('sub')) || null : null;
  const scopedCatalogue = useMemo(() => {
    if (!subStores.enabled) return catalogue;
    if (activeSub) return catalogue.filter(it => it.subStore === activeSub._id);
    if (search.trim()) return catalogue;
    return catalogue.filter(it => !it.subStore);
  }, [catalogue, subStores, activeSub, search]);
  const openSub = (s) => { setSearch(''); setUrlParams(prev => { const n = new URLSearchParams(prev); n.set('sub', s.slug); return n; }, { replace: false }); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  const leaveSub = () => setUrlParams(prev => { const n = new URLSearchParams(prev); n.delete('sub'); return n; });
  const visibleCatalogue = useMemo(
    () => scopedCatalogue.filter(({ product }) => !hiddenSet.has(product.isCombo ? 'Combos' : (product.category || ''))),
    [scopedCatalogue, hiddenSet]);
  const categories = useMemo(() => {
    const names = new Set();
    let hasCombo = false;
    visibleCatalogue.forEach(({ product }) => {
      if (product.isCombo) hasCombo = true;
      else if (product.category) names.add(product.category);
    });
    const all = [...names, ...(hasCombo ? ['Combos'] : [])];
    const order = layout.categoryOrder || [];
    all.sort((a, b) => { const ia = order.indexOf(a), ib = order.indexOf(b); return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib) || a.localeCompare(b); });
    return ['All', ...all];
  }, [visibleCatalogue, layout]);

  // Search is confined to THIS store's Express catalogue (no Koyambedu / other apps). While searching it looks across
  // all categories. Instant text match first; the server then adds Tamil / Hindi / Tanglish / typo matches, and similar
  // items when the exact one isn't sold here.
  const [smart, setSmart] = useState({ q: '', ids: new Set(), similar: new Set() });
  useEffect(() => {
    const q = search.trim();
    if (!q || !selectedStore?._id) return undefined;
    let live = true;
    const tm = setTimeout(() => {
      api.get('/search', { params: { q, limit: 50, storeId: selectedStore._id } }).then(({ data }) => {
        if (!live) return;
        const mine = (r) => r.vertical === 'express' && (r.stores || []).some(s => String(s.storeId) === String(selectedStore._id));
        setSmart({ q, ids: new Set((data.results || []).filter(mine).map(r => String(r._id))), similar: new Set((data.suggestions || []).filter(mine).map(r => String(r._id))) });
      }).catch(() => {});
    }, 160);
    return () => { live = false; clearTimeout(tm); };
  }, [search, selectedStore?._id]);
  const smartFresh = smart.q === search.trim();
  useEffect(() => { if (selectedStore?._id) trackExpress(user, 'page_view', { storeId: selectedStore._id, page: '/express/shop' }); }, [user, selectedStore?._id]);
  useEffect(() => {
    const q = search.trim(); if (q.length < 2 || !selectedStore?._id) return undefined;
    const tm = setTimeout(() => trackExpress(user, 'search', { storeId: selectedStore._id, query: q }), 1500);
    return () => clearTimeout(tm);
  }, [search, user, selectedStore?._id]);
  const filteredCatalogue = useMemo(() => {
    const t = search.trim().toLowerCase();
    if (t) {
      const hit = visibleCatalogue.filter(({ product }) => `${product.name || ''} ${product.nameTamil || ''} ${product.nameTanglish || ''} ${product.category || ''}`.toLowerCase().includes(t) || (smartFresh && smart.ids.has(String(product._id))));
      if (hit.length || !smartFresh) return hit;
      return visibleCatalogue.filter(({ product }) => smart.similar.has(String(product._id)));   // nothing exact → similar items
    }
    if (activeCategory === 'All') return visibleCatalogue;
    if (activeCategory === 'Combos') return visibleCatalogue.filter(({ product }) => product.isCombo);
    return visibleCatalogue.filter(({ product }) => product.category === activeCategory);
  }, [visibleCatalogue, activeCategory, search, smart, smartFresh]);

  const sectionGroups = useMemo(() => {
    if (layout.categoryStyle !== 'sections' || search.trim()) return null;
    const by = new Map();
    for (const e of filteredCatalogue) {
      const name = e.product.isCombo ? 'Combos' : (e.product.category || 'More items');
      if (!by.has(name)) by.set(name, []);
      by.get(name).push(e);
    }
    const order = layout.categoryOrder || [];
    return [...by.entries()].map(([name, items]) => ({ name, items }))
      .sort((a, b) => { const ia = order.indexOf(a.name), ib = order.indexOf(b.name); return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib) || a.name.localeCompare(b.name); });
  }, [filteredCatalogue, layout, search]);

  const selectCategory = (cat) => {
    setActiveCategory(cat);
    productGridRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  // Auto-advance the hero banner carousel. Restarted (not just left running)
  // whenever the customer touches/swipes it, so manual browsing never fights
  // the auto-advance mid-gesture.
  const restartBannerAutoplay = () => {
    clearInterval(bannerTimerRef.current);
    if (banners.length < 2) return;
    bannerTimerRef.current = setInterval(() => {
      setBannerIndex(i => (i + 1) % banners.length);
    }, 4500);
  };
  useEffect(() => {
    restartBannerAutoplay();
    return () => clearInterval(bannerTimerRef.current);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [banners.length]);
  useEffect(() => {
    // Scroll ONLY the banner strip, sideways. (scrollIntoView also scrolls the
    // whole page to keep the banner on screen, which yanked the product list
    // back up every 4.5 s whenever the customer had scrolled down.)
    const box = bannerScrollRef.current;
    const card = bannerCardRefs.current[bannerIndex];
    if (!box || !card) return;
    const left = box.scrollLeft + card.getBoundingClientRect().left - box.getBoundingClientRect().left - (parseFloat(getComputedStyle(box).paddingLeft) || 0);
    box.scrollTo({ left, behavior: 'smooth' });
  }, [bannerIndex]);

  const qtyInCart = (productId) => cart.items?.find(i => String(i.product) === String(productId))?.quantity || 0;
  const stepFor = (productId, minOrderQty = 0.25) => weightStep[productId] ?? minOrderQty;

  const entryMeta = (pid, unit) => { const e = catalogue.find(x => String(x.product._id) === String(pid)); return e ? { name: e.product.name, unit, price: e.pricePerUnit, image: e.product.image } : null; };
  const handleAdd = (productId, unit, minOrderQty, meta) => addToCart(productId, unit === 'kg' ? stepFor(productId, minOrderQty) : Math.max(1, Number(minOrderQty) || 1), meta);   // non-kg items start at their minimum order (e.g. 2 strings)
  // Effective ceiling is whichever is tighter: physical stock, or the
  // merchant-set per-order cap (maxOrderQty, null = no cap).
  const effectiveMax = (stockQty, maxOrderQty) => maxOrderQty != null ? Math.min(stockQty, maxOrderQty) : stockQty;
  // Capped at effectiveMax right here in the UI — previously +/- had no
  // ceiling at all, so a customer could keep tapping past what was actually
  // in stock and only find out at checkout, where the mismatch read as a
  // confusing error instead of the stepper simply refusing to go further.
  // The server still validates independently (see expressCustomerController
  // .updateCartItem) as the source of truth, but this stops the problem
  // from ever being created in the first place.
  const handleQtyChange = (productId, unit, direction, minOrderQty, stockQty, maxOrderQty) => {
    const current = qtyInCart(productId);
    // Once in the cart, +/- moves by the admin's minimum (e.g. 250 g); the
    // pack-size picker is only for the first add. Use the exact-quantity
    // dropdown to jump (e.g. 250 g -> 1 kg).
    const step = unit === 'kg' ? (current > 0 ? minOrderQty : stepFor(productId, minOrderQty)) : (unit === 'gram' ? minOrderQty : 1);
    if (current === 0 && direction > 0) return handleAdd(productId, unit, minOrderQty, entryMeta(productId, unit));
    const max = effectiveMax(stockQty, maxOrderQty);
    let uncapped = Math.max(0, Math.round((current + direction * step) * 100) / 100);
    // Below the admin minimum means "remove", never a quantity under the minimum.
    if (uncapped > 0 && uncapped < minOrderQty) uncapped = 0;
    const next = Math.min(uncapped, max);
    if (direction > 0 && next <= current) {
      toast(
        maxOrderQty != null && maxOrderQty < stockQty
          ? `Max ${maxOrderQty} ${unit === 'kg' ? 'kg' : ''} of this item per order`.trim()
          : `Only ${stockQty} ${unit === 'kg' ? 'kg' : ''} of this item in stock`.trim(),
        { icon: '📦' }
      );
      return;
    }
    updateItem(productId, next);
  };

  // ── App-style home (Swiggy/Zomato-like): hero, round categories, deal rails. Only on the unfiltered home view.
  const appHome = layout.homeStyle === 'app';
  const appLanding = appHome && !search.trim() && activeCategory === 'All';
  const anim = layout.animations !== false;
  const rails = useMemo(() => {
    if (!appLanding) return [];
    const live = visibleCatalogue.filter(e => e.stockQty > 0);
    const out = [];
    const hot = [...live].filter(e => e.discountPercent >= 15).sort((a, b) => b.discountPercent - a.discountPercent).slice(0, 12);
    if (hot.length >= 2) out.push({ key: 'hot', title: 'Hot deals', icon: '🔥', note: 'Biggest savings right now', items: hot, flame: true });
    const cheap = [...live].filter(e => e.pricePerUnit <= 50).sort((a, b) => a.pricePerUnit - b.pricePerUnit).slice(0, 12);
    if (cheap.length >= 3) out.push({ key: 'cheap', title: 'Under ₹50', icon: '💸', note: 'Pocket-friendly picks', items: cheap });
    const order = layout.categoryOrder || [];
    const names = categories.filter(c => c !== 'All' && c !== 'Combos');
    for (const c of names.slice(0, 5)) {
      const items = live.filter(e => e.product.category === c).slice(0, 10);
      if (items.length >= 2) out.push({ key: `c-${c}`, title: c, icon: '', note: '', items, cat: c });
    }
    return out;
  }, [appLanding, visibleCatalogue, categories, layout]);

  if (!selectedStore) return null;

  // ── Layout chosen by the store owner / admin (arrives with the catalogue) ──
  const gridCls = layout.view === 'list' ? 'grid grid-cols-1 gap-3'
    : layout.columns === 3 ? 'grid grid-cols-3 gap-2' : 'grid grid-cols-2 sm:grid-cols-3 gap-3';

  // One product card (shared by grid / list / sections layouts)
  const renderCard = ({ product, pricePerUnit, mrp, discountPercent, stockQty }) => {
            const qty = qtyInCart(product._id);
            const isKg = product.unit === 'kg';
            const minOrderQty = isKg ? (product.minOrderQty || 0.25) : (Number(product.minOrderQty) > 0 ? Number(product.minOrderQty) : 1);
            const maxOrderQty = product.maxOrderQty;
            const addCeiling = effectiveMax(stockQty, maxOrderQty);
            const weightOptions = isKg ? weightOptionsFor(minOrderQty) : [];
            return (
              <div key={product._id} className="bg-white border rounded-xl p-3 flex flex-col transition hover:shadow-md">
                <Link to={`/express/product/${product._id}`} className="block">
                  <div className="w-full aspect-square rounded-lg bg-gray-100 mb-2 flex items-center justify-center overflow-hidden">
                    {product.image
                      ? <img src={imgCard(product.image)} alt={product.name} loading="lazy" className="w-full h-full object-cover" />
                      : <FiZap className="text-gray-300" size={24} />}
                  </div>
                  <p className="font-bold text-sm text-gray-800 truncate">{product.name}</p>
                  {(product.nameTamil || product.nameTanglish) && <p className="text-[11px] text-gray-500 truncate -mt-0.5">{[product.nameTamil, product.nameTanglish].filter(Boolean).join(' · ')}</p>}
                </Link>
                <p className="text-xs text-gray-400 mb-2 flex items-center gap-1 flex-wrap">
                  <span>₹{pricePerUnit}/{product.unit}</span>
                  {mrp > pricePerUnit && (
                    <>
                      <span className="line-through text-gray-300">₹{mrp}</span>
                      <span className="text-[10px] font-bold text-emerald-600">{discountPercent}% off</span>
                    </>
                  )}
                </p>

                {/* Pack-size selector stays visible and editable even once the
                    item is in the cart (it used to disappear after the first
                    Add, leaving the customer stuck incrementing by whatever
                    size they happened to pick first, with no way to tell what
                    each +/- tap was adding) — so the customer can switch from
                    adding 250 g at a time to 1 kg at a time without having to
                    remove the item and start over. */}
                {isKg && qty === 0 && (
                  <select value={stepFor(product._id, minOrderQty)} onChange={e => setWeightStep(w => ({ ...w, [product._id]: Number(e.target.value) }))}
                    className="mb-1 border rounded-lg px-2 py-1 text-xs">
                    {weightOptions.map(s => <option key={s.kg} value={s.kg}>{s.label}</option>)}
                  </select>
                )}
                {isKg && qty > 0 && (
                  // Exact quantity in the cart — pick 1 kg directly even if
                  // 250 g is already added.
                  <select value={qty} onChange={e => updateItem(product._id, Math.min(Number(e.target.value), addCeiling))}
                    className="mb-1 border rounded-lg px-2 py-1 text-xs">
                    {qtyOptionsFor(minOrderQty, addCeiling, qty).map(q => <option key={q} value={q}>{formatWeight(q)}</option>)}
                  </select>
                )}
                {isKg && (
                  <p className="text-[10px] text-gray-400 mb-1.5">
                    {`Min ${formatWeight(minOrderQty)}`}{maxOrderQty != null && !layout.hideMax ? ` · Max ${formatWeight(maxOrderQty)}` : ''}
                    {qty > 0 ? ` · +/- adjusts by ${formatWeight(minOrderQty)}` : ''}
                  </p>
                )}

                {!isKg && (minOrderQty > 1 || (maxOrderQty != null && !layout.hideMax)) && <p className="text-[10px] text-gray-400 mb-1.5">{minOrderQty > 1 ? `Min ${minOrderQty}` : ''}{minOrderQty > 1 && maxOrderQty != null && !layout.hideMax ? ' · ' : ''}{(maxOrderQty != null && !layout.hideMax) ? `Max ${maxOrderQty}` : ''}</p>}

                {/* Browsing and building a cart stay fully usable even while
                    the store is on hold — only checkout (below) is gated,
                    so nobody loses the items they picked out while waiting. */}
                {qty === 0 && stockQty === 0 ? (
                  <NotifyMe storeId={selectedStore?._id} productId={product._id} user={user} onAdd={(pid) => addToCart(pid, 1)} />
                ) : qty === 0 ? (
                  <button onClick={() => handleAdd(product._id, product.unit, minOrderQty, { name: product.name, unit: product.unit, price: pricePerUnit })} disabled={stockQty === 0 || isAdding(product._id)}
                    className="mt-auto w-full py-2 rounded-lg bg-indigo-600 text-white text-xs font-bold disabled:opacity-60 active:scale-95 transition flex items-center justify-center gap-1.5">
                    {isAdding(product._id) ? <><span className="inline-block w-3.5 h-3.5 border-2 border-white/40 border-t-white rounded-full animate-spin" /> Adding…</> : (stockQty === 0 ? 'Out of stock' : 'Add')}
                  </button>
                ) : (
                  <div className="mt-auto flex items-center justify-between bg-indigo-50 rounded-lg px-1 py-1">
                    <button onClick={() => handleQtyChange(product._id, product.unit, -1, minOrderQty, stockQty, maxOrderQty)}
                      className="w-7 h-7 rounded-md flex items-center justify-center bg-white text-indigo-700 shadow-sm active:scale-90 transition"><FiMinus size={14} /></button>
                    <span className="font-bold text-sm text-indigo-900">{qty}{isKg ? ' kg' : ''}</span>
                    <button onClick={() => handleQtyChange(product._id, product.unit, 1, minOrderQty, stockQty, maxOrderQty)}
                      disabled={qty >= addCeiling}
                      className="w-7 h-7 rounded-md flex items-center justify-center bg-white text-indigo-700 shadow-sm active:scale-90 transition disabled:opacity-30 disabled:active:scale-100"><FiPlus size={14} /></button>
                  </div>
                )}
              </div>
            );
  };

  return (
    <div className="max-w-4xl mx-auto p-4 pb-28 fit-screen">
      <Helmet>
        <title>Eptomart Express — Same-Day Vegetables, Fruits & Grocery Delivery in Chennai</title>
        <meta name="description" content="Order fresh vegetables, fruits and groceries from a store near you in Chennai and get them delivered the same day. Eptomart Express." />
        <link rel="canonical" href="https://www.eptomart.com/express" />
      </Helmet>
      <div className="flex items-center gap-2 mb-1">
        <img src="/images/express-logo.png" alt="Eptomart Express" className="w-7 h-7 rounded-full object-cover shrink-0" />
        <h1 className="text-xl font-black text-indigo-900">Eptomart Express</h1>
        {selectedStore?.estimatedDeliveryMinutes != null && !storeStatus.isPaused && (
          <span className="ml-auto flex items-center gap-1 text-[11px] font-bold px-2 py-1 rounded-full bg-emerald-50 text-emerald-600 shrink-0">
            Delivery in ~{selectedStore.estimatedDeliveryMinutes} min
          </span>
        )}
      </div>
      {/* Store bar — "Change store" is a clear button, not tiny text, so the
          customer can always switch to another (open / quicker) store from
          inside Express. */}
      <div className="flex items-center gap-2 mb-4 rounded-xl bg-indigo-50 border border-indigo-100 px-3 py-2">
        <FiMapPin size={14} className="text-indigo-500 shrink-0" />
        <div className="min-w-0 flex-1 leading-tight">
          <p className="text-[10px] font-semibold text-indigo-400 uppercase tracking-wide">Delivering to · {SOURCE_TEXT[deliveryLoc?.source] || 'Set your location'}</p>
          <p className="text-sm font-black text-indigo-900 truncate">{deliveryLoc?.label || selectedStore?.name || 'your area'}</p>
          <button type="button" onClick={() => navigate('/express/location?mode=stores')} className="max-w-full flex items-center gap-1 text-[11px] text-indigo-500 text-left">
            <span className="truncate">from {selectedStore?.name}{selectedStore?.distanceKm != null ? ` · ${selectedStore.distanceKm} km` : ''}</span>
            <span className="shrink-0 font-black text-indigo-700 underline">Change store</span>
          </button>
        </div>
        {/* No "Change store": the store is chosen once on entry (nearest to the pinned location), so Express
            feels like one app. Only the location link remains; a closed store still offers alternatives below. */}
        <div className="relative shrink-0">
          <button onClick={() => setLocMenu(m => !m)} aria-haspopup="menu" aria-expanded={locMenu}
            className="text-[12px] font-black text-indigo-700 bg-white border border-indigo-200 rounded-lg px-2.5 py-1.5 active:scale-95">
            📍 Location ▾
          </button>
          {locMenu && (
            <>
              <div className="fixed inset-0 z-30" onClick={() => setLocMenu(false)} />
              <div className="absolute right-0 top-full mt-1.5 z-40 w-64 bg-white rounded-2xl shadow-xl border border-gray-100 overflow-hidden">
                <button onClick={useMyLocation} disabled={locBusy} className="w-full flex items-center gap-2.5 px-3.5 py-3 text-left active:bg-indigo-50 disabled:opacity-60">
                  <span className="text-lg">{locBusy ? '⏳' : '🎯'}</span>
                  <span className="min-w-0"><span className="block text-sm font-black text-gray-900">{locBusy ? 'Finding you…' : 'Use my current location'}</span><span className="block text-[11px] text-gray-500">Find the nearest shop to where you are</span></span>
                </button>
                {(user?.addresses || []).slice(0, 3).map(a => (
                  <button key={a._id} onClick={() => useSavedAddress(a)} disabled={locBusy} className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-left border-t active:bg-indigo-50 disabled:opacity-60">
                    <span className="text-lg">🏠</span>
                    <span className="min-w-0"><span className="block text-sm font-black text-gray-900 truncate">{a.label || 'Saved address'}</span><span className="block text-[11px] text-gray-500 truncate">{a.areaName || a.addressLine1}</span></span>
                  </button>
                ))}
                <button onClick={() => { setLocMenu(false); navigate('/express/location?mode=stores'); }} className="w-full flex items-center gap-2.5 px-3.5 py-3 text-left border-t active:bg-indigo-50">
                  <span className="text-lg">🏪</span>
                  <span className="min-w-0"><span className="block text-sm font-black text-gray-900">Change store</span><span className="block text-[11px] text-gray-500">See all Express stores &amp; pick one</span></span>
                </button>
                <button onClick={() => { setLocMenu(false); navigate('/express/location'); }} className="w-full flex items-center gap-2.5 px-3.5 py-3 text-left border-t active:bg-indigo-50">
                  <span className="text-lg">🗺️</span>
                  <span className="min-w-0"><span className="block text-sm font-black text-gray-900">Choose on map / saved address</span><span className="block text-[11px] text-gray-500">Pin a different delivery spot</span></span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {suggestStore && String(suggestStore._id) !== String(selectedStore?._id) && !suggestStore.isPaused && (
        <div className="-mt-2 mb-3 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2">
          <p className="min-w-0 flex-1 text-[12px] font-bold text-emerald-900 truncate">
            {suggestStore.name} is nearer{suggestStore.distanceKm != null ? ` · ${suggestStore.distanceKm} km` : ''}
          </p>
          <button onClick={() => { setSelectedStore(suggestStore); setSuggestStore(null); toast.success(`Now shopping from ${suggestStore.name}`); }} className="shrink-0 text-[11px] font-black px-2.5 py-1 rounded-lg bg-emerald-600 text-white active:scale-95">Switch</button>
          <button onClick={() => setSuggestStore(null)} aria-label="Dismiss" className="shrink-0 text-emerald-700 px-1"><FiX size={14} /></button>
        </div>
      )}

      {storeStatus.isPaused && (() => {
        const openOthers = allStores.filter(st => !st.isPaused && String(st._id) !== String(selectedStore?._id));
        const closedOthers = allStores.filter(st => st.isPaused && String(st._id) !== String(selectedStore?._id));
        const pick = (st) => { setSelectedStore(st); toast.success(`Now shopping from ${st.name}`); window.scrollTo({ top: 0, behavior: 'smooth' }); };
        // ONE compact notice (was two big stacked cards): a single status line + two small actions,
        // everything else tucked behind "Details".
        return (
          <div className="-mt-2 mb-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2">
            <button type="button" onClick={() => setShowReason(r => !r)} className="w-full flex items-center gap-2 text-left">
              <FiPauseCircle className="text-amber-600 shrink-0" size={15} />
              <span className="min-w-0 flex-1 truncate text-[12px] font-bold text-amber-900">
                {selectedStore?.name} is closed · {storeStatus.pauseMessage || 'orders on hold right now'}
              </span>
              <span className="shrink-0 text-[11px] font-black text-amber-700">{showReason ? 'Less ▲' : 'Details ▼'}</span>
            </button>
            <div className="flex gap-2 mt-2">
              <button onClick={() => navigate('/koyambedu')}
                className="flex-1 text-[11px] font-black py-1.5 rounded-lg bg-green-600 text-white active:scale-95 transition">
                🛒 Wholesale (next-day)
              </button>
              <button onClick={() => navigate('/express/location?mode=stores')}
                className="flex-1 text-[11px] font-black py-1.5 rounded-lg bg-amber-500 text-white active:scale-95 transition">
                {openOthers.length > 0 ? `${openOthers.length} open store${openOthers.length > 1 ? 's' : ''} →` : 'Change store'}
              </button>
            </div>
            {showReason && openOthers.length > 0 && (
              <div className="flex flex-wrap gap-2 mt-2">
                {openOthers.map(st => (
                  <button key={st._id} onClick={() => pick(st)} title={`${st.name} is open`}
                    className="shrink-0 flex flex-col items-start rounded-lg bg-white border border-emerald-200 px-2.5 py-1 active:scale-95 transition">
                    <span className="text-[12px] font-black text-gray-900 whitespace-nowrap">{st.name}</span>
                    <span className="text-[10px] font-bold text-emerald-600">Open now{st.estimatedDeliveryMinutes != null ? ` · ~${st.estimatedDeliveryMinutes} min` : ''}</span>
                  </button>
                ))}
              </div>
            )}
            {showReason && (
              <div className="mt-2 text-[11px] text-amber-800 space-y-1">
                <p>{storeStatus.pauseMessage || 'Not taking orders right now.'} You can keep browsing and add to your cart — check out the moment we're back.</p>
                {closedOthers.length > 0 && <p className="text-amber-700">Also closed: {closedOthers.map(st => st.name).join(', ')}</p>}
                <button onClick={() => navigate('/express/location?mode=stores')} className="font-black text-indigo-700 underline">View all stores</button>
              </div>
            )}
          </div>
        );
      })()}

      {!loading && catalogue.length > 0 && (
        <div className="relative mb-2">
          <FiSearch className="absolute left-3 top-3 text-gray-400" size={16} />
          <input id="xh-search" type="search" autoFocus={urlParams.get('search') === '1'} value={search} onChange={e => setSearch(e.target.value)} placeholder="Search Express items…"
            className="w-full border border-gray-200 rounded-xl pl-9 pr-9 py-2.5 text-sm bg-white focus:outline-none focus:border-indigo-400" />
          {search && <button onClick={() => setSearch('')} aria-label="Clear search" className="absolute right-2 top-2 p-1.5 text-gray-400"><FiX size={16} /></button>}
        </div>
      )}

      {banners.length > 0 && (
        <>
          <div ref={bannerScrollRef} onTouchStart={restartBannerAutoplay} onMouseDown={restartBannerAutoplay}
            className="flex gap-3 overflow-x-auto pb-1 mb-2 -mx-4 px-4 snap-x snap-mandatory scrollbar-hide">
            {banners.map((b, i) => (
              <Link key={b._id} to={b.linkTo || '/express/shop'}
                ref={el => (bannerCardRefs.current[i] = el)}
                className="exp-banner-card relative shrink-0 w-[85%] sm:w-80 h-28 rounded-2xl overflow-hidden snap-start active:scale-[0.98] transition-transform"
                style={{ ...(!b.image ? { background: `linear-gradient(135deg, ${b.gradientFrom}, ${b.gradientTo})` } : {}), animationDelay: `${i * 90}ms` }}>
                {b.image && (
                  <>
                    <img src={cloudinaryUrl(b.image, { width: 800, crop: 'limit' })} alt="" className="absolute inset-0 w-full h-full object-cover" />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/10 to-transparent" />
                  </>
                )}
                <div className="exp-banner-shine" />
                <div className="relative z-10 h-full flex flex-col justify-end p-3">
                  {b.type === 'flash-sale' && (
                    <span className="exp-banner-pill self-start mb-1 bg-amber-400 text-amber-900 text-[9px] font-black uppercase tracking-wide px-1.5 py-0.5 rounded-full">
                      Flash Sale
                    </span>
                  )}
                  {b.type === 'lowest-price' && (
                    <span className="exp-banner-pill self-start mb-1 bg-emerald-400 text-emerald-900 text-[9px] font-black uppercase tracking-wide px-1.5 py-0.5 rounded-full">
                      Lowest Price
                    </span>
                  )}
                  <p className="text-white font-black text-sm leading-tight line-clamp-1" style={{ textShadow: '0 1px 4px rgba(0,0,0,0.5)' }}>
                    {b.title}
                  </p>
                  {b.subtitle && (
                    <p className="text-white/85 text-[11px] leading-snug line-clamp-1">{b.subtitle}</p>
                  )}
                </div>
              </Link>
            ))}
          </div>
          {banners.length > 1 && (
            <div className="flex items-center justify-center gap-1.5 mb-4">
              {banners.map((b, i) => (
                <span key={b._id} className={`exp-banner-dot ${i === bannerIndex ? 'active' : ''}`} />
              ))}
            </div>
          )}
        </>
      )}

      {!loading && !search.trim() && !activeSub && <QuickRow storeId={selectedStore?._id} user={user} cartItems={cart.items} onAdd={(pid, q) => addToCart(pid, q || 1)} onChanged={fetchCart} />}
      {!loading && !search.trim() && !activeSub && <SubStoreCards subStores={subStores} onOpen={openSub} storeName={selectedStore?.name} />}
      {!loading && activeSub && <SubStoreBar subStores={subStores} active={activeSub} onOpen={openSub} onBack={leaveSub} storeName={selectedStore?.name} />}

      {appHome && !loading && catalogue.length > 0 && (
        <div className={anim ? 'xh-anim' : ''}>
          {/* Slim greeting — the real search box sits right below, so no second (fake) search bar here */}
          <div className="xh-hero rounded-2xl px-4 py-2.5 mb-3 text-white relative overflow-hidden">
            <span className="xh-float absolute -right-2 -top-2 text-4xl opacity-30 select-none">🛒</span>
            <p className="text-sm font-black leading-tight">What would you like delivered today?</p>
          </div>
          {categories.length > 1 && (
            <div className="mb-4">
              <p className="text-sm font-black text-gray-800 mb-2">Shop by category</p>
              <div className="grid grid-cols-4 gap-x-2 gap-y-3">
                {categories.filter(c => c !== 'All').map((cat, i) => {
                  const sample = layout.categoryImages?.[cat] || visibleCatalogue.find(({ product }) => (cat === 'Combos' ? product.isCombo : product.category === cat) && product.image)?.product.image;
                  return (
                    <button key={cat} onClick={() => selectCategory(cat)} className="xh-pop w-full text-center" style={{ animationDelay: `${i * 60}ms` }}>
                      <span className={`xh-ring block w-[68px] h-[68px] mx-auto rounded-full overflow-hidden border-2 border-white shadow-md bg-indigo-50 flex items-center justify-center`} style={{ animationDelay: `${i * 180}ms` }}>
                        {sample ? <img src={imgCard(sample)} alt="" loading="lazy" className="w-full h-full object-cover" /> : <FiZap className="text-indigo-300" size={22} />}
                      </span>
                      <span className="block text-[11px] font-semibold mt-1 leading-tight text-gray-700 line-clamp-2">{cat}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}


      {!loading && !search.trim() && categories.length > 1 && !appHome && layout.categoryStyle === 'chips' && (
        <TabMenu className="mb-4" variant="pills" value={activeCategory} onChange={selectCategory} tabs={categories.map(c => ({ key: c, label: c === 'All' ? 'All categories' : c }))} />
      )}
      {!loading && !search.trim() && categories.length > 1 && !appHome && layout.categoryStyle === 'tiles' && (
        <div className="grid grid-cols-4 gap-x-2 gap-y-3 mb-4">
          {categories.map(cat => {
            const sample = layout.categoryImages?.[cat] || (cat === 'All' ? null : visibleCatalogue.find(({ product }) => (cat === 'Combos' ? product.isCombo : product.category === cat) && product.image)?.product.image);
            const on = activeCategory === cat;
            return (
              <button key={cat} onClick={() => selectCategory(cat)} className="w-full text-center">
                <span className={`block w-full aspect-square rounded-2xl overflow-hidden border-2 flex items-center justify-center bg-indigo-50 ${on ? 'border-indigo-600' : 'border-transparent'}`}>
                  {sample ? <img src={imgCard(sample)} alt="" loading="lazy" className="w-full h-full object-cover" /> : <FiZap className="text-indigo-300" size={24} />}
                </span>
                <span className={`block text-[11px] mt-1 leading-tight ${on ? 'font-bold text-indigo-700' : 'text-gray-600'}`}>{cat}</span>
              </button>
            );
          })}
        </div>
      )}

      {cart.largeOrderWarning && (
        <div className="mb-4 p-3 rounded-xl bg-amber-50 border border-amber-200 flex items-start gap-2">
          <FiAlertTriangle className="text-amber-600 shrink-0 mt-0.5" size={16} />
          <p className="text-sm text-amber-800">
            This is a large order ({cart.totalWeightKg} kg). For orders above {cart.largeOrderThresholdKg} kg, we recommend
            {' '}<Link to="/koyambedu" className="font-bold underline">Koyambedu Daily</Link> for better availability and delivery support.
          </p>
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {Array.from({ length: 9 }).map((_, i) => (
            <div key={i} className="bg-white border rounded-xl p-3 flex flex-col animate-pulse">
              <div className="w-full aspect-square rounded-lg bg-gray-100 mb-2" />
              <div className="h-3 w-4/5 rounded bg-gray-200 mb-2" />
              <div className="h-2.5 w-2/5 rounded bg-gray-100 mb-2" />
              <div className="h-7 w-full rounded-lg bg-gray-100 mt-auto" />
            </div>
          ))}
        </div>
      ) : visibleCatalogue.length === 0 ? (
        <p className="text-sm text-gray-400">No products available at this store right now.</p>
      ) : filteredCatalogue.length === 0 ? (
        <p ref={productGridRef} className="text-sm text-gray-400">{search.trim() ? `No Express items match "${search.trim()}".` : `No products in "${activeCategory}" right now.`}</p>
      ) : (
        <div ref={productGridRef} className={appHome && anim ? 'xh-anim' : ''}>
          {appLanding && rails.map((r, ri) => (
            <div key={r.key} className="mb-5">
              <div className="flex items-end justify-between mb-2">
                <div>
                  <h2 className="text-base font-black text-gray-900">{r.icon && <span className={r.flame ? 'xh-flame mr-1' : 'mr-1'}>{r.icon}</span>}{r.title}</h2>
                  {r.note && <p className="text-[11px] text-gray-400">{r.note}</p>}
                </div>
                {r.cat && <button onClick={() => selectCategory(r.cat)} className="text-xs font-bold text-indigo-600">See all ›</button>}
              </div>
              <div className="grid grid-cols-2 gap-3">
                {r.items.slice(0, 4).map((e, i) => (
                  <div key={e.product._id} className="xh-pop w-full relative" style={{ animationDelay: `${Math.min(i, 8) * 70 + ri * 40}ms` }}>
                    {e.discountPercent >= 15 && <span className="xh-blink absolute top-4 left-4 z-10 bg-rose-600 text-white text-[10px] font-black px-2 py-0.5 rounded-full shadow">{e.discountPercent}% OFF</span>}
                    {renderCard(e)}
                  </div>
                ))}
              </div>
            </div>
          ))}
          {appLanding && rails.length > 0 && <h2 className="text-base font-black text-gray-900 mb-2">All items</h2>}
          {sectionGroups ? sectionGroups.map(g => (
            <div key={g.name} className="mb-5">
              <h2 className="text-sm font-black text-indigo-900 mb-2">{g.name} <span className="text-gray-400 font-semibold">· {g.items.length}</span></h2>
              <div className={gridCls}>{g.items.map(renderCard)}</div>
            </div>
          )) : <div className={gridCls}>{filteredCatalogue.map(renderCard)}</div>}
        </div>
      )}

      {cart.itemCount > 0 && (
        <div className="above-bottom-nav fixed left-0 right-0 z-[9970] bg-white border-t p-4 shadow-2xl">
          <div className="max-w-4xl mx-auto flex items-center justify-between">
            <div>
              <p className="text-xs text-gray-500">{cart.itemCount} item{cart.itemCount === 1 ? '' : 's'}
                {cart.store && selectedStore?._id && String(cart.store?._id || cart.store) !== String(selectedStore._id) && (
                  <span className="text-amber-600 font-semibold"> · from {cart.storeName || 'another store'}{cart.storeIsPaused ? ' (on hold)' : ''}</span>
                )}
              </p>
              <p className="font-bold text-gray-800">₹{cart.subtotal}</p>
            </div>
            {/* Not disabled even while paused — the checkout page itself
                shows the high-demand message once the customer gets as far
                as requesting a quote (that's also the moment their interest
                gets logged for Admin's call-back list, now with the name
                and phone they've actually entered for delivery). */}
            <button onClick={() => navigate('/express/checkout')}
              className="flex items-center gap-2 px-5 py-3 rounded-xl bg-indigo-600 text-white font-bold text-sm hover:bg-indigo-700">
              <FiShoppingCart size={16} /> Checkout
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
