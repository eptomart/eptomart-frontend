// ============================================
// ADMIN — Coupons / Promo Code Management
// ============================================
import React, { useState, useEffect, useCallback } from 'react';
import {
  FiTag, FiPlus, FiCheck, FiX, FiToggleLeft, FiToggleRight,
  FiTrash2, FiRefreshCw, FiFilter, FiChevronDown, FiChevronUp,
} from 'react-icons/fi';
import api from '../../utils/api';
import toast from 'react-hot-toast';
import { confirmDialog } from '../../utils/confirmDialog';

const PLATFORMS = [
  { value: 'all',       label: '🌐 All Platforms' },
  { value: 'main',      label: '🛒 Eptomart Main' },
  { value: 'koyambedu', label: '🥬 Koyambedu Daily' },
  { value: 'uzhavar',   label: '🌾 Farmer Fresh' },
  { value: 'eptofresh', label: '🥩 EptoFresh Proteins' },
  { value: 'express',   label: '⚡ Eptomart Express' },
  { value: 'fruitbasket', label: '🧺 Fruit Baskets' },
];

const STATUS_FILTERS = [
  { value: '',              label: 'All' },
  { value: 'pending',       label: 'Pending' },
  { value: 'admin_created', label: 'Admin Created' },
  { value: 'approved',      label: 'Approved' },
  { value: 'rejected',      label: 'Rejected' },
];

const STATUS_BADGE = {
  admin_created: { bg: 'bg-blue-100',   text: 'text-blue-700',   label: 'Admin' },
  pending:       { bg: 'bg-yellow-100', text: 'text-yellow-700', label: 'Pending' },
  approved:      { bg: 'bg-green-100',  text: 'text-green-700',  label: 'Approved' },
  rejected:      { bg: 'bg-red-100',    text: 'text-red-700',    label: 'Rejected' },
};

const PLATFORM_LABEL = {
  all:       '🌐 All',
  main:      '🛒 Main',
  koyambedu: '🥬 Koyambedu',
  uzhavar:   '🌾 Uzhavar',
  eptofresh: '🥩 EptoFresh',
  express:   '⚡ Express',
  fruitbasket: '🧺 Fruit Basket',
};

const STATE_FILTERS = [['', 'Any state'], ['live', 'Live now'], ['expired', 'Expired'], ['inactive', 'Switched off'], ['used_up', 'Fully used'], ['used', 'Used at least once'], ['unused', 'Never used']];
const SOURCE_FILTERS = [['', 'Any source'], ['manual', 'Created by admin'], ['santa', 'Santa gifts'], ['welcome', 'Welcome offer'], ['personal', 'Personal (one customer)'], ['seller', 'Seller requests']];

