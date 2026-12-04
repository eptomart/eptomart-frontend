// Category dropdown with an inline "+ New category" box (window.prompt does nothing in the iPhone/Android app).
import { useState } from 'react';
import toast from 'react-hot-toast';

export default function CategoryPicker({ value, onChange, categories = [], onCreate, disabled, className = '', placeholder = 'Category (optional)' }) {
  const [adding, setAdding] = useState(false); const [name, setName] = useState(''); const [busy, setBusy] = useState(false);
  const names = [...new Set([...(categories || []).map(c => (typeof c === 'string' ? c : c.name)), ...(value ? [value] : [])])].filter(Boolean);
  const add = async () => {
    const n = name.trim(); if (!n) return;
    setBusy(true);
    try { await onCreate(n); onChange(n); setName(''); setAdding(false); toast.success(`Category “${n}” added`); }
    catch (e) { toast.error(e?.response?.data?.message || 'Could not add category'); }
    finally { setBusy(false); }
  };
  if (adding) return (
    <div className={`flex gap-1 ${className}`}>
      <input autoFocus value={name} onChange={e => setName(e.target.value)} maxLength={60} placeholder="New category name"
        onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} className="border rounded-lg px-3 py-2 text-sm flex-1 min-w-0" />
      <button type="button" disabled={busy || !name.trim()} onClick={add} className="px-3 rounded-lg bg-indigo-600 text-white text-xs font-bold disabled:opacity-50">Add</button>
      <button type="button" onClick={() => { setAdding(false); setName(''); }} className="px-2 rounded-lg border text-xs">✕</button>
    </div>
  );
  return (
    <select value={value || ''} disabled={disabled} onChange={e => e.target.value === '__new' ? setAdding(true) : onChange(e.target.value)}
      className={`border rounded-lg px-3 py-2 text-sm disabled:bg-gray-100 disabled:text-gray-400 ${className}`}>
      <option value="">{placeholder}</option>
      {names.map(n => <option key={n} value={n}>{n}</option>)}
      {onCreate && <option value="__new">+ New category…</option>}
    </select>
  );
}
