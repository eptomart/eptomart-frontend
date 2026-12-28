// ============================================
// EPTOMART EXPRESS — Store Manager Dashboard
// Everything a Store Manager needs day-to-day: fulfil incoming orders,
// toggle product/store availability, request more stock. Scoped entirely
// to their own store by the backend (protectExpressManager + req.manager).
// ============================================
import { confirmDialog } from '../../../utils/confirmDialog';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  FiZap, FiLogOut, FiGrid, FiPackage, FiToggleLeft, FiToggleRight,
  FiClipboard, FiPlus, FiTruck, FiAlertTriangle, FiFileText, FiCheckCircle,
  FiBluetooth, FiPrinter, FiBell,
} from 'react-icons/fi';
import OrderMapPin from '../../../components/express/OrderMapPin';
import OrderDetailBlock from '../../../components/express/OrderDetailBlock';
import PurchasesPanel from '../../../components/express/PurchasesPanel';
import WalletTopUp from '../../../components/express/WalletTopUp';
import OrderRowHeader from '../../../components/express/OrderRowHeader';
import OrderPhaseStepper from '../../../components/express/OrderPhaseStepper';
import { STATUS_LABEL, STATUS_COLOR, PHASES } from '../../../utils/expressPhases';
import usePersistedTab from '../../../utils/usePersistedTab';
import expressManagerApi, { getManagerToken, clearManagerToken, isMainLogin, getActAsStore, clearActAsStore } from '../../../utils/expressManagerApi';
import { OrderFilterBar, OrderSummary, LoadMore, useOrderSearch, downloadOrdersCsv, blankFilters } from '../../../components/express/OrderSearch';
import { OwnerOverview, OwnerCatalogTab, OwnerPricesTab, OwnerPOSTab, OwnerAccountsTab, OwnerTeamTab, OwnerDeliveryTab, OwnerGstTab } from './ExpressOwnerTabs';
import { isBluetoothSupported, connectPrinter, disconnectPrinter, isPrinterConnected, printPluList } from '../../../utils/expressThermalPrinter';

const TABS = [
  { key: 'orders',    label: 'Orders',    Icon: FiPackage },
  { key: 'products',  label: 'Products',  Icon: FiGrid },
  { key: 'inventory', label: 'Inventory', Icon: FiClipboard },
  { key: 'catalog',   label: 'Products', Icon: FiPlus },
  { key: 'prices',    label: 'Prices', Icon: FiToggleRight },
  { key: 'staff',     label: 'POS Users', Icon: FiClipboard },
  { key: 'purchases', label: 'Purchases & P&L', Icon: FiClipboard },
  { key: 'wallet',    label: 'Customer Wallet', Icon: FiBell },
  { key: 'accounts',  label: 'Accounts', Icon: FiFileText },
  { key: 'delivery',  label: 'Delivery', Icon: FiTruck },
  { key: 'team',      label: 'Team & Alerts', Icon: FiBell },
  { key: 'gst',       label: 'GST & Invoice', Icon: FiFileText },
];

// Which tabs each store role may open (backend enforces the same rules)
const ROLE_TABS = {
  owner:      ['orders', 'catalog', 'prices', 'staff', 'purchases', 'wallet', 'accounts', 'delivery', 'team', 'gst'],
  manager:   ['orders', 'products', 'inventory'],
  accountant: ['orders', 'accounts'],
};

