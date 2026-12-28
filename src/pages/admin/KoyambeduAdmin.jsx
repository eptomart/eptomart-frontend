import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import HomePicksManager from '../../components/admin/HomePicksManager';
import AiAssistantToggle from '../../components/admin/AiAssistantToggle';
import { GlobalFeeWaiver, OffersSettings } from '../../components/koyambedu/FeeWaiver';
import UserActivityPanel, { ViewAsButton, ImportListButton } from '../../components/koyambedu/UserActivityPanel';
import api from '../../utils/api';
import KoyambeduImageUploader from '../../components/koyambedu/KoyambeduImageUploader';
import KoyambeduVariantProductForm, { makeEmptyVariantProduct, getVariantOverlapError } from '../../components/koyambedu/KoyambeduVariantProductForm';
import KoyambeduScheduleAdmin from './KoyambeduScheduleAdmin';
import PrinterTab from './koyambedu/PrinterTab';
import FulfillmentTab from './koyambedu/FulfillmentTab';
import ProcurementManagersPanel from './koyambedu/ProcurementManagersPanel';
import PNLTab from './koyambedu/PNLTab';
import BulkHarvestTab from './koyambedu/BulkHarvestTab';
import NewsTab from './koyambedu/NewsTab';
import QuotationTab from './koyambedu/QuotationTab';
import HubsTab from './koyambedu/HubsTab';
import { isBluetoothSupported, connectPrinter, disconnectPrinter, isPrinterConnected, printProcurementViaBluetooth } from '../../utils/thermalPrinter';
import WhatsAppMediaContent from '../../components/admin/WhatsAppMedia';
import KoyambeduDailyPricePanel from '../../components/koyambedu/KoyambeduDailyPricePanel';
import toast from 'react-hot-toast';
import CustomReportTab from './koyambedu/CustomReportTab';
import BusinessAdminPanel from '../../components/koyambedu/BusinessAdminPanel';
import { imgThumb } from '../../utils/cloudinary';
import { FiToggleLeft, FiToggleRight, FiClock, FiTruck, FiX } from 'react-icons/fi';
import usePersistedTab from '../../utils/usePersistedTab';
import { getAdminMarket, setAdminMarket } from '../../utils/market';

const TAB_LIST = ['dashboard', 'orders', 'pending-approval', 'alerts', 'cancelled-orders', 'sellers', 'seller-admins', 'categories', 'products', 'combos', 'product-approvals', 'daily-price', 'schedule', 'hubs', 'printer', 'fulfillment', 'pnl', 'bulk-harvest', 'news', 'refund-requests', 'wallets', 'users-cart', 'procurement', 'offers', 'quotation', 'reports', 'whatsapp-inbox', 'business', 'dev-settings'];

// Tabs whose actions are Super-Admin-only on the server — a market owner never sees them.
const OWNER_HIDDEN_TABS = ['pending-approval', 'alerts', 'product-approvals', 'schedule', 'hubs', 'wallets', 'users-cart', 'whatsapp-inbox', 'business', 'dev-settings', 'bulk-harvest', 'news'];

// Platform-level tools live on the super admin's "Wholesale Markets" page, not in a market's tab bar.
export const PLATFORM_TABS = ['dev-settings', 'business', 'wallets', 'whatsapp-inbox', 'users-cart', 'bulk-harvest', 'news'];
const PLATFORM_LABELS = { 'dev-settings': '🔧 Dev Settings', business: '🏢 Business', wallets: '💳 Wallets', 'whatsapp-inbox': '💬 WhatsApp', 'users-cart': '👥 User Activity', 'bulk-harvest': '🌾 Bulk Harvest', news: '📰 News' };

const EXPIRY_OPTIONS = [
  { value: 'never', label: 'Never (Manual Disable Only)' },
  { value: '30m',   label: '30 Minutes' },
  { value: '1h',    label: '1 Hour' },
  { value: '2h',    label: '2 Hours' },
  { value: 'eod',   label: 'End of Day' },
];

// Must match ALL_SLOTS labels in KoyambeduCheckout.jsx exactly — orders store
// order.deliverySlot as that label string, so report filters compare against
// these same values. A mismatch here silently returns zero matching orders.
const DELIVERY_SLOTS = [
  '7 AM – 9 AM',
  '9 AM – 12 PM',
  '12 PM – 2 PM',
  '2 PM – 4 PM',
];

