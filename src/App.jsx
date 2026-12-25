import React, { Suspense, lazy, useEffect, useState } from 'react';
import { getDeliveryLocation, setDeliveryLocation, reverseShort } from './utils/expressLocation';
import { getDeviceLocation } from './utils/deviceLocation';
import { Routes, Route, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';

// Redirect legacy per-vertical order detail URLs → unified module
function RedirectOrderDetail({ vertical }) {
  const { orderId } = useParams();
  return <Navigate to={`/orders/${vertical}/${orderId}`} replace />;
}
import { AuthProvider, useAuth } from './context/AuthContext';
import { CartProvider } from './context/CartContext';
import { WishlistProvider } from './context/WishlistContext';
import { CompareProvider } from './context/CompareContext';
import { KoyambeduCartProvider } from './context/KoyambeduCartContext';
import { FruitBasketCartProvider } from './context/FruitBasketCartContext';
import { ExpressCartProvider } from './context/ExpressCartContext';
import { EptoFreshCartProvider } from './context/EptoFreshCartContext';
import Loader from './components/common/Loader';
import CompareBar from './components/product/CompareBar';
import AIAssistant from './components/AIAssistant';
import api from './utils/api';
import KoyambeduActivityTracker from './components/koyambedu/KoyambeduActivityTracker';
import ViewAsBanner from './components/koyambedu/ViewAsBanner';
import WhatsAppFloat from './components/WhatsAppFloat';
import BottomNav from './components/common/BottomNav';
import FestivalTheme from './components/common/FestivalTheme';

// ── Customer pages ───────────────────────────
const Home           = lazy(() => import('./pages/Home'));
// Tab-switcher wrapper mounted at "/" instead of Home directly — renders
// Home unchanged unless Koyambedu admin has turned on the Bulk Harvest
// and/or News tabs (see HomeTabs.jsx for details).
const HomeTabs       = lazy(() => import('./pages/HomeTabs'));
const Categories     = lazy(() => import('./pages/Categories'));
const Shop           = lazy(() => import('./pages/Shop'));
const SearchResults  = lazy(() => import('./pages/SearchResults'));
const ProductPage    = lazy(() => import('./pages/ProductPage'));
const SellerStore    = lazy(() => import('./pages/SellerStore'));
const Cart           = lazy(() => import('./pages/Cart'));
const Checkout       = lazy(() => import('./pages/Checkout'));
const Orders             = lazy(() => import('./pages/orders/UnifiedOrders'));        // Unified My Orders (all verticals)
const UnifiedOrderDetail = lazy(() => import('./pages/orders/UnifiedOrderDetail'));   // Unified Order Details
const Login          = lazy(() => import('./pages/Login'));
const Profile        = lazy(() => import('./pages/Profile'));
const Wishlist       = lazy(() => import('./pages/Wishlist'));
const Compare        = lazy(() => import('./pages/Compare'));
const Contact        = lazy(() => import('./pages/Contact'));
const About          = lazy(() => import('./pages/About'));
const FAQ            = lazy(() => import('./pages/FAQ'));
const ShippingPolicy = lazy(() => import('./pages/ShippingPolicy'));
const ReturnPolicy   = lazy(() => import('./pages/ReturnPolicy'));
const PrivacyPolicy  = lazy(() => import('./pages/PrivacyPolicy'));
const TermsOfService = lazy(() => import('./pages/TermsOfService'));
const DeleteAccount  = lazy(() => import('./pages/DeleteAccount'));
const ProductPreview = lazy(() => import('./pages/ProductPreview'));
const InvoiceView    = lazy(() => import('./pages/invoice/InvoiceView'));
const WholesaleChennai = lazy(() => import('./pages/WholesaleChennai'));   // SEO landing page

// ── Admin pages ──────────────────────────────
const AdminLayout       = lazy(() => import('./pages/admin/AdminLayout'));
const AdminThemes       = lazy(() => import('./pages/admin/Themes'));
const AdminDashboard    = lazy(() => import('./pages/admin/Dashboard'));
const AdminProducts     = lazy(() => import('./pages/admin/Products'));
const AdminOrders       = lazy(() => import('./pages/admin/Orders'));
const AdminUsers        = lazy(() => import('./pages/admin/Users'));
const AdminAnalytics    = lazy(() => import('./pages/admin/Analytics'));
const AdminCategories   = lazy(() => import('./pages/admin/Categories'));
const AdminBulkImport   = lazy(() => import('./pages/admin/BulkImport'));
const AdminNotifications= lazy(() => import('./pages/admin/Notifications'));
const AdminApprovals    = lazy(() => import('./pages/admin/Approvals'));
const AdminSellers      = lazy(() => import('./pages/admin/Sellers'));
const AdminExpenses     = lazy(() => import('./pages/admin/Expenses'));
const AdminAdmins       = lazy(() => import('./pages/admin/Admins'));
const AdminSettlements  = lazy(() => import('./pages/admin/Settlements'));
const AdminEnquiries    = lazy(() => import('./pages/admin/Enquiries'));
const AdminSettings     = lazy(() => import('./pages/admin/Settings'));
const AdminActivityLog  = lazy(() => import('./pages/admin/ActivityLog'));
const AdminSellerOrders = lazy(() => import('./pages/admin/SellerOrders'));
const AdminVisitors     = lazy(() => import('./pages/admin/Visitors'));
const AdminMessages     = lazy(() => import('./pages/admin/Messages'));
const AdminUzhavar      = lazy(() => import('./pages/admin/UzhavarAdmin'));
const AdminKoyambedu    = lazy(() => import('./pages/admin/KoyambeduAdmin'));
const AdminKoyambeduInventory = lazy(() => import('./pages/admin/KoyambeduInventory'));
const AdminFruitBaskets       = lazy(() => import('./pages/admin/FruitBasketAdmin'));
const KoyambeduRates          = lazy(() => import('./pages/KoyambeduRates'));
const AdminExpress            = lazy(() => import('./pages/admin/ExpressAdmin'));
const AdminA88                = lazy(() => import('./pages/admin/A88Admin'));
const ExpressLocationPicker   = lazy(() => import('./pages/express/ExpressLocationPicker'));
const ExpressShop             = lazy(() => import('./pages/express/ExpressShop'));
const ExpressProductDetail    = lazy(() => import('./pages/express/ExpressProductDetail'));
const ExpressCheckout         = lazy(() => import('./pages/express/ExpressCheckout'));
const ExpressMyOrders         = lazy(() => import('./pages/express/ExpressMyOrders'));
const ExpressInvoice          = lazy(() => import('./pages/express/ExpressInvoice'));
const ExpressManagerLogin     = lazy(() => import('./pages/express/manager/ExpressManagerLogin'));
const ExpressManagerDashboard = lazy(() => import('./pages/express/manager/ExpressManagerDashboard'));
const ExpressOwnerDashboard   = lazy(() => import('./pages/express/manager/ExpressOwnerDashboard'));
const ProcurementLogin  = lazy(() => import('./pages/koyambedu/ProcurementLogin'));
const ProcurementPortal = lazy(() => import('./pages/koyambedu/ProcurementPortal'));
const ExpressPOSLogin         = lazy(() => import('./pages/express/pos/ExpressPOSLogin'));
const ExpressPOSTerminal      = lazy(() => import('./pages/express/pos/ExpressPOSTerminal'));

// Tiny, non-lazy entry gate for "/express" — per the rule that once a
// customer has already pinned/selected their Express store, they should
// never be forced to re-pin it just to open the app again. Reads the same
// localStorage key ExpressCartContext persists to, synchronously, so there
// is no flash of the location picker before redirecting to the shop.
function ExpressEntry() {
  let hasStore = false;
  try { hasStore = !!JSON.parse(localStorage.getItem('express_selected_store') || 'null')?._id; } catch { /* ignore */ }
  // The shop itself finds the customer's current location (and falls back to the picker if it can't)
  return <Navigate to="/express/shop" replace />;
}
const AdminCoupons         = lazy(() => import('./pages/admin/Coupons'));
const AdminWhatsAppInbox   = lazy(() => import('./pages/admin/WhatsAppInbox'));

// ── Koyambedu Daily pages ─────────────────────
const KoyambeduHome         = lazy(() => import('./pages/koyambedu/KoyambeduHome'));
const KoyambeduChoose       = lazy(() => import('./pages/koyambedu/KoyambeduChoose'));
const KoyambeduPolicy       = lazy(() => import('./pages/koyambedu/KoyambeduPolicy'));
const KoyambeduShop         = lazy(() => import('./pages/koyambedu/KoyambeduShop'));
const KoyambeduProductDetail= lazy(() => import('./pages/koyambedu/KoyambeduProductDetail'));
const KoyambeduCart             = lazy(() => import('./pages/koyambedu/KoyambeduCart'));
const KoyambeduCheckout         = lazy(() => import('./pages/koyambedu/KoyambeduCheckout'));
// KoyambeduOrders / KoyambeduOrderDetail retired — unified Orders module handles these
const KoyambeduWallet           = lazy(() => import('./pages/koyambedu/KoyambeduWallet'));
const KoyambeduLocationPicker   = lazy(() => import('./pages/koyambedu/KoyambeduLocationPicker'));
const KoyambeduSellerRegister      = lazy(() => import('./pages/koyambedu/seller/KoyambeduSellerRegister'));
const KoyambeduSellerDashboard     = lazy(() => import('./pages/koyambedu/seller/KoyambeduSellerDashboard'));
const KoyambeduSellerProducts      = lazy(() => import('./pages/koyambedu/seller/KoyambeduSellerProducts'));
const KoyambeduSellerAdminDashboard= lazy(() => import('./pages/koyambedu/seller-admin/KoyambeduSellerAdminDashboard'));
const KoyambeduSellerAdminOrders   = lazy(() => import('./pages/koyambedu/seller-admin/KoyambeduSellerAdminOrders'));
const KoyambeduDailyPrice          = lazy(() => import('./pages/koyambedu/seller-admin/KoyambeduDailyPrice'));
const KoyambeduReports             = lazy(() => import('./pages/koyambedu/seller-admin/KoyambeduReports'));
const KoyambeduSpecialRequests     = lazy(() => import('./pages/koyambedu/seller-admin/KoyambeduSpecialRequests'));

// ── Fruit Baskets & Hampers pages ─────────────
// Standalone vertical: own catalog, own checkout, own orders list — no
// shared cart/checkout with Koyambedu or any other vertical.
const FruitBasketShop      = lazy(() => import('./pages/fruitbaskets/FruitBasketShop'));
const FruitBasketProductDetail = lazy(() => import('./pages/fruitbaskets/FruitBasketProductDetail'));
const FruitBasketCheckout  = lazy(() => import('./pages/fruitbaskets/FruitBasketCheckout'));
const FruitBasketMyOrders  = lazy(() => import('./pages/fruitbaskets/FruitBasketMyOrders'));

// ── Farmer Fresh pages ───────────────────────
const UzhavarHome       = lazy(() => import('./pages/uzhavar/UzhavarHome'));
const FarmerDetail      = lazy(() => import('./pages/uzhavar/FarmerDetail'));
const FarmerDashboard   = lazy(() => import('./pages/uzhavar/FarmerDashboard'));
const FarmerRegister    = lazy(() => import('./pages/uzhavar/FarmerRegister'));
// MyUzhavarOrders retired — unified Orders module handles these
const UzhavarSubscribe  = lazy(() => import('./pages/uzhavar/UzhavarSubscribe'));

// ── EptoFresh Proteins pages ──────────────────
const EptoFreshHome            = lazy(() => import('./pages/eptofresh/EptoFreshHome'));
const EptoFreshShop            = lazy(() => import('./pages/eptofresh/EptoFreshShop'));
const EptoFreshCart            = lazy(() => import('./pages/eptofresh/EptoFreshCart'));
const EptoFreshCheckout        = lazy(() => import('./pages/eptofresh/EptoFreshCheckout'));
// EptoFreshOrders / EptoFreshOrderDetail retired — unified Orders module handles these
const EptoFreshInvoice         = lazy(() => import('./pages/eptofresh/EptoFreshInvoice'));
const EptoFreshTracking        = lazy(() => import('./pages/eptofresh/EptoFreshTracking'));
const EptoFreshSellerRegister  = lazy(() => import('./pages/eptofresh/seller/EptoFreshSellerRegister'));
const EptoFreshSellerDashboard = lazy(() => import('./pages/eptofresh/seller/EptoFreshSellerDashboard'));
const EptoFreshSellerProducts  = lazy(() => import('./pages/eptofresh/seller/EptoFreshSellerProducts'));
const EptoFreshSellerOrders    = lazy(() => import('./pages/eptofresh/seller/EptoFreshSellerOrders'));
const EptoFreshSellerOrderDetail = lazy(() => import('./pages/eptofresh/seller/EptoFreshSellerOrders').then(m => ({ default: m.EptoFreshSellerOrderDetail })));
const EptoFreshSellerPayouts   = lazy(() => import('./pages/eptofresh/seller/EptoFreshSellerPayouts'));
const EptoFreshAdmin                  = lazy(() => import('./pages/eptofresh/admin/EptoFreshAdmin'));
const EptoFreshLocationPicker         = lazy(() => import('./pages/eptofresh/EptoFreshLocationPicker').then(m => ({ default: m.EptoFreshLocationPicker })));
const EptoFreshSellerLocationPicker   = lazy(() => import('./pages/eptofresh/seller/EptoFreshSellerLocationPicker'));

// ── Seller pages ─────────────────────────────
const SellerLayout  = lazy(() => import('./pages/seller/SellerLayout'));
const SellerDashboard = lazy(() => import('./pages/seller/Dashboard'));
const SellerProducts  = lazy(() => import('./pages/seller/Products'));
const SellerProductForm = lazy(() => import('./pages/seller/ProductForm'));
const SellerOrders    = lazy(() => import('./pages/seller/Orders'));
const SellerProfile   = lazy(() => import('./pages/seller/Profile'));
const SellerMessages  = lazy(() => import('./pages/seller/Messages'));
const SellerSuppliers = lazy(() => import('./pages/seller/Suppliers'));

// ── Route guards ─────────────────────────────
const ProtectedRoute = ({ children }) => {
  const { isLoggedIn, loading } = useAuth();
  if (loading) return <Loader />;
  return isLoggedIn ? children : <Navigate to="/login" replace />;
};

const AdminRoute = ({ children }) => {
  const { isAdmin, loading } = useAuth();
  if (loading) return <Loader />;
  return isAdmin ? children : <Navigate to="/" replace />;
};

const SellerRoute = ({ children }) => {
  const { user, loading } = useAuth();
  if (loading) return <Loader />;
  if (!user) return <Navigate to="/login" replace />;
  if (!['seller', 'admin', 'superAdmin'].includes(user.role)) return <Navigate to="/" replace />;
  return children;
};

// AI assistant is controlled by Super Admin (Dev Settings → "AI shopping assistant"); off by default.
function AIAssistantGate() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let alive = true;
    api.get('/settings').then(({ data }) => { if (alive) setOn(!!data.settings?.aiAssistantEnabled); }).catch(() => {});
    return () => { alive = false; };
  }, []);
  return on ? <AIAssistant /> : null;
}

