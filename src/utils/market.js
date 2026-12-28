// Which wholesale market the app is talking to. Customers: the city they picked (localStorage). Staff opening a market: sessionStorage.
const CUSTOMER_KEY = 'kbd_market';
const ADMIN_KEY = 'kbd_admin_market';

export const getCustomerMarket = () => { try { return JSON.parse(localStorage.getItem(CUSTOMER_KEY) || 'null'); } catch { return null; } };
export const setCustomerMarket = (m) => { try { m ? localStorage.setItem(CUSTOMER_KEY, JSON.stringify({ _id: m._id, slug: m.slug })) : localStorage.removeItem(CUSTOMER_KEY); } catch { /* ignore */ } };
export const getAdminMarket = () => { try { return JSON.parse(sessionStorage.getItem(ADMIN_KEY) || 'null'); } catch { return null; } };
export const setAdminMarket = (m) => { try { m ? sessionStorage.setItem(ADMIN_KEY, JSON.stringify({ _id: m._id, slug: m.slug, name: m.name })) : sessionStorage.removeItem(ADMIN_KEY); } catch { /* ignore */ } };

// Header value for a Koyambedu API call. Staff screens use the market they opened; customer screens use the city they chose.
export function marketHeaderFor(url = '') {
  if (!String(url).startsWith('/koyambedu')) return null;
  const staff = /^\/koyambedu\/(admin|procurement|seller)/.test(url);
  const m = staff ? getAdminMarket() : getCustomerMarket();
  return m?._id || null;
}
