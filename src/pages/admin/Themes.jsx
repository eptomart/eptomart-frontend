// Super admin: festival themes for the whole app. Create as many as you like (or start from a festival
// template), preview on this device, make one live, or let it switch itself on and off by date.
import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import api from '../../utils/api';
import { palette, setPreview, applyTheme } from '../../utils/theme';

const EFFECTS = [['none', 'None'], ['snow', 'Snow ❄'], ['confetti', 'Confetti 🎊'], ['sparkle', 'Sparkles ✨'], ['lanterns', 'Lanterns 🪔'], ['hearts', 'Hearts ❤'], ['flowers', 'Flowers 🌸']];

// Starting points — everything can be edited. Dates are set by the admin each year.
const TEMPLATES = [
  { name: 'Christmas', mascot: 'santa', mascotMessage: '🎅 Ho ho ho! Merry Christmas from Eptomart!\nWishing you a joyful, fresh & healthy season.', gifts: [{ amount: 50, minOrder: 499 }, { amount: 25, minOrder: 249 }], secondary: '#2e7d32', badge: '🎄 Holiday Season', logoEmoji: '🎅', ornament: '⭐', lights: true, iconTint: true, emoji: '🎄', primary: '#c62828', accent: '#2e7d32', dark: '#1b2a1f', pageBg: '#fff7f5', effect: 'snow', text: 'Merry Christmas from Eptomart! 🎅 Fresh fruits & hampers for your celebration' },
  { name: 'New Year', secondary: '#f9a825', badge: '🎆 Happy New Year', logoEmoji: '🥳', ornament: '✨', lights: true, iconTint: true, emoji: '🎆', primary: '#7b1fa2', accent: '#f9a825', dark: '#140a24', pageBg: '#fbf7ff', effect: 'confetti', text: 'Happy New Year! Start the year fresh with Eptomart' },
  { name: 'Pongal', secondary: '#558b2f', badge: '🌾 Pongal', logoEmoji: '🌾', ornament: '🍯', lights: false, iconTint: true, emoji: '🌾', primary: '#f9a825', accent: '#2e7d32', dark: '#3e2a05', pageBg: '#fffbea', effect: 'sparkle', text: 'இனிய பொங்கல் வாழ்த்துகள்! Happy Pongal — fresh produce for the festival' },
  { name: 'Diwali', secondary: '#f9a825', badge: '🪔 Festival of Lights', logoEmoji: '🪔', ornament: '✨', lights: true, iconTint: true, emoji: '🪔', primary: '#ef6c00', accent: '#b71c1c', dark: '#2d1300', pageBg: '#fff8ef', effect: 'lanterns', text: 'Happy Diwali! Light up the festival with Eptomart gift hampers' },
  { name: 'Eid', secondary: '#00695c', badge: '🌙 Eid Mubarak', logoEmoji: '🌙', ornament: '⭐', lights: true, iconTint: true, emoji: '🌙', primary: '#00897b', accent: '#c9a227', dark: '#062b2b', pageBg: '#f3fbf9', effect: 'sparkle', text: 'Eid Mubarak! Fresh fruits & dry fruits for your celebration' },
  { name: 'Independence Day', secondary: '#138808', badge: '🇮🇳 Jai Hind', logoEmoji: '🇮🇳', ornament: '🇮🇳', lights: false, iconTint: true, emoji: '🇮🇳', primary: '#ff9933', accent: '#138808', dark: '#000080', pageBg: '', effect: 'confetti', text: 'Happy Independence Day from Eptomart 🇮🇳' },
  { name: 'Republic Day', secondary: '#138808', badge: '🇮🇳 Republic Day', logoEmoji: '🇮🇳', ornament: '🇮🇳', lights: false, iconTint: true, emoji: '🇮🇳', primary: '#ff9933', accent: '#138808', dark: '#0b1b6b', pageBg: '', effect: 'confetti', text: 'Happy Republic Day from Eptomart 🇮🇳' },
  { name: "Valentine's Day", secondary: '#ad1457', badge: '💝 Valentine’s', logoEmoji: '💘', ornament: '💗', lights: false, iconTint: true, emoji: '💝', primary: '#e91e63', accent: '#8e24aa', dark: '#2a0a18', pageBg: '#fff5f8', effect: 'hearts', text: "Happy Valentine's Day! Fruit baskets & gifts for your loved ones" },
  { name: 'Holi', secondary: '#00acc1', badge: '🎨 Happy Holi', logoEmoji: '🎨', ornament: '🌈', lights: false, iconTint: true, emoji: '🎨', primary: '#8e24aa', accent: '#00acc1', dark: '#1f0a2b', pageBg: '#fdf6ff', effect: 'confetti', text: 'Happy Holi! Colourful fresh fruits from Eptomart' },
  { name: 'Onam', secondary: '#2e7d32', badge: '🌼 Happy Onam', logoEmoji: '🌼', ornament: '🌸', lights: false, iconTint: true, emoji: '🌼', primary: '#f9a825', accent: '#2e7d32', dark: '#3b2a06', pageBg: '#fffcec', effect: 'flowers', text: 'Happy Onam! Fresh vegetables for the Sadya' },
  { name: 'Tamil New Year', secondary: '#2e7d32', badge: '🌺 Puthandu', logoEmoji: '🌺', ornament: '🥭', lights: false, iconTint: true, emoji: '🌺', primary: '#e65100', accent: '#2e7d32', dark: '#2b1305', pageBg: '#fff8f1', effect: 'flowers', text: 'இனிய தமிழ் புத்தாண்டு நல்வாழ்த்துகள்! Happy Tamil New Year' },
  { name: 'Navratri', secondary: '#f57c00', badge: '🪷 Navratri', logoEmoji: '🪷', ornament: '✨', lights: true, iconTint: true, emoji: '🪷', primary: '#d81b60', accent: '#f57c00', dark: '#2b0a18', pageBg: '#fff6f9', effect: 'sparkle', text: 'Happy Navratri! Fresh fruits for your vrat' },
];
const blank = { name: '', emoji: '🎉', primary: '#f4941c', accent: '#4f46e5', dark: '#0b1928', pageBg: '', secondary: '', badge: '', logoEmoji: '', ornament: '', lights: false, iconTint: false, bannerText: '', bannerLink: '', bannerEnabled: true, effect: 'none', effectIntensity: 'low', mascot: 'none', mascotImage: '', mascotMessage: '', gifts: [], giftMaxUses: 300, autoApply: false, startAt: '', endAt: '' };
const toLocal = (d) => { if (!d) return ''; const x = new Date(d); const p = (n) => String(n).padStart(2, '0'); return `${x.getFullYear()}-${p(x.getMonth() + 1)}-${p(x.getDate())}`; };
const FEST = (f) => ({ mascot: f.mascot || 'none', mascotImage: f.mascotImage || '', mascotMessage: f.mascotMessage || '', secondary: f.secondary, badge: f.badge, logoEmoji: f.logoEmoji, ornament: f.ornament, lights: f.lights, iconTint: f.iconTint });
const toTheme = (f) => ({ name: f.name, emoji: f.emoji, primary: f.primary, accent: f.accent, dark: f.dark, pageBg: f.pageBg, ...FEST(f), effect: f.effect, effectIntensity: f.effectIntensity,
  banner: { enabled: f.bannerEnabled, text: f.bannerText, link: f.bannerLink } });

