// ============================================
// PREMIUM DARK BOTTOM NAV — 5 tabs (no search)
// Navy glass matches main Navbar (var(--nav-bg,#0B1729))
// ============================================
import { useEffect, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { FiHome, FiGrid, FiShoppingCart, FiPackage, FiUser } from 'react-icons/fi';
import { useCart } from '../../context/CartContext';
import { useAuth } from '../../context/AuthContext';
import { useKoyambeduCart } from '../../context/KoyambeduCartContext';
import { useFruitBasketCart } from '../../context/FruitBasketCartContext';
import { useExpressCart } from '../../context/ExpressCartContext';

export default function BottomNav() {
  // Publish the nav's REAL rendered height as --bottom-nav-h so content
  // and fixed CTA bars are positioned above it (see index.css). Measured
  // at runtime, so it is always correct on any device / font scale, and
  // returns to 0 automatically on desktop (md:hidden) or when unmounted.
  const navRef = useRef(null);
  useEffect(() => {
    document.body.classList.add('has-bottom-nav');
    const el = navRef.current;
    const setH = () => {
      const h = el ? el.offsetHeight : 0;
      document.documentElement.style.setProperty('--bottom-nav-h', `${h}px`);
    };
    setH();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(setH) : null;
    if (ro && el) ro.observe(el);
    window.addEventListener('resize', setH);
    return () => {
      document.body.classList.remove('has-bottom-nav');
      document.documentElement.style.setProperty('--bottom-nav-h', '0px');
      if (ro) ro.disconnect();
      window.removeEventListener('resize', setH);
    };
  }, []);

  const location       = useLocation();
  const navigate       = useNavigate();
  const { cartCount }  = useCart();
  const { itemCount: kbdItemCount } = useKoyambeduCart();
  const { itemCount: fbItemCount }  = useFruitBasketCart();
  const { itemCount: exItemCount }  = useExpressCart();
  const { isLoggedIn } = useAuth();

  const isActive = (path) => {
    if (path === '/') return location.pathname === '/';
    return location.pathname.startsWith(path);
  };

  const tabs = [
    { id: 'home',       Icon: FiHome,         label: 'Home',       path: '/',           onClick: () => navigate('/') },
    { id: 'categories', Icon: FiGrid,          label: 'Categories', path: '/categories', onClick: () => navigate('/categories') },
    { id: 'cart',       Icon: FiShoppingCart,  label: 'Cart',       path: '/cart',       onClick: () => navigate('/cart'),   badge: cartCount + kbdItemCount + fbItemCount + exItemCount },
    { id: 'orders',     Icon: FiPackage,        label: 'Orders',     path: '/orders',     onClick: () => navigate('/orders') },
    { id: 'profile',    Icon: FiUser,           label: isLoggedIn ? 'Profile' : 'Login',
                                                                     path: isLoggedIn ? '/profile' : '/login',
                                                                     onClick: () => navigate(isLoggedIn ? '/profile' : '/login') },
  ];

  return (
    <nav ref={navRef} className="fixed bottom-0 left-0 right-0 z-[9980] md:hidden safe-bottom">
      {/* Hairline glow at top edge */}
      <div className="h-px"
        style={{ background: 'linear-gradient(90deg, transparent 5%, rgb(var(--c-primary-500,244 148 28) / 0.18) 50%, transparent 95%)' }} />

      <div
        className="px-1 pt-2"
        style={{
          paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 12px)',
          background: 'linear-gradient(180deg, rgba(9,18,33,0.97) 0%, rgba(7,14,27,0.99) 100%)',
          backdropFilter: 'saturate(180%) blur(28px)',
          WebkitBackdropFilter: 'saturate(180%) blur(28px)',
          boxShadow: '0 -8px 32px rgba(0,0,0,0.35)',
        }}
      >
        <div className="flex items-end justify-around">
          {tabs.map(tab => {
            const active = tab.path ? isActive(tab.path) : false;
            return (
              <button
                key={tab.id}
                onClick={tab.onClick}
                className="relative flex flex-col items-center gap-1 px-2 py-0.5 rounded-2xl transition-all duration-200 active:scale-90 min-w-0 flex-1"
              >
                {active && (
                  <span className="absolute inset-0 rounded-2xl" style={{ background: 'rgb(var(--c-primary-500,244 148 28) / 0.12)' }} />
                )}

                <div className={`relative flex items-center justify-center w-8 h-6 transition-all duration-200 ${active ? 'scale-110' : 'scale-100'}`}>
                  <tab.Icon
                    size={active ? 20 : 19}
                    strokeWidth={active ? 2.5 : 1.8}
                    style={{ color: active ? 'var(--brand,#f4941c)' : 'rgba(255,255,255,0.42)' }}
                  />
                  {tab.badge > 0 && (
                    <span className="absolute -top-1.5 -right-1.5 text-white text-[9px] w-4 h-4 rounded-full flex items-center justify-center font-black leading-none"
                      style={{ background: 'var(--brand,#f4941c)' }}>
                      {tab.badge > 9 ? '9+' : tab.badge}
                    </span>
                  )}
                  {active && (
                    <span className="absolute -bottom-0.5 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full" style={{ background: 'var(--brand,#f4941c)' }} />
                  )}
                </div>

                <span className="text-[9px] font-bold tracking-tight leading-none truncate max-w-full transition-all duration-200"
                  style={{ color: active ? 'var(--brand,#f4941c)' : 'rgba(255,255,255,0.35)' }}>
                  {tab.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </nav>
  );
}
