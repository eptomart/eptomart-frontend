// ============================================================================
// SEO landing-page generator — writes plain, fast, crawlable HTML into public/
// (so Google sees real text instantly, unlike the React app shell) + sitemap-landing.xml.
// Run automatically before every build (npm run build → prebuild). Edit the DATA below
// to add areas / cities / FAQs — never claim a service you do not offer.
// ============================================================================
import { mkdirSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
const SITE = 'https://www.eptomart.com';
const PHONE = '+91 95145 19518', TEL = '+919514519518', WA = '919514519518';
const GA = 'G-CRT1NBW8EK';
const TODAY = new Date().toISOString().slice(0, 10);
const OUT_DIRS = ['areas', 'cities'];  // fully regenerated each run

// ── DATA ────────────────────────────────────────────────────────────────────
// Chennai localities we serve (same-day Express / next-day Koyambedu delivery by distance from our hubs)
const AREAS = [
  ['anna-nagar', 'Anna Nagar', '600040', ['Aminjikarai', 'Kilpauk', 'Thirumangalam', 'Mogappair']],
  ['t-nagar', 'T Nagar', '600017', ['Nungambakkam', 'Kodambakkam', 'Saidapet', 'West Mambalam']],
  ['adyar', 'Adyar', '600020', ['Besant Nagar', 'Thiruvanmiyur', 'Guindy', 'Mylapore']],
  ['velachery', 'Velachery', '600042', ['Guindy', 'Medavakkam', 'Perungudi', 'Pallikaranai']],
  ['tambaram', 'Tambaram', '600045', ['Chromepet', 'Pallavaram', 'Selaiyur', 'Mudichur']],
  ['porur', 'Porur', '600116', ['Valasaravakkam', 'Ramapuram', 'Mugalivakkam', 'Maduravoyal']],
  ['valasaravakkam', 'Valasaravakkam', '600087', ['Porur', 'Vadapalani', 'Alwarthirunagar', 'Virugambakkam']],
  ['vadapalani', 'Vadapalani', '600026', ['Saligramam', 'Kodambakkam', 'Ashok Nagar', 'KK Nagar']],
  ['ambattur', 'Ambattur', '600053', ['Padi', 'Korattur', 'Avadi', 'Mogappair']],
  ['mogappair', 'Mogappair', '600037', ['Ambattur', 'Anna Nagar West', 'Nolambur', 'Thirumangalam']],
  ['perungudi', 'Perungudi', '600096', ['Thoraipakkam', 'Velachery', 'Sholinganallur', 'Kandanchavadi']],
  ['sholinganallur', 'Sholinganallur', '600119', ['Navalur', 'Perungudi', 'Karapakkam', 'Medavakkam']],
  ['chromepet', 'Chromepet', '600044', ['Tambaram', 'Pallavaram', 'Kundrathur', 'Hasthinapuram']],
  ['guindy', 'Guindy', '600032', ['Saidapet', 'Adyar', 'Velachery', 'St Thomas Mount']],
  ['mylapore', 'Mylapore', '600004', ['Alwarpet', 'Adyar', 'Royapettah', 'Santhome']],
  ['nungambakkam', 'Nungambakkam', '600034', ['T Nagar', 'Kodambakkam', 'Egmore', 'Thousand Lights']],
  ['kodambakkam', 'Kodambakkam', '600024', ['Vadapalani', 'T Nagar', 'Saligramam', 'Ashok Nagar']],
  ['perambur', 'Perambur', '600011', ['Kolathur', 'Villivakkam', 'Vyasarpadi', 'Otteri']],
  ['villivakkam', 'Villivakkam', '600049', ['Anna Nagar', 'Kolathur', 'Perambur', 'Ayanavaram']],
  ['avadi', 'Avadi', '600054', ['Ambattur', 'Poonamallee', 'Pattabiram', 'Thirumullaivoyal']],
  ['poonamallee', 'Poonamallee', '600056', ['Avadi', 'Porur', 'Maduravoyal', 'Thirumazhisai']],
  ['medavakkam', 'Medavakkam', '600100', ['Velachery', 'Sholinganallur', 'Pallikaranai', 'Perumbakkam']],
  ['thiruvanmiyur', 'Thiruvanmiyur', '600041', ['Adyar', 'Besant Nagar', 'Perungudi', 'Kottivakkam']],
  ['koyambedu', 'Koyambedu', '600107', ['Anna Nagar', 'Vadapalani', 'Mogappair', 'Aminjikarai']],
];
// Other Tamil Nadu cities — wholesale / bulk orders by enquiry (we do NOT promise instant delivery there)
const CITIES = [
  ['coimbatore', 'Coimbatore'], ['madurai', 'Madurai'], ['tiruchirappalli', 'Tiruchirappalli (Trichy)'], ['salem', 'Salem'],
  ['tirunelveli', 'Tirunelveli'], ['erode', 'Erode'], ['vellore', 'Vellore'], ['tiruppur', 'Tiruppur'],
  ['thoothukudi', 'Thoothukudi'], ['kanchipuram', 'Kanchipuram'], ['chengalpattu', 'Chengalpattu'], ['thanjavur', 'Thanjavur'],
  ['dindigul', 'Dindigul'], ['hosur', 'Hosur'], ['cuddalore', 'Cuddalore'], ['nagercoil', 'Nagercoil'],
];

const WA_LINK = (t) => `https://wa.me/${WA}?text=${encodeURIComponent(t)}`;
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const jsonld = (o) => `<script type="application/ld+json">${JSON.stringify(o)}</script>`;

// ── Page shell ──────────────────────────────────────────────────────────────
function page({ path, title, description, h1, tamil, lead, sections, faqs, crumbs, keywords, related, waText }) {
  const url = `${SITE}${path}`;
  const faqLd = faqs?.length ? { '@type': 'FAQPage', mainEntity: faqs.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) } : null;
  const crumbLd = { '@type': 'BreadcrumbList', itemListElement: crumbs.map(([name, p], i) => ({ '@type': 'ListItem', position: i + 1, name, item: `${SITE}${p}` })) };
  const orgLd = { '@type': 'OnlineStore', '@id': `${SITE}/#organization`, name: 'Eptomart', url: SITE, telephone: TEL, email: 'support@eptomart.com',
    image: `${SITE}/og-image.png`, priceRange: '₹',
    address: { '@type': 'PostalAddress', streetAddress: '22, Murali Krishna Nagar 1st Main Rd, Valasaravakkam', addressLocality: 'Chennai', addressRegion: 'Tamil Nadu', postalCode: '600087', addressCountry: 'IN' },
    areaServed: [{ '@type': 'City', name: 'Chennai' }, { '@type': 'State', name: 'Tamil Nadu' }] };
  const ld = { '@context': 'https://schema.org', '@graph': [orgLd, crumbLd, ...(faqLd ? [faqLd] : [])] };
  return `<!DOCTYPE html>
<html lang="en-IN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta name="keywords" content="${esc(keywords)}">
<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1">
<link rel="canonical" href="${url}">
<meta name="geo.region" content="IN-TN"><meta name="geo.placename" content="Chennai, Tamil Nadu">
<meta property="og:type" content="website"><meta property="og:locale" content="en_IN"><meta property="og:site_name" content="Eptomart">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}"><meta property="og:url" content="${url}">
<meta property="og:image" content="${SITE}/og-image.png"><meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/icons/icon-192x192.png"><meta name="theme-color" content="#14532d">
${jsonld(ld)}
<script async src="https://www.googletagmanager.com/gtag/js?id=${GA}"></script>
<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config','${GA}',{anonymize_ip:true});
document.addEventListener('click',function(e){var a=e.target.closest('a[data-lead]');if(a)gtag('event','generate_lead',{lead_type:a.dataset.lead,page_path:location.pathname})});</script>
<style>
*{box-sizing:border-box}body{margin:0;font-family:Inter,system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#1f2937;line-height:1.6;background:#f8faf8}
a{color:#15803d}.w{max-width:880px;margin:0 auto;padding:0 16px}
header{background:#0B1729;color:#fff}header .w{display:flex;align-items:center;justify-content:space-between;height:56px}
header a{color:#fff;text-decoration:none;font-weight:800;letter-spacing:.3px}header nav a{font-weight:600;font-size:14px;margin-left:14px;opacity:.9}
.hero{background:linear-gradient(135deg,#14532d,#15803d);color:#fff;padding:28px 0 30px}.hero h1{font-size:26px;line-height:1.25;margin:0 0 6px}
.hero .ta{font-size:15px;opacity:.92;margin:0 0 10px}.hero p{margin:0 0 14px;max-width:660px}
.cta{display:flex;flex-wrap:wrap;gap:10px}.btn{display:inline-block;padding:12px 18px;border-radius:12px;font-weight:700;text-decoration:none;font-size:15px}
.b1{background:#f97316;color:#fff}.b2{background:#fff;color:#14532d}.b3{background:#25d366;color:#06361b}.b4{background:#0B1729;color:#fff}
main{padding:22px 0 36px}h2{font-size:20px;margin:26px 0 8px;color:#14532d}p{margin:0 0 12px}
.card{background:#fff;border:1px solid #e5e7eb;border-radius:14px;padding:16px;margin:12px 0}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:10px}.grid .card{margin:0}
ul.l,ol.l{padding-left:20px;margin:0 0 12px}.l li{margin:4px 0}details{background:#fff;border:1px solid #e5e7eb;border-radius:12px;padding:12px 14px;margin:8px 0}
summary{cursor:pointer;font-weight:700}.chips a{display:inline-block;background:#ecfdf5;border:1px solid #bbf7d0;border-radius:999px;padding:5px 12px;margin:3px 4px 3px 0;font-size:14px;text-decoration:none}
.crumbs{font-size:13px;margin-bottom:10px;opacity:.9}.crumbs a{color:#bbf7d0}
footer{background:#0B1729;color:#9ca3af;font-size:13px;padding:22px 0}footer a{color:#d1d5db}
.fab{position:fixed;right:14px;bottom:14px;z-index:9;box-shadow:0 6px 18px rgba(0,0,0,.25)}
@media(min-width:700px){.hero h1{font-size:34px}}
</style>
</head>
<body>
<header><div class="w"><a href="/">EPTOMART</a><nav><a href="/koyambedu-rates">Today&rsquo;s rates</a><a href="/koyambedu">Wholesale</a><a href="/express">Express</a><a href="/fruitbaskets">Fruit Baskets</a></nav></div></header>
<section class="hero"><div class="w">
<div class="crumbs">${crumbs.map(([n, p], i) => i < crumbs.length - 1 ? `<a href="${p}">${esc(n)}</a> &rsaquo; ` : esc(n)).join('')}</div>
<h1>${esc(h1)}</h1><p class="ta">${esc(tamil)}</p><p>${lead}</p>
<div class="cta">
<a class="btn b1" href="/koyambedu" data-lead="shop_wholesale">Shop wholesale (next-day)</a>
<a class="btn b2" href="/express" data-lead="shop_express">Express same-day</a>
<a class="btn b3" data-lead="whatsapp" href="${WA_LINK(waText)}" rel="noopener">WhatsApp us</a>
</div></div></section>
<main><div class="w">
${sections.join('\n')}
${faqs?.length ? `<h2>Frequently asked questions</h2>${faqs.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}` : ''}
<h2>Order now</h2>
<div class="card"><p><b>Eptomart</b> &mdash; fresh fruits &amp; vegetables at Koyambedu Market rates, delivered. GST invoice on every order.</p>
<div class="cta"><a class="btn b1" href="/koyambedu" data-lead="shop_wholesale">Koyambedu Daily wholesale</a><a class="btn b2" style="border:1px solid #14532d" href="/express" data-lead="shop_express">Express same-day</a><a class="btn b4" href="tel:${TEL}" data-lead="call">Call ${PHONE}</a></div></div>
${related?.length ? `<h2>More places &amp; guides</h2><div class="chips">${related.map(([n, p]) => `<a href="${p}">${esc(n)}</a>`).join('')}</div>` : ''}
</div></main>
<footer><div class="w"><p>&copy; ${new Date().getFullYear()} Eptomart (Eptosi Group) &middot; 22, Murali Krishna Nagar 1st Main Rd, Valasaravakkam, Chennai 600087 &middot; <a href="tel:${TEL}">${PHONE}</a> &middot; <a href="mailto:support@eptomart.com">support@eptomart.com</a></p>
<p><a href="/privacy-policy">Privacy</a> &middot; <a href="/terms-of-service">Terms</a> &middot; <a href="/shipping-policy">Shipping</a> &middot; <a href="/contact">Contact</a></p></div></footer>
<a class="btn b3 fab" data-lead="whatsapp_float" href="${WA_LINK(waText)}" rel="noopener" aria-label="Chat on WhatsApp">WhatsApp</a>
</body></html>
`;
}

