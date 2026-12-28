// ============================================
// HOME PAGE — Eptomart Premium v4
// Mobile-first, conversion-focused
// Flow: Hero → Trust → Shop-by-Source → Categories → Continue Shopping → Products → New Arrivals
// ============================================
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import EptoSEO from '../components/common/EptoSEO';
import {
  FiArrowRight, FiSearch, FiZap, FiChevronRight, FiMic, FiX,
  FiStar, FiClock, FiTruck, FiShield, FiCheckCircle, FiRefreshCw,
  FiTag, FiPhone, FiPackage, FiMapPin, FiGrid, FiEye, FiTrendingDown, FiGift,
  FiPauseCircle,
} from 'react-icons/fi';
import {
  FaShoppingBasket, FaPepperHot, FaCookieBite, FaSeedling, FaWineBottle,
  FaLemon, FaBreadSlice, FaLeaf, FaCarrot, FaTractor, FaDrumstickBite,
  FaWeightHanging,
} from 'react-icons/fa';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import { useMarket } from '../context/MarketContext';
import Navbar from '../components/common/Navbar';
import Footer from '../components/common/Footer';
import api from '../utils/api';
import { imgCard, imgThumb } from '../utils/cloudinary';
import HomeTopPicks from '../components/home/HomeTopPicks';
import HomeRepeatStrip from '../components/home/HomeRepeatStrip';
import BusinessBanner from '../components/koyambedu/BusinessBanner';
import { useExpressCart } from '../context/ExpressCartContext';

// Minimum characters before searching: 1 for Tamil/Hindi script (words like "பூ" are short), 2 for English
const searchMin = (q) => (/[^\x00-\x7F]/.test(q) ? 1 : 2);

// ── Recently viewed (localStorage) ────────────────────────────
const RV_KEY = 'eptomart_rv';
const MAX_RV  = 12;
export const trackRecentlyViewed = (product) => {
  try {
    const list  = JSON.parse(localStorage.getItem(RV_KEY) || '[]');
    const fresh = [product, ...list.filter(p => p._id !== product._id)].slice(0, MAX_RV);
    localStorage.setItem(RV_KEY, JSON.stringify(fresh));
  } catch {}
};
const loadRecentlyViewed = () => {
  try { return JSON.parse(localStorage.getItem(RV_KEY) || '[]'); } catch { return []; }
};

// ── Countdown ─────────────────────────────────────────────────
function useCountdown(hours = 6) {
  const end = useRef(Date.now() + hours * 3_600_000).current;
  const [left, setLeft] = useState(end - Date.now());
  useEffect(() => {
    const t = setInterval(() => setLeft(Math.max(0, end - Date.now())), 1000);
    return () => clearInterval(t);
  }, [end]);
  return {
    h: String(Math.floor(left / 3_600_000)).padStart(2, '0'),
    m: String(Math.floor((left % 3_600_000) / 60_000)).padStart(2, '0'),
    s: String(Math.floor((left % 60_000) / 1_000)).padStart(2, '0'),
  };
}

// ── Skeleton ───────────────────────────────────────────────────
const SkeletonCard = () => (
  <div className="bg-white rounded-2xl overflow-hidden border border-gray-100 animate-pulse">
    <div className="aspect-[5/4] bg-gray-100" />
    <div className="p-3 space-y-2">
      <div className="h-3 bg-gray-100 rounded w-3/4" />
      <div className="h-3 bg-gray-100 rounded w-1/2" />
      <div className="h-4 bg-gray-100 rounded w-1/3" />
    </div>
  </div>
);

// ── Section Header ─────────────────────────────────────────────
function SectionHeader({ Icon, iconColor = 'var(--brand,#f4941c)', title, link, linkLabel = 'See all', dotColor = 'bg-orange-500' }) {
  return (
    <div className="flex items-center justify-between mb-1.5 px-4">
      <div className="flex items-center gap-2">
        <span className={`w-1 h-5 rounded-full flex-shrink-0 ${dotColor}`} />
        {Icon && (
          <span className="w-6 h-6 rounded-lg flex items-center justify-center flex-shrink-0" style={{ background: `${iconColor}16` }}>
            <Icon size={13} style={{ color: iconColor }} />
          </span>
        )}
        <h2 className="title-ink text-sm md:text-lg font-extrabold text-gray-900 tracking-tight">{title}</h2>
      </div>
      {link && (
        <Link to={link} className="text-xs font-bold text-orange-500 flex items-center gap-0.5 hover:gap-1.5 transition-all">
          {linkLabel} <FiChevronRight size={12} />
        </Link>
      )}
    </div>
  );
}

// ── Product grid card (Blinkit-style) ─────────────────────────
function ProductGridCard({ product: p, accent = 'var(--brand,#f4941c)', index = 0 }) {
  const navigate = useNavigate();
  const orig = p.price || 0;
  const disc = p.discountPrice && p.discountPrice < orig ? p.discountPrice : null;
  const pct  = disc ? Math.round(((orig - disc) / orig) * 100) : 0;
  const img  = p.images?.find(i => i.isDefault)?.url || p.images?.[0]?.url || '';
  const unit = p.unit || p.weight || p.size || '';
  const href = `/product/${p.slug || p._id}`;

  return (
    <div
      className="wow-card bg-white rounded-xl border border-gray-100 overflow-hidden flex flex-col group"
      style={{ boxShadow: '0 1px 5px rgba(0,0,0,0.06)' }}
    >
      <Link to={href} className="img-frame relative bg-gray-50 block overflow-hidden" style={{ aspectRatio: '5/4' }}>
        {img
          ? <img src={imgCard(img)} alt={p.name} loading="lazy" className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.07]" />
          : <div className="w-full h-full flex items-center justify-center"><FiPackage size={30} className="text-gray-200" /></div>}
        {pct >= 5 && (
          <div className="absolute top-1.5 left-1.5 text-white text-center leading-none font-black rounded-md px-1 py-0.5"
            style={{ background: accent, fontSize: 8, minWidth: 28, boxShadow: `0 2px 6px ${accent}70` }}>
            <div style={{ fontSize: 10 }}>{pct}%</div>
            <div>OFF</div>
          </div>
        )}
        <div className="absolute inset-x-0 bottom-0 h-6 pointer-events-none"
          style={{ background: 'linear-gradient(to top, rgba(0,0,0,0.06), transparent)' }} />
      </Link>

      <div className="p-2 flex flex-col gap-0.5 flex-1">
        <Link to={href}>
          <p className="text-[11px] font-bold text-gray-800 line-clamp-2 leading-snug">{p.name}</p>
          {unit && <p className="text-[9.5px] text-gray-600 mt-0.5">{unit}</p>}
        </Link>
        <div className="flex items-end justify-between mt-auto pt-1">
          <div>
            <span className="price-pop text-[12px] font-extrabold text-gray-900">₹{(disc || orig).toLocaleString('en-IN')}</span>
            {disc && <span className="text-[9.5px] text-gray-400 line-through ml-1">₹{orig.toLocaleString('en-IN')}</span>}
          </div>
          <button
            onClick={() => navigate(href)}
            className="tap-ripple w-[30px] h-[30px] rounded-full flex items-center justify-center text-white font-bold flex-shrink-0 active:scale-90"
            style={{ background: accent, boxShadow: `0 3px 8px ${accent}55`, fontSize: 20, lineHeight: 1 }}
            aria-label="Add to cart"
          >+</button>
        </div>
      </div>
    </div>
  );
}

// ── Desktop 5-col grid ─────────────────────────────────────────
function DesktopProductGrid({ products, accent }) {
  const [page, setPage] = useState(0);
  const PER = 5;
  const pages = Math.ceil(products.length / PER);
  const visible = products.slice(page * PER, (page + 1) * PER);
  return (
    <div>
      <div className="grid grid-cols-5 gap-3 px-4">
        {visible.map((p, i) => <ProductGridCard key={p._id} product={p} accent={accent} index={i} />)}
        {visible.length < PER && [...Array(PER - visible.length)].map((_, i) => <div key={`e${i}`} />)}
      </div>
      {pages > 1 && (
        <div className="flex justify-center gap-2 mt-4 px-4">
          {[...Array(pages)].map((_, i) => (
            <button key={i} onClick={() => setPage(i)}
              className={`h-1.5 rounded-full transition-all ${i === page ? 'w-6 bg-orange-500' : 'w-1.5 bg-gray-300'}`} />
          ))}
        </div>
      )}
    </div>
  );
}

// ── Mobile horizontal slider ───────────────────────────────────
function MobileProductSlider({ products, accent }) {
  return (
    <div className="flex gap-2 px-4 pb-1 overflow-x-auto scrollbar-hide" style={{ scrollSnapType: 'x mandatory', WebkitOverflowScrolling: 'touch' }}>
      {products.map((p, i) => (
        <div key={p._id} className="flex-shrink-0" style={{ width: 'calc(30% - 4px)', scrollSnapAlign: 'start' }}>
          <ProductGridCard product={p} accent={accent} index={i} />
        </div>
      ))}
    </div>
  );
}

function ProductCarouselTrack({ products, accent }) {
  return (
    <>
      <div className="hidden md:block"><DesktopProductGrid products={products} accent={accent} /></div>
      <div className="md:hidden"><MobileProductSlider products={products} accent={accent} /></div>
    </>
  );
}

// ── Flash Deals ────────────────────────────────────────────────
function FlashDeals({ products }) {
  const { h, m, s } = useCountdown(6);
  if (!products.length) return null;
  return (
    <section id="section-flash">
      <div className="flex items-center justify-between mb-1.5 px-4">
        <div className="flex items-center gap-2.5">
          <div className="flex items-center gap-1.5 bg-red-500 text-white text-xs font-black px-3 py-1.5 rounded-xl shadow-sm">
            <FiZap size={11} fill="white" /> FLASH DEALS
          </div>
          <div className="flex items-center gap-1 font-mono font-bold text-xs">
            <span className="bg-gray-900 text-white px-1.5 py-0.5 rounded-md">{h}</span>
            <span className="text-gray-500">:</span>
            <span className="bg-gray-900 text-white px-1.5 py-0.5 rounded-md">{m}</span>
            <span className="text-gray-500">:</span>
            <span className="bg-gray-900 text-white px-1.5 py-0.5 rounded-md">{s}</span>
          </div>
        </div>
        <Link to="/shop" className="text-xs font-bold text-red-500 flex items-center gap-0.5">See all <FiChevronRight size={12} /></Link>
      </div>
      <ProductCarouselTrack products={products} accent="#ef4444" />
    </section>
  );
}

// Plays an animation from a vertical strip of frames using a CSS steps() animation.
// Unlike animated GIF/WebP files, this keeps moving even when the phone has "Auto-Play Animated
// Images" off (iOS) or Low Power Mode on, and it never decodes a heavy GIF at runtime.
function FrameBanner({ strip, frames, frameMs, alt, shadow, bg = '#e5e7eb' }) {
  // Premium finish: soft layered shadow, hairline inner border and one slow sheen that
  // glides across every few seconds. No pulsing rings or bouncing.
  return (
    <div role="img" aria-label={alt} className="relative w-full overflow-hidden rounded-[18px]"
      style={{ aspectRatio: '1 / 1', boxShadow: shadow || '0 1px 2px rgba(15,23,42,.08), 0 10px 24px -8px rgba(15,23,42,.28)', background: bg }}>
      <style>{`
        @keyframes fbPlay { to { transform: translateY(-100%); } }
        @keyframes fbSheen { 0%,62% { transform: translateX(-140%) skewX(-20deg); opacity:0; } 68% { opacity:1; } 92%,100% { transform: translateX(360%) skewX(-20deg); opacity:0; } }
        .fb-sheen { position:absolute; top:0; bottom:0; left:0; width:22%; pointer-events:none; background: linear-gradient(90deg, transparent, rgba(255,255,255,.22), transparent); animation: fbSheen 7s ease-in-out infinite; }
        @media (prefers-reduced-motion: reduce) { .fb-sheen { display:none; } }
      `}</style>
      <img src={strip} alt="" draggable={false} decoding="async" fetchpriority="high" loading="eager"
        className="absolute left-0 top-0 w-full h-auto block select-none pointer-events-none"
        style={{ willChange: 'transform', animation: `fbPlay ${frames * frameMs}ms steps(${frames}) infinite` }} />
      <span className="fb-sheen" />
      <span className="absolute inset-0 rounded-[18px] pointer-events-none" style={{ boxShadow: 'inset 0 0 0 1px rgba(255,255,255,.18)' }} />
    </div>
  );
}