function Swatches({ t }) {
  return (
    <div className="flex gap-1 items-center">
      {[t.primary, t.accent, t.dark].map((c, i) => <span key={i} className="w-5 h-5 rounded-full border border-white shadow" style={{ background: c }} />)}
    </div>
  );
}

export default function Themes() {
  const [themes, setThemes] = useState([]); const [liveId, setLiveId] = useState(null); const [loading, setLoading] = useState(true);
  const [form, setForm] = useState(null); const [editId, setEditId] = useState(null); const [busy, setBusy] = useState(false);
  const load = () => api.get('/theme/admin').then(({ data }) => { setThemes(data.themes || []); setLiveId(data.liveId || null); }).catch(() => toast.error('Failed to load themes')).finally(() => setLoading(false));
  useEffect(() => { load(); }, []);

  const startNew = (tpl) => { setEditId(null); setForm(tpl ? { ...blank, ...tpl, bannerText: tpl.text } : { ...blank }); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  const startEdit = (t) => { setEditId(t._id); setForm({ name: t.name, emoji: t.emoji, primary: t.primary, accent: t.accent, dark: t.dark, pageBg: t.pageBg || '', secondary: t.secondary || '', badge: t.badge || '', logoEmoji: t.logoEmoji || '', ornament: t.ornament || '', lights: !!t.lights, iconTint: !!t.iconTint, mascot: t.mascot || 'none', mascotImage: t.mascotImage || '', mascotMessage: t.mascotMessage || '', gifts: (t.gifts || []).map(g => ({ amount: g.amount, minOrder: g.minOrder || 0, code: g.code || '' })), giftMaxUses: t.giftMaxUses || 300, bannerText: t.banner?.text || '', bannerLink: t.banner?.link || '', bannerEnabled: t.banner?.enabled !== false, effect: t.effect, effectIntensity: t.effectIntensity, autoApply: !!t.autoApply, startAt: toLocal(t.startAt), endAt: toLocal(t.endAt) }); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  const payload = (f) => ({ name: f.name, emoji: f.emoji, primary: f.primary, accent: f.accent, dark: f.dark, pageBg: f.pageBg, ...FEST(f), gifts: (f.gifts || []).map(g => ({ amount: Number(g.amount), minOrder: Number(g.minOrder) || 0 })), giftMaxUses: Number(f.giftMaxUses) || 300, effect: f.effect, effectIntensity: f.effectIntensity,
    banner: { enabled: f.bannerEnabled, text: f.bannerText, link: f.bannerLink }, autoApply: f.autoApply, startAt: f.startAt || null, endAt: f.endAt ? `${f.endAt}T23:59:59` : null });
  const save = async (e) => {
    e.preventDefault(); setBusy(true);
    try {
      const body = payload(form); if (body.startAt) body.startAt = `${body.startAt}T00:00:00`;
      if (editId) await api.put(`/theme/admin/${editId}`, body); else await api.post('/theme/admin', body);
      toast.success(editId ? 'Theme updated' : 'Theme added'); setForm(null); setEditId(null); load();
    } catch (err) { toast.error(err?.response?.data?.message || 'Could not save'); } finally { setBusy(false); }
  };
  const act = async (fn, ok) => { try { await fn(); toast.success(ok); load(); } catch (err) { toast.error(err?.response?.data?.message || 'Failed'); } };
  const preview = (t) => { const th = { ...t, banner: t.banner }; setPreview(th); applyTheme(th); window.location.assign('/'); };
  const previewForm = () => { const th = toTheme(form); setPreview(th); window.location.assign('/'); };

  const F = (k) => (e) => setForm(f => ({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));
  const field = 'border rounded-lg px-3 py-2 text-sm w-full';
  const Color = ({ k, label, optional }) => (
    <label className="text-xs font-semibold text-gray-500">{label}
      <div className="flex items-center gap-2 mt-1">
        <input type="color" value={form[k] || '#ffffff'} onChange={F(k)} className="w-10 h-9 rounded border" />
        <input value={form[k]} onChange={F(k)} placeholder={optional ? 'none' : '#rrggbb'} className="border rounded-lg px-2 py-2 text-sm w-28" />
        {optional && form[k] && <button type="button" onClick={() => setForm(f => ({ ...f, [k]: '' }))} className="text-[11px] text-red-500">Clear</button>}
      </div>
    </label>
  );

  return (
    <div className="max-w-4xl">
      <div className="mb-4">
        <h1 className="text-xl font-black text-gray-800">Festival themes</h1>
        <p className="text-sm text-gray-500">Recolour the whole Eptomart app (website, Android and iPhone) for a festival, with a greeting banner and a light animation. Make one live now, or give it dates and it switches itself on and off.</p>
      </div>

      {!form && (
        <div className="bg-white border rounded-2xl p-4 mb-4">
          <p className="text-sm font-bold text-gray-700 mb-2">Add a theme</p>
          <div className="flex flex-wrap gap-2">
            {TEMPLATES.map(t => (
              <button key={t.name} onClick={() => startNew(t)} className="px-3 py-1.5 rounded-full border text-xs font-bold bg-white hover:bg-gray-50">{t.emoji} {t.name}</button>
            ))}
            <button onClick={() => startNew(null)} className="px-3 py-1.5 rounded-full bg-gray-800 text-white text-xs font-bold">+ Blank theme</button>
          </div>
        </div>
      )}

      {form && (
        <form onSubmit={save} className="bg-white border rounded-2xl p-4 mb-4 grid gap-3">
          <h2 className="font-bold text-gray-800">{editId ? 'Edit theme' : 'New theme'}</h2>
          <div className="grid grid-cols-[80px_1fr] gap-3">
            <label className="text-xs font-semibold text-gray-500">Emoji<input value={form.emoji} onChange={F('emoji')} className={`${field} mt-1 text-center`} /></label>
            <label className="text-xs font-semibold text-gray-500">Name<input value={form.name} onChange={F('name')} placeholder="e.g. Christmas 2026" className={`${field} mt-1`} /></label>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <Color k="primary" label="Main colour" />
            <Color k="accent" label="Accent (Express)" />
            <Color k="dark" label="Dark (headers)" />
            <Color k="secondary" label="Green replacement" optional />
            <Color k="pageBg" label="Page tint" optional />
          </div>
          {/* live mini preview of the generated palette */}
          <div className="flex items-center gap-2 flex-wrap">
            {[[form.primary, 'primary'], [form.accent, 'accent']].map(([c, n]) => {
              const p = palette(c); if (!p) return null;
              return <div key={n} className="flex">{Object.values(p).map((v, i) => <span key={i} className="w-6 h-6" style={{ background: `rgb(${v})` }} />)}</div>;
            })}
            <button type="button" className="px-4 py-1.5 rounded-lg text-white text-xs font-bold" style={{ background: form.primary }}>Add to cart</button>
          </div>

          <div className="rounded-xl border p-3 grid gap-3">
            <p className="text-xs font-bold text-gray-600">Festive touches (all optional)</p>
            <div className="grid sm:grid-cols-3 gap-3">
              <label className="text-xs font-semibold text-gray-500">Badge beside the logo
                <input value={form.badge} onChange={F('badge')} maxLength={30} placeholder="🎄 Holiday Season" className={`${field} mt-1`} /></label>
              <label className="text-xs font-semibold text-gray-500">Icon on the logo corner
                <input value={form.logoEmoji} onChange={F('logoEmoji')} maxLength={8} placeholder="🎅" className={`${field} mt-1`} /></label>
              <label className="text-xs font-semibold text-gray-500">Icon on every category
                <input value={form.ornament} onChange={F('ornament')} maxLength={8} placeholder="⭐" className={`${field} mt-1`} /></label>
            </div>
            <div className="flex flex-wrap gap-4">
              <label className="flex items-center gap-2 text-sm text-gray-700"><input type="checkbox" checked={form.lights} onChange={F('lights')} /> Twinkling lights under the header</label>
              <label className="flex items-center gap-2 text-sm text-gray-700"><input type="checkbox" checked={form.iconTint} onChange={F('iconTint')} /> Category icons use the theme colours</label>
            </div>
            <p className="text-[11px] text-gray-400">“Green replacement” recolours the app’s green (buttons, in-stock, success). Leave it blank to keep Eptomart green.</p>
          </div>

          <div className="grid gap-2">
            <label className="text-xs font-semibold text-gray-500">Greeting banner (shown at the top of customer pages)
              <input value={form.bannerText} onChange={F('bannerText')} maxLength={140} placeholder="e.g. Merry Christmas! Free delivery on orders above ₹499" className={`${field} mt-1`} /></label>
            <div className="grid sm:grid-cols-2 gap-2">
              <input value={form.bannerLink} onChange={F('bannerLink')} placeholder="Banner link (optional), e.g. /fruitbaskets" className={field} />
              <label className="flex items-center gap-2 text-sm text-gray-700"><input type="checkbox" checked={form.bannerEnabled} onChange={F('bannerEnabled')} /> Show the banner</label>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <label className="text-xs font-semibold text-gray-500">Animation
              <select value={form.effect} onChange={F('effect')} className={`${field} mt-1`}>{EFFECTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
            <label className="text-xs font-semibold text-gray-500">Amount
              <select value={form.effectIntensity} onChange={F('effectIntensity')} className={`${field} mt-1`}><option value="low">Light</option><option value="medium">More</option></select></label>
          </div>

          <div className="rounded-xl border p-3 grid sm:grid-cols-2 gap-3">
            <label className="text-xs font-semibold text-gray-500">Festive mascot
              <select value={form.mascot} onChange={F('mascot')} className={`${field} mt-1`}><option value="none">None</option><option value="santa">🎅 Santa at the bottom (tap for wishes + gift code)</option></select></label>
            <label className="text-xs font-semibold text-gray-500 sm:col-span-2">Your own Santa artwork (optional)
              <input value={form.mascotImage} onChange={F('mascotImage')} placeholder="https://… transparent PNG/WebP of your own Santa (replaces the built-in one)" className={`${field} mt-1`} />
              <span className="block text-[10px] font-normal text-gray-400 mt-0.5">Made with an AI image tool or a designer, background removed, about 600px wide. Leave blank to use the Eptomart Santa (“Tap me for gift”).</span></label>
            <div className="sm:col-span-2"><button type="button" onClick={() => { setPreview({ ...toTheme(form), mascot: 'santa' }); window.location.assign('/?santa=1'); }} className="px-3 py-2 rounded-lg border-2 border-red-300 text-red-700 text-xs font-bold">🎅 Test Santa now (opens home)</button>
              <span className="text-[10px] text-gray-400 ml-2">Shows Santa within a second, even if the phone has “reduce motion” on.</span></div>
            <label className="text-xs font-semibold text-gray-500 sm:col-span-2">Merry Christmas wishes (shown when Santa is tapped)
              <textarea rows={3} value={form.mascotMessage} onChange={F('mascotMessage')} maxLength={240} placeholder="🎅 Merry Christmas! Wishing you a joyful, fresh & healthy season." className={`${field} mt-1`} /></label>
            <div className="sm:col-span-2 rounded-lg bg-red-50 border border-red-100 p-3">
              <p className="text-xs font-bold text-red-800">🎁 Santa’s gifts — up to 5 flat-off offers</p>
              <p className="text-[10px] text-gray-500 mb-2">A random code is generated for each offer when you save / enable the theme. Santa gives one at random per customer (one use each). Codes stop working when the theme is switched off.</p>
              {(form.gifts || []).map((g, i) => (
                <div key={i} className="flex flex-wrap items-center gap-2 mb-2">
                  <span className="text-xs text-gray-600">Flat ₹</span>
                  <input type="number" min="1" max="5000" value={g.amount} onChange={(e) => setForm(f => ({ ...f, gifts: f.gifts.map((x, j) => j === i ? { ...x, amount: e.target.value } : x) }))} className={`${field} w-20`} />
                  <span className="text-xs text-gray-600">off, min order ₹</span>
                  <input type="number" min="0" value={g.minOrder} onChange={(e) => setForm(f => ({ ...f, gifts: f.gifts.map((x, j) => j === i ? { ...x, minOrder: e.target.value } : x) }))} className={`${field} w-24`} />
                  {g.code && <code className="text-xs font-bold bg-white border border-dashed border-red-300 text-red-700 px-2 py-1 rounded">{g.code}</code>}
                  <button type="button" onClick={() => setForm(f => ({ ...f, gifts: f.gifts.filter((_, j) => j !== i) }))} className="text-xs text-red-600 font-bold">Remove</button>
                </div>
              ))}
              <div className="flex flex-wrap items-center gap-3">
                {(form.gifts || []).length < 5 && <button type="button" onClick={() => setForm(f => ({ ...f, gifts: [...(f.gifts || []), { amount: 50, minOrder: 0 }] }))} className="px-3 py-1.5 rounded-lg border border-red-300 text-red-700 text-xs font-bold">+ Add gift</button>}
                <label className="text-xs text-gray-600">Each code usable
                  <input type="number" min="1" value={form.giftMaxUses} onChange={F('giftMaxUses')} className={`${field} w-20 mx-1 inline-block`} />times in total</label>
              </div>
            </div>
          </div>

          <div className="rounded-xl border p-3 grid gap-2">
            <label className="flex items-center gap-2 text-sm font-semibold text-gray-700"><input type="checkbox" checked={form.autoApply} onChange={F('autoApply')} /> Switch on and off automatically by date</label>
            {form.autoApply && (
              <div className="grid grid-cols-2 gap-3">
                <label className="text-xs font-semibold text-gray-500">From<input type="date" value={form.startAt} onChange={F('startAt')} className={`${field} mt-1`} /></label>
                <label className="text-xs font-semibold text-gray-500">To (included)<input type="date" value={form.endAt} onChange={F('endAt')} className={`${field} mt-1`} /></label>
              </div>
            )}
            <p className="text-[11px] text-gray-400">A theme you make live yourself always wins over scheduled ones.</p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button disabled={busy} className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-bold disabled:opacity-50">{busy ? 'Saving…' : editId ? 'Save changes' : 'Add theme'}</button>
            <button type="button" onClick={previewForm} className="px-4 py-2 rounded-lg border text-sm font-bold">Preview on this device</button>
            <button type="button" onClick={() => { setForm(null); setEditId(null); }} className="px-4 py-2 rounded-lg border text-sm">Cancel</button>
          </div>
        </form>
      )}

      <div className="bg-white border rounded-2xl p-4">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-bold text-gray-800">Your themes</h2>
          {liveId && <button onClick={() => act(() => api.post('/theme/admin/deactivate'), 'Back to the normal Eptomart look')} className="px-3 py-1.5 rounded-lg border border-red-200 text-red-600 text-xs font-bold">Switch festival theme off</button>}
        </div>
        {loading ? <p className="text-sm text-gray-400">Loading…</p> : themes.length === 0 ? <p className="text-sm text-gray-400 py-6 text-center">No themes yet — pick a festival above to start.</p> : (
          <div className="grid gap-2">
            {themes.map(t => {
              const live = String(t._id) === String(liveId);
              return (
                <div key={t._id} className={`border rounded-xl p-3 flex flex-wrap items-center gap-3 ${live ? 'border-green-400 bg-green-50' : ''}`}>
                  <span className="text-2xl">{t.emoji}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-bold text-gray-800 text-sm">{t.name}</p>
                      {live && <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-green-600 text-white">LIVE NOW</span>}
                      {t.isActive && <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-gray-800 text-white">Selected by you</span>}
                      {t.autoApply && <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-700">Auto {toLocal(t.startAt)} → {toLocal(t.endAt)}</span>}
                    </div>
                    <p className="text-[11px] text-gray-400 truncate">{t.banner?.text || 'No banner'} · {EFFECTS.find(e => e[0] === t.effect)?.[1]}</p>
                  </div>
                  <Swatches t={t} />
                  <div className="flex flex-wrap gap-1.5">
                    {!t.isActive && <button onClick={() => act(() => api.post(`/theme/admin/${t._id}/activate`), `${t.name} is now live`)} className="px-3 py-1.5 rounded-lg bg-green-600 text-white text-xs font-bold">Make live</button>}
                    {t.isActive && <button onClick={() => act(() => api.post('/theme/admin/deactivate'), 'Theme switched off')} className="px-3 py-1.5 rounded-lg border text-xs font-bold">Switch off</button>}
                    <button onClick={() => preview(t)} className="px-3 py-1.5 rounded-lg border text-xs font-bold">Preview</button>
                    <button onClick={() => startEdit(t)} className="px-3 py-1.5 rounded-lg border text-xs font-bold">Edit</button>
                    <button onClick={() => window.confirm(`Delete "${t.name}"?`) && act(() => api.delete(`/theme/admin/${t._id}`), 'Deleted')} className="px-3 py-1.5 rounded-lg border border-red-200 text-red-600 text-xs font-bold">Delete</button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
