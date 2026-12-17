// Section navigation that works on phones: instead of a strip you have to swipe sideways, mobile shows ONE button
// ("Orders ▾") that opens a tidy grid of every section; desktop keeps the usual row of tabs.
// tabs: [{ key, label, Icon?, badge? }]   variant: 'bar' (big tabs) | 'pills' (small pills)
import { useEffect, useRef, useState } from 'react';
import { FiChevronDown, FiCheck } from 'react-icons/fi';

export default function TabMenu({ tabs, value, onChange, variant = 'bar', className = '' }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const cur = tabs.find(t => t.key === value) || tabs[0];

  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', close); document.addEventListener('touchstart', close); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('touchstart', close); document.removeEventListener('keydown', esc); };
  }, [open]);

  const pick = (k) => { setOpen(false); onChange(k); };
  const totalBadge = tabs.reduce((s, t) => s + (t.key !== cur?.key && t.badge ? Number(t.badge) : 0), 0);
  const Badge = ({ n }) => n ? <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-black inline-flex items-center justify-center">{n}</span> : null;

  return (
    <div className={className}>
      {/* Phones: one dropdown */}
      <div ref={ref} className="md:hidden relative">
        <button type="button" onClick={() => setOpen(o => !o)} aria-haspopup="menu" aria-expanded={open}
          className="w-full flex items-center gap-2 px-4 py-3 rounded-xl bg-indigo-600 text-white font-black text-sm shadow">
          {cur?.Icon && <cur.Icon size={16} />}
          <span className="flex-1 text-left truncate">{cur?.label}</span>
          {totalBadge > 0 && <Badge n={totalBadge} />}
          <FiChevronDown size={18} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
        {open && (
          <div role="menu" className="absolute left-0 right-0 top-full mt-2 z-[9990] bg-white border border-indigo-100 rounded-2xl shadow-2xl p-2 max-h-[70vh] overflow-y-auto">
            <div className="grid grid-cols-2 gap-1.5">
              {tabs.map(t => (
                <button key={t.key} role="menuitem" onClick={() => pick(t.key)}
                  className={`flex items-center gap-2 px-3 py-3 rounded-xl text-sm font-bold text-left active:scale-[0.97] transition ${t.key === cur?.key ? 'bg-indigo-50 text-indigo-800 border border-indigo-200' : 'bg-gray-50 text-gray-700 border border-transparent'}`}>
                  {t.Icon && <t.Icon size={15} className="shrink-0" />}
                  <span className="flex-1 min-w-0 leading-tight">{t.label}</span>
                  <Badge n={t.badge} />
                  {t.key === cur?.key && <FiCheck size={14} className="text-indigo-600 shrink-0" />}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Desktop / tablet: normal tabs */}
      <div className={`hidden md:flex flex-wrap gap-1 ${variant === 'bar' ? 'rounded-xl p-1 bg-indigo-50 w-fit' : ''}`}>
        {tabs.map(t => variant === 'bar' ? (
          <button key={t.key} onClick={() => onChange(t.key)} className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-bold transition-colors"
            style={value === t.key ? { background: '#fff', color: '#3730a3', boxShadow: '0 1px 4px rgba(55,48,163,0.15)' } : { color: '#6b7280' }}>
            {t.Icon && <t.Icon size={14} />} {t.label} <Badge n={t.badge} />
          </button>
        ) : (
          <button key={t.key} onClick={() => onChange(t.key)} className={`px-3 py-1.5 rounded-full text-xs font-bold ${value === t.key ? 'bg-indigo-600 text-white' : 'bg-white border text-gray-600'}`}>{t.label}</button>
        ))}
      </div>
    </div>
  );
}
