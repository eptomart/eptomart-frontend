// Description box with a "Write with AI" button (Express owners / admin acting as owner).
// Uses the product's name, category and unit; anything already typed is treated as notes to improve on.
import { useState } from 'react';
import toast from 'react-hot-toast';
import expressManagerApi from '../../utils/expressManagerApi';

export default function AiDescription({ value, onChange, name, category, unit, rows = 3, className = '' }) {
  const [busy, setBusy] = useState(false);
  const generate = async () => {
    if (!String(name || '').trim()) return toast.error('Enter the product name first');
    setBusy(true);
    try {
      const { data } = await expressManagerApi.post('/owner/products/generate-description', { name, category, unit, notes: value || '' });
      onChange(data.description || '');
      toast.success('Description written — edit it if you like');
    } catch (e) { toast.error(e?.response?.data?.message || 'Could not write the description right now. Try again.'); }
    finally { setBusy(false); }
  };
  return (
    <div className={className}>
      <textarea value={value || ''} onChange={e => onChange(e.target.value)} rows={rows} placeholder="Description (optional) — or tap “Write with AI”"
        className="border rounded-lg px-3 py-2 text-sm w-full" />
      <div className="flex items-center justify-between mt-1">
        <button type="button" disabled={busy} onClick={generate} className="px-3 py-1.5 rounded-lg bg-violet-600 text-white text-xs font-bold disabled:opacity-50">
          {busy ? 'Writing…' : (value ? '✨ Improve with AI' : '✨ Write with AI')}
        </button>
        <span className="text-[10px] text-gray-400">Type a few words first to guide it</span>
      </div>
    </div>
  );
}
