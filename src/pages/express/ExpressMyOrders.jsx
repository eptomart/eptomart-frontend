// ============================================
// EPTOMART EXPRESS — My Orders
// Order list with declined items, refunds (wallet / original payment),
// the customer's refund choice, wallet balance and the store's GST invoice.
// ============================================
import { confirmDialog } from '../../utils/confirmDialog';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { FiSearch, FiZap, FiPackage, FiFileText, FiChevronDown, FiClock, FiMapPin } from 'react-icons/fi';
import { slotText, addressText, money } from '../../utils/expressOrderFormat';
import api from '../../utils/api';
import RateOrder from '../../components/express/RateOrder';
import OrderPhaseStepper from '../../components/express/OrderPhaseStepper';
import { STATUS_LABEL, STATUS_COLOR } from '../../utils/expressPhases';

export default function ExpressMyOrders() {
  const [orders, setOrders] = useState(null);
  const [wallet, setWallet] = useState(null);
  const [view, setView] = useState('active');   // 'active' | 'past'
  const [openId, setOpenId] = useState(null);   // one order's details open at a time

  const load = () => {
    api.get('/express/my-orders').then(async ({ data }) => {
      const list = data.orders || []; setOrders(list);
      // Any recent online order still "payment pending" is re-checked with Razorpay, so a paid order never needs manual verification
      const stuck = list.filter(o => o.paymentStatus !== 'paid' && o.orderStatus !== 'cancelled' && o.razorpayOrderId && !/^(demo|wallet)_/.test(o.razorpayOrderId) && Date.now() - new Date(o.createdAt).getTime() < 48 * 3600 * 1000);
      if (!stuck.length) return;
      const res = await Promise.all(stuck.slice(0, 5).map(o => api.post(`/express/orders/${o._id}/sync-payment`).then(r => r.data).catch(() => null)));
      if (res.some(r => r?.paymentStatus === 'paid')) api.get('/express/my-orders').then(({ data: d }) => setOrders(d.orders || [])).catch(() => {});
    }).catch(() => setOrders([]));
    api.get('/express/wallet').then(({ data }) => setWallet(data)).catch(() => {});
  };
  useEffect(() => { load(); }, []);

  const navigate = useNavigate();
  const [busyId, setBusyId] = useState(null);
  const reorder = async (o) => {
    setBusyId(o._id);
    try {
      const { data } = await api.post(`/express/orders/${o._id}/reorder`);
      if (data.skipped?.length) toast(`${data.added.length} added. Not available now: ${data.skipped.map(s => s.split(' — ')[0]).join(', ')}`, { duration: 6000 });
      else toast.success('Items added to your cart');
      if (data.added.length) navigate('/express/checkout');
    } catch (e) { toast.error(e?.response?.data?.message || 'Could not reorder'); } finally { setBusyId(null); }
  };
  const saveAsList = async (o) => {
    const name = `Order ${o.orderId}`;
    try {
      await api.post('/express/lists', { name, store: o.store, items: (o.items || []).filter(i => i.status !== 'declined').map(i => ({ product: i.product, name: i.name, unit: i.unit, quantity: i.quantity })) });
      toast.success('Saved to your lists — find it on the Express shop');
    } catch { toast.error('Could not save list'); }
  };
  const [moving, setMoving] = useState(null);
  const sendToSource = async (o) => {
    if (!(await confirmDialog(`Send ₹${o.sourceRefundable} from your wallet back to your original payment? It takes about 5–7 working days and the amount leaves your wallet now.`, { okText: 'Send to source', danger: false }))) return;
    setMoving(o._id);
    try {
      const { data } = await api.post(`/express/orders/${o._id}/refund-to-source`);
      toast.success(data.message || 'Refund started');
      load();
    } catch (err) { toast.error(err?.response?.data?.message || 'Could not start the refund'); }
    finally { setMoving(null); }
  };

  return (
    <div className="max-w-2xl mx-auto p-4 fit-screen">
      <div className="flex items-center gap-2 mb-4">
        <FiZap className="text-amber-500" size={20} />
        <h1 className="text-xl font-black text-indigo-900">Eptomart Express — My Orders</h1>
        <Link to="/express?search=1" aria-label="Search Express" className="ml-auto w-9 h-9 rounded-full bg-indigo-50 flex items-center justify-center shrink-0"><FiSearch size={16} className="text-indigo-700" /></Link>
      </div>

      {wallet && (wallet.balance > 0 || wallet.transactions?.length > 0) && (
        <div className="bg-indigo-50 border border-indigo-100 rounded-xl p-3 mb-4">
          <div className="flex items-center justify-between">
            <p className="text-sm font-bold text-indigo-900">Express wallet</p>
            <p className="text-lg font-black text-indigo-700">₹{wallet.total ?? wallet.balance}</p>
          </div>
          {wallet.storeCredits?.length > 0 && <p className="text-[11px] text-indigo-700 mb-1">₹{wallet.balance} usable at any Express store{wallet.storeCredits.map(c => ` · ₹${c.balance} only at ${c.name}`).join('')}</p>}
          <p className="text-[11px] text-indigo-500">Refunds for items a store could not supply land here and are used automatically at your next Express checkout. Want it back on your card/UPI instead? Open the order below and tap “Send to original payment”.</p>
          {wallet.transactions?.slice(0, 3).map((t, i) => (
            <p key={i} className="text-[11px] text-gray-500 mt-1">{t.type === 'credit' ? '+' : '−'}₹{t.amount} · {t.note || t.category} · {new Date(t.at).toLocaleDateString('en-IN')}</p>
          ))}
        </div>
      )}

      {orders === null ? (
        <p className="text-sm text-gray-400">Loading…</p>
      ) : orders.length === 0 ? (
        <div className="text-center py-12 text-gray-400">
          <FiPackage size={32} className="mx-auto mb-2" />
          <p className="text-sm">No orders yet.</p>
        </div>
      ) : (
        <>
        {(() => {
          const isActive = (o) => !['delivered', 'cancelled'].includes(o.orderStatus);
          const nActive = orders.filter(isActive).length;
          return (
            <div className="flex gap-1 rounded-xl bg-indigo-50 p-1 mb-3">
              {[['active', `Active (${nActive})`], ['past', `Past (${orders.length - nActive})`]].map(([k, l]) => (
                <button key={k} onClick={() => setView(k)} className={`flex-1 py-2 rounded-lg text-xs font-bold ${view === k ? 'bg-white text-indigo-700 shadow-sm' : 'text-gray-500'}`}>{l}</button>
              ))}
            </div>
          );
        })()}
        <div className="grid gap-3">
          {orders.filter(o => (view === 'active') === !['delivered', 'cancelled'].includes(o.orderStatus)).map(o => {
            const refunded = o.pricing?.refundedAmount || 0;
            const open = !['delivered', 'cancelled'].includes(o.orderStatus);
            return (
              <div key={o._id} className="bg-white border rounded-xl p-4">
                <div className="flex items-start justify-between gap-2 mb-1">
                  <div>
                    <p className="font-bold text-gray-800">{o.orderId}</p>
                    <p className="text-[11px] text-gray-500">{new Date(o.createdAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} · {(o.items || []).filter(i => i.status !== 'declined').length} item(s)</p>
                  </div>
                  <div className="text-right">
                    <span className={`text-xs font-bold px-2 py-1 rounded-full ${STATUS_COLOR[o.orderStatus] || 'bg-gray-100 text-gray-600'}`}>
                      {o.paymentStatus !== 'paid' && o.orderStatus !== 'cancelled' ? 'Payment pending' : (STATUS_LABEL[o.orderStatus] || o.orderStatus)}
                    </span>
                    <p className="font-black text-gray-900 text-sm mt-1">{money(o.pricing?.total)}</p>
                  </div>
                </div>
                {slotText(o) && <p className="text-xs font-semibold text-indigo-700 flex items-center gap-1 mb-2"><FiClock size={12} /> Delivery: {slotText(o)}</p>}
                {o.paymentStatus === 'paid' && o.orderStatus === 'placed' && <p className="text-[11px] bg-amber-50 border border-amber-100 text-amber-800 rounded-lg px-2.5 py-1.5 mb-2">Payment received — waiting for the store to confirm your order.</p>}
                {o.paymentStatus === 'paid' && <OrderPhaseStepper order={o} />}
                {o.rider?.name && o.orderStatus === 'out_for_delivery' && (
                  <p className="text-xs bg-indigo-50 border border-indigo-100 rounded-lg px-3 py-2 mb-2 text-indigo-900">
                    🛵 <b>{o.rider.name}</b> is bringing your order{o.rider.phone ? <> · <a href={`tel:${o.rider.phone}`} className="font-bold underline">Call {o.rider.phone}</a></> : null}
                  </p>
                )}
                <button type="button" onClick={() => setOpenId(id => id === o._id ? null : o._id)} className="w-full flex items-center justify-between text-xs font-bold text-indigo-700 py-1.5 border-t mt-1">
                  <span>{openId === o._id ? 'Hide order details' : 'View order details'}</span>
                  <FiChevronDown size={14} className={openId === o._id ? 'rotate-180' : ''} />
                </button>
                {openId === o._id && (
                  <div className="mb-2">
                    <div className="rounded-xl border overflow-x-auto">
                      <table className="w-full text-xs min-w-[260px]">
                        <thead className="bg-gray-50 text-[10px] uppercase text-gray-400"><tr><th className="text-left px-2 py-1.5">Item</th><th className="text-right px-2 py-1.5">Qty</th><th className="text-right px-2 py-1.5">Rate</th><th className="text-right px-2 py-1.5">Amount</th></tr></thead>
                        <tbody>
                          {o.items?.map((it, i) => it.status === 'declined' ? (
                            <tr key={i} className="border-t text-red-500"><td className="px-2 py-1.5" colSpan={3}><span className="line-through">{i + 1}. {it.name} × {it.quantity}</span> — not available{it.declineReason ? ` (${it.declineReason})` : ''}</td><td className="px-2 py-1.5 text-right">refund {money(it.refundAmount)}</td></tr>
                          ) : (
                            <tr key={i} className="border-t text-gray-700"><td className="px-2 py-1.5">{i + 1}. {it.name}</td><td className="px-2 py-1.5 text-right whitespace-nowrap">{it.quantity}{it.unit ? ` ${it.unit}` : ''}</td><td className="px-2 py-1.5 text-right whitespace-nowrap">{money(it.unitPrice)}</td><td className="px-2 py-1.5 text-right font-bold whitespace-nowrap">{money(it.lineTotal)}</td></tr>
                          ))}
                        </tbody>
                        <tfoot className="text-[11px] text-gray-600">
                          <tr className="border-t"><td colSpan={3} className="px-2 py-1 text-right">Items</td><td className="px-2 py-1 text-right">{money(o.pricing?.subtotal)}</td></tr>
                          {o.pricing?.deliveryFee > 0 && <tr><td colSpan={3} className="px-2 py-0.5 text-right">Delivery fee</td><td className="px-2 py-0.5 text-right">{money(o.pricing.deliveryFee)}</td></tr>}
                          {o.pricing?.platformFee > 0 && <tr><td colSpan={3} className="px-2 py-0.5 text-right">Platform fee</td><td className="px-2 py-0.5 text-right">{money(o.pricing.platformFee)}</td></tr>}
                          {o.pricing?.couponDiscount > 0 && <tr className="text-green-700"><td colSpan={3} className="px-2 py-0.5 text-right">Coupon</td><td className="px-2 py-0.5 text-right">−{money(o.pricing.couponDiscount)}</td></tr>}
                          {o.pricing?.walletApplied > 0 && <tr><td colSpan={3} className="px-2 py-0.5 text-right">Paid from wallet</td><td className="px-2 py-0.5 text-right">{money(o.pricing.walletApplied)}</td></tr>}
                        </tfoot>
                      </table>
                    </div>
                    {addressText(o.deliveryAddress) && <p className="text-[11px] text-gray-600 mt-2 flex gap-1"><FiMapPin size={12} className="shrink-0 mt-0.5" /> {addressText(o.deliveryAddress)}</p>}
                  </div>
                )}
                <p className="font-bold text-gray-800 text-sm pt-2 border-t">
                  Total: ₹{o.pricing?.total}
                  {refunded > 0 && <span className="text-red-500 font-semibold text-xs"> · refunded ₹{refunded}</span>}
                </p>

                {o.refunds?.length > 0 && (
                  <div className="mt-2 bg-red-50 rounded-lg p-2">
                    {o.refunds.map((r, i) => (
                      <p key={i} className="text-[11px] text-gray-700">
                        ₹{r.amount} → {r.mode === 'source' ? 'original payment' : 'Eptomart wallet'}
                        {r.status === 'completed' && r.mode === 'wallet' ? ' · credited' : ''}
                        {r.mode === 'source' && r.status !== 'failed' ? ' · 5–7 working days' : ''}
                        {r.fallbackToWallet ? ' · credited to wallet instead (bank refund could not be processed)' : ''}
                      </p>
                    ))}
                  </div>
                )}

                {o.sourceRefundable > 0 && (
                  <div className="mt-2 flex items-center gap-2 flex-wrap bg-indigo-50 border border-indigo-100 rounded-lg p-2">
                    <p className="text-[11px] text-indigo-900 flex-1 min-w-[160px]">₹{o.sourceRefundable} from this order is in your wallet. You can use it on your next order, or send it back to your original payment.</p>
                    <button disabled={moving === o._id} onClick={() => sendToSource(o)} className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-[11px] font-bold disabled:opacity-50">{moving === o._id ? 'Sending…' : 'Send to original payment'}</button>
                  </div>
                )}

                {o.paymentStatus === 'paid' && o.orderStatus !== 'cancelled' && (
                  <div className="mt-2 flex gap-2">
                    <button disabled={busyId === o._id} onClick={() => reorder(o)} className="text-xs font-black px-3 py-1.5 rounded-lg bg-indigo-600 text-white disabled:opacity-50">{busyId === o._id ? 'Adding…' : '🔁 Order again'}</button>
                    <button onClick={() => saveAsList(o)} className="text-xs font-bold px-3 py-1.5 rounded-lg bg-indigo-50 text-indigo-700">Save as list</button>
                  </div>
                )}
                {o.orderStatus === 'delivered' && <RateOrder order={o} onDone={load} />}

                {o.paymentStatus === 'paid' && o.orderStatus !== 'cancelled' && (
                  <Link to={`/express/invoice/${o.orderId}`} className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-indigo-600 underline">
                    <FiFileText size={12} /> {o.orderStatus === 'delivered' ? 'View invoice' : 'View proforma invoice'}
                  </Link>
                )}
              </div>
            );
          })}
          {orders.filter(o => (view === 'active') === !['delivered', 'cancelled'].includes(o.orderStatus)).length === 0 && <p className="text-sm text-gray-400 text-center py-8">{view === 'active' ? 'No active orders.' : 'No past orders yet.'}</p>}
        </div>
        </>
      )}
    </div>
  );
}
