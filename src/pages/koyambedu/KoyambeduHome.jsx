// ============================================
// KOYAMBEDU DAILY — Buyer Landing Page
// Compact native-mobile layout matching EptoFresh
// No Navbar — sticky green gradient header
// ============================================
import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import EptoSEO from '../../components/common/EptoSEO';
import {
  FiSearch, FiChevronRight, FiMapPin, FiShoppingBag,
  FiArrowLeft, FiChevronDown,
} from 'react-icons/fi';
import { FaLeaf, FaWallet } from 'react-icons/fa';
import BottomNav from '../../components/common/BottomNav';
import BusinessBanner from '../../components/koyambedu/BusinessBanner';
import api from '../../utils/api';
import { useKoyambeduCart } from '../../context/KoyambeduCartContext';
import { useAuth } from '../../context/AuthContext';
import { useMarket } from '../../context/MarketContext';
import { imgCard } from '../../utils/cloudinary';
import toast from 'react-hot-toast';
import { getDeviceLocation, locationErrorMessage } from '../../utils/deviceLocation';
import { getDeliveryLocation, setDeliveryLocation, reverseShort, SOURCE_TEXT } from '../../utils/expressLocation';

/** Format a Date as "04 July 2026 · 6:45 PM" in IST */
const fmtIST = (d) => {
  if (!d) return null;
  const date = new Date(d);
  return date.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day:    '2-digit',
    month:  'long',
    year:   'numeric',
    hour:   'numeric',
    minute: '2-digit',
    hour12: true,
  });
};

const KOYAMBEDU_LAT = 13.0748, KOYAMBEDU_LNG = 80.2136;
const haversineKm = (lat1, lon1, lat2, lon2) => {
  const R = 6371, dLat = (lat2-lat1)*Math.PI/180, dLon = (lon2-lon1)*Math.PI/180;
  const a = Math.sin(dLat/2)**2+Math.cos(lat1*Math.PI/180)*Math.cos(lat2*Math.PI/180)*Math.sin(dLon/2)**2;
  return R*2*Math.atan2(Math.sqrt(a),Math.sqrt(1-a));
};

const CAT_ICONS = {
  vegetables:'🥦', fruits:'🍊', flowers:'🌸', greens:'🌿',
  coconut:'🥥', banana_leaves:'🍃', pooja_items:'🪔', seasonal:'🌾', bulk:'📦',
};

// IST = UTC+5:30 → check if current hour >= 9
const getISTHour = () => {
  const now = new Date();
  const istMs = now.getTime() + (5.5 * 60 * 60 * 1000);
  return new Date(istMs).getUTCHours();
};