// Who used a code — one row per order, across Express / Koyambedu / Fruit Baskets / EptoFresh
function Redemptions({ initialCode = '', onClose }) {
  const [f, setF] = useState({ code: initialCode, platform: '', q: '', from: '', to: '', includeCancelled: false });
  const [d, setD] = useState(null);
  const [busy, setBusy] = useState(false);
  const run = useCallback(async (x = f) => {
    setBusy(true);
    try {
      const p = new URLSearchParams();
      if (x.code) p.set('code', x.code); if (x.platform) p.set('platform', x.platform); if (x.q) p.set('q', x.q);
      if (x.from) p.set('from', x.from); if (x.to) p.set('to', x.to); if (x.includeCancelled) p.set('includeCancelled', '1');
      const { data } = await api.get(`/coupon/admin/redemptions?${p}`);
      setD(data);
    } catch { toast.error('Could not load usage'); } finally { setBusy(false); }
  }, [f]);
  useEffect(() => { run(); /* eslint-disable-next-line */ }, []);
  const set = (k, v) => setF(o => ({ ...o, [k]: v }));
  const csv = () => {
    const rows = [['Date', 'Code', 'Platform', 'Order', 'Customer', 'Phone', 'Status', 'Discount', 'Order total'], ...(d?.redemptions || []).map(r => [new Date(r.at).toLocaleString('en-IN'), r.code, r.platformLabel, r.orderId, r.customer, r.phone, r.status, r.discount, r.total])];
    const blob = new Blob([rows.map(r => r.map(c => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\n')], { type: 'text/csv' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `coupon-usage${f.code ? '-' + f.code : ''}.csv`; a.click();
  };
  return (
    <div className="bg-white rounded-2xl border border-indigo-200 p-4 space-y-3">
      <div className="flex items-center gap-2">
        <h2 className="font-bold text-gray-800">Who used the codes</h2>
        <button onClick={onClose} className="ml-auto text-xs font-bold text-gray-500 border rounded-lg px-3 py-1.5 cursor-pointer">Back to coupons</button>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-6 gap-2">
        <input value={f.code} onChange={e => set('code', e.target.value)} placeholder="Code (blank = all)" className="border rounded-lg px-2 py-2 text-sm min-w-0" />
        <input value={f.q} onChange={e => set('q', e.target.value)} placeholder="Name / phone / order" className="border rounded-lg px-2 py-2 text-sm min-w-0" />
        <select value={f.platform} onChange={e => set('platform', e.target.value)} className="border rounded-lg px-2 py-2 text-sm min-w-0"><option value="">All platforms</option><option value="express">Express</option><option value="koyambedu">Koyambedu</option><option value="fruitbasket">Fruit Baskets</option><option value="eptofresh">EptoFresh</option></select>
        <input type="date" value={f.from} onChange={e => set('from', e.target.value)} className="border rounded-lg px-2 py-2 text-sm min-w-0" />
        <input type="date" value={f.to} onChange={e => set('to', e.target.value)} className="border rounded-lg px-2 py-2 text-sm min-w-0" />
        <button onClick={() => run()} disabled={busy} className="rounded-lg bg-indigo-600 text-white text-sm font-bold py-2 cursor-pointer disabled:opacity-60">{busy ? '…' : 'Search'}</button>
      </div>
      <label className="flex items-center gap-2 text-xs text-gray-600"><input type="checkbox" checked={f.includeCancelled} onChange={e => { const v = e.target.checked; setF(o => ({ ...o, includeCancelled: v })); run({ ...f, includeCancelled: v }); }} /> Include cancelled / unpaid orders</label>
      {d && (
        <div className="flex items-center gap-3 text-sm flex-wrap">
          <span className="font-bold text-gray-800">{d.count} use{d.count !== 1 ? 's' : ''}</span>
          <span className="text-emerald-700 font-bold">₹{d.totalDiscount} given as discount</span>
          {d.count > 0 && <button onClick={csv} className="ml-auto text-xs font-bold border rounded-lg px-3 py-1.5 cursor-pointer">⬇ CSV</button>}
        </div>
      )}
      <div className="overflow-x-auto">
        <table className="w-full text-sm min-w-[640px]">
          <thead><tr className="text-left text-[11px] uppercase text-gray-400 border-b"><th className="py-1.5">Date</th><th>Code</th><th>Customer</th><th>Platform · Order</th><th>Status</th><th className="text-right">Discount</th></tr></thead>
          <tbody>
            {(d?.redemptions || []).map((r, i) => (
              <tr key={i} className="border-b last:border-b-0">
                <td className="py-1.5 whitespace-nowrap text-gray-500">{new Date(r.at).toLocaleDateString('en-IN')}</td>
                <td className="font-mono text-xs">{r.code}</td>
                <td><span className="font-semibold text-gray-800">{r.customer}</span>{r.phone && <span className="block text-[11px] text-gray-400">{r.phone}</span>}</td>
                <td className="text-gray-600">{r.platformLabel} · {r.orderId}</td>
                <td className="text-xs text-gray-500">{String(r.status).replace(/_/g, ' ')}</td>
                <td className="text-right font-bold">₹{r.discount}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {d && !d.redemptions.length && <p className="text-center text-gray-400 py-6 text-sm">No orders found.</p>}
      </div>
      <p className="text-[11px] text-gray-400">Counts orders placed through Express, Koyambedu, Fruit Baskets and EptoFresh. Shows the latest 500.</p>
    </div>
  );
}

const today = () => new Date().toISOString().slice(0, 10);
const inDays = (n) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
};

const emptyForm = {
  code: '', discountType: 'percent', discountValue: '',
  maxDiscount: '', minOrderValue: '', maxUsage: '100',
  validFrom: today(), validTo: inDays(30),
  description: '', platformRestriction: 'all',
  assignedSellerName: '', assignedSellerId: '',
  allowMultipleUsePerBuyer: false,
  isWelcomeOffer: false, firstOrderOnly: false,
};

export default function AdminCoupons() {
  const [coupons,       setCoupons]       = useState([]);
  const [loading,       setLoading]       = useState(true);
  const [statusFilter,  setStatusFilter]  = useState('');
  const [showForm,      setShowForm]      = useState(false);
  const [form,          setForm]          = useState(emptyForm);
  const [creating,      setCreating]      = useState(false);
  const [rejectId,      setRejectId]      = useState(null);
  const [rejectReason,  setRejectReason]  = useState('');
  const [busy,          setBusy]          = useState({});
  const [f,             setF]             = useState({ q: '', platform: '', state: '', source: '' });
  const [sel,           setSel]           = useState(() => new Set());
  const [usageFor,      setUsageFor]      = useState(null);   // null = coupon list; '' = all usage; 'CODE' = that code

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const p = new URLSearchParams();
      if (statusFilter) p.set('status', statusFilter);
      for (const k of ['q', 'platform', 'state', 'source']) if (f[k]) p.set(k, f[k]);
      const { data } = await api.get(`/coupon/admin/all?${p}`);
      setCoupons(data.coupons || []);
      setSel(new Set());
    } catch {
      toast.error('Failed to load coupons');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, f]);

  useEffect(() => { const t = setTimeout(load, f.q ? 300 : 0); return () => clearTimeout(t); }, [load]); // eslint-disable-line react-hooks/exhaustive-deps

  const setBusyId = (id, val) => setBusy(b => ({ ...b, [id]: val }));

  const handleToggle = async (c) => {
    setBusyId(c._id, 'toggle');
    try {
      const { data } = await api.patch(`/coupon/admin/${c._id}/toggle`);
      setCoupons(prev => prev.map(x => x._id === c._id ? data.coupon : x));
      toast.success(data.coupon.isActive ? 'Coupon activated' : 'Coupon deactivated');
    } catch {
      toast.error('Failed to toggle coupon');
    } finally {
      setBusyId(c._id, null);
    }
  };

  const handleApprove = async (id) => {
    setBusyId(id, 'approve');
    try {
      const { data } = await api.patch(`/coupon/admin/${id}/approve`);
      setCoupons(prev => prev.map(x => x._id === id ? data.coupon : x));
      toast.success('Coupon approved & activated');
    } catch {
      toast.error('Failed to approve');
    } finally {
      setBusyId(id, null);
    }
  };

  const handleReject = async (id) => {
    setBusyId(id, 'reject');
    try {
      const { data } = await api.patch(`/coupon/admin/${id}/reject`, { reason: rejectReason });
      setCoupons(prev => prev.map(x => x._id === id ? data.coupon : x));
      setRejectId(null);
      setRejectReason('');
      toast.success('Coupon rejected');
    } catch {
      toast.error('Failed to reject');
    } finally {
      setBusyId(id, null);
    }
  };

  const filterActive = !!(f.q || f.platform || f.state || f.source || statusFilter);
  const toggleSel = (id) => setSel(prev => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const allSelected = coupons.length > 0 && sel.size === coupons.length;
  const bulkDelete = async (mode) => {
    const matching = mode === 'filter';
    const n = matching ? coupons.length : sel.size;
    if (!n) return;
    const what = matching ? (filterActive ? `all ${n} coupons matching the current filters` : `ALL ${n} coupons`) : `${n} selected coupon${n > 1 ? 's' : ''}`;
    if (!(await confirmDialog(`Delete ${what} permanently? This cannot be undone. (Past orders keep their discount record.)`, { okText: 'Delete', danger: true }))) return;
    try {
      const body = matching ? { filter: { ...f, status: statusFilter }, all: !filterActive } : { ids: [...sel] };
      const { data } = await api.post('/coupon/admin/bulk-delete', body);
      toast.success(`${data.deleted} coupon${data.deleted !== 1 ? 's' : ''} deleted`);
      load();
    } catch (e) { toast.error(e?.response?.data?.message || 'Bulk delete failed'); }
  };
  const bulkActive = async (isActive) => {
    if (!sel.size) return;
    try { const { data } = await api.post('/coupon/admin/bulk-active', { ids: [...sel], isActive }); toast.success(`${data.updated} updated`); load(); }
    catch { toast.error('Update failed'); }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this coupon permanently?')) return;
    setBusyId(id, 'delete');
    try {
      await api.delete(`/coupon/admin/${id}`);
      setCoupons(prev => prev.filter(x => x._id !== id));
      toast.success('Coupon deleted');
    } catch {
      toast.error('Failed to delete');
    } finally {
      setBusyId(id, null);
    }
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    setCreating(true);
    try {
      const payload = { ...form };
      if (!payload.maxDiscount) delete payload.maxDiscount;
      if (!payload.assignedSellerId) delete payload.assignedSellerId;
      if (!payload.assignedSellerName) delete payload.assignedSellerName;
      const { data } = await api.post('/coupon/admin/create', payload);
      setCoupons(prev => [data.coupon, ...prev]);
      setForm(emptyForm);
      setShowForm(false);
      toast.success(`Coupon ${data.coupon.code} created`);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to create coupon');
    } finally {
      setCreating(false);
    }
  };

  const pending = coupons.filter(c => c.requestStatus === 'pending');

  if (usageFor !== null) return <div className="p-4 md:p-6 max-w-6xl mx-auto"><Redemptions initialCode={usageFor} onClose={() => setUsageFor(null)} /></div>;

  return (
    <div className="p-4 md:p-6 space-y-6 max-w-6xl mx-auto">

      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-800 flex items-center gap-2">
            <FiTag className="text-indigo-500" /> Promo Codes
          </h1>
          <p className="text-sm text-gray-500 mt-0.5">Manage coupons across all platforms</p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => setUsageFor('')}
            className="flex items-center gap-1 px-3 py-2 text-sm rounded-lg border border-indigo-200 text-indigo-700 hover:bg-indigo-50 cursor-pointer"
          >
            👥 Who used codes
          </button>
          <button
            onClick={load}
            className="flex items-center gap-1 px-3 py-2 text-sm rounded-lg border border-gray-200 hover:bg-gray-50 cursor-pointer"
          >
            <FiRefreshCw size={14} /> Refresh
          </button>
          <button
            onClick={() => setShowForm(v => !v)}
            className="flex items-center gap-1 px-4 py-2 text-sm rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 cursor-pointer"
          >
            {showForm ? <FiChevronUp size={14} /> : <FiPlus size={14} />}
            {showForm ? 'Cancel' : 'New Coupon'}
          </button>
        </div>
      </div>

      {/* Pending requests banner */}
      {pending.length > 0 && (
        <div className="rounded-xl bg-yellow-50 border border-yellow-200 px-4 py-3 flex items-center gap-2 text-sm text-yellow-800">
          ⏳ <strong>{pending.length}</strong> seller promo request{pending.length > 1 ? 's' : ''} waiting for approval — scroll down to review.
        </div>
      )}

      {/* Create form */}
      {showForm && (
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-5">
          <h2 className="font-semibold text-gray-700 mb-4">Create New Coupon</h2>
          <form onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">

            <div>
              <label className="block text-xs text-gray-500 mb-1">Code *</label>
              <input
                required
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm uppercase tracking-widest"
                placeholder="SAVE20"
                value={form.code}
                onChange={e => setForm(f => ({ ...f, code: e.target.value.toUpperCase() }))}
              />
            </div>

            <div>
              <label className="block text-xs text-gray-500 mb-1">Discount Type *</label>
              <select
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm cursor-pointer"
                value={form.discountType}
                onChange={e => setForm(f => ({ ...f, discountType: e.target.value }))}
              >
                <option value="percent">Percent (%)</option>
                <option value="flat">Flat (₹)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs text-gray-500 mb-1">
                {form.discountType === 'percent' ? 'Discount %' : 'Discount ₹'} *
              </label>
              <input
                required type="number" min="1" max={form.discountType === 'percent' ? 100 : undefined}
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm"
                placeholder={form.discountType === 'percent' ? '20' : '50'}
                value={form.discountValue}
                onChange={e => setForm(f => ({ ...f, discountValue: e.target.value }))}
              />
            </div>

            {form.discountType === 'percent' && (
              <div>
                <label className="block text-xs text-gray-500 mb-1">Max Discount Cap ₹ (optional)</label>
                <input
                  type="number" min="0"
                  className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm"
                  placeholder="200"
                  value={form.maxDiscount}
                  onChange={e => setForm(f => ({ ...f, maxDiscount: e.target.value }))}
                />
              </div>
            )}

            <div>
              <label className="block text-xs text-gray-500 mb-1">Min Order ₹</label>
              <input
                type="number" min="0"
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm"
                placeholder="0"
                value={form.minOrderValue}
                onChange={e => setForm(f => ({ ...f, minOrderValue: e.target.value }))}
              />
            </div>

            <div>
              <label className="block text-xs text-gray-500 mb-1">Max Usage</label>
              <input
                type="number" min="1"
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm"
                placeholder="100"
                value={form.maxUsage}
                onChange={e => setForm(f => ({ ...f, maxUsage: e.target.value }))}
              />
            </div>

            <div className="flex flex-col justify-end gap-1">
              <label className="flex items-center gap-2 text-xs text-gray-700 cursor-pointer">
                <input type="checkbox" checked={!!form.firstOrderOnly}
                  onChange={e => setForm(f => ({ ...f, firstOrderOnly: e.target.checked }))} />
                First order only
              </label>
              <label className="flex items-center gap-2 text-xs text-gray-700 cursor-pointer">
                <input type="checkbox" checked={!!form.isWelcomeOffer}
                  onChange={e => setForm(f => ({ ...f, isWelcomeOffer: e.target.checked, firstOrderOnly: e.target.checked || f.firstOrderOnly }))} />
                Show as Welcome offer banner on Home
              </label>
            </div>

            <div>
              <label className="block text-xs text-gray-500 mb-1">Valid From *</label>
              <input
                required type="date"
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm cursor-pointer"
                value={form.validFrom}
                onChange={e => setForm(f => ({ ...f, validFrom: e.target.value }))}
              />
            </div>

            <div>
              <label className="block text-xs text-gray-500 mb-1">Valid To *</label>
              <input
                required type="date"
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm cursor-pointer"
                value={form.validTo}
                onChange={e => setForm(f => ({ ...f, validTo: e.target.value }))}
              />
            </div>

            <div>
              <label className="block text-xs text-gray-500 mb-1">Platform</label>
              <select
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm cursor-pointer"
                value={form.platformRestriction}
                onChange={e => setForm(f => ({ ...f, platformRestriction: e.target.value }))}
              >
                {PLATFORMS.map(p => (
                  <option key={p.value} value={p.value}>{p.label}</option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2 lg:col-span-3">
              <label className="block text-xs text-gray-500 mb-1">Description (shown to customers)</label>
              <input
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm"
                placeholder="Get 20% off on your order"
                value={form.description}
                onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
              />
            </div>

            {/* Multi-use checkbox */}
            <div className="sm:col-span-2 lg:col-span-3">
              <label className="flex items-start gap-3 cursor-pointer select-none group">
                <div className="relative mt-0.5 shrink-0">
                  <input
                    type="checkbox"
                    className="sr-only"
                    checked={form.allowMultipleUsePerBuyer}
                    onChange={e => setForm(f => ({ ...f, allowMultipleUsePerBuyer: e.target.checked }))}
                  />
                  <div className={`w-5 h-5 rounded flex items-center justify-center border-2 transition-colors ${form.allowMultipleUsePerBuyer ? 'bg-indigo-600 border-indigo-600' : 'border-gray-300 bg-white group-hover:border-indigo-400'}`}>
                    {form.allowMultipleUsePerBuyer && <FiCheck size={12} className="text-white" />}
                  </div>
                </div>
                <div>
                  <p className="text-sm font-medium text-gray-700">Allow same buyer to use multiple times</p>
                  <p className="text-xs text-gray-400 mt-0.5">If unchecked, each customer can only redeem this coupon once. Check this for loyalty or birthday coupons.</p>
                </div>
              </label>
            </div>

            <div className="sm:col-span-2 lg:col-span-3 flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => { setShowForm(false); setForm(emptyForm); }}
                className="px-4 py-2 text-sm rounded-lg border border-gray-200 hover:bg-gray-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creating}
                className="px-5 py-2 text-sm rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-60 cursor-pointer"
              >
                {creating ? 'Creating…' : 'Create Coupon'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Filter bar */}
      <div className="flex items-center gap-2 flex-wrap">
        <FiFilter size={14} className="text-gray-400" />
        {STATUS_FILTERS.map(f => (
          <button
            key={f.value}
            onClick={() => setStatusFilter(f.value)}
            className={`px-3 py-1.5 text-xs rounded-full border cursor-pointer transition-colors ${
              statusFilter === f.value
                ? 'bg-indigo-600 text-white border-indigo-600'
                : 'border-gray-200 text-gray-600 hover:border-indigo-300'
            }`}
          >
            {f.label}
            {f.value === 'pending' && pending.length > 0 && (
              <span className="ml-1 bg-yellow-400 text-yellow-900 rounded-full px-1.5 text-xs font-bold">
                {pending.length}
              </span>
            )}
          </button>
        ))}
        <span className="ml-auto text-xs text-gray-400">{coupons.length} coupon{coupons.length !== 1 ? 's' : ''}</span>
      </div>

      {/* More filters + bulk actions */}
      <div className="bg-white border border-gray-200 rounded-2xl p-3 space-y-2">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
          <input value={f.q} onChange={e => setF(o => ({ ...o, q: e.target.value }))} placeholder="Search code / description" className="border rounded-lg px-2 py-2 text-sm min-w-0 col-span-2 md:col-span-1" />
          <select value={f.platform} onChange={e => setF(o => ({ ...o, platform: e.target.value }))} className="border rounded-lg px-2 py-2 text-sm min-w-0"><option value="">All platforms</option>{PLATFORMS.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}</select>
          <select value={f.state} onChange={e => setF(o => ({ ...o, state: e.target.value }))} className="border rounded-lg px-2 py-2 text-sm min-w-0">{STATE_FILTERS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          <select value={f.source} onChange={e => setF(o => ({ ...o, source: e.target.value }))} className="border rounded-lg px-2 py-2 text-sm min-w-0">{SOURCE_FILTERS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        </div>
        <div className="flex items-center gap-2 flex-wrap text-xs">
          <label className="flex items-center gap-1.5 font-semibold text-gray-700"><input type="checkbox" checked={allSelected} onChange={() => setSel(allSelected ? new Set() : new Set(coupons.map(c => c._id)))} /> Select all shown ({coupons.length})</label>
          {filterActive && <button onClick={() => { setF({ q: '', platform: '', state: '', source: '' }); setStatusFilter(''); }} className="text-indigo-600 font-bold underline cursor-pointer">Clear filters</button>}
          <span className="ml-auto flex items-center gap-2 flex-wrap">
            {sel.size > 0 && <>
              <span className="font-bold text-gray-700">{sel.size} selected</span>
              <button onClick={() => bulkActive(false)} className="px-3 py-1.5 rounded-lg border font-bold text-gray-600 cursor-pointer">Switch off</button>
              <button onClick={() => bulkActive(true)} className="px-3 py-1.5 rounded-lg border font-bold text-green-700 cursor-pointer">Switch on</button>
              <button onClick={() => bulkDelete('selected')} className="px-3 py-1.5 rounded-lg bg-red-600 text-white font-bold cursor-pointer">Delete selected</button>
            </>}
            {coupons.length > 0 && <button onClick={() => bulkDelete('filter')} className="px-3 py-1.5 rounded-lg border border-red-300 text-red-600 font-bold cursor-pointer">{filterActive ? `Delete all ${coupons.length} matching` : `Delete ALL (${coupons.length})`}</button>}
          </span>
        </div>
      </div>

      {/* Table */}
      {loading ? (
        <div className="text-center py-16 text-gray-400">Loading…</div>
      ) : coupons.length === 0 ? (
        <div className="text-center py-16 text-gray-400">
          <FiTag size={32} className="mx-auto mb-2 opacity-30" />
          No coupons found
        </div>
      ) : (
        <div className="space-y-3">
          {coupons.map(c => {
            const sb = STATUS_BADGE[c.requestStatus] || STATUS_BADGE.admin_created;
            const expired = new Date(c.validTo) < new Date();
            return (
              <div
                key={c._id}
                className={`bg-white rounded-2xl border shadow-sm p-4 ${
                  !c.isActive || expired ? 'opacity-60' : ''
                } ${c.requestStatus === 'pending' ? 'border-yellow-300 bg-yellow-50/30' : 'border-gray-200'}`}
              >
                <div className="flex items-start gap-3 flex-wrap">
                  <input type="checkbox" checked={sel.has(c._id)} onChange={() => toggleSel(c._id)} className="mt-1.5 w-4 h-4 cursor-pointer" />
                  {/* Code + badges */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono font-bold text-base text-gray-800 tracking-widest">{c.code}</span>
                      <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${sb.bg} ${sb.text}`}>
                        {sb.label}
                      </span>
                      {expired && (
                        <span className="text-xs px-2 py-0.5 rounded-full bg-gray-100 text-gray-500">Expired</span>
                      )}
                      {!c.isActive && !expired && (
                        <span className="text-xs px-2 py-0.5 rounded-full bg-gray-100 text-gray-500">Inactive</span>
                      )}
                      <span className="text-xs px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-600">
                        {PLATFORM_LABEL[c.platformRestriction] || c.platformRestriction}
                      </span>
                      {c.allowMultipleUsePerBuyer && (
                        <span className="text-xs px-2 py-0.5 rounded-full bg-purple-50 text-purple-600">Multi-use</span>
                      )}
                    </div>

                    <p className="text-sm text-gray-600 mt-1">
                      {c.discountType === 'percent'
                        ? `${c.discountValue}% off${c.maxDiscount ? ` (max ₹${c.maxDiscount})` : ''}`
                        : `₹${c.discountValue} off`}
                      {c.minOrderValue > 0 && ` · min ₹${c.minOrderValue}`}
                      {' · '}
                      {c.usedCount}/{c.maxUsage} used
                    </p>

                    {c.description && (
                      <p className="text-xs text-gray-400 mt-0.5">{c.description}</p>
                    )}

                    <p className="text-xs text-gray-400 mt-1">
                      {new Date(c.validFrom).toLocaleDateString('en-IN')} →{' '}
                      {new Date(c.validTo).toLocaleDateString('en-IN')}
                      {c.assignedSellerName && ` · Seller: ${c.assignedSellerName}`}
                    </p>

                    {c.requestReason && (
                      <p className="text-xs text-gray-500 mt-1 italic">Request reason: {c.requestReason}</p>
                    )}
                    {c.rejectReason && (
                      <p className="text-xs text-red-500 mt-1">Reject reason: {c.rejectReason}</p>
                    )}
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-2 flex-shrink-0 flex-wrap">
                    {/* Approve / Reject for pending */}
                    {c.requestStatus === 'pending' && (
                      <>
                        <button
                          onClick={() => handleApprove(c._id)}
                          disabled={!!busy[c._id]}
                          className="flex items-center gap-1 px-3 py-1.5 text-xs rounded-lg bg-green-600 text-white hover:bg-green-700 disabled:opacity-60 cursor-pointer"
                        >
                          <FiCheck size={12} /> Approve
                        </button>
                        {rejectId === c._id ? (
                          <div className="flex items-center gap-2">
                            <input
                              className="border border-red-300 rounded-lg px-2 py-1 text-xs w-36"
                              placeholder="Reason (optional)"
                              value={rejectReason}
                              onChange={e => setRejectReason(e.target.value)}
                            />
                            <button
                              onClick={() => handleReject(c._id)}
                              disabled={!!busy[c._id]}
                              className="px-3 py-1.5 text-xs rounded-lg bg-red-600 text-white hover:bg-red-700 disabled:opacity-60 cursor-pointer"
                            >
                              Confirm
                            </button>
                            <button
                              onClick={() => { setRejectId(null); setRejectReason(''); }}
                              className="px-2 py-1.5 text-xs rounded-lg border border-gray-200 hover:bg-gray-50 cursor-pointer"
                            >
                              <FiX size={12} />
                            </button>
                          </div>
                        ) : (
                          <button
                            onClick={() => setRejectId(c._id)}
                            className="flex items-center gap-1 px-3 py-1.5 text-xs rounded-lg border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer"
                          >
                            <FiX size={12} /> Reject
                          </button>
                        )}
                      </>
                    )}

                    <button onClick={() => setUsageFor(c.code)} className="flex items-center gap-1 px-3 py-1.5 text-xs rounded-lg border border-indigo-200 text-indigo-700 hover:bg-indigo-50 cursor-pointer">
                      👥 Who used{c.usedCount ? ` (${c.usedCount})` : ''}
                    </button>

                    {/* Toggle active */}
                    <button
                      onClick={() => handleToggle(c)}
                      disabled={!!busy[c._id]}
                      title={c.isActive ? 'Deactivate' : 'Activate'}
                      className={`flex items-center gap-1 px-3 py-1.5 text-xs rounded-lg border cursor-pointer disabled:opacity-60 ${
                        c.isActive
                          ? 'border-gray-200 text-gray-600 hover:bg-gray-50'
                          : 'border-green-200 text-green-700 hover:bg-green-50'
                      }`}
                    >
                      {c.isActive
                        ? <><FiToggleRight size={14} /> Active</>
                        : <><FiToggleLeft size={14} /> Inactive</>}
                    </button>

                    {/* Delete */}
                    <button
                      onClick={() => handleDelete(c._id)}
                      disabled={!!busy[c._id]}
                      className="p-1.5 rounded-lg border border-gray-200 text-gray-400 hover:text-red-500 hover:border-red-200 cursor-pointer disabled:opacity-60"
                    >
                      <FiTrash2 size={14} />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
