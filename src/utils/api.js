// ============================================
// AXIOS INSTANCE — API Client
// ============================================
import axios from 'axios';
import toast from 'react-hot-toast';
import { getViewAs, isViewAsUrl, isViewAsPaymentBlocked } from './viewAsCustomer';
import { marketHeaderFor } from './market';

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: { 'Content-Type': 'application/json' },
  // Without a timeout, a request on a flaky mobile connection (far more
  // common inside the installed app's webview than a desktop Chrome tab)
  // can hang indefinitely with neither a resolved response nor a rejection
  // — e.g. Express checkout's "Calculating price…" spinner never clearing
  // and never showing an error either. 20s is generous enough for a slow
  // connection while still eventually surfacing a failure.
  timeout: 20000,
});

// Request interceptor — attach JWT
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('eptomart_token');
    if (token) config.headers.Authorization = `Bearer ${token}`;

    // Multi-market Koyambedu Daily: tell the server which city's market this call is for
    try { const mk = marketHeaderFor(String(config.url || '')); if (mk) config.headers['x-market-id'] = mk; } catch (_) {}

    // Attach session ID for analytics
    let sessionId = sessionStorage.getItem('eptomart_session');
    if (!sessionId) {
      sessionId = crypto.randomUUID?.() || Math.random().toString(36).slice(2);
      sessionStorage.setItem('eptomart_session', sessionId);
    }
    config.headers['x-session-id'] = sessionId;

    // Super admin "acting as seller" for Proteins seller-panel calls
    try {
      const actAs = sessionStorage.getItem('epf_act_as');
      if (actAs && String(config.url || '').startsWith('/eptofresh/seller')) config.headers['x-epf-seller-id'] = actAs;
    } catch (_) {}

    // Super admin "view as customer": serve every customer screen as that
    // customer; only payment / order placement is refused.
    try {
      const va = getViewAs();
      if (va) {
        const url = String(config.url || '');
        if (isViewAsPaymentBlocked(config.method, url)) {
          toast.error('Payment is disabled in admin view');
          return Promise.reject(new axios.Cancel('view-as-payment'));
        }
        if (isViewAsUrl(url)) config.headers['x-view-as-user'] = va.id;
      }
    } catch (_) {}

    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor — handle errors
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (axios.isCancel(error)) return Promise.reject(error); // blocked on purpose (view-as-customer)
    const message = error.response?.data?.message || 'Something went wrong';

    if (error.response?.status === 401) {
      localStorage.removeItem('eptomart_token');
      // Only force login on protected pages — public pages (home, shop,
      // product, etc.) should keep working as a logged-out visitor.
      const PROTECTED_PREFIXES = [
        '/orders', '/profile', '/checkout', '/wishlist',
        '/eptofresh/orders', '/eptofresh/checkout',
        '/koyambedu/orders', '/koyambedu/checkout',
        '/uzhavar/my-orders',
        '/express/checkout', '/express/my-orders',
        '/seller', '/admin',
      ];
      const path = window.location.pathname;
      const onProtectedPage = PROTECTED_PREFIXES.some(p => path.startsWith(p));
      if (onProtectedPage && !path.includes('/login')) {
        window.location.href = '/login';
      }
    } else if (error.response?.status === 429) {
      toast.error('Too many requests. Please wait a moment.');
    } else if (error.response?.status >= 500 && error.config?.responseType !== 'blob') {
      toast.error('Server error. Please try again later.');
    }

    return Promise.reject({ ...error, message });
  }
);

export default api;
