// Procurement Manager portal: today's procurement list (checklist, share, print) + order printing by delivery date.
// Same data the Super Admin sees in the Procurement tab, but: no customer phone numbers, no sale values, nothing else.
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import api, { getProcToken, clearProcToken } from '../../utils/procurementApi';
import PrinterTab from '../admin/koyambedu/PrinterTab';
import { isBluetoothSupported, connectPrinter, disconnectPrinter, isPrinterConnected, printProcurementViaBluetooth } from '../../utils/thermalPrinter';

const B = '/koyambedu/procurement-portal';
const tomorrow = () => new Date(Date.now() + 5.5 * 3600e3 + 86400e3).toISOString().slice(0, 10);
const LABELS = [['anon', 'a, b, c'], ['name', 'Customer name'], ['name_area', 'Name + area'], ['orderId', 'Order #']];

// One stable colour per customer — the same customer has the same colour under every item
const PALETTE = [['#dbeafe', '#1e40af'], ['#dcfce7', '#166534'], ['#fef3c7', '#92400e'], ['#fce7f3', '#9d174d'], ['#ede9fe', '#5b21b6'], ['#ffedd5', '#9a3412'], ['#cffafe', '#155e75'], ['#fee2e2', '#991b1b'], ['#e0e7ff', '#3730a3'], ['#ecfccb', '#3f6212'], ['#f3e8ff', '#6b21a8'], ['#ccfbf1', '#115e59']];
const custKey = (o) => String(o.customerName || o.orderId || '').trim().toLowerCase();

const letters = (ids) => { const m = {}; [...ids].sort().forEach((id, i) => { let n = i, l = ''; do { l = 'abcdefghijklmnopqrstuvwxyz'[n % 26] + l; n = Math.floor(n / 26) - 1; } while (n >= 0); m[id] = l; }); return m; };