// Redirect to home on fresh app open so the app never lands on login
// sessionStorage is wiped when the app/tab is closed — perfect for detecting fresh opens
// Express Store Manager and POS terminal screens are locked-down staff work
// tools (a manager logging inventory, a POS operator billing a customer),
// not customer-facing shopping pages — none of the app's customer chrome

// (bottom shopping nav, AI shopping assistant, WhatsApp float, PWA install
// prompt, compare bar) should be reachable from them, so staff on a shared
// counter device can't wander off into the storefront.
const isExpressStaffScreen = (pathname) =>
  pathname.startsWith('/express/manager') || pathname.startsWith('/express/owner') || pathname.startsWith('/express/pos') || pathname.startsWith('/procurement');

function GlobalBottomNav() {
  const { pathname } = useLocation();
  // Hide on admin, seller portal, koyambedu seller/admin, eptofresh seller,
  // and Express Store Manager / POS staff screens — those are locked-down
  // work terminals, not customer shopping pages, so links to Home/
  // Categories/Cart/Orders/Profile have no business appearing there.
  const hidden = pathname.startsWith('/admin') ||
                 pathname.startsWith('/seller') ||
                 pathname.startsWith('/koyambedu/seller') ||
                 pathname.startsWith('/koyambedu/seller-admin') ||
                 pathname.startsWith('/eptofresh/seller') ||
                 isExpressStaffScreen(pathname) ||
                 pathname === '/eptofresh/location' ||
                 // Focused purchase flows: the page's own CTA bar must
                 // never compete with the bottom nav for the same space
                 pathname === '/koyambedu/cart' ||
                 pathname === '/koyambedu/checkout' ||
                 pathname === '/eptofresh/checkout' ||
                 pathname === '/fruitbaskets/checkout' ||
                 pathname === '/checkout';
  if (hidden) return null;
  return <BottomNav />;
}