// ══════════════════════════════════════════════════════════════
// KOYAMBEDU WHOLESALE (next-day)  +  EPTOMART EXPRESS (same-day)
// Two wide banners of identical size and style, so the customer picks the
// delivery speed they want right from the home page. Express hides itself
// (and Wholesale stays on its own) when Super Admin switches Express off.
// Mobile: stacked full-width. Desktop: side by side.
// ══════════════════════════════════════════════════════════════
// The wholesale tile follows the customer's city: the original animated Koyambedu banner for Chennai, otherwise the city's own
// image (set by the Super Admin) or a clean generated tile with the city name.
function WholesaleTile() {
  const { market } = useMarket();
  const custom = market && !market.isDefault;
  if (!market || (!custom && !market.heroImage)) {
    return <FrameBanner strip="/images/koyambedu-wholesale-strip.webp?v=2" frames={20} frameMs={140} bg="#14532d"
      alt="Koyambedu Daily Wholesale — bulk purchase, next-day delivery. Shop now" />;
  }
  const label = market.brandName || `${market.city} Daily`;
  if (market.heroImage) {
    return (
      <div role="img" aria-label={`${label} wholesale — bulk purchase, next-day delivery. Shop now`} className="relative w-full overflow-hidden rounded-[18px]"
        style={{ aspectRatio: '1 / 1', boxShadow: '0 1px 2px rgba(15,23,42,.08), 0 10px 24px -8px rgba(15,23,42,.28)', background: market.accent || '#14532d' }}>
        <img src={market.heroImage} alt="" className="absolute inset-0 w-full h-full object-cover" draggable={false} />
      </div>
    );
  }
  return (
    <div role="img" aria-label={`${label} wholesale. Shop now`} className="relative w-full overflow-hidden rounded-[18px] flex flex-col items-center justify-center text-center text-white p-3"
      style={{ aspectRatio: '1 / 1', background: `linear-gradient(145deg, ${market.accent || '#064e3b'} 0%, #059669 100%)`, boxShadow: '0 1px 2px rgba(15,23,42,.08), 0 10px 24px -8px rgba(15,23,42,.28)' }}>
      <span className="text-[10px] font-black tracking-widest opacity-80">WHOLESALE · NEXT-DAY</span>
      <span className="text-xl font-black leading-tight mt-1">{label}</span>
      {market.localName && <span className="text-xs opacity-80 mt-0.5">{market.localName}</span>}
      <span className="mt-3 text-[11px] font-bold px-3 py-1 rounded-full bg-white/20">Shop now</span>
    </div>
  );
}

function WholesaleExpressTiles() {
  // null = Express status not known yet. The two-column layout (with a placeholder for Express) is
  // reserved straight away, so Wholesale never appears alone first and then jumps when Express loads.
  // The last known status is remembered so repeat visits render correctly on the very first paint.
  const [expressOn, setExpressOn] = useState(() => {
    try { const v = localStorage.getItem('home_express_on'); return v === '1' ? true : v === '0' ? false : null; } catch { return null; }
  });
  const [confirmed, setConfirmed] = useState(false);
  const onReady = (v) => { setConfirmed(true); setExpressOn(!!v); try { localStorage.setItem('home_express_on', v ? '1' : '0'); } catch { /* ignore */ } };
  const split = expressOn !== false;
  return (
    <div className={split ? 'grid grid-cols-2 gap-3 md:max-w-[560px] md:mx-auto' : 'max-w-[300px] mx-auto'}>
      {/* Koyambedu Daily Wholesale · next-day delivery */}
      <Link to="/koyambedu"
        onClick={() => { try { localStorage.setItem('koyambedu_mode', 'wholesale'); } catch { /* ignore */ } }}
        className="block active:opacity-90 transition-opacity">
        <WholesaleTile />
      </Link>

      {/* Express · same-day — fetches its own on/off status; renders nothing when off */}
      <div className={expressOn === false ? 'hidden' : 'relative'}
        style={confirmed && expressOn ? undefined : { aspectRatio: '1 / 1' }}
        onClick={() => { try { localStorage.setItem('koyambedu_mode', 'retail'); } catch { /* ignore */ } }}>
        <ExpressBanner variant="tile" onReady={onReady} />
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════
// SHOP BY SOURCE — Koyambedu · Farmer Fresh · Proteins
// Full-width premium image cards with gradient overlay
// ══════════════════════════════════════════════════════════════
const SOURCE_APPS = [
  {
    to: '/koyambedu/choose',
    img: '/categories/koyambedu.jpg',
    gradient: 'linear-gradient(135deg, #064e3b 0%, #065f46 50%, #059669 100%)',
    accentColor: '#34d399',
    badge: 'MARKET FRESH',
    BadgeIcon: FiCheckCircle,
    title: 'Koyambedu Daily',
    titleTamil: 'கோயம்பேடு சந்தை',
    desc: 'Fresh veggies, fruits & flowers direct from market',
    cta: 'Shop Now',
  },
  {
    to: '/uzhavar',
    img: '/categories/uzhavar.jpg',
    gradient: 'linear-gradient(135deg, #134e4a 0%, #0f766e 50%, #0d9488 100%)',
    accentColor: '#2dd4bf',
    badge: 'FARM DIRECT',
    BadgeIcon: FiCheckCircle,
    title: 'Farmer Fresh',
    titleTamil: 'உழவர் சந்தை',
    desc: 'Farm-to-door from Tamil Nadu farmers. No middlemen.',
    cta: 'Explore',
  },
  {
    to: '/eptofresh',
    img: '/categories/proteins.jpg',
    gradient: 'linear-gradient(135deg, #1a0a00 0%, #7c2d12 50%, #c2410c 100%)',
    accentColor: '#fb923c',
    badge: 'GPS · HYPERLOCAL',
    BadgeIcon: FiMapPin,
    title: 'Proteins',
    titleTamil: 'மீட் & சீஃபுட்',
    desc: 'Fresh chicken, mutton, fish & seafood from nearby shops',
    cta: 'Order Now',
  },
];

// Highlighted 3-tile row — gradient dark backgrounds
const SOURCE_TILES = [
  {
    to: '/koyambedu/choose', emoji: '🥬', label: 'Koyambedu', sub: 'Market Fresh',
    gradient: 'linear-gradient(145deg, #064e3b 0%, #059669 100%)',
    shadow: '0 6px 18px rgba(6,78,59,0.38)',
  },
  {
    to: '/uzhavar', emoji: '🌾', label: 'Farmer Fresh', sub: 'Farm Direct',
    gradient: 'linear-gradient(145deg, #134e4a 0%, #0d9488 100%)',
    shadow: '0 6px 18px rgba(13,148,136,0.32)',
  },
  {
    to: '/eptofresh', emoji: '🥩', label: 'Proteins', sub: 'Hyperlocal',
    gradient: 'linear-gradient(145deg, #7c2d12 0%, #ea580c 100%)',
    shadow: '0 6px 18px rgba(234,88,12,0.32)',
  },
];

function ShopBySource() {
  // Admin-configurable market video — plays as the live background of
  // the Koyambedu hero tile (falls back to the photo when not set)
  const [heroVideo, setHeroVideo] = useState(null);
  const videoRef = useRef(null);

  useEffect(() => {
    api.get('/settings')
      .then(r => {
        const v = r.data?.settings?.koyambeduHeroVideo;
        if (v?.enabled && v?.url) setHeroVideo(v);
      })
      .catch(() => {});
  }, []);

  // Manually trigger play after video mounts — browsers often ignore the
  // autoPlay HTML attribute even for muted videos; calling .play() directly
  // is the reliable cross-browser fix (mobile Chrome, Safari, etc.)
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid || !heroVideo) return;
    vid.muted = true;
    vid.play().catch(() => {
      // Autoplay still blocked — wait for first user interaction then retry
      const resume = () => { vid.play().catch(() => {}); };
      document.addEventListener('touchstart', resume, { once: true });
      document.addEventListener('click',      resume, { once: true });
    });
  }, [heroVideo]);

  return (
    <div className="px-4 space-y-2">
      <WholesaleExpressTiles />
      <BusinessBanner />
      <HomeRepeatStrip />
      <HomeTopPicks />

      {/* Farmer Fresh + Proteins — HIDDEN FOR NOW per request. Left the
          original "Coming Soon" tiles here, commented out, so they can be
          restored exactly as they were whenever these verticals launch.
      <div className="grid grid-cols-2 gap-2">
        <Link to="/uzhavar"
          className="glow-float tease relative overflow-hidden rounded-xl active:scale-[0.96] transition-transform block"
          style={{ aspectRatio: '2/1', maxHeight: 100, boxShadow: '0 4px 16px rgba(13,148,136,0.35)' }}>
          <img src="/categories/uzhavar.jpg" alt="Farmer Fresh"
            className="absolute inset-0 w-full h-full object-cover" />
          <div className="absolute inset-0"
            style={{ background: 'linear-gradient(to top, rgba(0,0,0,0.82) 0%, rgba(0,0,0,0.45) 55%, rgba(0,0,0,0.20) 100%)' }} />
          <div className="absolute top-1.5 right-1.5">
            <span className="tease-badge text-white font-black tracking-wide px-1.5 py-0.5 rounded-md"
              style={{ background: 'rgba(13,148,136,0.85)', fontSize: 7, backdropFilter: 'blur(4px)' }}>
              COMING SOON
            </span>
          </div>
          <div className="absolute bottom-0 left-0 right-0 px-2.5 py-2">
            <p className="text-white font-black text-[13px] leading-tight drop-shadow-sm">Farmer Fresh</p>
            <p className="text-[10px] font-bold"><span className="tease-sub" style={{ color: '#5eead4' }}>🌱 Coming Soon to Serve You</span></p>
          </div>
        </Link>
        <Link to="/eptofresh"
          className="glow-float tease relative overflow-hidden rounded-xl active:scale-[0.96] transition-transform block"
          style={{ aspectRatio: '2/1', maxHeight: 100, boxShadow: '0 4px 16px rgba(234,88,12,0.35)' }}>
          <img src="/categories/proteins.jpg" alt="Proteins"
            className="absolute inset-0 w-full h-full object-cover" />
          <div className="absolute inset-0"
            style={{ background: 'linear-gradient(to top, rgba(0,0,0,0.82) 0%, rgba(0,0,0,0.45) 55%, rgba(0,0,0,0.20) 100%)' }} />
          <div className="absolute top-1.5 right-1.5">
            <span className="tease-badge text-white font-black tracking-wide px-1.5 py-0.5 rounded-md"
              style={{ background: 'rgba(194,65,12,0.85)', fontSize: 7, backdropFilter: 'blur(4px)' }}>
              COMING SOON
            </span>
          </div>
          <div className="absolute bottom-0 left-0 right-0 px-2.5 py-2">
            <p className="text-white font-black text-[13px] leading-tight drop-shadow-sm">Proteins</p>
            <p className="text-[10px] font-bold"><span className="tease-sub" style={{ color: '#fdba74' }}>🥩 Coming Soon to Serve You</span></p>
          </div>
        </Link>
      </div>
      */}

      <PromoBannersRow />
    </div>
  );
}

// ── Premium inline SVG badge for the Small Order Banner ─────────
// A gradient "kg" weight medallion with a glass highlight + orbiting
// spark, drawn as real vector art (not an icon font) so it stays crisp
// at any density and reads as a designed graphic rather than a generic
// icon. Purely decorative — animation lives in CSS (.sob-* classes).
function SmallOrderBadgeSVG({ size = 40 }) {
  const uid = 'sobg'; // stable gradient ids (single instance per page)
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className="sob-medallion" aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-ring`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#fde68a" />
          <stop offset="50%" stopColor="#fbbf24" />
          <stop offset="100%" stopColor="#d97706" />
        </linearGradient>
        <linearGradient id={`${uid}-fill`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.32" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0.06" />
        </linearGradient>
      </defs>
      <circle cx="32" cy="32" r="29" fill={`url(#${uid}-fill)`} stroke={`url(#${uid}-ring)`} strokeWidth="2.5" />
      <circle cx="32" cy="32" r="29" fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth="0.75" />
      {/* glass highlight arc */}
      <path d="M10 20 A24 24 0 0 1 44 8" fill="none" stroke="rgba(255,255,255,0.4)" strokeWidth="2" strokeLinecap="round" />
      {/* "kg" text */}
      <text x="32" y="38" textAnchor="middle" fontSize="19" fontWeight="900"
        fontFamily="Arial, sans-serif" fill={`url(#${uid}-ring)`}>kg</text>
    </svg>
  );
}