function ProcurementList() {
  const [date, setDate] = useState(tomorrow());
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [mode, setMode] = useState('name_area');
  const [supplier, setSupplier] = useState('');
  const [drafts, setDrafts] = useState({});
  const [printerName, setPrinterName] = useState('');
  const printerOn = !!printerName && isPrinterConnected();

  const load = async () => {
    setLoading(true);
    try { const { data: d } = await api.get(`${B}/report?date=${date}`); setData(d); setDrafts({}); }
    catch { toast.error('Could not load the procurement list'); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); /* eslint-disable-next-line */ }, []);

  const groups = useMemo(() => {
    const g = {};
    for (const p of data?.products || []) { const c = p.category || 'Other'; (g[c] = g[c] || { category: c, icon: p.categoryIcon || '🌿', items: [] }).items.push(p); }
    return Object.values(g).sort((a, b) => a.category === 'Other' ? 1 : b.category === 'Other' ? -1 : a.category.localeCompare(b.category));
  }, [data]);
  const letterMap = useMemo(() => letters(new Set((data?.products || []).flatMap(p => (p.orders || []).map(o => o.orderId)))), [data]);
  const colorMap = useMemo(() => {
    const keys = new Set();
    for (const p of data?.products || []) for (const o of p.orders || []) keys.add(custKey(o));
    const m = {}; [...keys].sort().forEach((k, i) => { m[k] = PALETTE[i % PALETTE.length]; });
    return m;
  }, [data]);
  const chip = (o) => { const [bg, fg] = colorMap[custKey(o)] || ['#f3f4f6', '#4b5563']; return { backgroundColor: bg, color: fg }; };
  const label = (o) => {
    const name = (o.customerName || '').trim(), area = (o.area || '').trim();
    if (mode === 'orderId') return `#${o.orderId}`;
    if (mode === 'name') return name || `#${o.orderId}`;
    if (mode === 'name_area') return [name || `#${o.orderId}`, area].filter(Boolean).join(', ');
    return letterMap[o.orderId];
  };
  const breakdown = (p) => (p.orders || []).length > 1 ? p.orders.map(o => `${label(o)} ${Number(o.quantity).toFixed(2)}${p.unit}`).join(', ') : '';

  const patch = async (p, body) => {
    try {
      const { data: r } = await api.patch(`${B}/report/item`, { cycle: date, productKey: p.productKey, productName: p.productName, gradeKey: p.gradeKey, gradeName: p.gradeName, ...body });
      setData(d => ({ ...d, products: d.products.map(x => x.productKey === p.productKey ? { ...x, purchased: r.item.purchased, purchasedByName: r.item.purchasedByName, comment: r.item.comment, packingNote: r.item.packingNote } : x) }));
    } catch { toast.error('Could not save'); }
  };

  const shareText = () => {
    const dl = new Date(date).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
    const out = [supplier.trim() ? `Hi ${supplier.trim()}, greetings from Eptomart! 🌿` : 'Hello, greetings from Eptomart! 🌿', `Here's what we need for ${dl}:`];
    for (const g of groups) {
      out.push('', `${g.icon} *${g.category}*`);
      for (const p of g.items) {
        out.push(`• ${p.productName}${p.gradeName ? ` (${p.gradeName})` : ''} — ${Number(p.totalQty).toFixed(2)} ${p.unit}`);
        const b = breakdown(p); if (b) out.push(`   ↳ ${b}`);
        if (p.packingNote?.trim()) out.push(`   ↳ Pack as: ${p.packingNote.trim()}`);
      }
    }
    out.push('', `Total items: ${data.products.length}`, '', 'Thank you! 🙏 — Team Eptomart');
    return out.join('\n');
  };
  const recordShare = (via) => api.post(`${B}/report/share`, { cycle: date, via, items: data.products.map(p => ({ productKey: p.productKey, qty: p.totalQty })) }).catch(() => {});
  const whatsapp = async () => { window.open(`https://wa.me/?text=${encodeURIComponent(shareText())}`, '_blank'); recordShare('whatsapp'); };
  const copy = async () => { try { await navigator.clipboard.writeText(shareText()); toast.success('Copied'); recordShare('copy'); } catch { toast.error('Could not copy'); } };

  const print = async () => {
    if (!data?.products?.length) return;
    const dl = new Date(date).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
    if (printerOn) {
      try {
        await printProcurementViaBluetooth({ dateLabel: dl, supplier: supplier.trim(), note: mode === 'anon' ? 'Customer names hidden (a, b, c...)' : '', total: data.products.length,
          groups: groups.map(g => ({ category: g.category, items: g.items.map(p => ({ name: `${p.productName}${p.gradeName ? ` (${p.gradeName})` : ''}`, qty: Number(p.totalQty).toFixed(2), unit: p.unit, breakdown: breakdown(p), packingNote: p.packingNote?.trim() || '' })) })) });
        toast.success('Sent to printer');
      } catch (e) { toast.error(e.message || 'Print failed'); setPrinterName(''); }
      return;
    }
    const esc = (s) => String(s ?? '').replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Procurement List — ${dl}</title><style>body{font-family:Arial;padding:24px;color:#222}h1{font-size:18px;margin:0}h3{font-size:13px;margin:16px 0 6px;color:#065f46}p.m{font-size:12px;color:#666}table{width:100%;border-collapse:collapse;font-size:12px}th{text-align:left;border-bottom:2px solid #333;padding:4px 6px}td{border-bottom:1px solid #eee;padding:4px 6px;vertical-align:top}.b{color:#555;font-size:11px}.n{color:#b45309;font-style:italic;font-size:11px}</style></head><body><h1>Eptomart — Procurement List</h1><p class="m">${dl}${supplier.trim() ? ` · Supplier: ${esc(supplier)}` : ''}</p>${groups.map(g => `<h3>${g.icon} ${esc(g.category)}</h3><table><thead><tr><th>Item</th><th>Qty</th><th>Breakdown</th></tr></thead><tbody>${g.items.map(p => `<tr><td>${esc(p.productName)}${p.gradeName ? ` (${esc(p.gradeName)})` : ''}</td><td>${Number(p.totalQty).toFixed(2)} ${esc(p.unit)}</td><td class="b">${esc(breakdown(p))}</td></tr>${p.packingNote?.trim() ? `<tr><td colspan="3" class="n">↳ Pack as: ${esc(p.packingNote)}</td></tr>` : ''}`).join('')}</tbody></table>`).join('')}<p class="m">Total items: ${data.products.length}</p></body></html>`;
    const w = window.open('', '_blank', 'width=800,height=900');
    if (!w) return toast.error('Pop-up blocked — allow pop-ups to print');
    w.document.write(html); w.document.close(); w.onload = () => w.print();
  };

  const conn = async () => { try { const { name } = await connectPrinter(); setPrinterName(name); toast.success(`Connected to ${name}`); } catch (e) { toast.error(e.message || 'Could not connect'); } };

  return (
    <div className="space-y-3">
      <div className="bg-white border rounded-2xl p-3 space-y-2">
        <div className="flex items-end gap-2 flex-wrap">
          <div><label className="text-[11px] font-bold text-gray-500 block mb-1">Delivery date</label>
            <input type="date" value={date} onChange={e => setDate(e.target.value)} className="border rounded-lg px-2 py-2 text-sm" /></div>
          <button onClick={load} disabled={loading} className="px-4 py-2 rounded-lg bg-emerald-700 text-white font-bold text-sm disabled:opacity-50">{loading ? '…' : 'Load'}</button>
          {data && <span className="text-xs text-gray-500 ml-auto">{data.orderCount} orders · {data.purchasedCount}/{data.totalCount} bought</span>}
        </div>
        <div className="flex gap-1.5 flex-wrap items-center">
          <span className="text-[11px] font-bold text-gray-500">Show orders as</span>
          {LABELS.map(([k, l]) => <button key={k} onClick={() => setMode(k)} className={`px-2.5 py-1 rounded-full text-xs font-bold border ${mode === k ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-white text-gray-600'}`}>{l}</button>)}
        </div>
      </div>

      {groups.map(g => (
        <div key={g.category} className="bg-white border rounded-2xl overflow-hidden">
          <div className="px-3 py-2 bg-gray-50 border-b text-sm font-black text-gray-800">{g.icon} {g.category}</div>
          {g.items.map(p => (
            <div key={p.productKey} className={`p-3 border-b last:border-b-0 ${p.purchased ? 'bg-emerald-50/50' : ''}`}>
              <div className="flex items-start gap-3">
                <input type="checkbox" checked={!!p.purchased} onChange={() => patch(p, { purchased: !p.purchased })} className="mt-1 w-5 h-5 accent-emerald-600 shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className={`font-bold text-sm break-words ${p.purchased ? 'line-through text-gray-400' : 'text-gray-900'}`}>{p.productName}{p.gradeName ? ` (${p.gradeName})` : ''}</p>
                  <p className="text-emerald-700 font-black text-lg leading-tight">{Number(p.totalQty).toFixed(2)} <span className="text-sm">{p.unit}</span></p>
                  {(p.orders || []).length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {p.orders.map((o, i) => (
                        <span key={i} className="text-[11px] font-bold px-2 py-1 rounded-lg leading-tight" style={chip(o)}>{label(o)} · {Number(o.quantity).toFixed(2)} {p.unit}</span>
                      ))}
                    </div>
                  )}
                  <input value={drafts[p.productKey + 'c'] ?? p.comment ?? ''} onChange={e => setDrafts(d => ({ ...d, [p.productKey + 'c']: e.target.value }))} onBlur={() => (drafts[p.productKey + 'c'] ?? p.comment ?? '') !== (p.comment || '') && patch(p, { comment: drafts[p.productKey + 'c'] })} placeholder="Comment" className="w-full mt-1.5 text-xs border rounded-lg px-2 py-1.5" />
                  <input value={drafts[p.productKey + 'p'] ?? p.packingNote ?? ''} onChange={e => setDrafts(d => ({ ...d, [p.productKey + 'p']: e.target.value }))} onBlur={() => (drafts[p.productKey + 'p'] ?? p.packingNote ?? '') !== (p.packingNote || '') && patch(p, { packingNote: drafts[p.productKey + 'p'] })} placeholder='Packing note for supplier (e.g. "2 packs of 25kg")' className="w-full mt-1.5 text-xs border rounded-lg px-2 py-1.5" />
                </div>
              </div>
            </div>
          ))}
        </div>
      ))}
      {data && !data.products?.length && <p className="text-center text-gray-400 py-8 text-sm">No confirmed orders for this delivery date.</p>}

      {!!data?.products?.length && (
        <div className="bg-white border rounded-2xl p-3 space-y-2">
          <input value={supplier} onChange={e => setSupplier(e.target.value)} placeholder="Supplier name (optional)" className="w-full border rounded-lg px-2 py-2 text-sm" />
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-gray-600">🖨️ {printerOn ? `Printer: ${printerName}` : 'Printer not connected'}</span>
            {isBluetoothSupported() && (printerOn ? <button onClick={() => { disconnectPrinter(); setPrinterName(''); }} className="font-bold text-gray-500 underline">Disconnect</button> : <button onClick={conn} className="font-bold bg-emerald-700 text-white px-3 py-1.5 rounded-lg">Connect</button>)}
          </div>
          <div className="flex gap-2">
            <button onClick={whatsapp} className="flex-1 py-3 rounded-xl bg-green-600 text-white font-bold text-sm">💬 WhatsApp</button>
            <button onClick={copy} className="flex-1 py-3 rounded-xl border-2 font-bold text-sm text-gray-700">📋 Copy</button>
            <button onClick={print} className="flex-1 py-3 rounded-xl border-2 font-bold text-sm text-gray-700">🖨️ Print</button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function ProcurementPortal() {
  const nav = useNavigate();
  const [tab, setTab] = useState('list');
  const [ok, setOk] = useState(false);
  useEffect(() => {
    if (!getProcToken()) { nav('/procurement/login', { replace: true }); return; }
    api.get(`${B}/me`).then(() => setOk(true)).catch(() => {});
  }, [nav]);
  if (!ok) return <p className="p-6 text-sm text-gray-400">Loading…</p>;
  const name = localStorage.getItem('kbd_procurement_name') || 'Procurement';
  return (
    <div className="min-h-screen bg-gray-50 fit-screen">
      <div className="sticky top-0 z-30 text-white px-4 py-3 flex items-center gap-3" style={{ background: 'linear-gradient(135deg,#064e3b 0%,#065f46 50%,#059669 100%)' }}>
        <img src="/logo-v3.png?v=3" alt="Eptomart" className="bg-white rounded-lg px-1.5 py-1 shrink-0" style={{ height: 28, width: 'auto' }} />
        <div className="flex-1 min-w-0"><p className="font-black leading-tight truncate">Hi, {name} 👋</p><p className="text-[11px] text-emerald-200 truncate">Procurement · Koyambedu Daily</p></div>
        <button onClick={() => { clearProcToken(); nav('/procurement/login', { replace: true }); }} className="text-xs font-bold bg-white/15 px-3 py-1.5 rounded-lg">Logout</button>
      </div>
      <div className="max-w-3xl mx-auto p-3">
        <div className="flex gap-2 mb-3">
          {[['list', '📋 Procurement list'], ['print', '🖨️ Print orders']].map(([k, l]) => (
            <button key={k} onClick={() => setTab(k)} className={`flex-1 py-2.5 rounded-xl text-sm font-black border-2 ${tab === k ? 'border-emerald-600 bg-emerald-50 text-emerald-800' : 'border-gray-200 bg-white text-gray-500'}`}>{l}</button>
          ))}
        </div>
        {tab === 'list' ? <ProcurementList /> : <PrinterTab client={api} base={B} byDeliveryDate hideCustom />}
      </div>
    </div>
  );
}