export default function KoyambeduHome() {
  const { market, multi, openPicker } = useMarket();
  const { fetchCart, itemCount, userLocation, locationLabel, setUserLocation, setLocationLabel } = useKoyambeduCart();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [locMenu, setLocMenu] = useState(false);
  const [locBusy, setLocBusy] = useState(false);
  const locSource = SOURCE_TEXT[getDeliveryLocation()?.source] || '';
  const useCurrentLocation = async () => {
    setLocBusy(true);
    try {
      const { lat, lng } = await getDeviceLocation({ timeout: 8000 });
      const label = (await reverseShort(lat, lng)) || 'Current location';
      setUserLocation({ lat, lng });
      setLocationLabel(label);
      setDeliveryLocation({ source: 'current', label, lat, lng });   // shared with Express — one location across the app
      toast.success(`Delivering to ${label}`);
      setLocMenu(false);
    } catch (e) { toast.error(locationErrorMessage(e), { duration: 6000 }); }
    finally { setLocBusy(false); }
  };
  const isMarketClosed = getISTHour() >= 9;

  const distToMarket = userLocation
    ? Math.round(haversineKm(userLocation.lat, userLocation.lng, KOYAMBEDU_LAT, KOYAMBEDU_LNG) * 10) / 10
    : null;

  const [categories,     setCategories]     = useState([]);
  const [lastUpdate,     setLastUpdate]     = useState(null);
  const [walletBalance,  setWalletBalance]  = useState(null); // null = not fetched yet
  useEffect(() => {
    fetchCart();
    api.get('/koyambedu/categories')
      .then(res => setCategories(res.data.categories || []))
      .catch(() => {});
    api.get('/koyambedu/settings/last-update')
      .then(res => setLastUpdate(res.data.lastUpdate))
      .catch(() => {});
    if (user) {
      api.get('/koyambedu/wallet')
        .then(res => setWalletBalance(res.data.wallet?.balance ?? 0))
        .catch(() => {});
    }
  }, [user]);

  return (
    <div className="min-h-screen pb-28 w-full overflow-x-hidden" style={{ background: '#F5F4F2' }}>
      <EptoSEO app="koyambedu" page="home" />

      {/* ── Compact sticky green header ── */}
      <div className="sticky top-0 z-30 relative overflow-hidden" style={{
        background: 'linear-gradient(135deg, #064e3b 0%, #065f46 50%, #059669 100%)',
        boxShadow: '0 4px 24px rgba(6,95,70,0.35)',
        paddingTop: 'env(safe-area-inset-top)',
      }}>
        {/* Category background image — faded right accent */}
        <img
          src={market?.heroImage || "/categories/koyambedu.jpg"}
          alt=""
          aria-hidden="true"
          className="absolute right-0 top-0 h-full w-[45%] object-cover pointer-events-none select-none"
          style={{
            maskImage: 'linear-gradient(to right, transparent 0%, rgba(0,0,0,0.55) 100%)',
            WebkitMaskImage: 'linear-gradient(to right, transparent 0%, rgba(0,0,0,0.55) 100%)',
            opacity: 0.28,
          }}
        />
        <div className="px-4 pt-3 pb-5">

          {/* Top row */}
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <button onClick={() => navigate('/')}
                className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 active:scale-90 transition-all"
                style={{ background: 'rgba(255,255,255,0.2)' }}>
                <FiArrowLeft size={15} className="text-white" />
              </button>
              <div>
                <div className="flex items-center gap-1.5">
                  <h1 className="text-white text-base font-extrabold tracking-tight leading-none">{market?.brandName || 'Koyambedu Daily'}</h1>
                  <span className="text-[8px] font-black px-1.5 py-0.5 rounded-full text-white"
                    style={{ background: 'rgba(255,255,255,0.22)' }}>MARKET</span>
                </div>
                <p className="text-emerald-100 text-[10px] mt-0.5 opacity-80">{market && !market.isDefault ? [market.localName, market.tagline || 'Wholesale · Direct Delivery'].filter(Boolean).join(' · ') : 'கோயம்பேடு · Wholesale · Direct Delivery'}</p>
                {multi && <button onClick={openPicker} className="mt-1 text-[10px] font-bold text-white bg-white/20 rounded-full px-2 py-0.5">📍 {market?.city || 'Choose city'} ▾</button>}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button onClick={() => navigate('/koyambedu/shop')}
                className="w-9 h-9 rounded-full flex items-center justify-center transition-all active:scale-90"
                style={{ background: 'rgba(255,255,255,0.2)' }}>
                <FiSearch size={15} className="text-white" />
              </button>
              <Link to="/koyambedu/cart"
                className="relative w-9 h-9 rounded-full flex items-center justify-center transition-all active:scale-90"
                style={{ background: 'rgba(255,255,255,0.2)' }}>
                <FiShoppingBag size={15} className="text-white" />
                {itemCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 w-4 h-4 bg-orange-500 rounded-full text-white text-[9px] font-black flex items-center justify-center">{itemCount}</span>
                )}
              </Link>
            </div>
          </div>

          {/* Location pill — "Delivering to", with one-tap current location */}
          <div className="relative">
            <button
              onClick={() => setLocMenu(m => !m)}
              className="flex items-center gap-2 rounded-2xl px-3 py-2.5 w-full transition-all active:scale-[0.98]"
              style={{ background: 'rgba(255,255,255,0.15)', backdropFilter: 'blur(8px)', border: '1px solid rgba(255,255,255,0.25)' }}>
              <div className="w-5 h-5 rounded-full flex items-center justify-center shrink-0"
                style={{ background: 'rgba(255,255,255,0.25)' }}>
                <FiMapPin size={11} className="text-white" />
              </div>
              <span className="flex-1 min-w-0 text-left leading-tight">
                <span className="block text-[9px] font-bold uppercase tracking-wide text-white opacity-70">Delivering to{locSource ? ` · ${locSource}` : ''}</span>
                <span className="block text-white text-xs font-semibold truncate opacity-95">
                  {locationLabel
                    ? `${locationLabel}${distToMarket ? ` · ${distToMarket} km from market` : ''}`
                    : 'Set your delivery area'}
                </span>
              </span>
              <FiChevronDown size={13} className="text-white opacity-70 shrink-0" />
            </button>
            {locMenu && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setLocMenu(false)} />
                <div className="absolute left-0 right-0 top-full mt-1.5 z-40 bg-white rounded-2xl shadow-xl border border-gray-100 overflow-hidden">
                  <button onClick={useCurrentLocation} disabled={locBusy} className="w-full flex items-center gap-2.5 px-3.5 py-3 text-left active:bg-green-50 disabled:opacity-60">
                    <span className="text-lg">{locBusy ? '⏳' : '🎯'}</span>
                    <span className="min-w-0"><span className="block text-sm font-black text-gray-900">{locBusy ? 'Finding you…' : 'Use my current location'}</span><span className="block text-[11px] text-gray-500">Delivery charge &amp; distance from where you are</span></span>
                  </button>
                  <button onClick={() => { setLocMenu(false); navigate('/koyambedu/location'); }} className="w-full flex items-center gap-2.5 px-3.5 py-3 text-left border-t active:bg-green-50">
                    <span className="text-lg">🗺️</span>
                    <span className="min-w-0"><span className="block text-sm font-black text-gray-900">Choose on map / saved address</span><span className="block text-[11px] text-gray-500">Pin a different delivery spot</span></span>
                  </button>
                </div>
              </>
            )}
          </div>

        </div>

        {/* Category pills — on white rounded strip */}
        <div style={{ background: '#FFFFFF', borderRadius: '20px 20px 0 0', paddingTop: 14, paddingBottom: 2 }}>
          <div className="flex gap-2 px-4 overflow-x-auto pb-3 scrollbar-hide">
            <Link to="/koyambedu/shop"
              className="flex-shrink-0 flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[11px] font-bold"
              style={{ background: '#065f46', color: '#fff', boxShadow: '0 4px 14px rgba(6,95,70,0.35)' }}>
              All Products
            </Link>
            {categories.slice(0, 10).map(cat => (
              <Link key={cat._id} to={`/koyambedu/shop?category=${cat._id}`}
                className="flex-shrink-0 flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[11px] font-bold whitespace-nowrap active:scale-95 transition"
                style={{ background: '#f0fdf4', color: 'var(--brand-2,#16a34a)', border: '1px solid rgba(22,163,74,0.15)', boxShadow: '0 1px 4px rgba(0,0,0,0.06)' }}>
                {cat.icon || CAT_ICONS[cat.slug] || '🌿'} {cat.name}
              </Link>
            ))}
          </div>
        </div>
      </div>

      {/* ── Content ── */}
      <div className="px-4 pt-4" style={{ background: '#F5F4F2' }}>

        {/* ── Feature 1: Last Product Update Time ── */}
        {lastUpdate && (
          <div className="mb-3 rounded-2xl px-4 py-3 flex items-center gap-3"
            style={{ background: 'linear-gradient(135deg,#dcfce7,#bbf7d0)', border: '2px solid var(--brand-2,#16a34a)', boxShadow: '0 3px 12px rgba(22,163,74,0.18)' }}>
            <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
              style={{ background: 'linear-gradient(135deg,var(--brand-2,#16a34a),#15803d)', boxShadow: '0 2px 8px rgba(22,163,74,0.35)' }}>
              <span style={{ fontSize: 18 }}>✅</span>
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-green-900 text-xs font-black uppercase tracking-wide leading-tight">Live Market Prices</p>
              <p className="text-green-800 text-sm font-bold mt-0.5">Updated at {fmtIST(lastUpdate)}</p>
            </div>
            <span className="w-2.5 h-2.5 rounded-full bg-green-500 shrink-0 animate-pulse" />
          </div>
        )}

        {/* ── Wallet balance chip (shown only when user has a non-zero balance) ── */}
        {user && walletBalance !== null && walletBalance !== 0 && (
          <Link to="/koyambedu/wallet" className="block mb-3">
            <div className="rounded-2xl px-4 py-3 flex items-center gap-3"
              style={{
                background: walletBalance > 0 ? 'linear-gradient(135deg,#f0fdf4,#dcfce7)' : '#fffbeb',
                border: `1.5px solid ${walletBalance > 0 ? 'var(--brand-2,#16a34a)' : '#fbbf24'}`,
                boxShadow: walletBalance > 0
                  ? '0 2px 12px rgba(22,163,74,0.15)'
                  : '0 2px 12px rgba(251,191,36,0.15)',
              }}>
              <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                style={{ background: walletBalance > 0 ? 'var(--brand-2,#16a34a)' : '#f59e0b' }}>
                <FaWallet size={15} className="text-white" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-black"
                  style={{ color: walletBalance > 0 ? '#15803d' : '#92400e' }}>
                  {walletBalance > 0 ? '💚 Koyambedu Wallet Credits' : '⚠️ Wallet Adjustment Pending'}
                </p>
                <p className="text-[11px] mt-0.5"
                  style={{ color: walletBalance > 0 ? 'var(--brand-2,#16a34a)' : '#d97706' }}>
                  {walletBalance > 0
                    ? `₹${walletBalance.toFixed(2)} will be applied on your next order`
                    : `₹${Math.abs(walletBalance).toFixed(2)} will be recovered on your next order`}
                </p>
              </div>
              <span className="text-xs font-bold" style={{ color: walletBalance > 0 ? 'var(--brand-2,#16a34a)' : '#d97706' }}>
                History →
              </span>
            </div>
          </Link>
        )}

        {/* Market Closed Banner removed — cutoff logic unchanged in checkout */}

        {/* Registered-business offer banner (admin master switch) */}
        <BusinessBanner />

        {/* No location nudge */}
        {!locationLabel && (
          <button onClick={() => navigate('/koyambedu/location')}
            className="w-full mb-4 rounded-2xl p-4 flex items-center gap-3 active:scale-[0.98] transition-transform"
            style={{ background: '#fff', boxShadow: '0 4px 20px rgba(6,95,70,0.14)', border: '1.5px solid rgba(6,95,70,0.12)' }}>
            <div className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0"
              style={{ background: 'linear-gradient(135deg,#065f46,var(--brand-2,#16a34a))', boxShadow: '0 4px 14px rgba(22,163,74,0.35)' }}>
              <FiMapPin className="text-white" size={19} />
            </div>
            <div className="text-left flex-1">
              <p className="text-gray-900 font-bold text-sm">Set your delivery area</p>
              <p className="text-gray-600 text-xs mt-0.5">See if we deliver to you + estimate delivery</p>
            </div>
            <div className="w-7 h-7 rounded-full flex items-center justify-center shrink-0 bg-green-50">
              <FiChevronRight size={14} className="text-green-700" />
            </div>
          </button>
        )}

        {/* ── Category Grid ── */}
        {categories.length > 0 && (
          <div className="mb-5">
            <p className="text-gray-800 font-black text-sm mb-3">Shop by Category</p>
            <div className="grid grid-cols-4 gap-2">
              <Link to="/koyambedu/shop"
                className="flex flex-col items-center gap-1 bg-white rounded-2xl py-3 px-1 active:scale-95 transition"
                style={{ boxShadow: '0 2px 8px rgba(0,0,0,0.06)' }}>
                <span className="text-2xl">🛒</span>
                <span className="text-[10px] font-bold text-gray-700 text-center leading-tight">All</span>
              </Link>
              {categories.slice(0, 11).map(cat => (
                <Link key={cat._id} to={`/koyambedu/shop?category=${cat._id}`}
                  className="flex flex-col items-center gap-1 bg-white rounded-2xl py-2 px-1 active:scale-95 transition overflow-hidden"
                  style={{ boxShadow: '0 2px 8px rgba(0,0,0,0.06)' }}>
                  {cat.image
                    ? <img src={imgCard(cat.image)} alt={cat.name} loading="lazy" className="w-full h-12 object-cover rounded-xl" />
                    : <span className="text-2xl py-1">{cat.icon || CAT_ICONS[cat.slug] || '🌿'}</span>
                  }
                  <span className="text-[10px] font-bold text-gray-700 text-center leading-tight line-clamp-1 px-1">{cat.name}</span>
                </Link>
              ))}
            </div>
          </div>
        )}

        {/* ── Shop All Products CTA ── */}
        <Link to="/koyambedu/shop"
          className="w-full mb-6 flex items-center justify-between rounded-2xl p-4 active:scale-[0.98] transition-transform"
          style={{ background: 'linear-gradient(135deg,#064e3b 0%,#065f46 60%,#059669 100%)', boxShadow: '0 4px 20px rgba(6,95,70,0.3)' }}>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
              style={{ background: 'rgba(255,255,255,0.2)' }}>
              <FaLeaf size={18} className="text-white" />
            </div>
            <div>
              <p className="text-white font-black text-sm">Browse All Products</p>
              <p className="text-emerald-200 text-xs mt-0.5">Fresh produce from Koyambedu market</p>
            </div>
          </div>
          <div className="w-8 h-8 rounded-full flex items-center justify-center shrink-0"
            style={{ background: 'rgba(255,255,255,0.2)' }}>
            <FiChevronRight size={16} className="text-white" />
          </div>
        </Link>

