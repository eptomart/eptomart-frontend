// ============================================
// Wholesale market (city) the customer is shopping in.
// • One live market (today): nothing changes — everything looks and works as before.
// • Several live markets: the city is picked from the saved delivery location, or the customer chooses once (and can change it).
// ============================================
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import api from '../utils/api';
import { getCustomerMarket, setCustomerMarket } from '../utils/market';

const MarketContext = createContext({ market: null, markets: [], multi: false, choose: () => {}, openPicker: () => {} });
export const useMarket = () => useContext(MarketContext);

export function MarketProvider({ children }) {
  const [markets, setMarkets] = useState([]);
  const [market, setMarket] = useState(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [comingSoon, setComingSoon] = useState(false);
  const { pathname } = useLocation();

  const choose = useCallback((m) => { setCustomerMarket(m); setMarket(m); setPickerOpen(false); setComingSoon(false); window.dispatchEvent(new Event('market-changed')); }, []);

  useEffect(() => {
    let off = false;
    api.get('/markets/public').then(async ({ data }) => {
      if (off) return;
      const list = data.markets || [];
      setMarkets(list);
      if (!list.length) return;
      const def = list.find(m => m.isDefault) || list[0];
      if (!data.enabled || list.length === 1) { setMarket(def); return; }
      const saved = getCustomerMarket();
      const hit = saved && list.find(m => String(m._id) === String(saved._id));
      if (hit) { setMarket(hit); return; }
      // No saved city → try the saved delivery location
      let coords = null; try { coords = JSON.parse(localStorage.getItem('kbd_coords') || 'null'); } catch { /* ignore */ }
      if (coords?.lat != null) {
        try {
          const r = await api.get('/markets/resolve', { params: { lat: coords.lat, lng: coords.lng } });
          if (r.data.market) { const m = list.find(x => String(x._id) === String(r.data.market._id)); if (m) { choose(m); return; } }
          setComingSoon(!!r.data.comingSoon);
        } catch { /* fall through to the picker */ }
      }
      setMarket(def); setPickerOpen(true);
    }).catch(() => {});
    return () => { off = true; };
  }, [choose]);

  const multi = markets.length > 1;
  const value = useMemo(() => ({ market, markets, multi, choose, openPicker: () => setPickerOpen(true) }), [market, markets, multi, choose]);
  const showPicker = multi && pickerOpen && (pathname === '/' || pathname.startsWith('/koyambedu'));

  return (
    <MarketContext.Provider value={value}>
      {children}
      {showPicker && (
        <div className="fixed inset-0 z-[9995] bg-black/50 flex items-end sm:items-center justify-center" onClick={() => setPickerOpen(false)}>
          <div className="bg-white w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl p-5" onClick={e => e.stopPropagation()}>
            <p className="text-lg font-black text-gray-900">Choose your city</p>
            <p className="text-xs text-gray-500 mb-3">{comingSoon ? "We're not in your area yet — pick the nearest market to browse." : 'Wholesale prices and delivery are set per market.'}</p>
            <div className="grid gap-2">
              {markets.map(m => (
                <button key={m._id} onClick={() => choose(m)}
                  className={`flex items-center gap-3 border rounded-2xl p-3 text-left ${market && String(market._id) === String(m._id) ? 'border-emerald-500 bg-emerald-50' : 'border-gray-200'}`}>
                  {m.heroImage ? <img src={m.heroImage} alt="" className="w-12 h-12 rounded-xl object-cover" /> : <span className="w-12 h-12 rounded-xl bg-emerald-100 flex items-center justify-center text-xl">🥬</span>}
                  <span><span className="block font-bold text-gray-900">{m.brandName || `${m.city} Daily`}</span><span className="block text-xs text-gray-500">{m.city}{m.state ? `, ${m.state}` : ''}</span></span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </MarketContext.Provider>
  );
}