// ══════════════════════════════════════════════════════════════
// SMALL ORDER BANNER — promotes Koyambedu Daily's small-order pricing
// (discounted delivery + platform fee on light orders up to 12kg,
// see computeKoyambeduCharges on the backend) so buyers who'd
// otherwise hesitate over the standard minimum order know they can
// order light and pay less for delivery. Currently sits where the
// Farmer Fresh/Proteins tiles used to be on mobile, and between the
// hero and promo grid on desktop — see ShopBySource / DesktopHero
// usage below. Kept intentionally compact — a slim premium strip
// with a vector medallion graphic, not a bulky hero block — with all
// motion in sob-* classes defined in index.css.
// ══════════════════════════════════════════════════════════════
function SmallOrderBanner() {
  return (
    <Link to="/koyambedu" className="sob-wrap tap-ripple block active:scale-[0.98] transition-transform">
      <div className="sob-border">
        <div className="sob-inner relative overflow-hidden rounded-[13px]"
          style={{ background: 'linear-gradient(120deg, #0a3d2c 0%, #0f5f3f 40%, #157a4a 65%, #b45309 100%)' }}>

          {/* Drifting glow orbs */}
          <div className="sob-orb sob-orb-a" />
          <div className="sob-orb sob-orb-b" />

          {/* Diagonal light sweep */}
          <div className="sob-sweep" />

          {/* Fine dot-grid texture for a premium finish */}
          <div className="sob-grid" />

          <div className="relative z-10 px-3 py-2.5 md:px-5 md:py-3 flex items-center gap-2.5 md:gap-4">
            <div className="sob-icon-badge flex-shrink-0 relative flex items-center justify-center">
              <span className="sob-icon-ring" />
              <SmallOrderBadgeSVG size={38} />
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="sob-badge inline-flex items-center gap-1 bg-amber-400 text-amber-900 text-[8px] md:text-[9px] font-black tracking-widest uppercase px-1.5 py-0.5 rounded-full">
                  <FiZap size={8} className="sob-zap" /> New
                </span>
                <p className="text-white font-black text-[13px] md:text-base leading-tight"
                  style={{ textShadow: '0 2px 8px rgba(0,0,0,0.4)' }}>
                  Up to 12kg? <span className="sob-highlight">Delivery from ₹49</span>
                </p>
              </div>
              <p className="text-emerald-100/90 text-[10px] md:text-xs mt-0.5 leading-snug hidden sm:block truncate">
                Lighter Koyambedu Daily orders get discounted delivery &amp; a lower platform fee.
              </p>
              <div className="flex flex-wrap gap-1 mt-1.5 md:hidden">
                {[
                  [FiTruck,        '₹49 Delivery'],
                  [FiTrendingDown, 'Lower Fees'],
                ].map(([Icon, label], i) => (
                  <div key={label} className="sob-chip flex items-center gap-1 bg-white/15 rounded-md px-1.5 py-0.5 border border-white/20"
                    style={{ animationDelay: `${i * 0.25}s` }}>
                    <Icon size={9} className="text-emerald-200" />
                    <span className="text-white text-[9px] font-bold">{label}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex-shrink-0">
              <span className="sob-cta bg-white font-black text-[10.5px] md:text-xs px-3 py-1.5 md:py-2 rounded-lg flex items-center gap-1 shadow-lg"
                style={{ color: '#0f5132' }}>
                Shop <FiArrowRight size={11} className="sob-cta-arrow" />
              </span>
            </div>
          </div>
        </div>
      </div>
    </Link>
  );
}

// ══════════════════════════════════════════════════════════════
// FRUIT BASKET BANNER — promotes the new Fruit Baskets & Hampers vertical.
// Feature-flag gated: fetches /fruitbaskets/status and renders nothing at
// all (not even a "coming soon" placeholder) when Super Admin has the
// vertical turned off — see FruitBasketAdmin.jsx's master switch. Placed
// directly below SmallOrderBanner on both mobile and desktop per request.
// Reuses the sob-* premium animation classes (spinning gradient border,
// drifting orbs, light sweep, pulsing badge/CTA) already defined in
// index.css for SmallOrderBanner, so this stays visually consistent
// without duplicating that whole animation layer under a new prefix.
// ══════════════════════════════════════════════════════════════
function FruitBasketBanner({ onReady }) {
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    api.get('/fruitbaskets/status')
      .then(r => { const v = !!r.data?.featureEnabled; setEnabled(v); onReady?.(v); })
      .catch(() => { setEnabled(false); onReady?.(false); });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!enabled) return null;

  return (
    <Link to="/fruitbaskets" className="sob-wrap tap-ripple block h-full active:scale-[0.98] transition-transform">
      <div className="sob-border h-full">
        <div className="sob-inner promo-card relative overflow-hidden rounded-[13px] h-full px-3 py-2.5 md:px-4 md:py-3"
          style={{ background: 'linear-gradient(145deg, #1a0a2e 0%, #4c1d95 55%, #6d28d9 100%)', border: '1px solid rgba(212,175,55,0.35)' }}>

          {/* Real gift-hamper photo, bleeding in from the right edge and
              fading into the gradient via a mask — mirrors ComboBanner's
              treatment so both cards read as one consistent premium style. */}
          <img src="/images/fruit-basket-hamper.jpg" alt="" aria-hidden="true"
            className="absolute inset-y-0 right-0 h-full w-[62%] md:w-[56%] object-cover object-center opacity-90"
            style={{
              maskImage: 'linear-gradient(to right, transparent 0%, rgba(0,0,0,0.55) 28%, black 55%)',
              WebkitMaskImage: 'linear-gradient(to right, transparent 0%, rgba(0,0,0,0.55) 28%, black 55%)',
            }} />
          <div className="absolute inset-0" style={{ background: 'linear-gradient(180deg, rgba(26,10,46,0.3), transparent 30%, transparent 70%, rgba(76,29,149,0.4))' }} />

          <div className="sob-orb sob-orb-a" />
          {/* Diagonal ribbon shimmer — a gift-wrap ribbon, not a generic sweep */}
          <div className="promo-ribbon absolute left-2 top-2 w-16 h-4 rotate-45"
            style={{ background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.5), transparent)' }} />

          <div className="relative z-10 flex flex-col h-full pr-[46%] md:pr-[40%]">
            <div className="flex items-center justify-between gap-2">
              <div className="promo-icon-wrap promo-icon-fruit flex-shrink-0 flex items-center justify-center w-9 h-9 md:w-10 md:h-10 rounded-2xl"
                style={{ background: 'rgba(212,175,55,0.18)', border: '1px solid rgba(212,175,55,0.45)' }}>
                <span className="promo-icon-fruit-badge absolute inset-0 rounded-2xl" />
                <FiGift size={16} style={{ color: '#f5d576' }} />
              </div>
              <span className="text-[8px] md:text-[9px] font-black tracking-widest uppercase px-1.5 py-0.5 rounded-full flex-shrink-0"
                style={{ background: 'linear-gradient(135deg, #b8860b, #d4af37 55%, #f5d576 100%)', color: '#1a0a2e' }}>
                New
              </span>
            </div>

            <div className="promo-title mt-1.5 flex-1">
              <p className="text-white font-black text-[13px] md:text-[15px] leading-tight line-clamp-2"
                style={{ textShadow: '0 2px 8px rgba(0,0,0,0.5)' }}>
                Fruit Baskets &amp; Hampers
              </p>
              <p className="text-[10px] md:text-[11px] mt-0.5 leading-snug hidden sm:block line-clamp-1" style={{ color: 'rgba(237,233,254,0.85)' }}>
                Curated gift baskets, delivered to your door.
              </p>
            </div>

            <div className="flex justify-start mt-1.5">
              <span className="sob-cta font-black text-[10.5px] md:text-xs px-3 py-1.5 rounded-lg flex items-center gap-1 shadow-lg"
                style={{ background: 'linear-gradient(135deg, #b8860b, #d4af37 55%, #f5d576 100%)', color: '#1a0a2e' }}>
                Shop <FiArrowRight size={11} className="sob-cta-arrow" />
              </span>
            </div>
          </div>
        </div>
      </div>
    </Link>
  );
}

// ══════════════════════════════════════════════════════════════
// EPTOMART EXPRESS BANNER — promotes the new same-day delivery vertical
// (separate stores, separate cart/checkout — see ExpressShop.jsx). Feature-
// flag gated: fetches /express/status and renders nothing at all when
// Super Admin has the master switch off — see ExpressAdmin.jsx's Settings
// tab. Reuses the sob-* premium animation classes already defined in
// index.css, same as FruitBasketBanner/ComboBanner, for visual consistency
// without duplicating that animation layer under a new prefix.
// ══════════════════════════════════════════════════════════════
function ExpressBanner({ onReady, variant }) {
  // Home tile: show the banner at once (last known status, default ON) and let /express/status correct it
  const [enabled, setEnabled] = useState(() => {
    if (variant !== 'tile') return false;
    try { return localStorage.getItem('home_express_on') !== '0'; } catch { return true; }
  });
  // Only meaningful once the customer already has a store picked (same
  // selectedStore the cart/checkout pages use) — someone who's never
  // chosen an Express store yet has nothing to be "on hold" FOR, so this
  // stays null and no notice is shown.
  const { selectedStore } = useExpressCart();
  const [holdNotice, setHoldNotice] = useState(null); // pauseMessage string, or null

  useEffect(() => {
    api.get('/express/status')
      .then(r => { const v = !!r.data?.isEnabled; setEnabled(v); onReady?.(v); })
      .catch(() => { setEnabled(false); onReady?.(false); });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!selectedStore?._id) { setHoldNotice(null); return; }
    api.get('/express/active-stores')
      .then(r => {
        const match = (r.data?.stores || []).find(s => String(s._id) === String(selectedStore._id));
        setHoldNotice(match?.isPaused ? (match.pauseMessage || "Orders on hold — back shortly") : null);
      })
      .catch(() => setHoldNotice(null));
  }, [selectedStore?._id]);

  if (!enabled) return null;

  // Home-page tile: the supplied square banner artwork (carries its own "Same-Day Delivery / Shop Now")
  if (variant === 'tile') {
    return (
      <Link to="/express" className="relative block active:opacity-90 transition-opacity">
        <FrameBanner strip="/images/express-strip.webp?v=2" frames={20} frameMs={140} bg="#1d4ed8"
          alt="Eptomart Express — Same-Day Delivery, for your quick need. Shop now"  />
      </Link>
    );
  }

  return (
    <Link to="/express" className="sob-wrap tap-ripple block h-full active:scale-[0.98] transition-transform">
      <div className="sob-border h-full">
        <div className="sob-inner promo-card relative overflow-hidden rounded-[13px] h-full">

          {/* The rider/clock/wordmark graphic IS the banner now — filling
              the whole card like a photo, not a small docked sticker. It
              already carries its own "EXPRESS DELIVERY — Fast, Safe, Right
              to Your Door" branding and its own "tap to shop" affordance
              (the whole card is the Link), so the only overlay left is the
              logo+name pill, bottom-center.

              Base layer is fully static. A second copy of the SAME image
              sits on top, masked (soft fade, not a hard edge) to only its
              left ~45% — roughly where the rider+bike sit — and only that
              masked copy carries the bounce animation. Everything to the
              right (the wordmark/clock, which live in the static base layer
              underneath) never moves. */}
          <img src="/images/express-delivery-rider.png" alt="Eptomart Express — Express Delivery, Fast, Safe, Right to Your Door"
            className="absolute inset-0 w-full h-full object-cover" />
          <img src="/images/express-delivery-rider.png" alt="" aria-hidden="true"
            className="exp-rider-img absolute inset-0 w-full h-full object-cover"
            style={{
              maskImage: 'linear-gradient(to right, black 0%, black 34%, transparent 46%)',
              WebkitMaskImage: 'linear-gradient(to right, black 0%, black 34%, transparent 46%)',
            }} />
          {/* Just a faint bottom-only fade — the pill already carries its
              own dark backdrop for legibility, so the rest of the photo no
              longer needs a dark wash muting its colours. */}
          <div className="absolute inset-x-0 bottom-0 h-12" style={{ background: 'linear-gradient(180deg, transparent 0%, rgba(12,26,58,0.35) 100%)' }} />

          <div className="promo-shine" />

          <div className="relative z-10 flex flex-col h-full p-2.5 md:p-3">
            <span className="self-start bg-amber-400 text-amber-950 text-[10px] font-black tracking-wide uppercase px-2.5 py-1 rounded-full shadow mb-1">
              ⚡ Same-day delivery
            </span>
            {holdNotice && (
              <div className="flex items-center gap-1 bg-amber-500/90 backdrop-blur-sm rounded-full px-2 py-0.5 self-start max-w-[90%]">
                <FiPauseCircle className="text-white shrink-0" size={11} />
                <span className="text-white font-bold text-[9px] leading-tight truncate" style={{ textShadow: '0 1px 2px rgba(0,0,0,0.4)' }}>
                  {holdNotice}
                </span>
              </div>
            )}
            <div className="flex-1" />

            <div className="flex justify-center">
              <div className="flex items-center gap-1.5 bg-black/35 backdrop-blur-sm rounded-full pl-1 pr-2.5 py-1">
                <div className="promo-icon-wrap flex-shrink-0 flex items-center justify-center w-6 h-6 md:w-7 md:h-7 rounded-full overflow-hidden bg-white">
                  <img src="/images/express-logo.png" alt="" className="w-full h-full object-cover" />
                </div>
                <span className="text-white font-black text-[11px] md:text-xs leading-none whitespace-nowrap" style={{ textShadow: '0 1px 3px rgba(0,0,0,0.5)' }}>
                  Eptomart Express
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </Link>
  );
}

// ══════════════════════════════════════════════════════════════
// COMBO / FLASH SALE BANNER — promotes Koyambedu Daily's new Combos &
// Flash Sale category (vegetable/fruit combo packs with addons, managed
// by Koyambedu's Super Admin — see KoyambeduComboSettings.js). Combos are
// NOT a separate vertical — tapping this links into the SAME Koyambedu
// Daily shop (/koyambedu/shop?combo=true), pre-filtered to show ONLY
// combo/flash-sale products (never the general category listing), while
// cart/checkout stay completely shared/unchanged — combo items still sit
// alongside everything else once added to cart. Feature-flag gated on
// /koyambedu/combos/status; renders nothing when Super Admin has the
// feature off. Sits side-by-side with FruitBasketBanner via
// PromoBannersRow below, per request ("first half" combos/flash sale,
// "rest half" fruit baskets & hampers).
// ══════════════════════════════════════════════════════════════
function ComboBanner({ onReady }) {
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    api.get('/koyambedu/combos/status')
      .then(r => { const v = !!r.data?.featureEnabled; setEnabled(v); onReady?.(v); })
      .catch(() => { setEnabled(false); onReady?.(false); });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!enabled) return null;

  return (
    <Link to="/koyambedu/shop?combo=true" className="sob-wrap tap-ripple block h-full active:scale-[0.98] transition-transform">
      <div className="sob-border h-full">
        <div className="sob-inner promo-card relative overflow-hidden rounded-[13px] h-full px-3 py-2.5 md:px-4 md:py-3"
          style={{ background: 'linear-gradient(145deg, #581c87 0%, #9333ea 55%, #6b21a8 100%)' }}>

          {/* Real veg & fruit photo, bleeding in from the right edge and
              fading into the gradient via a mask — content below is kept to
              the left ~60% so text never sits on top of the busy photo. */}
          <img src="/images/combo-veg-fruit-box.jpg" alt="" aria-hidden="true"
            className="absolute inset-y-0 right-0 h-full w-[62%] md:w-[56%] object-cover object-center opacity-90"
            style={{
              maskImage: 'linear-gradient(to right, transparent 0%, rgba(0,0,0,0.55) 28%, black 55%)',
              WebkitMaskImage: 'linear-gradient(to right, transparent 0%, rgba(0,0,0,0.55) 28%, black 55%)',
            }} />
          {/* Extra top/bottom fade so the photo blends into the rounded card edges */}
          <div className="absolute inset-0" style={{ background: 'linear-gradient(180deg, rgba(88,28,135,0.25), transparent 30%, transparent 70%, rgba(88,28,135,0.35))' }} />

          <div className="sob-orb sob-orb-a" />
          <div className="promo-shine" />
          <span className="promo-spark promo-spark-1 w-1.5 h-1.5 bg-amber-300" style={{ right: '10%', top: '18%' }} />
          <span className="promo-spark promo-spark-2 w-1 h-1 bg-white" style={{ right: '16%', top: '60%' }} />

          <div className="relative z-10 flex flex-col h-full pr-[46%] md:pr-[40%]">
            <div className="flex items-center justify-between gap-2">
              <div className="promo-icon-wrap promo-icon-combo flex-shrink-0 flex items-center justify-center w-9 h-9 md:w-10 md:h-10 rounded-2xl"
                style={{ background: 'rgba(255,255,255,0.16)', border: '1px solid rgba(255,255,255,0.35)' }}>
                <FiZap size={16} className="text-amber-200" />
              </div>
              <span className="bg-amber-400 text-amber-900 text-[8px] md:text-[9px] font-black tracking-widest uppercase px-1.5 py-0.5 rounded-full flex-shrink-0">
                Flash Sale
              </span>
            </div>

            <div className="promo-title mt-1.5 flex-1">
              <p className="text-white font-black text-[13px] md:text-[15px] leading-tight line-clamp-2"
                style={{ textShadow: '0 2px 8px rgba(0,0,0,0.5)' }}>
                Veg &amp; Fruit Combos
              </p>
              <p className="text-purple-100/85 text-[10px] md:text-[11px] mt-0.5 leading-snug hidden sm:block line-clamp-1">
                Combo packs with free addons, in your Koyambedu cart.
              </p>
            </div>

            <div className="flex justify-start mt-1.5">
              <span className="sob-cta bg-white font-black text-[10.5px] md:text-xs px-3 py-1.5 rounded-lg flex items-center gap-1 shadow-lg"
                style={{ color: '#581c87' }}>
                Shop <FiArrowRight size={11} className="sob-cta-arrow" />
              </span>
            </div>
          </div>
        </div>
      </div>
    </Link>
  );
}