const write = (path, html) => { const f = join(ROOT, path, 'index.html'); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, html); };

// ── Generate ────────────────────────────────────────────────────────────────
// Clear old generated pages (best effort — pages are overwritten below anyway)
for (const d of OUT_DIRS) { try { if (existsSync(join(ROOT, d))) rmSync(join(ROOT, d), { recursive: true, force: true }); } catch { /* read-only folder: overwrite instead */ } }
const urls = [];

const baseFaq = [
  ['Is the produce really at Koyambedu Market rates?', 'Yes. Eptomart buys fresh from Koyambedu Market and shows the daily rate on every item, with a small transparent service charge. Prices change every day with the market.'],
  ['Do I get a GST invoice?', 'Yes, every order comes with a GST invoice, useful for hotels, caterers, restaurants, shops and offices.'],
  ['How do I pay?', 'Pay online by UPI, cards or net banking. Registered business customers can ask us about credit arrangements.'],
];

// Topic pages
const topics = [
  { slug: 'vegetables-online-chennai', title: 'Buy Vegetables & Fruits Online in Chennai | Fresh from Koyambedu | Eptomart',
    description: 'Order fresh vegetables and fruits online in Chennai at Koyambedu Market rates. Same-day Express delivery and next-day wholesale delivery with GST invoice. Eptomart.',
    h1: 'Buy vegetables & fruits online in Chennai', tamil: 'சென்னையில் ஆன்லைனில் புதிய காய்கறிகள் & பழங்கள் வாங்குங்கள் — கோயம்பேடு சந்தை விலையில்',
    lead: 'Fresh vegetables and fruits from <b>Koyambedu Market</b>, graded and delivered to your door in Chennai. Choose <b>Express</b> for same-day delivery from a nearby store, or <b>Koyambedu Daily</b> for next-day wholesale prices.',
    keywords: 'vegetables online chennai, buy vegetables online chennai, fruits online chennai, fresh vegetables home delivery chennai, koyambedu vegetables online, காய்கறிகள் ஆன்லைன் சென்னை',
    body: [`<h2>Two ways to order</h2><div class="grid"><div class="card"><b>Express &mdash; same-day</b><p>Everyday groceries from a nearby Eptomart store. Order in the morning, get it the same day.</p><a href="/express">Open Express &rarr;</a></div><div class="card"><b>Koyambedu Daily &mdash; next-day</b><p>Market-rate fruits and vegetables with grade options (Premium / Mixed / Economy), ideal for bigger quantities.</p><a href="/koyambedu">Open Koyambedu Daily &rarr;</a></div></div>`,
      `<h2>What you can buy</h2><ul class="l"><li>Everyday vegetables &mdash; tomato, onion, potato, carrot, beans, brinjal, drumstick, greens</li><li>Seasonal and imported fruits</li><li>Coriander, curry leaves, ginger, garlic and other kitchen essentials</li><li>Fruit baskets and gift hampers</li></ul>`] },
  { slug: 'wholesale-vegetables-chennai', title: 'Wholesale Vegetables & Fruits Chennai | Bulk Order from Koyambedu | Eptomart',
    description: 'Wholesale and bulk vegetables & fruits in Chennai at Koyambedu rates. Hotels, caterers, restaurants, shops: graded produce, next-day delivery, GST invoice.',
    h1: 'Wholesale vegetables & fruits in Chennai', tamil: 'சென்னையில் மொத்த விலையில் காய்கறிகள் & பழங்கள் — ஹோட்டல், கேட்டரிங், கடைகளுக்கு',
    lead: 'Bulk buying for <b>hotels, caterers, restaurants, grocery shops and offices</b>. Order by the kg or sack at Koyambedu wholesale rates, pick your grade, and get it delivered the next day.',
    keywords: 'wholesale vegetables chennai, bulk vegetables chennai, vegetable wholesale koyambedu, wholesale fruits chennai, hotel vegetable supplier chennai, caterer vegetables bulk, மொத்த காய்கறி சென்னை',
    body: [`<h2>Why businesses order from us</h2><ul class="l"><li><b>Market rates, shown daily</b> &mdash; no hidden markup</li><li><b>Choose your grade</b> &mdash; Premium, Mixed or Economy</li><li><b>Next-day delivery</b> with delivery slots</li><li><b>GST invoice</b> on every order, order history and repeat lists</li><li><b>Import your shopping list</b> from a photo or Excel and order in minutes</li></ul>`,
      `<h2>Typical customers</h2><p>Hotels and messes, catering companies, restaurants and cloud kitchens, apartment and corporate canteens, provision stores and street vendors.</p>`] },
  { slug: 'same-day-delivery-chennai', title: 'Same-Day Vegetable & Grocery Delivery Chennai | Eptomart Express',
    description: 'Eptomart Express: same-day fresh vegetables, fruits and groceries from a store near you in Chennai. Order online, delivered the same day.',
    h1: 'Same-day vegetable & grocery delivery in Chennai', tamil: 'சென்னையில் அதே நாள் டெலிவரி — காய்கறி, பழங்கள், மளிகை',
    lead: '<b>Eptomart Express</b> delivers fresh vegetables, fruits and daily needs from a store near you, on the same day. Pick your location, choose your store and order.',
    keywords: 'same day delivery chennai, vegetables same day delivery chennai, grocery delivery chennai, quick delivery chennai, express delivery vegetables chennai, அதே நாள் டெலிவரி சென்னை',
    body: [`<h2>How Express works</h2><ol class="l"><li>Share your location and pick your nearest Eptomart Express store</li><li>Add vegetables, fruits and groceries to your cart</li><li>Pay online and receive it the same day</li></ol>`] },
  { slug: 'fruit-basket-chennai', title: 'Fruit Baskets & Gift Hampers Chennai | Fresh Fruit Basket Delivery | Eptomart',
    description: 'Order fresh fruit baskets and gift hampers in Chennai for birthdays, festivals, weddings and corporate gifting. Delivered fresh by Eptomart.',
    h1: 'Fruit baskets & gift hampers in Chennai', tamil: 'சென்னையில் பழக்கூடைகள் & பரிசுப் பெட்டிகள் — பிறந்தநாள், திருமணம், பண்டிகை',
    lead: 'Hand-packed <b>fruit baskets and gift hampers</b> for birthdays, festivals, weddings, baby showers and corporate gifting &mdash; fresh fruit, delivered to your door.',
    keywords: 'fruit basket chennai, fruit basket delivery chennai, gift hamper chennai, fresh fruit gift basket, corporate gift fruit basket chennai, பழக்கூடை சென்னை',
    body: [`<h2>Occasions</h2><ul class="l"><li>Birthdays and anniversaries</li><li>Festivals &mdash; Diwali, Pongal, Navaratri and more</li><li>Weddings and baby showers</li><li>Corporate gifting and hospital visits</li></ul><p><a href="/fruitbaskets">Browse fruit baskets &rarr;</a></p>`] },
  { slug: 'koyambedu-market-online', title: 'Koyambedu Market Online | Order Koyambedu Vegetables & Fruits | Eptomart',
    description: 'Shop Koyambedu Market online: wholesale and retail vegetables and fruits at daily market rates, graded and delivered across Chennai. Eptomart Koyambedu Daily.',
    h1: 'Koyambedu Market, online', tamil: 'கோயம்பேடு சந்தை — இப்போது ஆன்லைனில், தினசரி சந்தை விலையில்',
    lead: 'Skip the market trip. <b>Koyambedu Daily</b> brings Koyambedu&rsquo;s wholesale vegetables and fruits to your phone, at the day&rsquo;s market rate, with grade options and delivery slots.',
    keywords: 'koyambedu market online, koyambedu vegetable price today, koyambedu wholesale market online order, koyambedu fruits online, கோயம்பேடு காய்கறி விலை',
    body: [`<h2>Today&rsquo;s market, on your phone</h2><p>Rates are updated every day, so you always buy at the current Koyambedu price. Compare grades, add to cart and choose your delivery slot.</p><p><a href="/koyambedu">Open Koyambedu Daily &rarr;</a></p>`] },
  { slug: 'tamil-nadu-vegetables-fruits-online', title: 'Vegetables & Fruits Online Tamil Nadu | Wholesale & Retail | Eptomart',
    description: 'Eptomart supplies fresh vegetables and fruits at Koyambedu rates across Chennai, with wholesale and bulk orders for cities across Tamil Nadu. Order online or enquire.',
    h1: 'Fresh vegetables & fruits across Tamil Nadu', tamil: 'தமிழ்நாடு முழுவதும் புதிய காய்கறிகள் & பழங்கள் — சில்லறை & மொத்தம்',
    lead: 'Retail and wholesale fresh produce from <b>Koyambedu Market</b>. Same-day and next-day delivery in Chennai, and <b>bulk / wholesale orders for cities across Tamil Nadu</b> by enquiry.',
    keywords: 'vegetables online tamil nadu, wholesale vegetables tamil nadu, fruits wholesale tamil nadu, bulk vegetables supplier tamil nadu, தமிழ்நாடு காய்கறி மொத்த விற்பனை',
    body: [`<h2>Where we deliver</h2><p><b>Chennai &amp; nearby:</b> Express same-day and Koyambedu Daily next-day, depending on your distance from our hubs and stores &mdash; see the list of localities below.</p><p><b>Other Tamil Nadu cities:</b> bulk and wholesale orders are arranged on request. Message us with your city, items and quantity and we will confirm delivery and price.</p>`] },
];
const topicLinks = [["Today's Koyambedu rates", '/koyambedu-rates'], ...topics.map(t => [t.h1, `/${t.slug}`])];
const areaLinks = AREAS.map(a => [`Vegetables in ${a[1]}`, `/areas/${a[0]}`]);
const cityLinks = CITIES.map(c => [`${c[1]} wholesale`, `/cities/${c[0]}`]);

