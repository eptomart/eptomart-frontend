// In-page confirm dialog. window.confirm() silently returns false inside the iPhone app's web view, which made
// "Remove / Delete / Decline" buttons look dead. This works everywhere:  if (!(await confirmDialog('Delete it?'))) return;
export function confirmDialog(message, { okText = 'Yes, continue', cancelText = 'Cancel', danger = true } = {}) {
  return new Promise((resolve) => {
    const wrap = document.createElement('div');
    wrap.style.cssText = 'position:fixed;inset:0;z-index:100000;background:rgba(0,0,0,.5);display:flex;align-items:center;justify-content:center;padding:20px;font-family:inherit';
    const box = document.createElement('div');
    box.style.cssText = 'background:#fff;border-radius:16px;max-width:360px;width:100%;padding:18px;box-shadow:0 10px 40px rgba(0,0,0,.3)';
    const p = document.createElement('p'); p.textContent = message; p.style.cssText = 'font-size:14px;line-height:1.45;color:#1f2937;margin:0 0 16px;white-space:pre-line';
    const row = document.createElement('div'); row.style.cssText = 'display:flex;gap:8px;justify-content:flex-end';
    const done = (v) => { wrap.remove(); resolve(v); };
    const mk = (label, bg, color, v) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.style.cssText = `padding:10px 16px;border-radius:10px;font-size:13px;font-weight:700;border:${bg === '#fff' ? '1px solid #d1d5db' : 'none'};background:${bg};color:${color}`; b.onclick = () => done(v); return b; };
    row.append(mk(cancelText, '#fff', '#374151', false), mk(okText, danger ? '#dc2626' : '#4f46e5', '#fff', true));
    box.append(p, row); wrap.append(box); wrap.onclick = (e) => { if (e.target === wrap) done(false); };
    document.body.appendChild(wrap);
  });
}
