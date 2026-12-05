// Express bulk upload (super admin 6383353101 only): text / CSV / Excel → look in Koyambedu Daily, else create for the chosen store.
import { useState } from 'react';
import toast from 'react-hot-toast';
import api from '../../utils/api';

import { EXPRESS_UNITS as UNITS } from '../../utils/expressUnits';
const ACTIONS = [['koyambedu', 'Use Koyambedu product'], ['update', 'Update existing'], ['create', 'Create new'], ['skip', 'Skip']];
const TEMPLATE = 'Product Name,Tamil Name,Tanglish Name,Category,Unit,Minimum Selling Quantity,Maximum Selling Quantity,AI Description,Actual Price,Discounted Price,Cost,Stock\nTomato,தக்காளி,thakkali,Vegetables,kg,1,10,Fresh country tomato,40,35,28,50\nSoap Bar,சோப்பு,soappu,Personal Care,piece,1,5,,30,25,20,12\n';

export default function BulkUpload({ stores }) {
  const [storeId, setStoreId] = useState(stores?.length === 1 ? stores[0]._id : '');
  const [file, setFile] = useState(null); const [rows, setRows] = useState(null); const [stats, setStats] = useState(null); const [newCats, setNewCats] = useState([]);
  const [goLive, setGoLive] = useState(true); const [ai, setAi] = useState(true); const [aiNames, setAiNames] = useState(true); const [stockMode, setStockMode] = useState('add');
  const [busy, setBusy] = useState(false); const [result, setResult] = useState(null);

  // Excel template from the server (sample rows + a "How to fill" sheet) — download it, or share it
  const repair = async () => {
    if (!storeId) return toast.error('Choose a store first');
    try { const { data } = await api.post('/express/admin/bulk-upload/repair', { storeId }); toast.success(data.fixed ? `Fixed ${data.fixed} earlier-uploaded product${data.fixed > 1 ? 's' : ''} — they can now be added to cart and sold at the counter` : 'Nothing to fix — all uploaded products are already linked'); }
    catch (e) { toast.error(e?.response?.data?.message || 'Could not fix right now'); }
  };
  const getTemplate = async () => { const res = await api.get('/express/admin/bulk-upload/template', { responseType: 'blob' }); return new File([res.data], 'express-bulk-upload-template.xlsx', { type: res.data.type }); };
  const downloadExcel = async () => {
    try { const f = await getTemplate(); const url = URL.createObjectURL(f); const a = document.createElement('a'); a.href = url; a.download = f.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 3000); }
    catch { toast.error('Could not download the template'); }
  };
  const COLS = 'Product Name, Tamil Name, Tanglish Name, Category, Unit, Minimum Selling Quantity, Maximum Selling Quantity, AI Description, Actual Price, Discounted Price, Cost, Stock';
  const shareTemplate = async () => {
    const text = `Eptomart Express bulk upload template — fill one product per row with these columns:\n${COLS}\n\nExample:\nTomato, தக்காளி, thakkali, Vegetables, kg, 1, 10, Fresh country tomato, 40, 35, 28, 50`;
    try {
      const f = await getTemplate();
      if (navigator.canShare?.({ files: [f] })) { await navigator.share({ files: [f], title: 'Express bulk upload template', text }); return; }
    } catch (e) { if (e?.name === 'AbortError') return; }
    // No file sharing here (some in-app browsers) → send the column list through WhatsApp / copy it
    try { await navigator.clipboard?.writeText(text); toast.success('Template copied — paste it anywhere'); } catch { /* clipboard blocked */ }
    window.location.href = `https://wa.me/?text=${encodeURIComponent(text)}`;
  };
  const template = () => { const url = URL.createObjectURL(new Blob([TEMPLATE], { type: 'text/csv' })); const a = document.createElement('a'); a.href = url; a.download = 'express-bulk-upload-template.csv'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 3000); };
  const read = async () => {
    if (!storeId) return toast.error('Choose the Express store first'); if (!file) return toast.error('Choose a file');
    setBusy(true); setResult(null);
    try { const fd = new FormData(); fd.append('file', file); fd.append('storeId', storeId); fd.append('aiNames', String(aiNames));
      const { data } = await api.post('/express/admin/bulk-upload/parse', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      setRows(data.rows.map(r => ({ ...r, koyambeduProductId: r.action === 'koyambedu' ? r.match?.productId : (r.match?.productId || '') }))); setStats(data.stats); setNewCats(data.newCategories || []);
    } catch (e) { toast.error(e?.response?.data?.message || 'Could not read the file'); } finally { setBusy(false); }
  };
  const set = (i, patch) => setRows(rs => rs.map((r, k) => k === i ? { ...r, ...patch } : r));
  const setAction = (i, action) => {
    const r = rows[i];
    if (action === 'koyambedu' && !r.koyambeduProductId) { if (!r.candidates?.length) return toast.error('No Koyambedu match — search below or choose Create new'); set(i, { action, koyambeduProductId: r.candidates[0].productId }); }
    else if (action === 'update' && !r.existingId) return toast.error('This product is not in the store yet');
    else set(i, { action });
  };
  const counts = rows ? ACTIONS.map(([k]) => [k, rows.filter(r => r.action === k).length]) : [];
  const apply = async () => {
    setBusy(true);
    try { const { data } = await api.post('/express/admin/bulk-upload/apply', { storeId, goLive, stockMode, aiDescriptions: ai, rows }); setResult(data); toast.success('Upload finished'); setRows(null); setFile(null); }
    catch (e) { toast.error(e?.response?.data?.message || 'Upload failed'); } finally { setBusy(false); }
  };
  const inp = 'border rounded-lg px-2 py-1 text-xs w-full';

  return (
    <div className="space-y-4 max-w-5xl">
      <div><h2 className="text-lg font-black text-gray-900">⬆ Bulk upload products</h2>
        <p className="text-sm text-gray-500">Upload a text, CSV or Excel file. Each product is looked up in Koyambedu Daily first; if it isn't there, a new product is created for the store you choose.</p></div>

      <div className="bg-white border rounded-2xl p-4 space-y-3">
        <div className="grid sm:grid-cols-2 gap-3">
          <label className="text-xs font-semibold text-gray-500">Express store
            <select value={storeId} onChange={e => setStoreId(e.target.value)} className="border rounded-lg px-3 py-2 text-sm w-full mt-1">
              <option value="">Choose store…</option>{(stores || []).map(s => <option key={s._id} value={s._id}>{s.name}</option>)}</select>
            <button type="button" onClick={repair} className="mt-1 text-[11px] font-bold text-indigo-600 underline">Fix earlier uploads (can't add to cart / counter)</button></label>
          <label className="text-xs font-semibold text-gray-500">File (.txt, .csv, .xlsx)
            <input type="file" accept=".txt,.csv,.xlsx,text/plain,text/csv" onChange={e => setFile(e.target.files?.[0] || null)} className="w-full mt-1 text-sm" /></label>
        </div>
        <div className="flex flex-wrap items-center gap-4 text-sm">
          <label className="flex items-center gap-2"><input type="checkbox" checked={goLive} onChange={e => setGoLive(e.target.checked)} /> Make products live online</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={aiNames} onChange={e => setAiNames(e.target.checked)} /> Fill Tamil &amp; Tanglish names with AI where empty</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={ai} onChange={e => setAi(e.target.checked)} /> Write descriptions with AI where empty (new products)</label>
          <label className="flex items-center gap-2">Stock <select value={stockMode} onChange={e => setStockMode(e.target.value)} className="border rounded-lg px-2 py-1 text-xs"><option value="add">add to existing stock</option><option value="set">set exact stock</option></select></label>
          <span className="flex items-center gap-3 text-xs font-bold text-indigo-600">
            <button onClick={downloadExcel} className="underline">Download Excel template</button>
            <button onClick={template} className="underline">CSV</button>
            <button onClick={shareTemplate} className="px-2.5 py-1 rounded-lg bg-indigo-50 border border-indigo-200">📤 Share template</button>
          </span>
        </div>
        <p className="text-[11px] text-gray-400">Columns it understands: Product Name, Tamil Name, Tanglish Name, Category, Unit, Minimum Selling Quantity, Maximum Selling Quantity, AI Description, Actual Price (shown struck-through), Discounted Price (the selling price), Cost, Stock. A plain text file can simply list one item per line, like “Tomato 5kg”.</p>
        <button onClick={read} disabled={busy} className="px-5 py-2 rounded-lg bg-indigo-600 text-white text-sm font-bold disabled:opacity-50">{busy && !rows ? 'Reading…' : 'Read file & preview'}</button>
      </div>

      {rows && (
        <div className="bg-white border rounded-2xl p-4 space-y-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <b className="text-sm">{rows.length} products</b>
            {counts.map(([k, n]) => <span key={k} className="px-2 py-0.5 rounded-full bg-gray-100 font-bold">{ACTIONS.find(a => a[0] === k)[1]}: {n}</span>)}
          </div>
          {newCats.length > 0 && <p className="text-xs rounded-lg bg-indigo-50 text-indigo-800 px-3 py-2">New categories that will be created for this store: <b>{newCats.join(', ')}</b></p>}
          <div className="overflow-x-auto"><table className="w-full text-xs min-w-[1500px]">
            <thead className="bg-gray-100 text-left"><tr>{['Product', 'Tamil name', 'Tanglish name', 'What to do', 'Category', 'Unit', 'Min qty', 'Max qty', 'Actual ₹ (slashed)', 'Discounted ₹', 'Cost ₹', 'Stock', 'Description'].map(h => <th key={h} className="px-2 py-2">{h}</th>)}</tr></thead>
            <tbody>{rows.map((r, i) => (
              <tr key={r.id} className={`border-t align-top ${r.action === 'skip' ? 'opacity-50' : ''}`}>
                <td className="px-2 py-1.5 w-48"><input value={r.name} onChange={e => set(i, { name: e.target.value })} className={inp} />
                  {r.warn?.map((w, j) => <p key={j} className="text-[10px] text-amber-600">⚠ {w}</p>)}
                  {r.note && <p className="text-[10px] text-gray-400">{r.note}</p>}</td>
                <td className="px-2 py-1.5 w-32"><input value={r.nameTamil || ''} onChange={e => set(i, { nameTamil: e.target.value })} className={inp} /></td>
                <td className="px-2 py-1.5 w-32"><input value={r.nameTanglish || ''} onChange={e => set(i, { nameTanglish: e.target.value })} className={inp} /></td>
                <td className="px-2 py-1.5 w-52">
                  <select value={r.action} onChange={e => setAction(i, e.target.value)} className={inp}>{ACTIONS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
                  {r.action === 'koyambedu' && <select value={r.koyambeduProductId || ''} onChange={e => set(i, { koyambeduProductId: e.target.value })} className={`${inp} mt-1`}>
                    {(r.candidates || []).map(c => <option key={c.productId} value={c.productId}>{c.name} · ₹{c.price}/{c.unit}</option>)}</select>}
                </td>
                <td className="px-2 py-1.5"><input value={r.category || ''} onChange={e => set(i, { category: e.target.value })} className={inp} /></td>
                <td className="px-2 py-1.5 w-24"><select value={r.unit || ''} onChange={e => set(i, { unit: e.target.value })} className={inp}><option value="">auto</option>{UNITS.map(u => <option key={u}>{u}</option>)}</select></td>
                {['minQty', 'maxQty', 'mrp', 'price', 'cost', 'stock'].map(k => <td key={k} className="px-2 py-1.5 w-20"><input type="number" min="0" value={r[k] ?? ''} onChange={e => set(i, { [k]: e.target.value === '' ? null : Number(e.target.value) })} className={inp} /></td>)}
                <td className="px-2 py-1.5 w-56"><textarea rows={2} value={r.description || ''} onChange={e => set(i, { description: e.target.value })} placeholder={r.action === 'create' && ai ? 'AI will write this' : ''} className={inp} /></td>
              </tr>))}</tbody>
          </table></div>
          <div className="flex gap-2">
            <button onClick={apply} disabled={busy} className="px-5 py-2 rounded-lg bg-green-600 text-white text-sm font-bold disabled:opacity-50">{busy ? 'Uploading…' : `Upload ${rows.filter(r => r.action !== 'skip').length} products`}</button>
            <button onClick={() => setRows(null)} className="px-4 py-2 rounded-lg border text-sm">Cancel</button>
          </div>
        </div>
      )}

      {result && (
        <div className="bg-white border rounded-2xl p-4 space-y-2">
          <p className="font-black text-green-700">Done for {result.store}</p>
          <p className="text-sm text-gray-700">From Koyambedu: <b>{result.tally.koyambedu}</b> · Updated: <b>{result.tally.update}</b> · Created new: <b>{result.tally.create}</b> · Skipped: <b>{result.tally.skipped}</b> · AI descriptions: <b>{result.tally.described || 0}</b> · Failed: <b className={result.tally.failed ? 'text-red-600' : ''}>{result.tally.failed}</b></p>
          {result.categoriesCreated?.length > 0 && <p className="text-sm text-indigo-700">New categories created: <b>{result.categoriesCreated.join(', ')}</b></p>}
          {result.results.filter(r => r.status === 'failed').map((r, i) => <p key={i} className="text-xs text-red-600">✗ {r.name}: {r.error}</p>)}
          {result.results.filter(r => r.note).map((r, i) => <p key={i} className="text-xs text-amber-600">• {r.name}: {r.note}</p>)}
        </div>
      )}
    </div>
  );
}
