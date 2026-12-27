// Shared formatting for Express orders (order lists, invoice, printed bills)
const DAY = 24 * 60 * 60 * 1000;
const istYmd = (d) => new Date(d.getTime() + 330 * 60 * 1000).toISOString().slice(0, 10);

// "Today · 4:00 PM - 6:00 PM" · "Tomorrow · …" · "Mon 29 Dec · …" · "Quick Delivery (~30 min)" — '' when the order has no slot
export function slotText(order) {
  const s = order?.deliverySlot || order || {};
  if (!s.label && !s.date) return '';
  let day = '';
  if (s.date && /^\d{4}-\d{2}-\d{2}$/.test(s.date)) {
    const base = order?.createdAt ? new Date(order.createdAt) : new Date();
    const today = istYmd(base), tomorrow = istYmd(new Date(base.getTime() + DAY));
    day = s.date === today ? 'Today' : s.date === tomorrow ? 'Tomorrow'
      : new Date(`${s.date}T12:00:00+05:30`).toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit', month: 'short', timeZone: 'Asia/Kolkata' });
  }
  return [day, s.label].filter(Boolean).join(' · ');
}

// One-line postal address
export const addressText = (a = {}) => [a.addressLine, a.landmark ? `Landmark: ${a.landmark}` : '', a.city, a.pincode].filter(Boolean).join(', ');

export const money = (n) => `₹${(Number(n) || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
