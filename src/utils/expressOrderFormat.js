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

// One-line postal address
export const addressText = (a = {}) => [a.addressLine, a.landmark ? `Landmark: ${a.landmark}` : '', a.city, a.pincode].filter(Boolean).join(', ');

export const money = (n) => `₹${(Number(n) || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
