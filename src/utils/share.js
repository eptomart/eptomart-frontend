// One place for "Share on WhatsApp" — opens the WhatsApp share sheet (app on phones, web on desktop).
export function shareOnWhatsApp(text) {
  const url = `https://wa.me/?text=${encodeURIComponent(text)}`;
  try { window.gtag?.('event', 'share', { method: 'whatsapp', content_type: 'page' }); } catch { /* ignore */ }
  if (/iphone|ipad|ipod/i.test(navigator.userAgent)) window.location.href = url;
  else window.open(url, '_blank', 'noopener');
}