for (const t of topics) {
  const path = `/${t.slug}`;
  write(t.slug, page({
    path, title: t.title, description: t.description, h1: t.h1, tamil: t.tamil, lead: t.lead, keywords: t.keywords,
    sections: [...t.body, `<h2>Localities we serve in Chennai</h2><div class="chips">${areaLinks.map(([n, p]) => `<a href="${p}">${esc(n.replace('Vegetables in ', ''))}</a>`).join('')}</div>`,
      `<h2>Wholesale across Tamil Nadu</h2><div class="chips">${cityLinks.map(([n, p]) => `<a href="${p}">${esc(n)}</a>`).join('')}</div>`],
    faqs: baseFaq, crumbs: [['Home', '/'], [t.h1, path]], related: topicLinks.filter(x => x[1] !== path),
    waText: `Hi Eptomart, I want to order: ${t.h1}`,
  }));
  urls.push([path, 0.9]);
}

for (const [slug, name, pin, near] of AREAS) {
  const path = `/areas/${slug}`;
  write(`areas/${slug}`, page({
    path, title: `Vegetables & Fruits Delivery in ${name}, Chennai ${pin} | Eptomart`,
    description: `Order fresh vegetables and fruits online in ${name}, Chennai (${pin}). Koyambedu market rates, same-day Express and next-day wholesale delivery, GST invoice. Eptomart.`,
    h1: `Vegetables & fruits delivery in ${name}, Chennai`, tamil: `${name} பகுதிக்கு காய்கறிகள் & பழங்கள் டெலிவரி — கோயம்பேடு சந்தை விலையில்`,
    lead: `Fresh vegetables and fruits delivered to <b>${esc(name)}</b> (${pin}) and nearby ${near.map(esc).join(', ')}. Use <b>Express</b> for same-day delivery from a nearby store or <b>Koyambedu Daily</b> for next-day market-rate wholesale orders.`,
    keywords: `vegetables delivery ${name.toLowerCase()}, fruits online ${name.toLowerCase()}, grocery delivery ${name.toLowerCase()} chennai, ${pin} vegetables, wholesale vegetables ${name.toLowerCase()}, ${name} காய்கறி டெலிவரி`,
    sections: [
      `<h2>Order in ${esc(name)}</h2><div class="grid"><div class="card"><b>Express (same-day)</b><p>Pick your location in ${esc(name)} to see the nearest open Eptomart store and what it has in stock today.</p><a href="/express">Open Express &rarr;</a></div><div class="card"><b>Koyambedu Daily (next-day)</b><p>Bulk and household vegetables &amp; fruits at the day&rsquo;s Koyambedu rate for pin code ${pin}.</p><a href="/koyambedu">Open Koyambedu Daily &rarr;</a></div></div>`,
      `<p>Delivery availability and charges depend on your exact location; enter your address at checkout to confirm. Hotels, caterers and shops in ${esc(name)} can ask us about regular bulk supply.</p>`],
    faqs: [[`Do you deliver vegetables to ${name}?`, `Yes, we deliver across Chennai including ${name} (${pin}). Share your location in the app to see the delivery options and charges for your address.`],
      [`Can I get same-day delivery in ${name}?`, `Same-day delivery is available through Eptomart Express from the nearest participating store, subject to stock and store hours.`], ...baseFaq],
    crumbs: [['Home', '/'], ['Chennai', '/vegetables-online-chennai'], [name, path]],
    related: [...topicLinks.slice(0, 3), ...areaLinks.filter(a => a[1] !== path).slice(0, 8)], waText: `Hi Eptomart, I want vegetables/fruits delivery in ${name} (${pin}).`,
  }));
  urls.push([path, 0.7]);
}