export default function ExpressManagerDashboard() {
  const navigate = useNavigate();
  const [tab, setTab] = usePersistedTab('manager', 'orders');
  const [manager, setManager] = useState(null);
  const [store, setStore] = useState(null);
  const [stats, setStats] = useState(null);
  const actAs = getActAsStore();
  const role = manager?.role || 'owner';
  const allowed = ROLE_TABS[role] || ROLE_TABS.owner;
  const visibleTabs = TABS.filter(t => allowed.includes(t.key));
  // Bluetooth thermal printer — same shared connection as Koyambedu Daily's
  // Printer tab and the Express admin panel. Connect once here before the
  // shift starts, then print the PLU code-reference sheet for the counter.
  const [printerConnected, setPrinterConnected] = useState(isPrinterConnected());
  const [connectingPrinter, setConnectingPrinter] = useState(false);
  const [printingList, setPrintingList] = useState(false);
  // Koyambedu Express store: how many items need a price review vs Koyambedu Daily (badge on the Prices tab)
  const [priceReviewCount, setPriceReviewCount] = useState(0);
  useEffect(() => { if (!getManagerToken()) return; expressManagerApi.get('/owner/price-review').then(({ data }) => setPriceReviewCount(data.enabled ? data.count : 0)).catch(() => {}); }, [tab]);

  useEffect(() => {
    if (!getManagerToken()) { navigate('/login'); return; }
    expressManagerApi.get('/me').then(({ data }) => { setManager(data.manager); const r = data.manager?.role || 'owner'; if (r === 'owner' && !new URLSearchParams(window.location.search).get('classic')) { navigate('/express/owner', { replace: true }); return; } if (!(ROLE_TABS[r] || []).includes('orders')) setTab((ROLE_TABS[r] || ['orders'])[0]); }).catch(() => {});
    expressManagerApi.get('/store').then(({ data }) => setStore(data.store)).catch(() => {});
    expressManagerApi.get('/dashboard').then(({ data }) => setStats(data.stats)).catch(() => {});
  }, []);

  const toggleStore = async () => {
    try {
      const { data } = await expressManagerApi.patch('/store/toggle');
      setStore(data.store);
      toast.success(data.store.isActive ? 'Store turned ON' : 'Store turned OFF');
    } catch { toast.error('Failed to update store status'); }
  };

  const logout = () => {
    // Signed in with the normal Eptomart login → just go back to Profile (stay logged in)
    if (actAs) { clearActAsStore(); navigate('/admin/express'); return; }
    if (isMainLogin()) { navigate('/profile'); return; }
    clearManagerToken(); navigate('/express/manager/login');
  };

  const togglePrinterConnection = async () => {
    if (printerConnected) { disconnectPrinter(); setPrinterConnected(false); return; }
    if (!isBluetoothSupported()) return toast.error('Web Bluetooth is not supported in this browser — use Chrome/Edge on Android, Windows, macOS or ChromeOS.');
    setConnectingPrinter(true);
    try {
      const { name } = await connectPrinter();
      setPrinterConnected(true);
      toast.success(`Connected to ${name}`);
    } catch (err) {
      toast.error(err?.message || 'Failed to connect to printer');
    } finally {
      setConnectingPrinter(false);
    }
  };

  const printCodeList = async () => {
    setPrintingList(true);
    try {
      const { data } = await expressManagerApi.get('/products/print-list');
      await printPluList(data.products || [], store?.name);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to print code list');
    } finally {
      setPrintingList(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 fit-screen">
      {actAs && (
        <div className="bg-amber-100 border-b border-amber-300 px-4 py-2 text-xs text-amber-900 flex items-center justify-between gap-2">
          <span>👁 Admin view — you are seeing and managing <b>{actAs.name}</b> exactly as its owner does.</span>
          <button onClick={() => { clearActAsStore(); navigate('/admin/express'); }} className="px-3 py-1 rounded-lg bg-amber-600 text-white font-bold shrink-0">Exit</button>
        </div>
      )}
      <header className="bg-white border-b px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <FiZap className="text-amber-500" size={18} />
          <div>
            <p className="font-bold text-gray-800 text-sm">{store?.name || 'Loading…'}</p>
            <p className="text-xs text-gray-400">{manager?.name}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {store && (
            <button onClick={toggleStore}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold ${store.isActive ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
              {store.isActive ? <FiToggleRight size={14} /> : <FiToggleLeft size={14} />} {store.isActive ? 'Store ON' : 'Store OFF'}
            </button>
          )}
          <button onClick={togglePrinterConnection} disabled={connectingPrinter}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold disabled:opacity-50 ${printerConnected ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
            <FiBluetooth size={14} /> {connectingPrinter ? 'Connecting…' : printerConnected ? 'Printer Connected' : 'Connect Printer'}
          </button>
          <button onClick={printCodeList} disabled={printingList} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gray-100 text-gray-600 text-xs font-bold disabled:opacity-50">
            <FiPrinter size={14} /> {printingList ? 'Printing…' : 'Print Code List'}
          </button>
          <button onClick={logout} className="p-2 rounded-lg hover:bg-gray-100 text-gray-500"><FiLogOut size={16} /></button>
        </div>
      </header>

      <div className="p-4 max-w-3xl mx-auto">
        {(role === 'owner' || role === 'accountant') && <OwnerOverview />}
        {stats && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
            {[
              ['Pending', stats.pendingOrders],
              ["Today's Orders", stats.todayOrders],
              ['Delivered Today', stats.deliveredToday],
              ['Low Stock', stats.lowStockCount],
            ].map(([label, val]) => (
              <div key={label} className="bg-white border rounded-xl p-3">
                <p className="text-xs text-gray-400">{label}</p>
                <p className="text-lg font-black text-indigo-900">{val}</p>
              </div>
            ))}
          </div>
        )}

        <div className="flex flex-wrap gap-1 rounded-xl p-1 mb-4 w-fit bg-indigo-50">
          {visibleTabs.map(t => (
            <button key={t.key} onClick={() => setTab(t.key)}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-bold transition-colors"
              style={tab === t.key ? { background: '#fff', color: '#3730a3' } : { color: '#6b7280' }}>
              <t.Icon size={14} /> {t.label}
              {t.key === 'prices' && priceReviewCount > 0 && <span className="ml-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-black flex items-center justify-center animate-pulse">{priceReviewCount}</span>}
            </button>
          ))}
        </div>

        {tab === 'orders'    && <OrdersTab readOnly={role === 'accountant'} />}
        {tab === 'products'  && <ProductsTab />}
        {tab === 'inventory' && <InventoryTab />}
        {tab === 'catalog'   && <OwnerCatalogTab />}
        {tab === 'prices'    && <OwnerPricesTab />}
        {tab === 'staff'     && <OwnerPOSTab />}
        {tab === 'purchases' && <PurchasesPanel />}
        {tab === 'wallet'    && <WalletTopUp mode="owner" />}
        {tab === 'accounts'  && <OwnerAccountsTab />}
        {tab === 'delivery'  && <OwnerDeliveryTab />}
        {tab === 'team'      && <OwnerTeamTab />}
        {tab === 'gst'       && <OwnerGstTab />}
      </div>
    </div>
  );
}

export function OrdersTab({ readOnly = false }) {
  const [expenseForm, setExpenseForm] = useState({}); // orderId -> { partner, amount }
  // Store-level orders: the backend scopes this to the caller's own store.
  const [filters, setFilters] = useState({ ...blankFilters });
  // Sub-stores of this store (owners only; stays empty — and the filter hidden — when the store has none)
  const [subStoreList, setSubStoreList] = useState([]);
  useEffect(() => { expressManagerApi.get('/owner/sub-stores').then(({ data }) => setSubStoreList(data.config?.enabled ? data.config.assignments : [])).catch(() => {}); }, []);
  const { orders, summary, total, hasMore, loading, reload: load, loadMore } = useOrderSearch(expressManagerApi, '/orders', filters);

  // Move an order to a later phase. Going out for delivery asks for the rider (name + mobile, remembered for next time).
  const [riderFor, setRiderFor] = useState(null); // { order, status }
  const [rider, setRider] = useState(() => { try { return JSON.parse(localStorage.getItem('express_last_rider') || '{}'); } catch { return {}; } });
  const setPhase = async (order, status, extra = {}) => {
    try {
      await expressManagerApi.patch(`/orders/${order._id}/status`, { status, ...extra });
      toast.success(`Order marked ${(STATUS_LABEL[status] || status).toLowerCase()}`);
      setRiderFor(null); load();
    } catch (e) { toast.error(e?.response?.data?.message || 'Failed to update order'); }
  };
  // Any status can be chosen from the dropdown (forward or back). Going out for delivery asks for the rider first.
  const advance = (order, status) => {
    const next = status;
    if (!next || next === order.orderStatus) return;
    if (next === 'out_for_delivery') { setRiderFor({ order, status: next }); return; }
    setPhase(order, next);
  };
  const [openId, setOpenId] = useState(null);   // only one order is expanded at a time
  const sendOut = () => {
    try { localStorage.setItem('express_last_rider', JSON.stringify(rider)); } catch { /* ignore */ }
    setPhase(riderFor.order, 'out_for_delivery', { riderName: rider.name || '', riderPhone: rider.phone || '' });
  };

  const saveExpense = async (orderId) => {
    const form = expenseForm[orderId];
    if (!form?.amount) return toast.error('Enter the delivery amount');
    try {
      await expressManagerApi.patch(`/orders/${orderId}/delivery-expense`, form);
      toast.success('Delivery expense recorded');
      load();
    } catch { toast.error('Failed to record expense'); }
  };

  return (
    <div className="grid gap-3">
      <div>
        <OrderFilterBar filters={filters} onChange={setFilters} subStores={subStoreList} onExport={() => downloadOrdersCsv(expressManagerApi, '/orders-export', filters)} />
        <OrderSummary summary={summary} total={total} />
      </div>
      {orders.map(o => (
        <div key={o._id} className="bg-white border rounded-xl p-4">
          <OrderRowHeader order={o} open={openId === o._id} onToggle={() => setOpenId(id => id === o._id ? null : o._id)}
            statusLabel={STATUS_LABEL[o.orderStatus] || o.orderStatus.replace(/_/g, ' ')} statusClass={STATUS_COLOR[o.orderStatus] || 'bg-indigo-100 text-indigo-700'} />
          {openId === o._id && <div className="mt-3 pt-3 border-t">
          <OrderPhaseStepper order={o} />
          <p className="text-xs text-gray-500 mb-1">{o.buyer?.name} · {o.buyer?.phone}</p>
          {(o.notes && /^Gift message:/i.test(o.notes)) && (
            <p className="text-[12px] bg-pink-50 border border-pink-200 rounded-lg px-2 py-1.5 mb-1.5 text-pink-900">🎁 {o.notes}</p>
          )}
          {(o.deliveryAddress?.landmark || o.deliveryInstructions?.length > 0 || o.deliveryNote || o.substitutionPref) && (
            <div className="text-[11px] bg-amber-50 border border-amber-100 rounded-lg px-2 py-1.5 mb-1.5 text-amber-900 space-y-0.5">
              {o.deliveryAddress?.landmark && <p>📍 {o.deliveryAddress.landmark}</p>}
              {(o.deliveryInstructions?.length > 0 || o.deliveryNote) && <p>🚪 {[...(o.deliveryInstructions || []).map(k => ({ leave_at_door: 'Leave at door', call_before: 'Call before arriving', no_bell: "Don't ring bell", hand_to_me: 'Hand to customer', security: 'Give to security' }[k] || k)), o.deliveryNote].filter(Boolean).join(' · ')}</p>}
              {o.substitutionPref && <p>🔁 If unavailable: <b>{{ similar: 'replace with similar', call: 'call the customer', remove: 'remove the item' }[o.substitutionPref]}</b></p>}
            </div>
          )}
          <OrderMapPin order={o} />
          <div className="mb-3"><OrderDetailBlock order={o} /></div>
          <p className="font-bold text-sm text-gray-800 mb-1">Total: ₹{o.pricing?.total}{o.pricing?.refundedAmount > 0 && <span className="text-red-500 font-semibold"> · refunded ₹{o.pricing.refundedAmount}</span>}</p>
          <p className="text-[11px] text-gray-400 mb-3">Customer refund choice: {o.refundPreference === 'source' ? 'Original payment' : 'Wallet'}</p>
          {!readOnly && <DeclinePanel order={o} onDone={load} />}
          {o.paymentStatus === 'paid' && <a href={`/express/invoice/${o.orderId}`} target="_blank" rel="noreferrer" className="inline-block mb-2 mr-2 text-xs font-bold text-indigo-600 underline">View invoice</a>}

          {o.rider?.name && <p className="text-xs text-gray-600 mb-2">🛵 Rider: <b>{o.rider.name}</b>{o.rider.phone ? <> · <a href={`tel:${o.rider.phone}`} className="text-indigo-600 underline">{o.rider.phone}</a></> : null}</p>}
          {!readOnly && o.orderStatus !== 'cancelled' && (
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <label className="text-xs font-bold text-gray-600">Order status</label>
              <select value={o.orderStatus} onChange={e => advance(o, e.target.value)} className="border border-indigo-300 rounded-lg px-2.5 py-1.5 text-sm font-semibold text-indigo-800 bg-white">
                {PHASES.map(p => <option key={p.key} value={p.key}>{p.label}</option>)}
              </select>
              {o.orderStatus === 'placed' && <button onClick={() => advance(o, 'confirmed')} className="px-3 py-1.5 rounded-lg bg-green-600 text-white text-xs font-bold">Confirm order</button>}
            </div>
          )}
          {riderFor?.order._id === o._id && (
            <div className="mb-2 border border-indigo-200 bg-indigo-50 rounded-xl p-3 grid gap-2">
              <p className="text-xs font-bold text-indigo-900">Who is delivering this order?</p>
              <div className="grid grid-cols-2 gap-2">
                <input placeholder="Rider name" value={rider.name || ''} onChange={e => setRider(r => ({ ...r, name: e.target.value }))} className="border rounded-lg px-2.5 py-2 text-sm bg-white" />
                <input placeholder="Rider mobile" inputMode="numeric" value={rider.phone || ''} onChange={e => setRider(r => ({ ...r, phone: e.target.value }))} className="border rounded-lg px-2.5 py-2 text-sm bg-white" />
              </div>
              <div className="flex gap-2">
                <button onClick={sendOut} className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-bold">Send out for delivery</button>
                <button onClick={() => setRiderFor(null)} className="px-3 py-1.5 rounded-lg border text-xs">Cancel</button>
              </div>
              <p className="text-[11px] text-indigo-700">The customer sees the rider's name and number. You can leave them blank.</p>
            </div>
          )}

          {!readOnly && <div className="flex items-center gap-2 pt-2 border-t mt-2">
            <FiTruck className="text-gray-400" size={14} />
            <input placeholder="Delivery partner" value={expenseForm[o._id]?.partner || o.deliveryExpense?.partner || ''}
              onChange={e => setExpenseForm(f => ({ ...f, [o._id]: { ...f[o._id], partner: e.target.value } }))}
              className="border rounded-lg px-2 py-1 text-xs w-28" />
            <input placeholder="₹ amount" type="number" value={expenseForm[o._id]?.amount ?? o.deliveryExpense?.amount ?? ''}
              onChange={e => setExpenseForm(f => ({ ...f, [o._id]: { ...f[o._id], amount: e.target.value } }))}
              className="border rounded-lg px-2 py-1 text-xs w-20" />
            <button onClick={() => saveExpense(o._id)} className="px-2 py-1 rounded-lg border text-xs font-semibold">Save</button>
          </div>}
          </div>}
        </div>
      ))}
      {loading && orders.length === 0 && <p className="text-sm text-gray-400">Loading…</p>}
      {!loading && orders.length === 0 && <p className="text-sm text-gray-400">No orders match these filters.</p>}
      <LoadMore hasMore={hasMore} shown={orders.length} total={total} onClick={loadMore} />
    </div>
  );
}

// Decline unavailable items → refund to the customer's chosen destination
export function DeclinePanel({ order, onDone, client = expressManagerApi, base = '' }) {
  const [open, setOpen] = useState(false);
  const [sel, setSel] = useState([]);
  const [code, setCode] = useState('out_of_stock');
  const [reason, setReason] = useState('');
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);
  const canDecline = order.paymentStatus === 'paid' && ['placed', 'confirmed', 'preparing', 'packed'].includes(order.orderStatus);
  const active = (order.items || []).filter(i => i.status !== 'declined');
  if (!canDecline || active.length === 0) return null;

  const toggle = async (id) => {
    const next = sel.includes(id) ? sel.filter(x => x !== id) : [...sel, id];
    setSel(next); setPreview(null);
    if (!next.length) return;
    try {
      const { data } = await client.get(`${base}/orders/${order._id}/decline-preview`, { params: { itemIds: next.join(',') } });
      setPreview(data);
    } catch { /* preview is advisory */ }
  };

  const submit = async () => {
    if (!sel.length) return toast.error('Select the items that are not available');
    if (code === 'other' && !reason.trim()) return toast.error('Please give a reason');
    if (!(await confirmDialog(`Decline ${sel.length} item(s) and refund ₹${preview?.amount ?? ''} to the customer's ${order.refundPreference === 'source' ? 'original payment method' : 'wallet'}?`, { okText: 'Decline & refund' }))) return;
    setBusy(true);
    try {
      const { data } = await client.post(`${base}/orders/${order._id}/decline-items`, { itemIds: sel, code, reason: reason.trim() });
      const r = data.refund;
      toast.success(`Refunded ₹${r.amount}${r.toSource ? ` (₹${r.toSource} to source)` : ''}${r.toWallet ? ` (₹${r.toWallet} to wallet)` : ''}${r.fallback ? ' — source refund failed, credited to wallet' : ''}`);
      setOpen(false); setSel([]); setPreview(null); setReason('');
      onDone();
    } catch (err) { toast.error(err?.response?.data?.message || 'Failed to decline items'); }
    finally { setBusy(false); }
  };

  if (!open) return <button onClick={() => setOpen(true)} className="mb-2 mr-2 px-3 py-1.5 rounded-lg border border-red-300 text-red-600 text-xs font-bold">Decline unavailable items</button>;
  return (
    <div className="mb-3 border border-red-200 bg-red-50 rounded-xl p-3">
      <p className="text-xs font-bold text-red-700 mb-2">Select items that cannot be supplied</p>
      {active.map(it => (
        <label key={it._id} className="flex items-center gap-2 text-xs text-gray-700 py-0.5">
          <input type="checkbox" checked={sel.includes(it._id)} onChange={() => toggle(it._id)} /> {it.name} × {it.quantity} — ₹{it.lineTotal}
        </label>
      ))}
      <div className="flex gap-2 mt-2">
        <select value={code} onChange={e => setCode(e.target.value)} className="border rounded-lg px-2 py-1 text-xs bg-white">
          <option value="out_of_stock">Out of stock</option>
          <option value="quality">Quality issue</option>
          <option value="other">Other</option>
        </select>
        <input value={reason} onChange={e => setReason(e.target.value)} placeholder="Reason (shown to customer)" className="flex-1 border rounded-lg px-2 py-1 text-xs" />
      </div>
      {preview && (
        <p className="text-xs text-gray-700 mt-2">
          Refund <b>₹{preview.amount}</b> → {preview.refundPreference === 'source' ? <>customer's <b>original payment</b></> : <>credited to the customer's <b>Eptomart wallet</b> (they can use it at checkout or send it to their original payment)</>}
          {preview.paidByWallet > 0 && <> (₹{preview.paidByWallet} was paid from wallet and returns to wallet)</>}
          {preview.isDemo && <> · demo order</>}
          {preview.note && <span className="block text-red-600 mt-1">{preview.note}</span>}
        </p>
      )}
      <div className="flex gap-2 mt-2">
        <button onClick={submit} disabled={busy || !sel.length} className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-bold disabled:opacity-50">{busy ? 'Refunding…' : 'Decline & refund'}</button>
        <button onClick={() => { setOpen(false); setSel([]); setPreview(null); }} className="px-3 py-1.5 rounded-lg border text-xs font-semibold">Cancel</button>
      </div>
    </div>
  );
}

export function ProductsTab() {
  const [storeProducts, setStoreProducts] = useState([]);
  const [lossOpenId, setLossOpenId] = useState(null);
  const [lossForm, setLossForm] = useState({ qty: '', reason: '' });
  const [submittingLoss, setSubmittingLoss] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [logs, setLogs] = useState([]);
  const [pendingAcks, setPendingAcks] = useState([]);
  const [ackingId, setAckingId] = useState(null);

  const load = () => expressManagerApi.get('/products').then(({ data }) => setStoreProducts(data.storeProducts || [])).catch(() => {});
  useEffect(() => { load(); }, []);

  const loadLogs = () => expressManagerApi.get('/stock-logs').then(({ data }) => setLogs(data.logs || [])).catch(() => {});
  useEffect(() => { if (reportOpen) loadLogs(); }, [reportOpen]);

  // Stock the Admin added at any point is "pending acknowledgement" until
  // the Store Manager confirms it physically arrived — reuses the same
  // ExpressStockLog entries shown in the Stock Report above, just filtered
  // to un-acknowledged admin additions.
  const loadPendingAcks = () => expressManagerApi.get('/stock-logs/pending-ack').then(({ data }) => setPendingAcks(data.logs || [])).catch(() => {});
  useEffect(() => { loadPendingAcks(); }, []);

  const acknowledge = async (logId) => {
    setAckingId(logId);
    try {
      await expressManagerApi.post(`/stock-logs/${logId}/acknowledge`);
      toast.success('Inventory acknowledged');
      loadPendingAcks();
      if (reportOpen) loadLogs();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to acknowledge inventory');
    } finally {
      setAckingId(null);
    }
  };

  const toggle = async (sp) => {
    try {
      await expressManagerApi.patch(`/products/${sp._id}/toggle`);
      load();
    } catch { toast.error('Failed to update product'); }
  };

  const openLoss = (sp) => { setLossOpenId(sp._id); setLossForm({ qty: '', reason: '' }); };

  const submitLoss = async (sp) => {
    const qty = Number(lossForm.qty);
    if (!Number.isFinite(qty) || qty <= 0) return toast.error('Enter a quantity greater than 0');
    if (!lossForm.reason.trim()) return toast.error('A reason is required (e.g. spoilage, damage)');
    setSubmittingLoss(true);
    try {
      await expressManagerApi.post(`/products/${sp._id}/loss`, { qty, reason: lossForm.reason.trim() });
      toast.success('Loss recorded');
      setLossOpenId(null);
      load();
      if (reportOpen) loadLogs();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to record loss');
    } finally {
      setSubmittingLoss(false);
    }
  };

  return (
    <div>
      {pendingAcks.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 mb-4">
          <p className="text-xs font-bold text-amber-800 mb-2 flex items-center gap-1.5">
            <FiAlertTriangle size={13} /> Inventory pending your acknowledgement ({pendingAcks.length})
          </p>
          <div className="grid gap-2">
            {pendingAcks.map(l => (
              <div key={l._id} className="flex items-center justify-between bg-white rounded-lg px-3 py-2">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-gray-700 truncate">
                    {l.product?.koyambeduProduct?.name || l.product?.name || 'Product'} — <span className="text-green-600">+{l.qty}</span>
                  </p>
                  <p className="text-[11px] text-gray-400">Added by {l.actorName} on {new Date(l.createdAt).toLocaleString('en-IN')}</p>
                </div>
                <button onClick={() => acknowledge(l._id)} disabled={ackingId === l._id}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-green-600 text-white text-xs font-bold disabled:opacity-50 shrink-0">
                  <FiCheckCircle size={12} /> {ackingId === l._id ? 'Saving…' : 'Acknowledge'}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <button onClick={() => setReportOpen(o => !o)} className="flex items-center gap-1.5 mb-3 text-xs font-semibold text-indigo-600">
        <FiFileText size={13} /> {reportOpen ? 'Hide' : 'View'} My Stock Report
      </button>

      {reportOpen && (
        <div className="bg-white border rounded-xl divide-y mb-4 max-h-56 overflow-y-auto">
          {logs.map(l => (
            <div key={l._id} className="flex items-center justify-between px-3 py-2 text-xs">
              <div className="min-w-0">
                <p className="font-semibold text-gray-700 truncate">
                  {l.product?.koyambeduProduct?.name || l.product?.name || 'Product'} —{' '}
                  <span className={l.type === 'addition' ? 'text-green-600' : 'text-red-600'}>{l.type === 'addition' ? '+' : '−'}{l.qty}</span>
                </p>
                <p className="text-gray-400">{l.actorName}{l.reason ? ` — ${l.reason}` : ''}</p>
              </div>
              <span className="text-gray-400 shrink-0 ml-2">{new Date(l.createdAt).toLocaleString('en-IN')}</span>
            </div>
          ))}
          {logs.length === 0 && <p className="text-sm text-gray-400 px-3 py-3">No stock movements yet.</p>}
        </div>
      )}

      <div className="grid gap-2">
        {storeProducts.map(sp => (
          <div key={sp._id} className="bg-white border rounded-xl p-3">
            <div className="flex items-center justify-between">
              <div>
                <p className="font-bold text-sm text-gray-800">{sp.product?.koyambeduProduct?.name || sp.product?.name}</p>
                <p className="text-xs text-gray-400">Stock: {sp.stockQty} {sp.product?.unit}</p>
              </div>
              <div className="flex items-center gap-2">
                <button onClick={() => openLoss(sp)} className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-red-50 text-red-600 text-xs font-bold">
                  <FiAlertTriangle size={12} /> Report Loss
                </button>
                <button onClick={() => toggle(sp)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold ${sp.isAvailable ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
                  {sp.isAvailable ? <FiToggleRight size={14} /> : <FiToggleLeft size={14} />} {sp.isAvailable ? 'ON' : 'OFF'}
                </button>
              </div>
            </div>

            {lossOpenId === sp._id && (
              <div className="mt-3 pt-3 border-t flex flex-wrap items-center gap-2">
                <input type="number" min="0" placeholder="Qty lost" value={lossForm.qty}
                  onChange={e => setLossForm(f => ({ ...f, qty: e.target.value }))}
                  className="w-24 border rounded-lg px-2 py-1.5 text-xs" />
                <input placeholder="Reason (spoilage, damage…)" value={lossForm.reason}
                  onChange={e => setLossForm(f => ({ ...f, reason: e.target.value }))}
                  className="flex-1 min-w-[140px] border rounded-lg px-2 py-1.5 text-xs" />
                <button onClick={() => submitLoss(sp)} disabled={submittingLoss}
                  className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-bold disabled:opacity-50">
                  {submittingLoss ? 'Saving…' : 'Submit'}
                </button>
                <button onClick={() => setLossOpenId(null)} className="px-2 py-1.5 rounded-lg border text-xs font-semibold">Cancel</button>
              </div>
            )}
          </div>
        ))}
        {storeProducts.length === 0 && <p className="text-sm text-gray-400">No products assigned to your store yet — ask Admin to allocate inventory.</p>}
      </div>
    </div>
  );
}

export function InventoryTab() {
  const [requests, setRequests] = useState([]);
  const [products, setProducts] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [items, setItems] = useState([{ product: '', requestedQty: '' }]);

  const load = () => {
    expressManagerApi.get('/inventory-requests').then(({ data }) => setRequests(data.requests || [])).catch(() => {});
    expressManagerApi.get('/products').then(({ data }) => setProducts((data.storeProducts || []).map(sp => sp.product).filter(Boolean))).catch(() => {});
  };
  useEffect(() => { load(); }, []);

  const submit = async (e) => {
    e.preventDefault();
    const valid = items.filter(i => i.product && i.requestedQty);
    if (valid.length === 0) return toast.error('Add at least one item');
    try {
      await expressManagerApi.post('/inventory-requests', { items: valid });
      toast.success('Request submitted to Admin');
      setItems([{ product: '', requestedQty: '' }]);
      setShowForm(false);
      load();
    } catch { toast.error('Failed to submit request'); }
  };

  return (
    <div>
      <button onClick={() => setShowForm(s => !s)} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-sm font-semibold mb-3">
        <FiPlus size={14} /> Request Stock
      </button>

      {showForm && (
        <form onSubmit={submit} className="bg-white border rounded-xl p-4 mb-4 grid gap-2">
          {items.map((it, i) => (
            <div key={i} className="flex gap-2">
              <select value={it.product} onChange={e => setItems(arr => arr.map((x, j) => j === i ? { ...x, product: e.target.value } : x))}
                className="border rounded-lg px-2 py-1.5 text-sm flex-1">
                <option value="">Select product…</option>
                {products.map(p => <option key={p._id} value={p._id}>{p.koyambeduProduct?.name || p.name}</option>)}
              </select>
              <input placeholder="Qty" type="number" value={it.requestedQty}
                onChange={e => setItems(arr => arr.map((x, j) => j === i ? { ...x, requestedQty: e.target.value } : x))}
                className="border rounded-lg px-2 py-1.5 text-sm w-24" />
            </div>
          ))}
          <button type="button" onClick={() => setItems(arr => [...arr, { product: '', requestedQty: '' }])} className="text-xs font-semibold text-indigo-600 text-left">
            + Add another item
          </button>
          <button type="submit" className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-semibold">Submit Request</button>
        </form>
      )}

      <div className="grid gap-2">
        {requests.map(r => (
          <div key={r._id} className="bg-white border rounded-xl p-3">
            <div className="flex items-center justify-between mb-1">
              <p className="text-xs text-gray-400">{new Date(r.createdAt).toLocaleString('en-IN')}</p>
              <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                r.status === 'pending' ? 'bg-amber-100 text-amber-700' :
                r.status === 'approved' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>{r.status}</span>
            </div>
            <ul className="text-xs text-gray-600">
              {r.items?.map((it, i) => <li key={i}>{it.product?.koyambeduProduct?.name || it.product?.name} — {it.requestedQty} requested{it.allocatedQty != null ? `, ${it.allocatedQty} allocated` : ''}</li>)}
            </ul>
          </div>
        ))}
        {requests.length === 0 && <p className="text-sm text-gray-400">No inventory requests yet.</p>}
      </div>
    </div>
  );
}
