import { useNavigate } from 'react-router-dom';
import MarketsAdmin from '../../components/admin/MarketsAdmin';

const TOOLS = [
  ['dev-settings', '🔧', 'Dev Settings', 'Payment test mode, order minimum, offers, delivery rules'],
  ['business', '🏢', 'Business', 'Business (B2B) customers and configuration'],
  ['wallets', '💳', 'Wallets', 'Customer wallets, manual credit / debit'],
  ['whatsapp-inbox', '💬', 'WhatsApp', 'Inbox, replies and auto-reply'],
  ['users-cart', '👥', 'User Activity', 'Who is browsing, carts, filters'],
  ['bulk-harvest', '🌾', 'Bulk Harvest', 'Bulk harvest offers'],
  ['news', '📰', 'News', 'News shown in the app'],
];

export default function MarketsPage() {
  const navigate = useNavigate();
  const openTool = (t) => { try { sessionStorage.setItem('tab:kbdAdmin', t); } catch { /* ignore */ } navigate(`/admin/koyambedu?tab=${t}`); };
  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <h1 className="text-xl font-black text-gray-900 mb-1">Wholesale Markets</h1>
        <p className="text-xs text-gray-500 mb-4">All cities at a glance. Open a market to manage it in Koyambedu Daily.</p>
        <MarketsAdmin />
      </div>
      <div>
        <h2 className="font-black text-gray-800 mb-1">Platform tools</h2>
        <p className="text-xs text-gray-500 mb-3">Super admin only — these apply across all markets.</p>
        <div className="grid grid-cols-2 gap-3">
          {TOOLS.map(([t, icon, label, desc]) => (
            <button key={t} onClick={() => openTool(t)} className="text-left bg-white border rounded-2xl p-3 active:scale-95 transition">
              <p className="text-xl">{icon}</p>
              <p className="text-sm font-black text-gray-900">{label}</p>
              <p className="text-[11px] text-gray-500 leading-snug">{desc}</p>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
