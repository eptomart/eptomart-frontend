// On-screen number pad for the POS. Used with a read-only, inputMode="none" display field so the phone's
// own keyboard never pops up over the quantity / amount being entered. Physical keyboards still work:
// while the pad is mounted, digits, ".", Backspace and Enter are captured (see useNumPadKeys).
import { useEffect } from 'react';
import { FiDelete } from 'react-icons/fi';

/** Applies one pad key to a text value. */
export const applyPadKey = (value, key, { maxLen = 10 } = {}) => {
  const v = String(value ?? '');
  if (key === 'back') return v.slice(0, -1);
  if (key === 'clear') return '';
  if (key === '.') return v.includes('.') || /[a-z]/i.test(v) ? v : (v === '' ? '.' : v + '.');
  if (/^[0-9]$/.test(key)) return v.length >= maxLen || /[a-z]/i.test(v) ? v : v + key;
  if (key === 'g' || key === 'ml' || key === 'kg' || key === 'L') return v && !/[a-z]/i.test(v) ? v + key : v;
  return v;
};

/** Hardware-keyboard support while a pad is on screen. */
export function useNumPadKeys(active, onKey, onEnter) {
  useEffect(() => {
    if (!active) return undefined;
    const h = (e) => {
      if (e.target?.tagName === 'INPUT' && !e.target.readOnly) return;   // a real text field has focus — leave it alone
      if (e.key === 'Enter') { onEnter?.(); e.preventDefault(); }
      else if (e.key === 'Backspace') { onKey('back'); e.preventDefault(); }
      else if (/^[0-9.]$/.test(e.key)) { onKey(e.key); e.preventDefault(); }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [active, onKey, onEnter]);
}

export default function NumPad({ onKey, unitKey = null, className = '' }) {
  const keys = ['7', '8', '9', '4', '5', '6', '1', '2', '3', '.', '0', 'back'];
  const cls = 'h-12 rounded-xl bg-gray-100 text-xl font-black text-gray-800 active:bg-indigo-100 active:scale-95 transition select-none';
  return (
    <div className={`grid grid-cols-3 gap-1.5 ${className}`}>
      {keys.map(k => (
        <button key={k} type="button" onClick={() => onKey(k)} className={cls} aria-label={k === 'back' ? 'Backspace' : k}>
          {k === 'back' ? <FiDelete className="mx-auto" size={20} /> : k}
        </button>
      ))}
      {unitKey && (
        <button type="button" onClick={() => onKey(unitKey)} className={`${cls} col-span-3 !h-10 text-base text-indigo-700 bg-indigo-50`}>{unitKey}</button>
      )}
    </div>
  );
}
