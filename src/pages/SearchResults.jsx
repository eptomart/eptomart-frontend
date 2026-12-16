// Unified results page: Eptomart Express (every store that has the item), Koyambedu Daily and the marketplace.
// Understands Tamil / Hindi / Tanglish and typos on the server; shows similar items when the exact one is absent.
import { useEffect, useState } from 'react';
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import api from '../utils/api';

const Thumb = ({ src }) => (
  <span className="w-14 h-14 rounded-xl overflow-hidden bg-gray-100 flex items-center justify-center shrink-0 text-xl">
    {src ? <img src={src} alt="" className="w-full h-full object-cover" loading="lazy" /> : '🛍️'}
  </span>
);

function Row({ p, onOpen }) {
  const express = p.vertical === 'express';
  return (
    <div className="bg-white border border-gray-100 rounded-2xl p-3">
      <button onClick={() => onOpen(p.link)} className="w-full flex items-center gap-3 text-left">
        <Thumb src={p.image} />
        <span className="flex-1 min-w-0">
          <span className="block text-sm font-bold text-gray-900 line-clamp-1">{p.name}</span>
          {p.nameTamil && <span className="block text-[11px] text-gray-500 line-clamp-1">{p.nameTamil}</span>}
          <span className="block text-[10px] font-bold uppercase tracking-wide mt-0.5 text-gray-400">
            {express ? `Express · ${p.storeCount} store${p.storeCount > 1 ? 's' : ''}` : p.vertical === 'koyambedu' ? 'Koyambedu Daily' : 'Marketplace'}
          </span>
        </span>
        {p.price != null && <span className="text-sm font-black text-gray-900 shrink-0">{express && p.storeCount > 1 ? 'from ' : ''}₹{Number(p.price).toLocaleString('en-IN')}</span>}
      </button>
      {express && (
        <div className="flex gap-2 overflow-x-auto mt-2 pb-0.5 scrollbar-hide">
          {p.stores.map(s => (
            <button key={s.storeId} onClick={() => onOpen(`/express/product/${p._id}?store=${s.storeId}`)}
              className="shrink-0 rounded-lg border border-indigo-100 bg-indigo-50 px-2.5 py-1 text-left active:scale-95 transition">
              <span className="block text-[11px] font-black text-indigo-900 whitespace-nowrap">{s.storeName}</span>
              <span className="block text-[10px] font-bold text-indigo-600">₹{s.price}{s.distanceKm != null ? ` · ${s.distanceKm} km` : ''}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

const Section = ({ title, items, onOpen }) => items.length ? (
  <section className="mb-5">
    <h2 className="text-xs font-extrabold uppercase tracking-wide text-gray-500 mb-2">{title}</h2>
    <div className="space-y-2">{items.map(p => <Row key={`${p.vertical}-${p._id}`} p={p} onOpen={onOpen} />)}</div>
  </section>
) : null;

export default function SearchResults() {
  const [sp] = useSearchParams();
  const navigate = useNavigate();
  const q = (sp.get('q') || '').trim();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!q) { setData({ results: [], suggestions: [] }); setLoading(false); return; }
    let live = true; setLoading(true);
    const go = (pos) => {
      const extra = pos ? `&lat=${pos.coords.latitude}&lng=${pos.coords.longitude}` : '';
      const sid = (() => { try { return localStorage.getItem('express_store_id') || ''; } catch { return ''; } })();
      api.get(`/search?q=${encodeURIComponent(q)}&limit=40${extra}${sid ? `&storeId=${sid}` : ''}`)
        .then(r => live && setData(r.data)).catch(() => live && setData({ results: [], suggestions: [] }))
        .finally(() => live && setLoading(false));
    };
    // nearest store first when the customer allows location; otherwise searches without it
    if (navigator.geolocation) navigator.geolocation.getCurrentPosition(go, () => go(null), { timeout: 2500, maximumAge: 600000 });
    else go(null);
    return () => { live = false; };
  }, [q]);

  const res = data?.results || [], sug = data?.suggestions || [];
  const by = (v) => res.filter(r => r.vertical === v);
  return (
    <div className="max-w-3xl mx-auto p-4 pb-28">
      <h1 className="text-lg font-black text-gray-900 mb-1">Results for “{q}”</h1>
      {loading && <p className="text-sm text-gray-500 py-8 text-center">Searching all stores…</p>}
      {!loading && res.length === 0 && (
        <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 mb-4 text-sm text-amber-900">
          We couldn’t find “{q}” right now.{sug.length ? ' Here are similar items you may like.' : ''}
          <button onClick={() => navigate('/')} className="block mt-2 text-xs font-bold underline">Back to home</button>
        </div>
      )}
      {!loading && (<>
        <Section title="Eptomart Express — available at these stores" items={by('express')} onOpen={navigate} />
        <Section title="Koyambedu Daily (wholesale)" items={by('koyambedu')} onOpen={navigate} />
        <Section title="Marketplace" items={by('main')} onOpen={navigate} />
        {sug.length > 0 && <Section title={res.length ? 'You may also like' : 'Similar items'} items={sug} onOpen={navigate} />}
        <p className="text-center text-[11px] text-gray-400 mt-4">Tip: you can search in Tamil, Hindi or English — <Link to="/" className="underline">home</Link></p>
      </>)}
    </div>
  );
}
