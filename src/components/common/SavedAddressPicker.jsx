/**
 * SavedAddressPicker
 * Shows the user's saved profile addresses as selectable cards. Used in every checkout's address step.
 *
 * Props:
 *   addresses    — user?.addresses array
 *   selectedId   — _id of the currently chosen address (string | null)
 *   onSelect(a)  — called with the full address object when a card is tapped
 *   onNewAddress — called when user taps "+ New Address" to clear selection
 *   onUseCurrent — optional: shows a "Use my current location" chip (the host decides what it does)
 *   onDeleted(a) — optional: called after an address was removed (e.g. to clear a selection that pointed at it)
 *
 * Delete: a small trash button on each card → inline "Remove this address? Yes / No" (no window.confirm — it
 * doesn't work in the iPhone app's web view). Uses the same API as the Profile page.
 */
import { useState } from 'react';
import { FiCheck, FiPlus, FiTrash2, FiCrosshair } from 'react-icons/fi';
import toast from 'react-hot-toast';
import api from '../../utils/api';
import { useAuth } from '../../context/AuthContext';

export default function SavedAddressPicker({ addresses = [], selectedId, onSelect, onNewAddress, onUseCurrent, onDeleted, currentBusy = false }) {
  const { loadUser } = useAuth();
  const [askId, setAskId] = useState(null);   // address awaiting "Remove?" confirmation
  const [busyId, setBusyId] = useState(null);

  const remove = async (addr) => {
    setBusyId(String(addr._id));
    try {
      await api.delete(`/auth/address/${addr._id}`);
      await loadUser?.();
      toast.success('Address removed');
      setAskId(null);
      onDeleted?.(addr);
    } catch { toast.error('Could not remove the address. Please try again.'); }
    finally { setBusyId(null); }
  };

  if (!addresses.length && !onUseCurrent) return null;

  return (
    <div className="mb-4">
      <div className="flex items-center justify-between mb-2">
        <p className="text-xs font-bold text-gray-500 uppercase tracking-wide">{addresses.length ? 'Saved Addresses' : 'Delivery location'}</p>
        {onUseCurrent && (
          <button type="button" onClick={onUseCurrent} disabled={currentBusy}
            className="flex items-center gap-1 text-[11px] font-black text-green-700 bg-green-50 border border-green-200 rounded-full px-2.5 py-1 active:scale-95 disabled:opacity-60">
            <FiCrosshair size={12} /> {currentBusy ? 'Finding you…' : 'Use my current location'}
          </button>
        )}
      </div>
      <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide">
        {addresses.map(addr => {
          const id = String(addr._id);
          const isSelected = selectedId === id;
          const asking = askId === id;
          return (
            <div key={addr._id} className="relative shrink-0 w-52">
              <button
                type="button"
                onClick={() => onSelect(addr)}
                className={`w-full h-full text-left rounded-2xl p-3 border-2 transition ${
                  isSelected ? 'border-green-500 bg-green-50' : 'border-gray-100 bg-white hover:border-green-200'
                }`}
                style={{ boxShadow: isSelected ? '0 0 0 2px rgba(22,163,74,0.15)' : '0 1px 6px rgba(0,0,0,0.06)' }}
              >
                <div className="flex items-start justify-between gap-1 mb-1 pr-7">
                  <span className={`text-[10px] font-black px-2 py-0.5 rounded-full ${isSelected ? 'bg-green-600 text-white' : 'bg-gray-100 text-gray-500'}`}>
                    {addr.label || 'Home'}
                  </span>
                  {isSelected && (
                    <span className="w-5 h-5 rounded-full bg-green-500 flex items-center justify-center shrink-0">
                      <FiCheck size={10} className="text-white" />
                    </span>
                  )}
                </div>
                <p className={`text-xs font-semibold truncate ${isSelected ? 'text-green-800' : 'text-gray-800'}`}>{addr.fullName}</p>
                <p className="text-[11px] text-gray-500 leading-tight mt-0.5 line-clamp-2">
                  {[addr.addressLine1, addr.addressLine2, addr.city].filter(Boolean).join(', ')}
                </p>
                <p className="text-[11px] text-gray-400 mt-0.5">{addr.pincode}</p>
              </button>

              {!asking && (
                <button type="button" onClick={() => setAskId(id)} aria-label="Remove address" title="Remove address"
                  className="absolute top-2 right-2 w-7 h-7 rounded-full flex items-center justify-center text-gray-300 hover:text-red-500 hover:bg-red-50 active:scale-90">
                  <FiTrash2 size={14} />
                </button>
              )}

              {asking && (
                <div className="absolute inset-0 rounded-2xl bg-white/95 border-2 border-red-200 flex flex-col items-center justify-center gap-2 p-3 text-center">
                  <p className="text-xs font-bold text-gray-800">Remove this address?</p>
                  <div className="flex gap-2">
                    <button type="button" onClick={() => remove(addr)} disabled={busyId === id}
                      className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-black active:scale-95 disabled:opacity-60">
                      {busyId === id ? 'Removing…' : 'Yes, remove'}
                    </button>
                    <button type="button" onClick={() => setAskId(null)} className="px-3 py-1.5 rounded-lg border border-gray-200 text-xs font-bold text-gray-600 active:scale-95">Keep</button>
                  </div>
                </div>
              )}
            </div>
          );
        })}

        {/* New address card */}
        <button
          type="button"
          onClick={onNewAddress}
          className={`shrink-0 w-36 flex flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed transition p-3 ${
            selectedId === null
              ? 'border-green-400 bg-green-50 text-green-700'
              : 'border-gray-200 bg-white text-gray-400 hover:border-green-300 hover:text-green-600'
          }`}
        >
          <div className={`w-8 h-8 rounded-full flex items-center justify-center ${selectedId === null ? 'bg-green-100' : 'bg-gray-100'}`}>
            <FiPlus size={16} />
          </div>
          <span className="text-[11px] font-bold text-center leading-tight">
            {selectedId === null ? 'Filling new address' : '+ New Address'}
          </span>
        </button>
      </div>
    </div>
  );
}
