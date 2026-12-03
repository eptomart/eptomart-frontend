// ============================================
// PROFILE PAGE — with saved addresses
// ============================================
import React, { useState, useCallback, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { FiUser, FiSave, FiMapPin, FiPlus, FiTrash2, FiCheck, FiPackage, FiHeart, FiMessageSquare, FiSend, FiChevronLeft, FiToggleLeft, FiToggleRight, FiExternalLink, FiEdit2, FiShoppingBag } from 'react-icons/fi';
import Navbar from '../components/common/Navbar';
import Footer from '../components/common/Footer';
import { useAuth } from '../context/AuthContext';
import api from '../utils/api';
import toast from 'react-hot-toast';
import { usePincodeAutofill } from '../hooks/usePincodeAutofill';

// ── Messages tab component ────────────────────────────────────
function MessagesTab() {
  const [conversations, setConversations] = useState([]);
  const [active,        setActive]        = useState(null); // selected conversation
  const [loading,       setLoading]       = useState(true);
  const [msgLoading,    setMsgLoading]    = useState(false);
  const [reply,         setReply]         = useState('');
  const [sending,       setSending]       = useState(false);
  const [showNew,       setShowNew]       = useState(false);
  const [newSubject,    setNewSubject]    = useState('');
  const [newMsg,        setNewMsg]        = useState('');
  const [starting,      setStarting]      = useState(false);
  const bottomRef = useRef(null);
  const pollRef   = useRef(null);

  const loadList = async () => {
    try {
      const { data } = await api.get('/conversations/mine');
      setConversations(data.conversations || []);
    } catch (_) {}
    finally { setLoading(false); }
  };

  const loadConv = async (id, silent = false) => {
    if (!silent) setMsgLoading(true);
    try {
      const { data } = await api.get(`/conversations/${id}`);
      setActive(data.conversation);
      setConversations(prev => prev.map(c => c._id === id ? { ...c, unreadByParticipant: 0 } : c));
    } catch (_) {}
    finally { setMsgLoading(false); }
  };

  useEffect(() => { loadList(); }, []);

  // Auto-poll active conversation every 5s
  useEffect(() => {
    clearInterval(pollRef.current);
    if (active?._id) {
      pollRef.current = setInterval(() => loadConv(active._id, true), 5000);
    }
    return () => clearInterval(pollRef.current);
  }, [active?._id]);

  // Scroll to bottom on new messages
  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [active?.messages?.length]);

  const sendReply = async () => {
    if (!reply.trim() || !active) return;
    setSending(true);
    try {
      const { data } = await api.post(`/conversations/${active._id}/reply`, { content: reply });
      setActive(data.conversation);
      setReply('');
    } catch { toast.error('Failed to send'); }
    finally { setSending(false); }
  };

  const startConversation = async (e) => {
    e.preventDefault();
    if (!newSubject.trim() || !newMsg.trim()) return toast.error('Fill in subject and message');
    setStarting(true);
    try {
      const { data } = await api.post('/conversations', { subject: newSubject, content: newMsg });
      setConversations(prev => [data.conversation, ...prev]);
      setShowNew(false);
      setNewSubject(''); setNewMsg('');
      loadConv(data.conversation._id);
      toast.success('Message sent to admin!');
    } catch { toast.error('Failed to start conversation'); }
    finally { setStarting(false); }
  };

  if (loading) return <div className="flex justify-center py-12"><div className="w-6 h-6 border-2 border-primary-500 border-t-transparent rounded-full animate-spin" /></div>;

  // Detail view
  if (active) return (
    <div className="flex flex-col h-[520px]">
      <div className="flex items-center gap-3 mb-4">
        <button onClick={() => { setActive(null); clearInterval(pollRef.current); loadList(); }}
          className="text-gray-400 hover:text-gray-600 p-1">
          <FiChevronLeft size={20} />
        </button>
        <div className="flex-1 min-w-0">
          <p className="font-semibold text-gray-800 truncate">{active.subject}</p>
          <p className="text-xs text-gray-400">{active.status === 'closed' ? '🔒 Closed' : '🟢 Open'}</p>
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto space-y-3 mb-4 pr-1">
        {msgLoading ? (
          <div className="flex justify-center py-8"><div className="w-5 h-5 border-2 border-primary-400 border-t-transparent rounded-full animate-spin" /></div>
        ) : active.messages.map((m, i) => (
          <div key={i} className={`flex ${m.senderType === 'admin' ? 'justify-start' : 'justify-end'}`}>
            <div className={`max-w-[80%] rounded-2xl px-4 py-2.5 text-sm ${
              m.senderType === 'admin'
                ? 'bg-gray-100 text-gray-800 rounded-tl-sm'
                : 'bg-primary-500 text-white rounded-tr-sm'
            }`}>
              <p className={`text-[10px] font-semibold mb-0.5 ${m.senderType === 'admin' ? 'text-gray-500' : 'text-white/70'}`}>
                {m.senderType === 'admin' ? '🛡 Eptomart Support' : 'You'}
              </p>
              <p className="leading-relaxed whitespace-pre-wrap">{m.content}</p>
              <p className={`text-[10px] mt-1 ${m.senderType === 'admin' ? 'text-gray-400' : 'text-white/60'}`}>
                {new Date(m.createdAt).toLocaleString('en-IN', { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' })}
              </p>
            </div>
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      {/* Reply box */}
      {active.status === 'closed' ? (
        <p className="text-center text-xs text-gray-400 py-2 bg-gray-50 rounded-xl">This conversation is closed by admin.</p>
      ) : (
        <div className="flex gap-2">
          <textarea
            value={reply}
            onChange={e => setReply(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendReply(); } }}
            placeholder="Type a message… (Enter to send)"
            rows={2}
            className="input-field flex-1 resize-none text-sm"
          />
          <button onClick={sendReply} disabled={sending || !reply.trim()}
            className="btn-primary px-4 self-end disabled:opacity-60">
            <FiSend size={16} />
          </button>
        </div>
      )}
    </div>
  );

  // List view
  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-semibold text-gray-800">Support Messages</h3>
        <button onClick={() => setShowNew(true)} className="flex items-center gap-1.5 text-sm btn-primary py-1.5 px-3">
          <FiPlus size={14} /> New Message
        </button>
      </div>

      {/* New conversation form */}
      {showNew && (
        <form onSubmit={startConversation} className="bg-gray-50 border border-gray-200 rounded-xl p-4 mb-4 space-y-3">
          <h4 className="text-sm font-semibold text-gray-700">New Message to Admin</h4>
          <input
            value={newSubject}
            onChange={e => setNewSubject(e.target.value)}
            placeholder="Subject"
            className="input-field text-sm w-full"
          />
          <textarea
            value={newMsg}
            onChange={e => setNewMsg(e.target.value)}
            placeholder="Write your message..."
            rows={3}
            className="input-field text-sm w-full resize-none"
          />
          <div className="flex gap-2">
            <button type="button" onClick={() => setShowNew(false)} className="btn-outline text-sm flex-1">Cancel</button>
            <button type="submit" disabled={starting} className="btn-primary text-sm flex-1">
              {starting ? 'Sending…' : 'Send Message'}
            </button>
          </div>
        </form>
      )}

      {conversations.length === 0 ? (
        <div className="text-center py-12 text-gray-400">
          <FiMessageSquare size={36} className="mx-auto mb-3 opacity-40" />
          <p className="text-sm">No messages yet. Start a conversation with our support team.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {conversations.map(c => (
            <button key={c._id} onClick={() => loadConv(c._id)}
              className="w-full text-left border border-gray-200 rounded-xl p-3 hover:border-primary-300 hover:bg-orange-50 transition-all">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-sm text-gray-800 truncate">{c.subject}</p>
                  <p className="text-xs text-gray-400 mt-0.5">
                    {new Date(c.lastMessageAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                  </p>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  {c.unreadByParticipant > 0 && (
                    <span className="bg-primary-500 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full">{c.unreadByParticipant}</span>
                  )}
                  <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${c.status === 'open' ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
                    {c.status}
                  </span>
                </div>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Farmer tab component ──────────────────────────────────────
function FarmerTab() {
  const navigate = useNavigate();
  const [farmer,   setFarmer]   = useState(undefined); // undefined = loading
  const [toggling, setToggling] = useState(false);

  useEffect(() => {
    api.get('/uzhavar/farmer/me')
      .then(r => setFarmer(r.data.farmer || null))
      .catch(() => setFarmer(null));
  }, []);

  const toggleAvailability = async () => {
    setToggling(true);
    try {
      const res = await api.patch('/uzhavar/farmer/toggle-availability');
      setFarmer(f => ({ ...f, availableNow: res.data.availableNow }));
      toast.success(res.data.availableNow ? '🟢 You are now Live!' : '⏸ Set to Offline');
    } catch { toast.error('Failed to update availability'); }
    finally { setToggling(false); }
  };

  // Loading
  if (farmer === undefined) return (
    <div className="flex justify-center py-10">
      <div className="w-6 h-6 border-2 border-green-500 border-t-transparent rounded-full animate-spin" />
    </div>
  );

  // Not a farmer yet
  if (!farmer) return (
    <div className="text-center py-10 px-4">
      <div className="text-5xl mb-4">🌾</div>
      <h3 className="font-bold text-gray-800 text-lg mb-1">You're not registered as a farmer</h3>
      <p className="text-sm text-gray-500 mb-1">Sell your harvest directly to nearby buyers</p>
      <p className="text-xs text-gray-400 mb-6">உழவர் சந்தை · நேரடியாக விற்கவும்</p>
      <button onClick={() => navigate('/uzhavar/farmer/register')}
        className="bg-green-600 text-white font-bold px-6 py-3 rounded-xl hover:bg-green-700 transition-colors">
        🧑‍🌾 Register as Farmer
      </button>
    </div>
  );

  // Registered farmer
  const statusColor = {
    approved:  'bg-green-100 text-green-700',
    pending:   'bg-yellow-100 text-yellow-700',
    rejected:  'bg-red-100 text-red-600',
    suspended: 'bg-orange-100 text-orange-700',
  }[farmer.verificationStatus] || 'bg-gray-100 text-gray-600';

  return (
    <div className="space-y-4">
      {/* Farmer identity card */}
      <div className="bg-gradient-to-r from-green-700 to-lime-600 rounded-2xl p-5 text-white">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs text-green-200 font-semibold uppercase tracking-wider mb-1">Farmer Fresh</p>
            <h3 className="font-black text-lg leading-tight">{farmer.name}</h3>
            <p className="text-green-100 text-sm">{farmer.address?.village ? `${farmer.address.village}, ` : ''}{farmer.address?.district}</p>
            <p className="text-green-200 text-xs mt-0.5">📍 {farmer.deliveryRadius}km delivery radius</p>
          </div>
          <span className={`text-xs font-bold px-2.5 py-1 rounded-full capitalize ${statusColor}`}>
            {farmer.verificationStatus}
          </span>
        </div>

        {/* Live / Offline toggle — only for approved farmers */}
        {farmer.verificationStatus === 'approved' && (
          <div className="mt-4 flex items-center justify-between bg-white/10 rounded-xl px-4 py-3">
            <div>
              <p className="text-white font-semibold text-sm">
                {farmer.availableNow ? '🟢 Currently Live' : '⏸ Currently Offline'}
              </p>
              <p className="text-green-200 text-xs">
                {farmer.availableNow ? 'Buyers can see and order from you' : 'You are hidden from buyers'}
              </p>
            </div>
            <button onClick={toggleAvailability} disabled={toggling}
              className="text-white disabled:opacity-50 transition-colors">
              {farmer.availableNow
                ? <FiToggleRight size={34} className="text-lime-300" />
                : <FiToggleLeft size={34} className="text-white/60" />}
            </button>
          </div>
        )}

        {/* Pending message */}
        {farmer.verificationStatus === 'pending' && (
          <div className="mt-3 bg-yellow-400/20 rounded-xl px-3 py-2 text-xs text-yellow-100">
            ⏳ Your registration is under review. We'll approve within 24–48 hours.
          </div>
        )}

        {/* Rejected message */}
        {farmer.verificationStatus === 'rejected' && farmer.rejectionReason && (
          <div className="mt-3 bg-red-400/20 rounded-xl px-3 py-2 text-xs text-red-100">
            ❌ Rejected: {farmer.rejectionReason}
          </div>
        )}
      </div>

      {/* Stats row */}
      {farmer.verificationStatus === 'approved' && (
        <div className="grid grid-cols-3 gap-3">
          {[
            { label: 'Total Orders', value: farmer.totalOrders || 0, icon: '📦' },
            { label: 'Rating',       value: farmer.ratings?.average ? `${farmer.ratings.average.toFixed(1)}★` : '—', icon: '⭐' },
            { label: 'Acceptance',   value: `${farmer.acceptanceRate || 100}%`, icon: '✅' },
          ].map(s => (
            <div key={s.label} className="bg-white border border-gray-100 rounded-xl p-3 text-center shadow-sm">
              <p className="text-xl mb-0.5">{s.icon}</p>
              <p className="font-black text-gray-800 text-lg leading-tight">{s.value}</p>
              <p className="text-[10px] text-gray-400">{s.label}</p>
            </div>
          ))}
        </div>
      )}

      {/* Action buttons */}
      <div className="space-y-2">
        <button onClick={() => navigate('/uzhavar/farmer')}
          className="w-full flex items-center justify-between bg-white border border-gray-200 rounded-xl px-4 py-3 hover:border-green-300 hover:bg-green-50 transition-all">
          <span className="flex items-center gap-3 text-sm font-semibold text-gray-700">
            <span className="text-lg">🌾</span> Farmer Dashboard
          </span>
          <FiExternalLink size={15} className="text-gray-400" />
        </button>
        <button onClick={() => navigate('/uzhavar/my-orders')}
          className="w-full flex items-center justify-between bg-white border border-gray-200 rounded-xl px-4 py-3 hover:border-green-300 hover:bg-green-50 transition-all">
          <span className="flex items-center gap-3 text-sm font-semibold text-gray-700">
            <span className="text-lg">📦</span> My Farmer Fresh Orders
          </span>
          <FiExternalLink size={15} className="text-gray-400" />
        </button>
        <button onClick={() => navigate('/uzhavar/subscribe')}
          className="w-full flex items-center justify-between bg-white border border-gray-200 rounded-xl px-4 py-3 hover:border-green-300 hover:bg-green-50 transition-all">
          <span className="flex items-center gap-3 text-sm font-semibold text-gray-700">
            <span className="text-lg">💳</span> Subscription Plans
          </span>
          <FiExternalLink size={15} className="text-gray-400" />
        </button>
      </div>
    </div>
  );
}

// ── Delete Account Section ────────────────────
function DeleteAccountSection() {
  const { logout } = useAuth();
  const navigate   = useNavigate();
  const [step,    setStep]    = useState('idle'); // idle | confirm | deleting | deleted
  const [confirm, setConfirm] = useState('');

  const handleDelete = async () => {
    if (confirm.trim().toUpperCase() !== 'DELETE') {
      toast.error('Type DELETE to confirm'); return;
    }
    setStep('deleting');
    try {
      await api.delete('/auth/delete-account');
      // Clear token immediately
      localStorage.removeItem('eptomart_token');
      setStep('deleted');
      // Hard redirect clears React state fully — prevents back-navigation to profile
      setTimeout(() => { window.location.href = '/'; }, 3000);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to delete account');
      setStep('confirm');
    }
  };

  // Full-screen confirmation shown after deletion
  if (step === 'deleted') return (
    <div className="fixed inset-0 bg-white z-[9999] flex flex-col items-center justify-center p-8 text-center">
      <div className="w-20 h-20 bg-red-100 rounded-full flex items-center justify-center mb-5">
        <FiCheck size={36} className="text-red-500" />
      </div>
      <h2 className="text-2xl font-black text-gray-800 mb-2">Account Deleted</h2>
      <p className="text-gray-500 text-sm mb-1">Your account and all personal data have been permanently deleted.</p>
      <p className="text-gray-400 text-xs mb-8">You will be redirected to the home page shortly.</p>
      <button onClick={() => { window.location.href = '/'; }}
        className="bg-gray-800 text-white font-bold px-8 py-3 rounded-xl hover:bg-gray-900 transition">
        Go to Home
      </button>
    </div>
  );

  return (
    <div className="card p-6 mb-6 border-red-100">
      <h2 className="font-bold text-gray-800 mb-1 flex items-center gap-2">
        <FiTrash2 size={16} className="text-red-500" /> Delete Account
      </h2>
      <p className="text-sm text-gray-500 mb-4">
        Permanently delete your account and all associated data. This cannot be undone.
      </p>

      {step === 'idle' && (
        <button onClick={() => setStep('confirm')}
          className="text-sm font-semibold text-red-500 border border-red-300 px-4 py-2 rounded-xl hover:bg-red-50 transition">
          Delete My Account
        </button>
      )}

      {(step === 'confirm' || step === 'deleting') && (
        <div className="space-y-3">
          <div className="bg-red-50 border border-red-200 rounded-xl p-3">
            <p className="text-sm text-red-700 font-semibold">⚠️ This will permanently delete:</p>
            <ul className="text-xs text-red-600 mt-1 space-y-0.5 list-disc list-inside">
              <li>Your profile and login access</li>
              <li>Saved addresses and wishlist</li>
              <li>Cart items</li>
            </ul>
            <p className="text-xs text-red-500 mt-1">Order history is anonymised and retained for legal compliance.</p>
          </div>
          <div>
            <label className="text-xs text-gray-600 font-medium">Type <strong>DELETE</strong> to confirm</label>
            <input
              value={confirm}
              onChange={e => setConfirm(e.target.value)}
              placeholder="DELETE"
              className="w-full mt-1 border border-red-300 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-red-300"
            />
          </div>
          <div className="flex gap-3">
            <button onClick={() => { setStep('idle'); setConfirm(''); }}
              className="flex-1 border-2 border-gray-300 text-gray-600 font-bold py-2.5 rounded-xl text-sm">
              Cancel
            </button>
            <button onClick={handleDelete} disabled={step === 'deleting'}
              className="flex-1 bg-red-500 text-white font-bold py-2.5 rounded-xl hover:bg-red-600 disabled:opacity-60 text-sm transition">
              {step === 'deleting' ? 'Deleting...' : 'Permanently Delete'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Koyambedu Wallet tab component ───────────────────────────
const WALLET_CATEGORY_LABELS = {
  order_cancelled:         { label: 'Order Cancelled Refund',     color: 'var(--brand-2,#16a34a)', icon: '↩️' },
  item_declined:           { label: 'Item Declined — Refund',     color: 'var(--brand-2,#16a34a)', icon: '↩️' },
  price_adjustment_credit: { label: 'Price Adjustment — Credit',  color: 'var(--brand-2,#16a34a)', icon: '📉' },
  price_adjustment_due:    { label: 'Price Adjustment — Due',     color: '#dc2626', icon: '📈' },
  debt_recovery:           { label: 'Debt Recovery',              color: 'var(--brand-2,#16a34a)', icon: '🔄' },
  wallet_applied:          { label: 'Applied at Checkout',        color: '#dc2626', icon: '🛒' },
  cashback:                { label: 'Cashback',                   color: 'var(--brand-2,#16a34a)', icon: '🎁' },
  manual_credit:           { label: 'Manual Credit',              color: 'var(--brand-2,#16a34a)', icon: '👤' },
  manual_debit:            { label: 'Manual Debit',               color: '#dc2626', icon: '👤' },
  refund_paid:             { label: 'Bank Refund',                color: '#dc2626', icon: '🏦' },
  price_revision_credit:   { label: 'Daily Price Drop — Refunded',color: 'var(--brand-2,#16a34a)', icon: '📉' },
  price_revision_debit:    { label: 'Daily Price Rise — Recovered',color:'#dc2626', icon: '📈' },
  manual:                  { label: 'Transaction',                color: '#6b7280', icon: '💳' },
};

function KbdWalletTab() {
  const navigate = useNavigate();
  const [wallet,  setWallet]  = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/koyambedu/wallet')
      .then(r => setWallet(r.data.wallet))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  if (loading) return (
    <div className="flex items-center justify-center py-8">
      <div className="w-6 h-6 border-4 border-green-500 border-t-transparent rounded-full animate-spin" />
    </div>
  );

  if (!wallet) return (
    <p className="text-sm text-gray-500 text-center py-6">Could not load wallet. Try again later.</p>
  );

  const balance         = wallet.balance ?? 0;
  const reservedBalance = wallet.reservedBalance ?? 0;
  const availableBalance = Math.max(0, balance - reservedBalance);
  const isPositive = balance >= 0;
  const transactions = [...(wallet.transactions || [])].reverse().slice(0, 10);

  return (
    <div className="space-y-4">
      {/* Balance card */}
      <div className="rounded-2xl p-5 text-center"
        style={{
          background: isPositive ? 'linear-gradient(135deg,#064e3b,#059669)' : 'linear-gradient(135deg,#7c2d12,#ea580c)',
          boxShadow: isPositive ? '0 8px 24px rgba(22,163,74,0.35)' : '0 8px 24px rgba(234,88,12,0.35)',
        }}>
        <p className="text-emerald-100 text-xs font-bold uppercase tracking-wider mb-1">
          Koyambedu Wallet Balance
        </p>
        <p className="text-white font-black text-4xl mb-1">
          {isPositive ? '' : '−'}₹{Math.abs(balance).toFixed(2)}
        </p>
        <p className="text-white/70 text-xs">
          {!isPositive
            ? 'Will be recovered on next order'
            : availableBalance > 0
              ? `₹${availableBalance.toFixed(2)} available — auto-applied on next order`
              : balance > 0
                ? `₹${reservedBalance.toFixed(2)} reserved for pending refund`
                : 'No balance — all settled'}
        </p>
        {/* Show available vs reserved breakdown when there's a reservation */}
        {isPositive && reservedBalance > 0 && balance > 0 && (
          <div className="mt-3 flex gap-2 justify-center">
            <div className="bg-white/10 rounded-xl px-3 py-1.5 text-center">
              <p className="text-white/60 text-[9px] font-semibold">AVAILABLE</p>
              <p className="text-white font-black text-sm">₹{availableBalance.toFixed(2)}</p>
            </div>
            <div className="bg-white/10 rounded-xl px-3 py-1.5 text-center">
              <p className="text-white/60 text-[9px] font-semibold">RESERVED</p>
              <p className="text-amber-300 font-black text-sm">₹{reservedBalance.toFixed(2)}</p>
            </div>
          </div>
        )}
      </div>

      {/* Recent transactions */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <p className="font-bold text-gray-800 text-sm">Recent Transactions</p>
          <button
            onClick={() => navigate('/koyambedu/wallet')}
            className="text-xs font-bold text-green-600 flex items-center gap-1">
            View All →
          </button>
        </div>

        {transactions.length === 0 ? (
          <p className="text-sm text-gray-400 text-center py-4">No transactions yet.</p>
        ) : (
          <div className="space-y-2">
            {transactions.map((tx, i) => {
              const cfg = WALLET_CATEGORY_LABELS[tx.category] || WALLET_CATEGORY_LABELS.manual;
              return (
                <div key={i} className="flex items-center gap-3 bg-white rounded-xl px-3 py-2.5"
                  style={{ border: '1px solid #f3f4f6' }}>
                  <span className="text-lg shrink-0">{cfg.icon}</span>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-semibold text-gray-700 truncate">{cfg.label}</p>
                    {tx.orderId && (
                      <p className="text-[10px] text-gray-400">#{tx.orderId}</p>
                    )}
                    <p className="text-[10px] text-gray-400">
                      {new Date(tx.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                    </p>
                  </div>
                  <span className="text-sm font-black shrink-0" style={{ color: cfg.color }}>
                    {tx.type === 'credit' ? '+' : '−'}₹{tx.amount.toFixed(2)}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <button
        onClick={() => navigate('/koyambedu/wallet')}
        className="w-full py-3 rounded-2xl font-bold text-sm text-white transition active:scale-[0.98]"
        style={{ background: 'linear-gradient(135deg,#064e3b,var(--brand-2,#16a34a))', boxShadow: '0 4px 14px rgba(22,163,74,0.35)' }}>
        Open Full Wallet →
      </button>
    </div>
  );
}

const BLANK_ADDR = { label: 'Home', fullName: '', phone: '', addressLine1: '', addressLine2: '', city: '', state: '', pincode: '', isDefault: false };
const INDIAN_MOBILE = /^[6-9]\d{9}$/;

export default function Profile() {
  const { user, updateProfile, loadUser } = useAuth();
  // Express store owner? (assigned by admin against this user's mobile)
  const [ownedStore, setOwnedStore] = useState(null);
  useEffect(() => {
    if (!user) return;
    api.get('/express/manager/owner-access').then(({ data }) => setOwnedStore(data.isOwner ? { ...data.store, role: data.role } : null)).catch(() => setOwnedStore(null));
  }, [user?._id]);
  const [tab,         setTab]         = useState('profile'); // 'profile' | 'farmer' | 'messages' | 'kbdwallet'
  const [name,        setName]        = useState(user?.name || '');
  const [saving,      setSaving]      = useState(false);
  const [showAddAddr, setShowAddAddr] = useState(false);
  const [addrForm,    setAddrForm]    = useState(BLANK_ADDR);
  const [savingAddr,  setSavingAddr]  = useState(false);
  const [editingAddrId, setEditingAddrId] = useState(null); // non-null = editing this address instead of creating new

  const { lookupPincode, pincodeLoading } = usePincodeAutofill(
    useCallback(({ city, state }) => setAddrForm(f => ({ ...f, city, state })), [])
  );

  const addresses = user?.addresses || [];

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try { await updateProfile({ name }); }
    finally { setSaving(false); }
  };

  const handleAddAddress = async (e) => {
    e.preventDefault();
    if (!addrForm.fullName || !addrForm.phone || !addrForm.addressLine1 || !addrForm.city || !addrForm.state || !addrForm.pincode) {
      return toast.error('Please fill in all required fields');
    }
    if (!INDIAN_MOBILE.test(addrForm.phone)) {
      return toast.error('Enter a valid 10-digit Indian mobile number (starts with 6-9)');
    }
    setSavingAddr(true);
    try {
      if (editingAddrId) {
        await api.put(`/auth/address/${editingAddrId}`, addrForm);
        toast.success('Address updated!');
      } else {
        await api.post('/auth/add-address', addrForm);
        toast.success('Address saved!');
      }
      await loadUser();
      setShowAddAddr(false);
      setEditingAddrId(null);
      setAddrForm(BLANK_ADDR);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save address');
    } finally { setSavingAddr(false); }
  };

  const startEditAddress = (addr) => {
    setEditingAddrId(addr._id);
    setAddrForm({
      label: addr.label || 'Home', fullName: addr.fullName || '', phone: addr.phone || '',
      addressLine1: addr.addressLine1 || '', addressLine2: addr.addressLine2 || '',
      city: addr.city || '', state: addr.state || '', pincode: addr.pincode || '',
      isDefault: !!addr.isDefault,
    });
    setShowAddAddr(true);
  };

  const deleteAddress = async (addressId) => {
    if (!confirm('Remove this address?')) return;
    try {
      await api.delete(`/auth/address/${addressId}`);
      await loadUser();
      toast.success('Address removed');
    } catch { toast.error('Failed to remove address'); }
  };

  const setDefault = async (addressId) => {
    try {
      await api.patch(`/auth/address/${addressId}/default`);
      await loadUser();
      toast.success('Default address updated');
    } catch { toast.error('Failed to update'); }
  };

  const setA = (k, v) => setAddrForm(f => ({ ...f, [k]: v }));

  return (
    <>
      <Helmet><title>My Profile — Eptomart</title></Helmet>
      <Navbar />

      <main className="max-w-2xl mx-auto px-4 py-8 min-h-screen">
        <h1 className="text-2xl font-bold text-gray-800 mb-4">👤 My Profile</h1>

        {/* Tab bar */}
        <div className="flex gap-1 bg-gray-100 rounded-xl p-1 mb-6 overflow-x-auto scrollbar-hide">
          {[
            ['profile',   FiUser,          'Profile'],
            ['farmer',    null,            '🌾 Farmer'],
            ['messages',  FiMessageSquare, 'Messages'],
            ['kbdwallet', null,            '💚 KBD Wallet'],
          ].map(([key, Icon, label]) => (
            <button key={key} onClick={() => setTab(key)}
              className={`flex-shrink-0 flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium transition-all ${tab === key ? 'bg-white text-primary-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}>
              {Icon ? <Icon size={14} /> : null} {label}
            </button>
          ))}
        </div>

        {tab === 'farmer' && (
          <div className="card p-6 mb-6">
            <FarmerTab />
          </div>
        )}

        {tab === 'messages' && (
          <div className="card p-6 mb-6">
            <MessagesTab />
          </div>
        )}

        {tab === 'kbdwallet' && (
          <div className="card p-6 mb-6">
            <KbdWalletTab />
          </div>
        )}

        {tab === 'profile' && <>
        {/* Profile card */}
        <div className="card p-6 mb-6">
          <div className="flex items-center gap-4 mb-6">
            <div className="w-16 h-16 bg-primary-100 rounded-2xl flex items-center justify-center">
              <span className="text-primary-600 font-bold text-2xl">{user?.name?.charAt(0)?.toUpperCase()}</span>
            </div>
            <div>
              <h2 className="font-bold text-lg text-gray-800">{user?.name}</h2>
              <p className="text-sm text-gray-500">{user?.email || user?.phone}</p>
              <span className={`badge mt-1 ${user?.role === 'admin' ? 'bg-purple-100 text-purple-700' : user?.role === 'seller' ? 'bg-blue-100 text-blue-700' : 'bg-green-100 text-green-700'}`}>
                {user?.role}
              </span>
            </div>
          </div>

          <form onSubmit={handleSave} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">Full Name</label>
              <input type="text" value={name} onChange={e => setName(e.target.value)} className="input-field" />
            </div>
            {user?.email && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">Email</label>
                <input type="email" value={user.email} disabled className="input-field bg-gray-50" />
              </div>
            )}
            {user?.phone && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">Phone</label>
                <input type="text" value={user.phone} disabled className="input-field bg-gray-50" />
              </div>
            )}
            <button type="submit" disabled={saving} className="btn-primary flex items-center gap-2">
              <FiSave size={15} /> {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </form>
        </div>

        {/* Saved addresses */}
        <div className="card p-6 mb-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-bold text-gray-800 flex items-center gap-2">
              <FiMapPin size={18} className="text-primary-500" /> Saved Addresses
            </h2>
            <button onClick={() => { setShowAddAddr(true); setEditingAddrId(null); setAddrForm(BLANK_ADDR); }}
              className="flex items-center gap-1.5 text-sm text-primary-500 hover:text-primary-600 font-medium">
              <FiPlus size={14} /> Add Address
            </button>
          </div>

          {addresses.length === 0 ? (
            <p className="text-sm text-gray-400 text-center py-4">No saved addresses yet. Add one for faster checkout & delivery estimates.</p>
          ) : (
            <div className="space-y-3">
              {addresses.map(addr => (
                <div key={addr._id}
                  className={`border-2 rounded-xl p-3 transition-all ${addr.isDefault ? 'border-primary-400 bg-orange-50' : 'border-gray-100'}`}>
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="flex items-center gap-2 mb-0.5">
                        <span className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full font-medium">{addr.label}</span>
                        {addr.isDefault && <span className="text-xs bg-primary-100 text-primary-600 px-2 py-0.5 rounded-full font-medium">Default</span>}
                      </div>
                      <p className="font-medium text-gray-800 text-sm">{addr.fullName} · {addr.phone}</p>
                      <p className="text-xs text-gray-500">{addr.addressLine1}{addr.addressLine2 ? `, ${addr.addressLine2}` : ''}</p>
                      <p className="text-xs text-gray-500">{addr.city}, {addr.state} — {addr.pincode}</p>
                    </div>
                    <div className="flex gap-1.5 ml-2">
                      {!addr.isDefault && (
                        <button onClick={() => setDefault(addr._id)} title="Set as default"
                          className="text-gray-400 hover:text-primary-500 p-1.5 rounded-lg hover:bg-orange-50">
                          <FiCheck size={14} />
                        </button>
                      )}
                      <button onClick={() => startEditAddress(addr)} title="Edit"
                        className="text-gray-400 hover:text-primary-500 p-1.5 rounded-lg hover:bg-orange-50">
                        <FiEdit2 size={14} />
                      </button>
                      <button onClick={() => deleteAddress(addr._id)} title="Remove"
                        className="text-gray-300 hover:text-red-400 p-1.5 rounded-lg hover:bg-red-50">
                        <FiTrash2 size={14} />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Add address form */}
          {showAddAddr && (
            <form onSubmit={handleAddAddress} className="mt-4 border-t pt-4 space-y-3">
              <h3 className="text-sm font-semibold text-gray-700">{editingAddrId ? 'Edit Address' : 'New Address'}</h3>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Label</label>
                  <select value={addrForm.label} onChange={e => setA('label', e.target.value)} className="input-field text-sm">
                    {['Home', 'Work', 'Other'].map(l => <option key={l}>{l}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Full Name *</label>
                  <input value={addrForm.fullName} onChange={e => setA('fullName', e.target.value)} className="input-field text-sm" placeholder="John Doe" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Phone *</label>
                  <input
                    value={addrForm.phone}
                    onChange={e => setA('phone', e.target.value.replace(/\D/g,'').slice(0,10))}
                    className={`input-field text-sm ${addrForm.phone && !INDIAN_MOBILE.test(addrForm.phone) ? 'border-red-400 focus:ring-red-300' : ''}`}
                    placeholder="9876543210"
                    inputMode="numeric"
                  />
                  {addrForm.phone && !INDIAN_MOBILE.test(addrForm.phone) && (
                    <p className="text-xs text-red-500 mt-0.5">Enter a valid 10-digit Indian mobile number</p>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Pincode *</label>
                  <div className="relative">
                    <input value={addrForm.pincode}
                      onChange={e => { const v = e.target.value.replace(/\D/g,'').slice(0,6); setA('pincode', v); lookupPincode(v); }}
                      className="input-field text-sm pr-8" placeholder="600001" />
                    {pincodeLoading && (
                      <span className="absolute right-2 top-1/2 -translate-y-1/2 w-3 h-3 border-2 border-primary-400 border-t-transparent rounded-full animate-spin" />
                    )}
                  </div>
                  <p className="text-xs text-gray-400 mt-0.5">City & state auto-filled</p>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Address Line 1 *</label>
                <input value={addrForm.addressLine1} onChange={e => setA('addressLine1', e.target.value)} className="input-field text-sm" placeholder="House No, Street Name" />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Landmark (optional)</label>
                <input value={addrForm.addressLine2} onChange={e => setA('addressLine2', e.target.value)} className="input-field text-sm" placeholder="Near school, landmark" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">City *</label>
                  <input value={addrForm.city} onChange={e => setA('city', e.target.value)} className="input-field text-sm" placeholder="Chennai" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">State *</label>
                  <input value={addrForm.state} onChange={e => setA('state', e.target.value)} className="input-field text-sm" placeholder="Tamil Nadu" />
                </div>
              </div>
              <div className="flex items-center gap-2">
                <input type="checkbox" id="defAddr" checked={addrForm.isDefault} onChange={e => setA('isDefault', e.target.checked)} className="accent-primary-500" />
                <label htmlFor="defAddr" className="text-sm text-gray-600">Set as default address</label>
              </div>
              <div className="flex gap-3">
                <button type="button" onClick={() => { setShowAddAddr(false); setEditingAddrId(null); }} className="btn-outline flex-1 text-sm">Cancel</button>
                <button type="submit" disabled={savingAddr} className="btn-primary flex-1 text-sm">
                  {savingAddr ? 'Saving...' : editingAddrId ? 'Update Address' : 'Save Address'}
                </button>
              </div>
            </form>
          )}
        </div>

        {ownedStore && (
          <Link to={ownedStore.role === 'manager' || ownedStore.role === 'accountant' ? '/express/manager' : '/express/owner'} className="card p-4 mb-3 flex items-center gap-3 border-2 border-indigo-200 hover:border-indigo-400 transition-all">
            <FiShoppingBag size={22} className="text-indigo-600" />
            <div className="flex-1">
              <p className="font-bold text-gray-800 text-sm">Manage Store</p>
              <p className="text-xs text-gray-500">{ownedStore.name} · {ownedStore.role === 'manager' ? 'orders & stock (manager)' : ownedStore.role === 'accountant' ? 'accounts & orders (accountant)' : 'products, orders, team & accounts'}</p>
            </div>
            <FiChevronLeft size={16} className="text-gray-400 rotate-180" />
          </Link>
        )}

        {/* Quick links */}
        <div className="grid grid-cols-2 gap-3">
          <Link to="/orders" className="card p-4 flex items-center gap-3 hover:border-primary-300 border-2 border-transparent transition-all">
            <FiPackage size={20} className="text-primary-500" />
            <div>
              <p className="font-semibold text-gray-800 text-sm">My Orders</p>
              <p className="text-xs text-gray-500">Track & manage</p>
            </div>
          </Link>
          <Link to="/wishlist" className="card p-4 flex items-center gap-3 hover:border-red-300 border-2 border-transparent transition-all">
            <FiHeart size={20} className="text-red-400" />
            <div>
              <p className="font-semibold text-gray-800 text-sm">My Wishlist</p>
              <p className="text-xs text-gray-500">Saved items</p>
            </div>
          </Link>
        </div>
        {/* Delete Account */}
        <DeleteAccountSection />

        </> }
      </main>
      <Footer />
    </>
  );
}
