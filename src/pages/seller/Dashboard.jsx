import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { FiPackage, FiShoppingBag, FiDollarSign, FiClock, FiPlus, FiAlertCircle, FiArrowRight, FiGift, FiZap, FiTag, FiChevronDown, FiChevronUp } from 'react-icons/fi';
import { useAuth } from '../../context/AuthContext';
import api from '../../utils/api';
import { formatINR } from '../../utils/currency';
import toast from 'react-hot-toast';
import { imgThumb } from '../../utils/cloudinary';

// ── Promo Request Section ─────────────────────────────────
function PromoRequestSection() {
  const [open, setOpen]           = useState(false);
  const [requests, setRequests]   = useState([]);
  const [showForm, setShowForm]   = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    code: '', discountValue: '', minOrderValue: '', maxUsage: '50',
    validFrom: '', validTo: '', description: '', requestReason: '',
  });

  useEffect(() => {
    if (open) {
      api.get('/coupon/my-requests').then(r => { if (r.data.success) setRequests(r.data.coupons); }).catch(() => {});
    }
  }, [open]);

  const submit = async () => {
    if (!form.code || !form.discountValue || !form.validFrom || !form.validTo) {
      toast.error('Fill in all required fields'); return;
    }
    setSubmitting(true);
    try {
      const { data } = await api.post('/coupon/request', { ...form, platform: 'main' });
      if (data.success) {
        toast.success('Promo request sent to admin!');
        setRequests(r => [data.coupon, ...r]);
        setShowForm(false);
        setForm({ code: '', discountValue: '', minOrderValue: '', maxUsage: '50', validFrom: '', validTo: '', description: '', requestReason: '' });
      }
    } catch (err) { toast.error(err.response?.data?.message || 'Request failed'); }
    finally { setSubmitting(false); }
  };

  const statusColor = { pending: '#f59e0b', approved: '#10b981', rejected: '#ef4444', admin_created: '#6366f1' };

  return (
    <div className="card overflow-hidden">
      <button onClick={() => setOpen(v => !v)}
        className="w-full flex items-center justify-between p-4 hover:bg-gray-50 transition-colors">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg flex items-center justify-center bg-orange-100">
            <FiTag size={14} className="text-orange-600" />
          </div>
          <span className="font-semibold text-gray-800 text-sm">Promo Code Requests</span>
          {requests.some(r => r.requestStatus === 'pending') && (
            <span className="px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-yellow-100 text-yellow-700">PENDING</span>
          )}
        </div>
        {open ? <FiChevronUp size={16} className="text-gray-400" /> : <FiChevronDown size={16} className="text-gray-400" />}
      </button>

      {open && (
        <div className="px-4 pb-4 space-y-3 border-t border-gray-100 pt-3">
          <div className="flex items-center justify-between">
            <p className="text-xs text-gray-500">Request a % discount promo from admin (shipping excluded)</p>
            <button onClick={() => setShowForm(v => !v)}
              className="text-xs font-bold text-white px-3 py-1.5 rounded-lg"
              style={{ background: 'var(--brand,#f4941c)' }}>
              + Request
            </button>
          </div>

          {showForm && (
            <div className="space-y-3 bg-gray-50 rounded-xl p-3">
              {[
                { key: 'code',          label: 'Promo Code *',              type: 'text',   placeholder: 'MYSHOP20' },
                { key: 'discountValue', label: 'Discount % (excl. shipping) *', type: 'number', placeholder: '10' },
                { key: 'minOrderValue', label: 'Min Order Value (₹)',       type: 'number', placeholder: '0' },
                { key: 'maxUsage',      label: 'Max Uses',                  type: 'number', placeholder: '50' },
                { key: 'validFrom',     label: 'Valid From *',              type: 'date' },
                { key: 'validTo',       label: 'Valid To *',                type: 'date' },
                { key: 'description',   label: 'Description',               type: 'text',   placeholder: 'Weekend offer' },
                { key: 'requestReason', label: 'Reason for request',        type: 'text',   placeholder: 'Festival promotion' },
              ].map(f => (
                <div key={f.key}>
                  <label className="text-xs text-gray-500 font-medium">{f.label}</label>
                  <input type={f.type} value={form[f.key]} onChange={e => setForm(v => ({ ...v, [f.key]: e.target.value }))}
                    placeholder={f.placeholder}
                    className="w-full mt-1 px-3 py-2 rounded-lg text-sm border border-gray-200 focus:outline-none focus:border-orange-400 bg-white" />
                </div>
              ))}
              <div className="flex gap-2">
                <button onClick={submit} disabled={submitting}
                  className="flex-1 py-2 rounded-lg font-bold text-white text-sm disabled:opacity-50"
                  style={{ background: 'var(--brand,#f4941c)' }}>
                  {submitting ? 'Submitting…' : 'Submit Request'}
                </button>
                <button onClick={() => setShowForm(false)}
                  className="px-4 py-2 rounded-lg text-sm text-gray-500 border border-gray-200 hover:bg-gray-100">
                  Cancel
                </button>
              </div>
            </div>
          )}

          {requests.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs text-gray-400 uppercase tracking-wider font-medium">My Requests</p>
              {requests.map(c => (
                <div key={c._id} className="flex items-center justify-between rounded-xl px-3 py-2 bg-gray-50 border border-gray-100">
                  <div>
                    <p className="text-sm font-bold text-gray-800">{c.code}</p>
                    <p className="text-xs text-gray-500">{c.discountValue}% off · Max {c.maxUsage} uses</p>
                  </div>
                  <span className="text-[10px] font-bold capitalize px-2 py-0.5 rounded-full"
                    style={{ background: `${statusColor[c.requestStatus] || '#94a3b8'}18`, color: statusColor[c.requestStatus] || '#94a3b8' }}>
                    {c.requestStatus?.replace('_', ' ')}
                  </span>
                </div>
              ))}
            </div>
          )}
          {requests.length === 0 && !showForm && (
            <p className="text-xs text-gray-400 text-center py-3">No promo requests yet</p>
          )}
        </div>
      )}
    </div>
  );
}