// Everyone (signed in or not) gets their CURRENT location as the app-wide delivery location on first visit, and it is
// refreshed quietly while it is still "current". A saved address / map pin the customer chose is never overwritten.
function AutoLocate() {
  const { pathname } = useLocation();
  useEffect(() => {
    if (/^\/(admin|owner|procurement|seller|login|register)/.test(pathname)) return;
    const cur = getDeliveryLocation();
    if (cur && cur.source !== 'current') return;                         // customer's own choice stays
    if (cur && Date.now() - (cur.at || 0) < 10 * 60 * 1000) return;       // fresh enough
    let cancelled = false;
    getDeviceLocation({ timeout: 8000, maximumAge: 5 * 60 * 1000, highAccuracy: false }).then(async ({ lat, lng }) => {
      if (cancelled) return;
      const label = await reverseShort(lat, lng);
      const again = getDeliveryLocation();
      if (cancelled || (again && again.source !== 'current')) return;    // they picked something while we were locating
      setDeliveryLocation({ source: 'current', label: label || again?.label || 'Current location', lat, lng, auto: true });
    }).catch(() => { /* denied / unavailable: they can set it from the Location menu */ });
    return () => { cancelled = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname === '/' || pathname.startsWith('/express') || pathname.startsWith('/koyambedu')]);
  return null;
}

function AppRoutes() {
  // Keying by pathname re-runs the entrance animation on every navigation
  const { pathname } = useLocation();
  return (
    <>
      <AutoLocate />
      <ViewAsBanner />
      <FestivalTheme />
      <Suspense fallback={<Loader />}>
        <div key={pathname} className="route-anim">
        <Routes>
          {/* Public */}
          <Route path="/"              element={<HomeTabs />} />
          <Route path="/categories"    element={<Categories />} />
          <Route path="/wholesale-chennai" element={<WholesaleChennai />} />
          <Route path="/shop"          element={<Shop />} />
          <Route path="/search"        element={<SearchResults />} />
          <Route path="/shop/:category"element={<Shop />} />
          <Route path="/product/:slug" element={<ProductPage />} />
          <Route path="/store/:sellerId" element={<SellerStore />} />
          <Route path="/cart"          element={<Cart />} />
          <Route path="/login"         element={<Login />} />
          <Route path="/compare"       element={<Compare />} />
          <Route path="/contact"         element={<Contact />} />
          <Route path="/about"           element={<About />} />
          <Route path="/faq"             element={<FAQ />} />
          <Route path="/shipping-policy" element={<ShippingPolicy />} />
          <Route path="/return-policy"   element={<ReturnPolicy />} />
          <Route path="/privacy-policy"  element={<PrivacyPolicy />} />
          <Route path="/terms-of-service"element={<TermsOfService />} />
          <Route path="/delete-account"  element={<DeleteAccount />} />
          {/* Product preview — requires seller/admin login */}
          <Route path="/preview/:id"   element={<ProtectedRoute><ProductPreview /></ProtectedRoute>} />

          {/* Protected customer */}
          <Route path="/checkout" element={<ProtectedRoute><Checkout /></ProtectedRoute>} />
          <Route path="/orders"                element={<ProtectedRoute><Orders /></ProtectedRoute>} />
          <Route path="/orders/:vertical/:id"  element={<ProtectedRoute><UnifiedOrderDetail /></ProtectedRoute>} />
          <Route path="/profile"  element={<ProtectedRoute><Profile /></ProtectedRoute>} />
          <Route path="/wishlist" element={<ProtectedRoute><Wishlist /></ProtectedRoute>} />
          <Route path="/invoice/:id" element={<ProtectedRoute><InvoiceView /></ProtectedRoute>} />

          {/* Seller portal */}
          <Route path="/seller" element={<SellerRoute><SellerLayout /></SellerRoute>}>
            <Route index element={<Navigate to="/seller/dashboard" replace />} />
            <Route path="dashboard"        element={<SellerDashboard />} />
            <Route path="products"         element={<SellerProducts />} />
            <Route path="products/add"     element={<SellerProductForm />} />
            <Route path="products/:id"     element={<SellerProductForm />} />
            <Route path="orders"           element={<SellerOrders />} />
            <Route path="messages"         element={<SellerMessages />} />
            <Route path="suppliers"        element={<SellerSuppliers />} />
            <Route path="profile"          element={<SellerProfile />} />
          </Route>

          {/* Admin panel */}
          <Route path="/admin" element={<AdminRoute><AdminLayout /></AdminRoute>}>
            <Route index                   element={<AdminDashboard />} />
            <Route path="products"         element={<AdminProducts />} />
            <Route path="approvals"        element={<AdminApprovals />} />
            <Route path="sellers"          element={<AdminSellers />} />
            <Route path="sellers/:sellerId/orders" element={<AdminSellerOrders />} />
            <Route path="orders"           element={<AdminOrders />} />
            <Route path="users"            element={<AdminUsers />} />
            <Route path="analytics"        element={<AdminAnalytics />} />
            <Route path="categories"       element={<AdminCategories />} />
            <Route path="expenses"         element={<AdminExpenses />} />
            <Route path="settlements"      element={<AdminSettlements />} />
            <Route path="enquiries"        element={<AdminEnquiries />} />
            <Route path="admins"           element={<AdminAdmins />} />
            <Route path="bulk-import"      element={<AdminBulkImport />} />
            <Route path="notifications"    element={<AdminNotifications />} />
            <Route path="activity-log"     element={<AdminActivityLog />} />
            <Route path="visitors"         element={<AdminVisitors />} />
            <Route path="settings"         element={<AdminSettings />} />
            <Route path="messages"         element={<AdminMessages />} />
            <Route path="uzhavar"          element={<AdminUzhavar />} />
            <Route path="koyambedu"        element={<AdminKoyambedu />} />
            <Route path="koyambedu/inventory" element={<AdminKoyambeduInventory />} />
            <Route path="fruitbaskets"     element={<AdminFruitBaskets />} />
            <Route path="express"          element={<AdminExpress />} />
            <Route path="a88"              element={<AdminA88 />} />
            <Route path="coupons"          element={<AdminCoupons />} />
            <Route path="themes"           element={<AdminThemes />} />
            <Route path="whatsapp-inbox"   element={<AdminWhatsAppInbox />} />
          </Route>

          {/* ── Koyambedu Daily ─────────────────── */}
          <Route path="/koyambedu-rates"                     element={<KoyambeduRates />} />
          <Route path="/koyambedu"                           element={<KoyambeduHome />} />
          <Route path="/koyambedu/choose"                    element={<KoyambeduChoose />} />
          <Route path="/koyambedu/policy"                    element={<KoyambeduPolicy />} />
          <Route path="/koyambedu/location"                  element={<KoyambeduLocationPicker />} />
          <Route path="/koyambedu/shop"                      element={<KoyambeduShop />} />
          <Route path="/koyambedu/product/:productId"        element={<KoyambeduProductDetail />} />
          <Route path="/koyambedu/cart"                      element={<KoyambeduCart />} />
          <Route path="/koyambedu/checkout"                  element={<KoyambeduCheckout />} />
          {/* Legacy → unified Orders module */}
          <Route path="/koyambedu/orders"                    element={<Navigate to="/orders?tab=koyambedu" replace />} />
          <Route path="/koyambedu/orders/:orderId"           element={<RedirectOrderDetail vertical="koyambedu" />} />
          <Route path="/koyambedu/wallet"                    element={<ProtectedRoute><KoyambeduWallet /></ProtectedRoute>} />
          <Route path="/koyambedu/seller"                    element={<ProtectedRoute><KoyambeduSellerDashboard /></ProtectedRoute>} />
          <Route path="/koyambedu/seller/register"           element={<ProtectedRoute><KoyambeduSellerRegister /></ProtectedRoute>} />
          <Route path="/koyambedu/seller/products"           element={<ProtectedRoute><KoyambeduSellerProducts /></ProtectedRoute>} />
          <Route path="/koyambedu/seller-admin"                    element={<ProtectedRoute><KoyambeduSellerAdminDashboard /></ProtectedRoute>} />
          <Route path="/koyambedu/seller-admin/orders"           element={<ProtectedRoute><KoyambeduSellerAdminOrders /></ProtectedRoute>} />
          <Route path="/koyambedu/seller-admin/daily-price"        element={<ProtectedRoute><KoyambeduDailyPrice /></ProtectedRoute>} />
          <Route path="/koyambedu/seller-admin/reports"            element={<ProtectedRoute><KoyambeduReports /></ProtectedRoute>} />
          <Route path="/koyambedu/seller-admin/special-requests"   element={<ProtectedRoute><KoyambeduSpecialRequests /></ProtectedRoute>} />

          {/* ── Fruit Baskets & Hampers — standalone vertical ─────── */}
          <Route path="/fruitbaskets"                    element={<FruitBasketShop />} />
          <Route path="/fruitbaskets/product/:idOrSlug"  element={<FruitBasketProductDetail />} />
          <Route path="/fruitbaskets/checkout"           element={<ProtectedRoute><FruitBasketCheckout /></ProtectedRoute>} />
          <Route path="/fruitbaskets/my-orders"          element={<ProtectedRoute><FruitBasketMyOrders /></ProtectedRoute>} />

          {/* ── Eptomart Express — standalone vertical (Phase 2: browse only, no checkout yet) ── */}
          <Route path="/express"           element={<ExpressEntry />} />
          <Route path="/express/location"  element={<ExpressLocationPicker />} />
          <Route path="/express/shop"      element={<ExpressShop />} />
          <Route path="/express/product/:productId" element={<ExpressProductDetail />} />
          <Route path="/express/checkout"  element={<ProtectedRoute><ExpressCheckout /></ProtectedRoute>} />
          <Route path="/express/my-orders" element={<ProtectedRoute><ExpressMyOrders /></ProtectedRoute>} />
          <Route path="/express/invoice/:orderId" element={<ProtectedRoute><ExpressInvoice /></ProtectedRoute>} />
          <Route path="/express/manager/login" element={<ExpressManagerLogin />} />
          <Route path="/express/manager"       element={<ExpressManagerDashboard />} />
          <Route path="/express/owner"         element={<ExpressOwnerDashboard />} />
          <Route path="/procurement/login" element={<ProcurementLogin />} />
          <Route path="/procurement"       element={<ProcurementPortal />} />
          <Route path="/express/pos/login" element={<ExpressPOSLogin />} />
          <Route path="/express/pos"       element={<ExpressPOSTerminal />} />

          {/* ── Farmer Fresh ───────────────────── */}
          <Route path="/uzhavar"                    element={<UzhavarHome />} />
          <Route path="/uzhavar/farmer/register"    element={<ProtectedRoute><FarmerRegister /></ProtectedRoute>} />
          <Route path="/uzhavar/farmer/:farmerId"   element={<FarmerDetail />} />
          <Route path="/uzhavar/farmer"             element={<ProtectedRoute><FarmerDashboard /></ProtectedRoute>} />
          {/* Legacy → unified Orders module (also fixes previously broken /uzhavar/orders link) */}
          <Route path="/uzhavar/my-orders"          element={<Navigate to="/orders?tab=uzhavar" replace />} />
          <Route path="/uzhavar/orders"             element={<Navigate to="/orders?tab=uzhavar" replace />} />
          <Route path="/uzhavar/subscribe"          element={<UzhavarSubscribe />} />

          {/* ── EptoFresh Proteins ──────────────── */}
          <Route path="/eptofresh"                              element={<EptoFreshHome />} />
          <Route path="/eptofresh/location"                     element={<EptoFreshLocationPicker />} />
          <Route path="/eptofresh/shop/:sellerId"               element={<EptoFreshShop />} />
          <Route path="/eptofresh/cart"                         element={<ProtectedRoute><EptoFreshCart /></ProtectedRoute>} />
          <Route path="/eptofresh/checkout"                     element={<ProtectedRoute><EptoFreshCheckout /></ProtectedRoute>} />
          {/* Legacy → unified Orders module (live tracking page retained) */}
          <Route path="/eptofresh/orders"                       element={<Navigate to="/orders?tab=eptofresh" replace />} />
          <Route path="/eptofresh/orders/:orderId"              element={<RedirectOrderDetail vertical="eptofresh" />} />
          <Route path="/eptofresh/orders/:orderId/invoice"      element={<ProtectedRoute><EptoFreshInvoice /></ProtectedRoute>} />
          <Route path="/eptofresh/orders/:orderId/tracking"     element={<ProtectedRoute><EptoFreshTracking /></ProtectedRoute>} />
          <Route path="/eptofresh/seller/register"              element={<ProtectedRoute><EptoFreshSellerRegister /></ProtectedRoute>} />
          <Route path="/eptofresh/seller/location"              element={<ProtectedRoute><EptoFreshSellerLocationPicker /></ProtectedRoute>} />
          <Route path="/eptofresh/seller"                       element={<ProtectedRoute><EptoFreshSellerDashboard /></ProtectedRoute>} />
          <Route path="/eptofresh/seller/products"              element={<ProtectedRoute><EptoFreshSellerProducts /></ProtectedRoute>} />
          <Route path="/eptofresh/seller/orders"                element={<ProtectedRoute><EptoFreshSellerOrders /></ProtectedRoute>} />
          <Route path="/eptofresh/seller/orders/:orderId"       element={<ProtectedRoute><EptoFreshSellerOrderDetail /></ProtectedRoute>} />
          <Route path="/eptofresh/seller/payouts"               element={<ProtectedRoute><EptoFreshSellerPayouts /></ProtectedRoute>} />
          <Route path="/admin/eptofresh"                        element={<AdminRoute><EptoFreshAdmin /></AdminRoute>} />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        </div>
      </Suspense>

      <GlobalBottomNav />
      <KoyambeduActivityTracker />
      {!isExpressStaffScreen(useLocation().pathname) && <CompareBar />}
      {!useLocation().pathname.startsWith('/koyambedu') && !isExpressStaffScreen(useLocation().pathname) && <AIAssistantGate />}
      {!isExpressStaffScreen(useLocation().pathname) && <WhatsAppFloat />}
      {/* Was built but never mounted anywhere — meant no one was ever asked
          for push permission, so no offer/order-update notification could
          ever reach anyone regardless of anything else being configured
          correctly. Self-contained: dismissible, session-gated, no-op if
          push isn't supported. */}
    </>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <CartProvider>
        <WishlistProvider>
          <CompareProvider>
            <KoyambeduCartProvider>
              <EptoFreshCartProvider>
                <FruitBasketCartProvider>
                  <ExpressCartProvider>
                    <AppRoutes />
                  </ExpressCartProvider>
                </FruitBasketCartProvider>
              </EptoFreshCartProvider>
            </KoyambeduCartProvider>
          </CompareProvider>
        </WishlistProvider>
      </CartProvider>
    </AuthProvider>
  );
}
