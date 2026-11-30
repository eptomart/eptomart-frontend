// Super admin (Dev Settings): switch the site-wide AI shopping assistant on/off.
// Off by default — the floating robot is hidden from every customer page.
import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import api from '../../utils/api';

export default function AiAssistantToggle() {
  const [on, setOn] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { api.get('/settings').then(({ data }) => setOn(!!data.settings?.aiAssistantEnabled)).catch(() => setOn(false)); }, []);
  const toggle = async () => {
    setBusy(true);
    try {
      const next = !on;
      await api.put('/settings', { aiAssistantEnabled: next });
      setOn(next);
      toast.success(`AI assistant ${next ? 'enabled' : 'disabled'} for customers`);
    } catch (e) { toast.error(e?.response?.data?.message || 'Failed to update'); }
    setBusy(false);
  };
  if (on === null) return null;
  return (
    <div className="bg-white rounded-2xl border border-gray-200 p-4 flex items-center justify-between gap-3">
      <div>
        <h3 className="font-bold text-gray-700 text-sm">🤖 AI shopping assistant</h3>
        <p className="text-[11px] text-gray-400">Floating chat robot on customer pages. Currently {on ? 'visible to customers' : 'hidden from everyone'}. Takes effect on the next page load.</p>
      </div>
      <button disabled={busy} onClick={toggle} className={`shrink-0 relative w-12 h-7 rounded-full transition ${on ? 'bg-green-500' : 'bg-gray-300'} disabled:opacity-50`}>
        <span className={`absolute top-0.5 w-6 h-6 bg-white rounded-full shadow transition ${on ? 'left-5' : 'left-0.5'}`} />
      </button>
    </div>
  );
}