// ══════════════════════════════════════════════════════════════
// PROTEINS BANNER — shares the Fruit Baskets slot (stacked, half each).
// Hidden when the Proteins master switch is OFF (/eptofresh/status).
// ══════════════════════════════════════════════════════════════
function ProteinsBanner({ onReady }) {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    api.get('/eptofresh/status')
      .then(r => { const v = r.data?.enabled !== false; setEnabled(v); onReady?.(v); })
      .catch(() => { setEnabled(true); onReady?.(true); });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (!enabled) return null;
  return (
    <Link to="/eptofresh" className="tap-ripple block h-full active:scale-[0.98] transition-transform">
      <div className="relative overflow-hidden rounded-[14px] h-full min-h-[84px] px-3 py-2.5"
        style={{ background: 'linear-gradient(145deg, #3b0d02 0%, #9a3412 55%, #ea580c 100%)', border: '1px solid rgba(251,191,36,0.35)' }}>
        <img src="/categories/proteins.jpg" alt="" aria-hidden="true"
          className="absolute inset-y-0 right-0 h-full w-[55%] object-cover opacity-90"
          style={{
            maskImage: 'linear-gradient(to right, transparent 0%, rgba(0,0,0,0.55) 30%, black 60%)',
            WebkitMaskImage: 'linear-gradient(to right, transparent 0%, rgba(0,0,0,0.55) 30%, black 60%)',
          }} />
        <div className="relative z-10 flex flex-col justify-between h-full pr-[42%]">
          <div>
            <p className="text-white font-black text-[13px] md:text-[15px] leading-tight" style={{ textShadow: '0 2px 8px rgba(0,0,0,0.5)' }}>
              Proteins
            </p>
            <p className="text-[10px] mt-0.5 leading-snug line-clamp-1" style={{ color: 'rgba(254,243,199,0.9)' }}>
              Chicken · Mutton · Fish
            </p>
          </div>
          <span className="self-start mt-1 font-black text-[10.5px] px-3 py-1 rounded-lg flex items-center gap-1 shadow-lg"
            style={{ background: 'linear-gradient(135deg, #f59e0b, #fbbf24)', color: '#3b0d02' }}>
            Order <FiArrowRight size={11} />
          </span>
        </div>
      </div>
    </Link>
  );
}

