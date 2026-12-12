// Business offer banner + small enquiry form. The look (strip / hero / tile / carousel / floating) is chosen by the admin.
// Renders nothing unless the admin's master switch is on, and hides itself for customers already on the business list.
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { FiBriefcase, FiChevronRight } from 'react-icons/fi';
import toast from 'react-hot-toast';
import api from '../../utils/api';
import { useAuth } from '../../context/AuthContext';

const TYPES = ['Hotel / Restaurant', 'Caterer', 'Retailer / Shop', 'Institution / Canteen', 'Other'];
const blank = { contactName: '', businessName: '', businessType: TYPES[0], phone: '', email: '', city: '', gstin: '', monthlyVolume: '', message: '' };
const PERKS = ['💰 Special prices', '🚚 Pay on delivery', '🎧 Priority support'];

function Carousel({ cfg, onOpen }) {
  const slides = [
    { t: cfg.bannerTitle, s: cfg.bannerText },
    { t: 'Pay on delivery', s: 'Approved businesses can pay when the order arrives.' },
    { t: 'Special prices for your business', s: 'Hotels, caterers and retailers get their own rates.' },
  ];
  const [i, setI] = useState(0);
  useEffect(() => { const t = setInterval(() => setI(n => (n + 1) % slides.length), 4500); return () => clearInterval(t); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const s = slides[i];
  return (
    <button onClick={onOpen} className="w-full mb-4 rounded-2xl p-4 text-left active:scale-[0.99] transition" style={{ background: 'linear-gradient(135deg,#e8f5e9,#c8e6c9)', border: '1px solid #a5d6a7' }}>
      <p className="text-[11px] font-bold text-green-800">For registered businesses</p>
      <p className="text-base font-extrabold text-gray-900 leading-tight mt-0.5">{s.t}</p>
      <p className="text-xs text-gray-600 mt-0.5 min-h-[2rem]">{s.s}</p>
      <div className="flex items-center justify-between mt-2">
        <span className="text-xs font-extrabold text-green-800">Enquire now →</span>
        <span className="flex gap-1.5">{slides.map((_, k) => <span key={k} className="h-1.5 rounded-full transition-all" style={{ width: k === i ? 16 : 6, background: k === i ? '#2e7d32' : '#a5d6a7' }} />)}</span>
      </div>
    </button>
  );
}

export default function BusinessBanner() {
  const { user } = useAuth();
  const [cfg, setCfg] = useState(null); const [isBiz, setIsBiz] = useState(false);
  const [open, setOpen] = useState(false); const [f, setF] = useState(blank); const [busy, setBusy] = useState(false); const [done, setDone] = useState(false);

  useEffect(() => { api.get('/koyambedu/business/config').then(({ data }) => setCfg(data)).catch(() => {}); }, []);
  useEffect(() => {
    if (!user) { setIsBiz(false); return; }
    api.get('/koyambedu/business/me').then(({ data }) => setIsBiz(!!data.business)).catch(() => {});
    setF(x => ({ ...x, contactName: x.contactName || user.name || '', phone: x.phone || user.phone || '', email: x.email || user.email || '' }));
  }, [user]);

  if (!cfg?.enabled || isBiz) return null;
  const style = cfg.bannerStyle || 'hero';
  const openForm = () => { setDone(false); setOpen(true); };
  const set = (k) => (e) => setF(x => ({ ...x, [k]: e.target.value }));
  const submit = async (e) => {
    e.preventDefault(); setBusy(true);
    try { await api.post('/koyambedu/business/enquiry', f); setDone(true); toast.success('Enquiry sent'); }
    catch (err) { toast.error(err?.response?.data?.message || 'Could not send — please try again'); }
    finally { setBusy(false); }
  };
  const inp = 'w-full border border-gray-200 rounded-xl px-3 py-2 text-sm bg-white';

  const banner = style === 'strip' ? (
    <div className="w-full mb-4 rounded-2xl px-4 py-3 flex items-center gap-3" style={{ background: 'linear-gradient(135deg,#0f3d2e,#14532d)', boxShadow: '0 2px 12px rgba(0,0,0,0.12)' }}>
      <span className="text-2xl">🏢</span>
      <div className="flex-1 min-w-0"><p className="text-white text-sm font-extrabold leading-tight">{cfg.bannerTitle}</p><p className="text-emerald-100 text-[11px] leading-snug mt-0.5">{cfg.bannerText}</p></div>
      <button onClick={openForm} className="shrink-0 text-[11px] font-extrabold text-emerald-900 bg-white rounded-full px-3 py-1.5 active:scale-95">Contact us</button>
    </div>
  ) : style === 'hero' ? (
    <div className="w-full mb-4 rounded-3xl p-4 relative overflow-hidden" style={{ background: 'linear-gradient(135deg,#e8f5e9,#c8e6c9)', border: '1px solid #a5d6a7' }}>
      <span aria-hidden="true" className="absolute -right-3 -top-4 text-[84px] opacity-20 select-none">🏢</span>
      <p className="text-[11px] font-bold text-green-800 mb-1">🏢 For registered businesses</p>
      <p className="text-lg font-extrabold text-gray-900 leading-tight relative">{cfg.bannerTitle}</p>
      <p className="text-xs text-gray-600 mt-1 relative">{cfg.bannerText}</p>
      <div className="flex flex-wrap gap-1.5 my-3 relative">{PERKS.map(p => <span key={p} className="text-[11px] font-semibold bg-white rounded-full px-2.5 py-1 text-gray-700">{p}</span>)}</div>
      <button onClick={openForm} className="w-full py-2.5 rounded-xl bg-gray-900 text-white text-sm font-extrabold active:scale-[0.98] relative">Get business offer</button>
    </div>
  ) : style === 'tile' ? (
    <button onClick={openForm} className="w-full mb-4 rounded-2xl p-3.5 flex items-center gap-3 text-left active:scale-[0.99]" style={{ background: '#e8f5e9', border: '2px solid #81c784' }}>
      <span className="w-11 h-11 rounded-xl bg-white flex items-center justify-center text-green-700"><FiBriefcase size={22} /></span>
      <span className="flex-1 min-w-0"><span className="block font-extrabold text-gray-900 text-sm">Business</span><span className="block text-xs text-gray-600">Special prices and pay on delivery</span></span>
      <FiChevronRight className="text-gray-500" />
    </button>
  ) : style === 'carousel' ? (
    <Carousel cfg={cfg} onOpen={openForm} />
  ) : (
    <button onClick={openForm} className="fixed left-3 z-[9950] rounded-full px-4 py-2.5 text-xs font-extrabold text-white shadow-lg active:scale-95"
      style={{ bottom: 'calc(var(--bottom-nav-h, 0px) + 14px)', background: '#14532d' }}>🏢 Business offers</button>
  );

  return (
    <>
      {banner}
      {open && createPortal(
        <div className="fixed inset-0 z-[99999] bg-black/50 flex items-center justify-center p-3" onClick={() => setOpen(false)}>
          <div className="bg-white w-full sm:max-w-md rounded-3xl p-5 overflow-y-auto" style={{ maxHeight: 'calc(100dvh - 7rem)', marginBottom: 'var(--bottom-nav-h, 0px)' }} onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between mb-1">
              <h2 className="font-extrabold text-gray-800">🏢 Business enquiry</h2>
              <button onClick={() => setOpen(false)} className="text-gray-400 text-lg leading-none" aria-label="Close">✕</button>
            </div>
            {done ? (
              <div className="py-8 text-center"><p className="text-4xl mb-2">✅</p><p className="font-bold text-gray-800">Thank you!</p><p className="text-sm text-gray-500 mt-1">Our team will contact you shortly.</p>
                <button onClick={() => setOpen(false)} className="mt-4 px-5 py-2 rounded-xl bg-green-600 text-white text-sm font-bold">Close</button></div>
            ) : (
              <form onSubmit={submit} className="grid gap-2.5 mt-2">
                <p className="text-xs text-gray-500">Tell us about your business — we’ll get in touch about special prices and pay-on-delivery.</p>
                <input required className={inp} placeholder="Your name *" value={f.contactName} onChange={set('contactName')} maxLength={80} />
                <input required className={inp} placeholder="Business name *" value={f.businessName} onChange={set('businessName')} maxLength={120} />
                <select className={inp} value={f.businessType} onChange={set('businessType')}>{TYPES.map(t => <option key={t}>{t}</option>)}</select>
                <input required className={inp} placeholder="Phone number *" inputMode="tel" value={f.phone} onChange={set('phone')} maxLength={16} />
                <input className={inp} placeholder="Email (optional)" type="email" value={f.email} onChange={set('email')} maxLength={120} />
                <div className="grid grid-cols-2 gap-2">
                  <input className={inp} placeholder="City" value={f.city} onChange={set('city')} maxLength={60} />
                  <input className={inp} placeholder="GSTIN (optional)" value={f.gstin} onChange={set('gstin')} maxLength={20} />
                </div>
                <input className={inp} placeholder="Approx. monthly purchase (e.g. ₹50,000)" value={f.monthlyVolume} onChange={set('monthlyVolume')} maxLength={60} />
                <textarea className={inp} rows={2} placeholder="Anything else? (optional)" value={f.message} onChange={set('message')} maxLength={600} />
                <button disabled={busy} className="py-2.5 rounded-xl bg-green-600 text-white font-bold text-sm disabled:opacity-60">{busy ? 'Sending…' : 'Send enquiry'}</button>
              </form>
            )}
          </div>
        </div>
      ,
        document.body)}
    </>
  );
}
