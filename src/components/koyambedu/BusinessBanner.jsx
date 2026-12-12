// "Special offers for registered businesses" banner + small enquiry form. Renders nothing unless the admin's
// master switch is on, and hides itself for customers who are already on the business list.
import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import api from '../../utils/api';
import { useAuth } from '../../context/AuthContext';

const TYPES = ['Hotel / Restaurant', 'Caterer', 'Retailer / Shop', 'Institution / Canteen', 'Other'];
const blank = { contactName: '', businessName: '', businessType: TYPES[0], phone: '', email: '', city: '', gstin: '', monthlyVolume: '', message: '' };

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
  const set = (k) => (e) => setF(x => ({ ...x, [k]: e.target.value }));
  const submit = async (e) => {
    e.preventDefault(); setBusy(true);
    try { await api.post('/koyambedu/business/enquiry', f); setDone(true); toast.success('Enquiry sent'); }
    catch (err) { toast.error(err?.response?.data?.message || 'Could not send — please try again'); }
    finally { setBusy(false); }
  };
  const inp = 'w-full border border-gray-200 rounded-xl px-3 py-2 text-sm bg-white';

  return (
    <>
      <div className="w-full mb-4 rounded-2xl px-4 py-3 flex items-center gap-3" style={{ background: 'linear-gradient(135deg,#0f3d2e,#14532d)', boxShadow: '0 2px 12px rgba(0,0,0,0.12)' }}>
        <span className="text-2xl">🏢</span>
        <div className="flex-1 min-w-0">
          <p className="text-white text-sm font-extrabold leading-tight">{cfg.bannerTitle}</p>
          <p className="text-emerald-100 text-[11px] leading-snug mt-0.5">{cfg.bannerText}</p>
        </div>
        <button onClick={() => { setDone(false); setOpen(true); }} className="shrink-0 text-[11px] font-extrabold text-emerald-900 bg-white rounded-full px-3 py-1.5 active:scale-95">Contact us</button>
      </div>

      {open && (
        <div className="fixed inset-0 z-[9980] bg-black/50 flex items-end sm:items-center justify-center" onClick={() => setOpen(false)}>
          <div className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl p-5 max-h-[92vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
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
      )}
    </>
  );
}
