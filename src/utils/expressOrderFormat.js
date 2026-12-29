// Shared formatting for Express orders (order lists, invoice, printed bills)
const DAY = 24 * 60 * 60 * 1000;
const istYmd = (d) => new Date(d.getTime() + 330 * 60 * 1000).toISOString().slice(0, 10);

// "Today · 4:00 PM - 6:00 PM" · "Tomorrow · …" · "Mon 29 Dec · …" · "Quick Delivery (~30 min)" — '' when the order has no slot
export function slotText(order, { absolute = false } = {}) {
  const s = order?.deliverySlot || order || {};
  if (!s.label && !s.date) return '';
  let day = '';
  if (s.date && /^\d{4}-\d{2}-\d{2}$/.test(s.date)) {
    // Relative to NOW (an order placed yesterday for "tomorrow" is delivering "Today" now). Printed/saved copies use the plain date.
    const now = new Date();
    const today = istYmd(now), tomorrow = istYmd(new Date(now.getTime() + DAY)), yesterday = istYmd(new Date(now.getTime() - DAY));
    day = !absolute && s.date === today ? 'Today' : !absolute && s.date === tomorrow ? 'Tomorrow' : !absolute && s.date === yesterday ? 'Yesterday'
      : new Date(`${s.date}T12:00:00+05:30`).toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit', month: 'short', timeZone: 'Asia/Kolkata' });
  }
  return [day, s.label].filter(Boolean).join(' · ');
}

// "12.5 kg · 6 bunches · 3 pieces" — quantity of the (non-declined) items by unit. Grams roll into kg, ml into litres.
const PLURAL = { bunch: 'bunches', piece: 'pieces', dozen: 'dozen', string: 'strings', box: 'boxes', pack: 'packs', bag: 'bags', crate: 'crates', tray: 'trays', bottle: 'bottles', leaf: 'leaves' };
export function qtySummary(order) {
  const t = {};
  for (const i of order?.items || []) {
    if (i.status === 'declined') continue;
    let u = String(i.unit || '').toLowerCase().trim(), q = Number(i.quantity) || 0;
    if (!q) continue;
    if (u === 'gram' || u === 'g' || u === 'gm') { u = 'kg'; q /= 1000; }
    else if (u === 'ml') { u = 'litre'; q /= 1000; }
    else if (u === 'kgs') u = 'kg';
    t[u || 'item'] = (t[u || 'item'] || 0) + q;
  }
  const r = (n) => Math.round(n * 100) / 100;
  const order_ = ['kg', 'litre'];
  const keys = Object.keys(t).sort((a, b) => (order_.indexOf(a) < 0 ? 9 : order_.indexOf(a)) - (order_.indexOf(b) < 0 ? 9 : order_.indexOf(b)));
  return keys.map(k => {
    const v = r(t[k]);
    if (k === 'kg') return `${v} kg`;
    if (k === 'litre') return `${v} L`;
    return `${v} ${v === 1 ? k : (PLURAL[k] || k + 's')}`;
  }).join(' · ');
}

// "Added today, 4:10 PM" · "Added yesterday, 6:30 PM" · "Added 27 Dec, 9:05 AM" — when a customer put an item in the cart
export function addedText(d) {
  if (!d) return '';
  const t = new Date(d); if (isNaN(t)) return '';
  const day = istYmd(t), now = new Date();
  const time = t.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' });
  const label = day === istYmd(now) ? 'today' : day === istYmd(new Date(now.getTime() - DAY)) ? 'yesterday'
    : t.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' });
  return `Added ${label}, ${time}`;
}

// One-line postal address
export const addressText = (a = {}) => [a.addressLine, a.landmark ? `Landmark: ${a.landmark}` : '', a.city, a.pincode].filter(Boolean).join(', ');

export const money = (n) => `₹${(Number(n) || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