// ══════════════════════════════════════════════════════════════
// PROMO BANNERS ROW — places ComboBanner, ExpressBanner, and
// FruitBasketBanner side by side, each taking an equal share of the row.
// Any banner whose vertical is toggled off by its Super Admin is hidden
// entirely, and the remaining enabled banners expand to fill the freed
// space instead of leaving blank gaps.
// ══════════════════════════════════════════════════════════════
function PromoBannersRow() {
  const [comboOn,   setComboOn]   = useState(null); // null = still loading
  const [fbOn,      setFbOn]      = useState(null);

  // Eptomart Express now sits next to Koyambedu Wholesale at the top (see ShopBySource);
  // /koyambedu/choose still works for older links.
  const comboCls   = comboOn === false ? 'hidden' : 'w-full';
  const [protOn, setProtOn] = useState(null);
  const pairHidden = fbOn === false && protOn === false;

  return (
    <div className="flex flex-col gap-2">
      <div className={comboCls}><ComboBanner onReady={setComboOn} /></div>
      {/* One row: Proteins first, then Fruit Baskets & Hampers, half each.
          If either vertical is switched off the other takes the full row. */}
      <div className={pairHidden ? 'hidden' : 'flex items-stretch gap-2'}>
        <div className={protOn === false ? 'hidden' : 'flex-1 min-w-0 min-h-[124px]'}><ProteinsBanner onReady={setProtOn} /></div>
        <div className={fbOn === false ? 'hidden' : 'flex-1 min-w-0 min-h-[124px]'}><FruitBasketBanner onReady={setFbOn} /></div>
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════
// TRUST STRIP — horizontal scroll on mobile
// ══════════════════════════════════════════════════════════════
const TRUST_ITEMS = [
  { Icon: FiTruck,       color: 'var(--brand,#f4941c)', label: 'Direct Sourcing' },
  { Icon: FiCheckCircle, color: 'var(--brand-2,#16a34a)', label: 'Fresh Quality' },
  { Icon: FiShield,      color: '#3b82f6', label: 'Verified Sellers' },
  { Icon: FiTag,         color: '#9333ea', label: 'Secure Payments' },
  { Icon: FiRefreshCw,   color: '#0d9488', label: 'Reliable Delivery' },
];

function TrustStrip() {
  return (
    <div className="px-4">
      <div className="flex gap-2 overflow-x-auto scrollbar-hide pb-1">
        {TRUST_ITEMS.map(b => (
          <div key={b.label}
            className="flex-shrink-0 flex items-center gap-1.5 bg-white border border-gray-100 rounded-xl px-3 py-1.5"
            style={{ boxShadow: '0 1px 6px rgba(0,0,0,0.05)' }}>
            <b.Icon size={14} style={{ color: b.color }} />
            <span className="text-xs font-semibold text-gray-600 whitespace-nowrap">{b.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════
// PROMO BANNERS — promotional, not generic branding
// Auto-rotates every 4 seconds
// ══════════════════════════════════════════════════════════════
const PROMOS = [
  {
    bg:   'linear-gradient(130deg, #065f46 0%, var(--brand-2,#16a34a) 60%, #4ade80 100%)',
    glow: 'rgba(74,222,128,0.4)',
    Icon: FiTruck,
    tag: '🚚 Limited Time',
    title: 'Free Delivery Above ₹999',
    sub: 'On all orders across Eptomart',
    to: '/shop', cta: 'Shop Now',
  },
  {
    bg:   'linear-gradient(130deg, #064e3b 0%, #059669 60%, #34d399 100%)',
    glow: 'rgba(52,211,153,0.4)',
    Icon: FaCarrot,
    tag: '🌿 Just Arrived',
    title: 'Fresh Koyambedu Arrivals',
    sub: 'Veggies & fruits from today\'s market',
    to: '/koyambedu/choose', cta: 'Order Now',
  },
  {
    bg:   'linear-gradient(130deg, #7c2d12 0%, #c2410c 60%, #f97316 100%)',
    glow: 'rgba(249,115,22,0.4)',
    Icon: FaLemon,
    tag: '🥒 New Launch',
    title: 'New Pickle Collection',
    sub: 'Traditional Tamil pickles & chutneys',
    to: '/shop/pickles-condiments', cta: 'Explore',
  },
  {
    bg:   'linear-gradient(130deg, #f97316 0%, #ef4444 60%, #dc2626 100%)',
    glow: 'rgba(239,68,68,0.45)',
    Icon: FiZap,
    tag: '⚡ This Week',
    title: 'Weekly Specials',
    sub: 'Up to 40% off on selected items',
    to: '/shop?sort=-discount', cta: 'Grab Deals',
  },
  {
    bg:   'linear-gradient(130deg, #1d4ed8 0%, #4f46e5 60%, #7c3aed 100%)',
    glow: 'rgba(129,140,248,0.45)',
    Icon: FiStar,
    tag: '🌸 Season Special',
    title: 'Seasonal Offers',
    sub: 'Fresh seasonal produce at best prices',
    to: '/shop', cta: 'Explore',
  },
];

function PromoBanner() {
  const [active, setActive] = useState(0);
  const timer = useRef(null);
  const restart = () => {
    clearInterval(timer.current);
    timer.current = setInterval(() => setActive(a => (a + 1) % PROMOS.length), 4000);
  };
  useEffect(() => { restart(); return () => clearInterval(timer.current); }, []);
  const p = PROMOS[active];

  return (
    <div className="px-4">
      <Link
        to={p.to}
        className="relative flex items-center gap-3 rounded-2xl px-4 py-3 overflow-hidden active:scale-[0.97] transition-transform duration-150"
        style={{ background: p.bg, boxShadow: `0 4px 18px ${p.glow}` }}
      >
        <div className="absolute inset-0 pointer-events-none"
          style={{ background: 'linear-gradient(135deg, rgba(255,255,255,0.15) 0%, transparent 55%)' }} />

        {/* Icon badge */}
        <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 relative z-10"
          style={{ background: 'rgba(255,255,255,0.20)', backdropFilter: 'blur(6px)' }}>
          <p.Icon size={16} className="text-white" />
        </div>

        {/* Text */}
        <div key={active} className="flex-1 min-w-0 relative z-10">
          <p className="text-white/70 text-[10px] font-semibold mb-0.5">{p.tag}</p>
          <p className="text-white font-black text-[15px] leading-tight truncate tracking-tight">{p.title}</p>
          <p className="text-[10px] font-medium mt-0.5 truncate" style={{ color: 'rgba(255,255,255,0.68)' }}>{p.sub}</p>
        </div>

        {/* CTA + dots */}
        <div className="flex flex-col items-end gap-1.5 shrink-0 relative z-10">
          <span className="bg-white text-[11px] font-black px-3 py-1.5 rounded-xl inline-flex items-center gap-1 shadow"
            style={{ color: '#111827' }}>
            {p.cta} <FiArrowRight size={10} />
          </span>
          <div className="flex gap-1">
            {PROMOS.map((_, i) => (
              <button key={i} onClick={e => { e.preventDefault(); setActive(i); restart(); }}
                className={`h-1 rounded-full transition-all duration-300 ${i === active ? 'w-4 bg-white' : 'w-1 bg-white/35'}`} />
            ))}
          </div>
        </div>
      </Link>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════
// CATEGORY STRIP — consistent circles, identical sizing
// ══════════════════════════════════════════════════════════════
const EPTOMART_CATS = [
  { name: 'Grocery & Staples',    short: 'Grocery',    slug: 'grocery-staples',    Icon: FaShoppingBasket, color: '#3b82f6', img: '/categories/grocery.jpg' },
  { name: 'Masalas & Spices',     short: 'Masalas',    slug: 'masalas-spices',     Icon: FaPepperHot,      color: '#ef4444', img: '/categories/masalas.jpg' },
  { name: 'Snacks & Namkeen',     short: 'Snacks',     slug: 'snacks-namkeen',     Icon: FaCookieBite,     color: '#ec4899', img: '/categories/snacks.jpg' },
  { name: 'Dry Fruits & Nuts',    short: 'Dry Fruits', slug: 'dry-fruits-nuts',    Icon: FaSeedling,       color: '#92400e', img: '/categories/dryfruits.jpg' },
  { name: 'Oils & Ghee',          short: 'Oils',       slug: 'oils-ghee',          Icon: FaWineBottle,     color: '#d97706', img: '/categories/oils.jpg' },
  { name: 'Pickles & Condiments', short: 'Pickles',    slug: 'pickles-condiments', Icon: FaLemon,          color: 'var(--brand-2,#16a34a)', img: '/categories/pickles.jpg' },
  { name: 'Bakery & Dairy',       short: 'Bakery',     slug: 'bakery-dairy',       Icon: FaBreadSlice,     color: '#f59e0b', img: '/categories/bakery.jpg' },
  { name: 'Health & Organic',     short: 'Organic',    slug: 'health-organic',     Icon: FaLeaf,           color: '#059669', img: '/categories/organic.jpg' },
];

// Unified circle size — 56px circles, identical border, shadow, padding, font
function MobileCategoryStrip() {
  const { pathname } = useLocation();

  const cats = [
    { key: 'all', label: 'All', img: null, Icon: FiGrid, color: 'var(--brand,#f4941c)', to: '/shop' },
    ...EPTOMART_CATS.map(c => ({ key: c.slug, label: c.short, img: c.img, Icon: c.Icon, color: c.color, to: `/shop/${c.slug}` })),
  ];

  return (
    <div className="bg-white border-b border-gray-100">
      <div className="flex overflow-x-auto scrollbar-hide px-3 py-2 gap-0">
        {cats.map(c => {
          const isActive = pathname === c.to || pathname.startsWith(c.to + '/');
          return (
            <Link key={c.key} to={c.to}
              className="flex-shrink-0 flex flex-col items-center w-[68px] active:scale-90 transition-transform duration-150 relative pb-1.5">
              {/* Standardised circle — identical size & shadow across all items */}
              <div
                className="w-[56px] h-[56px] rounded-full overflow-hidden mb-1.5 relative flex-shrink-0"
                style={{
                  border: isActive ? `2.5px solid ${c.color}` : '2px solid #f0f0f0',
                  boxShadow: isActive ? `0 0 0 3px ${c.color}22, 0 2px 8px rgba(0,0,0,0.08)` : '0 1px 4px rgba(0,0,0,0.06)',
                  background: '#fafafa',
                }}
              >
                {c.img ? (
                  <img src={imgThumb(c.img)} alt={c.label} className="w-full h-full object-cover" loading="lazy" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center"
                    style={{ background: `linear-gradient(145deg, ${c.color}cc, ${c.color})` }}>
                    <c.Icon size={22} style={{ color: '#fff', filter: 'drop-shadow(0 1px 3px rgba(0,0,0,0.25))' }} />
                  </div>
                )}
              </div>
              {/* Label — identical font weight + size for all */}
              <span
                className="text-[10px] font-semibold text-center leading-tight w-full"
                style={{
                  color: isActive ? c.color : '#374151',
                  display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden',
                }}>
                {c.label}
              </span>
              {isActive && (
                <div className="absolute bottom-0 left-1/2 -translate-x-1/2 h-[3px] w-8 rounded-full" style={{ background: c.color }} />
              )}
            </Link>
          );
        })}
      </div>
    </div>
  );
}

// ── Desktop Category Grid (8 cols) ─────────────────────────────
function DesktopCategoryStrip() {
  return (
    <div className="mb-4">
      <div className="flex items-center justify-between mb-2.5">
        <h2 className="text-lg font-extrabold text-gray-900">Shop by Category</h2>
        <Link to="/categories" className="text-sm font-bold text-orange-500 flex items-center gap-1 hover:gap-2 transition-all">
          All categories <FiChevronRight size={14} />
        </Link>
      </div>
      <div className="grid grid-cols-8 gap-3">
        {EPTOMART_CATS.map(cat => (
          <Link key={cat.slug} to={`/shop/${cat.slug}`}
            className="relative flex flex-col items-center gap-2 rounded-2xl pt-4 pb-3 px-2 overflow-hidden active:scale-95 transition-all group text-center hover:shadow-lg hover:-translate-y-0.5"
            style={{ background: `linear-gradient(145deg, ${cat.color}12 0%, ${cat.color}06 100%)`, border: `1.5px solid ${cat.color}20` }}>
            <div className="relative w-14 h-14 rounded-2xl flex items-center justify-center transition-transform group-hover:scale-110 flex-shrink-0 shadow-sm"
              style={{ background: `${cat.color}1c` }}>
              <cat.Icon size={24} style={{ color: cat.color }} />
            </div>
            <p className="text-[11px] font-extrabold leading-snug line-clamp-2" style={{ color: cat.color }}>{cat.name}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════
// CONTINUE SHOPPING — recently viewed categories/products
// Shown only when user has history
// ══════════════════════════════════════════════════════════════
function ContinueShopping() {
  const [items, setItems] = useState([]);
  useEffect(() => { setItems(loadRecentlyViewed()); }, []);
  if (items.length < 2) return null;

  return (
    <section className="pt-1 pb-3">
      <SectionHeader Icon={FiRefreshCw} iconColor="#3b82f6" dotColor="bg-blue-500" title="Continue Shopping" />
      <div className="flex gap-2.5 px-4 overflow-x-auto scrollbar-hide">
        {items.slice(0, 8).map(p => {
          const img  = p.images?.find(i => i.isDefault)?.url || p.images?.[0]?.url || '';
          const disc = p.discountPrice && p.discountPrice < p.price ? p.discountPrice : null;
          return (
            <Link key={p._id} to={`/product/${p.slug || p._id}`}
              className="flex-shrink-0 flex flex-col items-center gap-1 active:scale-95 transition-transform"
              style={{ width: 76 }}>
              <div className="w-[64px] h-[64px] rounded-2xl overflow-hidden bg-gray-100 border border-gray-100"
                style={{ boxShadow: '0 1px 6px rgba(0,0,0,0.07)' }}>
                {img
                  ? <img src={imgThumb(img)} alt={p.name} className="w-full h-full object-cover" loading="lazy" />
                  : <div className="w-full h-full flex items-center justify-center"><FiPackage size={24} className="text-gray-300" /></div>}
              </div>
              <p className="text-[10px] font-semibold text-gray-700 text-center leading-tight line-clamp-2">{p.name}</p>
              <p className="text-[10px] font-extrabold text-orange-500">₹{(disc || p.price || 0).toLocaleString('en-IN')}</p>
            </Link>
          );
        })}
      </div>
    </section>
  );
}

// ══════════════════════════════════════════════════════════════
// RECENTLY VIEWED — products user opened before
// ══════════════════════════════════════════════════════════════
function RecentlyViewed() {
  const [items, setItems] = useState([]);
  useEffect(() => { setItems(loadRecentlyViewed()); }, []);
  if (items.length < 2) return null;

  return (
    <section className="pt-2 pb-2">
      <SectionHeader Icon={FiEye} iconColor="#8b5cf6" dotColor="bg-purple-500" title="Recently Viewed" />
      <ProductCarouselTrack products={items.slice(0, 8)} accent="#8b5cf6" />
    </section>
  );
}

// ══════════════════════════════════════════════════════════════
// MOBILE HERO — compact branded banner
// ══════════════════════════════════════════════════════════════
function MobileHero() {
  const { user } = useAuth();
  const h = new Date().getHours();
  const greeting = h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  const rawFirst = user?.name?.split(' ')[0];
  // Don't greet with the brand name if test/fallback account
  const first = rawFirst && rawFirst.toLowerCase() !== 'eptomart' ? rawFirst : null;
  return (
    <div className="px-4 pt-2 pb-0">
      <Link to="/shop"
        className="relative rounded-2xl overflow-hidden block active:scale-[0.99] transition-transform"
        style={{
          background: 'radial-gradient(ellipse 120% 140% at 100% 0%, #1b4a7a 0%, #123660 38%, var(--nav-bg,#0B1729) 100%)',
          border: '1px solid rgba(255,255,255,0.06)',
        }}
      >
        <div className="absolute pointer-events-none" style={{ width: 160, height: 160, borderRadius: '50%', top: -70, right: -40, background: 'radial-gradient(circle, rgb(var(--c-primary-500,244 148 28) / 0.22) 0%, transparent 65%)' }} />
        <div className="relative z-10 px-4 py-3 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="font-semibold" style={{ color: 'rgba(255,255,255,0.50)', fontSize: 10.5 }}>
              {greeting}{first ? `, ${first}` : ' 👋'}
            </p>
            <p className="text-white font-extrabold leading-tight tracking-tight" style={{ fontSize: 17 }}>
              Fresh groceries, <span style={{ color: 'var(--brand,#f4941c)' }}>delivered fast</span>
            </p>
            <p style={{ color: 'rgba(255,255,255,0.45)', fontSize: 10 }} className="mt-0.5 font-medium flex items-center gap-1.5 truncate">
              <FiTruck size={10} style={{ color: '#6DB651' }} className="flex-shrink-0" />
              Free delivery above ₹999 · Verified sellers
            </p>
          </div>
          <span className="flex-shrink-0 text-white text-[10px] font-bold pl-3 pr-2.5 py-1.5 rounded-xl whitespace-nowrap inline-flex items-center gap-1"
            style={{ background: 'linear-gradient(135deg,#ff9d30,var(--brand,#f4941c))', boxShadow: '0 4px 14px rgb(var(--c-primary-500,244 148 28) / 0.35)' }}>
            Shop now <FiArrowRight size={11} />
          </span>
        </div>
      </Link>
    </div>
  );
}

// ── Desktop Hero ───────────────────────────────────────────────
const HERO_SLIDES = [
  {
    gradient: 'linear-gradient(135deg, #f97316 0%, #ef4444 55%, #dc2626 100%)',
    tag: 'Hot Deals This Week',
    title: 'Shop Fresh,\nSave Big!',
    sub: 'Groceries · Masalas · Organic Foods',
    cta: 'Shop Now', to: '/shop',
  },
  {
    gradient: 'linear-gradient(135deg, #15803d 0%, var(--brand-2,#16a34a) 55%, #4ade80 100%)',
    tag: 'Market Fresh · Direct Delivery',
    title: 'Koyambedu\nDaily Fresh',
    sub: 'Vegetables · Fruits · Flowers · Temple',
    cta: 'Order Now', to: '/koyambedu/choose',
  },
  // Farmer Fresh / Proteins slides — HIDDEN FOR NOW per request. Left here,
  // commented out, so they can be restored exactly as-is at launch.
  // {
  //   gradient: 'linear-gradient(135deg, #0f766e 0%, #0d9488 55%, #2dd4bf 100%)',
  //   tag: 'Farm-to-Door · No Middlemen',
  //   title: 'Farmer Fresh\nஉழவர் சந்தை',
  //   sub: 'Farm direct · Pure & Natural · Tamil Nadu',
  //   cta: 'Explore', to: '/uzhavar',
  // },
  // {
  //   gradient: 'linear-gradient(135deg, #1a0a00 0%, #7c2d12 40%, #c2410c 75%, #f97316 100%)',
  //   tag: 'Hyperlocal · GPS-Based · Fresh Daily',
  //   title: 'EptoFresh\nProteins',
  //   sub: 'Chicken · Mutton · Fish · Seafood',
  //   cta: 'Order Now', to: '/eptofresh',
  // },
];

function DesktopHero() {
  const [active, setActive] = useState(0);
  const timerRef = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    timerRef.current = setInterval(() => setActive(a => (a + 1) % HERO_SLIDES.length), 5000);
    return () => clearInterval(timerRef.current);
  }, []);

  const s = HERO_SLIDES[active];
  return (
    <div className="relative overflow-hidden rounded-3xl mb-4" style={{ background: s.gradient, minHeight: 250 }}>
      <div className="absolute -right-20 -top-20 w-80 h-80 rounded-full bg-white/10" />
      <div className="absolute -left-10 -bottom-16 w-56 h-56 rounded-full bg-black/10" />
      <div className="relative z-10 flex items-stretch min-h-[250px]">
        <div key={active} className="flex flex-col justify-center pl-9 pr-6 py-6 w-[42%]">
          <span className="inline-block bg-white/25 backdrop-blur-sm text-white text-xs font-bold px-3 py-1.5 rounded-full w-fit mb-3 border border-white/30">{s.tag}</span>
          <h1 className="text-[34px] font-black text-white leading-tight whitespace-pre-line drop-shadow-sm">{s.title}</h1>
          <p className="text-white/75 text-sm mt-2 font-medium">{s.sub}</p>
          <button onClick={() => navigate(s.to)}
            className="mt-4 inline-flex items-center gap-2 bg-white font-black text-sm px-6 py-2.5 rounded-2xl w-fit hover:shadow-xl hover:scale-105 transition-all active:scale-95"
            style={{ color: 'var(--brand,#f4941c)' }}>
            {s.cta} <FiArrowRight size={15} />
          </button>
        </div>
        <div className="flex-1 flex items-center justify-end pr-8 pl-4 py-8 gap-3 overflow-hidden">
          {EPTOMART_CATS.slice(0, 5).map((cat) => (
            <Link key={cat.slug} to={`/shop/${cat.slug}`}
              className="flex-shrink-0 flex flex-col items-center bg-white/95 backdrop-blur-sm rounded-2xl px-4 pt-4 pb-3.5 w-[108px] hover:scale-105 hover:shadow-xl transition-all active:scale-95 group">
              <div className="w-14 h-14 rounded-2xl flex items-center justify-center mb-2 transition-transform group-hover:scale-110" style={{ background: `${cat.color}16` }}>
                <cat.Icon size={24} style={{ color: cat.color }} />
              </div>
              <p className="text-[11px] font-bold text-gray-800 text-center leading-tight line-clamp-2">{cat.name}</p>
            </Link>
          ))}
        </div>
      </div>
      <div className="absolute bottom-4 left-10 flex gap-1.5 z-20">
        {HERO_SLIDES.map((_, i) => (
          <button key={i}
            onClick={() => { setActive(i); clearInterval(timerRef.current); timerRef.current = setInterval(() => setActive(a => (a + 1) % HERO_SLIDES.length), 5000); }}
            className={`h-1.5 rounded-full transition-all ${i === active ? 'w-6 bg-white' : 'w-1.5 bg-white/50'}`} />
        ))}
      </div>
    </div>
  );
}

// ── Desktop 5-col Promo Banners ────────────────────────────────
function DesktopPromoGrid({ onScrollTo }) {
  const navigate = useNavigate();
  const banners = [
    { gradient: 'linear-gradient(135deg,#14532d,var(--brand-2,#16a34a),#4ade80)', tag: 'MARKET FRESH',  Icon: FaCarrot,        title: 'Koyambedu Daily',    sub: 'Fresh Veggies · Fruits · Flowers', cta: 'Order Now', action: () => navigate('/koyambedu/choose') },
    // Farmer Fresh / Proteins tiles — HIDDEN FOR NOW per request. Left here,
    // commented out, so they can be restored exactly as-is at launch.
    // { gradient: 'linear-gradient(135deg,#134e4a,#0f766e,#2dd4bf)', tag: 'FARM DIRECT',  Icon: FaTractor,        title: 'Farmer Fresh',       sub: 'உழவர் சந்தை · No middlemen',     cta: 'Explore',   action: () => navigate('/uzhavar') },
    // { gradient: 'linear-gradient(135deg,#1a0a00,#7c2d12,#f97316)', tag: 'GPS · NEARBY', Icon: FaDrumstickBite,  title: 'Proteins',           sub: 'Chicken · Mutton · Fish · Seafood', cta: 'Order Now', action: () => navigate('/eptofresh') },
    { gradient: 'linear-gradient(135deg,#0b3d2e,#0f5132,#b45309)', tag: 'SMALL ORDER OK', Icon: FiPackage,      title: 'Small Orders',       sub: 'Discounted delivery on light orders', cta: 'Shop Now', action: () => navigate('/koyambedu') },
    { gradient: 'linear-gradient(135deg,#7f1d1d,#dc2626,#fb923c)', tag: 'ENDS SOON',   Icon: FiZap,             title: 'Flash Deals',        sub: 'Up to 60% off · Today only',       cta: 'Grab Now',  action: () => onScrollTo('section-flash') },
    { gradient: 'linear-gradient(135deg,#312e81,#4f46e5,#818cf8)', tag: 'HANDPICKED',  Icon: FiStar,            title: 'Featured Products',  sub: 'Curated · Premium Quality',         cta: 'Shop Now',  action: () => onScrollTo('section-featured') },
  ];
  return (
    <div className="grid grid-cols-4 gap-3 mb-4">
      {banners.map(b => (
        <button key={b.title} onClick={b.action}
          className="relative flex flex-col justify-between rounded-2xl p-4 overflow-hidden text-left active:scale-95 transition-all hover:shadow-lg hover:-translate-y-0.5 group"
          style={{ background: b.gradient, minHeight: 116 }}>
          <b.Icon className="absolute -bottom-3 -right-3 select-none pointer-events-none transition-transform group-hover:scale-110"
            size={64} style={{ color: 'rgba(255,255,255,0.13)' }} />
          <div className="relative z-10">
            <span className="bg-white/25 text-white text-[9px] font-black px-2 py-0.5 rounded-full tracking-wide">{b.tag}</span>
            <p className="text-white font-black text-base mt-2 leading-tight">{b.title}</p>
            <p className="text-white/70 text-[11px] mt-0.5">{b.sub}</p>
          </div>
          <span className="relative z-10 inline-flex items-center gap-1 text-white text-xs font-bold mt-3 group-hover:gap-2 transition-all">
            {b.cta} <FiArrowRight size={11} />
          </span>
        </button>
      ))}
    </div>
  );
}

// ── Mobile Search Bar (unchanged) ──────────────────────────────
function MobileSearchBar() {
  const navigate  = useNavigate();
  const { user }  = useAuth();
  const [query,       setQuery]       = useState('');
  const [kbdResults,  setKbdResults]  = useState([]);
  const [eptResults,  setEptResults]  = useState([]);
  const [open,        setOpen]        = useState(false);
  const [loading,     setLoading]     = useState(false);
  const [listening,   setListening]   = useState(false);
  const inputRef = useRef(null);
  const wrapRef  = useRef(null);
  const debounce = useRef(null);

  const totalResults = kbdResults.length + eptResults.length;

  useEffect(() => {
    clearTimeout(debounce.current);
    if (!query.trim() || query.trim().length < searchMin(query.trim())) { setKbdResults([]); setEptResults([]); setOpen(false); return; }
    debounce.current = setTimeout(async () => {
      setLoading(true);
      try {
        // Single unified, ecosystem-wide search call — near-match/typo-tolerant,
        // spans the main Eptomart marketplace + Koyambedu Daily (see GET /api/search).
        const { data } = await api.get(`/search?q=${encodeURIComponent(query)}&limit=10`);
        const all = data.results || [];
        const kbd = all.filter(r => r.vertical === 'koyambedu').slice(0, 5);
        let ept = all.filter(r => r.vertical !== 'koyambedu').slice(0, 5);   // Express (all stores) + marketplace
        if (!kbd.length && !ept.length) ept = (data.suggestions || []).slice(0, 5);   // nothing exact → similar items
        setKbdResults(kbd);
        setEptResults(ept);
        setOpen(kbd.length > 0 || ept.length > 0 || query.trim().length >= searchMin(query.trim()));
      } catch { setKbdResults([]); setEptResults([]); }
      finally { setLoading(false); }
    }, 160);
  }, [query]);

  useEffect(() => {
    const h = (e) => { if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, []);

  const submit = async (q, destination) => {
    const v = (q || query).trim();
    if (!v) return;
    setOpen(false);
    // Navigate to whichever store has results; default to Koyambedu (primary vertical)
    // One results page for everything: Express stores, Koyambedu Daily and the marketplace (+ similar items)
    navigate(`/search?q=${encodeURIComponent(v)}`);
    if (v.length < 3 && !/[^\x00-\x7F]/.test(v)) return;

    // Re-check with a fresh, authoritative search for the exact submitted query
    // before notifying the team. Do NOT rely on kbdResults/eptResults state —
    // that comes from a 280ms-debounced background search that may not have
    // finished for `v` yet if the user typed fast and submitted immediately.
    // Trusting stale state here was firing false "not found" emails for
    // products (e.g. "onion") that do exist but hadn't finished loading yet.
    try {
      const res = await api.get(`/search?q=${encodeURIComponent(v)}&limit=1`);
      const count = (res.data.results || []).length;
      // Only notify if the request actually completed and found nothing at
      // all (not even a fuzzy near-match) — a failed request is treated as
      // "unknown", not "not found", so a network blip doesn't also trigger
      // a false email.
      if (count === 0) {
        await api.post('/settings/product-inquiry', { query: v, name: user?.name || '', email: user?.email || '', phone: user?.phone || '' });
        toast.success(`We've noted your search for "${v}" — we'll source it soon! 🙌`, { duration: 4500, icon: '📬' });
      }
    } catch {}
  };

  const startVoice = () => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { toast.error('Voice search not supported'); return; }
    const rec = new SR();
    rec.lang = 'en-IN'; rec.interimResults = false;
    rec.onstart = () => setListening(true); rec.onend = () => setListening(false); rec.onerror = () => setListening(false);
    rec.onresult = (e) => { const t = e.results[0][0].transcript; setQuery(t); submit(t); };
    rec.start();
  };

  return (
    <div ref={wrapRef} className="md:hidden sticky top-0 z-40 px-4 pt-3 pb-2 relative"
      style={{ background: 'rgba(245,245,247,0.9)', backdropFilter: 'blur(20px)', WebkitBackdropFilter: 'blur(20px)' }}>
      <form onSubmit={e => { e.preventDefault(); submit(); }}
        className="flex items-center gap-2 bg-white rounded-2xl px-4 py-2.5 shadow-sm border border-gray-200/80">
        <FiSearch className="text-gray-400 flex-shrink-0" size={16} />
        <input ref={inputRef} id="mobile-search-input" type="text" value={query}
          onChange={e => setQuery(e.target.value)} onFocus={() => totalResults > 0 && setOpen(true)}
          placeholder="Search vegetables, products, brands…"
          className="flex-1 text-sm text-gray-700 placeholder-gray-400 bg-transparent outline-none font-medium" />
        {query
          ? <button type="button" onClick={() => { setQuery(''); setKbdResults([]); setEptResults([]); setOpen(false); }} className="flex-shrink-0 text-gray-300 hover:text-gray-500"><FiX size={16} /></button>
          : <button type="button" onClick={startVoice} className={`flex-shrink-0 p-1 rounded-lg transition-all ${listening ? 'text-red-500 animate-pulse' : 'text-orange-400 hover:text-orange-600'}`}><FiMic size={17} /></button>
        }
      </form>
      {open && (
        <div className="absolute left-4 right-4 top-full mt-1 bg-white rounded-2xl shadow-2xl border border-gray-100 overflow-hidden z-50">
          {loading
            ? <div className="px-4 py-3 text-xs text-gray-400 flex items-center gap-2"><span className="w-3 h-3 border-2 border-orange-400 border-t-transparent rounded-full animate-spin" />Searching…</div>
            : totalResults > 0
              ? <>
                  {/* Koyambedu Daily results */}
                  {kbdResults.length > 0 && (
                    <>
                      <div className="px-4 py-1.5 bg-green-50 border-b border-green-100">
                        <p className="text-[10px] font-bold text-green-700">🥬 Koyambedu Daily</p>
                      </div>
                      {kbdResults.map(p => (
                        <button key={p._id} onClick={() => { setOpen(false); navigate(p.link); }}
                          className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-green-50 transition-colors text-left group">
                          <div className="w-9 h-9 rounded-xl overflow-hidden bg-green-50 flex-shrink-0">
                            {p.image ? <img src={imgThumb(p.image)} alt="" className="w-full h-full object-cover" /> : <div className="w-full h-full flex items-center justify-center text-green-200">🌿</div>}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-xs font-semibold text-gray-800 line-clamp-1 group-hover:text-green-700">{p.name}</p>
                            <p className="text-[10px] text-gray-500">Koyambedu Daily</p>
                          </div>
                          {p.price ? <span className="text-xs font-bold text-green-600 flex-shrink-0">₹{p.price}</span> : null}
                        </button>
                      ))}
                      <button onClick={() => submit(query, 'koyambedu')} className="w-full px-4 py-2 text-xs font-bold text-green-600 border-b border-gray-100 hover:bg-green-50 transition-colors text-left flex items-center gap-2">
                        <FiSearch size={12} /> See all results for "{query}"
                      </button>
                    </>
                  )}
                  {/* Eptomart results */}
                  {eptResults.length > 0 && (
                    <>
                      <div className="px-4 py-1.5 bg-orange-50 border-b border-orange-100">
                        <p className="text-[10px] font-bold text-orange-600">🛒 Eptomart Express &amp; Marketplace</p>
                      </div>
                      {eptResults.map(p => (
                        <button key={p._id} onClick={() => { setOpen(false); navigate(p.link); }}
                          className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-orange-50 transition-colors text-left group">
                          <div className="w-9 h-9 rounded-xl overflow-hidden bg-gray-100 flex-shrink-0">
                            {p.image ? <img src={imgThumb(p.image)} alt="" className="w-full h-full object-cover" /> : <div className="w-full h-full flex items-center justify-center"><FiPackage size={18} className="text-gray-400" /></div>}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-xs font-semibold text-gray-800 line-clamp-1 group-hover:text-orange-600">{p.name}</p>
                          </div>
                          <span className="text-xs font-bold text-orange-500 flex-shrink-0">₹{p.price?.toLocaleString('en-IN')}</span>
                        </button>
                      ))}
                      <button onClick={() => submit(query, 'eptomart')} className="w-full px-4 py-2.5 text-xs font-bold text-orange-500 border-t border-gray-100 hover:bg-orange-50 transition-colors text-left flex items-center gap-2">
                        <FiSearch size={12} /> See all results &amp; stores for "{query}"
                      </button>
                    </>
                  )}
                </>
              : query.trim().length >= searchMin(query.trim())
                ? <div className="px-4 py-4 text-center">
                    <p className="text-sm font-semibold text-gray-700 mb-0.5">No results for "{query}"</p>
                    <p className="text-xs text-gray-600 mb-3">We don't have it yet — but we can source it!</p>
                    <button onClick={() => submit(query)} className="bg-orange-500 text-white text-xs font-bold px-4 py-2 rounded-xl hover:bg-orange-600 transition-colors inline-flex items-center gap-1.5"><FiSearch size={12} /> Notify Team & Search</button>
                  </div>
                : null
          }
        </div>
      )}
    </div>
  );
}

// ══════════════════════════════════════════════════════════════
// GENERIC SUB-APP SPOTLIGHT
// Used for Koyambedu Daily, Farmer Fresh, Proteins
// ══════════════════════════════════════════════════════════════

// Scrolling tape — shared by all verticals, colour-configurable
function SpotlightTape({ items, bg }) {
  const doubled = [...items, ...items];
  return (
    <div className="overflow-hidden my-2" style={{ background: bg }}>
      <div style={{ display: 'flex', gap: 28, whiteSpace: 'nowrap', width: 'max-content', padding: '8px 0', animation: 'spotTape 26s linear infinite' }}>
        {doubled.map((c, i) => (
          <span key={i} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: '#fff', fontSize: 11, fontWeight: 600 }}>
            <span style={{ fontSize: 13 }}>{c.emoji}</span>
            <span style={{ opacity: 0.92 }}>{c.text}</span>
            <span style={{ opacity: 0.25, marginLeft: 8 }}>✦</span>
          </span>
        ))}
      </div>
      <style>{`@keyframes spotTape { 0% { transform: translateX(0); } 100% { transform: translateX(-50%); } }`}</style>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════
// ANIMATION HOOK — IntersectionObserver-based in-view detection
// ══════════════════════════════════════════════════════════════
function useInView(threshold = 0.12, once = true) {
  const ref = useRef(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') { setInView(true); return; }
    const ob = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) { setInView(true); if (once) ob.disconnect(); }
    }, { threshold });
    ob.observe(el);
    return () => ob.disconnect();
  }, [threshold, once]);
  return [ref, inView];
}

// ══════════════════════════════════════════════════════════════
// KOYAMBEDU PRODUCT CARD — enhanced, animated, grade-aware
// ══════════════════════════════════════════════════════════════
function KbdProductCard({ product: p, index = 0, visible = true }) {
  const navigate = useNavigate();
  const img       = p.images?.[0]?.url || '';
  const href      = `/koyambedu/product/${p._id}`;
  const price     = p.lowestUnitPrice;
  const numGrades = p.gradesEnabled && p.grades?.length > 0 ? p.grades.length : 0;
  const catName   = p.category?.name || '';

  return (
    <div
      className="wow-card bg-white rounded-2xl border border-gray-100 overflow-hidden flex flex-col group"
      style={{
        boxShadow: '0 2px 10px rgba(0,0,0,0.07)',
        opacity:   visible ? 1 : 0,
        transform: visible ? 'translateY(0)' : 'translateY(20px)',
        transition: `opacity 0.45s cubic-bezier(0.16,1,0.3,1) ${index * 55}ms, transform 0.45s cubic-bezier(0.16,1,0.3,1) ${index * 55}ms, box-shadow 0.2s ease, border-color 0.2s ease`,
      }}
    >
      <Link to={href} className="img-frame relative bg-gray-50 block overflow-hidden" style={{ aspectRatio: '1/1' }}>
        {img ? (
          <img src={imgCard(img)} alt={p.name} loading="lazy"
            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.08]" />
        ) : (
          <div className="w-full h-full flex items-center justify-center" style={{ background: '#f0fdf4' }}>
            <FaLeaf size={30} style={{ color: '#a7f3d0' }} />
          </div>
        )}
        {catName && (
          <div className="absolute top-1.5 left-1.5 text-white font-black rounded-md px-1.5 py-0.5"
            style={{ background: '#059669', fontSize: 8, boxShadow: '0 2px 6px rgba(5,150,105,0.45)' }}>
            {catName}
          </div>
        )}
        {numGrades > 1 && (
          <div className="absolute top-1.5 right-1.5 bg-white text-emerald-700 font-bold rounded-md px-1.5 py-0.5 border border-emerald-100"
            style={{ fontSize: 8 }}>
            {numGrades} grades
          </div>
        )}
        <div className="absolute inset-x-0 bottom-0 h-8 pointer-events-none"
          style={{ background: 'linear-gradient(to top,rgba(0,0,0,0.10),transparent)' }} />
      </Link>

      <div className="p-2.5 flex flex-col gap-0.5 flex-1">
        <Link to={href}>
          <p className="text-[11px] font-bold text-gray-800 line-clamp-2 leading-snug">{p.name}</p>
        </Link>
        <div className="flex items-end justify-between mt-auto pt-1">
          <div>
            {price ? (
              <>
                <p className="text-[8px] text-gray-400 font-semibold leading-none mb-0.5">From</p>
                <span className="price-pop text-[12px] font-extrabold text-gray-900">
                  ₹{price.toLocaleString('en-IN')}
                </span>
                <span className="text-[9px] text-gray-500 ml-0.5">/{p.unit || 'unit'}</span>
              </>
            ) : (
              <span className="text-[10px] text-gray-400">View price</span>
            )}
          </div>
          <button
            onClick={() => navigate(href)}
            className="tap-ripple w-[28px] h-[28px] rounded-full flex items-center justify-center text-white font-bold flex-shrink-0 active:scale-90 transition-transform"
            style={{ background: 'linear-gradient(135deg,#059669,#10b981)', boxShadow: '0 3px 8px rgba(5,150,105,0.40)', fontSize: 18, lineHeight: 1 }}
            aria-label="View product">+</button>
        </div>
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════
// KOYAMBEDU SHOWCASE — category-wise product display
// Primary product section shown immediately below Sub Apps
// ══════════════════════════════════════════════════════════════
const KBD_TAPE_DATA = {
  bg: 'linear-gradient(90deg,#064e3b 0%,#065f46 50%,#064e3b 100%)',
  items: [
    { emoji: '🏆', text: "Asia's Largest Produce Market" },
    { emoji: '🌿', text: '300+ Varieties Daily' },
    { emoji: '🤝', text: '2,000+ Verified Vendors' },
    { emoji: '📦', text: '1,000 Tonnes Traded Daily' },
    { emoji: '✅', text: 'Market-Fresh Guaranteed' },
  ],
};

/**
 * Pick a random sample from the lowest-priced products.
 * Sorts ascending by lowestUnitPrice/currentPrice, takes the cheapest 60%,
 * Fisher-Yates shuffles, then returns up to maxCount items.
 * Called once when data loads → stable random order for the page visit.
 */
function pickRandomLowest(products, maxCount = 8) {
  if (!products?.length) return [];
  const sorted = [...products].sort((a, b) => {
    const pa = (a.lowestUnitPrice > 0 ? a.lowestUnitPrice : null) ?? a.currentPrice ?? Infinity;
    const pb = (b.lowestUnitPrice > 0 ? b.lowestUnitPrice : null) ?? b.currentPrice ?? Infinity;
    return pa - pb;
  });
  const poolSize = Math.max(Math.min(6, sorted.length), Math.ceil(sorted.length * 0.6));
  const pool = sorted.slice(0, poolSize);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, maxCount);
}

function KoyambeduShowcase() {
  const [sections,       setSections]       = useState([]);
  const [flatProducts,   setFlatProducts]   = useState([]);
  const [loading,        setLoading]        = useState(true);
  const [activeCategory, setActiveCategory] = useState('all');
  const [sectionRef, inView] = useInView(0.05);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const r1 = await api.get('/koyambedu/products/by-category?limit=8');
        if (cancelled) return;
        const s = r1.data?.sections || [];
        setSections(s);
        if (s.length === 0) {
          const r2 = await api.get('/koyambedu/products/homepage?limit=20');
          if (!cancelled) setFlatProducts(r2.data?.products || []);
        }
      } catch {
        if (!cancelled) {
          try {
            const r2 = await api.get('/koyambedu/products/homepage?limit=20');
            if (!cancelled) setFlatProducts(r2.data?.products || []);
          } catch {}
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const categories = useMemo(() => [
    { key: 'all', name: 'All', icon: null },
    ...sections.map(s => ({ key: String(s.category._id), name: s.category.name, icon: s.category.icon || null })),
  ], [sections]);

  // Each section's products randomised from the cheapest subset — stable for the page visit.
  const randomizedSections = useMemo(() =>
    sections.map(s => ({ ...s, products: pickRandomLowest(s.products, 8) })),
  [sections]);

  // Flat fallback products randomised from cheapest subset.
  const randomizedFlatProducts = useMemo(() =>
    pickRandomLowest(flatProducts, 20),
  [flatProducts]);

  const displaySections = useMemo(() =>
    activeCategory === 'all'
      ? randomizedSections
      : randomizedSections.filter(s => String(s.category._id) === activeCategory),
  [randomizedSections, activeCategory]);

  const viewAllLink = activeCategory === 'all'
    ? '/koyambedu'
    : `/koyambedu/shop?category=${activeCategory}`;

  return (
    <section ref={sectionRef} className="pt-3 pb-0">
      {/* Header */}
      <div className="flex items-center justify-between mb-2 px-4">
        <div className="flex items-center gap-2">
          <span className="w-1 h-5 rounded-full flex-shrink-0 bg-emerald-500" />
          <span className="w-6 h-6 rounded-lg flex items-center justify-center flex-shrink-0"
            style={{ background: '#05966912' }}>
            <FaLeaf size={13} style={{ color: '#059669' }} />
          </span>
          <h2 className="text-sm md:text-lg font-extrabold text-gray-900 tracking-tight">
            Fresh from Koyambedu Daily
          </h2>
        </div>
        <Link to="/koyambedu"
          className="text-xs font-bold flex items-center gap-0.5 transition-all hover:gap-1.5"
          style={{ color: '#059669' }}>
          See all <FiChevronRight size={12} />
        </Link>
      </div>

      {/* Category filter chips — shown only when we have multiple categories */}
      {!loading && sections.length > 1 && (
        <div className="flex gap-1.5 px-4 mb-2.5 overflow-x-auto scrollbar-hide pb-0.5"
          style={{ WebkitOverflowScrolling: 'touch' }}>
          {categories.map(cat => (
            <button key={cat.key} onClick={() => setActiveCategory(cat.key)}
              className="flex-shrink-0 px-3 py-1 rounded-full text-[11px] font-bold whitespace-nowrap transition-all duration-200 active:scale-95"
              style={{
                background: activeCategory === cat.key ? 'linear-gradient(135deg,#059669,#10b981)' : 'rgba(255,255,255,0.92)',
                color:      activeCategory === cat.key ? '#fff' : '#374151',
                border:     activeCategory === cat.key ? 'none' : '1px solid #e5e7eb',
                boxShadow:  activeCategory === cat.key ? '0 2px 8px rgba(5,150,105,0.35)' : '0 1px 3px rgba(0,0,0,0.05)',
              }}>
              {cat.icon && <span className="mr-0.5">{cat.icon}</span>}
              {cat.name}
            </button>
          ))}
        </div>
      )}

      {/* Loading skeletons */}
      {loading ? (
        <>
          <div className="md:hidden flex gap-2 px-4 overflow-hidden">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="flex-shrink-0" style={{ width: 'calc(30% - 4px)' }}><SkeletonCard /></div>
            ))}
          </div>
          <div className="hidden md:grid md:grid-cols-5 gap-3 px-4">
            {[...Array(5)].map((_, i) => <SkeletonCard key={i} />)}
          </div>
        </>

      /* Category-wise product display */
      ) : sections.length > 0 ? (
        <div className="space-y-3">
          {displaySections.map(section => (
            <div key={String(section.category._id)}>
              {/* Category row label (only in "All" view) */}
              {activeCategory === 'all' && (
                <div className="flex items-center justify-between px-4 mb-1">
                  <div className="flex items-center gap-1.5">
                    {section.category.icon && <span className="text-sm">{section.category.icon}</span>}
                    <p className="text-xs font-extrabold text-gray-600">{section.category.name}</p>
                  </div>
                  <Link
                    to={`/koyambedu/shop?category=${section.category._id}`}
                    className="text-[10px] font-bold flex items-center gap-0.5"
                    style={{ color: '#059669' }}>
                    More <FiChevronRight size={10} />
                  </Link>
                </div>
              )}
              {/* Mobile: horizontal scroll */}
              <div className="md:hidden flex gap-2 px-4 overflow-x-auto scrollbar-hide"
                style={{ scrollSnapType: 'x mandatory', WebkitOverflowScrolling: 'touch' }}>
                {section.products.map((p, i) => (
                  <div key={p._id} className="flex-shrink-0"
                    style={{ width: 'calc(30% - 4px)', scrollSnapAlign: 'start' }}>
                    <KbdProductCard product={p} index={i} visible={inView} />
                  </div>
                ))}
              </div>
              {/* Desktop: 5-col grid */}
              <div className="hidden md:grid md:grid-cols-5 gap-3 px-4">
                {section.products.slice(0, 5).map((p, i) => (
                  <KbdProductCard key={p._id} product={p} index={i} visible={inView} />
                ))}
              </div>
            </div>
          ))}
        </div>

      /* Fallback: flat product list (no categories yet) */
      ) : randomizedFlatProducts.length > 0 ? (
        <>
          <div className="md:hidden flex gap-2 px-4 overflow-x-auto scrollbar-hide"
            style={{ scrollSnapType: 'x mandatory', WebkitOverflowScrolling: 'touch' }}>
            {randomizedFlatProducts.map((p, i) => (
              <div key={p._id} className="flex-shrink-0"
                style={{ width: 'calc(30% - 4px)', scrollSnapAlign: 'start' }}>
                <KbdProductCard product={p} index={i} visible={inView} />
              </div>
            ))}
          </div>
          <div className="hidden md:grid md:grid-cols-5 gap-3 px-4">
            {randomizedFlatProducts.slice(0, 10).map((p, i) => (
              <KbdProductCard key={p._id} product={p} index={i} visible={inView} />
            ))}
          </div>
        </>

      /* Empty state */
      ) : (
        <div className="mx-4 rounded-2xl flex flex-col items-center justify-center py-8 gap-2"
          style={{ background: 'linear-gradient(135deg,#f0fdf4,#dcfce7)', border: '1.5px dashed #86efac' }}>
          <span style={{ fontSize: 36 }}>🌿</span>
          <p className="font-black text-sm" style={{ color: '#166534' }}>Fresh arrivals coming soon!</p>
          <p className="text-xs text-center px-6" style={{ color: 'var(--brand-2,#16a34a)' }}>
            We're sourcing the best produce from Koyambedu market. Check back shortly.
          </p>
          <Link to="/koyambedu"
            className="mt-1 text-xs font-bold text-white px-4 py-1.5 rounded-xl active:scale-95 transition"
            style={{ background: '#059669' }}>
            Explore Koyambedu Daily
          </Link>
        </div>
      )}

      {/* "View All" CTA */}
      {!loading && (sections.length > 0 || randomizedFlatProducts.length > 0) && (
        <div className="px-4 mt-3 mb-1">
          <Link to={viewAllLink}
            className="flex items-center justify-center gap-2 w-full py-2.5 rounded-xl text-xs font-bold border bg-white transition-all active:scale-[0.98] hover:bg-emerald-50"
            style={{ color: '#059669', borderColor: '#a7f3d0', boxShadow: '0 1px 4px rgba(5,150,105,0.10)' }}>
            View All Koyambedu Daily Products <FiArrowRight size={12} />
          </Link>
        </div>
      )}

      {/* Scrolling tape */}
      <SpotlightTape items={KBD_TAPE_DATA.items} bg={KBD_TAPE_DATA.bg} />
    </section>
  );
}

// ══════════════════════════════════════════════════════════════
// COMING SOON CARDS — Farmer Fresh & Proteins
// Replaces product listings for verticals not yet live
// ══════════════════════════════════════════════════════════════
const COMING_SOON_CONFIGS = {
  farmerFresh: {
    emoji: '🌾',
    title: 'Farmer Fresh',
    titleTamil: 'உழவர் சந்தை',
    subtitle: 'Coming Soon to Serve You',
    desc: 'Farm-fresh vegetables and fruits directly from Tamil Nadu farmers. Zero middlemen, maximum freshness.',
    cta: 'Explore Farmer Fresh',
    link: '/uzhavar',
    gradient: 'linear-gradient(135deg,#f0fdfa 0%,#ccfbf1 60%,#99f6e4 100%)',
    accentGradient: 'linear-gradient(135deg,#0f766e,#0d9488)',
    accent: '#0d9488',
    border: '#5eead4',
    headColor: '#134e4a',
    tagBg: 'rgba(13,148,136,0.10)',
    tagColor: '#0f766e',
    stats: [
      { value: '500+', label: 'Farmers' },
      { value: 'Pan TN', label: 'Coverage' },
      { value: 'No', label: 'Middlemen' },
    ],
    tape: {
      bg: 'linear-gradient(90deg,#134e4a 0%,#0f766e 50%,#134e4a 100%)',
      items: [
        { emoji: '🌾', text: 'Farm-to-Door Direct' }, { emoji: '🚫', text: 'Zero Middlemen' },
        { emoji: '🌱', text: 'Tamil Nadu Farmers' }, { emoji: '✔️', text: 'Verified Growers' },
        { emoji: '🥦', text: 'Chemical-Free Options' }, { emoji: '💚', text: 'Support Local Farmers' },
      ],
    },
  },
  proteins: {
    emoji: '🥩',
    title: 'Proteins by EptoFresh',
    titleTamil: 'மீட் & சீஃபுட்',
    subtitle: 'Coming Soon to Serve You',
    desc: 'Fresh meat, seafood, eggs & protein products from verified local shops near you. GPS-based hyperlocal delivery.',
    cta: 'Explore Proteins',
    link: '/eptofresh',
    gradient: 'linear-gradient(135deg,#fff7ed 0%,#ffedd5 60%,#fed7aa 100%)',
    accentGradient: 'linear-gradient(135deg,#c2410c,#ea580c)',
    accent: '#ea580c',
    border: '#fdba74',
    headColor: '#7c2d12',
    tagBg: 'rgba(234,88,12,0.10)',
    tagColor: '#c2410c',
    stats: [
      { value: 'GPS', label: 'Based' },
      { value: 'Same', label: 'Day' },
      { value: 'Fresh', label: 'Daily' },
    ],
    tape: {
      bg: 'linear-gradient(90deg,#431407 0%,#7c2d12 50%,#431407 100%)',
      items: [
        { emoji: '🥩', text: 'Freshly Cut Daily' }, { emoji: '📍', text: 'GPS-Based Hyperlocal' },
        { emoji: '🐓', text: 'Chicken · Mutton · Fish' }, { emoji: '⚡', text: 'Same-Day Delivery' },
        { emoji: '✅', text: 'Verified Local Shops' }, { emoji: '🌊', text: 'Fresh Seafood Too' },
      ],
    },
  },
};

function ComingSoonCard({ variant }) {
  const cfg = COMING_SOON_CONFIGS[variant];
  const [cardRef, cardInView] = useInView(0.10);

  return (
    <section ref={cardRef} className="pt-3 pb-0">
      {/* Header */}
      <div className="flex items-center justify-between mb-2 px-4">
        <div className="flex items-center gap-2">
          <span className="w-1 h-5 rounded-full flex-shrink-0" style={{ background: cfg.accent }} />
          <h2 className="text-sm md:text-lg font-extrabold text-gray-900 tracking-tight">{cfg.title}</h2>
        </div>
        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full"
          style={{ background: cfg.tagBg, color: cfg.tagColor }}>
          Coming Soon
        </span>
      </div>

      {/* Main card — animated entrance */}
      <div className="mx-4 rounded-2xl overflow-hidden"
        style={{
          background: cfg.gradient,
          border: `1.5px solid ${cfg.border}`,
          boxShadow: `0 4px 20px ${cfg.accent}18`,
          opacity:   cardInView ? 1 : 0,
          transform: cardInView ? 'translateY(0)' : 'translateY(24px)',
          transition: 'opacity 0.55s ease, transform 0.55s ease',
        }}>
        <div className="p-5">
          {/* Top row: emoji icon + text */}
          <div className="flex items-start gap-4">
            <div className="flex-shrink-0 w-16 h-16 rounded-2xl flex items-center justify-center text-[32px]"
              style={{
                background: `${cfg.accent}16`,
                border: `1.5px solid ${cfg.border}`,
                animation: 'csEmojiPulse 3.5s ease-in-out infinite',
              }}>
              {cfg.emoji}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-0.5">
                <p className="font-black text-base leading-tight" style={{ color: cfg.headColor }}>
                  {cfg.title}
                </p>
                <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full text-white flex-shrink-0"
                  style={{ background: cfg.accentGradient }}>SOON</span>
              </div>
              <p className="text-xs font-semibold mb-1.5" style={{ color: cfg.accent }}>
                {cfg.titleTamil}
              </p>
              <p className="text-xs text-gray-600 leading-relaxed">{cfg.desc}</p>
            </div>
          </div>

          {/* Stats row */}
          <div className="flex gap-2 mt-4">
            {cfg.stats.map(s => (
              <div key={s.label} className="flex-1 text-center rounded-xl py-2"
                style={{ background: `${cfg.accent}0e`, border: `1px solid ${cfg.border}` }}>
                <p className="font-black text-sm" style={{ color: cfg.headColor }}>{s.value}</p>
                <p className="text-[9px] font-semibold" style={{ color: cfg.accent }}>{s.label}</p>
              </div>
            ))}
          </div>

          {/* Headline */}
          <p className="text-center font-black text-sm mt-4 mb-3" style={{ color: cfg.headColor }}>
            🚀 {cfg.subtitle}
          </p>

          {/* CTA */}
          <Link to={cfg.link}
            className="flex items-center justify-center gap-2 w-full py-2.5 rounded-xl text-xs font-bold text-white active:scale-[0.98] transition-transform"
            style={{ background: cfg.accentGradient, boxShadow: `0 4px 12px ${cfg.accent}40` }}>
            {cfg.cta} <FiArrowRight size={12} />
          </Link>
        </div>
      </div>

      {/* Scrolling tape */}
      <SpotlightTape items={cfg.tape.items} bg={cfg.tape.bg} />
    </section>
  );
}

// ── Section divider ────────────────────────────────────────────
const Divider = () => (
  <div className="px-4 my-0.5">
    <div className="h-px bg-gradient-to-r from-transparent via-gray-200 to-transparent" />
  </div>
);

// ══════════════════════════════════════════════════════════════
// MAIN HOME
// Mobile flow:
//   Search → Hero → Trust Strip → Shop by Source → Promo Banner
//   → Category Strip → Continue Shopping → Featured → Flash → Recently Viewed → New Arrivals
// ══════════════════════════════════════════════════════════════
export default function Home() {

  return (
    <>
      <EptoSEO app="main" page="home" />

      <Navbar />

      {/* ── Global animation keyframes ── */}
      <style>{`
        @keyframes csEmojiPulse {
          0%,100% { transform: scale(1); }
          50%      { transform: scale(1.10); }
        }
        @keyframes kbdFadeUp {
          from { opacity: 0; transform: translateY(16px); }
          to   { opacity: 1; transform: translateY(0); }
        }
      `}</style>

      <main className="wow-ambient min-h-screen bg-[#f5f5f7] pb-24 md:pb-8 overflow-x-clip">

        {/* ══════════════════════════════════════════
            DESKTOP LAYOUT
        ══════════════════════════════════════════ */}
        <div className="hidden md:block max-w-7xl mx-auto px-4 pt-4">
          <DesktopHero />
          <div className="mb-4"><WholesaleExpressTiles /></div>
          <BusinessBanner />
          <div className="mb-4"><HomeRepeatStrip /><HomeTopPicks /></div>
          <div className="mb-4"><PromoBannersRow /></div>
          <DesktopPromoGrid onScrollTo={(id) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' })} />
          {/* Desktop trust strip */}
          <div className="flex items-center justify-between gap-2 bg-white rounded-2xl px-5 py-2.5 border border-gray-100 shadow-sm mb-4">
            {[
              { Icon: FiTruck,       color: 'var(--brand,#f4941c)', label: 'Fast Pan-India Delivery' },
              { Icon: FiCheckCircle, color: 'var(--brand-2,#16a34a)', label: 'Verified Sellers' },
              { Icon: FiRefreshCw,   color: '#3b82f6', label: '7-Day Easy Returns' },
              { Icon: FiTag,         color: '#9333ea', label: 'Direct Seller Prices' },
              { Icon: FiShield,      color: '#0d9488', label: 'Secure Razorpay Checkout' },
            ].map((b, i) => (
              <React.Fragment key={b.label}>
                {i > 0 && <span className="w-px h-5 bg-gray-100 flex-shrink-0" />}
                <div className="flex items-center gap-2 min-w-0">
                  <b.Icon size={15} style={{ color: b.color }} className="flex-shrink-0" />
                  <p className="text-xs font-bold text-gray-700 truncate">{b.label}</p>
                </div>
              </React.Fragment>
            ))}
          </div>

          {/* Sub-app product sections */}
          <KoyambeduShowcase />
        </div>

        {/* ══════════════════════════════════════════
            MOBILE LAYOUT
        ══════════════════════════════════════════ */}
        <div className="md:hidden">

          {/* 1. Shop by Source — Koyambedu · Farmer Fresh · Proteins */}
          <div className="pt-3 px-0">
            <ShopBySource />
          </div>

          {/* Sub-app product sections — below ShopBySource tiles */}
          <KoyambeduShowcase />

          {/* 2. Trust indicators */}
          <div className="pt-2">
            <TrustStrip />
          </div>

          {/* 6. Continue Shopping */}
          <div className="pt-1">
            <ContinueShopping />
          </div>

        </div>

        {/* Recently Viewed — only shown when user has history */}
        <div className="md:max-w-7xl md:mx-auto pb-4">
          <RecentlyViewed />
        </div>

      </main>

      {/* Footer links */}
      <div style={{ background: '#f8f9fb' }} className="border-t border-gray-200 py-10 px-4">
        <div className="max-w-7xl mx-auto">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-6">
            <div>
              <h4 className="text-xs font-bold uppercase tracking-widest text-gray-600 mb-3">Quick Links</h4>
              <ul className="space-y-2">
                {[['Home','/'],[' Shop','/shop'],['My Orders','/orders'],['My Profile','/profile'],['Wishlist','/wishlist']].map(([l,p]) => (
                  <li key={p}><Link to={p} className="text-sm text-gray-600 hover:text-orange-500 transition-colors">{l}</Link></li>
                ))}
              </ul>
            </div>
            <div>
              <h4 className="text-xs font-bold uppercase tracking-widest text-gray-600 mb-3">Categories</h4>
              <ul className="space-y-2">
                {[[' Vegetables','/shop?category=vegetables'],['Fruits','/shop?category=fruits'],['Fashion','/shop?category=fashion'],['Electronics','/shop?category=electronics'],['All Categories','/categories']].map(([l,p]) => (
                  <li key={p}><Link to={p} className="text-sm text-gray-600 hover:text-orange-500 transition-colors">{l}</Link></li>
                ))}
              </ul>
            </div>
            <div>
              <h4 className="text-xs font-bold uppercase tracking-widest text-gray-600 mb-3">Help & Support</h4>
              <ul className="space-y-2">
                {[['Contact Us','/contact'],['FAQ','/faq'],['Shipping Policy','/shipping-policy'],['Return Policy','/return-policy'],['Sell on Eptomart','/seller/profile']].map(([l,p]) => (
                  <li key={p}><Link to={p} className="text-sm text-gray-600 hover:text-orange-500 transition-colors">{l}</Link></li>
                ))}
              </ul>
            </div>
            <div>
              <h4 className="text-xs font-bold uppercase tracking-widest text-gray-600 mb-3">Policies</h4>
              <ul className="space-y-2">
                {[['Privacy Policy','/privacy-policy'],['Terms of Service','/terms'],['GST Invoices','/faq#gst'],['Farmer Fresh','/uzhavar'],['Koyambedu Daily','/koyambedu/policy']].map(([l,p]) => (
                  <li key={p}><Link to={p} className="text-sm text-gray-600 hover:text-orange-500 transition-colors">{l}</Link></li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>

      <Footer />
    </>
  );
}
