// Home shortcuts: "Order again" for returning customers, otherwise the
// first-order welcome offer banner. Both hide themselves when not relevant.
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import api from '../../utils/api';
import { useAuth } from '../../context/AuthContext';
import ReorderButton from '../orders/ReorderButton';

export default function HomeRepeatStrip() {
  const { user } = useAuth();
  const [last, setLast] = useState(null);
  const [offer, setOffer] = useState(null);

  useEffect(() => {
    let off = false;
    if (user) {
      api.get('/v2/orders', { params: { limit: 1 } })
        .then(({ data }) => { if (!off) setLast((data.orders || [])[0] || null); })
        .catch(() => {});
    } else {
      setLast(null);
    }
    api.get('/koyambedu/public/welcome-offer')
      .then(({ data }) => { if (!off) setOffer(data.offer || null); })
      .catch(() => {});
    return () => { off = true; };
  }, [user]);

  if (last) {
    return (
      <div className="mx-3 md:mx-0 mb-3 flex items-center justify-between gap-3 rounded-xl border border-green-200 bg-green-50 px-3 py-2.5">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-green-900">Order again</p>
          <p className="text-xs text-green-800 truncate">
            Last order {last.orderId ? `#${last.orderId} ` : ''}{last.itemCount ? `· ${last.itemCount} items` : ''}
          </p>
        </div>
        <ReorderButton order={{ vertical: last.vertical, id: last.id }} compact />
      </div>
    );
  }

  if (offer) {
    const amt = offer.type === 'percent' ? `${offer.value}%` : `₹${offer.value}`;
    const copy = () => {
      try { navigator.clipboard?.writeText(offer.code); toast.success(`Code ${offer.code} copied`); } catch { /* ignore */ }
    };
    return (
      <div className="mx-3 md:mx-0 mb-3 flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-amber-900">{amt} off your first order</p>
          <p className="text-xs text-amber-800 truncate">
            Use code <button type="button" onClick={copy} className="font-bold underline">{offer.code}</button>
            {offer.minOrder ? ` · min ₹${offer.minOrder}` : ''}
          </p>
        </div>
        <Link to="/koyambedu" className="shrink-0 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white">Shop now</Link>
      </div>
    );
  }
  return null;
}