export default function SellerDashboard() {
  const { user } = useAuth();
  const [stats,    setStats]    = useState(null);
  const [profile,  setProfile]  = useState(null);
  const [products, setProducts] = useState([]);
  const [orders,   setOrders]   = useState([]);
  const [loading,  setLoading]  = useState(true);
  const [insights,     setInsights]     = useState([]);
  const [insightLoad,  setInsightLoad]  = useState(false);
  const [insightFetched, setInsightFetched] = useState(false);

  useEffect(() => {
    const fetch = async () => {
      try {
        const [sRes, pRes, profRes] = await Promise.all([
          api.get('/sellers/me/stats'),
          api.get('/products/seller/mine?limit=5&sort=-createdAt'),
          api.get('/sellers/me/profile'),
        ]);
        setStats(sRes.data.stats);
        setProducts(pRes.data.products || []);
        setProfile(profRes.data.seller);
      } catch (_) {}
      finally { setLoading(false); }
    };
    fetch();
  }, []);

  const STATUS_COLOR = {
    approved:         'bg-green-100 text-green-700',
    pending:          'bg-yellow-100 text-yellow-700',
    rejected:         'bg-red-100 text-red-700',
    correction_needed:'bg-orange-100 text-orange-700',
    draft:            'bg-gray-100 text-gray-600',
  };

  if (loading) return <div className="flex items-center justify-center h-48"><div className="w-8 h-8 border-4 border-primary-500 border-t-transparent rounded-full animate-spin"/></div>;

  const businessName = profile?.businessName || user?.name || 'Seller';
  const isNewSeller  = (stats?.products?.approved || 0) === 0 && (stats?.orders?.totalOrders || 0) === 0;
  const bonus        = stats?.bonus || {};

  return (
    <div className="space-y-6">

      {/* Welcome Banner */}
      <div className="rounded-2xl p-5" style={{ background: 'linear-gradient(135deg, #0B1729 0%, #1a2f4a 100%)' }}>
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <p className="text-sm text-gray-400 mb-1">Welcome back 👋</p>
            <h2 className="text-xl font-bold text-white">{businessName}</h2>
            {profile?.sellerId && (
              <span className="inline-block mt-1 px-2 py-0.5 rounded-md bg-white/10 text-xs font-mono font-semibold text-orange-300 tracking-widest">
                ID: {profile.sellerId}
              </span>
            )}
            <p className="text-xs text-gray-400 mt-1.5">
              {isNewSeller
                ? 'Start by adding your first product to go live on Eptomart.'
                : `You have ${stats?.products?.approved || 0} live product(s) and ${stats?.orders?.totalOrders || 0} order(s).`}
            </p>
          </div>
          <div className="flex gap-2 flex-wrap">
            <Link to="/seller/products" className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white/10 text-white text-sm hover:bg-white/20 transition-colors">
              <FiPackage size={14} /> My Products <FiArrowRight size={12} />
            </Link>
            <Link to="/seller/products/add" className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold text-white transition-colors" style={{ background: 'var(--brand,#f4941c)' }}>
              <FiPlus size={14} /> Add Product
            </Link>
          </div>
        </div>
      </div>

      {/* ── First 20 Orders Bonus Banner ── */}
      {bonus.active ? (
        <div className="rounded-2xl p-4 border border-green-300"
          style={{ background: 'linear-gradient(135deg, #f0fdf4 0%, #dcfce7 100%)' }}>
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 bg-green-500 rounded-xl flex items-center justify-center flex-shrink-0">
              <FiGift size={20} className="text-white" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <p className="text-sm font-bold text-green-800">
                  🎁 New Seller Offer — Zero Platform Fee!
                </p>
                <span className="text-xs font-semibold bg-green-500 text-white px-2.5 py-0.5 rounded-full">
                  {bonus.ordersRemaining} orders left
                </span>
              </div>
              <p className="text-xs text-green-700 mt-1">
                Your first <strong>20 delivered orders</strong> are completely free — Eptomart charges <strong>0% platform commission</strong>. You keep more of every sale!
              </p>
              {/* Progress bar */}
              <div className="mt-3">
                <div className="flex justify-between text-[11px] text-green-600 font-medium mb-1">
                  <span>{bonus.ordersUsed} of {bonus.limit} free orders used</span>
                  <span>{bonus.ordersRemaining} remaining</span>
                </div>
                <div className="w-full bg-green-200 rounded-full h-2.5">
                  <div
                    className="bg-green-500 h-2.5 rounded-full transition-all duration-500"
                    style={{ width: `${Math.min(100, (bonus.ordersUsed / bonus.limit) * 100)}%` }}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : bonus.limit != null && !bonus.active ? (
        // Bonus exhausted — show a subtle congrats note
        <div className="rounded-2xl p-4 border border-orange-200 bg-orange-50 flex items-center gap-3">
          <span className="text-2xl">🏆</span>
          <div>
            <p className="text-sm font-semibold text-orange-800">You've completed your first 20 orders!</p>
            <p className="text-xs text-orange-700 mt-0.5">Standard platform commission now applies. Thank you for growing with Eptomart.</p>
          </div>
        </div>
      ) : null}

      <div className="flex items-center justify-between">
        <h3 className="text-base font-bold text-gray-700">Overview</h3>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Live Products', value: stats?.products?.approved || 0,  icon: FiPackage,    color: 'text-green-600', bg: 'bg-green-50' },
          { label: 'Pending Review',value: stats?.products?.pending  || 0,  icon: FiClock,      color: 'text-yellow-600',bg: 'bg-yellow-50' },
          { label: 'Total Orders',  value: stats?.orders?.totalOrders || 0, icon: FiShoppingBag,color: 'text-blue-600',  bg: 'bg-blue-50' },
          { label: 'Revenue',       value: formatINR(stats?.orders?.totalRevenue || 0), icon: FiDollarSign, color: 'text-primary-600', bg: 'bg-orange-50' },
        ].map(({ label, value, icon: Icon, color, bg }) => (
          <div key={label} className="card p-4 flex items-start gap-3">
            <div className={`w-10 h-10 ${bg} rounded-xl flex items-center justify-center flex-shrink-0`}>
              <Icon size={20} className={color} />
            </div>
            <div>
              <p className="text-2xl font-bold text-gray-800">{value}</p>
              <p className="text-xs text-gray-500 mt-0.5">{label}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Recent products */}
      <div className="card">
        <div className="p-4 border-b border-gray-100 flex items-center justify-between">
          <h3 className="font-semibold text-gray-800">Recent Products</h3>
          <Link to="/seller/products" className="text-sm text-primary-500 hover:underline">View all</Link>
        </div>
        {products.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-gray-400 mb-3">No products yet</p>
            <Link to="/seller/products/add" className="btn-primary text-sm">Add your first product</Link>
          </div>
        ) : (
          <div className="divide-y divide-gray-50">
            {products.map(p => (
              <div key={p._id} className="p-4 flex items-center gap-3">
                <img src={imgThumb(p.images?.[0]?.url)} alt={p.name} className="w-12 h-12 object-cover rounded-xl bg-gray-100" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-gray-800 truncate">{p.name}</p>
                  <p className="text-xs text-gray-500">{formatINR(p.discountPrice || p.price)} · GST {p.gstRate}%</p>
                </div>
                <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${STATUS_COLOR[p.approvalStatus] || 'bg-gray-100 text-gray-600'}`}>
                  {p.approvalStatus?.replace('_', ' ')}
                </span>
                <Link to={`/seller/products/${p._id}`} className="text-xs text-primary-500 hover:underline ml-2">Edit</Link>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Promo Code Requests */}
      <PromoRequestSection />

      {/* AI Insights Card */}
      <div className="card overflow-hidden">
        <div className="p-4 border-b border-gray-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg flex items-center justify-center"
              style={{ background: 'linear-gradient(135deg,#f97316,#ea580c)' }}>
              <FiZap size={14} className="text-white" />
            </div>
            <h3 className="font-semibold text-gray-800">AI Insights</h3>
            <span className="text-[10px] bg-orange-100 text-orange-600 font-semibold px-2 py-0.5 rounded-full">Powered by Claude</span>
          </div>
          <button
            onClick={async () => {
              setInsightLoad(true);
              try {
                const { data } = await api.get('/ai/seller-insights');
                setInsights(data.insights || []);
                setInsightFetched(true);
              } catch {
                setInsights(['Could not load insights right now. Try again later.']);
                setInsightFetched(true);
              } finally { setInsightLoad(false); }
            }}
            disabled={insightLoad}
            className="text-xs font-semibold px-3 py-1.5 rounded-lg transition-all disabled:opacity-50"
            style={{ background: 'linear-gradient(135deg,#f97316,#ea580c)', color: '#fff' }}
          >
            {insightLoad
              ? <span className="flex items-center gap-1"><span className="w-3 h-3 border-2 border-white/40 border-t-white rounded-full animate-spin" /> Analysing…</span>
              : insightFetched ? '↻ Refresh' : '✦ Get Insights'
            }
          </button>
        </div>
        {!insightFetched ? (
          <div className="p-6 text-center">
            <p className="text-sm text-gray-400">Click "Get Insights" to receive personalised AI recommendations based on your last 30 days of sales.</p>
          </div>
        ) : (
          <ul className="divide-y divide-gray-50">
            {insights.map((tip, i) => (
              <li key={i} className="flex items-start gap-3 px-4 py-3">
                <span className="w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold text-white flex-shrink-0 mt-0.5"
                  style={{ background: 'linear-gradient(135deg,#f97316,#ea580c)' }}>{i + 1}</span>
                <p className="text-sm text-gray-700">{tip}</p>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Alerts */}
      {(stats?.products?.correction_needed > 0 || stats?.products?.rejected > 0) && (
        <div className="bg-orange-50 border border-orange-200 rounded-xl p-4 flex items-start gap-3">
          <FiAlertCircle size={18} className="text-orange-500 flex-shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-semibold text-orange-800">Action needed</p>
            <p className="text-sm text-orange-700 mt-0.5">
              Some products need your attention — check the Products tab for details.
            </p>
            <Link to="/seller/products" className="text-sm text-orange-600 hover:underline font-medium mt-1 inline-block">
              View products →
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
