// ============================================
// CATEGORIES PAGE (bottom-nav "Categories")
// Only the two grocery stores: Koyambedu Daily (wholesale) and Eptomart Express (same-day).
// ============================================
import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { FiChevronRight, FiGrid, FiMapPin } from 'react-icons/fi';
import Navbar from '../components/common/Navbar';
import BottomNav from '../components/common/BottomNav';
import api from '../utils/api';
import { useExpressCart } from '../context/ExpressCartContext';

const PALETTE = ['#fff7ed', '#fdf4ff', '#ecfeff', '#f0fdf4', '#fefce8', '#fff1f2', '#eff6ff', '#fdf2f8', '#f0fdfa', '#fafaf9'];

const Skeleton = () => (
  <div className="bg-white rounded-2xl border border-gray-100 p-4 animate-pulse flex flex-col items-center gap-2">
    <div className="w-14 h-14 rounded-2xl bg-gray-100" />
    <div className="h-3 bg-gray-100 rounded w-3/4" />
  </div>
);

const Tile = ({ to, bg, image, fallback, name, sub }) => (
  <Link to={to} className="flex flex-col items-center gap-2 rounded-2xl p-3 border border-gray-100 bg-white active:scale-95 transition-all hover:shadow-sm text-center">
    <div className="w-14 h-14 rounded-xl flex items-center justify-center text-2xl shadow-sm overflow-hidden" style={{ background: bg }}>
      {image ? <img src={image} alt="" className="w-full h-full object-cover" loading="lazy" /> : fallback}
    </div>
    <p className="text-[12px] font-bold text-gray-800 leading-tight line-clamp-2">{name}</p>
    {sub && <p className="text-[10px] text-gray-400 -mt-1">{sub}</p>}
  </Link>
);

export default function Categories() {
  const { selectedStore } = useExpressCart();
  const [tab, setTab] = useState('koyambedu');

  const [kbd, setKbd] = useState([]);
  const [kbdLoading, setKbdLoading] = useState(true);
  useEffect(() => {
    api.get('/koyambedu/categories').then(r => setKbd(r.data.categories || [])).catch(() => {}).finally(() => setKbdLoading(false));
  }, []);

  const [exp, setExp] = useState([]);
  const [expLoading, setExpLoading] = useState(false);
  const storeId = selectedStore?._id;
  useEffect(() => {
    if (tab !== 'express' || !storeId) return;
    let live = true; setExpLoading(true);
    api.get(`/express/stores/${storeId}/categories`).then(r => live && setExp(r.data.categories || [])).catch(() => live && setExp([])).finally(() => live && setExpLoading(false));
    return () => { live = false; };
  }, [tab, storeId]);

  const TabBtn = ({ id, label, on, off, border }) => (
    <button onClick={() => setTab(id)} className="flex-1 py-2.5 rounded-xl text-sm font-extrabold transition-all"
      style={{ background: tab === id ? on : off, color: tab === id ? '#fff' : on, border: `1.5px solid ${tab === id ? on : border}` }}>{label}</button>
  );

  return (
    <>
      <Helmet>
        <title>Categories — Koyambedu Daily & Eptomart Express</title>
        <meta name="description" content="Browse categories from Koyambedu Daily wholesale and Eptomart Express same-day delivery." />
      </Helmet>
      <Navbar />
      <main className="min-h-screen bg-[#f5f5f7] pb-28">
        <div className="max-w-2xl mx-auto px-4 pt-5">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 rounded-2xl bg-orange-100 flex items-center justify-center shrink-0"><FiGrid size={20} className="text-orange-500" /></div>
            <h1 className="text-xl font-extrabold text-gray-900 leading-tight">Categories</h1>
          </div>

          <div className="flex gap-2 mb-4">
            <TabBtn id="koyambedu" label="🥬 Koyambedu Daily" on="#16a34a" off="#f0fdf4" border="#86efac" />
            <TabBtn id="express" label="⚡ Express" on="#4f46e5" off="#eef2ff" border="#c7d2fe" />
          </div>

          {tab === 'koyambedu' && (
            <section>
              <div className="flex items-center justify-between mb-3">
                <p className="text-xs text-gray-500">Wholesale · next-day delivery</p>
                <Link to="/koyambedu/shop" className="text-xs font-bold text-green-600 flex items-center gap-0.5">Browse all <FiChevronRight size={11} /></Link>
              </div>
              {kbdLoading ? <div className="grid grid-cols-3 gap-2.5">{[...Array(6)].map((_, i) => <Skeleton key={i} />)}</div>
                : !kbd.length ? <p className="text-center text-sm text-gray-500 py-12">No categories yet</p>
                : <div className="grid grid-cols-3 gap-2.5">
                    {kbd.map((c, i) => <Tile key={c._id} to={`/koyambedu/shop?category=${c._id}`} bg={PALETTE[i % PALETTE.length]} image={c.image} fallback={c.icon || '🌿'} name={c.name} />)}
                  </div>}
            </section>
          )}

          {tab === 'express' && (
            <section>
              {!storeId ? (
                <div className="text-center py-10 bg-white rounded-2xl border">
                  <FiMapPin className="mx-auto text-indigo-500 mb-2" size={26} />
                  <p className="text-sm font-bold text-gray-800">Choose your location to see Express categories</p>
                  <Link to="/express" className="inline-block mt-3 px-5 py-2 rounded-xl bg-indigo-600 text-white text-sm font-bold">Open Express</Link>
                </div>
              ) : (<>
                <div className="flex items-center justify-between mb-3">
                  <p className="text-xs text-gray-500">Same-day · from {selectedStore.name}</p>
                  <Link to="/express/shop" className="text-xs font-bold text-indigo-600 flex items-center gap-0.5">Browse all <FiChevronRight size={11} /></Link>
                </div>
                {expLoading ? <div className="grid grid-cols-3 gap-2.5">{[...Array(6)].map((_, i) => <Skeleton key={i} />)}</div>
                  : !exp.length ? <p className="text-center text-sm text-gray-500 py-12">No categories available right now</p>
                  : <div className="grid grid-cols-3 gap-2.5">
                      {exp.map((c, i) => <Tile key={c.name} to={`/express/shop?category=${encodeURIComponent(c.name)}`} bg={PALETTE[i % PALETTE.length]} image={c.image} fallback="🛒" name={c.name} sub={`${c.count} items`} />)}
                    </div>}
              </>)}
            </section>
          )}
        </div>
      </main>
      <BottomNav />
    </>
  );
}
