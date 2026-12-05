// Product name in three languages: English (required), Tamil script and Tanglish (Tamil in English letters).
// "Auto-fill Tamil" asks the AI; both can be edited by hand.
import { useState } from 'react';
import toast from 'react-hot-toast';
import expressManagerApi from '../../utils/expressManagerApi';

export default function NameFields({ name, nameTamil, nameTanglish, category, onChange, className = '' }) {
  const [busy, setBusy] = useState(false);
  const fill = async () => {
    if (!String(name || '').trim()) return toast.error('Enter the English name first');
    setBusy(true);
    try {
      const { data } = await expressManagerApi.post('/owner/products/translate-name', { name, category });
      onChange({ nameTamil: data.nameTamil || nameTamil || '', nameTanglish: data.nameTanglish || nameTanglish || '' });
      toast.success('Tamil & Tanglish names filled — edit if needed');
    } catch (e) { toast.error(e?.response?.data?.message || 'Could not fill the names right now'); }
    finally { setBusy(false); }
  };
  const f = 'border rounded-lg px-3 py-2 text-sm w-full';
  return (
    <div className={className}>
      <div className="grid grid-cols-2 gap-2">
        <input value={nameTamil || ''} onChange={e => onChange({ nameTamil: e.target.value })} placeholder="தமிழ் பெயர் (Tamil)" className={f} />
        <input value={nameTanglish || ''} onChange={e => onChange({ nameTanglish: e.target.value })} placeholder="Tanglish (e.g. thakkali)" className={f} />
      </div>
      <button type="button" disabled={busy} onClick={fill} className="mt-1 px-3 py-1.5 rounded-lg bg-violet-600 text-white text-xs font-bold disabled:opacity-50">{busy ? 'Filling…' : '✨ Auto-fill Tamil & Tanglish'}</button>
      <span className="text-[10px] text-gray-400 ml-2">Left blank, it fills automatically on save</span>
    </div>
  );
}