for (const [slug, name] of CITIES) {
  const path = `/cities/${slug}`;
  write(`cities/${slug}`, page({
    path, title: `Wholesale Vegetables & Fruits for ${name} | Bulk Orders from Koyambedu | Eptomart`,
    description: `Bulk and wholesale fresh vegetables and fruits for ${name}, Tamil Nadu, sourced from Koyambedu Market. Hotels, caterers, traders: send your list for a quote. Eptomart.`,
    h1: `Wholesale vegetables & fruits for ${name}`, tamil: `${name} — மொத்த விலையில் காய்கறிகள் & பழங்கள், கோயம்பேடு சந்தையிலிருந்து`,
    lead: `Buying for a business in <b>${esc(name)}</b>? Eptomart sources graded vegetables and fruits at <b>Koyambedu Market rates</b> and arranges <b>bulk delivery on request</b>. Tell us what you need and we will confirm availability, price and delivery time.`,
    keywords: `wholesale vegetables ${name.toLowerCase()}, bulk vegetables ${name.toLowerCase()}, vegetable supplier ${name.toLowerCase()}, koyambedu vegetables ${name.toLowerCase()}, ${name} மொத்த காய்கறி`,
    sections: [`<h2>How to order for ${esc(name)}</h2><ol class="l"><li>Send your item list and quantities on WhatsApp</li><li>We confirm rate, grade and delivery to ${esc(name)}</li><li>Pay and receive your order with a GST invoice</li></ol><div class="cta" style="margin:10px 0"><a class="btn b3" data-lead="whatsapp" href="${WA_LINK(`Hi Eptomart, I need wholesale vegetables/fruits for ${name}. Items & quantity: `)}">Send my list on WhatsApp</a></div>`,
      `<p>Orders within Chennai can be placed directly in the app: <a href="/koyambedu">Koyambedu Daily</a> and <a href="/express">Express</a>.</p>`],
    faqs: [[`Do you supply to ${name}?`, `We arrange bulk and wholesale supply for ${name} on request. Delivery time and charges depend on quantity and distance, so please message us your requirement and we will confirm.`],
      ['What is the minimum order for bulk supply?', 'It depends on the items and the destination. Share your list and we will tell you the minimum and the best way to ship.'], ...baseFaq],
    crumbs: [['Home', '/'], ['Tamil Nadu', '/tamil-nadu-vegetables-fruits-online'], [name, path]],
    related: [...topicLinks.slice(0, 3), ...cityLinks.filter(c => c[1] !== path).slice(0, 8)], waText: `Hi Eptomart, I need wholesale vegetables/fruits for ${name}.`,
  }));
  urls.push([path, 0.6]);
}

