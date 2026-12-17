// Fire-and-forget activity log for logged-in Express customers (page / product views, searches, checkout opened).
// Never throws, de-duplicates rapid repeats, and is skipped for guests (no sign-in redirect risk).
import api from './api';
const seen = new Map();
export function trackExpress(user, type, data = {}) {
  if (!user) return;
  const key = `${type}|${data.productId || ''}|${data.query || ''}|${data.page || ''}|${data.storeId || ''}`;
  const now = Date.now();
  if (now - (seen.get(key) || 0) < 20000) return;
  seen.set(key, now);
  api.post('/express/activity', { type, ...data }).catch(() => {});
}
