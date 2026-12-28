// ============================================
// NAVBAR — Logo · Search (full-screen on mobile) · Cart · User
// ============================================
import FestiveLogo from './FestiveLogo';
import HeaderLights from './HeaderLights';
import React, { useState, useRef, useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import {
  FiSearch, FiShoppingCart, FiUser, FiX, FiLogOut,
  FiPackage, FiSettings, FiHeart, FiGrid, FiArrowLeft, FiMic,
  FiShoppingBag, FiTruck, FiHome,
} from 'react-icons/fi';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { useWishlist } from '../../context/WishlistContext';
import { useKoyambeduCart } from '../../context/KoyambeduCartContext';
import { useFruitBasketCart } from '../../context/FruitBasketCartContext';
import { useExpressCart } from '../../context/ExpressCartContext';
import api from '../../utils/api';
import { imgThumb } from '../../utils/cloudinary';

// Minimum characters before searching: 1 for Tamil/Hindi script (words like "பூ" are short), 2 for English
const searchMin = (q) => (/[^\x00-\x7F]/.test(q) ? 1 : 2);

const PAGE_TITLES = {
  '/shop':      'Shop',
  '/cart':      'Cart',
  '/orders':    'Orders',
  '/profile':   'Profile',
  '/wishlist':  'Wishlist',
  '/login':     'Login',
  '/checkout':  'Checkout',
  '/koyambedu': 'Koyambedu Daily',
  '/uzhavar':   'Farmer Fresh',
  '/product':   'Product',
  '/seller':    'Seller Portal',
  '/admin':     'Admin Panel',
};

function getPageTitle(pathname) {
  for (const [key, label] of Object.entries(PAGE_TITLES)) {
    if (pathname.startsWith(key)) return label;
  }
  return 'Back';
}

// ── Full-screen mobile search overlay ─────────────────────────
function MobileSearchOverlay({ onClose }) {
  const navigate   = useNavigate();
  const [query,     setQuery]     = useState('');
  const [eptResults,setEptResults]= useState([]);
  const [kbdResults,setKbdResults]= useState([]);
  const [loading,   setLoading]   = useState(false);
  const [listening, setListening] = useState(false);
  const inputRef   = useRef(null);
  const debounce   = useRef(null);
  const { user }   = useAuth();

  const totalResults = eptResults.length + kbdResults.length;

  useEffect(() => { inputRef.current?.focus(); }, []);

  // Single unified, ecosystem-wide search call — near-match/typo-tolerant,
  // spans the main Eptomart marketplace + Koyambedu Daily (see
  // GET /api/search). Split its results by `vertical` so the rest of this
  // component (rendering, submit routing, "notify team" logic) is unchanged.
  useEffect(() => {
    clearTimeout(debounce.current);
    if (query.trim().length < searchMin(query.trim())) { setEptResults([]); setKbdResults([]); setLoading(false); return; }
    setLoading(true);
    debounce.current = setTimeout(async () => {
      try {
        const { data } = await api.get(`/search?q=${encodeURIComponent(query)}&limit=11`);
        const all = data.results || [];
        let ept = all.filter(r => r.vertical !== 'koyambedu').slice(0, 6);   // Express (all stores) + marketplace
        const kbd = all.filter(r => r.vertical === 'koyambedu').slice(0, 5);
        if (!ept.length && !kbd.length) ept = (data.suggestions || []).slice(0, 5);   // nothing exact → similar items
        setEptResults(ept); setKbdResults(kbd);
      } catch { setEptResults([]); setKbdResults([]); } finally { setLoading(false); }
    }, 160);
  }, [query]);

  const submit = async (q, dest) => {
    const v = (q || query).trim();
    if (!v) return;
    onClose();
    navigate(`/search?q=${encodeURIComponent(v)}`);   // one results page: Express stores + Koyambedu + marketplace
    if (v.length < 3 && !/[^\x00-\x7F]/.test(v)) return;

    // Re-check with a fresh, authoritative search for the exact submitted query
    // before notifying the team. Do NOT rely on eptResults/kbdResults state —
    // those come from a 300ms-debounced background search that may not have
    // finished for `v` yet if the user typed fast and hit Enter/voice-submit
    // immediately. Trusting stale state here was firing false "not found"
    // emails for products (e.g. "onion") that do exist but just hadn't
    // finished loading in the dropdown at submit time.
    try {
      const res = await api.get(`/search?q=${encodeURIComponent(v)}&limit=1`);
      const count = (res.data.results || []).length;
      // Only notify if the request actually completed and found nothing at
      // all (not even a fuzzy near-match) — if it failed, treat it as
      // "unknown" rather than "not found" so a network blip doesn't also
      // trigger a false email.
      if (count === 0) {
        await api.post('/settings/product-inquiry', { query: v, name: user?.name || '', email: user?.email || '' });
      }
    } catch {}
  };

  const startVoice = () => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return;
    const rec = new SR();
    rec.lang = 'en-IN';
    rec.onstart  = () => setListening(true);
    rec.onend    = () => setListening(false);
    rec.onresult = (e) => { const t = e.results[0][0].transcript; setQuery(t); submit(t); };
    rec.start();
  };

  const QUICK = ['Chicken', 'Fish', 'Vegetables', 'Fruits', 'Mutton', 'Rice'];

  return (
    <div className="fixed inset-0 z-[300] md:hidden flex flex-col" style={{ background: '#fff' }}>
      {/* Header */}
      <div className="flex items-center gap-3 px-4 py-3" style={{ borderBottom: '1px solid #f3f4f6', paddingTop: 'max(12px, env(safe-area-inset-top))' }}>
        <button onClick={onClose} className="p-1.5 -ml-1 rounded-xl hover:bg-gray-100 transition-colors flex-shrink-0">
          <FiArrowLeft size={22} className="text-gray-700" />
        </button>
        <div className="flex-1 relative">
          <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none text-gray-400" size={16} />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={e => setQuery(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') submit(); }}
            placeholder="Search vegetables, chicken, rice…"
            className="w-full pl-10 pr-10 py-2.5 rounded-2xl text-gray-800 placeholder-gray-400 outline-none text-[15px] font-medium"
            style={{ background: '#f5f5f7', fontSize: '16px' /* prevent iOS zoom */ }}
          />
          {query
            ? <button onClick={() => { setQuery(''); setEptResults([]); setKbdResults([]); }} className="absolute right-3 top-1/2 -translate-y-1/2 p-0.5"><FiX size={16} className="text-gray-400" /></button>
            : <button onClick={startVoice} className={`absolute right-3 top-1/2 -translate-y-1/2 p-0.5 transition-colors ${listening ? 'text-red-500 animate-pulse' : 'text-gray-400'}`}><FiMic size={16} /></button>
          }
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto">
        {/* Loading */}
        {loading && (
          <div className="flex items-center gap-2 px-5 py-4 text-sm text-gray-400">
            <span className="w-4 h-4 border-2 border-orange-400 border-t-transparent rounded-full animate-spin" />
            Searching…
          </div>
        )}

        {/* Results */}
        {!loading && totalResults > 0 && (
          <>
            {/* Koyambedu Daily */}
            {kbdResults.length > 0 && (
              <>
                <div className="px-4 py-2 bg-green-50 border-b border-green-100">
                  <p className="text-[11px] font-bold text-green-700">🥬 Koyambedu Daily</p>
                </div>
                {kbdResults.map(p => (
                  <button key={p._id} onClick={() => { onClose(); navigate(p.link); }}
                    className="w-full flex items-center gap-3 px-4 py-3 hover:bg-green-50 active:bg-green-100 transition-colors text-left"
                    style={{ borderBottom: '1px solid #f0fdf4' }}>
                    <div className="w-11 h-11 rounded-2xl overflow-hidden bg-green-50 flex-shrink-0">
                      {p.image ? <img src={imgThumb(p.image)} alt={p.name} loading="lazy" className="w-full h-full object-cover" /> : <div className="w-full h-full flex items-center justify-center text-2xl">🌿</div>}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-gray-800 line-clamp-1">{p.name}</p>
                      <p className="text-xs text-gray-400 mt-0.5">Koyambedu Daily</p>
                    </div>
                    {p.price ? <span className="text-sm font-bold text-green-600 flex-shrink-0">₹{p.price}</span> : null}
                  </button>
                ))}
                <button onClick={() => submit(query, 'koyambedu')}
                  className="w-full flex items-center gap-2 px-4 py-3 text-sm font-bold border-b border-gray-100"
                  style={{ color: 'var(--brand-2,#16a34a)', background: '#f0fdf4' }}>
                  <FiSearch size={14} /> All Koyambedu results for "{query}"
                </button>
              </>
            )}

            {/* Eptomart */}
            {eptResults.length > 0 && (
              <>
                {kbdResults.length > 0 && (
                  <div className="px-4 py-2 bg-orange-50 border-b border-orange-100">
                    <p className="text-[11px] font-bold text-orange-600">🛒 Eptomart</p>
                  </div>
                )}
                {eptResults.map(p => (
                  <button key={p._id} onClick={() => { onClose(); navigate(p.link); }}
                    className="w-full flex items-center gap-3 px-4 py-3 hover:bg-gray-50 active:bg-gray-100 transition-colors text-left"
                    style={{ borderBottom: '1px solid #f9fafb' }}>
                    <div className="w-12 h-12 rounded-2xl overflow-hidden bg-gray-100 flex-shrink-0">
                      {p.image
                        ? <img src={imgThumb(p.image)} alt={p.name} loading="lazy" className="w-full h-full object-cover" />
                        : <div className="w-full h-full flex items-center justify-center text-2xl">📦</div>
                      }
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-gray-800 line-clamp-1">{p.name}</p>
                    </div>
                    <span className="text-sm font-bold flex-shrink-0" style={{ color: 'var(--brand,#f4941c)' }}>
                      ₹{p.price?.toLocaleString('en-IN')}
                    </span>
                  </button>
                ))}
                <button onClick={() => submit()} className="w-full flex items-center gap-2 px-4 py-3.5 text-sm font-bold" style={{ color: 'var(--brand,#f4941c)', background: '#fff7ed' }}>
                  <FiSearch size={14} /> See all Eptomart results for "{query}"
                </button>
              </>
            )}
          </>
        )}

        {/* No results */}
        {!loading && query.trim().length >= searchMin(query.trim()) && totalResults === 0 && (
          <div className="text-center px-6 py-12">
            <p className="text-3xl mb-2">🔍</p>
            <p className="text-gray-700 font-semibold text-sm">No results for "{query}"</p>
            <p className="text-gray-400 text-xs mt-1 mb-4">We don't stock it yet — but we can source it!</p>
            <button onClick={() => submit()} className="px-5 py-2.5 rounded-2xl text-sm font-bold text-white" style={{ background: 'var(--brand,#f4941c)' }}>
              📬 Notify Team
            </button>
          </div>
        )}

        {/* Hint: type more */}
        {!loading && query.length > 0 && query.trim().length < searchMin(query.trim()) && (
          <p className="text-center text-gray-400 text-sm pt-10">Type a little more to search</p>
        )}

        {/* Quick picks when empty */}
        {query.length === 0 && (
          <div className="px-4 pt-5">
            <p className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-3">Popular Searches</p>
            <div className="flex flex-wrap gap-2">
              {QUICK.map(q => (
                <button key={q} onClick={() => { setQuery(q); }}
                  className="px-3 py-1.5 rounded-full text-sm font-semibold text-gray-700 transition-all active:scale-95"
                  style={{ background: '#f5f5f7', border: '1px solid #e5e7eb' }}>
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ── Main Navbar ────────────────────────────────────────────────
export default function Navbar() {
  const { user, isLoggedIn, isAdmin, isMarketOwner, isSeller, isSuperAdmin, isKoyambeduSeller, isKoyambeduSA, logout } = useAuth();
  const { cartCount }     = useCart();
  const { itemCount: kbdItemCount } = useKoyambeduCart();
  const { itemCount: fbItemCount }  = useFruitBasketCart();
  const { itemCount: exItemCount }  = useExpressCart();
  const totalCartCount   = cartCount + kbdItemCount + fbItemCount + exItemCount;
  const { wishlistCount } = useWishlist();

  const [query,            setQuery]            = useState('');
  const [results,          setResults]          = useState([]);
  const [kbdResults,       setKbdResults]       = useState([]);
  const [dropOpen,         setDropOpen]         = useState(false);
  const [showUserMenu,     setShowUserMenu]      = useState(false);
  const [listening,        setListening]        = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [isEpfSeller,      setIsEpfSeller]      = useState(false);

  // Check if logged-in user has an EptoFresh seller account
  useEffect(() => {
    if (!isLoggedIn) { setIsEpfSeller(false); return; }
    api.get('/eptofresh/seller/profile')
      .then(r => setIsEpfSeller(r.data?.success === true))
      .catch(() => setIsEpfSeller(false));
  }, [isLoggedIn]);

  const navigate      = useNavigate();
  const { pathname }  = useLocation();
  const inputRef      = useRef(null);
  const searchTimeout = useRef(null);
  const wrapRef       = useRef(null);

  const isHome = pathname === '/';

  useEffect(() => {
    const h = (e) => { if (wrapRef.current && !wrapRef.current.contains(e.target)) setDropOpen(false); };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, []);

  // Desktop live search — unified, ecosystem-wide, near-match search (see
  // GET /api/search) split by vertical, same as the mobile overlay above.
  useEffect(() => {
    if (query.trim().length < searchMin(query.trim())) { setResults([]); setKbdResults([]); return; }
    clearTimeout(searchTimeout.current);
    searchTimeout.current = setTimeout(async () => {
      try {
        const { data } = await api.get(`/search?q=${encodeURIComponent(query)}&limit=9`);
        const all = data.results || [];
        let ept = all.filter(r => r.vertical !== 'koyambedu').slice(0, 5);
        const kbd = all.filter(r => r.vertical === 'koyambedu').slice(0, 4);
        if (!ept.length && !kbd.length) ept = (data.suggestions || []).slice(0, 4);
        setResults(ept);
        setKbdResults(kbd);
        if (ept.length > 0 || kbd.length > 0) setDropOpen(true);
      } catch (_) {}
    }, 160);
  }, [query]);

  const submit = (q = query, dest) => {
    if (!q.trim()) return;
    navigate(`/search?q=${encodeURIComponent(q.trim())}`);
    setQuery(''); setResults([]); setKbdResults([]); setDropOpen(false);
  };

  const handleKey = (e) => {
    if (e.key === 'Enter') submit();
    if (e.key === 'Escape') { setDropOpen(false); setQuery(''); }
  };

  const startVoice = () => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return;
    const rec = new SR();
    rec.lang = 'en-IN';
    rec.onstart  = () => setListening(true);
    rec.onend    = () => setListening(false);
    rec.onresult = (e) => { const t = e.results[0][0].transcript; setQuery(t); submit(t); };
    rec.start();
  };

  const goBack = () => { if (window.history.length > 2) navigate(-1); else navigate('/'); };

  return (
    <>
      {mobileSearchOpen && <MobileSearchOverlay onClose={() => setMobileSearchOpen(false)} />}

      <header className="sticky top-0 z-50 safe-top shadow-lg relative" style={{ background: 'var(--nav-bg,#0B1729)' }}>
        <HeaderLights />
        <div className="max-w-7xl mx-auto px-3">
          <div className="flex items-center h-14 gap-2">

            {/* Back button (mobile only, not on home) */}
            {!isHome && (
              <button onClick={goBack}
                className="md:hidden flex items-center text-white/80 hover:text-white transition-colors flex-shrink-0"
                aria-label="Go back">
                <FiArrowLeft size={20} />
              </button>
            )}

            {/* Logo */}
            <Link to="/" className="flex items-center flex-shrink-0" style={{ lineHeight: 0 }}>
              <FestiveLogo height={34} />
            </Link>

            {/* Mobile: search trigger pill */}
            <button
              onClick={() => setMobileSearchOpen(true)}
              className="md:hidden flex-1 min-w-0 mx-2 flex items-center gap-2 px-3 py-2 rounded-xl text-left transition-all active:scale-[0.98]"
              style={{ background: 'rgba(255,255,255,0.1)', border: '1px solid rgba(255,255,255,0.18)' }}
            >
              <FiSearch size={14} className="text-gray-400 shrink-0" />
              <span className="text-gray-400 text-sm truncate">Search products…</span>
            </button>

            {/* Desktop: real inline search */}
            <div ref={wrapRef} className="hidden md:flex flex-1 mx-4 relative">
              <form onSubmit={(e) => { e.preventDefault(); submit(); }} className="relative w-full">
                <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" size={14} />
                <input
                  ref={inputRef}
                  type="text"
                  value={query}
                  onChange={e => setQuery(e.target.value)}
                  onKeyDown={handleKey}
                  onFocus={() => results.length > 0 && setDropOpen(true)}
                  placeholder="Search products, brands…"
                  className="w-full pl-8 pr-9 py-2.5 rounded-xl text-sm bg-white/10 border border-white/20 text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-orange-400 focus:bg-white/15 transition-all"
                />
                {query
                  ? <button type="button" onClick={() => { setQuery(''); setResults([]); setDropOpen(false); }}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white p-0.5">
                      <FiX size={14} />
                    </button>
                  : <button type="button" onClick={startVoice}
                      className={`absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 transition-colors ${listening ? 'text-red-400 animate-pulse' : 'text-gray-400 hover:text-orange-400'}`}>
                      <FiMic size={14} />
                    </button>
                }
              </form>
              {dropOpen && (results.length > 0 || kbdResults.length > 0) && (
                <div className="absolute top-full left-0 right-0 bg-white shadow-2xl rounded-xl mt-1 border z-50 overflow-hidden pop-in" style={{ transformOrigin: 'top center' }}>
                  {/* Koyambedu Daily results */}
                  {kbdResults.length > 0 && (
                    <>
                      <div className="px-3 py-1.5 bg-green-50 border-b border-green-100 flex items-center justify-between">
                        <p className="text-[10px] font-bold text-green-700">🥬 Koyambedu Daily</p>
                      </div>
                      {kbdResults.map(p => (
                        <button key={p._id}
                          onClick={() => { setQuery(''); setResults([]); setKbdResults([]); setDropOpen(false); navigate(p.link); }}
                          className="w-full flex items-center gap-3 px-4 py-2 hover:bg-green-50 transition-colors border-b border-gray-50 text-left">
                          <div className="w-9 h-9 rounded-xl overflow-hidden bg-green-50 flex-shrink-0">
                            {p.image ? <img src={imgThumb(p.image)} alt="" loading="lazy" className="w-full h-full object-cover" /> : <span className="flex items-center justify-center w-full h-full text-green-200">🌿</span>}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-xs font-semibold text-gray-800 line-clamp-1">{p.name}</p>
                            <p className="text-[10px] text-gray-400">Koyambedu Daily</p>
                          </div>
                          {p.price ? <span className="text-xs font-bold text-green-600 flex-shrink-0">₹{p.price}</span> : null}
                        </button>
                      ))}
                      <button onClick={() => submit(query, 'koyambedu')}
                        className="w-full px-4 py-1.5 text-[10px] font-bold text-green-600 bg-green-50 border-b border-gray-100 flex items-center gap-2">
                        <FiSearch size={10} /> All Koyambedu results for "{query}"
                      </button>
                    </>
                  )}
                  {/* Eptomart results */}
                  {results.length > 0 && (
                    <>
                      {kbdResults.length > 0 && (
                        <div className="px-3 py-1.5 bg-orange-50 border-b border-orange-100">
                          <p className="text-[10px] font-bold text-orange-600">🛒 Eptomart</p>
                        </div>
                      )}
                      {results.map(p => (
                        <Link key={p._id} to={p.link}
                          className="flex items-center gap-3 px-4 py-2.5 hover:bg-orange-50 transition-colors border-b border-gray-50 last:border-0"
                          onClick={() => { setQuery(''); setResults([]); setKbdResults([]); setDropOpen(false); }}>
                          <div className="w-10 h-10 rounded-xl overflow-hidden bg-gray-100 flex-shrink-0">
                            {p.image ? <img src={imgThumb(p.image)} alt={p.name} loading="lazy" className="w-full h-full object-cover" /> : <div className="w-full h-full flex items-center justify-center text-xl">📦</div>}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-semibold text-gray-800 line-clamp-1">{p.name}</p>
                            <p className="text-xs font-bold" style={{ color: 'var(--brand,#f4941c)' }}>₹{p.price?.toLocaleString('en-IN')}</p>
                          </div>
                        </Link>
                      ))}
                      <button onClick={() => submit()} className="w-full px-4 py-2.5 text-xs font-bold text-orange-500 bg-orange-50 flex items-center gap-2">
                        <FiSearch size={11} /> See all Eptomart results for "{query}"
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>

            {/* Right actions */}
            <div className="flex items-center gap-0.5 flex-shrink-0">
              {isLoggedIn && (
                <button onClick={() => navigate('/wishlist')}
                  className="relative p-2 rounded-xl text-gray-300 hover:text-white hover:bg-white/10 transition-colors hidden sm:flex">
                  <FiHeart size={20} />
                  {wishlistCount > 0 && (
                    <span className="absolute -top-1 -right-1 bg-red-500 text-white text-[10px] w-4 h-4 rounded-full flex items-center justify-center font-bold">
                      {wishlistCount > 9 ? '9+' : wishlistCount}
                    </span>
                  )}
                </button>
              )}

              <button onClick={() => navigate('/cart')}
                className="relative p-2 rounded-xl text-gray-300 hover:text-white hover:bg-white/10 transition-colors">
                <FiShoppingCart size={20} />
                {totalCartCount > 0 && (
                  <span className="absolute -top-1 -right-1 text-white text-[10px] w-4 h-4 rounded-full flex items-center justify-center font-bold" style={{ background: 'var(--brand,#f4941c)' }}>
                    {totalCartCount > 9 ? '9+' : totalCartCount}
                  </span>
                )}
              </button>

              {isLoggedIn ? (
                <div className="relative">
                  <button onClick={() => setShowUserMenu(!showUserMenu)}
                    className="flex items-center gap-1.5 pl-1.5 pr-2 py-1.5 rounded-xl hover:bg-white/10 transition-colors">
                    <div className="w-7 h-7 rounded-full flex items-center justify-center font-bold text-xs text-white flex-shrink-0"
                      style={{ background: 'var(--brand,#f4941c)' }}>
                      {user?.name?.charAt(0).toUpperCase()}
                    </div>
                    <span className="hidden sm:block text-sm font-medium text-gray-200 whitespace-nowrap">
                      {user?.name?.split(' ')[0]}
                    </span>
                  </button>

                  {showUserMenu && (
                    <div className="absolute right-0 top-12 bg-white shadow-2xl rounded-2xl p-2 w-56 border z-50 pop-in">
                      {/* User header */}
                      <div className="px-4 py-3 mb-1 rounded-xl" style={{ background: 'linear-gradient(135deg,#fff8ee,#ffecd0)' }}>
                        <p className="text-sm font-bold text-gray-800 truncate">{user?.name}</p>
                        {user?.email && <p className="text-xs text-gray-500 truncate mt-0.5">{user.email}</p>}
                      </div>
                      <Link to="/profile" className="flex items-center gap-3 px-4 py-3 rounded-xl hover:bg-orange-50 text-sm text-gray-700" onClick={() => setShowUserMenu(false)}><FiUser size={15} /> My Profile</Link>
                      <Link to="/orders" className="flex items-center gap-3 px-4 py-3 rounded-xl hover:bg-orange-50 text-sm text-gray-700" onClick={() => setShowUserMenu(false)}><FiPackage size={15} /> My Orders</Link>
                      <Link to="/cart" className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl hover:bg-orange-50 text-sm text-gray-700" onClick={() => setShowUserMenu(false)}>
                        <span className="flex items-center gap-3"><FiShoppingCart size={15} /> My Cart</span>
                        {totalCartCount > 0 && <span className="text-xs font-bold text-white px-1.5 py-0.5 rounded-full" style={{ background: 'var(--brand,#f4941c)' }}>{totalCartCount}</span>}
                      </Link>
                      <Link to="/wishlist" className="flex items-center gap-3 px-4 py-3 rounded-xl hover:bg-orange-50 text-sm text-gray-700" onClick={() => setShowUserMenu(false)}><FiHeart size={15} /> Wishlist</Link>
                      {(isSeller || isSuperAdmin) && (
                        <Link to="/seller/dashboard" className="flex items-center gap-3 px-4 py-3 rounded-xl hover:bg-orange-50 text-sm font-semibold" style={{ color: 'var(--brand,#f4941c)' }} onClick={() => setShowUserMenu(false)}>
                          <FiGrid size={15} /> Seller Portal
                        </Link>
                      )}
                      {isEpfSeller && (
                        <Link to="/eptofresh/seller" className="flex items-center gap-3 px-4 py-3 rounded-xl hover:bg-orange-50 text-sm font-semibold" style={{ color: 'var(--brand,#f4941c)' }} onClick={() => setShowUserMenu(false)}><span>🥩</span> Protein Seller Portal</Link>
                      )}
                      {isKoyambeduSeller && (
                        <Link to="/koyambedu/seller" className="flex items-center gap-3 px-4 py-3 rounded-xl hover:bg-green-50 text-sm font-semibold text-green-700" onClick={() => setShowUserMenu(false)}><span>🥬</span> Koyambedu Seller</Link>
                      )}
                      {isKoyambeduSA && (
                        <Link to="/koyambedu/seller-admin" className="flex items-center gap-3 px-4 py-3 rounded-xl hover:bg-green-50 text-sm font-semibold text-green-700" onClick={() => setShowUserMenu(false)}><span>🏪</span> Koyambedu Admin</Link>
                      )}
                      {isMarketOwner && (
                        <Link to="/admin/koyambedu" className="flex items-center gap-3 px-4 py-3 rounded-xl hover:bg-green-50 text-sm font-semibold text-green-700" onClick={() => setShowUserMenu(false)}><span>🥬</span> Koyambedu Market Admin</Link>
                      )}
                      {isAdmin && !isMarketOwner && (
                        <Link to="/admin" className="flex items-center gap-3 px-4 py-3 rounded-xl hover:bg-orange-50 text-sm font-semibold" style={{ color: 'var(--brand,#f4941c)' }} onClick={() => setShowUserMenu(false)}>
                          <FiSettings size={15} /> Admin Panel
                        </Link>
                      )}
                      <hr className="my-1" />
                      <button onClick={logout} className="w-full flex items-center gap-3 px-4 py-3 rounded-xl hover:bg-red-50 text-sm text-red-500">
                        <FiLogOut size={15} /> Logout
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <Link to="/login" className="ml-1 px-3 py-1.5 rounded-xl text-xs font-bold text-white transition-all whitespace-nowrap" style={{ background: 'var(--brand,#f4941c)' }}>
                  Login
                </Link>
              )}
            </div>

          </div>
        </div>

        {/* ── Desktop category strip — premium marketplace second row ── */}
        <div className="hidden md:block border-t border-white/[0.07]" style={{ background: 'rgba(255,255,255,0.03)' }}>
          <div className="max-w-7xl mx-auto px-3">
            <nav className="flex items-center gap-1 h-10 overflow-x-auto scrollbar-hide">
              {[
                { label: 'All Products',    to: '/shop',       dot: null },
                { label: 'Categories',      to: '/categories', dot: null },
                { label: 'Koyambedu Daily', to: '/koyambedu/choose',  dot: '#34d399' },
                { label: 'Farmer Fresh',   to: '/uzhavar',    dot: '#a3e635' },
                { label: 'EptoFresh',       to: '/eptofresh',  dot: '#fb923c' },
              ].map(item => {
                const active = pathname === item.to || (item.to !== '/shop' && pathname.startsWith(item.to));
                return (
                  <Link key={item.to} to={item.to}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors inline-flex items-center gap-1.5
                      ${active ? 'text-white bg-white/10' : 'text-gray-400 hover:text-white hover:bg-white/[0.06]'}`}>
                    {item.dot && <span className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ background: item.dot }} />}
                    {item.label}
                  </Link>
                );
              })}
              <div className="flex-1" />
              <Link to="/seller/profile"
                className="px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-all hover:brightness-110 inline-flex items-center gap-1.5"
                style={{ color: 'var(--brand,#f4941c)', background: 'rgb(var(--c-primary-500,244 148 28) / 0.10)', border: '1px solid rgb(var(--c-primary-500,244 148 28) / 0.25)' }}>
                <FiShoppingBag size={12} /> Sell on Eptomart
              </Link>
              <span className="text-[11px] text-gray-500 font-medium whitespace-nowrap pl-2 inline-flex items-center gap-1.5">
                <FiTruck size={12} style={{ color: '#6DB651' }} /> Free delivery above ₹999
              </span>
            </nav>
          </div>
        </div>
      </header>
    </>
  );
}