{/* ── Trust badges ── */}
        <div className="mt-3 bg-white rounded-2xl px-4 py-3 flex items-center justify-between"
          style={{ boxShadow: '0 2px 8px rgba(0,0,0,0.06)' }}>
          {[
            { emoji: '🥬', label: 'Farm Fresh' },
            { emoji: '💰', label: 'Wholesale Price' },
            { emoji: '📦', label: 'Bulk Orders OK' },
            { emoji: '✅', label: 'Quality Checked' },
          ].map(({ emoji, label }) => (
            <div key={label} className="flex flex-col items-center gap-0.5">
              <span className="text-lg">{emoji}</span>
              <p className="text-[9px] font-semibold text-gray-600 text-center leading-tight">{label}</p>
            </div>
          ))}
        </div>

      </div>

      {/* ── Footer links ── */}
      <div className="px-4 pb-2 flex items-center justify-center gap-4 text-[11px] text-gray-400">
        <Link to="/koyambedu/policy" className="hover:text-green-600 underline underline-offset-2">Policies &amp; Guidelines</Link>
        <span>·</span>
        <a href="tel:+919514519518" className="hover:text-green-600">Help: +91 95145 19518</a>
        <span>·</span>
        <Link to="/privacy-policy" className="hover:text-green-600 underline underline-offset-2">Privacy</Link>
      </div>

      <BottomNav />
    </div>
  );
}