// ── PDF generation helper ────────────────────────────────────────
function generateReportHtml(title, subtitle, content) {
  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8"/>
  <title>${title}</title>
  <style>
    body { font-family: Arial, sans-serif; font-size: 12px; color: #1a1a1a; margin: 20px; }
    h1 { font-size: 18px; color: #14532d; margin-bottom: 4px; }
    h2 { font-size: 14px; color: #374151; margin: 16px 0 6px; }
    h3 { font-size: 12px; color: #6b7280; margin: 12px 0 4px; border-bottom: 1px solid #e5e7eb; padding-bottom: 4px; }
    .subtitle { color: #6b7280; font-size: 11px; margin-bottom: 16px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 16px; font-size: 11px; }
    th { background: #f0fdf4; color: #14532d; font-weight: bold; padding: 6px 8px; text-align: left; border: 1px solid #d1fae5; }
    td { padding: 5px 8px; border: 1px solid #e5e7eb; }
    tr:nth-child(even) td { background: #f9fafb; }
    .summary-box { background: #f0fdf4; border: 1px solid #d1fae5; border-radius: 6px; padding: 10px; margin-bottom: 16px; }
    .summary-row { display: flex; justify-content: space-between; padding: 3px 0; }
    .label { color: #6b7280; }
    .value { font-weight: bold; color: #14532d; }
    .sa-header { background: #ecfdf5; padding: 6px 10px; margin: 14px 0 6px; border-left: 3px solid var(--brand-2,#16a34a); font-weight: bold; font-size: 13px; }
    .page-break { page-break-before: always; }
    @media print { button { display: none; } }
  </style>
</head>
<body>
  <h1>${title}</h1>
  <div class="subtitle">${subtitle}</div>
  ${content}
  <script>window.onload=()=>window.print();</script>
</body>
</html>`;
}

// ── Combos / Flash Sale settings panel ────────
// Combo PRODUCTS are ordinary Koyambedu products (isCombo flag, edited via
// the normal Products tab's Add/Edit form). This panel only controls the
// combo-specific feature toggle + same-day cutoff + slots + delivery
// pricing + minimum order value — mirrors FruitBasketAdmin's SettingsTab
// (see that file), repointed at /koyambedu/combos/admin/settings/*.
// When featureEnabled is OFF, or the cart has no combo item, checkout falls
// back 100% to normal Koyambedu Daily slots/charges — nothing here changes
// any existing Koyambedu behaviour by itself.
function CombosSettingsTab() {
  const [settings, setSettings] = useState(null);
  const [saving, setSaving]     = useState(false);

  const load = () => api.get('/koyambedu/combos/admin/settings').then(r => setSettings(r.data.settings)).catch(() => toast.error('Failed to load combo settings'));
  useEffect(() => { load(); }, []);

  if (!settings) return <p className="text-sm text-gray-400">Loading…</p>;

  const toggleFeature = async () => {
    setSaving(true);
    try {
      const { data } = await api.patch('/koyambedu/combos/admin/settings/feature', { enabled: !settings.featureEnabled });
      setSettings(data.settings);
      toast.success(data.settings.featureEnabled ? 'Combos & Flash Sale is now LIVE' : 'Combos & Flash Sale turned OFF');
    } catch { toast.error('Failed to update'); }
    finally { setSaving(false); }
  };

  const saveSameDayDelivery = async () => {
    setSaving(true);
    try {
      const { data } = await api.put('/koyambedu/combos/admin/settings/same-day-delivery', {
        enabled: settings.sameDayDelivery.enabled, cutoffTime: settings.sameDayDelivery.cutoffTime,
      });
      setSettings(s => ({ ...s, sameDayDelivery: data.sameDayDelivery }));
      toast.success('Same-day delivery settings saved');
    } catch { toast.error('Save failed'); }
    finally { setSaving(false); }
  };

  const saveSlots = async () => {
    setSaving(true);
    try {
      const { data } = await api.put('/koyambedu/combos/admin/settings/delivery-slots', { slots: settings.deliverySlots });
      setSettings(s => ({ ...s, deliverySlots: data.deliverySlots }));
      toast.success('Delivery slots saved');
    } catch { toast.error('Save failed'); }
    finally { setSaving(false); }
  };

  const saveDeliveryCharges = async () => {
    setSaving(true);
    try {
      const { data } = await api.put('/koyambedu/combos/admin/settings/delivery-charges', settings.delivery);
      setSettings(s => ({ ...s, delivery: data.delivery }));
      toast.success('Delivery pricing saved');
    } catch { toast.error('Save failed'); }
    finally { setSaving(false); }
  };

  const saveMinOrder = async () => {
    setSaving(true);
    try {
      const { data } = await api.put('/koyambedu/combos/admin/settings/min-order', { value: settings.minOrderValue?.value ?? 0 });
      setSettings(s => ({ ...s, minOrderValue: data.minOrderValue }));
      toast.success('Minimum order value saved');
    } catch { toast.error('Save failed'); }
    finally { setSaving(false); }
  };

  const togglePlatformFeeDiscount = async () => {
    setSaving(true);
    try {
      const nextEnabled = !settings.platformFeeDiscount?.enabled;
      const { data } = await api.put('/koyambedu/combos/admin/settings/platform-fee-discount', { enabled: nextEnabled });
      setSettings(s => ({ ...s, platformFeeDiscount: data.platformFeeDiscount }));
      toast.success(`Platform fee discount ${nextEnabled ? 'enabled' : 'disabled'}`);
    } catch { toast.error('Save failed'); }
    finally { setSaving(false); }
  };

  const savePlatformFeeDiscountValue = async () => {
    setSaving(true);
    try {
      const { data } = await api.put('/koyambedu/combos/admin/settings/platform-fee-discount', {
        type: settings.platformFeeDiscount?.type || 'flat',
        value: Number(settings.platformFeeDiscount?.value ?? 0),
      });
      setSettings(s => ({ ...s, platformFeeDiscount: data.platformFeeDiscount }));
      toast.success('Platform fee discount saved');
    } catch { toast.error('Save failed'); }
    finally { setSaving(false); }
  };

  const updateSlot = (i, field, val) => setSettings(s => {
    const slots = [...s.deliverySlots]; slots[i] = { ...slots[i], [field]: val }; return { ...s, deliverySlots: slots };
  });
  const addSlot = () => setSettings(s => ({ ...s, deliverySlots: [...s.deliverySlots, { key: `slot${Date.now()}`, label: '', startTime: '09:00', endTime: '12:00', enabled: true }] }));
  const removeSlot = (i) => setSettings(s => ({ ...s, deliverySlots: s.deliverySlots.filter((_, idx) => idx !== i) }));

  return (
    <div className="space-y-5 max-w-2xl">
      {/* Master toggle */}
      <div className="bg-white border border-gray-100 rounded-xl p-4 flex items-center justify-between" style={{ boxShadow: '0 1px 6px rgba(0,0,0,0.05)' }}>
        <div>
          <p className="font-bold text-gray-800 text-sm">Combos & Flash Sale — Master Switch</p>
          <p className="text-xs text-gray-500 mt-0.5">
            When OFF, combo items behave like any other Koyambedu product (usual slots/charges).
            When ON, a cart containing a combo item uses the same-day cutoff, slots, delivery pricing
            and minimum order set below instead.
          </p>
        </div>
        <button onClick={toggleFeature} disabled={saving} className="flex-shrink-0">
          {settings.featureEnabled
            ? <FiToggleRight size={34} className="text-purple-600" />
            : <FiToggleLeft size={34} className="text-gray-300" />}
        </button>
      </div>

      {/* Same-day cutoff */}
      <div className="bg-white border border-gray-100 rounded-xl p-4" style={{ boxShadow: '0 1px 6px rgba(0,0,0,0.05)' }}>
        <p className="font-bold text-gray-800 text-sm mb-3 flex items-center gap-1.5"><FiClock size={14} /> Same-Day Delivery Cutoff (combo orders)</p>
        <div className="flex items-center gap-3">
          <label className="flex items-center gap-1.5 text-sm">
            <input type="checkbox" checked={settings.sameDayDelivery.enabled}
              onChange={e => setSettings(s => ({ ...s, sameDayDelivery: { ...s.sameDayDelivery, enabled: e.target.checked } }))} />
            Enabled
          </label>
          <input type="time" value={settings.sameDayDelivery.cutoffTime}
            onChange={e => setSettings(s => ({ ...s, sameDayDelivery: { ...s.sameDayDelivery, cutoffTime: e.target.value } }))}
            className="border border-gray-200 rounded-lg px-2.5 py-1.5 text-sm" />
          <button onClick={saveSameDayDelivery} disabled={saving} className="ml-auto text-xs font-bold bg-purple-600 text-white px-3 py-1.5 rounded-lg">Save</button>
        </div>
      </div>

      {/* Delivery slots */}
      <div className="bg-white border border-gray-100 rounded-xl p-4" style={{ boxShadow: '0 1px 6px rgba(0,0,0,0.05)' }}>
        <div className="flex items-center justify-between mb-3">
          <p className="font-bold text-gray-800 text-sm flex items-center gap-1.5"><FiTruck size={14} /> Delivery Slots (combo orders)</p>
          <button onClick={addSlot} className="text-xs text-purple-600 font-bold">+ Add slot</button>
        </div>
        <div className="space-y-2">
          {settings.deliverySlots.map((s, i) => (
            <div key={s.key} className="flex items-center gap-2">
              <input type="checkbox" checked={s.enabled} onChange={e => updateSlot(i, 'enabled', e.target.checked)} />
              <input value={s.label} onChange={e => updateSlot(i, 'label', e.target.value)} placeholder="Label"
                className="flex-1 border border-gray-200 rounded-lg px-2.5 py-1.5 text-xs" />
              <input type="time" value={s.startTime} onChange={e => updateSlot(i, 'startTime', e.target.value)} className="border border-gray-200 rounded-lg px-2 py-1.5 text-xs" />
              <input type="time" value={s.endTime} onChange={e => updateSlot(i, 'endTime', e.target.value)} className="border border-gray-200 rounded-lg px-2 py-1.5 text-xs" />
              <button onClick={() => removeSlot(i)} className="text-red-400"><FiX size={15} /></button>
            </div>
          ))}
        </div>
        <button onClick={saveSlots} disabled={saving} className="mt-3 text-xs font-bold bg-purple-600 text-white px-3 py-1.5 rounded-lg">Save Slots</button>
      </div>

      {/* Delivery charges */}
      <div className="bg-white border border-gray-100 rounded-xl p-4" style={{ boxShadow: '0 1px 6px rgba(0,0,0,0.05)' }}>
        <p className="font-bold text-gray-800 text-sm mb-1 flex items-center gap-1.5"><FiTruck size={14} /> Delivery Charges (combo orders, distance-based)</p>
        <p className="text-xs text-gray-500 mb-3">Free delivery within the radius below; beyond that, a charge applies per extra block of distance.</p>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-[11px] text-gray-500 font-semibold">Free delivery radius (km)</label>
            <input type="number" value={settings.delivery.freeRadiusKm}
              onChange={e => setSettings(s => ({ ...s, delivery: { ...s.delivery, freeRadiusKm: e.target.value } }))}
              className="w-full border border-gray-200 rounded-lg px-2.5 py-1.5 text-sm mt-1" />
          </div>
          <div>
            <label className="text-[11px] text-gray-500 font-semibold">Charge block size (km)</label>
            <input type="number" value={settings.delivery.blockSizeKm}
              onChange={e => setSettings(s => ({ ...s, delivery: { ...s.delivery, blockSizeKm: e.target.value } }))}
              className="w-full border border-gray-200 rounded-lg px-2.5 py-1.5 text-sm mt-1" />
          </div>
          <div>
            <label className="text-[11px] text-gray-500 font-semibold">Charge per block (₹)</label>
            <input type="number" value={settings.delivery.chargePerBlock}
              onChange={e => setSettings(s => ({ ...s, delivery: { ...s.delivery, chargePerBlock: e.target.value } }))}
              className="w-full border border-gray-200 rounded-lg px-2.5 py-1.5 text-sm mt-1" />
          </div>
          <div>
            <label className="text-[11px] text-gray-500 font-semibold">Max delivery distance (km)</label>
            <input type="number" value={settings.delivery.maxDeliveryKm}
              onChange={e => setSettings(s => ({ ...s, delivery: { ...s.delivery, maxDeliveryKm: e.target.value } }))}
              className="w-full border border-gray-200 rounded-lg px-2.5 py-1.5 text-sm mt-1" />
          </div>
        </div>
        <p className="text-[11px] text-gray-400 mt-2">
          Example: free for the first {settings.delivery.freeRadiusKm || 5} km, then ₹{settings.delivery.chargePerBlock || 40} for every additional {settings.delivery.blockSizeKm || 5} km.
        </p>
        <button onClick={saveDeliveryCharges} disabled={saving} className="mt-3 text-xs font-bold bg-purple-600 text-white px-3 py-1.5 rounded-lg">Save Pricing</button>
      </div>

      {/* Minimum order value */}
      <div className="bg-white border border-gray-100 rounded-xl p-4" style={{ boxShadow: '0 1px 6px rgba(0,0,0,0.05)' }}>
        <p className="font-bold text-gray-800 text-sm mb-1">Minimum Order Value (combo orders)</p>
        <p className="text-xs text-gray-500 mb-3">Applies only when a combo item is in the cart and the feature above is ON. Set 0 for no minimum.</p>
        <div className="flex items-center gap-3">
          <span className="text-sm text-gray-500">₹</span>
          <input type="number" min="0" value={settings.minOrderValue?.value ?? 0}
            onChange={e => setSettings(s => ({ ...s, minOrderValue: { ...s.minOrderValue, value: e.target.value } }))}
            className="border border-gray-200 rounded-lg px-2.5 py-1.5 text-sm w-32" />
          <button onClick={saveMinOrder} disabled={saving} className="ml-auto text-xs font-bold bg-purple-600 text-white px-3 py-1.5 rounded-lg">Save</button>
        </div>
      </div>

      {/* Platform fee discount — reward for meeting the combo minimum above.
          Independent from the normal-cart discount in Dev Settings. */}
      <div className="bg-white border border-gray-100 rounded-xl p-4" style={{ boxShadow: '0 1px 6px rgba(0,0,0,0.05)' }}>
        <div className="flex items-center justify-between mb-3">
          <div>
            <p className="font-bold text-gray-800 text-sm">Platform Fee Discount (combo orders)</p>
            <p className="text-xs text-gray-500 mt-0.5">Applied automatically once the combo minimum above is met — no coupon needed.</p>
          </div>
          <button onClick={togglePlatformFeeDiscount} disabled={saving} className="flex-shrink-0">
            {settings.platformFeeDiscount?.enabled
              ? <FiToggleRight size={30} className="text-purple-600" />
              : <FiToggleLeft size={30} className="text-gray-300" />}
          </button>
        </div>
        <div className="flex gap-2">
          <select value={settings.platformFeeDiscount?.type || 'flat'}
            onChange={e => setSettings(s => ({ ...s, platformFeeDiscount: { ...s.platformFeeDiscount, type: e.target.value } }))}
            className="border border-gray-200 rounded-lg px-2.5 py-1.5 text-sm">
            <option value="flat">₹ Flat off</option>
            <option value="percent">% Off</option>
          </select>
          <input type="number" min="0" value={settings.platformFeeDiscount?.value ?? 0}
            onChange={e => setSettings(s => ({ ...s, platformFeeDiscount: { ...s.platformFeeDiscount, value: e.target.value } }))}
            className="flex-1 border border-gray-200 rounded-lg px-2.5 py-1.5 text-sm" />
          <button onClick={savePlatformFeeDiscountValue} disabled={saving} className="shrink-0 text-xs font-bold bg-purple-600 text-white px-3 py-1.5 rounded-lg">Save</button>
        </div>
      </div>

      <div className="bg-purple-50 border border-purple-100 rounded-xl p-4">
        <p className="text-xs text-purple-800">
          To create a combo: go to the <strong>Products</strong> tab → <strong>Add Product</strong> for any seller →
          check <strong>"Mark as Combo / Flash Sale item"</strong> → list its addons (e.g. "500 gm Tamarind", "250 gm Garlic").
          It will then show up here with a purple <strong>Combo</strong> badge and stays in the same shop/cart/checkout as every
          other Koyambedu Daily product.
        </p>
      </div>
    </div>
  );
}

// ── Danger Zone component ─────────────────────
function DangerZone() {
  const [confirm, setConfirm] = useState('');
  const [wiping,  setWiping]  = useState(false);
  const [result,  setResult]  = useState(null);

  const handleWipe = async () => {
    if (confirm !== 'DELETE ALL') {
      toast.error('Type DELETE ALL exactly to confirm'); return;
    }
    setWiping(true);
    try {
      const { data } = await api.delete('/koyambedu/admin/wipe-all');
      setResult(data.deleted);
      setConfirm('');
      toast.success('All Koyambedu data wiped');
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Wipe failed');
    } finally { setWiping(false); }
  };

  return (
    <div className="space-y-4 mt-2">
      <div className="bg-red-50 border-2 border-red-200 rounded-2xl p-5">
        <h2 className="font-black text-red-700 text-base mb-1">⚠️ Danger Zone</h2>
        <p className="text-red-600 text-sm mb-4 leading-relaxed">
          This will permanently delete <strong>all</strong> Koyambedu data:
          products, sellers, seller-admins, orders, carts, and categories.
          <br />Main user accounts are <strong>not</strong> affected.
          <br /><span className="font-bold">This cannot be undone.</span>
        </p>

        {result && (
          <div className="bg-white border border-red-200 rounded-xl p-3 mb-4 text-xs text-gray-700 space-y-1">
            <p className="font-bold text-red-700 mb-1">✓ Wiped successfully:</p>
            {Object.entries(result).map(([k, v]) => (
              <p key={k}>{k}: <strong>{v}</strong> deleted</p>
            ))}
          </div>
        )}

        <label className="block text-sm font-bold text-red-700 mb-1">
          Type <code className="bg-red-100 px-1 rounded">DELETE ALL</code> to confirm
        </label>
        <input
          type="text"
          value={confirm}
          onChange={e => setConfirm(e.target.value)}
          placeholder="DELETE ALL"
          className="w-full border-2 border-red-300 rounded-xl px-3 py-2.5 text-sm font-mono mb-3 focus:outline-none focus:border-red-500"
        />
        <button
          onClick={handleWipe}
          disabled={wiping || confirm !== 'DELETE ALL'}
          className="w-full bg-red-600 text-white font-black py-3 rounded-xl disabled:opacity-40 transition active:scale-95">
          {wiping ? 'Wiping…' : '🗑️ Wipe All Koyambedu Data'}
        </button>
      </div>
    </div>
  );
}


const STATUS_OPTIONS = [
  // payment_pending = Razorpay checkout was opened but verify-payment never
  // completed (customer closed the app, lost network, etc.). Surfaced here so
  // admin can filter for these and reconcile them — see the "Verify Payment"
  // button on each such order below — instead of them being invisible.
  'payment_pending','placed','pending_confirmation','price_revision_pending','confirmed',
  'packing','dispatched','delivered','reported','cancelled','closed',
];
const STATUS_COLOR = {
  payment_pending:'bg-red-100 text-red-700', placed:'bg-gray-100 text-gray-700', pending_confirmation:'bg-yellow-100 text-yellow-700',
  price_revision_pending:'bg-orange-100 text-orange-700', confirmed:'bg-green-100 text-green-700',
  packing:'bg-purple-100 text-purple-700', dispatched:'bg-blue-100 text-blue-700',
  delivered:'bg-green-200 text-green-800', reported:'bg-rose-100 text-rose-700', cancelled:'bg-red-100 text-red-700',
};
const SELLER_STATUS_COLOR = {
  pending_review: 'bg-yellow-100 text-yellow-700',
  approved:       'bg-green-100 text-green-700',
  rejected:       'bg-red-100 text-red-700',
  suspended:      'bg-orange-100 text-orange-700',
};

export default function KoyambeduAdmin() {
  const navigate = useNavigate();
  const { isSuperAdmin, isMarketOwner } = useAuth();
  const [tab,     setTab]     = usePersistedTab('kbdAdmin', 'dashboard');
  const platformView = isSuperAdmin && PLATFORM_TABS.includes(tab);
  // Platform tools are super-admin only; anyone else is sent back to the dashboard.
  useEffect(() => { if (!isSuperAdmin && PLATFORM_TABS.includes(tab)) setTab('dashboard'); }, [isSuperAdmin, tab]); // eslint-disable-line
  // A market owner (not super admin) lands in THEIR market, not the default one.
  useEffect(() => {
    if (isSuperAdmin || getAdminMarket()) return;
    api.get('/markets/mine').then(({ data }) => {
      const m = data.markets?.[0];
      if (m && !m.isDefault) { setAdminMarket(m); window.location.reload(); }
    }).catch(() => {});
  }, [isSuperAdmin]);
  const [stats,   setStats]   = useState(null);
  const [orders,  setOrders]  = useState([]);
  const [sellers, setSellers] = useState([]);
  const [sellerAdmins, setSellerAdmins] = useState([]);
  const [cats,    setCats]    = useState([]);
  const [loading, setLoading] = useState(false);
  const [statusFilter, setStatusFilter] = useState('');
  const [searchOrder,  setSearchOrder]  = useState('');
  const [sellerFilter, setSellerFilter] = useState('');
  const [saFilter,     setSaFilter]     = useState('');
  const [catFilter,    setCatFilter]    = useState('');

  // Category create/edit modal
  const [showCatForm,  setShowCatForm]  = useState(false);
  const [catFormEdit,  setCatFormEdit]  = useState(null); // null = create, object = edit
  const [catForm,      setCatForm]      = useState({ name:'', nameTamil:'', icon:'🌿', image:'', description:'', sortOrder:'0' });
  const [catImgUploading, setCatImgUploading] = useState(false);
  const [catSaving,    setCatSaving]    = useState(false);

  // Customer quick-glance popover (order count / approx spend for a buyer)
  const [customerGlance, setCustomerGlance] = useState(null); // { loading, data, error }
  const openCustomerGlance = (order) => {
    const buyerId = order.buyer?._id || order.buyer;
    const phone = order.buyer?.phone || order.shippingAddress?.phone || '';
    if (!buyerId && !phone) return;
    setCustomerGlance({ loading: true, data: null, error: null });
    const params = new URLSearchParams();
    if (buyerId) params.set('buyerId', buyerId);
    if (phone) params.set('phone', phone);
    api.get(`/koyambedu/admin/customers/glance?${params}`)
      .then(r => setCustomerGlance({ loading: false, data: r.data.customer, error: null }))
      .catch(() => setCustomerGlance({ loading: false, data: null, error: 'Failed to load customer summary' }));
  };

  // Order update modal
  const [updateModal, setUpdateModal] = useState(null);
  const [newStatus,    setNewStatus]  = useState('');
  const [delivPartner, setDelivPartner] = useState('');
  const [adminNotes,   setAdminNotes]  = useState('');
  const [updating,     setUpdating]    = useState(false);

  // Reschedule delivery date/slot modal (Super Admin only)
  const [rescheduleModal, setRescheduleModal] = useState(null); // order object
  const [rescheduleDate,  setRescheduleDate]  = useState('');
  const [rescheduleSlot,  setRescheduleSlot]  = useState('slot2');
  const [rescheduling,    setRescheduling]    = useState(false);

  // Manually place an order for a customer whose payment was collected
  // outside the normal checkout flow (e.g. lost to the dismiss/verify race
  // condition, or a UPI payment link sent directly). Builds the order from
  // the customer's own current cart via the same validated placeOrder logic,
  // then confirms it paid only after independently checking the given
  // Razorpay payment ID with Razorpay itself.
  const [manualOrderModal, setManualOrderModal] = useState(false);
  const [manualOrderForm,  setManualOrderForm]  = useState({
    customerPhone: '', razorpayPaymentId: '', adminNote: '',
    fullName: '', phone: '', addressLine1: '', addressLine2: '', city: 'Chennai', pincode: '', landmark: '',
    lat: '', lng: '', areaName: '',
    deliverySlotKey: 'slot2', deliveryDate: '',
  });
  const [manualOrderSubmitting, setManualOrderSubmitting] = useState(false);

  // SellerAdmin create modal
  const [showSaCreate, setShowSaCreate] = useState(false);
  const [saForm, setSaForm] = useState({ userId:'', name:'', businessName:'', contactPhone:'', contactEmail:'' });
  const [saCreating, setSaCreating] = useState(false);
  const [userQuery,   setUserQuery]   = useState('');
  const [userResults, setUserResults] = useState([]);
  const [selectedUser, setSelectedUser] = useState(null);
  const [userSearching, setUserSearching] = useState(false);

  // Reject reason modal
  const [rejectModal, setRejectModal] = useState(null); // { id, type: 'seller'|'sa' }
  const [rejectReason, setRejectReason] = useState('');

  // Edit Seller modal (SuperAdmin only)
  const [editSeller,    setEditSeller]    = useState(null); // seller object
  const [editForm,      setEditForm]      = useState({});
  const [editSaving,    setEditSaving]    = useState(false);

  // Review SA edit modal (SuperAdmin only)
  const [reviewEditSeller, setReviewEditSeller] = useState(null); // seller with pendingEdit
  const [reviewEditSaving, setReviewEditSaving] = useState(false);

  // Create Seller modal (SuperAdmin only)
  const [showCreateSeller, setShowCreateSeller] = useState(false);
  const [createSellerForm, setCreateSellerForm] = useState({
    ownerName: '', businessName: '', stallNumber: '', marketSection: '',
    contactPhone: '', contactEmail: '', commissionRate: '10', description: '',
    assignedSellerAdminId: '',
  });
  const [approvedSaList, setApprovedSaList] = useState([]);
  const [createSellerSaving, setCreateSellerSaving] = useState(false);

  // Add Product modal (admin adds product for any seller)
  const [showAddProduct,   setShowAddProduct]   = useState(false);
  const [addProdSeller,    setAddProdSeller]     = useState(null); // full seller object
  const [kbdCategories,    setKbdCategories]     = useState([]);
  const [kbdProdForm,      setKbdProdForm]       = useState(makeEmptyVariantProduct);
  const [addProdSaving,    setAddProdSaving]      = useState(false);

  // Products tab
  const [products,       setProducts]       = useState([]);
  const [prodSearch,     setProdSearch]     = useState('');
  const [prodAvail,      setProdAvail]      = useState('');
  const [editProduct,    setEditProduct]    = useState(null); // product being edited (null = add mode)
  const [editProdSaving, setEditProdSaving] = useState(false);

  // Product approvals tab
  const [pendingNewProducts,  setPendingNewProducts]  = useState([]);
  const [pendingEditProducts, setPendingEditProducts] = useState([]);
  const [prodApprovalSaving,  setProdApprovalSaving]  = useState(null); // productId being actioned

  // Extended order filters
  const [orderDeliveryDate,    setOrderDeliveryDate]    = useState('');
  const [orderDeliverySlot,    setOrderDeliverySlot]    = useState('');
  const [orderSaFilter,        setOrderSaFilter]        = useState('');
  const [orderCustomerSearch,  setOrderCustomerSearch]  = useState('');
  const [saAdminList,          setSaAdminList]          = useState([]);

  // Item-level actions
  const [expandedOrderId,  setExpandedOrderId]   = useState(null);
  const [walletHistories,  setWalletHistories]   = useState({}); // { [orderId]: { loading, txns } }
  const [editQtyModal,     setEditQtyModal]       = useState(null); // {order, itemIdx, currentQty}
  const [newQty,           setNewQty]             = useState('');
  const [qtyUpdating,      setQtyUpdating]        = useState(false);
  const [decliningItem,    setDecliningItem]       = useState(null); // {orderId, itemIdx, itemName}

  // Pending approval tab (sa_review_submitted orders)
  const [pendingApprovalOrders, setPendingApprovalOrders] = useState([]);
  const [approveModal,   setApproveModal]   = useState(null); // order object
  const [approveAction,  setApproveAction]  = useState('approve'); // 'approve' | 'reject'
  const [approveNotes,   setApproveNotes]   = useState('');
  const [approving,      setApproving]      = useState(false);
  const [cancelOrderModal, setCancelOrderModal] = useState(null); // order object
  const [cancelReason,   setCancelReason]   = useState('');
  const [cancelling,     setCancelling]     = useState(false);

  // Cancelled orders tab
  const [cancelledOrders,  setCancelledOrders]  = useState([]);
  const [deliveryAlerts,   setDeliveryAlerts]   = useState([]);

  // Hero video settings (Koyambedu home)
  const [heroVideoCfg, setHeroVideoCfg] = useState({ enabled: false, url: '', poster: '', caption: '' });
  const [heroSaving,   setHeroSaving]   = useState(false);
  const [heroUploading, setHeroUploading] = useState(false);
  const uploadHeroVideoFile = async (file) => {
    if (!file) return;
    if (!file.type.startsWith('video/')) { toast.error('Please choose a video file (MP4/WebM)'); return; }
    if (file.size > 50 * 1024 * 1024) { toast.error('Video too large — keep it under 50MB (10–15s at 720p is ideal)'); return; }
    setHeroUploading(true);
    try {
      const fd = new FormData();
      fd.append('video', file);
      const { data } = await api.post('/koyambedu/admin/hero-video/upload', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setHeroVideoCfg(c => ({ ...c, url: data.url, poster: data.poster || c.poster, enabled: true }));
      toast.success('Video uploaded! Review the preview, then press Save.');
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Upload failed — try a smaller MP4');
    } finally {
      setHeroUploading(false);
    }
  };
  useEffect(() => {
    api.get('/settings')
      .then(r => {
        const v = r.data?.settings?.koyambeduHeroVideo;
        if (v) setHeroVideoCfg({ enabled: !!v.enabled, url: v.url || '', poster: v.poster || '', caption: v.caption || '' });
      })
      .catch(() => {});
  }, []);
  const saveHeroVideo = async () => {
    if (heroVideoCfg.enabled && !heroVideoCfg.url.trim()) { toast.error('Enter a video URL to enable the hero video'); return; }
    setHeroSaving(true);
    try {
      await api.put('/settings', { koyambeduHeroVideo: { ...heroVideoCfg, url: heroVideoCfg.url.trim(), poster: heroVideoCfg.poster.trim() } });
      toast.success('Hero video settings saved');
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Only Super Admin can change this');
    } finally {
      setHeroSaving(false);
    }
  };
  const [cancelledExpanded, setCancelledExpanded] = useState({});

  // Refund requests tab
  const [refundRequests,   setRefundRequests]   = useState([]);
  const [refundStatusFilter, setRefundStatusFilter] = useState('pending');
  const [refundUpdating,   setRefundUpdating]   = useState(null);

  // All-customer wallets tab
  const [allWallets,          setAllWallets]          = useState([]);
  const [walletSummary,       setWalletSummary]        = useState(null);
  const [walletSearch,        setWalletSearch]         = useState('');
  const [walletBalFilter,     setWalletBalFilter]      = useState('all');
  const [walletSort,          setWalletSort]           = useState('balance_desc');
  const [walletPage,          setWalletPage]           = useState(1);
  const [walletTotalPages,    setWalletTotalPages]      = useState(1);
  const [walletTotal,         setWalletTotal]          = useState(0);
  const [walletExpanded,      setWalletExpanded]       = useState({}); // { [walletId]: { txns, refundRequests, loading } }
  const [walletManualModal,   setWalletManualModal]    = useState(null); // { walletId, type: 'credit'|'debit', user }
  const [walletManualAmt,     setWalletManualAmt]      = useState('');
  const [walletManualReason,  setWalletManualReason]   = useState('');
  const [walletManualSaving,  setWalletManualSaving]   = useState(false);

  // Invoice download (Super Admin — Order Summary)
  const [invoiceDownloading, setInvoiceDownloading] = useState({}); // { [orderId]: true }

  // Admin costs (per order — internal only)
  const [costsModal,    setCostsModal]    = useState(null); // order object
  const [costsForm,     setCostsForm]     = useState({ actualDeliveryCost: '', miscExpenses: '', transportCharge: '', packingCharge: '', costNote: '' });
  const [costsSaving,   setCostsSaving]   = useState(false);

  // Partial refund modal
  const [refundModal,   setRefundModal]   = useState(null); // order object
  const [refundAmt,     setRefundAmt]     = useState('');
  const [refundReason,  setRefundReason]  = useState('');
  const [refunding,     setRefunding]     = useState(false);


  // Reports tab
  const [rptType,       setRptType]       = useState('order-report');   // 'order-report' | 'product-consolidation' | 'cashflow'
  const [rptDate,       setRptDate]       = useState('');
  const [rptSlot,       setRptSlot]       = useState('');
  const [rptSa,         setRptSa]         = useState('');
  const [rptData,       setRptData]       = useState(null);
  const [rptLoading,    setRptLoading]    = useState(false);

  // Dev Settings tab — Payment Test Mode
  const [devSettings,    setDevSettings]    = useState(null);   // { enabled, expiresAt, enabledBy, enabledAt, auditLog }
  const [devLoading,     setDevLoading]     = useState(false);
  const [devExpiresIn,   setDevExpiresIn]   = useState('never');
  const [devSaving,      setDevSaving]      = useState(false);
  // Lightweight poll: fetch current test-mode status for dashboard banner
  const [testModeActive, setTestModeActive] = useState(false);

  // Dev Settings tab — Same-Day Delivery cutoff + on/off gate
  const [sameDaySettings, setSameDaySettings] = useState(null); // { enabled, cutoffTime, updatedByName, updatedAt }
  const [sameDaySaving,   setSameDaySaving]   = useState(false);
  const [sameDayCutoffInput, setSameDayCutoffInput] = useState('09:00');

  // Dev Settings tab — Low Weight Order Promo
  const [lowWeightSettings, setLowWeightSettings] = useState(null); // { enabled, couponCode, thresholdKg, updatedByName, updatedAt, couponStatus }
  const [lowWeightSaving,   setLowWeightSaving]   = useState(false);
  const [lowWeightCodeInput,      setLowWeightCodeInput]      = useState('');
  const [lowWeightThresholdInput, setLowWeightThresholdInput] = useState('12');

  // Dev Settings tab — Normal-Products Minimum Order + Platform Fee Discount
  // (combo carts have their own independent minimum + discount — see the
  // "Combos" tab / CombosSettingsTab instead)
  const [orderMinSettings, setOrderMinSettings] = useState(null); // { value, platformFeeDiscount: {enabled,type,value}, updatedByName, updatedAt }
  const [orderMinSaving,   setOrderMinSaving]   = useState(false);

  // Users Cart tab (SuperAdmin) — in-progress customer carts
  const [usersCarts,      setUsersCarts]      = useState([]);
  const [usersCartSearch, setUsersCartSearch] = useState('');

  // WhatsApp Inbox tab
  const [waMsgs,         setWaMsgs]         = useState([]);
  const [waUnread,       setWaUnread]       = useState(0);
  const [waUnreadFilter, setWaUnreadFilter] = useState(false);
  const [waReplyModal,   setWaReplyModal]   = useState(null); // message object
  const [waReplyText,    setWaReplyText]    = useState('');
  const [waReplying,     setWaReplying]     = useState(false);

  useEffect(() => { loadTab(tab); }, [tab]);

  // Load seller admin list for order filter on first visit
  useEffect(() => {
    api.get('/koyambedu/admin/seller-admins').then(r => setSaAdminList(r.data.sellerAdmins || [])).catch(() => {});
  }, []);

  // Toggle expanded order, and for Super Admin fetch wallet history on first expand
  const expandOrder = (orderId) => {
    const isNowExpanding = expandedOrderId !== orderId;
    setExpandedOrderId(isNowExpanding ? orderId : null);
    if (isNowExpanding && isSuperAdmin) {
      setWalletHistories(prev => {
        if (prev[orderId]) return prev; // already loaded
        // Kick off fetch
        api.get(`/koyambedu/admin/orders/${orderId}/wallet-history`)
          .then(({ data }) => setWalletHistories(p => ({ ...p, [orderId]: { loading: false, txns: data.transactions || [] } })))
          .catch(() => setWalletHistories(p => ({ ...p, [orderId]: { loading: false, txns: [] } })));
        return { ...prev, [orderId]: { loading: true, txns: [] } };
      });
    }
  };

  const loadTab = async (t) => {
    setLoading(true);
    try {
      if (t === 'dashboard') {
        const { data } = await api.get('/koyambedu/admin/dashboard');
        setStats(data.stats);
      } else if (t === 'orders') {
        const params = new URLSearchParams();
        if (statusFilter)           params.set('status', statusFilter);
        if (searchOrder)            params.set('search', searchOrder);
        if (orderDeliveryDate)      params.set('deliveryDate', orderDeliveryDate);
        if (orderDeliverySlot)      params.set('deliverySlot', orderDeliverySlot);
        if (orderSaFilter)          params.set('sellerAdmin', orderSaFilter);
        if (orderCustomerSearch)    params.set('customerSearch', orderCustomerSearch);
        const { data } = await api.get(`/koyambedu/admin/orders?${params}&limit=100`);
        setOrders(data.orders || []);
      } else if (t === 'pending-approval') {
        const { data } = await api.get('/koyambedu/admin/orders/pending-approval');
        setPendingApprovalOrders(data.orders || []);
      } else if (t === 'alerts') {
        const { data } = await api.get('/koyambedu/admin/alerts');
        setDeliveryAlerts(data.alerts || []);
      } else if (t === 'cancelled-orders') {
        const { data } = await api.get('/koyambedu/admin/orders?status=cancelled&limit=200');
        const partial  = await api.get('/koyambedu/admin/orders?itemStatus=declined&limit=200');
        const combined = [...(data.orders || []), ...(partial.data?.orders || [])];
        // Deduplicate by _id
        const seen = new Set();
        setCancelledOrders(combined.filter(o => { if (seen.has(o._id)) return false; seen.add(o._id); return true; }));
      } else if (t === 'refund-requests') {
        const { data } = await api.get(`/koyambedu/admin/refund-requests?status=${refundStatusFilter}`);
        setRefundRequests(data.requests || []);
      } else if (t === 'wallets') {
        const params = new URLSearchParams({ balanceFilter: walletBalFilter, sort: walletSort, page: walletPage, limit: 50 });
        if (walletSearch.trim()) params.set('search', walletSearch.trim());
        const { data } = await api.get(`/koyambedu/admin/wallets?${params}`);
        setAllWallets(data.wallets || []);
        setWalletSummary(data.summary || null);
        setWalletTotalPages(data.pages || 1);
        setWalletTotal(data.total || 0);
      } else if (t === 'sellers') {
        const params = sellerFilter ? `?status=${sellerFilter}` : '';
        const { data } = await api.get(`/koyambedu/admin/sellers${params}`);
        setSellers(data.sellers || []);
      } else if (t === 'seller-admins') {
        const params = saFilter ? `?status=${saFilter}` : '';
        const { data } = await api.get(`/koyambedu/admin/seller-admins${params}`);
        setSellerAdmins(data.sellerAdmins || []);
      } else if (t === 'categories') {
        const params = catFilter ? `?status=${catFilter}` : '';
        const { data } = await api.get(`/koyambedu/admin/categories${params}`);
        setCats(data.categories || []);
      } else if (t === 'products') {
        const params = new URLSearchParams();
        if (prodSearch) params.set('search', prodSearch);
        if (prodAvail)  params.set('available', prodAvail);
        const { data } = await api.get(`/koyambedu/admin/products?${params}`);
        setProducts(data.products || []);
      } else if (t === 'combos') {
        // Reuses the same product list as the Products tab, filtered client-side
        // by isCombo in the render below — keeps this additive, no new endpoint.
        const { data } = await api.get('/koyambedu/admin/products');
        setProducts(data.products || []);
      } else if (t === 'product-approvals') {
        const { data } = await api.get('/koyambedu/admin/products/pending');
        setPendingNewProducts(data.pendingNew || []);
        setPendingEditProducts(data.pendingEdits || []);
      } else if (t === 'dev-settings') {
        setDevLoading(true);
        const { data } = await api.get('/koyambedu/admin/dev-settings/payment-test-mode');
        setDevSettings(data);
        setTestModeActive(data.enabled);
        const { data: sdData } = await api.get('/koyambedu/admin/dev-settings/same-day-delivery');
        setSameDaySettings(sdData);
        setSameDayCutoffInput(sdData.cutoffTime || '09:00');
        const { data: lwData } = await api.get('/koyambedu/admin/dev-settings/low-weight-promo');
        setLowWeightSettings(lwData);
        setLowWeightCodeInput(lwData.couponCode || '');
        setLowWeightThresholdInput(String(lwData.thresholdKg || 12));
        const { data: omData } = await api.get('/koyambedu/admin/dev-settings/order-minimum');
        setOrderMinSettings(omData);
      } else if (t === 'users-cart') {
        const params = usersCartSearch.trim() ? `?search=${encodeURIComponent(usersCartSearch.trim())}` : '';
        const { data } = await api.get(`/koyambedu/admin/carts${params}`);
        setUsersCarts(data.carts || []);
      } else if (t === 'whatsapp-inbox') {
        const { data } = await api.get('/koyambedu/admin/whatsapp/messages?limit=100');
        setWaMsgs(data.messages || []);
        setWaUnread(data.unreadCount || 0);
      }
    } catch { toast.error('Failed to load'); }
    finally { setLoading(false); setDevLoading(false); }
  };

  // Fetch test-mode banner status on dashboard load
  useEffect(() => {
    api.get('/koyambedu/dev-settings/payment-test-mode')
      .then(r => setTestModeActive(r.data.enabled))
      .catch(() => {});
  }, []);

  const updateOrderStatus = async () => {
    if (!newStatus) { toast.error('Select a status'); return; }
    setUpdating(true);
    try {
      await api.patch(`/koyambedu/admin/orders/${updateModal._id}/status`, {
        status: newStatus, deliveryPartner: delivPartner, adminNotes,
      });
      toast.success('Order updated');
      setUpdateModal(null);
      loadTab('orders');
    } catch { toast.error('Update failed'); }
    finally { setUpdating(false); }
  };

  const submitReschedule = async () => {
    if (!rescheduleDate) { toast.error('Pick a delivery date'); return; }
    setRescheduling(true);
    try {
      await api.patch(`/koyambedu/admin/orders/${rescheduleModal._id}/reschedule`, {
        deliveryDate: rescheduleDate, deliverySlotKey: rescheduleSlot,
      });
      toast.success('Delivery rescheduled');
      setRescheduleModal(null);
      loadTab('orders');
    } catch (err) { toast.error(err?.response?.data?.message || 'Reschedule failed'); }
    finally { setRescheduling(false); }
  };

  const submitManualOrder = async () => {
    const f = manualOrderForm;
    if (!f.customerPhone.trim()) return toast.error("Customer's phone number is required");
    if (!f.razorpayPaymentId.trim()) return toast.error('Razorpay Payment ID is required');
    if (!f.fullName || !f.addressLine1 || !f.pincode) return toast.error('Full shipping address is required');
    if (!f.lat || !f.lng) return toast.error("Delivery location lat/lng is required — look up the address on Google Maps, right-click the pin, and copy the coordinates shown");
    if (!f.deliveryDate) return toast.error('Pick a delivery date');

    setManualOrderSubmitting(true);
    try {
      const { data } = await api.post('/koyambedu/admin/orders/create-manual', {
        customerPhone: f.customerPhone.trim(),
        razorpayPaymentId: f.razorpayPaymentId.trim(),
        adminNote: f.adminNote,
        shippingAddress: {
          fullName: f.fullName, phone: f.phone || f.customerPhone, addressLine1: f.addressLine1,
          addressLine2: f.addressLine2, city: f.city, pincode: f.pincode, landmark: f.landmark,
        },
        buyerLocation: { lat: Number(f.lat), lng: Number(f.lng), areaName: f.areaName, city: f.city, pincode: f.pincode },
        deliverySlotKey: f.deliverySlotKey,
        deliveryDate: f.deliveryDate,
      });
      toast.success(`Order ${data.orderId} created and marked paid!`);
      setManualOrderModal(false);
      loadTab('orders');
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Could not create this order');
    } finally {
      setManualOrderSubmitting(false);
    }
  };

  const handleEditQty = async () => {
    if (!newQty || Number(newQty) < 1) { toast.error('Enter valid quantity'); return; }
    setQtyUpdating(true);
    try {
      const { data } = await api.patch(
        `/koyambedu/admin/orders/${editQtyModal.orderId}/items/${editQtyModal.itemIdx}/qty`,
        { newQty: Number(newQty) }
      );
      toast.success('Quantity updated');
      setEditQtyModal(null);
      setOrders(prev => prev.map(o => o._id === data.order._id ? data.order : o));
    } catch (e) { toast.error(e?.response?.data?.message || 'Failed'); }
    finally { setQtyUpdating(false); }
  };

  const handleDeclineItem = async () => {
    if (!decliningItem) return;
    setDecliningItem(prev => ({ ...prev, loading: true }));
    try {
      const { data } = await api.patch(
        `/koyambedu/admin/orders/${decliningItem.orderId}/items/${decliningItem.itemIdx}/decline`
      );
      toast.success(data.message);
      setOrders(prev => prev.map(o => o._id === data.order._id ? data.order : o));
      setDecliningItem(null);
    } catch (e) { toast.error(e?.response?.data?.message || 'Failed'); setDecliningItem(null); }
  };

  // ── Approve / reject SA review ──────────────────────────────────
  const handleApproveReview = async () => {
    if (!approveModal) return;
    setApproving(true);
    try {
      const { data } = await api.patch(`/koyambedu/admin/orders/${approveModal._id}/approve-review`, {
        action: approveAction,
        notes:  approveNotes,
      });
      toast.success(data.message);
      setApproveModal(null);
      setApproveNotes('');
      // Remove from pending list
      setPendingApprovalOrders(prev => prev.filter(o => o._id !== approveModal._id));
      // Refresh orders tab if visible
      if (tab === 'orders') loadTab('orders');
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Action failed');
    } finally { setApproving(false); }
  };

  // ── Cancel order (Super Admin only) ─────────────────────────────
  const resolveAlert = async (a) => {
    const resolution = window.prompt(`Resolve alert for order ${a.orderId}?\n\nEnter resolution note (required):`);
    if (resolution == null) return;
    if (!resolution.trim()) { toast.error('Resolution note is required'); return; }
    try {
      const { data } = await api.patch(`/koyambedu/admin/orders/${a._id}/alerts/resolve`, { resolution: resolution.trim() });
      toast.success(data.message || 'Alert resolved');
      setDeliveryAlerts(prev => prev.filter(x => x._id !== a._id));
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Could not resolve alert');
    }
  };

  const closeOrder = async (order) => {
    const comments = window.prompt(
      `Close order ${order.orderId}?\n\nEnter closing comments (required — e.g. compensated customer with offer for missing items):`
    );
    if (comments == null) return;
    if (!comments.trim() || comments.trim().length < 5) { toast.error('Closing comments are required (min 5 characters)'); return; }
    try {
      const { data } = await api.patch(`/koyambedu/admin/orders/${order._id}/close`, { comments: comments.trim() });
      toast.success(data.message || 'Order closed');
      loadTab('orders');
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Could not close order');
    }
  };

  const handleCancelOrder = async () => {
    if (!cancelOrderModal) return;
    if (!cancelReason.trim()) { toast.error('Cancel reason is required'); return; }
    setCancelling(true);
    try {
      const { data } = await api.patch(`/koyambedu/admin/orders/${cancelOrderModal._id}/cancel`, {
        reason: cancelReason,
      });
      toast.success(data.message);
      setCancelOrderModal(null);
      setCancelReason('');
      loadTab(tab);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Cancel failed');
    } finally { setCancelling(false); }
  };

  // Super Admin — view/download a customer's invoice from the Order Summary page.
  // Reuses the same PDF the customer sees; just streams it as a blob and either
  // opens it in a new tab (view) or triggers a file download.
  const handleInvoiceDownload = async (order, mode = 'download') => {
    const id = order._id;
    setInvoiceDownloading(p => ({ ...p, [id]: true }));
    try {
      const res = await api.get(`/koyambedu/admin/orders/${id}/invoice`, { responseType: 'blob' });
      const blob = new Blob([res.data], { type: 'application/pdf' });
      const url  = URL.createObjectURL(blob);
      if (mode === 'view') {
        window.open(url, '_blank');
      } else {
        const link = document.createElement('a');
        link.href = url;
        link.download = `invoice-${order.orderId || id}.pdf`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        toast.success('Invoice downloaded');
      }
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Could not load invoice');
    } finally {
      setInvoiceDownloading(p => ({ ...p, [id]: false }));
    }
  };

  const handleRefundAction = async (walletId, requestId, action) => {
    setRefundUpdating(requestId);
    try {
      await api.patch(`/koyambedu/admin/refund-requests/${walletId}/${requestId}`, { action });
      toast.success(
        action === 'confirm'       ? 'Refund confirmed' :
        action === 'cancel'        ? 'Refund cancelled — balance restored' :
        action === 'mark_refunded' ? 'Refund completed — amount deducted from wallet' :
        'Updated'
      );
      // Auto-switch to the matching status tab after each action
      if (action === 'mark_refunded') {
        setRefundStatusFilter('refunded');
        setTimeout(() => loadTab('refund-requests'), 50);
      } else if (action === 'confirm') {
        setRefundStatusFilter('confirmed');
        setTimeout(() => loadTab('refund-requests'), 50);
      } else if (action === 'cancel') {
        setRefundStatusFilter('cancelled');
        setTimeout(() => loadTab('refund-requests'), 50);
      } else {
        loadTab('refund-requests');
      }
    } catch (e) { toast.error(e?.response?.data?.message || 'Failed'); }
    finally { setRefundUpdating(null); }
  };

  const sellerAction = async (sellerId, action, reason = '') => {
    try {
      await api.patch(`/koyambedu/admin/sellers/${sellerId}/approve`, { action, reason });
      toast.success(`Seller ${action}d`);
      loadTab('sellers');
    } catch { toast.error('Failed'); }
  };

  const toggleSeller = async (sellerId) => {
    try {
      const { data } = await api.patch(`/koyambedu/admin/sellers/${sellerId}/toggle`);
      toast.success(data.isActive ? 'Seller activated' : 'Seller deactivated');
      loadTab('sellers');
    } catch { toast.error('Failed'); }
  };

  const saAction = async (saId, action, reason = '') => {
    try {
      await api.patch(`/koyambedu/admin/seller-admins/${saId}/approve`, { action, reason });
      toast.success(`SellerAdmin ${action}d`);
      loadTab('seller-admins');
    } catch { toast.error('Failed'); }
  };

  const searchUsers = async (q) => {
    setUserQuery(q);
    setSelectedUser(null);
    setSaForm(f => ({ ...f, userId: '' }));
    if (q.trim().length < 3) { setUserResults([]); return; }
    setUserSearching(true);
    try {
      const { data } = await api.get(`/koyambedu/admin/user-search?q=${encodeURIComponent(q.trim())}`);
      setUserResults(data.users || []);
    } catch { setUserResults([]); }
    finally { setUserSearching(false); }
  };

  const selectUser = (u) => {
    setSelectedUser(u);
    setUserResults([]);
    setUserQuery(u.email || u.phone || '');
    setSaForm(f => ({ ...f, userId: u._id, name: f.name || u.name || '', contactPhone: f.contactPhone || u.phone || '', contactEmail: f.contactEmail || u.email || '' }));
  };

  const createSellerAdmin = async () => {
    if (!saForm.userId || !saForm.name) { toast.error('Select a user and enter a name'); return; }
    setSaCreating(true);
    try {
      await api.post('/koyambedu/admin/seller-admins', saForm);
      toast.success('SellerAdmin created. Pending review.');
      setShowSaCreate(false);
      setSaForm({ userId:'', name:'', businessName:'', contactPhone:'', contactEmail:'' });
      setSelectedUser(null); setUserQuery(''); setUserResults([]);
      loadTab('seller-admins');
    } catch (err) { toast.error(err?.response?.data?.message || 'Failed'); }
    finally { setSaCreating(false); }
  };

  const reviewSellerEdit = async (approve, rejectReason = '') => {
    if (!reviewEditSeller) return;
    setReviewEditSaving(true);
    try {
      const { data } = await api.post(
        `/koyambedu/admin/sellers/${reviewEditSeller._id}/review-edit`,
        { approve, rejectReason }
      );
      toast.success(approve ? 'Edit approved and applied!' : 'Edit rejected');
      setReviewEditSeller(null);
      setSellers(prev => prev.map(s => s._id === reviewEditSeller._id ? data.seller : s));
    } catch (err) { toast.error(err?.response?.data?.message || 'Failed'); }
    finally { setReviewEditSaving(false); }
  };

  const approveCategory = async (catId, approve) => {
    try {
      await api.patch(`/koyambedu/admin/categories/${catId}/approve`, { approve });
      toast.success(approve ? 'Category approved' : 'Category rejected');
      loadTab('categories');
    } catch { toast.error('Failed'); }
  };

  const openEditSeller = (s) => {
    setEditSeller(s);
    setEditForm({
      ownerName:     s.ownerName     || '',
      businessName:  s.businessName  || '',
      stallNumber:   s.stallNumber   || '',
      marketSection: s.marketSection || '',
      description:   s.description   || '',
      contactPhone:  s.contact?.phone || '',
      contactEmail:  s.contact?.email || '',
      syncToAccount: false,
    });
  };

  const saveEditSeller = async () => {
    setEditSaving(true);
    try {
      const { data } = await api.patch(`/koyambedu/admin/sellers/${editSeller._id}/contact`, editForm);
      toast.success('Seller updated');
      setEditSeller(null);
      // Update the local list immediately
      setSellers(prev => prev.map(s => s._id === editSeller._id ? data.seller : s));
    } catch (err) { toast.error(err?.response?.data?.message || 'Failed to update'); }
    finally { setEditSaving(false); }
  };

  const openAddProduct = async (seller) => {
    setAddProdSeller(seller);
    setKbdProdForm(makeEmptyVariantProduct());
    if (!kbdCategories.length) {
      try {
        const { data } = await api.get('/koyambedu/categories');
        setKbdCategories(data.categories || []);
      } catch {}
    }
    setShowAddProduct(true);
  };

  const submitAddProduct = async () => {
    if (!kbdProdForm.categoryId || !kbdProdForm.name) {
      toast.error('Category and name are required'); return;
    }

    if (kbdProdForm.gradesEnabled) {
      // ── Grade mode validation ──────────────────────────────────────────────
      const activeGrades = (kbdProdForm.grades || [])
        .filter(g => g.isActive !== false)
        .map(g => ({
          ...g,
          // Only keep variants that have real basePrice + fromQty
          variants: (g.variants || []).filter(v => v.basePrice && v.fromQty),
        }))
        .filter(g => g.variants.length > 0); // skip grades with no prices

      if (activeGrades.length === 0) {
        toast.error('Enter prices for at least one grade (Premium, Mixed, or Economy)'); return;
      }

      setAddProdSaving(true);
      try {
        await api.post(`/koyambedu/admin/sellers/${addProdSeller._id}/products`, {
          ...kbdProdForm,
          grades:     activeGrades,
          variants:   undefined,
          sharedTiers: undefined, // frontend-only field — don't send to backend
        });
        toast.success('Product added!');
        setShowAddProduct(false);
        loadTab('products');
      } catch (err) { toast.error(err?.response?.data?.message || 'Failed'); }
      finally { setAddProdSaving(false); }
      return;
    }

    // ── Standard variant mode ─────────────────────────────────────────────────
    const validVariants = (kbdProdForm.variants || []).filter((v, i, arr) => v.basePrice && v.fromQty && (v.toQty || i === arr.length - 1));
    if (validVariants.length === 0) {
      toast.error('At least one complete variant (base price + qty range) is required'); return;
    }
    const overlapErr = getVariantOverlapError(validVariants);
    if (overlapErr) { toast.error(overlapErr); return; }
    setAddProdSaving(true);
    try {
      await api.post(`/koyambedu/admin/sellers/${addProdSeller._id}/products`, {
        ...kbdProdForm,
        variants:    validVariants,
        sharedTiers: undefined, // frontend-only field
      });
      toast.success('Product added!');
      setShowAddProduct(false);
      loadTab('products');
    } catch (err) { toast.error(err?.response?.data?.message || 'Failed'); }
    finally { setAddProdSaving(false); }
  };

  const openCatCreate = () => {
    setCatFormEdit(null);
    setCatForm({ name:'', nameTamil:'', icon:'🌿', image:'', description:'', sortOrder:'0' });
    setShowCatForm(true);
  };

  const openCatEdit = (cat) => {
    setCatFormEdit(cat);
    setCatForm({ name: cat.name, nameTamil: cat.nameTamil || '', icon: cat.icon || '🌿', image: cat.image || '', description: cat.description || '', sortOrder: String(cat.sortOrder || 0) });
    setShowCatForm(true);
  };

  const uploadCatImage = async (file) => {
    if (!file) return;
    setCatImgUploading(true);
    try {
      const formData = new FormData();
      formData.append('image', file);
      const { data } = await api.post('/koyambedu/upload-image', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setCatForm(f => ({ ...f, image: data.url }));
      toast.success('Image uploaded');
    } catch { toast.error('Image upload failed'); }
    finally { setCatImgUploading(false); }
  };

  const saveCat = async () => {
    if (!catForm.name.trim()) { toast.error('Category name is required'); return; }
    setCatSaving(true);
    try {
      if (catFormEdit) {
        await api.put(`/koyambedu/admin/categories/${catFormEdit._id}`, catForm);
        toast.success('Category updated');
      } else {
        await api.post('/koyambedu/admin/categories', catForm);
        toast.success('Category created');
      }
      setShowCatForm(false);
      loadTab('categories');
    } catch (err) { toast.error(err?.response?.data?.message || 'Failed'); }
    finally { setCatSaving(false); }
  };

  const toggleCatActive = async (cat) => {
    try {
      await api.put(`/koyambedu/admin/categories/${cat._id}`, { isActive: !cat.isActive });
      toast.success(cat.isActive ? 'Category hidden' : 'Category activated');
      loadTab('categories');
    } catch { toast.error('Failed'); }
  };

  const openEditProduct = async (p) => {
    setEditProduct(p);
    setKbdProdForm({
      categoryId:               p.category?._id || p.categoryId || '',
      name:                     p.name,
      nameTamil:                p.nameTamil || '',
      unit:                     p.unit || 'kg',
      description:              p.description || '',
      isAvailable:              p.isAvailable ?? true,
      isSameDay:                p.isSameDay   ?? true,
      isNextDay:                p.isNextDay   ?? true,
      badges:                   p.badges || [],
      images:                   p.images || [],
      isCombo:                  !!p.isCombo,
      comboContents:            p.comboContents || [],
      procurementChargePercent: p.procurementChargePercent ?? 0,
      platformChargePercent:    p.platformChargePercent    ?? 0,
      logisticsChargePercent:   p.logisticsChargePercent   ?? 0,
      // Grade system — filter out hidden 'base' grade (auto-managed by backend, never shown in UI)
      gradesEnabled: !!p.gradesEnabled,
      grades: p.grades?.length
        ? p.grades
            .filter(g => g.gradeKey !== 'base')
            .map(g => ({
              gradeKey:           g.gradeKey,
              gradeName:          g.gradeName || '',
              isActive:           g.isActive !== false,
              variantDiffPercent: g.variantDiffPercent ?? 2,
              variants: g.variants?.length
                ? g.variants.map(v => ({ basePrice: v.basePrice, fromQty: v.fromQty, toQty: v.toQty, finalPrice: String(v.finalPrice ?? '') }))
                : [{ basePrice: '', fromQty: 1, toQty: '', finalPrice: '' }, { basePrice: '', fromQty: 26, toQty: '', finalPrice: '' }],
            }))
        : [],
      // Standard variants (non-graded)
      variantDiffPercent: p.variantDiffPercent ?? 2,
      variants: p.gradesEnabled ? [] : (p.variants?.length
        ? p.variants.map(v => ({ basePrice: v.basePrice, fromQty: v.fromQty, toQty: v.toQty, finalPrice: String(v.finalPrice) }))
        : [{ basePrice: p.currentPrice || '', fromQty: p.minQty || 1, toQty: p.maxQty || 50, finalPrice: String(p.currentPrice || '') }]),
    });
    // Ensure categories are loaded (same as openAddProduct)
    if (!kbdCategories.length) {
      try {
        const { data } = await api.get('/koyambedu/admin/categories');
        setKbdCategories(data.categories || []);
      } catch { /* silent */ }
    }
  };

  const saveEditProduct = async () => {
    if (kbdProdForm.gradesEnabled) {
      // Grade mode: pass grades array, omit variants
      setEditProdSaving(true);
      try {
        await api.put(`/koyambedu/admin/products/${editProduct._id}`, {
          ...kbdProdForm,
          variants: undefined,
        });
        toast.success('Product updated');
        setEditProduct(null);
        loadTab('products');
      } catch (err) { toast.error(err?.response?.data?.message || 'Failed'); }
      finally { setEditProdSaving(false); }
    } else {
      // Standard variant mode
      const validVariants = (kbdProdForm.variants || []).filter((v, i, arr) => v.basePrice && v.fromQty && (v.toQty || i === arr.length - 1));
      const overlapErr = getVariantOverlapError(validVariants);
      if (overlapErr) { toast.error(overlapErr); return; }
      setEditProdSaving(true);
      try {
        await api.put(`/koyambedu/admin/products/${editProduct._id}`, {
          ...kbdProdForm,
          grades: undefined,
          variants: validVariants.length > 0 ? validVariants : undefined,
        });
        toast.success('Product updated');
        setEditProduct(null);
        loadTab('products');
      } catch (err) { toast.error(err?.response?.data?.message || 'Failed'); }
      finally { setEditProdSaving(false); }
    }
  };

  const toggleProduct = async (productId) => {
    try {
      const { data } = await api.patch(`/koyambedu/admin/products/${productId}/toggle`);
      toast.success(data.isAvailable ? 'Product enabled' : 'Product disabled');
      setProducts(prev => prev.map(p => p._id === productId ? { ...p, isAvailable: data.isAvailable } : p));
    } catch { toast.error('Failed'); }
  };

  const deleteProduct = async (p) => {
    if (!window.confirm(`Permanently delete "${p.name}"? This cannot be undone.`)) return;
    try {
      await api.delete(`/koyambedu/admin/products/${p._id}`);
      toast.success('Product deleted');
      setProducts(prev => prev.filter(x => x._id !== p._id));
    } catch (err) { toast.error(err?.response?.data?.message || 'Delete failed'); }
  };

  const openCreateSeller = async () => {
    setCreateSellerForm({ ownerName:'', businessName:'', stallNumber:'', marketSection:'', contactPhone:'', contactEmail:'', commissionRate:'10', description:'', assignedSellerAdminId:'' });
    // Load approved seller admins for the dropdown
    try {
      const { data } = await api.get('/koyambedu/admin/seller-admins?status=approved');
      setApprovedSaList(data.sellerAdmins || []);
    } catch { setApprovedSaList([]); }
    setShowCreateSeller(true);
  };

  const submitCreateSeller = async () => {
    const { ownerName, businessName, contactPhone } = createSellerForm;
    if (!ownerName || !businessName || !contactPhone) {
      toast.error('Owner name, business name and phone are required'); return;
    }
    setCreateSellerSaving(true);
    try {
      await api.post('/koyambedu/admin/sellers', createSellerForm);
      toast.success('Seller created and approved!');
      setShowCreateSeller(false);
      loadTab('sellers');
    } catch (err) { toast.error(err?.response?.data?.message || 'Failed to create seller'); }
    finally { setCreateSellerSaving(false); }
  };

  // ── Admin costs save ──────────────────────────────────────────
  const saveCosts = async () => {
    if (!costsModal) return;
    setCostsSaving(true);
    try {
      await api.patch(`/koyambedu/admin/orders/${costsModal._id}/costs`, {
        actualDeliveryCost: Number(costsForm.actualDeliveryCost) || 0,
        miscExpenses:       Number(costsForm.miscExpenses) || 0,
        transportCharge:    Number(costsForm.transportCharge) || 0,
        packingCharge:      Number(costsForm.packingCharge) || 0,
        costNote:           costsForm.costNote,
      });
      toast.success('Costs saved');
      setOrders(prev => prev.map(o => o._id === costsModal._id
        ? { ...o, adminCosts: { actualDeliveryCost: Number(costsForm.actualDeliveryCost)||0, miscExpenses: Number(costsForm.miscExpenses)||0, transportCharge: Number(costsForm.transportCharge)||0, packingCharge: Number(costsForm.packingCharge)||0, costNote: costsForm.costNote } }
        : o
      ));
      setCostsModal(null);
    } catch { toast.error('Failed to save costs'); }
    finally { setCostsSaving(false); }
  };

  // ── Partial refund ───────────────────────────────────────────
  const submitPartialRefund = async () => {
    const amount = Number(refundAmt);
    if (!amount || amount <= 0) { toast.error('Enter a valid amount'); return; }
    if (!refundReason.trim()) { toast.error('Reason is required before initiating a refund'); return; }
    if (!window.confirm(`Initiate ₹${amount} refund to source for order ${refundModal.orderId}?`)) return;
    setRefunding(true);
    try {
      const { data } = await api.patch(`/koyambedu/admin/orders/${refundModal._id}/partial-refund`, {
        amount, reason: refundReason,
      });
      toast.success(data.message);
      // Update local order with new partialRefunds list
      setOrders(prev => prev.map(o => o._id === refundModal._id
        ? { ...o, partialRefunds: data.partialRefunds }
        : o
      ));
      setRefundModal(null);
      setRefundAmt('');
      setRefundReason('');
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Refund failed');
    } finally {
      setRefunding(false);
    }
  };

  // ── Report fetch ─────────────────────────────────────────────
  const fetchReport = async () => {
    if (!rptDate) { toast.error('Select a delivery date'); return; }
    setRptLoading(true);
    setRptData(null);
    try {
      // Area-wise reports group by the order's procurement cutoffCycle
      // (query param "date"), not deliveryDate/slot/sellerAdmin like the
      // other reports. (Procurement now lives in its own dedicated tab.)
      const cycleScoped = rptType === 'destination';
      const params = cycleScoped
        ? new URLSearchParams({ date: rptDate })
        : new URLSearchParams({ deliveryDate: rptDate });
      if (!cycleScoped) {
        if (rptSlot) params.set('slot', rptSlot);
        if (rptSa)   params.set('sellerAdmin', rptSa);
      }
      const { data } = await api.get(`/koyambedu/admin/reports/${rptType}?${params}`);
      setRptData(data);
    } catch (err) { toast.error(err?.response?.data?.message || 'Report failed'); }
    finally { setRptLoading(false); }
  };

  // ── Procurement tab (dedicated, separate from Reports) ──────────
  // IST-aware default date — NOT new Date().toISOString(), which is UTC and
  // rolls over 5.5 hours after IST midnight. Between 00:00-05:29 IST that
  // UTC-based version silently defaults this tab to YESTERDAY's cutoffCycle
  // (procurement is grouped by delivery-date cutoffCycle, IST) right when an
  // admin checking just after midnight would expect "today"'s orders.
  const [procDate,    setProcDate]    = useState(() => new Date(Date.now() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10));
  const [procData,    setProcData]    = useState(null);
  const [procLoading, setProcLoading] = useState(false);
  const [procView,    setProcView]    = useState('checklist'); // 'checklist' | 'share'
  const [procFixing,  setProcFixing]  = useState(false); // one-time cutoffCycle repair button
  const [procCommentDrafts, setProcCommentDrafts] = useState({}); // productKey -> draft text
  const [procPackingDrafts, setProcPackingDrafts] = useState({}); // productKey -> draft text
  const [procSaving,  setProcSaving]  = useState({}); // productKey -> bool
  const [procSharing, setProcSharing] = useState(false);
  // Which individual ORDER LINES to include in the supplier share — lets
  // admin pick down to "Radish 10kg = Order A 3kg + Order B 4kg + Order C
  // 3kg" and deselect just one contributing order, not only whole products.
  // Shape: { [productKey]: { [orderId]: bool } }. Defaults to "all selected"
  // on load, since usually the whole list goes out together.
  const [procSelected,     setProcSelected]     = useState({});
  const [procSupplierName, setProcSupplierName] = useState('');
  // Per-order breakdown shown under each item (e.g. "Ooty Carrot 4kg" ->
  // "a 1kg, b 2kg, c 1kg") in both the shared text and the printed list.
  // Unchecked (default) = anonymous letters, so customer identity is never
  // exposed to the supplier unless admin explicitly opts in.
  // How each order line is labelled in the supplier list:
  //  anon = a, b, c · orderId = order # · name = customer name ·
  //  name_area = customer name + area · all = order # + name + area
  const [procLabelMode, setProcLabelMode] = useState('anon');
  const procIncludeNames = procLabelMode !== 'anon'; // legacy flag used by notes below
  // Checklist (internal) view has its own choice: none | orderId | name | name_area | all
  const [procChecklistMode, setProcChecklistMode] = useState('name_area');
  // One stable colour per customer (same customer across items/orders = same colour)
  const PROC_PALETTE = [
    ['#dbeafe', '#1e40af'], ['#dcfce7', '#166534'], ['#fef3c7', '#92400e'], ['#fce7f3', '#9d174d'],
    ['#ede9fe', '#5b21b6'], ['#ffedd5', '#9a3412'], ['#cffafe', '#155e75'], ['#fee2e2', '#991b1b'],
    ['#e0e7ff', '#3730a3'], ['#ecfccb', '#3f6212'], ['#f3e8ff', '#6b21a8'], ['#ccfbf1', '#115e59'],
  ];
  const procCustomerKey = (o) => String(o.customerName || o.orderId || '').trim().toLowerCase();
  const procColorMap = (() => {
    const keys = new Set();
    for (const p of (procData?.products || [])) for (const o of (p.orders || [])) keys.add(procCustomerKey(o));
    const m = {};
    [...keys].sort().forEach((k, i) => { m[k] = PROC_PALETTE[i % PROC_PALETTE.length]; });
    return m;
  })();
  const procColor = (o) => {
    const [bg, fg] = procColorMap[procCustomerKey(o)] || ['#f3f4f6', '#4b5563'];
    return { backgroundColor: bg, color: fg };
  };
  const procLabel = (o, orderLetterMap, modeOverride) => {
    const mode = modeOverride || procLabelMode;
    const name = (o.customerName || '').trim();
    const area = (o.area || '').trim();
    switch (mode) {
      case 'orderId':   return `#${o.orderId}`;
      case 'name':      return name || `#${o.orderId}`;
      case 'name_area': return [name || `#${o.orderId}`, area].filter(Boolean).join(', ');
      case 'all':       return `#${o.orderId} ${[name, area].filter(Boolean).join(', ')}`.trim();
      default:          return orderLetterMap[o.orderId];
    }
  };

  const fetchProcurement = async () => {
    setProcLoading(true);
    try {
      const { data } = await api.get(`/koyambedu/admin/reports/procurement-confirmed?date=${procDate}`);
      setProcData(data);
      setProcCommentDrafts({});
      setProcPackingDrafts({});
      setProcSelected(Object.fromEntries((data.products || []).map(p =>
        [p.productKey, Object.fromEntries((p.orders || []).map(o => [o.orderId, true]))]
      )));
    } catch { toast.error('Failed to load procurement list'); }
    finally { setProcLoading(false); }
  };

  // ── Category grouping (Vegetables, Fruits, etc.) — used by both the
  // Checklist and Share views. "Other"/uncategorized always sorts last.
  const groupProcByCategory = (products) => {
    const groups = {};
    for (const p of products || []) {
      const cat = p.category || 'Other';
      if (!groups[cat]) groups[cat] = { category: cat, icon: p.categoryIcon || '🌿', items: [] };
      groups[cat].items.push(p);
    }
    return Object.values(groups).sort((a, b) => {
      if (a.category === 'Other') return 1;
      if (b.category === 'Other') return -1;
      return a.category.localeCompare(b.category);
    });
  };

  useEffect(() => { if (tab === 'procurement') fetchProcurement(); }, [tab]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggleProcurementPurchased = async (row) => {
    const nextPurchased = !row.purchased;
    setProcData(d => ({
      ...d,
      products: d.products.map(p => p.productKey === row.productKey ? { ...p, purchased: nextPurchased } : p),
    }));
    setProcSaving(s => ({ ...s, [row.productKey]: true }));
    try {
      await api.patch('/koyambedu/admin/reports/procurement-confirmed/item', {
        cycle: procDate, productKey: row.productKey,
        productName: row.productName, gradeKey: row.gradeKey, gradeName: row.gradeName,
        purchased: nextPurchased,
      });
    } catch (err) {
      toast.error('Failed to update — reverting');
      setProcData(d => ({
        ...d,
        products: d.products.map(p => p.productKey === row.productKey ? { ...p, purchased: !nextPurchased } : p),
      }));
    } finally {
      setProcSaving(s => ({ ...s, [row.productKey]: false }));
    }
  };

  const saveProcurementComment = async (row) => {
    const comment = procCommentDrafts[row.productKey] ?? row.comment ?? '';
    if (comment === (row.comment || '')) return; // no change
    setProcSaving(s => ({ ...s, [row.productKey]: true }));
    try {
      const { data } = await api.patch('/koyambedu/admin/reports/procurement-confirmed/item', {
        cycle: procDate, productKey: row.productKey,
        productName: row.productName, gradeKey: row.gradeKey, gradeName: row.gradeName,
        comment,
      });
      setProcData(d => ({
        ...d,
        products: d.products.map(p => p.productKey === row.productKey
          ? { ...p, comment: data.item.comment, commentByName: data.item.commentByName, commentAt: data.item.commentAt }
          : p),
      }));
      toast.success('Note saved');
    } catch { toast.error('Failed to save note'); }
    finally { setProcSaving(s => ({ ...s, [row.productKey]: false })); }
  };

  const savePackingNote = async (row) => {
    const packingNote = procPackingDrafts[row.productKey] ?? row.packingNote ?? '';
    if (packingNote === (row.packingNote || '')) return; // no change
    setProcSaving(s => ({ ...s, [row.productKey]: true }));
    try {
      const { data } = await api.patch('/koyambedu/admin/reports/procurement-confirmed/item', {
        cycle: procDate, productKey: row.productKey,
        productName: row.productName, gradeKey: row.gradeKey, gradeName: row.gradeName,
        packingNote,
      });
      setProcData(d => ({
        ...d,
        products: d.products.map(p => p.productKey === row.productKey
          ? { ...p, packingNote: data.item.packingNote, packingNoteByName: data.item.packingNoteByName, packingNoteAt: data.item.packingNoteAt }
          : p),
      }));
      toast.success('Packing note saved');
    } catch { toast.error('Failed to save packing note'); }
    finally { setProcSaving(s => ({ ...s, [row.productKey]: false })); }
  };

  // Effective quantity for a product = sum of only its SELECTED order lines
  // (not the full totalQty), so deselecting one contributing order actually
  // shrinks what's shared for that item.
  const procSelectedQty = (p) => (p.orders || []).reduce((s, o) => s + (procSelected[p.productKey]?.[o.orderId] ? o.quantity : 0), 0);
  const procSelectedOrderCount = (p) => (p.orders || []).filter(o => procSelected[p.productKey]?.[o.orderId]).length;

  const toggleProcProductAll = (p) => {
    const allSelected = procSelectedOrderCount(p) === (p.orders || []).length;
    setProcSelected(s => ({
      ...s,
      [p.productKey]: Object.fromEntries((p.orders || []).map(o => [o.orderId, !allSelected])),
    }));
  };

  const toggleProcOrderLine = (p, orderId) => {
    setProcSelected(s => ({
      ...s,
      [p.productKey]: { ...s[p.productKey], [orderId]: !s[p.productKey]?.[orderId] },
    }));
  };

  const selectedProcProducts = () => (procData?.products || []).filter(p => procSelectedQty(p) > 0);

  // Which order lines are actually selected for a product (mirrors
  // procSelectedQty's filtering, but returns the lines themselves).
  const procSelectedOrders = (p) => (p.orders || []).filter(o => procSelected[p.productKey]?.[o.orderId]);

  // Assigns every distinct contributing order a short, stable letter label
  // (a, b, c, … z, aa, ab, …) — same order gets the same letter everywhere
  // in this share/print, so the supplier can tell "a's 1kg of carrot" and
  // "a's 2kg of tomato" belong to the same customer without ever seeing a
  // real name. Assignment order is alphabetical by orderId, so it's stable
  // across re-renders and between the share text and the printed list.
  const buildOrderLetterMap = (items) => {
    const ids = new Set();
    for (const p of items) for (const o of procSelectedOrders(p)) ids.add(o.orderId);
    const sorted = [...ids].sort();
    const letters = 'abcdefghijklmnopqrstuvwxyz';
    const map = {};
    sorted.forEach((id, i) => {
      let n = i, label = '';
      do { label = letters[n % 26] + label; n = Math.floor(n / 26) - 1; } while (n >= 0);
      map[id] = label;
    });
    return map;
  };

  // Per-order breakdown line for one item, e.g. "a 1.00kg, b 2.00kg" (or
  // real names when procIncludeNames is on) — only shown when more than one
  // order actually contributes to this item, same threshold the on-screen
  // per-order sub-checkboxes already use.
  const procBreakdownLine = (p, orderLetterMap) => {
    const lines = procSelectedOrders(p);
    if (lines.length <= 1) return '';
    return lines
      .map(o => `${procLabel(o, orderLetterMap)} ${o.quantity.toFixed(2)}${p.unit}`)
      .join(', ');
  };

  // Builds the supplier-facing plain-text list — a friendly Eptomart
  // greeting, then ONLY the selected item names + selected qty/unit + optional
  // packing note, grouped by category, plus an optional per-order breakdown
  // (real customer names or anonymous letters per procIncludeNames). Still
  // no prices, no order IDs, no phone numbers — only what procIncludeNames
  // explicitly opts into.
  const buildSupplierShareText = () => {
    if (!procData) return '';
    const items = selectedProcProducts();
    const groups = groupProcByCategory(items);
    const orderLetterMap = buildOrderLetterMap(items);
    const dateLabel = new Date(procDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
    const greeting = procSupplierName.trim()
      ? `Hi ${procSupplierName.trim()}, greetings from Eptomart! 🌿`
      : `Hello, greetings from Eptomart! 🌿`;
    const lines = [
      greeting,
      `Here's what we need for ${dateLabel}:`,
    ];
    for (const g of groups) {
      lines.push('', `${g.icon} *${g.category}*`);
      for (const p of g.items) {
        lines.push(`• ${p.productName}${p.gradeName ? ` (${p.gradeName})` : ''} — ${procSelectedQty(p).toFixed(2)} ${p.unit}`);
        const breakdown = procBreakdownLine(p, orderLetterMap);
        if (breakdown) lines.push(`   ↳ ${breakdown}`);
        if (p.packingNote?.trim()) lines.push(`   ↳ Pack as: ${p.packingNote.trim()}`);
      }
    }
    lines.push('', `Total items: ${items.length}`, '', 'Thank you! 🙏 — Team Eptomart');
    return lines.join('\n');
  };

  // Printable version of the same list — same category grouping, same
  // per-order breakdown, same procIncludeNames toggle — opened in a new
  // window and sent straight to the browser's print dialog. Separate from
  // the existing Koyambedu "Printer" tab (which prints packing/order slips
  // for fulfillment) — this is specifically the supplier-facing procurement
  // list, so it doesn't touch that tab or its code at all.
  // Shared Bluetooth printer connection (same one the Printer tab uses — it is
  // one connection for the whole app, so connecting here also covers there).
  const [procPrinterName, setProcPrinterName] = useState('');
  const [procPrinterBusy, setProcPrinterBusy] = useState(false);
  const procPrinterOn = !!procPrinterName && isPrinterConnected();

  const connectProcPrinter = async () => {
    setProcPrinterBusy(true);
    try {
      const { name } = await connectPrinter();
      setProcPrinterName(name);
      toast.success(`Connected to ${name}`);
    } catch (err) {
      toast.error(err.message || 'Could not connect to printer');
    } finally {
      setProcPrinterBusy(false);
    }
  };
  const disconnectProcPrinter = () => { disconnectPrinter(); setProcPrinterName(''); };

  const printProcurementList = async () => {
    const items = selectedProcProducts();
    if (items.length === 0) { toast.error('Select at least one item to print'); return; }
    const groups = groupProcByCategory(items);
    const orderLetterMap = buildOrderLetterMap(items);
    const dateLabel = new Date(procDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });

    // Connected thermal printer -> print directly (no dialog / pop-up window).
    if (procPrinterOn) {
      try {
        await printProcurementViaBluetooth({
          dateLabel,
          supplier: procSupplierName.trim(),
          note: procLabelMode === 'anon' ? 'Customer names hidden (a, b, c...)' : '',
          total: items.length,
          groups: groups.map(g => ({
            category: g.category,
            items: g.items.map(p => ({
              name: `${p.productName}${p.gradeName ? ` (${p.gradeName})` : ''}`,
              qty: procSelectedQty(p).toFixed(2),
              unit: p.unit,
              breakdown: procBreakdownLine(p, orderLetterMap),
              packingNote: p.packingNote?.trim() || '',
            })),
          })),
        });
        toast.success('Sent to printer');
      } catch (err) {
        toast.error(err.message || 'Print failed — reconnect the printer');
        setProcPrinterName('');
      }
      return;
    }

    const sectionsHtml = groups.map(g => `
      <h3>${g.icon} ${g.category}</h3>
      <table>
        <thead><tr><th>Item</th><th>Qty</th><th>Breakdown</th></tr></thead>
        <tbody>
          ${g.items.map(p => `
            <tr>
              <td>${p.productName}${p.gradeName ? ` (${p.gradeName})` : ''}</td>
              <td>${procSelectedQty(p).toFixed(2)} ${p.unit}</td>
              <td class="breakdown">${procBreakdownLine(p, orderLetterMap)}</td>
            </tr>
            ${p.packingNote?.trim() ? `<tr><td colspan="3" class="packing-note">↳ Pack as: ${p.packingNote.trim()}</td></tr>` : ''}
          `).join('')}
        </tbody>
      </table>
    `).join('');

    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Procurement List — ${dateLabel}</title>
      <style>
        body { font-family: Arial, Helvetica, sans-serif; padding: 24px; color: #222; }
        h1 { font-size: 18px; margin: 0 0 2px; }
        h3 { font-size: 13px; margin: 16px 0 6px; color: #065f46; }
        p.meta { font-size: 12px; color: #666; margin: 0 0 12px; }
        table { width: 100%; border-collapse: collapse; font-size: 12px; margin-bottom: 8px; }
        th { text-align: left; border-bottom: 2px solid #333; padding: 4px 6px; }
        td { border-bottom: 1px solid #eee; padding: 4px 6px; vertical-align: top; }
        td.breakdown { color: #555; font-size: 11px; }
        td.packing-note { font-size: 11px; color: #b45309; font-style: italic; border-bottom: 1px solid #eee; }
        .footer { margin-top: 16px; font-size: 11px; color: #888; }
      </style></head><body>
      <h1>Eptomart — Procurement List</h1>
      <p class="meta">${dateLabel}${procSupplierName.trim() ? ` &middot; Supplier: ${procSupplierName.trim()}` : ''}${procLabelMode === 'anon' ? ' &middot; Customer identity anonymized (a, b, c…)' : ''}</p>
      ${sectionsHtml}
      <p class="footer">Total items: ${items.length}</p>
    </body></html>`;

    const win = window.open('', '_blank', 'width=800,height=900');
    if (!win) { toast.error('Pop-up blocked — allow pop-ups to print'); return; }
    win.document.write(html);
    win.document.close();
    win.onload = () => win.print();
  };

  const recordProcurementShare = async (via) => {
    try {
      const items = selectedProcProducts().map(p => ({ productKey: p.productKey, qty: procSelectedQty(p) }));
      const { data } = await api.post('/koyambedu/admin/reports/procurement-confirmed/share', { cycle: procDate, via, items });
      setProcData(d => ({
        ...d,
        shareStatus: data.shareStatus,
        products: (d.products || []).map(p => {
          const sent = items.find(i => i.productKey === p.productKey);
          if (!sent) return p;
          const sharedQty = Math.max(p.sharedQty || 0, sent.qty);
          return { ...p, sharedQty, alreadyShared: sharedQty >= p.totalQty && p.totalQty > 0 };
        }),
      }));
    } catch { /* non-blocking — sharing itself already happened */ }
  };

  const shareViaWhatsApp = async () => {
    if (selectedProcProducts().length === 0) { toast.error('Select at least one item to share'); return; }
    setProcSharing(true);
    try {
      const text = buildSupplierShareText();
      window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank');
      await recordProcurementShare('whatsapp');
    } finally { setProcSharing(false); }
  };

  const copyShareText = async () => {
    if (selectedProcProducts().length === 0) { toast.error('Select at least one item to share'); return; }
    setProcSharing(true);
    try {
      const text = buildSupplierShareText();
      await navigator.clipboard.writeText(text);
      toast.success('Copied — paste it wherever you need');
      await recordProcurementShare('copy');
    } catch { toast.error('Failed to copy'); }
    finally { setProcSharing(false); }
  };

  // ── Offers / Push Notifications tab ─────────────────────────────
  // Lets Super Admin push a promo offer as a mobile web-push notification
  // (Android + iPhone PWA installs) to a targeted audience, mirroring the
  // segmented-offer pattern Zomato/Swiggy use, instead of only the
  // site-wide "broadcast to everyone" tool that already exists elsewhere
  // in the admin panel (/admin/notifications).
  const OFFER_SEGMENTS = [
    { value: 'all_koyambedu',   label: 'All Koyambedu customers',   hint: 'Everyone who has ever ordered' },
    { value: 'active',          label: 'Active customers',          hint: 'Ordered in the last 30 days' },
    { value: 'lapsed',          label: 'Lapsed customers',          hint: 'No order in 30+ days — win them back' },
    { value: 'all_subscribers', label: 'All app users',             hint: 'Every push-enabled device, site-wide' },
  ];
  const [offerTitle,    setOfferTitle]    = useState('');
  const [offerBody,     setOfferBody]     = useState('');
  const [offerUrl,      setOfferUrl]      = useState('/koyambedu');
  const [offerSegment,  setOfferSegment]  = useState('all_koyambedu');
  const [offerArea,     setOfferArea]     = useState('');
  const [offerAudience, setOfferAudience] = useState(null); // { audienceCount, subscriberCount, label }
  const [offerChecking, setOfferChecking] = useState(false);
  const [offerSending,  setOfferSending]  = useState(false);
  const [offerHistory,  setOfferHistory]  = useState([]);
  const [offerHistLoading, setOfferHistLoading] = useState(false);

  const fetchOfferHistory = async () => {
    setOfferHistLoading(true);
    try {
      const { data } = await api.get('/koyambedu/admin/notifications/history');
      setOfferHistory(data.items || []);
    } catch { /* non-blocking */ }
    finally { setOfferHistLoading(false); }
  };

  useEffect(() => { if (tab === 'offers') fetchOfferHistory(); }, [tab]); // eslint-disable-line react-hooks/exhaustive-deps

  const checkOfferAudience = async () => {
    setOfferChecking(true);
    setOfferAudience(null);
    try {
      const { data } = await api.get('/koyambedu/admin/notifications/audience-count', {
        params: { segment: offerSegment, area: offerArea.trim() },
      });
      setOfferAudience(data);
    } catch { toast.error('Failed to check audience'); }
    finally { setOfferChecking(false); }
  };

  // Re-check audience automatically whenever segment/area changes while the tab is open
  useEffect(() => {
    if (tab !== 'offers') return;
    const t = setTimeout(checkOfferAudience, 400);
    return () => clearTimeout(t);
  }, [tab, offerSegment, offerArea]); // eslint-disable-line react-hooks/exhaustive-deps

  const sendOffer = async () => {
    if (!offerTitle.trim() || !offerBody.trim()) { toast.error('Title and message are required'); return; }
    if (!window.confirm(`Push this offer to ${offerAudience?.subscriberCount ?? '…'} device(s)?`)) return;
    setOfferSending(true);
    try {
      const { data } = await api.post('/koyambedu/admin/notifications/broadcast', {
        title: offerTitle.trim(),
        body:  offerBody.trim(),
        url:   offerUrl.trim() || '/koyambedu',
        segment: offerSegment,
        areaFilter: offerArea.trim(),
      });
      toast.success(data.message || 'Offer sent!');
      setOfferTitle(''); setOfferBody('');
      fetchOfferHistory();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to send offer');
    } finally { setOfferSending(false); }
  };

  // ── Print/Share report ────────────────────────────────────────
  const shareReport = async () => {
    if (!rptData) return;
    let content = '';
    const dateLabel = `${rptDate}${rptSlot ? ' · ' + rptSlot : ''}`;

    if (rptType === 'order-report') {
      rptData.report?.forEach(group => {
        const saName = group.sa?.businessName || group.sa?.name || 'Unknown SA';
        content += `<div class="sa-header">📦 ${saName}</div>`;
        content += `<table><thead><tr><th>Order ID</th><th>Items</th><th>Total</th><th>Delivery Date</th><th>Slot</th><th>Address</th></tr></thead><tbody>`;
        group.orders?.forEach(o => {
          const itemRows = o.items.map(it => `${it.name}${it.gradeKey ? ` - ${it.gradeName || it.gradeKey}` : ''} × ${it.quantity}${it.unit || ''} @ ₹${it.orderedPrice} = ₹${it.lineTotal?.toFixed(0)}`).join('<br/>');
          const addr = o.shippingAddress;
          content += `<tr><td>${o.orderId}</td><td>${itemRows}</td><td>₹${o.saSubtotal?.toFixed(0)}</td><td>${o.deliveryDate ? new Date(o.deliveryDate).toLocaleDateString('en-IN') : '-'}</td><td>${o.deliverySlot || '-'}</td><td>${addr?.addressLine1 || ''}, ${addr?.city || ''} - ${addr?.pincode || ''}</td></tr>`;
        });
        content += `</tbody></table>`;
      });
    } else if (rptType === 'product-consolidation') {
      const saLabel = typeof rptData.sellerAdmin === 'string' ? rptData.sellerAdmin : (rptData.sellerAdmin?.businessName || rptData.sellerAdmin?.name || 'All SA');
      content += `<div class="summary-box"><div class="summary-row"><span class="label">Seller Admin</span><span class="value">${saLabel}</span></div><div class="summary-row"><span class="label">Orders</span><span class="value">${rptData.orderCount}</span></div></div>`;
      content += `<table><thead><tr><th>Product</th><th>Total Qty</th><th>Unit</th><th>Total Value</th><th>Orders</th></tr></thead><tbody>`;
      rptData.products?.forEach(p => {
        content += `<tr><td>${p.name}</td><td><strong>${p.totalQty.toFixed(2)}</strong></td><td>${p.unit}</td><td>₹${p.totalValue?.toFixed(0)}</td><td>${p.orderCount}</td></tr>`;
      });
      content += `</tbody></table>`;
    } else if (rptType === 'cashflow') {
      const s = rptData.summary || {};
      content += `<div class="summary-box">
        <div class="summary-row"><span class="label">Total Orders</span><span class="value">${s.orderCount}</span></div>
        <div class="summary-row"><span class="label">Amount Received</span><span class="value">₹${s.totalReceived?.toFixed(0)}</span></div>
        <div class="summary-row"><span class="label">Procurement Cost (to SA)</span><span class="value">₹${s.totalProcurement?.toFixed(0)}</span></div>
        <div class="summary-row"><span class="label">SA Commission</span><span class="value">₹${s.totalSaCommission?.toFixed(0)}</span></div>
        <div class="summary-row"><span class="label">Eptomart Commission</span><span class="value">₹${s.totalEptomartCommission?.toFixed(0)}</span></div>
        <div class="summary-row"><span class="label">Delivery Collected</span><span class="value">₹${s.totalDeliveryCollected?.toFixed(0)}</span></div>
        <div class="summary-row"><span class="label">Actual Delivery Cost</span><span class="value">₹${s.totalActualDelivery?.toFixed(0)}</span></div>
        <div class="summary-row"><span class="label">Misc Expenses</span><span class="value">₹${s.totalMiscExpenses?.toFixed(0)}</span></div>
        <div class="summary-row"><span class="label">Net Delivery Profit</span><span class="value">₹${s.netDeliveryProfit?.toFixed(0)}</span></div>
        <div class="summary-row"><span class="label" style="font-weight:bold">Eptomart Net Profit</span><span class="value" style="font-size:14px">₹${s.eptomartNetProfit?.toFixed(0)}</span></div>
      </div>`;
      content += `<h2>Per Seller Admin Breakdown</h2><table><thead><tr><th>Seller Admin</th><th>Orders</th><th>Procurement</th><th>SA Commission</th><th>Total to SA</th><th>Eptomart Commission</th></tr></thead><tbody>`;
      rptData.saSummary?.forEach(sa => {
        content += `<tr><td>${sa.sa?.businessName || sa.sa?.name}</td><td>${sa.orderCount}</td><td>₹${sa.procurementCost?.toFixed(0)}</td><td>₹${sa.saCommission?.toFixed(0)}</td><td>₹${sa.totalToSA?.toFixed(0)}</td><td>₹${sa.eptomartCommission?.toFixed(0)}</td></tr>`;
      });
      content += `</tbody></table>`;
      content += `<h2>Delivery Expense per Order</h2><table><thead><tr><th>Order ID</th><th>Slot</th><th>Delivery Charged</th><th>Actual Cost</th><th>Misc</th><th>Net</th></tr></thead><tbody>`;
      rptData.deliveryExpenses?.forEach(d => {
        content += `<tr><td>${d.orderId}</td><td>${d.deliverySlot || '-'}</td><td>₹${d.deliveryCharge?.toFixed(0)}</td><td>₹${d.actualDeliveryCost?.toFixed(0)}</td><td>₹${d.miscExpenses?.toFixed(0)}</td><td>₹${d.netDeliveryProfit?.toFixed(0)}</td></tr>`;
      });
      content += `</tbody></table>`;
    } else if (rptType === 'destination') {
      (rptData.grouped || []).forEach(g => {
        content += `<div class="sa-header">📍 ${g.area} — ${g.pincode} (${g.orders?.length || 0} orders)</div>`;
        content += `<table><thead><tr><th>Order ID</th><th>Customer</th><th>Phone</th><th>Slot</th><th>Address</th><th>Items</th><th>Amount</th></tr></thead><tbody>`;
        (g.orders || []).forEach(o => {
          content += `<tr><td>${o.orderId}</td><td>${o.buyerName || '-'}</td><td>${o.phone || '-'}</td><td>${o.deliverySlot || '-'}</td><td>${o.address || ''}</td><td>${o.items || ''}</td><td>₹${o.amount?.toFixed(0)}</td></tr>`;
        });
        content += `</tbody></table>`;
      });
    }

    const rptTitle = rptType === 'order-report' ? 'Order Report' : rptType === 'product-consolidation' ? 'Product Consolidation Report' : rptType === 'destination' ? 'Area Wise Report' : 'Cash Flow Report';
    const html = generateReportHtml(`Koyambedu Daily — ${rptTitle}`, `Delivery Date: ${dateLabel} · Generated: ${new Date().toLocaleString('en-IN')}`, content);
    const blob = new Blob([html], { type: 'text/html' });
    const url  = URL.createObjectURL(blob);

    if (navigator.share && navigator.canShare) {
      try {
        const file = new File([blob], `koyambedu-report-${rptType}-${rptDate}.html`, { type: 'text/html' });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file], title: rptTitle });
          return;
        }
      } catch {}
    }
    // Fallback: open for print
    const win = window.open(url, '_blank');
    if (win) win.focus();
    else { const a = document.createElement('a'); a.href = url; a.download = `report-${rptDate}.html`; a.click(); }
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div style={{ background: 'linear-gradient(135deg,#14532d,var(--brand-2,#16a34a))' }} className="px-4 pt-8 pb-4">
        <div className="flex items-center gap-3 mb-2">
          <button onClick={() => { if (platformView) { setTab('dashboard'); navigate('/admin/markets'); } else navigate(-1); }} className="text-white">
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7"/>
            </svg>
          </button>
          <h1 className="text-white font-black text-lg flex-1">{platformView ? `Platform · ${(PLATFORM_LABELS[tab] || '').replace(/^\S+\s/, '')}` : 'Koyambedu Daily — Admin'}</h1>
          {isSuperAdmin && !platformView && (
            <button onClick={() => navigate('/admin/koyambedu/inventory')}
              className="text-xs font-bold text-white bg-white/20 hover:bg-white/30 px-3 py-1.5 rounded-xl whitespace-nowrap">
              📦 Inventory &amp; Profit
            </button>
          )}
        </div>
        {/* Wraps onto multiple rows instead of a single horizontally-scrollable
            strip — with ~24 tabs, dragging left/right to find one every time
            was the main friction point; every tab is now reachable with a
            single tap, no scroll gesture required. Same tabs, same order,
            same click handlers — layout only. */}
        <div className="flex flex-wrap gap-1.5 pb-1">
          {!platformView && TAB_LIST.filter(t => !PLATFORM_TABS.includes(t) && !(isMarketOwner && OWNER_HIDDEN_TABS.includes(t))).map(t => (
            <button key={t} onClick={() => setTab(t)}
              className={`text-xs font-bold px-3 py-1.5 rounded-xl whitespace-nowrap transition ${tab === t ? 'bg-white text-green-700' : 'bg-white/20 text-white hover:bg-white/30'}`}>
              {t === 'markets' ? '🌍 Markets' : t === 'seller-admins' ? 'Seller Admins' : t === 'pending-approval' ? `⏳ Approvals${pendingApprovalOrders.length ? ` (${pendingApprovalOrders.length})` : ''}` : t === 'alerts' ? `🚨 Alerts${deliveryAlerts.length ? ` (${deliveryAlerts.length})` : ''}` : t === 'cancelled-orders' ? '❌ Cancelled' : t === 'refund-requests' ? '💸 Refunds' : t === 'wallets' ? '💳 Wallets' : t === 'users-cart' ? '👥 User Activity' : t === 'procurement' ? '📦 Procurement' : t === 'offers' ? '📣 Offers' : t === 'daily-price' ? '🏷️ Daily Price' : t === 'schedule' ? '📅 Schedule' : t === 'hubs' ? '📍 Hubs' : t === 'printer' ? '🖨️ Printer' : t === 'fulfillment' ? '📋 Fulfillment' : t === 'pnl' ? '💰 P&L' : t === 'reports' ? '📊 Reports' : t === 'product-approvals' ? '✅ Product Approvals' : t === 'combos' ? '🧺 Combos' : t === 'bulk-harvest' ? '🌾 Bulk Harvest' : t === 'news' ? '📰 News' : t === 'quotation' ? '🧾 Quotation' : t === 'dev-settings' ? `🔧 Dev Settings${testModeActive ? ' 🔴' : ''}` : t === 'business' ? '🏢 Business' : t === 'whatsapp-inbox' ? `💬 WhatsApp${waUnread > 0 ? ` (${waUnread})` : ''}` : t.charAt(0).toUpperCase() + t.slice(1)}
            </button>
          ))}
        </div>
      </div>

      <div className="p-4">
        {loading && <div className="flex justify-center py-8"><div className="w-7 h-7 border-4 border-green-500 border-t-transparent rounded-full animate-spin" /></div>}

        {/* ── PAYMENT TEST MODE WARNING BANNER ── */}
        {testModeActive && (
          <div className="mb-4 rounded-2xl p-4 flex items-start gap-3"
            style={{ background: '#fff7ed', border: '2px solid #f97316' }}>
            <span className="text-2xl shrink-0">⚠️</span>
            <div className="flex-1 min-w-0">
              <p className="font-black text-orange-800 text-sm">Development Payment Mode is ENABLED</p>
              <p className="text-orange-700 text-xs mt-0.5 leading-snug">
                Customers can bypass the payment gateway using test buttons on the checkout page.
                Disable this immediately after testing.
              </p>
            </div>
            <button
              onClick={async () => {
                try {
                  await api.put('/koyambedu/admin/dev-settings/payment-test-mode/disable');
                  setTestModeActive(false);
                  toast.success('Payment test mode disabled');
                  if (tab === 'dev-settings') loadTab('dev-settings');
                } catch { toast.error('Failed to disable'); }
              }}
              className="shrink-0 bg-orange-600 text-white font-bold text-xs px-3 py-2 rounded-xl hover:bg-orange-700 transition active:scale-95">
              Disable Now
            </button>
          </div>
        )}

        {/* ── DASHBOARD ── */}
        {getAdminMarket() && <div className="mb-3 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-900 text-xs p-2.5">Viewing market: <b>{getAdminMarket().name}</b> — everything below is only this market. Use Wholesale Markets in the side menu to switch.</div>}
        {tab === 'dashboard' && stats && !loading && (
          <div>
            {stats.impact && (() => {
              const im = stats.impact;
              const fmt = n => Number(n || 0).toLocaleString('en-IN');
              return (
                <div className="mb-6 rounded-3xl p-5 text-white relative overflow-hidden"
                  style={{ background: 'linear-gradient(135deg,#14532d 0%,var(--brand-2,#16a34a) 55%,#65a30d 100%)', boxShadow: '0 10px 30px rgba(22,163,74,0.35)' }}>
                  <p className="text-[11px] font-bold tracking-[0.2em] uppercase text-green-100">Koyambedu Daily · Our journey so far</p>
                  <div className="grid grid-cols-2 gap-4 mt-3">
                    <div>
                      <p className="text-4xl font-black leading-none">{fmt(im.totalTonnes)}<span className="text-lg font-bold ml-1">tonnes</span></p>
                      <p className="text-xs text-green-100 mt-1">of fresh veggies &amp; fruits delivered</p>
                    </div>
                    <div>
                      <p className="text-4xl font-black leading-none">{fmt(im.totalKm)}<span className="text-lg font-bold ml-1">km</span></p>
                      <p className="text-xs text-green-100 mt-1">covered bringing it to your doorsteps</p>
                    </div>
                  </div>
                  <div className="mt-4 rounded-2xl px-4 py-3" style={{ background: 'rgba(255,255,255,0.18)' }}>
                    <p className="text-[10px] font-bold tracking-widest uppercase text-green-100">Total turnover so far</p>
                    <p className="text-3xl font-black leading-tight">₹{fmt(im.turnover)}</p>
                    <p className="text-[11px] text-green-100">This month: <b>₹{fmt(im.monthTurnover)}</b> · {fmt(im.paidOrders)} paid orders</p>
                  </div>
                  <div className="grid grid-cols-3 gap-2 mt-4">
                    {[
                      ['🥬 Vegetables', `${fmt(im.vegTonnes)} t`],
                      ['🍎 Fruits', `${fmt(im.fruitTonnes)} t`],
                      ['📦 Deliveries', fmt(im.deliveries)],
                    ].map(([l, v]) => (
                      <div key={l} className="rounded-2xl px-3 py-2" style={{ background: 'rgba(255,255,255,0.15)' }}>
                        <p className="text-[10px] text-green-100">{l}</p>
                        <p className="text-sm font-extrabold">{v}</p>
                      </div>
                    ))}
                  </div>
                  <p className="text-[11px] text-green-100 mt-3">This month: <b>{fmt(im.monthTonnes)} t</b> moved · <b>{fmt(im.monthKm)} km</b> · {fmt(im.monthDeliveries)} deliveries</p>
                </div>
              );
            })()}
            <h2 className="font-bold text-gray-800 mb-3">Today's Overview</h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-6">
              {[
                ['Today Orders',       stats.todayOrders,       'bg-blue-50 border-blue-200'],
                ['Pending Dispatch',   stats.pendingDispatch,   'bg-yellow-50 border-yellow-200'],
                ['Delivered Today',    stats.delivered,         'bg-green-50 border-green-200'],
                ['Today Revenue',     `₹${(stats.todayRevenue||0).toLocaleString('en-IN')}`, 'bg-purple-50 border-purple-200'],
                ['Price Revisions',    stats.pendingRevisions,  'bg-orange-50 border-orange-200'],
                ['Active Sellers',     stats.activeSellers,     'bg-gray-50 border-gray-200'],
                ['Pending Categories', stats.pendingCategories, 'bg-red-50 border-red-200'],
              ].map(([label, val, cls]) => (
                <div key={label} className={`rounded-2xl border p-4 ${cls}`}>
                  <p className="text-2xl font-black text-gray-800">{val}</p>
                  <p className="text-xs text-gray-500 mt-1 leading-tight">{label}</p>
                </div>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <button onClick={() => setTab('orders')} className="bg-green-600 text-white font-bold py-3 rounded-xl text-sm hover:bg-green-700 transition">View Orders →</button>
              <button onClick={() => setTab('sellers')} className="border-2 border-green-600 text-green-700 font-bold py-3 rounded-xl text-sm hover:bg-green-50 transition">Manage Sellers →</button>
            </div>
          </div>
        )}

        {/* ── ORDERS ── */}
        {tab === 'dashboard' && isSuperAdmin && (
          <div className="bg-white rounded-2xl border border-gray-100 p-4 mb-4">
            <div className="flex items-center justify-between mb-1">
              <p className="font-bold text-gray-800 text-sm">🎬 Home Hero Video</p>
              <label className="flex items-center gap-2 text-xs font-semibold text-gray-600">
                <input type="checkbox" checked={heroVideoCfg.enabled}
                  onChange={e => setHeroVideoCfg(c => ({ ...c, enabled: e.target.checked }))}
                  className="w-4 h-4 accent-green-600" />
                Enabled
              </label>
            </div>
            <p className="text-[11px] text-gray-400 mb-3">Plays as the live background of the Koyambedu tile on the EPTOMART HOME page. Upload an MP4/WebM or paste a URL.</p>
            <div className="space-y-2">
              {/* Upload from device → Cloudinary */}
              <label className={`flex items-center justify-center gap-2 w-full py-3 rounded-xl border-2 border-dashed cursor-pointer text-xs font-bold transition-colors ${
                heroUploading ? 'border-gray-300 text-gray-400' : 'border-green-300 text-green-700 hover:bg-green-50'
              }`}>
                {heroUploading ? '⏳ Uploading video…' : '📤 Upload video from this device (MP4/WebM, max 50MB)'}
                <input type="file" accept="video/mp4,video/webm,video/*" className="hidden"
                  disabled={heroUploading}
                  onChange={e => { uploadHeroVideoFile(e.target.files?.[0]); e.target.value = ''; }} />
              </label>
              <p className="text-center text-[10px] text-gray-400">— or paste a URL —</p>
              <input value={heroVideoCfg.url} onChange={e => setHeroVideoCfg(c => ({ ...c, url: e.target.value }))}
                placeholder="Video URL (https://…/market.mp4)"
                className="w-full border border-gray-200 rounded-xl px-3 py-2 text-xs font-mono" />
              <input value={heroVideoCfg.poster} onChange={e => setHeroVideoCfg(c => ({ ...c, poster: e.target.value }))}
                placeholder="Poster image URL (optional — shows while video loads)"
                className="w-full border border-gray-200 rounded-xl px-3 py-2 text-xs font-mono" />
              <input value={heroVideoCfg.caption} onChange={e => setHeroVideoCfg(c => ({ ...c, caption: e.target.value }))}
                placeholder="Caption shown over the video"
                className="w-full border border-gray-200 rounded-xl px-3 py-2 text-xs" />
              <button onClick={saveHeroVideo} disabled={heroSaving}
                className="text-xs font-bold text-white px-4 py-2 rounded-xl active:scale-95 transition disabled:opacity-60"
                style={{ background: 'linear-gradient(135deg,#065f46,var(--brand-2,#16a34a))' }}>
                {heroSaving ? 'Saving…' : 'Save Video Settings'}
              </button>
            </div>
            {heroVideoCfg.enabled && heroVideoCfg.url && (
              <video src={heroVideoCfg.url} poster={heroVideoCfg.poster || undefined} muted loop autoPlay playsInline
                className="mt-3 w-full rounded-xl" style={{ maxHeight: 180, objectFit: 'cover' }} />
            )}
          </div>
        )}


        {tab === 'orders' && !loading && (
          <div>
            {/* Filters */}
            <div className="bg-white rounded-2xl p-3 mb-4 space-y-2">
              <div className="flex gap-2 flex-wrap">
                <input value={searchOrder} onChange={e => setSearchOrder(e.target.value)} placeholder="Search Order ID / Razorpay order_ or pay_ ID..."
                  className="border border-gray-200 rounded-xl px-3 py-2 text-sm flex-1 min-w-[120px] focus:outline-none focus:ring-2 focus:ring-green-400" />
                <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}
                  className="border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none">
                  <option value="">All Status</option>
                  {STATUS_OPTIONS.map(s => <option key={s} value={s}>{s.replace(/_/g,' ')}</option>)}
                </select>
              </div>
              <div className="flex gap-2 flex-wrap">
                <select value={orderSaFilter} onChange={e => setOrderSaFilter(e.target.value)}
                  className="border border-gray-200 rounded-xl px-3 py-2 text-sm flex-1 focus:outline-none">
                  <option value="">All Seller Admins</option>
                  {saAdminList.map(sa => <option key={sa._id} value={sa._id}>{sa.businessName || sa.name}</option>)}
                </select>
                <input type="date" value={orderDeliveryDate} onChange={e => setOrderDeliveryDate(e.target.value)}
                  className="border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none" title="Delivery Date" />
                <select value={orderDeliverySlot} onChange={e => setOrderDeliverySlot(e.target.value)}
                  className="border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none">
                  <option value="">All Slots</option>
                  {['Morning (6AM-9AM)','Afternoon (12PM-3PM)','Evening (4PM-7PM)'].map(s => <option key={s}>{s}</option>)}
                </select>
              </div>
              <input
                type="text"
                value={orderCustomerSearch}
                onChange={e => setOrderCustomerSearch(e.target.value)}
                placeholder="Customer name or mobile number"
                className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-300"
              />
              <button onClick={() => loadTab('orders')} className="w-full bg-green-600 text-white font-bold px-4 py-2 rounded-xl text-sm">Search / Apply Filters</button>
              <button onClick={() => setManualOrderModal(true)}
                className="w-full bg-red-50 text-red-700 border border-red-200 font-bold px-4 py-2 rounded-xl text-sm">
                🧾 Manually Place Order (payment collected outside app)
              </button>
            </div>

            <div className="space-y-3">
              {orders.map(order => {
                const isExp = expandedOrderId === order._id;
                return (
                  <div key={order._id} className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
                    <div className="p-4">
                      <div className="flex items-start justify-between mb-2">
                        <div>
                          <p className="font-bold text-gray-800 text-sm flex items-center gap-1.5">
                            {order.orderId}
                            {order.isDemoOrder && (
                              <span className="text-[9px] font-black tracking-wide bg-purple-100 text-purple-700 px-1.5 py-0.5 rounded-full">DEMO</span>
                            )}
                          </p>
                          <button
                            onClick={(e) => { e.stopPropagation(); openCustomerGlance(order); }}
                            className="text-xs text-gray-500 hover:text-green-700 hover:underline text-left"
                            title="Quick glance: customer order history"
                          >
                            {order.buyer?.name} · {order.buyer?.phone} <span className="text-gray-400">👁</span>
                          </button>
                          {order.deliveryDate && (
                            <p className="text-xs text-blue-600">📅 {new Date(order.deliveryDate).toLocaleDateString('en-IN',{day:'numeric',month:'short'})} · {order.deliverySlot}</p>
                          )}
                        </div>
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${STATUS_COLOR[order.orderStatus] || 'bg-gray-100 text-gray-600'}`}>
                          {order.orderStatus?.replace(/_/g,' ')}
                        </span>
                      </div>
                      <div className="flex items-center justify-between pt-2 border-t border-gray-50">
                        <div>
                          <p className="text-xs text-gray-500">
                            {order.calculatedPricing?.finalPayableAmount != null
                              ? `₹${order.calculatedPricing.finalPayableAmount.toFixed(2)}`
                              : `₹${order.pricing?.total?.toFixed(2)}`
                            } · {order.items?.length} items
                          </p>
                          {order.weightSummary && (order.weightSummary.grossWeightKg > 0 || Object.keys(order.weightSummary.unitCounts || {}).length > 0) && (
                            <p className="text-[10px] text-blue-600 font-medium mt-0.5">
                              ⚖️ {order.weightSummary.grossWeightKg} kg gross
                              {Object.entries(order.weightSummary.unitCounts || {}).map(([unit, count]) => ` · ${count} ${unit}${count !== 1 ? 's' : ''}`).join('')}
                            </p>
                          )}
                          {(order.calculatedPricing?.declinedRefundAmount || 0) > 0 && (
                            <p className="text-[10px] text-red-500">Refund: ₹{order.calculatedPricing.declinedRefundAmount.toFixed(2)}</p>
                          )}
                          {order.reviewSummary?.declinedItems?.length > 0 && (
                            <div className="mt-1 space-y-0.5">
                              {order.reviewSummary.declinedItems.map((di, i) => (
                                <p key={i} className="text-[10px] text-red-600">
                                  ⛔ {di.name}: {di.declinedQty} {di.unit || ''} declined
                                  {di.reason ? ` (${di.reason})` : ''} · ₹{(di.refundAmount || 0).toFixed(0)}
                                </p>
                              ))}
                            </div>
                          )}
                        </div>
                        <div className="flex gap-2 flex-wrap justify-end">
                          {order.orderStatus === 'payment_pending' && (
                            <button
                              onClick={async () => {
                                const paymentId = window.prompt(
                                  `This order's Razorpay checkout was opened but never confirmed as paid.\n\n` +
                                  `If you can see a captured payment for ₹${order.pricing?.total} on the Razorpay Dashboard for order ${order.orderId}, ` +
                                  `paste its Payment ID below to reconcile it. We'll double-check with Razorpay before marking it paid.`
                                );
                                if (!paymentId?.trim()) return;
                                try {
                                  const { data } = await api.post(`/koyambedu/admin/orders/${order._id}/manual-verify-payment`, {
                                    razorpayPaymentId: paymentId.trim(),
                                  });
                                  toast.success(data.message || 'Payment verified!');
                                  loadTab('orders');
                                } catch (err) {
                                  toast.error(err?.response?.data?.message || 'Could not verify this payment');
                                }
                              }}
                              className="text-xs text-red-700 font-bold border border-red-200 bg-red-50 px-2 py-1 rounded-lg">
                              💳 Verify Payment
                            </button>
                          )}
                          <button onClick={() => expandOrder(order._id)}
                            className="text-xs text-green-700 font-bold border border-green-200 px-2 py-1 rounded-lg">
                            {isExp ? 'Hide' : 'Items ▾'}
                          </button>
                          <button onClick={() => { setCostsModal(order); setCostsForm({ actualDeliveryCost: order.adminCosts?.actualDeliveryCost || '', miscExpenses: order.adminCosts?.miscExpenses || '', transportCharge: order.adminCosts?.transportCharge || '', packingCharge: order.adminCosts?.packingCharge || '', costNote: order.adminCosts?.costNote || '' }); }}
                            className="text-xs text-orange-700 font-bold border border-orange-200 px-2 py-1 rounded-lg">
                            💰 Costs
                          </button>
                          {order.paymentMethod === 'cod' && order.paymentStatus !== 'paid' && !['cancelled'].includes(order.orderStatus) && (
                            <button onClick={async () => { try { await api.patch(`/koyambedu/admin/business/orders/${order._id}/cod-collected`, {}); toast.success('Marked as collected'); loadTab('orders'); } catch { toast.error('Could not update'); } }}
                              className="text-xs text-emerald-700 font-bold border border-emerald-200 px-2 py-1 rounded-lg">
                              🚚 Mark POD collected
                            </button>
                          )}
                          {isSuperAdmin && order.paymentMethod === 'razorpay' && order.paymentStatus === 'paid' && (
                            <button onClick={() => { setRefundModal(order); setRefundAmt(''); setRefundReason(''); }}
                              className="text-xs text-purple-700 font-bold border border-purple-200 px-2 py-1 rounded-lg">
                              💳 Refund
                            </button>
                          )}
                          {isSuperAdmin && (
                            <button onClick={() => handleInvoiceDownload(order, 'view')}
                              disabled={invoiceDownloading[order._id]}
                              className="text-xs text-blue-700 font-bold border border-blue-200 px-2 py-1 rounded-lg disabled:opacity-50">
                              {invoiceDownloading[order._id] ? '…' : '📄 Invoice'}
                            </button>
                          )}
                          {isSuperAdmin && !['cancelled','delivered'].includes(order.orderStatus) && (
                            <button onClick={() => { setCancelOrderModal(order); setCancelReason(''); }}
                              className="text-xs text-red-600 font-bold border border-red-200 px-2 py-1 rounded-lg">
                              ✕ Cancel
                            </button>
                          )}
                          {isSuperAdmin && ['payment_pending','pending_confirmation'].includes(order.orderStatus) && (
                            <button onClick={() => {
                              setRescheduleModal(order);
                              setRescheduleDate(order.deliveryDate ? new Date(order.deliveryDate).toISOString().slice(0, 10) : '');
                              setRescheduleSlot(order.deliverySlotKey || 'slot2');
                            }}
                              className="text-xs text-indigo-700 font-bold border border-indigo-200 px-2 py-1 rounded-lg">
                              📅 Reschedule
                            </button>
                          )}
                          <button onClick={() => { setUpdateModal(order); setNewStatus(order.orderStatus); setDelivPartner(order.deliveryPartner || ''); setAdminNotes(order.adminNotes || ''); }}
                            className="bg-green-600 text-white text-xs font-bold px-3 py-1.5 rounded-xl hover:bg-green-700">
                            Update
                          </button>
                        </div>
                      </div>
                    </div>
                    {isExp && (
                      <div className="border-t border-gray-100 divide-y divide-gray-50">
                        {/* Buyer delivery address + map pin — Super Admin only */}
                        {isSuperAdmin && (order.shippingAddress || order.buyerLocation) && (
                          <div className="px-4 py-2.5 bg-blue-50">
                            <p className="text-[10px] font-bold text-blue-700 uppercase mb-1.5 tracking-wide">📍 Buyer Delivery Address</p>
                            {order.shippingAddress && (
                              <p className="text-xs text-gray-700 leading-relaxed">
                                {[
                                  order.shippingAddress.fullName,
                                  order.shippingAddress.addressLine1,
                                  order.shippingAddress.addressLine2,
                                  order.shippingAddress.city,
                                  order.shippingAddress.pincode,
                                ].filter(Boolean).join(', ')}
                                {order.shippingAddress.phone && <span className="text-gray-500"> · {order.shippingAddress.phone}</span>}
                              </p>
                            )}
                            {order.buyerLocation && (
                              <div className="mt-1 flex items-center gap-2">
                                <span className="text-[10px] text-blue-600 font-semibold">
                                  📌 {order.buyerLocation.areaName || 'Pinned location'}
                                </span>
                                {order.buyerLocation.lat && order.buyerLocation.lng && (
                                  <a
                                    href={`https://maps.google.com/?q=${order.buyerLocation.lat},${order.buyerLocation.lng}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-[10px] text-white font-bold bg-blue-600 px-2 py-0.5 rounded-full"
                                  >
                                    Open in Maps ↗
                                  </a>
                                )}
                                {order.buyerLocation.lat && (
                                  <span className="text-[9px] text-gray-400">
                                    {order.buyerLocation.lat.toFixed(5)}, {order.buyerLocation.lng.toFixed(5)}
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        )}
                        {/* Partial refund history */}
                        {order.partialRefunds?.length > 0 && (
                          <div className="px-4 py-2 bg-purple-50">
                            <p className="text-[10px] font-bold text-purple-700 uppercase mb-1">Partial Refunds</p>
                            {order.partialRefunds.map((r, ri) => (
                              <div key={ri} className="flex justify-between text-xs text-purple-700 py-0.5">
                                <span>₹{r.amount} {r.reason ? `— ${r.reason}` : ''}</span>
                                <span className="text-purple-400">{new Date(r.initiatedAt).toLocaleDateString('en-IN',{day:'numeric',month:'short'})} · {r.razorpayRefundId ? r.razorpayRefundId.slice(-8) : r.status}</span>
                              </div>
                            ))}
                          </div>
                        )}
                        {/* Wallet transaction history — Super Admin only */}
                        {isSuperAdmin && (() => {
                          const wh = walletHistories[order._id];
                          if (!wh) return null;
                          return (
                            <div className="px-4 py-2.5 bg-amber-50">
                              <p className="text-[10px] font-bold text-amber-700 uppercase mb-1.5 tracking-wide">💳 Wallet History</p>
                              {wh.loading ? (
                                <p className="text-xs text-gray-400">Loading…</p>
                              ) : wh.txns.length === 0 ? (
                                <p className="text-xs text-gray-400">No wallet transactions for this order.</p>
                              ) : (
                                <div className="space-y-1.5">
                                  {wh.txns.map((t, i) => (
                                    <div key={i} className="flex justify-between items-start gap-2">
                                      <div className="flex-1 min-w-0">
                                        <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${t.type === 'credit' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                                          {t.type === 'credit' ? 'Wallet Credit' : 'Wallet Debit'}
                                        </span>
                                        <p className="text-xs text-gray-600 mt-0.5 leading-snug">{t.reason || t.category || '—'}</p>
                                      </div>
                                      <div className="text-right shrink-0">
                                        <p className={`text-sm font-bold ${t.type === 'credit' ? 'text-green-600' : 'text-red-600'}`}>
                                          {t.type === 'credit' ? '+' : '−'}₹{(t.amount || 0).toFixed(2)}
                                        </p>
                                        <p className="text-[10px] text-gray-400">
                                          {new Date(t.createdAt).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}
                                        </p>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        })()}
                        {order.items?.map((item, idx) => {
                          const price = item.finalPrice || item.orderedPrice || 0;
                          return (
                            <div key={idx} className={`px-4 py-2.5 flex items-center gap-2 ${item.status === 'declined' ? 'opacity-50' : ''}`}>
                              <div className="flex-1 min-w-0">
                                <p className="text-sm font-semibold text-gray-800">
                                  {item.name}{item.gradeKey ? ` - ${item.gradeName || item.gradeKey}` : ''}
                                </p>
                                <p className="text-xs text-gray-400">{item.quantity}{item.unit} × ₹{price}</p>
                                {item.status === 'declined' && <span className="text-[10px] text-red-500 font-bold">Declined</span>}
                              </div>
                              <p className="text-sm font-bold text-green-700 shrink-0">₹{(price * item.quantity).toFixed(0)}</p>
                              {item.status !== 'declined' && (
                                <div className="flex gap-1 shrink-0">
                                  <button onClick={() => { setEditQtyModal({ orderId: order._id, itemIdx: idx, currentQty: item.quantity, itemName: item.name, unit: item.unit }); setNewQty(item.quantity); }}
                                    className="text-[10px] font-bold text-blue-600 border border-blue-200 px-2 py-1 rounded-lg">
                                    Edit Qty
                                  </button>
                                  <button onClick={() => setDecliningItem({ orderId: order._id, itemIdx: idx, itemName: item.name, amount: price * item.quantity })}
                                    className="text-[10px] font-bold text-red-600 border border-red-200 px-2 py-1 rounded-lg">
                                    Decline
                                  </button>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
              {orders.length === 0 && <p className="text-center text-gray-500 py-8">No orders found</p>}
            </div>
          </div>
        )}

        {/* ── PENDING APPROVAL (sa_review_submitted) ── */}
        {tab === 'pending-approval' && !loading && (
          <div>
            <p className="text-sm font-bold text-gray-600 mb-3">
              {pendingApprovalOrders.length} order{pendingApprovalOrders.length !== 1 ? 's' : ''} awaiting Super Admin approval
            </p>
            {pendingApprovalOrders.length === 0 && (
              <div className="text-center py-16 text-gray-400">
                <p className="text-3xl mb-3">✅</p>
                <p className="font-bold">All clear — no pending reviews</p>
              </div>
            )}
            <div className="space-y-3">
              {pendingApprovalOrders.map(order => {
                const calc = order.calculatedPricing || {};
                const saReview = order.saReview || {};
                const itemsDeclined = (order.items || []).filter(it => it.itemStatus === 'declined' || it.itemStatus === 'partial');
                return (
                  <div key={order._id} className="bg-white rounded-2xl border border-purple-200 overflow-hidden">
                    <div className="p-4">
                      {/* Header */}
                      <div className="flex items-start justify-between mb-3">
                        <div>
                          <p className="font-bold text-gray-800 text-sm">{order.orderId}</p>
                          <p className="text-xs text-gray-500">{order.buyer?.name}</p>
                          {order.deliveryDate && (
                            <p className="text-xs text-blue-600">📅 {new Date(order.deliveryDate).toLocaleDateString('en-IN',{day:'numeric',month:'short'})} · {order.deliverySlot}</p>
                          )}
                        </div>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-100 text-purple-700">
                          Awaiting Approval
                        </span>
                      </div>

                      {/* Declined items summary */}
                      {itemsDeclined.length > 0 && (
                        <div className="mb-3 space-y-1.5">
                          <p className="text-[10px] font-bold text-red-600 uppercase tracking-wide">Declined / Reduced Items</p>
                          {itemsDeclined.map((it, i) => {
                            const decQty = it.declinedQty || (it.orderedQty || it.quantity || 0);
                            const price  = it.orderedPrice || it.finalPrice || 0;
                            return (
                              <div key={i} className="flex justify-between text-xs">
                                <span className="text-red-600">
                                  {it.name}{it.gradeKey ? ` - ${it.gradeName || it.gradeKey}` : ''} — {it.itemStatus === 'partial' ? `reduced to ${it.confirmedQty}${it.unit}` : `${decQty}${it.unit} declined`}
                                </span>
                                <span className="text-red-600 font-semibold">−₹{(price * decQty).toFixed(0)}</span>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {/* Pricing summary */}
                      <div className="bg-gray-50 rounded-xl p-3 mb-3 space-y-1">
                        {calc.originalOrderValue > 0 && (
                          <div className="flex justify-between text-xs"><span className="text-gray-500">Original Order Value</span><span>₹{calc.originalOrderValue?.toFixed(2)}</span></div>
                        )}
                        {calc.declinedRefundAmount > 0 && (
                          <div className="flex justify-between text-xs"><span className="text-red-500">Declined Refund (−)</span><span className="text-red-600 font-semibold">₹{calc.declinedRefundAmount?.toFixed(2)}</span></div>
                        )}
                        {calc.deliveryCharge > 0 && (
                          <div className="flex justify-between text-xs"><span className="text-gray-500">Delivery Charge</span><span>₹{calc.deliveryCharge?.toFixed(2)}</span></div>
                        )}
                        <div className="flex justify-between text-xs pt-1 border-t border-gray-200">
                          <span className="font-bold text-gray-700">Final Payable</span>
                          <span className="font-bold text-green-700">₹{calc.finalPayableAmount?.toFixed(2)}</span>
                        </div>
                        {saReview.refundMethod && saReview.refundMethod !== 'none' && (
                          <div className="flex justify-between text-xs">
                            <span className="text-gray-500">Refund Method</span>
                            <span className="font-semibold uppercase text-purple-700">{saReview.refundMethod}</span>
                          </div>
                        )}
                      </div>

                      {saReview.notes && (
                        <p className="text-xs text-gray-500 mb-3 italic">SA Note: {saReview.notes}</p>
                      )}

                      {/* Action buttons — Super Admin only */}
                      {isSuperAdmin ? (
                        <div className="flex gap-2">
                          <button
                            onClick={() => { setApproveModal(order); setApproveAction('approve'); setApproveNotes(''); }}
                            className="flex-1 bg-green-600 text-white text-xs font-bold py-2.5 rounded-xl active:scale-95 transition">
                            ✅ Approve Review
                          </button>
                          <button
                            onClick={() => { setApproveModal(order); setApproveAction('reject'); setApproveNotes(''); }}
                            className="flex-1 border-2 border-orange-400 text-orange-600 text-xs font-bold py-2.5 rounded-xl active:scale-95 transition">
                            🔄 Send Back
                          </button>
                          <button
                            onClick={() => { setCancelOrderModal(order); setCancelReason(''); }}
                            className="px-3 border-2 border-red-300 text-red-600 text-xs font-bold py-2.5 rounded-xl active:scale-95 transition">
                            ✕ Cancel
                          </button>
                        </div>
                      ) : (
                        <p className="text-xs text-gray-400 text-center py-2">Super Admin approval required</p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ── CANCELLED ORDERS ── */}
        {tab === 'cancelled-orders' && !loading && (
          <div className="space-y-3">
            <p className="text-sm font-bold text-gray-600 mb-3">{cancelledOrders.length} cancelled / partially declined orders</p>
            {cancelledOrders.map(order => {
              const declinedItems = order.items?.filter(it => it.status === 'declined') || [];
              const allCancelled  = order.orderStatus === 'cancelled';
              return (
                <div key={order._id} className="bg-white rounded-2xl border border-gray-200 p-4">
                  <div className="flex items-start justify-between mb-2">
                    <div>
                      <p className="font-bold text-gray-800 text-sm">{order.orderId}</p>
                      <p className="text-xs text-gray-500">{order.buyer?.name}</p>
                      <p className="text-xs text-gray-400">₹{order.pricing?.total?.toFixed(2)}</p>
                    </div>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${allCancelled ? 'bg-red-100 text-red-600' : 'bg-orange-100 text-orange-600'}`}>
                      {allCancelled ? 'Fully Cancelled' : `${declinedItems.length} Item(s) Declined`}
                    </span>
                  </div>
                  {/* Show declined items or all items if full cancel */}
                  <div className="space-y-1 text-xs text-gray-600">
                    {allCancelled
                      ? order.items?.map((it, i) => (
                          <div key={i} className="flex justify-between">
                            <span>{it.name}{it.gradeKey ? ` - ${it.gradeName || it.gradeKey}` : ''} × {it.quantity}{it.unit}</span>
                            <span>₹{((it.finalPrice || it.orderedPrice || 0) * it.quantity).toFixed(0)}</span>
                          </div>
                        ))
                      : declinedItems.map((it, i) => (
                          <div key={i} className="flex justify-between text-red-600">
                            <span>✕ {it.name}{it.gradeKey ? ` - ${it.gradeName || it.gradeKey}` : ''} × {it.quantity}{it.unit}</span>
                            <span>₹{((it.finalPrice || it.orderedPrice || 0) * it.quantity).toFixed(0)} (refunded)</span>
                          </div>
                        ))
                    }
                  </div>
                  {order.cancelReason && <p className="text-xs text-gray-400 mt-2">Reason: {order.cancelReason}</p>}
                </div>
              );
            })}
            {cancelledOrders.length === 0 && <p className="text-center text-gray-500 py-8">No cancelled orders</p>}
          </div>
        )}

        {/* ── DAILY PRICE (shared panel — grade-aware) ── */}
        {tab === 'daily-price' && !loading && (
          <KoyambeduDailyPricePanel
            apiBase='/koyambedu/admin'
            saAdmins={saAdminList}
          />
        )}

        {/* ── DELIVERY SCHEDULE ── */}
        {tab === 'schedule' && (
          <KoyambeduScheduleAdmin />
        )}

        {/* ── THERMAL PRINTER (packing slips / pack labels) ── */}
        {tab === 'printer' && (
          <PrinterTab />
        )}

        {/* ── ORDER FULFILLMENT (who fulfilled the order, date range, export) ── */}
        {tab === 'fulfillment' && (
          <FulfillmentTab />
        )}

        {/* ── DAILY PROFIT & LOSS (bill-wise + day/quarter rollups) ── */}
        {tab === 'pnl' && (
          <PNLTab />
        )}

        {/* ── BULK HARVEST (ad board, tab on/off + lead dashboard) ── */}
        {tab === 'business' && <BusinessAdminPanel isSuperAdmin={isSuperAdmin} />}

        {tab === 'bulk-harvest' && (
          <BulkHarvestTab />
        )}

        {/* ── NEWS (verified fruit/vegetable news, tab on/off) ── */}
        {tab === 'news' && (
          <NewsTab />
        )}

        {/* ── QUOTATION (bulk-buyer price quotation PDF) ── */}
        {tab === 'hubs' && <HubsTab />}

        {tab === 'quotation' && (
          <QuotationTab />
        )}

        {/* ── REFUND REQUESTS ── */}
        {tab === 'refund-requests' && !loading && (
          <div>
            <div className="flex gap-2 mb-4">
              {['pending','confirmed','refunded','cancelled'].map(s => (
                <button key={s} onClick={() => { setRefundStatusFilter(s); setTimeout(() => loadTab('refund-requests'), 0); }}
                  className={`text-xs font-bold px-3 py-1.5 rounded-full border transition capitalize ${refundStatusFilter === s ? 'bg-green-600 text-white border-green-600' : 'bg-white text-gray-600 border-gray-200'}`}>
                  {s}
                </button>
              ))}
            </div>
            <div className="space-y-3">
              {refundRequests.map((rr, i) => (
                <div key={i} className="bg-white rounded-2xl border border-gray-200 p-4">
                  <div className="flex items-start justify-between mb-2">
                    <div>
                      <p className="font-bold text-gray-800 text-sm">₹{rr.amount.toLocaleString('en-IN')} refund request</p>
                      <p className="text-xs text-gray-500">{rr.userId?.name} · {rr.userId?.email}</p>
                      <p className="text-xs text-gray-400">Requested {new Date(rr.requestedAt).toLocaleDateString('en-IN', {day:'numeric',month:'short',year:'numeric'})}</p>
                    </div>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full capitalize ${
                      rr.status === 'pending'   ? 'bg-yellow-100 text-yellow-700' :
                      rr.status === 'confirmed' ? 'bg-blue-100 text-blue-700' :
                      rr.status === 'refunded'  ? 'bg-green-100 text-green-700' :
                      'bg-red-100 text-red-700'
                    }`}>{rr.status}</span>
                  </div>

                  {/* Wallet balance breakdown */}
                  <div className="grid grid-cols-3 gap-1.5 mb-3 bg-gray-50 rounded-xl p-2.5">
                    <div className="text-center">
                      <p className="text-[9px] text-gray-400 font-semibold uppercase">Total</p>
                      <p className="text-xs font-bold text-gray-700">₹{(rr.walletBalance || 0).toLocaleString('en-IN')}</p>
                    </div>
                    <div className="text-center">
                      <p className="text-[9px] text-amber-500 font-semibold uppercase">Reserved</p>
                      <p className="text-xs font-bold text-amber-600">₹{(rr.reservedBalance || 0).toLocaleString('en-IN')}</p>
                    </div>
                    <div className="text-center">
                      <p className="text-[9px] text-green-500 font-semibold uppercase">Available</p>
                      <p className="text-xs font-bold text-green-600">₹{(rr.availableBalance || 0).toLocaleString('en-IN')}</p>
                    </div>
                  </div>

                  <div className="text-xs text-gray-600 mb-3 space-y-0.5">
                    <p>Account: {rr.bankAccountName} — {rr.bankAccountNumber}</p>
                    <p>IFSC: {rr.bankIfsc}{rr.bankName ? ` · ${rr.bankName}` : ''}</p>
                    {rr.adminNote && <p className="text-gray-500 italic">Note: {rr.adminNote}</p>}
                  </div>

                  {rr.status === 'pending' && (
                    <div className="flex gap-2">
                      <button onClick={() => handleRefundAction(rr.walletId, rr._id, 'confirm')}
                        disabled={refundUpdating === rr._id}
                        className="flex-1 bg-blue-600 text-white text-xs font-bold py-2 rounded-xl disabled:opacity-50">
                        Confirm
                      </button>
                      <button onClick={() => handleRefundAction(rr.walletId, rr._id, 'cancel')}
                        disabled={refundUpdating === rr._id}
                        className="flex-1 bg-red-500 text-white text-xs font-bold py-2 rounded-xl disabled:opacity-50">
                        Reject
                      </button>
                    </div>
                  )}
                  {rr.status === 'confirmed' && (
                    <div className="flex gap-2">
                      <button onClick={() => handleRefundAction(rr.walletId, rr._id, 'mark_refunded')}
                        disabled={refundUpdating === rr._id}
                        className="flex-1 bg-green-600 text-white text-xs font-bold py-2 rounded-xl disabled:opacity-50">
                        ✓ Mark as Refunded
                      </button>
                      <button onClick={() => handleRefundAction(rr.walletId, rr._id, 'cancel')}
                        disabled={refundUpdating === rr._id}
                        className="flex-1 bg-red-500 text-white text-xs font-bold py-2 rounded-xl disabled:opacity-50">
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              ))}
              {refundRequests.length === 0 && <p className="text-center text-gray-500 py-8">No {refundStatusFilter} refund requests</p>}
            </div>
          </div>
        )}

        {/* ── WALLETS ── */}
        {tab === 'wallets' && !loading && (
          <div>
            {/* Summary strip */}
            {walletSummary && (
              <div className="grid grid-cols-2 gap-2 mb-4">
                <div className="bg-white rounded-2xl p-3 border border-gray-100">
                  <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-wide">Total Liability</p>
                  <p className="text-lg font-black text-green-700">₹{(walletSummary.totalLiability || 0).toLocaleString('en-IN')}</p>
                  <p className="text-[10px] text-gray-400">Wallet credits owed to customers</p>
                </div>
                <div className="bg-white rounded-2xl p-3 border border-gray-100">
                  <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-wide">Pending Refunds</p>
                  <p className="text-lg font-black text-amber-600">₹{(walletSummary.totalPendingRefund || 0).toLocaleString('en-IN')}</p>
                  <p className="text-[10px] text-gray-400">{walletSummary.pendingRefundCount} request{walletSummary.pendingRefundCount !== 1 ? 's' : ''}</p>
                </div>
                <div className="bg-white rounded-2xl p-3 border border-gray-100">
                  <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-wide">Negative Balances</p>
                  <p className="text-lg font-black text-red-600">{walletSummary.negativeCount}</p>
                  <p className="text-[10px] text-gray-400">Customers with pending debt</p>
                </div>
                <div className="bg-white rounded-2xl p-3 border border-gray-100">
                  <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-wide">Total Customers</p>
                  <p className="text-lg font-black text-gray-700">{walletTotal}</p>
                  <p className="text-[10px] text-gray-400">With wallets</p>
                </div>
              </div>
            )}

            {/* Filters */}
            <div className="bg-white rounded-2xl p-3 mb-4 border border-gray-100 space-y-2">
              <input
                type="text" value={walletSearch}
                onChange={e => setWalletSearch(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && (setWalletPage(1), loadTab('wallets'))}
                placeholder="Search by name / phone / email…"
                className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-green-500"
              />
              <div className="flex gap-2 flex-wrap">
                {[['all','All'],['positive','Positive'],['negative','Debt'],['zero','Zero']].map(([v,label]) => (
                  <button key={v} onClick={() => { setWalletBalFilter(v); setWalletPage(1); setTimeout(() => loadTab('wallets'), 0); }}
                    className={`text-xs font-bold px-3 py-1.5 rounded-full border transition ${walletBalFilter === v ? 'bg-green-600 text-white border-green-600' : 'bg-white text-gray-600 border-gray-200'}`}>
                    {label}
                  </button>
                ))}
                <select value={walletSort} onChange={e => { setWalletSort(e.target.value); setWalletPage(1); setTimeout(() => loadTab('wallets'), 0); }}
                  className="ml-auto text-xs border border-gray-200 rounded-xl px-2 py-1.5 text-gray-600 focus:outline-none">
                  <option value="balance_desc">Balance ↓</option>
                  <option value="balance_asc">Balance ↑</option>
                  <option value="name">Name A–Z</option>
                </select>
              </div>
              <button onClick={() => { setWalletPage(1); loadTab('wallets'); }}
                className="w-full text-xs font-bold bg-green-600 text-white py-2 rounded-xl">
                Apply Filters
              </button>
            </div>

            {/* Wallet cards */}
            <div className="space-y-3">
              {allWallets.map(w => {
                const isOpen = walletExpanded[w._id];
                const detail = walletExpanded[w._id];
                const balColor = w.balance > 0 ? 'text-green-700' : w.balance < 0 ? 'text-red-600' : 'text-gray-500';
                const CATEGORY_LABEL = {
                  order_cancelled: 'Order Cancelled',
                  item_declined: 'Item Declined',
                  price_adjustment_credit: 'Price Adj. Credit',
                  price_adjustment_due: 'Price Adj. Debit',
                  debt_recovery: 'Debt Recovery',
                  wallet_applied: 'Applied at Checkout',
                  cashback: 'Cashback',
                  manual_credit: 'Manual Credit',
                  manual_debit: 'Manual Debit',
                  refund_paid: 'Bank Refund',
                  refund_requested: 'Refund Reserved',
                  refund_released: 'Refund Released',
                  price_revision_credit: 'Price Revision Credit',
                  price_revision_debit: 'Price Revision Debit',
                  manual: 'Manual',
                };
                return (
                  <div key={w._id} className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
                    {/* Header row */}
                    <div className="p-4">
                      <div className="flex items-start justify-between mb-2">
                        <div>
                          <p className="font-bold text-gray-800">{w.user?.name || '—'}</p>
                          <p className="text-xs text-gray-500">{w.user?.phone || ''}{w.user?.email ? ` · ${w.user.email}` : ''}</p>
                        </div>
                        <div className="text-right">
                          <p className={`text-lg font-black ${balColor}`}>
                            {w.balance < 0 ? '−' : ''}₹{Math.abs(w.balance).toLocaleString('en-IN')}
                          </p>
                          {w.balance < 0 && <p className="text-[10px] text-red-500 font-bold">DEBT</p>}
                        </div>
                      </div>

                      {/* Balance breakdown */}
                      <div className="grid grid-cols-3 gap-1.5 mb-3 bg-gray-50 rounded-xl p-2.5">
                        <div className="text-center">
                          <p className="text-[9px] text-gray-400 font-semibold uppercase">Total</p>
                          <p className={`text-xs font-bold ${balColor}`}>₹{w.balance.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</p>
                        </div>
                        <div className="text-center">
                          <p className="text-[9px] text-amber-500 font-semibold uppercase">Reserved</p>
                          <p className="text-xs font-bold text-amber-600">₹{w.reservedBalance.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</p>
                        </div>
                        <div className="text-center">
                          <p className="text-[9px] text-green-500 font-semibold uppercase">Available</p>
                          <p className="text-xs font-bold text-green-600">₹{w.availableBalance.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</p>
                        </div>
                      </div>

                      {/* Pending refund requests badges */}
                      {w.pendingRefunds?.length > 0 && (
                        <div className="mb-2 flex items-center gap-1.5 bg-amber-50 rounded-xl px-3 py-1.5">
                          <span className="text-[10px] font-bold text-amber-700">⏳ {w.pendingRefunds.length} pending refund request{w.pendingRefunds.length > 1 ? 's' : ''}</span>
                          <span className="text-[10px] text-amber-600">— ₹{w.pendingRefunds.reduce((s, r) => s + r.amount, 0).toLocaleString('en-IN')}</span>
                        </div>
                      )}

                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[10px] text-gray-400">{w.txnCount} transaction{w.txnCount !== 1 ? 's' : ''}</span>
                        <button
                          onClick={async () => {
                            if (isOpen) {
                              setWalletExpanded(p => { const n = { ...p }; delete n[w._id]; return n; });
                              return;
                            }
                            setWalletExpanded(p => ({ ...p, [w._id]: { loading: true } }));
                            try {
                              const { data } = await api.get(`/koyambedu/admin/wallets/${w._id}/transactions`);
                              setWalletExpanded(p => ({ ...p, [w._id]: { loading: false, txns: data.transactions, refundRequests: data.refundRequests } }));
                            } catch {
                              setWalletExpanded(p => ({ ...p, [w._id]: { loading: false, txns: [], refundRequests: [] } }));
                            }
                          }}
                          className="text-xs font-bold text-green-700 ml-auto">
                          {isOpen ? 'Hide ▲' : 'Full History ▼'}
                        </button>
                        <button
                          onClick={() => { setWalletManualModal({ walletId: w._id, type: 'credit', user: w.user }); setWalletManualAmt(''); setWalletManualReason(''); }}
                          className="text-xs font-bold text-white bg-green-600 px-3 py-1.5 rounded-xl">
                          + Credit
                        </button>
                        <button
                          onClick={() => { setWalletManualModal({ walletId: w._id, type: 'debit', user: w.user }); setWalletManualAmt(''); setWalletManualReason(''); }}
                          className="text-xs font-bold text-white bg-red-500 px-3 py-1.5 rounded-xl">
                          − Debit
                        </button>
                      </div>
                    </div>

                    {/* Expanded: full transaction history */}
                    {isOpen && (
                      <div className="border-t border-gray-50">
                        {detail.loading && <p className="text-center text-gray-400 text-xs py-4">Loading…</p>}

                        {/* Refund requests */}
                        {!detail.loading && detail.refundRequests?.length > 0 && (
                          <div className="p-3 bg-amber-50 border-b border-amber-100">
                            <p className="text-[10px] font-bold text-amber-700 uppercase mb-2">Refund Requests</p>
                            <div className="space-y-2">
                              {detail.refundRequests.map((rr, i) => (
                                <div key={i} className="bg-white rounded-xl p-2.5 border border-amber-100">
                                  <div className="flex items-center justify-between mb-1">
                                    <p className="text-xs font-bold text-gray-800">₹{rr.amount.toLocaleString('en-IN')}</p>
                                    <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full capitalize ${
                                      rr.status === 'pending' ? 'bg-yellow-100 text-yellow-700' :
                                      rr.status === 'confirmed' ? 'bg-blue-100 text-blue-700' :
                                      rr.status === 'refunded' ? 'bg-green-100 text-green-700' :
                                      'bg-red-100 text-red-700'
                                    }`}>{rr.status}</span>
                                  </div>
                                  <p className="text-[10px] text-gray-500">{rr.bankAccountName} · {rr.bankAccountNumber} · {rr.bankIfsc}</p>
                                  <p className="text-[10px] text-gray-400">{new Date(rr.requestedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</p>
                                  {rr.adminNote && <p className="text-[10px] text-gray-500 italic mt-0.5">Note: {rr.adminNote}</p>}
                                  {(rr.status === 'pending' || rr.status === 'confirmed') && (
                                    <div className="flex gap-2 mt-2">
                                      {rr.status === 'pending' && (
                                        <button onClick={() => handleRefundAction(w._id, rr._id, 'confirm')}
                                          disabled={refundUpdating === rr._id}
                                          className="flex-1 bg-blue-600 text-white text-[10px] font-bold py-1.5 rounded-lg disabled:opacity-50">
                                          Confirm
                                        </button>
                                      )}
                                      {rr.status === 'confirmed' && (
                                        <button onClick={() => handleRefundAction(w._id, rr._id, 'mark_refunded')}
                                          disabled={refundUpdating === rr._id}
                                          className="flex-1 bg-green-600 text-white text-[10px] font-bold py-1.5 rounded-lg disabled:opacity-50">
                                          ✓ Mark Refunded
                                        </button>
                                      )}
                                      <button onClick={() => handleRefundAction(w._id, rr._id, 'cancel')}
                                        disabled={refundUpdating === rr._id}
                                        className="flex-1 bg-red-500 text-white text-[10px] font-bold py-1.5 rounded-lg disabled:opacity-50">
                                        Reject
                                      </button>
                                    </div>
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Transaction list */}
                        {!detail.loading && (
                          <div className="divide-y divide-gray-50">
                            {(detail.txns || []).length === 0 && <p className="text-center text-gray-400 text-xs py-4">No transactions yet</p>}
                            {(detail.txns || []).map((t, i) => (
                              <div key={i} className="flex items-start justify-between px-4 py-2.5">
                                <div className="flex-1 min-w-0">
                                  <p className="text-xs font-bold text-gray-700 truncate">{CATEGORY_LABEL[t.category] || t.category}</p>
                                  {t.orderId && <p className="text-[10px] text-gray-400">Order: {t.orderId}</p>}
                                  {t.productName && <p className="text-[10px] text-gray-400">{t.productName}</p>}
                                  {t.reason && <p className="text-[10px] text-gray-400 italic">{t.reason}</p>}
                                  {t.adminName && <p className="text-[10px] text-gray-400">By: {t.adminName}</p>}
                                  <p className="text-[10px] text-gray-300">{new Date(t.createdAt).toLocaleString('en-IN', { day:'numeric', month:'short', hour:'2-digit', minute:'2-digit' })}</p>
                                </div>
                                <div className="text-right ml-3 shrink-0">
                                  <p className={`text-sm font-black ${t.type === 'credit' ? 'text-green-600' : 'text-red-500'}`}>
                                    {t.type === 'credit' ? '+' : '−'}₹{t.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                                  </p>
                                  <p className="text-[9px] text-gray-400">Bal: ₹{(t.balanceAfter ?? 0).toFixed(2)}</p>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
              {allWallets.length === 0 && <p className="text-center text-gray-500 py-8">No wallets found</p>}
            </div>

            {/* Pagination */}
            {walletTotalPages > 1 && (
              <div className="flex justify-center gap-2 mt-4">
                <button disabled={walletPage <= 1}
                  onClick={() => { setWalletPage(p => p - 1); setTimeout(() => loadTab('wallets'), 0); }}
                  className="text-xs font-bold px-4 py-2 rounded-xl border border-gray-200 disabled:opacity-40">← Prev</button>
                <span className="text-xs text-gray-500 self-center">Page {walletPage} / {walletTotalPages}</span>
                <button disabled={walletPage >= walletTotalPages}
                  onClick={() => { setWalletPage(p => p + 1); setTimeout(() => loadTab('wallets'), 0); }}
                  className="text-xs font-bold px-4 py-2 rounded-xl border border-gray-200 disabled:opacity-40">Next →</button>
              </div>
            )}
          </div>
        )}

        {/* ── SELLERS ── */}
        {tab === 'sellers' && !loading && (
          <div>
            <div className="flex items-center justify-between mb-4">
              <div className="flex gap-2 flex-wrap">
                {[['','All'],['pending_review','Pending'],['approved','Approved'],['rejected','Rejected'],['suspended','Suspended']].map(([v,label]) => (
                  <button key={v} onClick={() => { setSellerFilter(v); setTimeout(() => loadTab('sellers'), 0); }}
                    className={`text-xs font-bold px-3 py-1.5 rounded-full border transition ${sellerFilter === v ? 'bg-green-600 text-white border-green-600' : 'bg-white text-gray-600 border-gray-200'}`}>
                    {label}
                  </button>
                ))}
              </div>
              {isSuperAdmin && (
                <button onClick={openCreateSeller}
                  className="bg-green-600 text-white text-xs font-bold px-3 py-1.5 rounded-xl hover:bg-green-700 flex-shrink-0">
                  + Create Seller
                </button>
              )}
            </div>
            <div className="space-y-3">
              {sellers.map(s => (
                <div key={s._id} className="bg-white rounded-2xl border border-gray-200 p-4">
                  <div className="flex items-start justify-between mb-2">
                    <div>
                      <p className="font-bold text-gray-800">{s.businessName}</p>
                      <p className="text-xs text-gray-500">{s.ownerName} · {s.contact?.phone}</p>
                      <p className="text-xs text-gray-400">Stall {s.stallNumber} · {s.marketSection}</p>
                      {s.user && <p className="text-xs text-gray-400">{s.user.email}</p>}
                      {s.createdBySellerAdmin && (
                        <p className="text-xs text-blue-500">Created by SA: {s.createdBySellerAdmin.name}</p>
                      )}
                      {s.pendingEdit?.submittedAt && (
                        <p className="text-[10px] font-bold text-amber-600 mt-0.5">📝 Edit Pending Review</p>
                      )}
                    </div>
                    <div className="flex flex-col gap-1 items-end">
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${SELLER_STATUS_COLOR[s.status] || 'bg-gray-100 text-gray-600'}`}>
                        {(s.status || 'unknown').replace(/_/g,' ')}
                      </span>
                    </div>
                  </div>
                  <div className="flex gap-2 flex-wrap mt-1">
                    {s.status === 'pending_review' && (
                      <>
                        <button onClick={() => sellerAction(s._id, 'approve')} className="bg-green-600 text-white text-xs font-bold px-3 py-1.5 rounded-xl">✓ Approve</button>
                        <button onClick={() => { setRejectModal({ id: s._id, type: 'seller' }); setRejectReason(''); }}
                          className="bg-red-500 text-white text-xs font-bold px-3 py-1.5 rounded-xl">✕ Reject</button>
                      </>
                    )}
                    {s.status === 'approved' && (
                      <>
                        <button onClick={() => sellerAction(s._id, 'suspend')} className="text-xs font-bold px-3 py-1.5 rounded-xl border border-orange-300 text-orange-600 hover:bg-orange-50">Suspend</button>
                        <button onClick={() => openAddProduct(s)} className="text-xs font-bold px-3 py-1.5 rounded-xl bg-green-600 text-white hover:bg-green-700">+ Add Product</button>
                      </>
                    )}
                    {s.status === 'suspended' && (
                      <button onClick={() => sellerAction(s._id, 'unsuspend')} className="text-xs font-bold px-3 py-1.5 rounded-xl border border-green-300 text-green-600 hover:bg-green-50">Unsuspend</button>
                    )}
                    {s.status === 'rejected' && (
                      <button onClick={() => sellerAction(s._id, 'approve')} className="text-xs font-bold px-3 py-1.5 rounded-xl border border-green-300 text-green-600 hover:bg-green-50">Re-approve</button>
                    )}
                    <button onClick={() => toggleSeller(s._id)}
                      className={`text-xs font-bold px-3 py-1.5 rounded-xl border ${s.isActive ? 'border-red-300 text-red-600 hover:bg-red-50' : 'border-green-300 text-green-600 hover:bg-green-50'}`}>
                      {s.isActive ? 'Deactivate' : 'Activate'}
                    </button>
                    {isSuperAdmin && (
                      <>
                        <button onClick={() => openEditSeller(s)}
                          className="text-xs font-bold px-3 py-1.5 rounded-xl border border-blue-300 text-blue-600 hover:bg-blue-50">
                          ✏️ Edit
                        </button>
                        {s.pendingEdit?.submittedAt && (
                          <button onClick={() => setReviewEditSeller(s)}
                            className="text-xs font-bold px-3 py-1.5 rounded-xl bg-amber-500 text-white hover:bg-amber-600">
                            📝 Review Edit
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              ))}
              {sellers.length === 0 && <p className="text-center text-gray-500 py-8">No sellers found</p>}
            </div>
          </div>
        )}

        {/* ── SELLER ADMINS ── */}
        {tab === 'seller-admins' && !loading && (
          <div>
            <div className="flex items-center justify-between mb-4">
              <div className="flex gap-2 flex-wrap">
                {[['','All'],['pending_review','Pending'],['approved','Approved'],['rejected','Rejected'],['suspended','Suspended']].map(([v,label]) => (
                  <button key={v} onClick={() => { setSaFilter(v); setTimeout(() => loadTab('seller-admins'), 0); }}
                    className={`text-xs font-bold px-3 py-1.5 rounded-full border transition ${saFilter === v ? 'bg-green-600 text-white border-green-600' : 'bg-white text-gray-600 border-gray-200'}`}>
                    {label}
                  </button>
                ))}
              </div>
              <button onClick={() => setShowSaCreate(true)}
                className="bg-green-600 text-white text-xs font-bold px-3 py-1.5 rounded-xl hover:bg-green-700 flex-shrink-0">
                + Create SA
              </button>
            </div>

            <div className="bg-blue-50 border border-blue-100 rounded-xl px-3 py-2.5 mb-4 text-xs text-blue-700 leading-relaxed">
              🔒 SellerAdmins can create sellers and update product prices/stock. They cannot approve sellers and cannot see buyer info.
              {!isSuperAdmin && <span className="block mt-1 text-orange-600 font-semibold">⚠️ Approving SellerAdmins requires SuperAdmin access.</span>}
            </div>

            <div className="space-y-3">
              {sellerAdmins.map(sa => (
                <div key={sa._id} className="bg-white rounded-2xl border border-gray-200 p-4">
                  <div className="flex items-start justify-between mb-2">
                    <div>
                      <p className="font-bold text-gray-800">{sa.name}</p>
                      {sa.businessName && <p className="text-xs text-gray-500">{sa.businessName}</p>}
                      <p className="text-xs text-gray-400">{sa.user?.email} · {sa.contactPhone}</p>
                      {sa.createdBy && <p className="text-xs text-gray-400">Created by: {sa.createdBy.name}</p>}
                    </div>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${SELLER_STATUS_COLOR[sa.status] || 'bg-gray-100 text-gray-600'}`}>
                      {(sa.status || 'unknown').replace(/_/g,' ')}
                    </span>
                  </div>
                  <div className="flex gap-2 flex-wrap">
                    {isSuperAdmin ? (
                      <>
                        {sa.status === 'pending_review' && (
                          <>
                            <button onClick={() => saAction(sa._id, 'approve')} className="bg-green-600 text-white text-xs font-bold px-3 py-1.5 rounded-xl">✓ Approve</button>
                            <button onClick={() => { setRejectModal({ id: sa._id, type: 'sa' }); setRejectReason(''); }}
                              className="bg-red-500 text-white text-xs font-bold px-3 py-1.5 rounded-xl">✕ Reject</button>
                          </>
                        )}
                        {sa.status === 'approved' && (
                          <button onClick={() => saAction(sa._id, 'suspend')} className="text-xs font-bold px-3 py-1.5 rounded-xl border border-orange-300 text-orange-600 hover:bg-orange-50">Suspend</button>
                        )}
                        {(sa.status === 'suspended' || sa.status === 'rejected') && (
                          <button onClick={() => saAction(sa._id, 'approve')} className="text-xs font-bold px-3 py-1.5 rounded-xl border border-green-300 text-green-600 hover:bg-green-50">Re-approve</button>
                        )}
                      </>
                    ) : (
                      <span className="text-[10px] text-gray-400 italic">Approval requires SuperAdmin</span>
                    )}
                  </div>
                </div>
              ))}
              {sellerAdmins.length === 0 && <p className="text-center text-gray-500 py-8">No SellerAdmins found</p>}
            </div>
          </div>
        )}

        {/* ── CATEGORIES ── */}
        {tab === 'categories' && !loading && (
          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="flex gap-2 flex-wrap">
                {[['','All'],['approved','Approved'],['pending','Pending'],['rejected','Rejected']].map(([v,label]) => (
                  <button key={v} onClick={() => { setCatFilter(v); setTimeout(() => loadTab('categories'), 0); }}
                    className={`text-xs font-bold px-3 py-1.5 rounded-full border transition ${catFilter === v ? 'bg-green-600 text-white border-green-600' : 'bg-white text-gray-600 border-gray-200'}`}>
                    {label}
                  </button>
                ))}
              </div>
              <button onClick={openCatCreate}
                className="bg-green-600 text-white text-xs font-bold px-3 py-1.5 rounded-xl hover:bg-green-700 flex-shrink-0">
                + Add Category
              </button>
            </div>
            <div className="space-y-2">
              {cats.map(cat => (
                <div key={cat._id} className={`bg-white rounded-2xl border p-3 flex items-center gap-3 ${!cat.isActive ? 'opacity-50' : 'border-gray-200'}`}>
                  {cat.image
                    ? <img src={imgThumb(cat.image)} alt={cat.name} className="w-10 h-10 rounded-xl object-cover flex-shrink-0" />
                    : <span className="text-2xl w-9 text-center flex-shrink-0">{cat.icon || '🌿'}</span>
                  }
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="font-bold text-gray-800 text-sm">{cat.name}</p>
                      <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full ${
                        cat.status === 'approved' ? 'bg-green-100 text-green-700'
                        : cat.status === 'pending' ? 'bg-yellow-100 text-yellow-700'
                        : 'bg-red-100 text-red-700'}`}>
                        {cat.status}
                      </span>
                      {!cat.isActive && <span className="text-[9px] font-bold bg-gray-100 text-gray-500 px-1.5 py-0.5 rounded-full">hidden</span>}
                    </div>
                    {cat.nameTamil && <p className="text-[10px] text-gray-400">{cat.nameTamil}</p>}
                    {cat.sortOrder > 0 && <p className="text-[10px] text-gray-400">Order: {cat.sortOrder}</p>}
                  </div>
                  <div className="flex gap-1.5 flex-shrink-0">
                    {cat.status === 'pending' && (
                      <>
                        <button onClick={() => approveCategory(cat._id, true)} className="bg-green-600 text-white text-[10px] font-bold px-2 py-1 rounded-lg">✓</button>
                        <button onClick={() => approveCategory(cat._id, false)} className="bg-red-500 text-white text-[10px] font-bold px-2 py-1 rounded-lg">✕</button>
                      </>
                    )}
                    <button onClick={() => openCatEdit(cat)}
                      className="border border-blue-200 text-blue-600 text-[10px] font-bold px-2 py-1 rounded-lg hover:bg-blue-50">
                      Edit
                    </button>
                    <button onClick={() => toggleCatActive(cat)}
                      className={`text-[10px] font-bold px-2 py-1 rounded-lg border ${cat.isActive ? 'border-gray-200 text-gray-500 hover:bg-gray-50' : 'border-green-200 text-green-600 hover:bg-green-50'}`}>
                      {cat.isActive ? 'Hide' : 'Show'}
                    </button>
                  </div>
                </div>
              ))}
              {cats.length === 0 && <p className="text-center text-gray-500 py-8">No categories found</p>}
            </div>
          </div>
        )}

        {/* ── PRODUCTS ── */}
        {tab === 'products' && !loading && (
          <div>
            <div className="flex gap-2 mb-4 flex-wrap">
              <input value={prodSearch} onChange={e => setProdSearch(e.target.value)}
                placeholder="Search product name…"
                className="border border-gray-200 rounded-xl px-3 py-2 text-sm flex-1 min-w-[140px] focus:outline-none focus:ring-2 focus:ring-green-400" />
              <select value={prodAvail} onChange={e => setProdAvail(e.target.value)}
                className="border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none">
                <option value="">All</option>
                <option value="true">Available</option>
                <option value="false">Unavailable</option>
              </select>
              <button onClick={() => loadTab('products')}
                className="bg-green-600 text-white font-bold px-4 py-2 rounded-xl text-sm">
                Search
              </button>
            </div>
            <div className="space-y-3">
              {products.map(p => (
                <div key={p._id} className={`bg-white rounded-2xl border p-3 ${!p.isAvailable ? 'opacity-60 border-gray-100' : 'border-gray-200'}`}>
                  <div className="flex items-start gap-3">
                    {p.images?.[0]?.url && (
                      <img src={imgThumb(p.images[0].url)} alt="" className="w-14 h-14 rounded-xl object-cover flex-shrink-0" />
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-bold text-gray-800 text-sm leading-tight">{p.name}</p>
                          {p.nameTamil && <p className="text-[11px] text-gray-400">{p.nameTamil}</p>}
                          <p className="text-[11px] text-gray-500 mt-0.5">
                            {p.category?.icon} {p.category?.name} · {p.seller?.businessName}
                          </p>
                        </div>
                        {p.isCombo && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full flex-shrink-0 bg-purple-100 text-purple-700">
                            Combo
                          </span>
                        )}
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full flex-shrink-0 ${p.isAvailable ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
                          {p.isAvailable ? 'Available' : 'Off'}
                        </span>
                      </div>
                      <div className="flex items-center gap-3 mt-1.5 text-xs text-gray-600">
                        <span className="font-black text-gray-800">₹{p.currentPrice}</span>
                        <span>/{p.unit}</span>
                      </div>
                    </div>
                  </div>
                  <div className="flex gap-2 mt-2.5">
                    <button onClick={() => openEditProduct(p)}
                      className="flex-1 border border-blue-200 text-blue-600 text-xs font-bold py-1.5 rounded-xl hover:bg-blue-50">
                      ✏️ Edit
                    </button>
                    <a href={`/koyambedu/product/${p._id}`} target="_blank" rel="noopener noreferrer"
                      className="flex items-center justify-center border border-purple-200 text-purple-600 text-xs font-bold px-2.5 py-1.5 rounded-xl hover:bg-purple-50">
                      👁
                    </a>
                    <button onClick={() => toggleProduct(p._id)}
                      className={`flex-1 text-xs font-bold py-1.5 rounded-xl border ${p.isAvailable ? 'border-orange-200 text-orange-600 hover:bg-orange-50' : 'border-green-200 text-green-600 hover:bg-green-50'}`}>
                      {p.isAvailable ? 'Disable' : 'Enable'}
                    </button>
                    <button onClick={() => deleteProduct(p)}
                      className="border border-red-200 text-red-500 text-xs font-bold px-2.5 py-1.5 rounded-xl hover:bg-red-50">
                      🗑
                    </button>
                  </div>
                </div>
              ))}
              {products.length === 0 && <p className="text-center text-gray-500 py-8">No products found</p>}
            </div>
          </div>
        )}

        {/* ── Combos / Flash Sale tab ── settings + a filtered read-only view of
            combo products (created via Products tab's Add/Edit form, isCombo checkbox) */}
        {tab === 'combos' && !loading && (
          <div className="space-y-6">
            <CombosSettingsTab />
            <div>
              <p className="font-bold text-gray-800 text-sm mb-3">🧺 Combo / Flash Sale Products</p>
              <div className="space-y-3">
                {products.filter(p => p.isCombo).map(p => (
                  <div key={p._id} className={`bg-white rounded-2xl border p-3 ${!p.isAvailable ? 'opacity-60 border-gray-100' : 'border-purple-200'}`}>
                    <div className="flex items-start gap-3">
                      {p.images?.[0]?.url && (
                        <img src={imgThumb(p.images[0].url)} alt="" className="w-14 h-14 rounded-xl object-cover flex-shrink-0" />
                      )}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="font-bold text-gray-800 text-sm leading-tight">{p.name}</p>
                            <p className="text-[11px] text-gray-500 mt-0.5">
                              {p.category?.icon} {p.category?.name} · {p.seller?.businessName}
                            </p>
                            {p.comboContents?.length > 0 && (
                              <p className="text-[11px] text-purple-700 mt-1">
                                Contents: {p.comboContents.map(c => `${c.name || c.item} — ${c.qty}${c.unit || ''}`).join(', ')}
                              </p>
                            )}
                          </div>
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full flex-shrink-0 ${p.isAvailable ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
                            {p.isAvailable ? 'Available' : 'Off'}
                          </span>
                        </div>
                        <div className="flex items-center gap-3 mt-1.5 text-xs text-gray-600">
                          <span className="font-black text-gray-800">₹{p.currentPrice}</span>
                          <span>/{p.unit}</span>
                        </div>
                      </div>
                    </div>
                    <div className="flex gap-2 mt-2.5">
                      <button onClick={() => openEditProduct(p)}
                        className="flex-1 border border-blue-200 text-blue-600 text-xs font-bold py-1.5 rounded-xl hover:bg-blue-50">
                        ✏️ Edit
                      </button>
                      <button onClick={() => toggleProduct(p._id)}
                        className={`flex-1 text-xs font-bold py-1.5 rounded-xl border ${p.isAvailable ? 'border-orange-200 text-orange-600 hover:bg-orange-50' : 'border-green-200 text-green-600 hover:bg-green-50'}`}>
                        {p.isAvailable ? 'Disable' : 'Enable'}
                      </button>
                    </div>
                  </div>
                ))}
                {products.filter(p => p.isCombo).length === 0 && (
                  <p className="text-center text-gray-500 py-8 text-sm">
                    No combos yet. Go to the Products tab → Add Product → check "Mark as Combo / Flash Sale item".
                  </p>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ── Edit Product modal — rendered by unified Add/Edit modal below ── */}

      {/* ── Order update modal ── */}
      {/* Edit Qty Modal */}
      {editQtyModal && (
        <div className="fixed inset-0 bg-black/50 z-[9995] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-sm p-5 space-y-4">
            <h3 className="font-bold text-gray-800">Edit Quantity — {editQtyModal.itemName}</h3>
            <div>
              <label className="text-xs text-gray-500 mb-1 block">New Quantity ({editQtyModal.unit})</label>
              <input type="number" min="1" value={newQty} onChange={e => setNewQty(e.target.value)}
                className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-green-400" />
            </div>
            <div className="flex gap-2">
              <button onClick={() => setEditQtyModal(null)} className="flex-1 border border-gray-200 text-gray-600 font-semibold py-2.5 rounded-xl text-sm">Cancel</button>
              <button onClick={handleEditQty} disabled={qtyUpdating}
                className="flex-1 bg-green-600 text-white font-bold py-2.5 rounded-xl text-sm disabled:opacity-50">
                {qtyUpdating ? 'Saving…' : 'Save'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Decline Item Confirm Modal */}
      {decliningItem && (
        <div className="fixed inset-0 bg-black/50 z-[9995] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-sm p-5 space-y-4">
            <h3 className="font-bold text-gray-800">Decline Item?</h3>
            <p className="text-sm text-gray-600">
              Declining <strong>{decliningItem.itemName}</strong> will credit <strong>₹{decliningItem.amount?.toFixed(0)}</strong> to the customer's wallet.
            </p>
            <div className="flex gap-2">
              <button onClick={() => setDecliningItem(null)} className="flex-1 border border-gray-200 text-gray-600 font-semibold py-2.5 rounded-xl text-sm">Cancel</button>
              <button onClick={handleDeclineItem} disabled={decliningItem.loading}
                className="flex-1 bg-red-500 text-white font-bold py-2.5 rounded-xl text-sm disabled:opacity-50">
                {decliningItem.loading ? 'Processing…' : 'Decline & Credit Wallet'}
              </button>
            </div>
          </div>
        </div>
      )}

      {customerGlance && (
        <div className="fixed inset-0 bg-black/50 z-[9996] flex items-center justify-center p-4" onClick={() => setCustomerGlance(null)}>
          <div className="bg-white rounded-2xl w-full max-w-xs p-5 space-y-3" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-gray-800 text-sm flex items-center gap-1.5">👤 Customer Quick Glance</h3>
              <button onClick={() => setCustomerGlance(null)} className="text-gray-400 text-lg leading-none">&times;</button>
            </div>
            {customerGlance.loading && <p className="text-sm text-gray-400 py-4 text-center">Loading…</p>}
            {customerGlance.error && <p className="text-sm text-red-500 py-4 text-center">{customerGlance.error}</p>}
            {customerGlance.data && (
              <div className="space-y-2.5">
                <div>
                  <p className="font-bold text-gray-800 text-sm">{customerGlance.data.name || 'Unknown'}</p>
                  <p className="text-xs text-gray-500">{customerGlance.data.phone}</p>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="bg-green-50 rounded-xl px-3 py-2.5 text-center">
                    <p className="text-lg font-black text-green-700">{customerGlance.data.totalOrders}</p>
                    <p className="text-[10px] text-green-600 font-semibold uppercase tracking-wide">Orders so far</p>
                  </div>
                  <div className="bg-blue-50 rounded-xl px-3 py-2.5 text-center">
                    <p className="text-lg font-black text-blue-700">₹{customerGlance.data.totalSpent?.toLocaleString('en-IN')}</p>
                    <p className="text-[10px] text-blue-600 font-semibold uppercase tracking-wide">Approx. spend</p>
                  </div>
                </div>
                <div className="text-xs text-gray-500 space-y-1 pt-1 border-t border-gray-100">
                  <p>Avg. order value: <span className="font-semibold text-gray-700">₹{customerGlance.data.avgOrderValue?.toLocaleString('en-IN')}</span></p>
                  {customerGlance.data.cancelledOrders > 0 && (
                    <p>Cancelled orders: <span className="font-semibold text-gray-700">{customerGlance.data.cancelledOrders}</span></p>
                  )}
                  {customerGlance.data.lastOrderAt && (
                    <p>Last ordered: <span className="font-semibold text-gray-700">{new Date(customerGlance.data.lastOrderAt).toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'})}</span></p>
                  )}
                  {customerGlance.data.firstOrderAt && (
                    <p>Customer since: <span className="font-semibold text-gray-700">{new Date(customerGlance.data.firstOrderAt).toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'})}</span></p>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {updateModal && (
        <div className="fixed inset-0 bg-black/50 z-[9995] flex items-end justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-lg p-5 space-y-3">
            <h3 className="font-bold text-gray-800">Update Order {updateModal.orderId}</h3>
            <div>
              <label className="text-xs text-gray-500 font-medium">New Status</label>
              <select value={newStatus} onChange={e => setNewStatus(e.target.value)}
                className="w-full mt-1 border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-green-400">
                {STATUS_OPTIONS.map(s => <option key={s} value={s}>{s.replace(/_/g,' ')}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs text-gray-500 font-medium">Delivery Partner</label>
              <input value={delivPartner} onChange={e => setDelivPartner(e.target.value)} placeholder="e.g. Swiggy Genie, own delivery"
                className="w-full mt-1 border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none" />
            </div>
            <div>
              <label className="text-xs text-gray-500 font-medium">Admin Notes</label>
              <textarea value={adminNotes} onChange={e => setAdminNotes(e.target.value)} rows={2}
                className="w-full mt-1 border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none resize-none" />
            </div>
            <div className="flex gap-3">
              <button onClick={() => setUpdateModal(null)} className="flex-1 border-2 border-gray-300 text-gray-600 font-bold py-2.5 rounded-xl">Cancel</button>
              <button onClick={updateOrderStatus} disabled={updating}
                className="flex-1 bg-green-600 text-white font-bold py-2.5 rounded-xl hover:bg-green-700 disabled:opacity-60">
                {updating ? 'Saving...' : 'Update Order'}
              </button>
            </div>
          </div>
        </div>
      )}

      {rescheduleModal && (
        <div className="fixed inset-0 bg-black/50 z-[9995] flex items-end justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-lg p-5 space-y-3">
            <h3 className="font-bold text-gray-800">Reschedule Delivery — {rescheduleModal.orderId}</h3>
            <p className="text-xs text-gray-500">
              Current: {rescheduleModal.deliveryDate ? new Date(rescheduleModal.deliveryDate).toLocaleDateString('en-IN') : '—'}, {rescheduleModal.deliverySlot || '—'}
            </p>
            <div>
              <label className="text-xs text-gray-500 font-medium">New Delivery Date</label>
              <input type="date" value={rescheduleDate} onChange={e => setRescheduleDate(e.target.value)}
                className="w-full mt-1 border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400" />
            </div>
            <div>
              <label className="text-xs text-gray-500 font-medium">New Delivery Slot</label>
              <select value={rescheduleSlot} onChange={e => setRescheduleSlot(e.target.value)}
                className="w-full mt-1 border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400">
                <option value="slot1">7 AM – 9 AM</option>
                <option value="slot2">9 AM – 12 PM</option>
                <option value="slot3">12 PM – 2 PM</option>
                <option value="slot4">2 PM – 4 PM</option>
              </select>
            </div>
            <p className="text-[11px] text-gray-400">
              The customer will see the updated date/slot in their order and be notified. Procurement grouping updates automatically to match the new date.
            </p>
            <div className="flex gap-3">
              <button onClick={() => setRescheduleModal(null)} className="flex-1 border-2 border-gray-300 text-gray-600 font-bold py-2.5 rounded-xl">Cancel</button>
              <button onClick={submitReschedule} disabled={rescheduling}
                className="flex-1 bg-indigo-600 text-white font-bold py-2.5 rounded-xl hover:bg-indigo-700 disabled:opacity-60">
                {rescheduling ? 'Saving...' : 'Reschedule'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Manually Place Order modal — for a customer whose payment was
          collected outside the normal checkout (lost order, payment link,
          etc.). Builds the order from their CURRENT cart via the real
          placeOrder validation, then confirms paid only after Razorpay
          itself confirms the given Payment ID is captured for the right
          amount. ── */}
      {manualOrderModal && (
        <div className="fixed inset-0 bg-black/50 z-[9995] flex items-start sm:items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl w-full max-w-lg p-5 space-y-3 my-6">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-gray-800">🧾 Manually Place Order</h3>
              <button onClick={() => setManualOrderModal(false)} className="text-gray-400 hover:text-gray-600 text-xl font-bold">✕</button>
            </div>
            <p className="text-xs text-gray-500 leading-snug">
              Use this only when a customer's payment was genuinely captured by Razorpay but no order exists in our system
              (e.g. the checkout-dismiss bug, or a payment link/QR sent directly). This builds the order from the customer's
              <b> current cart</b> — ask them to keep the items in their cart before you do this — and only marks it paid after
              independently checking the Razorpay Payment ID with Razorpay itself.
            </p>

            <div>
              <label className="text-xs text-gray-500 font-medium">Customer's phone number (their account login)</label>
              <input value={manualOrderForm.customerPhone}
                onChange={e => setManualOrderForm(f => ({ ...f, customerPhone: e.target.value }))}
                placeholder="9841581161"
                className="w-full mt-1 border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-red-300" />
            </div>

            <div>
              <label className="text-xs text-gray-500 font-medium">Razorpay Payment ID (from the Razorpay Dashboard)</label>
              <input value={manualOrderForm.razorpayPaymentId}
                onChange={e => setManualOrderForm(f => ({ ...f, razorpayPaymentId: e.target.value }))}
                placeholder="pay_..."
                className="w-full mt-1 border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-red-300" />
            </div>

            <p className="text-xs font-bold text-gray-500 pt-1">Delivery address</p>
            <div className="grid grid-cols-2 gap-2">
              <input value={manualOrderForm.fullName} onChange={e => setManualOrderForm(f => ({ ...f, fullName: e.target.value }))}
                placeholder="Full name" className="col-span-2 border border-gray-200 rounded-xl px-3 py-2 text-sm" />
              <input value={manualOrderForm.phone} onChange={e => setManualOrderForm(f => ({ ...f, phone: e.target.value }))}
                placeholder="Delivery contact number (if different)" className="col-span-2 border border-gray-200 rounded-xl px-3 py-2 text-sm" />
              <input value={manualOrderForm.addressLine1} onChange={e => setManualOrderForm(f => ({ ...f, addressLine1: e.target.value }))}
                placeholder="Address line 1" className="col-span-2 border border-gray-200 rounded-xl px-3 py-2 text-sm" />
              <input value={manualOrderForm.addressLine2} onChange={e => setManualOrderForm(f => ({ ...f, addressLine2: e.target.value }))}
                placeholder="Address line 2" className="col-span-2 border border-gray-200 rounded-xl px-3 py-2 text-sm" />
              <input value={manualOrderForm.city} onChange={e => setManualOrderForm(f => ({ ...f, city: e.target.value }))}
                placeholder="City" className="border border-gray-200 rounded-xl px-3 py-2 text-sm" />
              <input value={manualOrderForm.pincode} onChange={e => setManualOrderForm(f => ({ ...f, pincode: e.target.value }))}
                placeholder="Pincode" className="border border-gray-200 rounded-xl px-3 py-2 text-sm" />
              <input value={manualOrderForm.landmark} onChange={e => setManualOrderForm(f => ({ ...f, landmark: e.target.value }))}
                placeholder="Landmark (optional)" className="col-span-2 border border-gray-200 rounded-xl px-3 py-2 text-sm" />
            </div>

            <p className="text-xs font-bold text-gray-500 pt-1">Delivery location (needed for delivery-charge calculation)</p>
            <div className="grid grid-cols-2 gap-2">
              <input value={manualOrderForm.lat} onChange={e => setManualOrderForm(f => ({ ...f, lat: e.target.value }))}
                placeholder="Latitude" className="border border-gray-200 rounded-xl px-3 py-2 text-sm" />
              <input value={manualOrderForm.lng} onChange={e => setManualOrderForm(f => ({ ...f, lng: e.target.value }))}
                placeholder="Longitude" className="border border-gray-200 rounded-xl px-3 py-2 text-sm" />
              <input value={manualOrderForm.areaName} onChange={e => setManualOrderForm(f => ({ ...f, areaName: e.target.value }))}
                placeholder="Area name (optional)" className="col-span-2 border border-gray-200 rounded-xl px-3 py-2 text-sm" />
            </div>
            <p className="text-[11px] text-gray-400">
              Tip: search the address on Google Maps, right-click the exact pin, and the coordinates shown at the top are lat, lng.
            </p>

            <p className="text-xs font-bold text-gray-500 pt-1">Delivery date &amp; slot</p>
            <div className="grid grid-cols-2 gap-2">
              <input type="date" value={manualOrderForm.deliveryDate}
                onChange={e => setManualOrderForm(f => ({ ...f, deliveryDate: e.target.value }))}
                className="border border-gray-200 rounded-xl px-3 py-2.5 text-sm" />
              <select value={manualOrderForm.deliverySlotKey}
                onChange={e => setManualOrderForm(f => ({ ...f, deliverySlotKey: e.target.value }))}
                className="border border-gray-200 rounded-xl px-3 py-2.5 text-sm">
                <option value="slot1">7 AM – 9 AM</option>
                <option value="slot2">9 AM – 12 PM</option>
                <option value="slot3">12 PM – 2 PM</option>
                <option value="slot4">2 PM – 4 PM</option>
              </select>
            </div>

            <div>
              <label className="text-xs text-gray-500 font-medium">Admin note (optional, saved on the order)</label>
              <textarea value={manualOrderForm.adminNote}
                onChange={e => setManualOrderForm(f => ({ ...f, adminNote: e.target.value }))}
                rows={2} placeholder="e.g. Lost order after UPI payment — customer confirmed on call"
                className="w-full mt-1 border border-gray-200 rounded-xl px-3 py-2 text-sm resize-none" />
            </div>

            <div className="flex gap-3 pt-1">
              <button onClick={() => setManualOrderModal(false)} className="flex-1 border-2 border-gray-300 text-gray-600 font-bold py-2.5 rounded-xl">Cancel</button>
              <button onClick={submitManualOrder} disabled={manualOrderSubmitting}
                className="flex-1 bg-red-600 text-white font-bold py-2.5 rounded-xl hover:bg-red-700 disabled:opacity-60">
                {manualOrderSubmitting ? 'Creating…' : 'Create & Mark Paid'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Category Create/Edit modal ── */}
      {showCatForm && (
        <div className="fixed inset-0 bg-black/50 z-[9995] flex items-end sm:items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-gray-800">{catFormEdit ? 'Edit Category' : 'Add Category'}</h3>
              <button onClick={() => setShowCatForm(false)} className="text-gray-400 hover:text-gray-600 text-xl font-bold">✕</button>
            </div>
            {[
              ['name',        'Category Name *', 'text',   'e.g. Vegetables'],
              ['nameTamil',   'Tamil Name',      'text',   'தமிழ் பெயர்'],
              ['icon',        'Emoji Icon',      'text',   '🥦'],
              ['description', 'Description',     'text',   'Short description'],
              ['sortOrder',   'Sort Order',      'number', '0 = first'],
            ].map(([field, label, type, ph]) => (
              <div key={field}>
                <label className="block text-xs font-semibold text-gray-700 mb-1">{label}</label>
                <input type={type} value={catForm[field]}
                  onChange={e => setCatForm(f => ({ ...f, [field]: e.target.value }))}
                  placeholder={ph}
                  className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-green-400" />
              </div>
            ))}

            {/* Category image upload */}
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Category Image</label>
              {catForm.image ? (
                <div className="relative w-full h-28 rounded-xl overflow-hidden border border-gray-200">
                  <img src={imgThumb(catForm.image)} alt="" className="w-full h-full object-cover" />
                  <button
                    type="button"
                    onClick={() => setCatForm(f => ({ ...f, image: '' }))}
                    className="absolute top-2 right-2 bg-red-500 text-white text-[10px] font-bold px-2 py-1 rounded-lg">
                    Remove
                  </button>
                </div>
              ) : (
                <label className="flex items-center gap-2 border-2 border-dashed border-green-300 rounded-xl px-4 py-3 text-sm text-green-700 font-semibold hover:bg-green-50 cursor-pointer w-full justify-center">
                  {catImgUploading
                    ? <><span className="w-4 h-4 border-2 border-green-500 border-t-transparent rounded-full animate-spin" /> Uploading…</>
                    : <><span className="text-lg">🖼️</span> Upload Image</>}
                  <input type="file" accept="image/*" className="hidden"
                    onChange={e => uploadCatImage(e.target.files?.[0])} disabled={catImgUploading} />
                </label>
              )}
            </div>

            <div className="flex gap-2 pt-1">
              <button onClick={() => setShowCatForm(false)}
                className="flex-1 border border-gray-200 text-gray-600 font-bold py-2.5 rounded-xl text-sm">Cancel</button>
              <button onClick={saveCat} disabled={catSaving}
                className="flex-1 bg-green-600 text-white font-bold py-2.5 rounded-xl text-sm disabled:opacity-50">
                {catSaving ? 'Saving…' : catFormEdit ? 'Save Changes' : 'Create Category'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Create Seller modal (SuperAdmin only) ── */}
      {showCreateSeller && (
        <div className="fixed inset-0 bg-black/50 z-[9995] flex items-end sm:items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-lg p-5 space-y-3 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-gray-800">Create Seller (Pre-Approved)</h3>
              <button onClick={() => setShowCreateSeller(false)} className="text-gray-400 hover:text-gray-600 text-xl font-bold">✕</button>
            </div>
            <div className="bg-green-50 border border-green-200 rounded-xl px-3 py-2 text-xs text-green-700">
              ✅ Seller will be created with <strong>Approved</strong> status — no review needed.
            </div>
            {[
              ['ownerName',     'Owner Name *',       'text', 'e.g. Rajan Kumar'],
              ['businessName',  'Business Name *',    'text', 'e.g. Rajan Vegetables'],
              ['contactPhone',  'Contact Phone *',    'tel',  '10-digit mobile'],
              ['stallNumber',   'Stall Number',       'text', 'e.g. A-12'],
              ['marketSection', 'Market Section',     'text', 'e.g. Vegetables, Flowers'],
              ['contactEmail',  'Email (optional)',   'email',''],
              ['commissionRate','Commission Rate (%)', 'number','e.g. 10'],
              ['description',   'Description',        'text', 'Short note about seller'],
            ].map(([field, label, type, ph]) => (
              <div key={field}>
                <label className="block text-xs font-semibold text-gray-700 mb-1">{label}</label>
                <input
                  type={type}
                  value={createSellerForm[field]}
                  onChange={e => setCreateSellerForm(f => ({ ...f, [field]: e.target.value }))}
                  placeholder={ph}
                  className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-green-400"
                />
              </div>
            ))}
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Assign to Seller Admin (optional)</label>
              <select
                value={createSellerForm.assignedSellerAdminId}
                onChange={e => setCreateSellerForm(f => ({ ...f, assignedSellerAdminId: e.target.value }))}
                className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-green-400">
                <option value="">— None —</option>
                {approvedSaList.map(sa => (
                  <option key={sa._id} value={sa._id}>{sa.name} ({sa.businessName || sa.user?.email || 'SA'})</option>
                ))}
              </select>
              {approvedSaList.length === 0 && (
                <p className="text-xs text-gray-400 mt-1">No approved seller admins found.</p>
              )}
            </div>
            <div className="flex gap-2 pt-1">
              <button onClick={() => setShowCreateSeller(false)}
                className="flex-1 border border-gray-200 text-gray-600 font-bold py-2.5 rounded-xl text-sm hover:bg-gray-50">
                Cancel
              </button>
              <button onClick={submitCreateSeller} disabled={createSellerSaving}
                className="flex-1 bg-green-600 text-white font-bold py-2.5 rounded-xl text-sm hover:bg-green-700 disabled:opacity-50">
                {createSellerSaving ? 'Creating…' : '✓ Create Seller'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Create SellerAdmin modal ── */}
      {showSaCreate && (
        <div className="fixed inset-0 bg-black/50 z-[9995] flex items-end sm:items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-lg p-5 space-y-3 max-h-[90vh] overflow-y-auto">
            <h3 className="font-bold text-gray-800">Create Seller Admin</h3>
            <p className="text-xs text-gray-500">Seller Admins can create and manage sellers but cannot approve them.</p>

            {/* User search */}
            <div>
              <label className="text-xs text-gray-500 font-medium">Search Eptomart User * (email, phone or name)</label>
              <div className="relative mt-1">
                <input
                  type="text"
                  value={userQuery}
                  onChange={e => searchUsers(e.target.value)}
                  placeholder="Type email, phone or name..."
                  className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-green-400"
                />
                {userSearching && (
                  <div className="absolute right-3 top-3">
                    <div className="w-4 h-4 border-2 border-green-500 border-t-transparent rounded-full animate-spin" />
                  </div>
                )}
              </div>
              {/* Dropdown results */}
              {userResults.length > 0 && (
                <div className="mt-1 border border-gray-200 rounded-xl overflow-hidden shadow-lg">
                  {userResults.map(u => (
                    <button key={u._id} onClick={() => selectUser(u)}
                      className="w-full text-left px-3 py-2.5 hover:bg-green-50 border-b border-gray-100 last:border-0 transition">
                      <p className="text-sm font-semibold text-gray-800">{u.name}</p>
                      <p className="text-xs text-gray-400">{u.email || '—'} · {u.phone || '—'}</p>
                    </button>
                  ))}
                </div>
              )}
              {/* Selected user badge */}
              {selectedUser && (
                <div className="mt-2 flex items-center gap-2 bg-green-50 border border-green-200 rounded-xl px-3 py-2">
                  <span className="text-green-500 text-lg">✓</span>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold text-green-800 truncate">{selectedUser.name}</p>
                    <p className="text-xs text-green-600 truncate">{selectedUser.email || selectedUser.phone}</p>
                  </div>
                  <button onClick={() => { setSelectedUser(null); setUserQuery(''); setSaForm(f => ({ ...f, userId: '' })); }}
                    className="text-gray-400 hover:text-red-500 text-sm font-bold flex-shrink-0">✕</button>
                </div>
              )}
            </div>

            {/* Rest of form fields */}
            {[
              ['name',         'Full Name *',     'text'],
              ['businessName', 'Business Name',   'text'],
              ['contactPhone', 'Phone',           'tel'],
              ['contactEmail', 'Email',           'email'],
            ].map(([k, label, type]) => (
              <div key={k}>
                <label className="text-xs text-gray-500 font-medium">{label}</label>
                <input type={type} value={saForm[k]} onChange={e => setSaForm(f => ({ ...f, [k]: e.target.value }))}
                  className="w-full mt-1 border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-green-400" />
              </div>
            ))}

            <div className="flex gap-3 pt-1">
              <button onClick={() => { setShowSaCreate(false); setUserQuery(''); setUserResults([]); setSelectedUser(null); }}
                className="flex-1 border-2 border-gray-300 text-gray-600 font-bold py-2.5 rounded-xl">Cancel</button>
              <button onClick={createSellerAdmin} disabled={saCreating || !saForm.userId || !saForm.name}
                className="flex-1 bg-green-600 text-white font-bold py-2.5 rounded-xl hover:bg-green-700 disabled:opacity-60">
                {saCreating ? 'Creating...' : 'Create'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Edit Seller modal (SuperAdmin only) ── */}
      {editSeller && (
        <div className="fixed inset-0 bg-black/50 z-[9995] flex items-end sm:items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-lg p-5 space-y-3 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-bold text-gray-800">Edit Seller</h3>
                <p className="text-xs text-gray-500">{editSeller.businessName}</p>
              </div>
              <button onClick={() => setEditSeller(null)} className="text-gray-400 text-xl">✕</button>
            </div>

            {[
              ['ownerName',    'Owner Name',     'text'],
              ['businessName', 'Business Name',  'text'],
              ['stallNumber',  'Stall Number',   'text'],
              ['marketSection','Market Section', 'text'],
              ['description',  'Description',    'text'],
            ].map(([k, label, type]) => (
              <div key={k}>
                <label className="text-xs text-gray-500 font-medium">{label}</label>
                <input type={type} value={editForm[k]}
                  onChange={e => setEditForm(f => ({ ...f, [k]: e.target.value }))}
                  className="w-full mt-1 border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400" />
              </div>
            ))}

            {/* Contact fields — highlighted */}
            <div className="border border-blue-200 rounded-xl p-3 bg-blue-50/40 space-y-2">
              <p className="text-xs font-bold text-blue-700">📞 Contact Details</p>
              <div>
                <label className="text-xs text-gray-500 font-medium">Phone</label>
                <input type="tel" value={editForm.contactPhone}
                  onChange={e => setEditForm(f => ({ ...f, contactPhone: e.target.value }))}
                  className="w-full mt-1 border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400" />
              </div>
              <div>
                <label className="text-xs text-gray-500 font-medium">Email</label>
                <input type="email" value={editForm.contactEmail}
                  onChange={e => setEditForm(f => ({ ...f, contactEmail: e.target.value }))}
                  className="w-full mt-1 border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400" />
              </div>
            </div>

            {/* Sync to Eptomart account toggle — only shown if seller has a linked account */}
            {editSeller.user && (
              <label className="flex items-start gap-2 cursor-pointer p-3 bg-yellow-50 border border-yellow-200 rounded-xl">
                <input type="checkbox" checked={editForm.syncToAccount}
                  onChange={e => setEditForm(f => ({ ...f, syncToAccount: e.target.checked }))}
                  className="w-4 h-4 accent-blue-600 mt-0.5 flex-shrink-0" />
                <div>
                  <p className="text-sm font-semibold text-gray-700">Also update linked Eptomart account</p>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Syncs phone &amp; email to the seller's login account ({editSeller.user?.email || editSeller.user?.phone || 'linked account'}) so they can log in with the new details.
                  </p>
                </div>
              </label>
            )}

            <div className="flex gap-3 pt-1">
              <button onClick={() => setEditSeller(null)} className="flex-1 border-2 border-gray-300 text-gray-600 font-bold py-2.5 rounded-xl">Cancel</button>
              <button onClick={saveEditSeller} disabled={editSaving}
                className="flex-1 bg-blue-600 text-white font-bold py-2.5 rounded-xl hover:bg-blue-700 disabled:opacity-60">
                {editSaving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Unified Add / Edit Product modal ── */}
      {(showAddProduct && addProdSeller) || editProduct ? (
        <div className="fixed inset-0 bg-black/50 z-[9995] overflow-y-auto">
          <div className="min-h-screen flex items-end sm:items-center justify-center p-4">
            <div className="bg-white rounded-2xl w-full max-w-lg p-5 max-h-[92vh] overflow-y-auto">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="font-bold text-gray-800">
                    {editProduct ? 'Edit Product' : 'Add Product'}
                  </h3>
                  <p className="text-xs text-gray-500">
                    {editProduct
                      ? editProduct.seller?.businessName
                      : `For: ${addProdSeller?.businessName} · ${addProdSeller?.ownerName}`}
                  </p>
                </div>
                <button
                  onClick={() => editProduct ? setEditProduct(null) : setShowAddProduct(false)}
                  className="text-gray-400 text-xl font-bold">✕</button>
              </div>

              <KoyambeduVariantProductForm
                form={kbdProdForm}
                onChange={setKbdProdForm}
                categories={editProduct
                  ? (kbdCategories.length ? kbdCategories : [editProduct.category].filter(Boolean))
                  : kbdCategories}
              />

              <div className="flex gap-3 pt-4 mt-2 border-t border-gray-100">
                <button
                  onClick={() => editProduct ? setEditProduct(null) : setShowAddProduct(false)}
                  className="flex-1 border-2 border-gray-300 text-gray-600 font-bold py-2.5 rounded-xl">
                  Cancel
                </button>
                <button
                  onClick={editProduct ? saveEditProduct : submitAddProduct}
                  disabled={editProduct ? editProdSaving : addProdSaving}
                  className="flex-1 bg-green-600 text-white font-bold py-2.5 rounded-xl hover:bg-green-700 disabled:opacity-60">
                  {editProduct
                    ? (editProdSaving ? 'Saving…' : 'Save Changes')
                    : (addProdSaving  ? 'Adding…'  : 'Add Product')}
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* ── Review SA Edit modal (SuperAdmin only) ── */}
      {reviewEditSeller && reviewEditSeller.pendingEdit && (
        <div className="fixed inset-0 bg-black/50 z-[9996] flex items-end sm:items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-lg p-5 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-bold text-gray-800">Review Proposed Edit</h3>
                <p className="text-xs text-gray-500">{reviewEditSeller.businessName} · submitted {new Date(reviewEditSeller.pendingEdit.submittedAt).toLocaleDateString('en-IN')}</p>
              </div>
              <button onClick={() => setReviewEditSeller(null)} className="text-gray-400 text-xl">✕</button>
            </div>

            <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
              ⚠️ Approving will immediately apply these changes to the live seller profile. Rejecting will discard them.
            </p>

            {/* Diff view */}
            <div className="space-y-2">
              {[
                ['Owner Name',     'ownerName'],
                ['Business Name',  'businessName'],
                ['Stall Number',   'stallNumber'],
                ['Market Section', 'marketSection'],
                ['Description',    'description'],
              ].map(([label, key]) => {
                const current  = reviewEditSeller[key] || '—';
                const proposed = reviewEditSeller.pendingEdit[key];
                if (proposed === undefined) return null;
                const changed = proposed !== current;
                return (
                  <div key={key} className={`rounded-xl px-3 py-2.5 border ${changed ? 'bg-yellow-50 border-yellow-200' : 'bg-gray-50 border-gray-100'}`}>
                    <p className="text-[10px] font-bold text-gray-500 uppercase tracking-wide">{label}</p>
                    <div className="flex items-center gap-2 mt-1">
                      {changed ? (
                        <>
                          <span className="text-xs text-red-500 line-through">{current}</span>
                          <span className="text-gray-400">→</span>
                          <span className="text-xs font-semibold text-green-700">{proposed || '—'}</span>
                        </>
                      ) : (
                        <span className="text-xs text-gray-600">{current} <span className="text-gray-400">(no change)</span></span>
                      )}
                    </div>
                  </div>
                );
              })}

              {/* Contact fields */}
              {reviewEditSeller.pendingEdit.contact && [
                ['Phone',     'contact.phone',    'phone'],
                ['Email',     'contact.email',    'email'],
                ['Alt Phone', 'contact.altPhone', 'altPhone'],
              ].map(([label, _, key]) => {
                const current  = reviewEditSeller.contact?.[key] || '—';
                const proposed = reviewEditSeller.pendingEdit.contact?.[key];
                if (proposed === undefined) return null;
                const changed = proposed !== current;
                return (
                  <div key={key} className={`rounded-xl px-3 py-2.5 border ${changed ? 'bg-blue-50 border-blue-200' : 'bg-gray-50 border-gray-100'}`}>
                    <p className="text-[10px] font-bold text-blue-500 uppercase tracking-wide">{label} (contact)</p>
                    <div className="flex items-center gap-2 mt-1">
                      {changed ? (
                        <>
                          <span className="text-xs text-red-500 line-through">{current}</span>
                          <span className="text-gray-400">→</span>
                          <span className="text-xs font-semibold text-blue-700">{proposed || '—'}</span>
                        </>
                      ) : (
                        <span className="text-xs text-gray-600">{current} <span className="text-gray-400">(no change)</span></span>
                      )}
                    </div>
                  </div>
                );
              })}

              {reviewEditSeller.user && reviewEditSeller.pendingEdit.contact && (
                reviewEditSeller.pendingEdit.contact.phone || reviewEditSeller.pendingEdit.contact.email
              ) && (
                <p className="text-[10px] text-blue-500 px-1">
                  ℹ️ Phone/email changes will also sync to the seller's Eptomart login account.
                </p>
              )}
            </div>

            <div className="flex gap-3 pt-1">
              <button onClick={() => setReviewEditSeller(null)} className="flex-1 border-2 border-gray-300 text-gray-600 font-bold py-2.5 rounded-xl">Cancel</button>
              <button onClick={() => reviewSellerEdit(false)} disabled={reviewEditSaving}
                className="flex-1 bg-red-500 text-white font-bold py-2.5 rounded-xl hover:bg-red-600 disabled:opacity-60">
                {reviewEditSaving ? '...' : '✕ Reject'}
              </button>
              <button onClick={() => reviewSellerEdit(true)} disabled={reviewEditSaving}
                className="flex-1 bg-green-600 text-white font-bold py-2.5 rounded-xl hover:bg-green-700 disabled:opacity-60">
                {reviewEditSaving ? '...' : '✓ Approve'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════
          ✅ PRODUCT APPROVALS TAB
      ══════════════════════════════════════════════ */}
      {tab === 'product-approvals' && !loading && (
        <div className="space-y-6 pb-6">
          {/* ── New products pending approval ── */}
          <div>
            <h2 className="font-bold text-gray-800 mb-3">New Products Awaiting Approval ({pendingNewProducts.length})</h2>
            {pendingNewProducts.length === 0 ? (
              <div className="bg-white rounded-2xl border border-gray-200 p-6 text-center text-gray-400 text-sm">No new products pending</div>
            ) : (
              <div className="space-y-3">
                {pendingNewProducts.map(p => (
                  <div key={p._id} className="bg-white rounded-2xl border border-yellow-200 p-4 shadow-sm">
                    <div className="flex gap-3 items-start">
                      {p.images?.[0] && <img src={imgThumb(p.images[0].url)} alt="" className="w-14 h-14 rounded-xl object-cover border border-gray-100 shrink-0" />}
                      <div className="flex-1 min-w-0">
                        <p className="font-bold text-gray-800">{p.name}</p>
                        {p.nameTamil && <p className="text-xs text-gray-400">{p.nameTamil}</p>}
                        <p className="text-xs text-gray-500 mt-0.5">{p.seller?.businessName} · {p.category?.icon} {p.category?.name}</p>
                        {p.variants?.length > 0 ? (
                          <div className="flex flex-wrap gap-1 mt-1">
                            {p.variants.map((v, i) => (
                              <span key={i} className="text-[10px] bg-green-50 text-green-700 px-2 py-0.5 rounded-full font-medium">
                                {v.fromQty}{v.toQty ? `–${v.toQty}` : '+'} {p.unit} → ₹{v.finalPrice}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <p className="text-green-700 font-bold text-sm mt-1">₹{p.currentPrice}/{p.unit}</p>
                        )}
                        {/* Commission % breakdown */}
                        <div className="flex flex-wrap gap-1.5 mt-1.5">
                          {[
                            ['Procurement', p.procurementPct],
                            ['SA Comm', p.sellerCommissionPct],
                            ['Eptomart', p.eptomartCommissionPct],
                          ].map(([label, val]) => (
                            <span key={label} className="text-[10px] px-2 py-0.5 rounded-full font-semibold"
                              style={{ background: '#f0fdf4', color: '#15803d', border: '1px solid #bbf7d0' }}>
                              {label}: {val != null ? `${val}%` : '0%'}
                            </span>
                          ))}
                        </div>
                        <p className="text-[10px] text-gray-400 mt-1">Submitted {new Date(p.createdAt).toLocaleDateString('en-IN')}</p>
                      </div>
                    </div>
                    <div className="flex gap-2 mt-3">
                      <button
                        disabled={prodApprovalSaving === p._id}
                        onClick={async () => {
                          setProdApprovalSaving(p._id);
                          try {
                            await api.post(`/koyambedu/admin/products/${p._id}/reject`, { note: 'Rejected by admin' });
                            toast.success('Product rejected');
                            loadTab('product-approvals');
                          } catch { toast.error('Failed'); }
                          finally { setProdApprovalSaving(null); }
                        }}
                        className="flex-1 border-2 border-red-200 text-red-600 font-bold py-2 rounded-xl text-sm hover:bg-red-50 disabled:opacity-50">
                        ✕ Reject
                      </button>
                      <button
                        onClick={() => openEditProduct(p)}
                        className="flex-1 border-2 border-blue-200 text-blue-700 font-bold py-2 rounded-xl text-sm hover:bg-blue-50">
                        ✏ Edit
                      </button>
                      <button
                        disabled={prodApprovalSaving === p._id}
                        onClick={async () => {
                          setProdApprovalSaving(p._id);
                          try {
                            await api.post(`/koyambedu/admin/products/${p._id}/approve`);
                            toast.success('Product approved — now visible to customers');
                            loadTab('product-approvals');
                          } catch { toast.error('Failed'); }
                          finally { setProdApprovalSaving(null); }
                        }}
                        className="flex-1 bg-green-600 text-white font-bold py-2 rounded-xl text-sm hover:bg-green-700 disabled:opacity-50">
                        ✓ Approve
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* ── Product edits pending approval ── */}
          <div>
            <h2 className="font-bold text-gray-800 mb-3">Pending Product Edits ({pendingEditProducts.length})</h2>
            {pendingEditProducts.length === 0 ? (
              <div className="bg-white rounded-2xl border border-gray-200 p-6 text-center text-gray-400 text-sm">No pending edits</div>
            ) : (
              <div className="space-y-3">
                {pendingEditProducts.map(p => {
                  const edit = p.pendingEdit || {};
                  const changedKeys = Object.keys(edit).filter(k => k !== 'variants');
                  return (
                    <div key={p._id} className="bg-white rounded-2xl border border-orange-200 p-4 shadow-sm">
                      <div className="flex gap-3 items-start mb-3">
                        {p.images?.[0] && <img src={imgThumb(p.images[0].url)} alt="" className="w-12 h-12 rounded-xl object-cover border border-gray-100 shrink-0" />}
                        <div className="flex-1">
                          <p className="font-bold text-gray-800">{p.name}</p>
                          <p className="text-xs text-gray-500">{p.seller?.businessName} · {p.category?.icon} {p.category?.name}</p>
                          <p className="text-[10px] text-orange-600 font-semibold mt-0.5">
                            Edit by {p.pendingEditBy?.name || 'SA'} · {p.pendingEditAt ? new Date(p.pendingEditAt).toLocaleDateString('en-IN') : ''}
                          </p>
                        </div>
                      </div>
                      {/* Show what changed */}
                      <div className="bg-orange-50 rounded-xl p-3 text-xs space-y-1 mb-3">
                        <p className="font-bold text-orange-800 mb-1">Proposed changes:</p>
                        {changedKeys.filter(k => k !== 'grades' && k !== 'gradesEnabled').map(k => (
                          <p key={k} className="text-gray-700">
                            <span className="font-semibold text-orange-700">{k}:</span>{' '}
                            <span className="line-through text-gray-400">{JSON.stringify(p[k])?.slice(0,40)}</span>
                            {' → '}
                            <span className="text-green-700">{JSON.stringify(edit[k])?.slice(0,40)}</span>
                          </p>
                        ))}
                        {edit.variants && (
                          <p className="text-gray-700">
                            <span className="font-semibold text-orange-700">variants:</span>{' '}
                            {edit.variants.map((v,i) => `${v.fromQty}${v.toQty?`–${v.toQty}`:'+'} ${p.unit} @ ₹${v.basePrice}`).join(', ')}
                          </p>
                        )}
                        {edit.gradesEnabled !== undefined && (
                          <p className="text-gray-700">
                            <span className="font-semibold text-orange-700">gradesEnabled:</span>{' '}
                            {String(p.gradesEnabled)} → <span className="text-green-700">{String(edit.gradesEnabled)}</span>
                          </p>
                        )}
                        {edit.grades && (
                          <p className="text-gray-700">
                            <span className="font-semibold text-orange-700">grades:</span>{' '}
                            <span className="text-green-700">{edit.grades.filter(g=>g.isActive).map(g => g.gradeName || g.gradeKey).join(', ')} updated</span>
                          </p>
                        )}
                      </div>
                      <div className="flex gap-2">
                        <button
                          disabled={prodApprovalSaving === p._id}
                          onClick={async () => {
                            setProdApprovalSaving(p._id);
                            try {
                              await api.post(`/koyambedu/admin/products/${p._id}/reject-edit`);
                              toast.success('Edit rejected — original product unchanged');
                              loadTab('product-approvals');
                            } catch { toast.error('Failed'); }
                            finally { setProdApprovalSaving(null); }
                          }}
                          className="flex-1 border-2 border-red-200 text-red-600 font-bold py-2 rounded-xl text-sm hover:bg-red-50 disabled:opacity-50">
                          ✕ Discard Edit
                        </button>
                        <a href={`/koyambedu/product/${p._id}`} target="_blank" rel="noopener noreferrer"
                          className="flex items-center justify-center border-2 border-purple-200 text-purple-600 font-bold px-3 rounded-xl text-sm hover:bg-purple-50">
                          👁
                        </a>
                        <button
                          disabled={prodApprovalSaving === p._id}
                          onClick={async () => {
                            setProdApprovalSaving(p._id);
                            try {
                              await api.post(`/koyambedu/admin/products/${p._id}/approve-edit`);
                              toast.success('Edit approved — product updated');
                              loadTab('product-approvals');
                            } catch { toast.error('Failed'); }
                            finally { setProdApprovalSaving(null); }
                          }}
                          className="flex-1 bg-green-600 text-white font-bold py-2 rounded-xl text-sm hover:bg-green-700 disabled:opacity-50">
                          ✓ Apply Edit
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── DANGER ZONE TAB ── */}
      {tab === 'danger' && <DangerZone />}

      {/* ══════════════════════════════════════════════
          🛒 USERS CART TAB — SuperAdmin only
          Shows customers' in-progress carts (items added, order not placed).
      ══════════════════════════════════════════════ */}
      {tab === 'users-cart' && (
        !isSuperAdmin ? (
          <div className="bg-white rounded-2xl border border-gray-200 p-6 text-center">
            <p className="text-orange-600 font-semibold text-sm">⚠️ Viewing customer carts requires SuperAdmin access.</p>
          </div>
        ) : (
          <UserActivityPanel cartsView={(
          <div className="space-y-3 pb-6">
            <div className="bg-white rounded-2xl border border-gray-200 p-3">
              <input
                type="text" value={usersCartSearch}
                onChange={e => setUsersCartSearch(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && loadTab('users-cart')}
                placeholder="Search by customer name / phone / email…"
                className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-green-500"
              />
              <button onClick={() => loadTab('users-cart')}
                className="mt-2 w-full bg-green-600 text-white font-bold text-xs py-2 rounded-xl active:scale-95 transition">
                🔍 Search
              </button>
            </div>

            <p className="text-xs text-gray-400 px-1">{usersCarts.length} customer{usersCarts.length !== 1 ? 's' : ''} with items in cart</p>

            {!loading && usersCarts.map(c => (
              <div key={c._id} className="bg-white rounded-2xl border border-gray-200 p-3">
                <div className="flex items-start justify-between mb-2">
                  <div>
                    <p className="font-bold text-gray-800 text-sm">{c.customerName}</p>
                    <p className="text-xs text-gray-500">📞 {c.phone} {c.email && c.email !== '—' ? `· ✉️ ${c.email}` : ''}</p>
                    <p className="text-[10px] text-gray-400 mt-0.5">Updated {new Date(c.updatedAt).toLocaleString('en-IN')}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-black text-green-700 text-sm">₹{c.cartValue?.toFixed(0)}</p>
                    <p className="text-[10px] text-gray-400">{c.itemCount} item{c.itemCount !== 1 ? 's' : ''}</p>
                    {c.userId && <div className="mt-1 flex gap-1.5 flex-wrap"><ImportListButton id={c.userId} name={c.customerName} compact /><ViewAsButton id={c.userId} name={c.customerName} phone={c.phone} compact /></div>}
                  </div>
                </div>
                <div className="border-t border-gray-100 pt-2 space-y-1">
                  {c.items.map((it, ii) => (
                    <div key={ii} className="flex justify-between text-xs">
                      <span className="text-gray-700">{it.name}{it.gradeName ? ` (${it.gradeName})` : ''} × {it.quantity}{it.unit} <span className="text-gray-400">({it.deliveryType})</span></span>
                      <span className="text-gray-500">₹{((it.unitPrice || 0) * (it.quantity || 0)).toFixed(0)}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
            {!loading && usersCarts.length === 0 && (
              <p className="text-center text-gray-400 py-8">No customers currently have items in their cart</p>
            )}
          </div>
          )} />
        )
      )}

      {/* ══════════════════════════════════════════════
          📊 REPORTS TAB
      ══════════════════════════════════════════════ */}
      {tab === 'reports' && (
        <div className="space-y-4 pb-6">
          {/* Report type selector */}
          <div className="bg-white rounded-2xl border border-gray-200 p-4">
            <p className="text-xs font-bold text-gray-500 uppercase mb-3">Report Type</p>
            <div className="grid grid-cols-1 gap-2">
              {[
                ['order-report',           '📋 Order Report',            'Delivery date wise — orders grouped by Seller Admin'],
                ['product-consolidation',  '📦 Product Consolidation',   'Products & quantities to procure for a date — optionally one slot'],
                ['cashflow',               '💰 Cash Flow Report',        'Revenue, procurement, commissions, delivery expenses'],
                ['custom',                 '📈 Custom Report',           'Any date range · exclude customers · pick categories or items · Excel / PDF / text'],
                ['destination',            '📍 Area Wise Report',        'Orders grouped by delivery area / pincode'],
              ].map(([val, label, desc]) => (
                <button key={val} onClick={() => { setRptType(val); setRptData(null); }}
                  className={`text-left p-3 rounded-xl border-2 transition ${rptType === val ? 'border-green-500 bg-green-50' : 'border-gray-200 bg-white'}`}>
                  <p className={`font-bold text-sm ${rptType === val ? 'text-green-700' : 'text-gray-700'}`}>{label}</p>
                  <p className="text-xs text-gray-400 mt-0.5">{desc}</p>
                </button>
              ))}
            </div>
          </div>

          {/* Filters */}
          <div style={rptType === 'custom' ? { display: 'none' } : undefined} className="bg-white rounded-2xl border border-gray-200 p-4 space-y-3">
            <p className="text-xs font-bold text-gray-500 uppercase">Filters</p>
            <div>
              <label className="text-xs font-semibold text-gray-600 mb-1 block">Delivery Date *</label>
              <input type="date" value={rptDate} onChange={e => setRptDate(e.target.value)}
                className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-green-500" />
            </div>
            <div>
              <label className="text-xs font-semibold text-gray-600 mb-1 block">
                Delivery Slot (optional)
              </label>
              <select value={rptSlot} onChange={e => setRptSlot(e.target.value)}
                className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-green-500">
                <option value="">All slots</option>
                {DELIVERY_SLOTS.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-gray-600 mb-1 block">Seller Admin (optional)</label>
              <select value={rptSa} onChange={e => setRptSa(e.target.value)}
                className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-green-500">
                <option value="">All Seller Admins</option>
                {saAdminList.map(sa => <option key={sa._id} value={sa._id}>{sa.businessName || sa.name}</option>)}
              </select>
            </div>
            <button onClick={fetchReport} disabled={rptLoading}
              className="w-full bg-green-600 text-white font-bold py-2.5 rounded-xl disabled:opacity-50 transition active:scale-95">
              {rptLoading ? 'Generating…' : '▶ Generate Report'}
            </button>
          </div>

          {rptType === 'custom' && <CustomReportTab />}
          {/* Results */}
          {rptData && rptType !== 'custom' && (
            <div className="bg-white rounded-2xl border border-gray-200 p-4">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <p className="font-bold text-green-700 text-sm">
                    {rptType === 'order-report' ? '📋 Order Report' : rptType === 'product-consolidation' ? '📦 Product Consolidation' : rptType === 'destination' ? '📍 Area Wise Report' : '💰 Cash Flow'}
                  </p>
                  <p className="text-xs text-gray-400">{rptDate}{rptSlot ? ' · ' + rptSlot : ''}</p>
                </div>
                <button onClick={shareReport}
                  className="flex items-center gap-1.5 bg-green-600 text-white text-xs font-bold px-3 py-2 rounded-xl active:scale-95 transition">
                  📤 Share / Print
                </button>
              </div>

              {/* ORDER REPORT */}
              {rptType === 'order-report' && (
                <div className="space-y-4">
                  {(rptData.report || []).map((group, gi) => (
                    <div key={gi}>
                      <div className="flex items-center gap-2 mb-2 px-2 py-1.5 rounded-lg" style={{ background: '#f0fdf4', border: '1px solid #d1fae5' }}>
                        <span className="font-bold text-green-800 text-sm">📦 {group.sa?.businessName || group.sa?.name || 'Unknown SA'}</span>
                        <span className="text-xs text-green-600 ml-auto">{group.orders?.length} orders</span>
                      </div>
                      <div className="space-y-2">
                        {(group.orders || []).map((o, oi) => (
                          <div key={oi} className="border border-gray-100 rounded-xl overflow-hidden">
                            <div className="px-3 py-2 bg-gray-50 flex justify-between items-center">
                              <div>
                                <p className="text-xs font-bold text-gray-800">{o.orderId}</p>
                                <p className="text-[10px] text-gray-500">{o.deliveryDate ? new Date(o.deliveryDate).toLocaleDateString('en-IN', {day:'numeric',month:'short'}) : '-'} · {o.deliverySlot || '-'}</p>
                                <p className="text-[10px] text-gray-500">{o.shippingAddress?.addressLine1 || ''}, {o.shippingAddress?.city || ''} {o.shippingAddress?.pincode || ''}</p>
                              </div>
                              <p className="text-sm font-bold text-green-700">₹{o.saSubtotal?.toFixed(0)}</p>
                            </div>
                            {(o.items || []).map((it, ii) => (
                              <div key={ii} className="px-3 py-1.5 flex justify-between border-t border-gray-50 text-xs">
                                <span className="text-gray-700">{it.name}{it.gradeKey ? ` - ${it.gradeName || it.gradeKey}` : ''} × {it.quantity}{it.unit}</span>
                                <span className="text-gray-500">₹{it.orderedPrice} → ₹{it.lineTotal?.toFixed(0)}</span>
                              </div>
                            ))}
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                  {(!rptData.report || rptData.report.length === 0) && <p className="text-center text-gray-400 py-4">No orders found for the selected filters</p>}
                </div>
              )}

              {/* PRODUCT CONSOLIDATION */}
              {rptType === 'product-consolidation' && (
                <div>
                  <div className="flex gap-4 mb-3 text-sm">
                    <div className="bg-green-50 rounded-xl px-3 py-2 flex-1 text-center">
                      <p className="text-xs text-gray-500">SA</p>
                      <p className="font-bold text-green-700 text-xs truncate">{typeof rptData.sellerAdmin === 'string' ? rptData.sellerAdmin : (rptData.sellerAdmin?.businessName || rptData.sellerAdmin?.name || 'All')}</p>
                    </div>
                    <div className="bg-blue-50 rounded-xl px-3 py-2 flex-1 text-center">
                      <p className="text-xs text-gray-500">Orders</p>
                      <p className="font-bold text-blue-700">{rptData.orderCount}</p>
                    </div>
                    <div className="bg-purple-50 rounded-xl px-3 py-2 flex-1 text-center">
                      <p className="text-xs text-gray-500">Products</p>
                      <p className="font-bold text-purple-700">{rptData.products?.length}</p>
                    </div>
                  </div>
                  <div className="space-y-2">
                    {(rptData.products || []).map((p, pi) => (
                      <div key={pi} className="flex items-center justify-between border border-gray-100 rounded-xl px-3 py-2.5">
                        <div>
                          <p className="text-sm font-bold text-gray-800">{p.name}</p>
                          <p className="text-xs text-gray-400">{p.orderCount} orders · ₹{p.totalValue?.toFixed(0)} value</p>
                        </div>
                        <div className="text-right">
                          <p className="text-base font-black text-green-700">{p.totalQty.toFixed(2)}</p>
                          <p className="text-xs text-gray-500">{p.unit}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* CASH FLOW */}
              {rptType === 'cashflow' && (() => {
                const s = rptData.summary || {};
                return (
                  <div className="space-y-4">
                    {/* Summary cards */}
                    <div className="grid grid-cols-2 gap-2">
                      {[
                        ['Amount Received',    `₹${s.totalReceived?.toFixed(0)}`,          '#f0fdf4','var(--brand-2,#16a34a)'],
                        ['Procurement to SA',  `₹${s.totalProcurement?.toFixed(0)}`,        '#eff6ff','#2563eb'],
                        ['SA Commission',      `₹${s.totalSaCommission?.toFixed(0)}`,       '#faf5ff','#9333ea'],
                        ['Eptomart Comm.',     `₹${s.totalEptomartCommission?.toFixed(0)}`, '#fff7ed','#ea580c'],
                        ['Delivery Collected', `₹${s.totalDeliveryCollected?.toFixed(0)}`,  '#f0fdf4','#059669'],
                        ['Actual Delivery',    `₹${s.totalActualDelivery?.toFixed(0)}`,     '#fef2f2','#dc2626'],
                        ['Misc Expenses',      `₹${s.totalMiscExpenses?.toFixed(0)}`,       '#fef9c3','#ca8a04'],
                        ['Eptomart Net',       `₹${s.eptomartNetProfit?.toFixed(0)}`,       '#f0fdf4','#14532d'],
                      ].map(([label, value, bg, color]) => (
                        <div key={label} className="rounded-xl p-3 text-center" style={{ background: bg }}>
                          <p className="text-[10px] text-gray-500">{label}</p>
                          <p className="font-black text-sm" style={{ color }}>{value}</p>
                        </div>
                      ))}
                    </div>

                    {/* Per SA */}
                    <div>
                      <p className="text-xs font-bold text-gray-500 uppercase mb-2">Per Seller Admin</p>
                      <div className="space-y-2">
                        {(rptData.saSummary || []).map((sa, si) => (
                          <div key={si} className="border border-gray-100 rounded-xl p-3">
                            <p className="font-bold text-green-700 text-sm mb-2">{sa.sa?.businessName || sa.sa?.name}</p>
                            <div className="grid grid-cols-3 gap-1 text-center text-[10px]">
                              <div className="bg-blue-50 rounded-lg p-1.5"><p className="text-gray-500">Procurement</p><p className="font-bold text-blue-700">₹{sa.procurementCost?.toFixed(0)}</p></div>
                              <div className="bg-purple-50 rounded-lg p-1.5"><p className="text-gray-500">SA Comm.</p><p className="font-bold text-purple-700">₹{sa.saCommission?.toFixed(0)}</p></div>
                              <div className="bg-green-50 rounded-lg p-1.5"><p className="text-gray-500">Total to SA</p><p className="font-bold text-green-700">₹{sa.totalToSA?.toFixed(0)}</p></div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Delivery expense per order */}
                    <div>
                      <p className="text-xs font-bold text-gray-500 uppercase mb-2">Delivery Expense per Order</p>
                      <div className="space-y-1.5">
                        {(rptData.deliveryExpenses || []).map((d, di) => (
                          <div key={di} className="border border-gray-100 rounded-xl px-3 py-2 flex items-center justify-between">
                            <div>
                              <p className="text-xs font-bold text-gray-700">{d.orderId}</p>
                              <p className="text-[10px] text-gray-400">{d.deliverySlot || 'No slot'}</p>
                            </div>
                            <div className="text-right text-[10px] space-y-0.5">
                              <p className="text-gray-500">Charged: <strong>₹{d.deliveryCharge?.toFixed(0)}</strong></p>
                              <p className="text-gray-500">Actual: <strong className="text-red-600">₹{d.actualDeliveryCost?.toFixed(0)}</strong></p>
                              <p className={`font-bold ${d.netDeliveryProfit >= 0 ? 'text-green-600' : 'text-red-600'}`}>Net: ₹{d.netDeliveryProfit?.toFixed(0)}</p>
                            </div>
                          </div>
                        ))}
                        {(!rptData.deliveryExpenses || rptData.deliveryExpenses.length === 0) && (
                          <p className="text-xs text-gray-400 text-center py-3">No delivery cost data. Enter costs from the Orders tab.</p>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* AREA WISE (DESTINATION) REPORT */}
              {rptType === 'destination' && (
                <div className="space-y-4">
                  {(rptData.grouped || []).map((g, gi) => (
                    <div key={gi}>
                      <div className="flex items-center gap-2 mb-2 px-2 py-1.5 rounded-lg" style={{ background: '#eff6ff', border: '1px solid #bfdbfe' }}>
                        <span className="font-bold text-blue-800 text-sm">📍 {g.area} — {g.pincode}</span>
                        <span className="text-xs text-blue-600 ml-auto">{g.orders?.length} orders</span>
                      </div>
                      <div className="space-y-2">
                        {(g.orders || []).map((o, oi) => (
                          <div key={oi} className="border border-gray-100 rounded-xl overflow-hidden">
                            <div className="px-3 py-2 bg-gray-50 flex justify-between items-center">
                              <div>
                                <p className="text-xs font-bold text-gray-800">{o.orderId} · {o.buyerName || '—'}</p>
                                <p className="text-[10px] text-gray-500">📞 {o.phone || '—'} · {o.deliverySlot || '-'}</p>
                                <p className="text-[10px] text-gray-500">{o.address}</p>
                              </div>
                              <p className="text-sm font-bold text-green-700">₹{o.amount?.toFixed(0)}</p>
                            </div>
                            <div className="px-3 py-1.5 border-t border-gray-50 text-xs text-gray-600">{o.items}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                  {(!rptData.grouped || rptData.grouped.length === 0) && <p className="text-center text-gray-400 py-4">No orders found for the selected date</p>}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ══════════════════════════════════════════════
          📦 PROCUREMENT TAB — confirmed orders only.
          Two views: internal Checklist (purchased + notes) and
          Share with Supplier (item + qty only, no price/customer data).
      ══════════════════════════════════════════════ */}
      {tab === 'procurement' && (
        <div className="space-y-4 pb-6">
          {isSuperAdmin && <ProcurementManagersPanel />}
          {isSuperAdmin && (
            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-amber-800">One-time fix: old orders showing under the wrong date?</p>
                <p className="text-[11px] text-amber-700 mt-0.5">Orders placed before the delivery-date fix may still be grouped by their order date. Run this once to correct them — safe to run more than once.</p>
              </div>
              <button
                disabled={procFixing}
                onClick={async () => {
                  if (!window.confirm('Recompute procurement dates for all existing orders based on their delivery date? This is safe and can be run more than once.')) return;
                  setProcFixing(true);
                  try {
                    const { data } = await api.post('/koyambedu/admin/fix-cutoff-cycle');
                    toast.success(data.message || `Fixed ${data.fixed} orders`);
                    fetchProcurement();
                  } catch (err) { toast.error(err?.response?.data?.message || 'Fix failed'); }
                  finally { setProcFixing(false); }
                }}
                className="shrink-0 bg-amber-600 text-white font-bold text-xs px-3 py-2 rounded-xl disabled:opacity-50 active:scale-95 transition whitespace-nowrap">
                {procFixing ? 'Fixing…' : '🔧 Fix Dates'}
              </button>
            </div>
          )}
          <div className="bg-white rounded-2xl border border-gray-200 p-4 space-y-3">
            <div className="flex items-center gap-2">
              <input type="date" value={procDate} onChange={e => setProcDate(e.target.value)}
                className="flex-1 border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-green-500" />
              <button onClick={fetchProcurement} disabled={procLoading}
                className="bg-green-600 text-white font-bold text-sm px-4 py-2 rounded-xl disabled:opacity-50 active:scale-95 transition">
                {procLoading ? '...' : '▶ Load'}
              </button>
            </div>
            <div className="flex gap-2">
              <button onClick={() => setProcView('checklist')}
                className={`flex-1 text-xs font-bold py-2 rounded-xl border-2 transition ${procView === 'checklist' ? 'border-green-500 bg-green-50 text-green-700' : 'border-gray-200 text-gray-500'}`}>
                📋 Checklist
              </button>
              <button onClick={() => setProcView('share')}
                className={`flex-1 text-xs font-bold py-2 rounded-xl border-2 transition ${procView === 'share' ? 'border-purple-500 bg-purple-50 text-purple-700' : 'border-gray-200 text-gray-500'}`}>
                📤 Share with Supplier
              </button>
            </div>
          </div>

          {procData && (
            <>
              <div className="flex gap-3 text-sm">
                <div className="bg-green-50 rounded-xl px-3 py-2 flex-1 text-center">
                  <p className="text-xs text-gray-500">Confirmed Orders</p>
                  <p className="font-bold text-green-700">{procData.orderCount}</p>
                </div>
                <div className="bg-blue-50 rounded-xl px-3 py-2 flex-1 text-center">
                  <p className="text-xs text-gray-500">Purchased</p>
                  <p className="font-bold text-blue-700">{procData.purchasedCount} / {procData.totalCount}</p>
                </div>
              </div>

              {/* ── CHECKLIST VIEW (internal) ── */}
              {procView === 'checklist' && (
                <div className="space-y-3">
                  <p className="text-[11px] text-gray-400 px-1">Only orders confirmed by SuperAdmin are counted here. Check off each item once it's been physically purchased and leave an internal note if needed.</p>
                  <div className="bg-white rounded-2xl border border-gray-200 p-3">
                    <p className="text-xs font-semibold text-gray-600 mb-1.5">Show against each item</p>
                    <div className="flex flex-wrap gap-1.5">
                      {[['none', 'Nothing'], ['orderId', 'Order #'], ['name', 'Customer'], ['name_area', 'Customer + Area'], ['all', 'Order # + Customer + Area']].map(([k, label]) => (
                        <button key={k} type="button" onClick={() => setProcChecklistMode(k)}
                          className={`text-[11px] font-bold px-2.5 py-1.5 rounded-lg border ${procChecklistMode === k ? 'bg-green-600 border-green-600 text-white' : 'bg-white border-gray-200 text-gray-600'}`}>
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                  {groupProcByCategory(procData.products).map((g, gi) => (
                    <div key={gi} className="bg-white rounded-2xl border border-gray-200 p-4">
                      <p className="text-xs font-bold text-gray-500 uppercase mb-2">{g.icon} {g.category}</p>
                      <div className="space-y-2">
                        {g.items.map((p, pi) => (
                          <div key={pi} className={`border rounded-xl px-3 py-2.5 ${p.purchased ? 'border-green-200 bg-green-50' : 'border-gray-100'}`}>
                            <div className="flex items-start gap-3">
                              <button
                                onClick={() => toggleProcurementPurchased(p)}
                                disabled={procSaving[p.productKey]}
                                className={`shrink-0 w-6 h-6 rounded-lg border-2 flex items-center justify-center mt-0.5 transition ${p.purchased ? 'bg-green-600 border-green-600 text-white' : 'border-gray-300 text-transparent'}`}>
                                ✓
                              </button>
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center justify-between gap-2">
                                  <p className="text-sm font-bold text-gray-800">{p.productName}{p.gradeName ? ` (${p.gradeName})` : ''}</p>
                                  <div className="text-right shrink-0">
                                    <p className="text-base font-black text-green-700">{p.totalQty.toFixed(2)} <span className="text-xs font-normal text-gray-500">{p.unit}</span></p>
                                  </div>
                                </div>
                                <p className="text-xs text-gray-400">{p.orderCount} orders · ₹{p.totalValue?.toFixed(0)} value{p.purchasedByName ? ` · marked by ${p.purchasedByName}` : ''}</p>
                                {p.fromCombo > 0 && (
                                  <p className="text-[10px] text-purple-600 font-semibold mt-0.5">🧺 includes {p.fromCombo.toFixed(2)} {p.unit} for combos</p>
                                )}
                                {procChecklistMode !== 'none' && (p.orders || []).length > 0 && (
                                  <div className="mt-1 flex flex-wrap gap-1">
                                    {p.orders.map((o, oi) => (
                                      <span key={oi} className="text-[10px] font-semibold px-2 py-0.5 rounded-md" style={procColor(o)}>
                                        {procLabel(o, {}, procChecklistMode)} · {o.quantity.toFixed(2)} {p.unit}
                                      </span>
                                    ))}
                                  </div>
                                )}
                                <textarea
                                  value={procCommentDrafts[p.productKey] ?? p.comment ?? ''}
                                  onChange={e => setProcCommentDrafts(d => ({ ...d, [p.productKey]: e.target.value }))}
                                  onBlur={() => saveProcurementComment(p)}
                                  placeholder="Internal note (e.g. sourced from a different seller, quality issue)…"
                                  rows={1}
                                  className="w-full mt-1.5 text-xs border border-gray-200 rounded-lg px-2 py-1.5 focus:outline-none focus:border-green-500 resize-none"
                                />
                                {p.commentByName && p.comment && (
                                  <p className="text-[10px] text-gray-400 mt-0.5">Last noted by {p.commentByName}{p.commentAt ? ` · ${new Date(p.commentAt).toLocaleString('en-IN')}` : ''}</p>
                                )}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                  {(!procData.products || procData.products.length === 0) && <p className="text-center text-gray-400 py-4">No confirmed orders found for the selected date</p>}
                </div>
              )}

              {/* ── SHARE WITH SUPPLIER VIEW (external — no price, no customer data) ── */}
              {procView === 'share' && (
                <div className="space-y-3">
                  <div className={`rounded-2xl p-3 text-xs ${procData.shareStatus?.shared ? 'bg-amber-50 border border-amber-200' : 'bg-gray-50 border border-gray-200'}`}>
                    {procData.shareStatus?.shared ? (
                      <p className="font-bold text-amber-700">
                        ⚠️ Already shared {procData.shareStatus.shareCount > 1 ? `${procData.shareStatus.shareCount} times` : 'once'} — last by {procData.shareStatus.lastSharedByName} on {new Date(procData.shareStatus.lastSharedAt).toLocaleString('en-IN')}
                      </p>
                    ) : (
                      <p className="text-gray-500">Not shared yet for this date.</p>
                    )}
                  </div>

                  <div className="bg-white rounded-2xl border border-gray-200 p-4">
                    <label className="text-xs font-semibold text-gray-600 mb-1 block">Supplier Name (optional — used in the greeting)</label>
                    <input type="text" value={procSupplierName} onChange={e => setProcSupplierName(e.target.value)}
                      placeholder="e.g. Murugan Traders"
                      className="w-full mb-3 border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-purple-500" />
                    <label className="text-xs font-semibold text-gray-600 mb-1 block">Show on checklist &amp; supplier list</label>
                    <div className="grid grid-cols-2 gap-2 mb-2">
                      {[
                        ['anon', 'Hidden (a, b, c…)', 'Anonymous letters'],
                        ['orderId', 'Order # only', '#KD123'],
                        ['name', 'Customer name', 'Ravi'],
                        ['name_area', 'Name + Area', 'Ravi, Anna Nagar'],
                        ['all', 'Order # + Name + Area', '#KD123 Ravi, Anna Nagar'],
                      ].map(([k, label, eg]) => (
                        <button key={k} type="button" onClick={() => setProcLabelMode(k)}
                          className={`text-left rounded-xl border px-3 py-2 ${procLabelMode === k ? 'border-purple-600 bg-purple-50' : 'border-gray-200 bg-white'} ${k === 'all' ? 'col-span-2' : ''}`}>
                          <p className={`text-xs font-bold ${procLabelMode === k ? 'text-purple-700' : 'text-gray-700'}`}>{label}</p>
                          <p className="text-[10px] text-gray-400">{eg}</p>
                        </button>
                      ))}
                    </div>
                    <p className="text-[11px] text-gray-400">
                      When an item comes from more than one order, the checklist below, the shared text and the printed list break it down per order (e.g. "Ooty Carrot 4kg = {procLabelMode === 'anon' ? 'a 1kg, b 2kg' : procLabelMode === 'orderId' ? '#KD101 1kg, #KD102 2kg' : procLabelMode === 'name' ? 'Ravi 1kg, Priya 2kg' : procLabelMode === 'name_area' ? 'Ravi, Anna Nagar 1kg' : '#KD101 Ravi, Anna Nagar 1kg'}…"). Phone numbers and prices are never included.
                    </p>
                  </div>

                  {groupProcByCategory(procData.products).map((g, gi) => (
                    <div key={gi} className="bg-white rounded-2xl border border-gray-200 p-4">
                      <div className="flex items-center justify-between mb-2">
                        <p className="text-xs font-bold text-gray-500 uppercase">{g.icon} {g.category}</p>
                        <button
                          onClick={() => {
                            const allSelected = g.items.every(p => procSelectedOrderCount(p) === (p.orders || []).length);
                            setProcSelected(s => {
                              const next = { ...s };
                              g.items.forEach(p => {
                                next[p.productKey] = Object.fromEntries((p.orders || []).map(o => [o.orderId, !allSelected]));
                              });
                              return next;
                            });
                          }}
                          className="text-[11px] font-bold text-purple-600 border border-purple-200 px-2 py-1 rounded-lg">
                          {g.items.every(p => procSelectedOrderCount(p) === (p.orders || []).length) ? 'Deselect All' : 'Select All'}
                        </button>
                      </div>
                      <div className="space-y-2">
                        {g.items.map((p, pi) => {
                          const selCount = procSelectedOrderCount(p);
                          const totalLines = (p.orders || []).length;
                          const fullySelected = selCount === totalLines && totalLines > 0;
                          const partiallySelected = selCount > 0 && !fullySelected;
                          return (
                            <div key={pi} className={`border rounded-xl px-3 py-2.5 ${fullySelected ? 'border-purple-200 bg-purple-50' : partiallySelected ? 'border-purple-100 bg-purple-50/40' : 'border-gray-100'}`}>
                              <div className="flex gap-3">
                                <button
                                  onClick={() => toggleProcProductAll(p)}
                                  className={`shrink-0 w-6 h-6 rounded-lg border-2 flex items-center justify-center mt-0.5 transition ${fullySelected ? 'bg-purple-600 border-purple-600 text-white' : partiallySelected ? 'bg-purple-200 border-purple-400 text-purple-700' : 'border-gray-300 text-transparent'}`}>
                                  {fullySelected ? '✓' : partiallySelected ? '–' : '✓'}
                                </button>
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center justify-between gap-2">
                                    <p className={`text-sm font-bold ${p.alreadyShared ? 'line-through text-gray-400' : 'text-gray-800'}`}>
                                      {p.productName}{p.gradeName ? ` (${p.gradeName})` : ''}
                                      {p.alreadyShared && <span className="ml-1.5 text-[10px] font-bold text-green-600 no-underline">✓ Shared</span>}
                                    </p>
                                    <p className={`text-base font-black shrink-0 ${p.alreadyShared ? 'line-through text-gray-400' : 'text-purple-700'}`}>{procSelectedQty(p).toFixed(2)} <span className="text-xs font-normal text-gray-500 no-underline">/ {p.totalQty.toFixed(2)} {p.unit}</span></p>
                                  </div>

                                  {/* Sub-checkboxes: per contributing order, e.g. Radish 10kg = Order A 3kg + Order B 4kg + Order C 3kg */}
                                  {totalLines > 1 && (
                                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                                      {p.orders.map((o, oi) => {
                                        const checked = !!procSelected[p.productKey]?.[o.orderId];
                                        return (
                                          <button key={oi} onClick={() => toggleProcOrderLine(p, o.orderId)}
                                            style={procLabelMode !== 'anon' ? { ...procColor(o), borderColor: checked ? procColor(o).color : 'transparent', opacity: checked ? 1 : 0.55 } : undefined}
                                            className={`text-[10px] font-semibold px-2 py-1 rounded-lg border transition ${procLabelMode !== 'anon' ? '' : checked ? 'bg-purple-600 border-purple-600 text-white' : 'bg-white border-gray-200 text-gray-500'}`}>
                                            {checked ? '✓ ' : ''}{procLabelMode === 'anon' ? o.orderId : procLabel(o, {})}: {o.quantity.toFixed(2)} {p.unit}
                                          </button>
                                        );
                                      })}
                                    </div>
                                  )}

                                  <input
                                    type="text"
                                    value={procPackingDrafts[p.productKey] ?? p.packingNote ?? ''}
                                    onChange={e => setProcPackingDrafts(d => ({ ...d, [p.productKey]: e.target.value }))}
                                    onBlur={() => savePackingNote(p)}
                                    placeholder='Packing note for supplier (e.g. "2 packs of 25kg")'
                                    className="w-full mt-1.5 text-xs border border-gray-200 rounded-lg px-2 py-1.5 focus:outline-none focus:border-purple-500"
                                  />
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                  {(!procData.products || procData.products.length === 0) && <p className="text-center text-gray-400 py-4">No confirmed orders found for the selected date</p>}

                  {procData.products?.length > 0 && (
                    <>
                      <p className="text-[11px] text-gray-400 text-center">{selectedProcProducts().length} of {procData.products.length} items selected</p>
                      <div className="flex items-center justify-between gap-2 bg-gray-50 border border-gray-200 rounded-xl px-3 py-2">
                        <span className="text-[12px] font-semibold text-gray-600">
                          🖨️ {procPrinterOn ? `Printer: ${procPrinterName}` : 'Printer not connected'}
                        </span>
                        {isBluetoothSupported() ? (
                          procPrinterOn
                            ? <button onClick={disconnectProcPrinter} className="text-[12px] font-bold text-gray-500 underline">Disconnect</button>
                            : <button onClick={connectProcPrinter} disabled={procPrinterBusy} className="text-[12px] font-bold bg-emerald-700 text-white px-3 py-1.5 rounded-lg disabled:opacity-50">{procPrinterBusy ? 'Connecting…' : 'Connect Printer'}</button>
                        ) : (
                          <span className="text-[11px] text-amber-700">Bluetooth printing isn't available in this browser — Print uses the system print dialog.</span>
                        )}
                      </div>
                      <div className="flex gap-2">
                        <button onClick={shareViaWhatsApp} disabled={procSharing}
                          className="flex-1 bg-green-600 text-white font-bold text-sm py-3 rounded-xl active:scale-95 transition disabled:opacity-50">
                          💬 Share via WhatsApp
                        </button>
                        <button onClick={copyShareText} disabled={procSharing}
                          className="flex-1 border-2 border-gray-200 text-gray-700 font-bold text-sm py-3 rounded-xl active:scale-95 transition disabled:opacity-50">
                          📋 Copy Text
                        </button>
                        <button onClick={printProcurementList}
                          className="flex-1 border-2 border-gray-200 text-gray-700 font-bold text-sm py-3 rounded-xl active:scale-95 transition">
                          🖨️ Print
                        </button>
                      </div>
                    </>
                  )}
                </div>
              )}
            </>
          )}
          {!procData && !procLoading && (
            <p className="text-center text-gray-400 py-8">Pick a date and tap Load</p>
          )}
        </div>
      )}

      {/* ── Offers / Push Notifications tab ── */}
      {tab === 'offers' && (
        <div className="space-y-4 pb-6">
          <div className="bg-white rounded-2xl border border-gray-200 p-4 space-y-3">
            <p className="text-xs font-bold text-gray-500 uppercase">📣 Compose an Offer</p>
            <div>
              <label className="text-xs font-semibold text-gray-600 mb-1 block">Title</label>
              <input type="text" value={offerTitle} onChange={e => setOfferTitle(e.target.value)}
                placeholder="e.g. 🎉 Flat ₹100 OFF today!" maxLength={65}
                className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-green-500" />
            </div>
            <div>
              <label className="text-xs font-semibold text-gray-600 mb-1 block">Message</label>
              <textarea value={offerBody} onChange={e => setOfferBody(e.target.value)} rows={2} maxLength={160}
                placeholder="Use code FRESH100 on orders above ₹799. Valid till midnight!"
                className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-green-500 resize-none" />
            </div>
            <div>
              <label className="text-xs font-semibold text-gray-600 mb-1 block">Opens to (optional)</label>
              <input type="text" value={offerUrl} onChange={e => setOfferUrl(e.target.value)}
                placeholder="/koyambedu"
                className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-green-500" />
            </div>

            {/* Live preview — mimics an Android/iOS lock-screen notification */}
            {(offerTitle || offerBody) && (
              <div className="rounded-2xl p-3 flex items-start gap-2.5" style={{ background: '#f3f4f6', border: '1px solid #e5e7eb' }}>
                <div className="w-9 h-9 rounded-xl bg-green-600 flex items-center justify-center text-white text-sm font-black shrink-0">E</div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-gray-800 truncate">{offerTitle || 'Notification title'}</p>
                  <p className="text-xs text-gray-500 line-clamp-2">{offerBody || 'Notification message'}</p>
                </div>
              </div>
            )}
          </div>

          <div className="bg-white rounded-2xl border border-gray-200 p-4 space-y-3">
            <p className="text-xs font-bold text-gray-500 uppercase">🎯 Who is this offer for?</p>
            <div className="grid grid-cols-2 gap-2">
              {OFFER_SEGMENTS.map(s => (
                <button key={s.value} onClick={() => setOfferSegment(s.value)}
                  className={`text-left p-3 rounded-xl border-2 transition ${offerSegment === s.value ? 'border-green-500 bg-green-50' : 'border-gray-200'}`}>
                  <p className={`text-xs font-bold ${offerSegment === s.value ? 'text-green-700' : 'text-gray-700'}`}>{s.label}</p>
                  <p className="text-[10px] text-gray-400 mt-0.5">{s.hint}</p>
                </button>
              ))}
            </div>
            {offerSegment !== 'all_subscribers' && (
              <div>
                <label className="text-xs font-semibold text-gray-600 mb-1 block">Narrow by area / pincode (optional)</label>
                <input type="text" value={offerArea} onChange={e => setOfferArea(e.target.value)}
                  placeholder="e.g. Anna Nagar or 600040"
                  className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-green-500" />
              </div>
            )}

            <div className="bg-blue-50 rounded-xl px-3 py-2.5 flex items-center justify-between">
              <div>
                <p className="text-xs text-gray-500">Estimated reach</p>
                <p className="text-sm font-black text-blue-700">
                  {offerChecking ? 'Checking…' : offerAudience
                    ? `${offerAudience.subscriberCount} device${offerAudience.subscriberCount === 1 ? '' : 's'}`
                    : '—'}
                </p>
              </div>
              {offerAudience && offerAudience.segment !== 'all_subscribers' && (
                <p className="text-[10px] text-gray-400 text-right">{offerAudience.audienceCount} matching customer{offerAudience.audienceCount === 1 ? '' : 's'}<br/>with push notifications on</p>
              )}
            </div>
          </div>

          <button onClick={sendOffer} disabled={offerSending || !offerTitle.trim() || !offerBody.trim()}
            className="w-full bg-green-600 text-white font-bold py-3.5 rounded-xl disabled:opacity-50 active:scale-95 transition">
            {offerSending ? 'Sending…' : '🚀 Push Offer Now'}
          </button>

          <div className="bg-white rounded-2xl border border-gray-200 p-4 space-y-3">
            <p className="text-xs font-bold text-gray-500 uppercase">Recent Offers</p>
            {offerHistLoading && <p className="text-xs text-gray-400">Loading…</p>}
            {!offerHistLoading && offerHistory.length === 0 && (
              <p className="text-xs text-gray-400">No offers sent yet</p>
            )}
            {offerHistory.map(h => (
              <div key={h._id} className="border border-gray-100 rounded-xl px-3 py-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-bold text-gray-800 truncate">{h.title}</p>
                  <p className="text-[10px] text-gray-400 shrink-0">{new Date(h.createdAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</p>
                </div>
                <p className="text-xs text-gray-500 line-clamp-1 mt-0.5">{h.body}</p>
                <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                  <span className="text-[10px] font-bold text-purple-600 bg-purple-50 px-2 py-0.5 rounded-full">
                    {OFFER_SEGMENTS.find(s => s.value === h.segment)?.label || h.segment}
                  </span>
                  {h.areaFilter && <span className="text-[10px] font-bold text-orange-600 bg-orange-50 px-2 py-0.5 rounded-full">📍 {h.areaFilter}</span>}
                  <span className="text-[10px] text-gray-400">Sent to {h.sentCount} device{h.sentCount === 1 ? '' : 's'} · by {h.sentByName || 'Admin'}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Admin Costs Modal ── */}
      {costsModal && (
        <div className="fixed inset-0 bg-black/50 z-[9997] flex items-end justify-center">
          <div className="bg-white rounded-t-3xl w-full max-w-lg p-5 space-y-4" style={{ paddingBottom: 'calc(1.25rem + env(safe-area-inset-bottom))' }}>
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-black text-gray-800">💰 Internal Costs</h3>
                <p className="text-xs text-gray-400">{costsModal.orderId} — not shown to customer</p>
              </div>
              <button onClick={() => setCostsModal(null)} className="text-gray-400 text-xl font-bold">✕</button>
            </div>
            <div>
              <label className="text-xs font-semibold text-gray-600 mb-1 block">Actual Delivery Cost (₹)</label>
              <input type="number" min="0" value={costsForm.actualDeliveryCost}
                onChange={e => setCostsForm(f => ({ ...f, actualDeliveryCost: e.target.value }))}
                placeholder="e.g. 120"
                className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:border-green-500" />
              <p className="text-[10px] text-gray-400 mt-0.5">Delivery charged to customer: ₹{costsModal.pricing?.deliveryCharge || 0}</p>
            </div>
            <div>
              <label className="text-xs font-semibold text-gray-600 mb-1 block">Misc / Packing Expenses (₹)</label>
              <input type="number" min="0" value={costsForm.miscExpenses}
                onChange={e => setCostsForm(f => ({ ...f, miscExpenses: e.target.value }))}
                placeholder="e.g. 30"
                className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:border-green-500" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-gray-600 mb-1 block">Transportation Charge (₹)</label>
                <input type="number" min="0" value={costsForm.transportCharge}
                  onChange={e => setCostsForm(f => ({ ...f, transportCharge: e.target.value }))}
                  placeholder="e.g. 50"
                  className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:border-green-500" />
              </div>
              <div>
                <label className="text-xs font-semibold text-gray-600 mb-1 block">Packing Charge (₹)</label>
                <input type="number" min="0" value={costsForm.packingCharge}
                  onChange={e => setCostsForm(f => ({ ...f, packingCharge: e.target.value }))}
                  placeholder="e.g. 15"
                  className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:border-green-500" />
              </div>
            </div>
            <p className="text-[10px] text-gray-400 -mt-2">Used by the Inventory &amp; Profit dashboard to compute customer-wise profit.</p>
            <div>
              <label className="text-xs font-semibold text-gray-600 mb-1 block">Note (optional)</label>
              <input type="text" value={costsForm.costNote}
                onChange={e => setCostsForm(f => ({ ...f, costNote: e.target.value }))}
                placeholder="e.g. Porter + packing bags"
                className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:border-green-500" />
            </div>
            <div className="flex gap-3">
              <button onClick={() => setCostsModal(null)} className="flex-1 border-2 border-gray-200 text-gray-600 font-bold py-3 rounded-xl">Cancel</button>
              <button onClick={saveCosts} disabled={costsSaving}
                className="flex-1 bg-green-600 text-white font-bold py-3 rounded-xl disabled:opacity-50">
                {costsSaving ? 'Saving…' : 'Save Costs'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Partial Refund Modal ── */}
      {refundModal && (
        <div className="fixed inset-0 bg-black/50 z-[9998] flex items-end justify-center">
          <div className="bg-white rounded-t-3xl w-full max-w-lg p-5 space-y-4"
            style={{ paddingBottom: 'calc(1.25rem + env(safe-area-inset-bottom))' }}>
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-black text-gray-800">💳 Partial Refund to Source</h3>
                <p className="text-xs text-gray-400">{refundModal.orderId} · Paid via Razorpay · Total ₹{refundModal.pricing?.total?.toFixed(2)}</p>
              </div>
              <button onClick={() => setRefundModal(null)} className="text-gray-400 text-xl font-bold leading-none">✕</button>
            </div>

            {/* Already refunded summary */}
            {refundModal.partialRefunds?.length > 0 && (
              <div className="bg-purple-50 rounded-xl p-3 text-xs space-y-1">
                <p className="font-bold text-purple-700">Previous partial refunds</p>
                {refundModal.partialRefunds.map((r, i) => (
                  <div key={i} className="flex justify-between text-purple-600">
                    <span>₹{r.amount} {r.reason ? `— ${r.reason}` : ''}</span>
                    <span>{new Date(r.initiatedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</span>
                  </div>
                ))}
                <div className="border-t border-purple-200 pt-1 flex justify-between font-bold text-purple-800">
                  <span>Total refunded so far</span>
                  <span>₹{(refundModal.partialRefunds.filter(r=>r.status==='initiated').reduce((s,r)=>s+r.amount,0)).toFixed(2)}</span>
                </div>
              </div>
            )}

            <div>
              <label className="text-xs font-semibold text-gray-600 mb-1 block">Refund Amount (₹) *</label>
              <input
                type="number" min="1" step="0.01"
                value={refundAmt}
                onChange={e => setRefundAmt(e.target.value)}
                placeholder="e.g. 250"
                className="w-full border-2 border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:border-purple-400 font-bold text-gray-800"
              />
              <p className="text-[10px] text-gray-400 mt-1">
                Max refundable: ₹{Math.max(0, (refundModal.pricing?.total || 0) - (refundModal.partialRefunds?.filter(r=>r.status==='initiated').reduce((s,r)=>s+r.amount,0)||0)).toFixed(2)}
              </p>
            </div>

            <div>
              <label className="text-xs font-semibold text-gray-600 mb-1 block">Reason <span className="text-red-500">*</span></label>
              <input
                type="text"
                value={refundReason}
                onChange={e => setRefundReason(e.target.value)}
                placeholder="e.g. Item declined, Price revision adjustment"
                className={`w-full border rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:border-purple-400 ${!refundReason.trim() ? 'border-red-300' : 'border-gray-200'}`}
              />
            </div>

            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-700">
              ⚠️ This will immediately initiate a refund to the customer's original payment source (card/UPI/net-banking) via Razorpay. This action cannot be reversed.
            </div>

            <div className="flex gap-3">
              <button onClick={() => setRefundModal(null)}
                className="flex-1 border-2 border-gray-200 text-gray-600 font-bold py-3 rounded-xl">
                Cancel
              </button>
              <button onClick={submitPartialRefund} disabled={refunding || !refundAmt}
                className="flex-1 bg-purple-600 text-white font-bold py-3 rounded-xl disabled:opacity-50 transition active:scale-95">
                {refunding ? 'Processing…' : `Refund ₹${refundAmt || '–'}`}
              </button>
            </div>
          </div>
        </div>
      )}


      {/* ── Approve / Reject Review Modal ── */}
      {approveModal && (
        <div className="fixed inset-0 bg-black/50 z-[9997] flex items-end justify-center">
          <div className="bg-white rounded-t-3xl w-full max-w-lg p-5 space-y-4"
            style={{ paddingBottom: 'calc(1.25rem + env(safe-area-inset-bottom))' }}>
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-black text-gray-800">
                  {approveAction === 'approve' ? '✅ Approve SA Review' : '🔄 Send Back for Revision'}
                </h3>
                <p className="text-xs text-gray-400">{approveModal.orderId}</p>
              </div>
              <button onClick={() => setApproveModal(null)} className="text-gray-400 text-xl font-bold leading-none">✕</button>
            </div>

            {/* Toggle approve / reject */}
            <div className="flex gap-2">
              <button onClick={() => setApproveAction('approve')}
                className={`flex-1 py-2 rounded-xl text-sm font-bold border-2 transition ${approveAction === 'approve' ? 'border-green-500 bg-green-50 text-green-700' : 'border-gray-200 text-gray-500'}`}>
                ✅ Approve
              </button>
              <button onClick={() => setApproveAction('reject')}
                className={`flex-1 py-2 rounded-xl text-sm font-bold border-2 transition ${approveAction === 'reject' ? 'border-orange-500 bg-orange-50 text-orange-700' : 'border-gray-200 text-gray-500'}`}>
                🔄 Send Back
              </button>
            </div>

            {approveAction === 'approve' && (
              <div className="bg-green-50 border border-green-200 rounded-xl p-3 text-xs text-green-700 space-y-1">
                <p className="font-bold">On approval:</p>
                <p>• Order status → Confirmed</p>
                <p>• Declined item refund processed to customer wallet</p>
                <p>• Order Confirmation invoice generated</p>
                <p>• Customer notified via WhatsApp</p>
              </div>
            )}

            {approveAction === 'reject' && (
              <div className="bg-orange-50 border border-orange-200 rounded-xl p-3 text-xs text-orange-700">
                <p>The Seller Admin will be asked to re-review and resubmit. No refund is processed at this stage.</p>
              </div>
            )}

            <div>
              <label className="text-xs font-semibold text-gray-600 mb-1 block">
                {approveAction === 'reject' ? 'Reason for revision (required)' : 'Notes (optional)'}
              </label>
              <textarea
                value={approveNotes} onChange={e => setApproveNotes(e.target.value)} rows={3}
                placeholder={approveAction === 'reject' ? 'Tell SA what to fix…' : 'Any notes for the record…'}
                className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none resize-none"
              />
            </div>

            <div className="flex gap-3">
              <button onClick={() => setApproveModal(null)}
                className="flex-1 border-2 border-gray-200 text-gray-600 font-bold py-3 rounded-xl">
                Cancel
              </button>
              <button onClick={handleApproveReview} disabled={approving || (approveAction === 'reject' && !approveNotes.trim())}
                className={`flex-1 text-white font-bold py-3 rounded-xl disabled:opacity-50 transition active:scale-95 ${approveAction === 'approve' ? 'bg-green-600' : 'bg-orange-500'}`}>
                {approving ? 'Processing…' : approveAction === 'approve' ? 'Approve & Confirm Order' : 'Send Back for Revision'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Delivery Alerts tab ── */}
      {tab === 'alerts' && (
        <div className="space-y-3">
          {deliveryAlerts.length === 0 ? (
            <div className="text-center py-16 text-gray-400 text-sm">✅ No active delivery alerts</div>
          ) : deliveryAlerts.map(a => (
            <div key={a._id} className="bg-white rounded-2xl border-2 border-red-200 p-4">
              <div className="flex items-start justify-between gap-3 flex-wrap">
                <div className="min-w-0">
                  <p className="font-mono font-bold text-gray-800 text-sm">#{a.orderId}</p>
                  <p className="text-xs font-bold text-red-600 mt-0.5">
                    {a.deliveryAck?.alert?.type === 'not_received' ? '🚨 ORDER NOT RECEIVED' : '⚠️ Partial / damaged delivery'}
                  </p>
                  {a.buyer && <p className="text-[11px] text-gray-500 mt-0.5">{a.buyer.name} · {a.buyer.phone}</p>}
                  {a.deliveryAck?.issues?.length > 0 && (
                    <div className="mt-1.5 space-y-0.5">
                      {a.deliveryAck.issues.map((i, k) => (
                        <p key={k} className="text-[11px] text-red-700">• {i.name}: {i.missingQty}{i.unit ? ` ${i.unit}` : ''} missing{i.note ? ` — ${i.note}` : ''}</p>
                      ))}
                    </div>
                  )}
                  <p className="text-[10px] text-gray-400 mt-1">
                    Raised {a.deliveryAck?.alert?.raisedAt ? new Date(a.deliveryAck.alert.raisedAt).toLocaleString('en-IN') : ''} · Order total ₹{(a.pricing?.total || 0).toFixed(0)}
                  </p>
                </div>
                {isSuperAdmin && (
                  <button onClick={() => resolveAlert(a)}
                    className="text-xs font-bold text-white px-3 py-2 rounded-xl active:scale-95 transition shrink-0"
                    style={{ background: 'linear-gradient(135deg,#b91c1c,#dc2626)' }}>
                    Resolve
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ── WHATSAPP INBOX TAB ── */}
      {tab === 'whatsapp-inbox' && (
        <div className="space-y-4 pb-10">

          {/* Header */}
          <div className="bg-white rounded-2xl border border-gray-200 p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="font-black text-gray-800 text-base">💬 WhatsApp Inbox</h2>
                <p className="text-xs text-gray-400 mt-0.5 leading-snug">
                  Messages received from customers on your business WhatsApp number.
                </p>
              </div>
              <div className="flex items-center gap-2">
                {waUnread > 0 && (
                  <span className="bg-green-500 text-white text-xs font-black px-2.5 py-1 rounded-full">
                    {waUnread} unread
                  </span>
                )}
                <button
                  onClick={async () => {
                    try {
                      await api.patch('/koyambedu/admin/whatsapp/messages/read-all');
                      setWaMsgs(m => m.map(msg => ({ ...msg, isRead: true })));
                      setWaUnread(0);
                      toast.success('All marked as read');
                    } catch { toast.error('Failed'); }
                  }}
                  className="text-xs font-bold px-3 py-1.5 rounded-xl border border-gray-200 text-gray-500 hover:bg-gray-50 transition">
                  Mark all read
                </button>
                <button
                  onClick={() => loadTab('whatsapp-inbox')}
                  className="text-xs font-bold px-3 py-1.5 rounded-xl bg-green-50 text-green-700 hover:bg-green-100 transition">
                  Refresh
                </button>
              </div>
            </div>

            {/* Filter toggle */}
            <div className="flex gap-2 mt-3">
              <button
                onClick={() => setWaUnreadFilter(false)}
                className={`text-xs font-bold px-3 py-1.5 rounded-xl transition ${!waUnreadFilter ? 'bg-green-600 text-white' : 'bg-gray-100 text-gray-500'}`}>
                All
              </button>
              <button
                onClick={() => setWaUnreadFilter(true)}
                className={`text-xs font-bold px-3 py-1.5 rounded-xl transition ${waUnreadFilter ? 'bg-green-600 text-white' : 'bg-gray-100 text-gray-500'}`}>
                Unread only
              </button>
            </div>
          </div>

          {/* Setup instructions if no messages yet */}
          {waMsgs.length === 0 && !loading && (
            <div className="bg-white rounded-2xl border border-dashed border-gray-200 p-6 text-center space-y-3">
              <p className="text-3xl">📲</p>
              <p className="font-bold text-gray-700">No messages yet</p>
              <p className="text-xs text-gray-400 leading-relaxed">
                To receive messages here, register the webhook in your Meta Developer Dashboard:<br />
                <strong>WhatsApp → Configuration → Webhook</strong><br />
                Callback URL: <code className="bg-gray-100 px-1 rounded text-[11px]">https://your-backend.onrender.com/api/webhooks/whatsapp</code><br />
                Verify Token: value of <code className="bg-gray-100 px-1 rounded text-[11px]">META_WHATSAPP_WEBHOOK_VERIFY_TOKEN</code> env var<br />
                Subscribe to the <strong>messages</strong> field.
              </p>
            </div>
          )}

          {/* Message list */}
          <div className="space-y-3">
            {(waUnreadFilter ? waMsgs.filter(m => !m.isRead) : waMsgs).map(msg => (
              <div
                key={msg._id}
                className={`bg-white rounded-2xl border p-4 space-y-2 transition ${msg.isRead ? 'border-gray-100' : 'border-green-300 shadow-sm'}`}>

                {/* Sender row */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="w-9 h-9 rounded-full bg-green-100 flex items-center justify-center shrink-0">
                      <span className="text-base">👤</span>
                    </div>
                    <div>
                      <p className="font-bold text-gray-800 text-sm">{msg.profileName || msg.from}</p>
                      <p className="text-xs text-gray-400">{msg.from}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {!msg.isRead && (
                      <span className="w-2.5 h-2.5 rounded-full bg-green-500 inline-block" />
                    )}
                    <span className="text-xs text-gray-400">
                      {new Date(msg.sentAt).toLocaleString('en-IN', {
                        day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit'
                      })}
                    </span>
                  </div>
                </div>

                {/* Message content — images/audio/video/documents/stickers render
                    the real file (with a tap-to-zoom viewer for images) via the
                    same shared component the dedicated WhatsApp Inbox screen
                    uses, instead of a placeholder label. */}
                {(msg.type === 'image' || msg.type === 'audio' || msg.type === 'video' ||
                  msg.type === 'document' || msg.type === 'sticker') ? (
                  <div className="bg-gray-50 rounded-xl px-3 py-2.5">
                    <WhatsAppMediaContent msg={msg} />
                  </div>
                ) : (
                  <div className="bg-gray-50 rounded-xl px-3 py-2.5 text-sm text-gray-700 leading-relaxed">
                    {msg.type === 'text' || msg.type === 'button'
                      ? (msg.text || <em className="text-gray-400">empty message</em>)
                      : msg.type === 'location' ? `📍 Location${msg.locationName ? `: ${msg.locationName}` : ''}`
                      : `[${msg.type}]`}
                  </div>
                )}

                {/* Replied indicator */}
                {msg.repliedAt && (
                  <p className="text-xs text-green-600 font-bold">
                    ✓ Replied: {msg.replyText}
                  </p>
                )}

                {/* Action row */}
                <div className="flex gap-2 pt-1">
                  {!msg.isRead && (
                    <button
                      onClick={async () => {
                        try {
                          await api.patch(`/koyambedu/admin/whatsapp/messages/${msg._id}/read`);
                          setWaMsgs(m => m.map(x => x._id === msg._id ? { ...x, isRead: true } : x));
                          setWaUnread(u => Math.max(0, u - 1));
                        } catch { toast.error('Failed'); }
                      }}
                      className="text-xs px-3 py-1.5 rounded-xl border border-gray-200 text-gray-500 hover:bg-gray-50 transition font-bold">
                      Mark read
                    </button>
                  )}
                  <button
                    onClick={() => { setWaReplyModal(msg); setWaReplyText(''); }}
                    className="text-xs px-3 py-1.5 rounded-xl bg-green-600 text-white font-bold hover:bg-green-700 transition flex items-center gap-1">
                    💬 Reply
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── DEV SETTINGS TAB ── */}
      {tab === 'dev-settings' && (
        <div className="space-y-5 pb-10">

          {/* Header */}
          <div className="bg-white rounded-2xl border border-gray-200 p-4">
            <h2 className="font-black text-gray-800 text-base mb-1">🔧 Development Settings</h2>
            <p className="text-xs text-gray-400 leading-snug">
              Control development and testing features for Koyambedu Daily.
              These settings affect live customer behaviour — use with caution.
            </p>
          </div>

          {/* Payment Test Mode card */}
          <div className="bg-white rounded-2xl border-2 border-orange-200 p-4 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 bg-orange-50">
                <span className="text-xl">💳</span>
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="font-black text-gray-800 text-sm">Payment Testing Mode</h3>
                <p className="text-xs text-gray-400 mt-0.5 leading-snug">
                  When enabled, customers see Development Payment buttons on the checkout page
                  to simulate successful or failed payments. Disable immediately after testing.
                </p>
              </div>
              {/* Status badge */}
              <span className={`shrink-0 text-[10px] font-black px-2 py-1 rounded-full ${
                devSettings?.enabled ? 'bg-orange-100 text-orange-700' : 'bg-green-100 text-green-700'
              }`}>
                {devSettings?.enabled ? '🔴 ACTIVE' : '🟢 OFF'}
              </span>
            </div>

            {/* Current status details */}
            {devSettings?.enabled && (
              <div className="rounded-xl p-3 text-xs space-y-1" style={{ background: '#fff7ed', border: '1px solid #fed7aa' }}>
                <p className="font-bold text-orange-800">⚠️ Test mode is currently active</p>
                {devSettings.enabledBy && (
                  <p className="text-orange-700">Enabled by: <span className="font-semibold">{devSettings.enabledBy}</span></p>
                )}
                {devSettings.enabledAt && (
                  <p className="text-orange-700">Enabled at: <span className="font-semibold">{new Date(devSettings.enabledAt).toLocaleString('en-IN')}</span></p>
                )}
                {devSettings.expiresAt && (
                  <p className="text-orange-700">Auto-expires: <span className="font-semibold">{new Date(devSettings.expiresAt).toLocaleString('en-IN')}</span></p>
                )}
                {!devSettings.expiresAt && (
                  <p className="text-orange-700">No automatic expiry — must be disabled manually.</p>
                )}
              </div>
            )}

            {/* Enable controls — only show when disabled */}
            {!devSettings?.enabled && (
              <div className="space-y-3">
                <div>
                  <label className="text-xs font-bold text-gray-600 mb-1 block">Auto-Expire After</label>
                  <select value={devExpiresIn} onChange={e => setDevExpiresIn(e.target.value)}
                    className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:border-orange-500">
                    {EXPIRY_OPTIONS.map(o => (
                      <option key={o.value} value={o.value}>{o.label}</option>
                    ))}
                  </select>
                </div>
                <button
                  disabled={devSaving}
                  onClick={async () => {
                    setDevSaving(true);
                    try {
                      await api.put('/koyambedu/admin/dev-settings/payment-test-mode/enable', { expiresIn: devExpiresIn });
                      toast.success('Payment test mode enabled');
                      setTestModeActive(true);
                      loadTab('dev-settings');
                    } catch (e) {
                      toast.error(e?.response?.data?.message || 'Failed to enable');
                    } finally { setDevSaving(false); }
                  }}
                  className="w-full py-3 rounded-xl font-black text-sm text-white transition active:scale-95 disabled:opacity-50"
                  style={{ background: 'linear-gradient(135deg,#ea580c,#f97316)' }}>
                  {devSaving ? 'Enabling…' : '▶ Enable Payment Test Mode'}
                </button>
              </div>
            )}

            {/* Disable button — only show when active */}
            {devSettings?.enabled && (
              <button
                disabled={devSaving}
                onClick={async () => {
                  setDevSaving(true);
                  try {
                    await api.put('/koyambedu/admin/dev-settings/payment-test-mode/disable');
                    toast.success('Payment test mode disabled');
                    setTestModeActive(false);
                    loadTab('dev-settings');
                  } catch (e) {
                    toast.error(e?.response?.data?.message || 'Failed to disable');
                  } finally { setDevSaving(false); }
                }}
                className="w-full py-3 rounded-xl font-black text-sm text-white bg-red-600 hover:bg-red-700 transition active:scale-95 disabled:opacity-50">
                {devSaving ? 'Disabling…' : '⏹ Disable Payment Test Mode'}
              </button>
            )}
          </div>

          {/* Same-Day Delivery cutoff + on/off gate */}
          <div className="bg-white rounded-2xl border-2 border-blue-200 p-4 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 bg-blue-50">
                <span className="text-xl">⏰</span>
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="font-black text-gray-800 text-sm">Same-Day Delivery</h3>
                <p className="text-xs text-gray-400 mt-0.5 leading-snug">
                  Controls the order cutoff time for same-day delivery, and can fully turn
                  off same-day ordering platform-wide. This applies on top of the existing
                  per-slot delivery schedule — it doesn't replace it.
                </p>
              </div>
              <span className={`shrink-0 text-[10px] font-black px-2 py-1 rounded-full ${
                sameDaySettings?.enabled ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'
              }`}>
                {sameDaySettings?.enabled ? '🟢 ON' : '🔴 OFF'}
              </span>
            </div>

            {sameDaySettings?.updatedByName && (
              <p className="text-[11px] text-gray-400">
                Last changed by {sameDaySettings.updatedByName}
                {sameDaySettings.updatedAt ? ` · ${new Date(sameDaySettings.updatedAt).toLocaleString('en-IN')}` : ''}
              </p>
            )}

            <div className="flex items-center justify-between rounded-xl p-3 bg-gray-50">
              <div>
                <p className="text-sm font-bold text-gray-800">Same-Day Delivery</p>
                <p className="text-xs text-gray-400">When off, customers can only order for tomorrow onward</p>
              </div>
              <button
                disabled={sameDaySaving}
                onClick={async () => {
                  setSameDaySaving(true);
                  try {
                    const { data } = await api.put('/koyambedu/admin/dev-settings/same-day-delivery', {
                      enabled: !sameDaySettings?.enabled,
                    });
                    setSameDaySettings(s => ({ ...s, enabled: data.enabled, cutoffTime: data.cutoffTime }));
                    toast.success(`Same-day delivery ${data.enabled ? 'enabled' : 'disabled'}`);
                  } catch (err) { toast.error(err?.response?.data?.message || 'Failed to update'); }
                  finally { setSameDaySaving(false); }
                }}
                className={`shrink-0 relative w-12 h-7 rounded-full transition ${sameDaySettings?.enabled ? 'bg-green-500' : 'bg-gray-300'} disabled:opacity-50`}>
                <span className={`absolute top-0.5 w-6 h-6 bg-white rounded-full shadow transition ${sameDaySettings?.enabled ? 'left-5' : 'left-0.5'}`} />
              </button>
            </div>

            <div>
              <label className="text-xs font-semibold text-gray-600 mb-1 block">Order Cutoff Time (24-hour, IST)</label>
              <div className="flex gap-2">
                <input type="time" value={sameDayCutoffInput} onChange={e => setSameDayCutoffInput(e.target.value)}
                  className="flex-1 border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-blue-500" />
                <button
                  disabled={sameDaySaving || !sameDayCutoffInput}
                  onClick={async () => {
                    setSameDaySaving(true);
                    try {
                      const { data } = await api.put('/koyambedu/admin/dev-settings/same-day-delivery', {
                        cutoffTime: sameDayCutoffInput,
                      });
                      setSameDaySettings(s => ({ ...s, enabled: data.enabled, cutoffTime: data.cutoffTime }));
                      toast.success(`Cutoff time updated to ${data.cutoffTime}`);
                    } catch (err) { toast.error(err?.response?.data?.message || 'Failed to update'); }
                    finally { setSameDaySaving(false); }
                  }}
                  className="shrink-0 bg-blue-600 text-white font-bold text-xs px-4 py-2 rounded-xl disabled:opacity-50 active:scale-95 transition">
                  {sameDaySaving ? 'Saving…' : 'Save'}
                </button>
              </div>
              <p className="text-[11px] text-gray-400 mt-1">Customers ordering for today after this time will only be able to choose tomorrow's delivery.</p>
            </div>
          </div>

          {/* Low Weight Order Promo */}
          <div className="bg-white rounded-2xl border-2 border-purple-200 p-4 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 bg-purple-50">
                <span className="text-xl">🏷️</span>
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="font-black text-gray-800 text-sm">Low Weight Order Promo</h3>
                <p className="text-xs text-gray-400 mt-0.5 leading-snug">
                  Shows a promo popup on the checkout payment page when a customer's cart is under
                  the weight threshold below, suggesting the coupon code to nudge them toward a
                  bigger order — like the "available offers" prompt on Swiggy/Zomato. The customer
                  must tap Apply themselves; it's never applied automatically. Create/manage the
                  coupon's discount value and type in Admin → Coupons first, then reference its
                  code here.
                </p>
              </div>
              <span className={`shrink-0 text-[10px] font-black px-2 py-1 rounded-full ${
                lowWeightSettings?.enabled ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'
              }`}>
                {lowWeightSettings?.enabled ? '🟢 ON' : '🔴 OFF'}
              </span>
            </div>

            {lowWeightSettings?.updatedByName && (
              <p className="text-[11px] text-gray-400">
                Last changed by {lowWeightSettings.updatedByName}
                {lowWeightSettings.updatedAt ? ` · ${new Date(lowWeightSettings.updatedAt).toLocaleString('en-IN')}` : ''}
              </p>
            )}

            {lowWeightSettings?.couponCode && (
              <div className={`rounded-xl p-3 text-xs ${lowWeightSettings.couponStatus?.found && lowWeightSettings.couponStatus?.isActive ? 'bg-green-50 border border-green-100' : 'bg-red-50 border border-red-100'}`}>
                {lowWeightSettings.couponStatus?.found ? (
                  <>
                    <p className="font-bold text-gray-700">
                      {lowWeightSettings.couponStatus.isActive ? '✅' : '⚠️ Inactive —'} {lowWeightSettings.couponCode}: {' '}
                      {lowWeightSettings.couponStatus.discountType === 'flat' ? `₹${lowWeightSettings.couponStatus.discountValue} off` : `${lowWeightSettings.couponStatus.discountValue}% off`}
                    </p>
                    <p className="text-gray-500 mt-0.5">Used {lowWeightSettings.couponStatus.usedCount}/{lowWeightSettings.couponStatus.maxUsage} · Valid till {new Date(lowWeightSettings.couponStatus.validTo).toLocaleDateString('en-IN')}</p>
                  </>
                ) : (
                  <p className="font-bold text-red-600">⚠️ Coupon "{lowWeightSettings.couponCode}" not found — create it in Admin → Coupons</p>
                )}
              </div>
            )}

            <div className="flex items-center justify-between rounded-xl p-3 bg-gray-50">
              <div>
                <p className="text-sm font-bold text-gray-800">Show Promo Popup</p>
                <p className="text-xs text-gray-400">Off = never shown, regardless of cart weight</p>
              </div>
              <button
                disabled={lowWeightSaving}
                onClick={async () => {
                  setLowWeightSaving(true);
                  try {
                    const { data } = await api.put('/koyambedu/admin/dev-settings/low-weight-promo', {
                      enabled: !lowWeightSettings?.enabled,
                    });
                    setLowWeightSettings(s => ({ ...s, enabled: data.enabled }));
                    toast.success(`Low weight promo ${data.enabled ? 'enabled' : 'disabled'}`);
                  } catch (err) { toast.error(err?.response?.data?.message || 'Failed to update'); }
                  finally { setLowWeightSaving(false); }
                }}
                className={`shrink-0 relative w-12 h-7 rounded-full transition ${lowWeightSettings?.enabled ? 'bg-green-500' : 'bg-gray-300'} disabled:opacity-50`}>
                <span className={`absolute top-0.5 w-6 h-6 bg-white rounded-full shadow transition ${lowWeightSettings?.enabled ? 'left-5' : 'left-0.5'}`} />
              </button>
            </div>

            <div>
              <label className="text-xs font-semibold text-gray-600 mb-1 block">Coupon Code (from Admin → Coupons)</label>
              <input type="text" value={lowWeightCodeInput} onChange={e => setLowWeightCodeInput(e.target.value.toUpperCase())}
                placeholder="e.g. ADDMORE10"
                className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-purple-500" />
            </div>
            <div>
              <label className="text-xs font-semibold text-gray-600 mb-1 block">Weight Threshold (kg)</label>
              <div className="flex gap-2">
                <input type="number" min="0.1" step="0.1" value={lowWeightThresholdInput} onChange={e => setLowWeightThresholdInput(e.target.value)}
                  className="flex-1 border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-purple-500" />
                <button
                  disabled={lowWeightSaving || !lowWeightThresholdInput}
                  onClick={async () => {
                    setLowWeightSaving(true);
                    try {
                      const { data } = await api.put('/koyambedu/admin/dev-settings/low-weight-promo', {
                        couponCode: lowWeightCodeInput,
                        thresholdKg: Number(lowWeightThresholdInput),
                      });
                      const { data: full } = await api.get('/koyambedu/admin/dev-settings/low-weight-promo');
                      setLowWeightSettings(full);
                      toast.success('Low weight promo settings saved');
                    } catch (err) { toast.error(err?.response?.data?.message || 'Failed to update'); }
                    finally { setLowWeightSaving(false); }
                  }}
                  className="shrink-0 bg-purple-600 text-white font-bold text-xs px-4 py-2 rounded-xl disabled:opacity-50 active:scale-95 transition">
                  {lowWeightSaving ? 'Saving…' : 'Save'}
                </button>
              </div>
              <p className="text-[11px] text-gray-400 mt-1">Orders with total gross weight below this are shown the popup at the payment step.</p>
            </div>
          </div>

          {/* Normal Products — Minimum Order Value + Platform Fee Discount.
              Combo carts have their own independent minimum + discount,
              managed in the "Combos" tab instead (KoyambeduComboSettings). */}
          <div className="bg-white rounded-2xl border-2 border-emerald-200 p-4 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 bg-emerald-50">
                <span className="text-xl">💰</span>
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="font-black text-gray-800 text-sm">Minimum Order Value — Normal Products</h3>
                <p className="text-xs text-gray-400 mt-0.5 leading-snug">
                  The minimum cart value required to check out on regular (non-combo) Koyambedu
                  Daily orders. Once a cart reaches this value it can be ordered — you can also
                  reward that with an automatic platform fee discount below. Combo carts (any item
                  marked "Combo") use their own separate minimum in the Combos tab, not this one.
                </p>
              </div>
            </div>

            {orderMinSettings?.updatedByName && (
              <p className="text-[11px] text-gray-400">
                Last changed by {orderMinSettings.updatedByName}
                {orderMinSettings.updatedAt ? ` · ${new Date(orderMinSettings.updatedAt).toLocaleString('en-IN')}` : ''}
              </p>
            )}

            <div>
              <label className="text-xs font-semibold text-gray-600 mb-1 block">Minimum Order Value (₹)</label>
              <div className="flex gap-2">
                <input type="number" min="0" step="1"
                  value={orderMinSettings?.value ?? ''}
                  onChange={e => setOrderMinSettings(s => ({ ...s, value: e.target.value }))}
                  placeholder="799"
                  className="flex-1 border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-emerald-500" />
                <button
                  disabled={orderMinSaving}
                  onClick={async () => {
                    setOrderMinSaving(true);
                    try {
                      await api.put('/koyambedu/admin/dev-settings/order-minimum', {
                        value: Number(orderMinSettings?.value ?? 799),
                      });
                      const { data } = await api.get('/koyambedu/admin/dev-settings/order-minimum');
                      setOrderMinSettings(data);
                      toast.success('Minimum order value saved');
                    } catch (err) { toast.error(err?.response?.data?.message || 'Failed to update'); }
                    finally { setOrderMinSaving(false); }
                  }}
                  className="shrink-0 bg-emerald-600 text-white font-bold text-xs px-4 py-2 rounded-xl disabled:opacity-50 active:scale-95 transition">
                  {orderMinSaving ? 'Saving…' : 'Save'}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between rounded-xl p-3 bg-gray-50">
              <div>
                <p className="text-sm font-bold text-gray-800">Platform Fee Discount</p>
                <p className="text-xs text-gray-400">Reward applied automatically once the minimum above is met</p>
              </div>
              <button
                disabled={orderMinSaving}
                onClick={async () => {
                  setOrderMinSaving(true);
                  try {
                    const nextEnabled = !orderMinSettings?.platformFeeDiscount?.enabled;
                    await api.put('/koyambedu/admin/dev-settings/order-minimum', {
                      platformFeeDiscount: { enabled: nextEnabled },
                    });
                    setOrderMinSettings(s => ({ ...s, platformFeeDiscount: { ...s.platformFeeDiscount, enabled: nextEnabled } }));
                    toast.success(`Platform fee discount ${nextEnabled ? 'enabled' : 'disabled'}`);
                  } catch (err) { toast.error(err?.response?.data?.message || 'Failed to update'); }
                  finally { setOrderMinSaving(false); }
                }}
                className={`shrink-0 relative w-12 h-7 rounded-full transition ${orderMinSettings?.platformFeeDiscount?.enabled ? 'bg-green-500' : 'bg-gray-300'} disabled:opacity-50`}>
                <span className={`absolute top-0.5 w-6 h-6 bg-white rounded-full shadow transition ${orderMinSettings?.platformFeeDiscount?.enabled ? 'left-5' : 'left-0.5'}`} />
              </button>
            </div>

            <div className="flex gap-2">
              <select value={orderMinSettings?.platformFeeDiscount?.type || 'flat'}
                onChange={e => setOrderMinSettings(s => ({ ...s, platformFeeDiscount: { ...s.platformFeeDiscount, type: e.target.value } }))}
                className="border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-emerald-500">
                <option value="flat">₹ Flat off</option>
                <option value="percent">% Off</option>
              </select>
              <input type="number" min="0" step="1"
                value={orderMinSettings?.platformFeeDiscount?.value ?? ''}
                onChange={e => setOrderMinSettings(s => ({ ...s, platformFeeDiscount: { ...s.platformFeeDiscount, value: e.target.value } }))}
                placeholder={orderMinSettings?.platformFeeDiscount?.type === 'percent' ? 'e.g. 20' : 'e.g. 15'}
                className="flex-1 border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-emerald-500" />
              <button
                disabled={orderMinSaving}
                onClick={async () => {
                  setOrderMinSaving(true);
                  try {
                    await api.put('/koyambedu/admin/dev-settings/order-minimum', {
                      platformFeeDiscount: {
                        type:  orderMinSettings?.platformFeeDiscount?.type || 'flat',
                        value: Number(orderMinSettings?.platformFeeDiscount?.value ?? 0),
                      },
                    });
                    const { data } = await api.get('/koyambedu/admin/dev-settings/order-minimum');
                    setOrderMinSettings(data);
                    toast.success('Platform fee discount saved');
                  } catch (err) { toast.error(err?.response?.data?.message || 'Failed to update'); }
                  finally { setOrderMinSaving(false); }
                }}
                className="shrink-0 bg-emerald-600 text-white font-bold text-xs px-4 py-2 rounded-xl disabled:opacity-50 active:scale-95 transition">
                {orderMinSaving ? 'Saving…' : 'Save'}
              </button>
            </div>
            <p className="text-[11px] text-gray-400">
              Example: {orderMinSettings?.platformFeeDiscount?.type === 'percent'
                ? `${orderMinSettings?.platformFeeDiscount?.value || 0}% off the platform fee`
                : `₹${orderMinSettings?.platformFeeDiscount?.value || 0} off the platform fee`} once the cart reaches ₹{orderMinSettings?.value ?? 799} — applies automatically at checkout, no coupon code needed.
            </p>
          </div>

          <HomePicksManager />
          <AiAssistantToggle />
          <OffersSettings />
          <GlobalFeeWaiver />

          {/* Audit Log */}
          <div className="bg-white rounded-2xl border border-gray-200 p-4">
            <h3 className="font-bold text-gray-700 text-sm mb-3">📋 Audit Log</h3>
            {devLoading && <div className="flex justify-center py-4"><div className="w-6 h-6 border-4 border-orange-400 border-t-transparent rounded-full animate-spin" /></div>}
            {!devLoading && (!devSettings?.auditLog || devSettings.auditLog.length === 0) && (
              <p className="text-xs text-gray-400 text-center py-4">No activity yet. Changes to Payment Test Mode will appear here.</p>
            )}
            {!devLoading && devSettings?.auditLog?.length > 0 && (
              <div className="space-y-2">
                {devSettings.auditLog.map((entry, idx) => (
                  <div key={idx} className={`flex items-center gap-3 p-3 rounded-xl text-xs border ${
                    entry.action === 'enabled'  ? 'bg-orange-50 border-orange-100' :
                    entry.action === 'disabled' ? 'bg-green-50 border-green-100' :
                                                  'bg-gray-50 border-gray-100'
                  }`}>
                    <span className="text-base shrink-0">
                      {entry.action === 'enabled' ? '🟠' : entry.action === 'disabled' ? '🟢' : '⏰'}
                    </span>
                    <div className="flex-1 min-w-0">
                      <p className="font-bold text-gray-800 capitalize">{entry.action}</p>
                      <p className="text-gray-500">by {entry.byName || 'Unknown'}</p>
                      {entry.expiresAt && (
                        <p className="text-gray-400">expires {new Date(entry.expiresAt).toLocaleString('en-IN')}</p>
                      )}
                    </div>
                    <p className="text-gray-400 shrink-0 text-right">{new Date(entry.at).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Security note */}
          <div className="rounded-2xl p-4 text-xs text-gray-500 leading-snug"
            style={{ background: '#f8fafc', border: '1px solid #e2e8f0' }}>
            <p className="font-bold text-gray-600 mb-1">🔒 Security Notes</p>
            <p>• The backend validates this setting on every test payment request — hiding buttons on the frontend alone is not sufficient.</p>
            <p className="mt-1">• Test payment APIs return 403 when this mode is disabled, even if someone discovers the endpoint.</p>
            <p className="mt-1">• Only Super Admins can enable or disable this feature. Seller Admins have no access.</p>
          </div>

        </div>
      )}

      {/* ── WhatsApp Reply Modal ── */}
      {waReplyModal && (
        <div className="fixed inset-0 bg-black/50 z-[9997] flex items-end justify-center">
          <div className="bg-white rounded-t-3xl w-full max-w-lg p-5 space-y-4"
            style={{ paddingBottom: 'calc(1.25rem + env(safe-area-inset-bottom))' }}>
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-black text-green-700">💬 Reply via WhatsApp</h3>
                <p className="text-xs text-gray-400">
                  To: {waReplyModal.profileName || waReplyModal.from} ({waReplyModal.from})
                </p>
              </div>
              <button onClick={() => setWaReplyModal(null)} className="text-gray-400 text-xl font-bold leading-none">✕</button>
            </div>

            {/* Original message */}
            <div className="bg-gray-50 rounded-xl px-3 py-2.5 text-xs text-gray-500 leading-relaxed">
              <span className="font-bold text-gray-400 block mb-1">Customer said:</span>
              {waReplyModal.type === 'text' || waReplyModal.type === 'button'
                ? waReplyModal.text
                : `[${waReplyModal.type}]`}
            </div>

            {/* 24-hour warning */}
            {(Date.now() - new Date(waReplyModal.sentAt).getTime()) > 20 * 3_600_000 && (
              <div className="bg-orange-50 border border-orange-200 rounded-xl px-3 py-2 text-xs text-orange-700">
                ⚠️ Message is over 20 hours old. Replies only work within Meta's 24-hour window.
              </div>
            )}

            <textarea
              value={waReplyText}
              onChange={e => setWaReplyText(e.target.value)}
              placeholder="Type your reply…"
              rows={4}
              className="w-full border-2 border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:border-green-400 resize-none"
            />

            <div className="flex gap-3">
              <button
                onClick={() => setWaReplyModal(null)}
                className="flex-1 py-3 rounded-xl border-2 border-gray-200 text-gray-600 font-bold text-sm">
                Cancel
              </button>
              <button
                disabled={waReplying || !waReplyText.trim()}
                onClick={async () => {
                  setWaReplying(true);
                  try {
                    await api.post(`/koyambedu/admin/whatsapp/messages/${waReplyModal._id}/reply`, {
                      text: waReplyText.trim()
                    });
                    toast.success('Reply sent!');
                    // Update local state
                    setWaMsgs(m => m.map(x => x._id === waReplyModal._id
                      ? { ...x, isRead: true, repliedAt: new Date(), replyText: waReplyText.trim() }
                      : x
                    ));
                    if (!waReplyModal.isRead) setWaUnread(u => Math.max(0, u - 1));
                    setWaReplyModal(null);
                    setWaReplyText('');
                  } catch (err) {
                    toast.error(err?.response?.data?.message || 'Failed to send reply');
                  } finally {
                    setWaReplying(false);
                  }
                }}
                className="flex-1 py-3 rounded-xl bg-green-600 text-white font-bold text-sm disabled:opacity-40">
                {waReplying ? 'Sending…' : '📤 Send Reply'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Cancel Order Modal (Super Admin only) ── */}
      {cancelOrderModal && (
        <div className="fixed inset-0 bg-black/50 z-[9997] flex items-end justify-center">
          <div className="bg-white rounded-t-3xl w-full max-w-lg p-5 space-y-4"
            style={{ paddingBottom: 'calc(1.25rem + env(safe-area-inset-bottom))' }}>
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-black text-red-700">❌ Cancel Order</h3>
                <p className="text-xs text-gray-400">{cancelOrderModal.orderId}</p>
              </div>
              <button onClick={() => setCancelOrderModal(null)} className="text-gray-400 text-xl font-bold leading-none">✕</button>
            </div>

            <div className="bg-red-50 border border-red-200 rounded-xl p-3 text-xs text-red-700 space-y-1">
              <p className="font-bold">Cancelling this order will:</p>
              <p>• Mark order as Cancelled</p>
              <p>• Process full refund to customer wallet (if paid online)</p>
              <p>• Notify customer via WhatsApp</p>
              <p>• This action is irreversible</p>
            </div>

            <div>
              <label className="text-xs font-semibold text-red-600 mb-1 block">Cancellation Reason <span className="text-red-500">*</span></label>
              <textarea
                value={cancelReason} onChange={e => setCancelReason(e.target.value)} rows={3}
                placeholder="e.g. Seller unavailable, market closed, supply issue…"
                className="w-full border-2 border-red-200 rounded-xl px-3 py-2 text-sm focus:outline-none resize-none focus:border-red-400"
              />
            </div>

            <div className="flex gap-3">
              <button onClick={() => setCancelOrderModal(null)}
                className="flex-1 border-2 border-gray-200 text-gray-600 font-bold py-3 rounded-xl">
                Keep Order
              </button>
              <button onClick={handleCancelOrder} disabled={cancelling || !cancelReason.trim()}
                className="flex-1 bg-red-600 text-white font-bold py-3 rounded-xl disabled:opacity-50 transition active:scale-95">
                {cancelling ? 'Cancelling…' : 'Cancel Order'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Wallet Manual Credit / Debit modal ── */}
      {walletManualModal && (
        <div className="fixed inset-0 bg-black/50 z-[9996] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-sm p-5 space-y-3">
            <h3 className="font-bold text-gray-800">
              {walletManualModal.type === 'credit' ? '+ Manual Credit' : '− Manual Debit'}
            </h3>
            <p className="text-xs text-gray-500">{walletManualModal.user?.name} · {walletManualModal.user?.phone || walletManualModal.user?.email}</p>
            <div>
              <label className="text-xs font-semibold text-gray-600 block mb-1">Amount (₹)</label>
              <input type="number" min="1" value={walletManualAmt} onChange={e => setWalletManualAmt(e.target.value)}
                placeholder="e.g. 100"
                className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:border-green-500" />
            </div>
            <div>
              <label className="text-xs font-semibold text-gray-600 block mb-1">Reason (required)</label>
              <textarea value={walletManualReason} onChange={e => setWalletManualReason(e.target.value)} rows={2}
                placeholder="e.g. Goodwill adjustment for delayed delivery"
                className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none resize-none focus:border-green-500" />
            </div>
            <div className="flex gap-3">
              <button onClick={() => setWalletManualModal(null)}
                className="flex-1 border-2 border-gray-300 text-gray-600 font-bold py-2.5 rounded-xl">
                Cancel
              </button>
              <button
                disabled={walletManualSaving || !walletManualAmt || !walletManualReason.trim()}
                onClick={async () => {
                  setWalletManualSaving(true);
                  try {
                    const endpoint = walletManualModal.type === 'credit'
                      ? `/koyambedu/admin/wallets/${walletManualModal.walletId}/manual-credit`
                      : `/koyambedu/admin/wallets/${walletManualModal.walletId}/manual-debit`;
                    await api.post(endpoint, { amount: Number(walletManualAmt), reason: walletManualReason.trim() });
                    toast.success(walletManualModal.type === 'credit' ? `₹${walletManualAmt} credited` : `₹${walletManualAmt} debited`);
                    setWalletManualModal(null);
                    // Refresh wallets tab
                    setTimeout(() => loadTab('wallets'), 50);
                  } catch (err) {
                    toast.error(err?.response?.data?.message || 'Failed');
                  } finally {
                    setWalletManualSaving(false);
                  }
                }}
                className={`flex-1 text-white font-bold py-2.5 rounded-xl disabled:opacity-50 transition ${
                  walletManualModal.type === 'credit' ? 'bg-green-600 hover:bg-green-700' : 'bg-red-500 hover:bg-red-600'
                }`}>
                {walletManualSaving ? 'Processing…' : walletManualModal.type === 'credit' ? 'Credit Wallet' : 'Debit Wallet'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Reject reason modal ── */}
      {rejectModal && (
        <div className="fixed inset-0 bg-black/50 z-[9996] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-sm p-5 space-y-3">
            <h3 className="font-bold text-gray-800">Rejection Reason</h3>
            <textarea value={rejectReason} onChange={e => setRejectReason(e.target.value)} rows={3}
              placeholder="Enter reason for rejection..."
              className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none resize-none" />
            <div className="flex gap-3">
              <button onClick={() => setRejectModal(null)} className="flex-1 border-2 border-gray-300 text-gray-600 font-bold py-2.5 rounded-xl">Cancel</button>
              <button onClick={() => {
                if (rejectModal.type === 'seller') sellerAction(rejectModal.id, 'reject', rejectReason);
                else saAction(rejectModal.id, 'reject', rejectReason);
                setRejectModal(null);
              }} className="flex-1 bg-red-500 text-white font-bold py-2.5 rounded-xl hover:bg-red-600">
                Reject
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