// Static shell (own title/canonical/H1 so Google can index it) + live prices filled in by script from the API
write('koyambedu-rates', page({
  path: '/koyambedu-rates',
  title: "Today's Vegetable & Fruit Price in Chennai — Koyambedu Market Rates | Eptomart",
  description: "Today's Koyambedu market vegetable and fruit rates in Chennai, updated daily. Order wholesale (next-day) or Express same-day delivery from Eptomart.",
  h1: "Today's vegetable & fruit rates in Chennai — Koyambedu",
  tamil: 'இன்றைய கோயம்பேடு காய்கறி & பழ விலை',
  lead: 'Live selling rates from <b>Koyambedu Market</b>, updated every day. The price you pay is the one shown at checkout.',
  keywords: 'today vegetable price chennai, koyambedu market rate today, vegetable price today chennai, இன்றைய காய்கறி விலை, கோயம்பேடு காய்கறி விலை',
  sections: [`<h2>Rates</h2><div id="rates" class="card"><p>Loading today&rsquo;s rates&hellip;</p></div>
<noscript><p>Please enable JavaScript to see live rates, or <a href="/koyambedu">open Koyambedu Daily</a>.</p></noscript>
<script>
(function(){var el=document.getElementById('rates');
fetch('https://api.eptomart.com/api/koyambedu/public/rates').then(function(r){return r.json()}).then(function(d){
var items=d.items||[];if(!items.length){el.innerHTML='<p>Rates are being updated. Please check back shortly.</p>';return}
var g={};items.forEach(function(i){(g[i.category]=g[i.category]||[]).push(i)});
function e(s){return String(s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
var h='';Object.keys(g).sort().forEach(function(c){h+='<h3>'+e(c)+'</h3><ul class="l">'+g[c].map(function(i){return '<li><a href="/koyambedu/product/'+i.id+'">'+e(i.name)+(i.nameTamil?' ('+e(i.nameTamil)+')':'')+'</a> &mdash; from <b>&#8377;'+i.price+'</b>/'+e(i.unit)+'</li>'}).join('')+'</ul>'});
el.innerHTML=h}).catch(function(){el.innerHTML='<p>Could not load rates. <a href="/koyambedu">Open Koyambedu Daily</a> to see prices.</p>'})})();
</script>`],
  faqs: [['How often are the rates updated?', 'Every day, based on that morning\'s Koyambedu Market buying rates.'], ['Can I order from this list?', 'Yes. Open any item to order wholesale (next-day delivery), or use Eptomart Express for same-day delivery in Chennai.']],
  crumbs: [['Home', '/'], ["Today's Koyambedu rates", '/koyambedu-rates']],
  related: topicLinks.filter(x => x[1] !== '/koyambedu-rates'), waText: "Hi Eptomart, I want today's Koyambedu rates / to place an order.",
}));
urls.push(['/koyambedu-rates', 1.0]); // static shell, prices load live every day

// Sitemap for the landing pages (also listed in robots.txt)
const sm = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
  urls.map(([p, pr]) => `  <url><loc>${SITE}${p}</loc><lastmod>${TODAY}</lastmod><changefreq>${p === '/koyambedu-rates' ? 'daily' : 'weekly'}</changefreq><priority>${pr}</priority></url>`).join('\n') + '\n</urlset>\n';
writeFileSync(join(ROOT, 'sitemap-landing.xml'), sm);
console.log(`[seo] generated ${urls.length} landing pages + sitemap-landing.xml`);
