// ============================================
// PUBLIC DAILY RATE PAGE — "Today's vegetable & fruit price in Chennai (Koyambedu rate)"
// Auto-filled from the live Koyambedu Daily prices (GET /koyambedu/public/rates, cached 5 min).
// Built for Google: fresh content every day, real text + ItemList schema, one tap to order or share.
// ============================================
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import api from '../utils/api';
import { shareOnWhatsApp } from '../utils/share';

const SITE = 'https://www.eptomart.com';
const inr = (n) => `₹${Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const dayLabel = (iso) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' });

export default function KoyambeduRates() {
  const [data, setData] = useState(() => { try { return JSON.parse(localStorage.getItem('kbd_rates') || 'null'); } catch { return null; } });
  const [q, setQ] = useState('');
  const [err, setErr] = useState(false);
  useEffect(() => {
    api.get('/koyambedu/public/rates')
      .then(({ data: d }) => { setData(d); try { localStorage.setItem('kbd_rates', JSON.stringify(d)); } catch { /* ignore */ } })
      .catch(() => setErr(true));
  }, []);

  const today = data ? dayLabel(new Date().toISOString()) : '';
  const groups = useMemo(() => {
    const t = q.trim().toLowerCase();
    const m = new Map();
    for (const it of data?.items || []) {
      if (t && !`${it.name} ${it.nameTamil}`.toLowerCase().includes(t)) continue;
      if (!m.has(it.category)) m.set(it.category, []);
      m.get(it.category).push(it);
    }
    return [...m.entries()];
  }, [data, q]);

  const title = `Today's Vegetable & Fruit Price in Chennai — Koyambedu Rate${today ? ` (${today})` : ''} | Eptomart`;
  const desc = "Today's Koyambedu market rate for vegetables and fruits in Chennai, updated daily. Order wholesale or retail with next-day delivery from Eptomart.";
  const ld = data ? {
    '@context': 'https://schema.org', '@type': 'ItemList', name: "Today's Koyambedu vegetable and fruit rates", dateModified: data.updatedAt,
    itemListElement: data.items.slice(0, 100).map((it, i) => ({ '@type': 'ListItem', position: i + 1, item: { '@type': 'Product', name: it.name, offers: { '@type': 'Offer', priceCurrency: 'INR', price: it.price, availability: 'https://schema.org/InStock', url: `${SITE}/koyambedu` } } })),
  } : null;

  const share = () => shareOnWhatsApp(`Today's Koyambedu vegetable & fruit rates in Chennai — Eptomart\n${SITE}/koyambedu-rates`);

  return (
    <div className="max-w-3xl mx-auto px-4 py-6">
      <Helmet>
        <title>{title}</title>
        <meta name="description" content={desc} />
        <link rel="canonical" href={`${SITE}/koyambedu-rates`} />
        <meta name="keywords" content="koyambedu vegetable price today, vegetable price today chennai, koyambedu market rate, today vegetable rate chennai, fruit price chennai, கோயம்பேடு காய்கறி விலை இன்று" />
        {ld && <script type="application/ld+json">{JSON.stringify(ld)}</script>}
      </Helmet>

      <h1 className="text-2xl font-black text-green-900 leading-tight">Today&rsquo;s vegetable &amp; fruit price in Chennai</h1>
      <p className="text-sm text-gray-500 mt-1">கோயம்பேடு சந்தை விலை இன்று · Koyambedu rate{today ? ` · ${today}` : ''}</p>
      <p className="text-sm text-gray-600 mt-3">Live from Eptomart Koyambedu Daily. Prices are per unit and drop with bigger quantities; graded items show each grade. Order for next-day delivery in Chennai.</p>

      <div className="flex flex-wrap gap-2 mt-4">
        <Link to="/koyambedu" className="px-4 py-2.5 rounded-xl bg-orange-500 text-white font-bold text-sm">Order now</Link>
        <button onClick={share} className="px-4 py-2.5 rounded-xl bg-green-500 text-green-950 font-bold text-sm">Share on WhatsApp</button>
        <Link to="/express" className="px-4 py-2.5 rounded-xl border border-green-700 text-green-800 font-bold text-sm">Express same-day</Link>
      </div>

      <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search tomato, onion, apple, தக்காளி…" className="mt-4 w-full border rounded-xl px-3 py-2.5 text-sm" />

      {!data && !err && <p className="mt-6 text-sm text-gray-400">Loading today&rsquo;s rates…</p>}
      {err && !data && <p className="mt-6 text-sm text-red-500">Could not load the rates. Please try again.</p>}

      {groups.map(([cat, items]) => (
        <section key={cat} className="mt-5">
          <h2 className="font-black text-green-800 text-lg mb-2">{cat}</h2>
          <div className="bg-white border rounded-2xl divide-y">
            {items.map(it => (
              <Link key={it.id} to={`/koyambedu/product/${it.id}`} className="flex items-center gap-3 px-3 py-2.5">
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-gray-800 text-sm">{it.name}{it.nameTamil && <span className="text-gray-400 font-normal"> · {it.nameTamil}</span>}</p>
                  {it.grades.length > 1 && <p className="text-[11px] text-gray-400">{it.grades.map(g => `${g.name} ${inr(g.price)}`).join(' · ')}</p>}
                </div>
                <div className="text-right shrink-0"><p className="font-black text-green-700">{inr(it.price)}</p><p className="text-[10px] text-gray-400">per {it.unit}</p></div>
              </Link>
            ))}
          </div>
        </section>
      ))}
      {data && groups.length === 0 && <p className="mt-6 text-sm text-gray-400">No items match your search.</p>}

      <div className="mt-8 bg-green-50 border border-green-200 rounded-2xl p-4 text-sm text-gray-700">
        <b>About these rates.</b> Eptomart buys fresh from Koyambedu Market every day and shows the day&rsquo;s selling rate, including a small transparent service charge. Rates change daily with the market; the price you pay is the one shown at checkout. Hotels, caterers and shops can order in bulk with a GST invoice.
        <div className="mt-2 text-xs"><Link to="/wholesale-vegetables-chennai" className="text-green-700 underline">Wholesale vegetables Chennai</Link> · <Link to="/vegetables-online-chennai" className="text-green-700 underline">Vegetables online Chennai</Link></div>
      </div>
    </div>
  );
}
