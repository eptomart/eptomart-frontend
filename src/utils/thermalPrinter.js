// ============================================
// THERMAL PRINTER UTILITY — Koyambedu Daily admin "Printer" tab
// ============================================
// New, standalone module. Not imported anywhere except the new PrinterTab —
// touching nothing else in the app.
//
// Two independent ways to get a packing slip onto paper:
//   1. Direct Bluetooth (Web Bluetooth + hand-rolled ESC/POS bytes) — one
//      tap, no OS print dialog, but only works in Chrome/Edge on Android,
//      Windows, macOS, ChromeOS, Linux. NOT supported in Safari/iOS at all
//      (Apple has never implemented Web Bluetooth in WebKit) — that's a
//      platform limitation, not a bug here.
//   2. System print dialog fallback — formats the same content as a 58mm-
//      wide HTML slip and sends it through the browser's normal Print
//      dialog. Works everywhere (any device/browser), as long as the
//      thermal printer is set up as a system printer (its usual USB/
//      Bluetooth driver, one-time setup on that device).
//
// Whether the direct-Bluetooth path actually pairs with a given printer
// depends on the printer speaking Bluetooth LOW ENERGY (BLE/GATT) rather
// than classic Bluetooth SPP — Web Bluetooth can only talk to BLE devices.
// Cheap "mini portable" printers sold with their own phone app (like the
// Seznik line) sometimes use classic SPP, which no website can reach; if
// that's the case here, path 2 above always still works as a safety net.

import { thoughtForDate } from './foodThoughts';

// ── ESC/POS byte-level primitives ─────────────────────────────
const ESC = 0x1b, GS = 0x1d, LF = 0x0a;

const encoder = new TextEncoder(); // UTF-8 — most modern thermal-printer
// firmware (including generic Chinese ESC/POS clones) accepts UTF-8 fine for
// plain ASCII text; non-ASCII characters (e.g. ₹) are replaced before
// encoding since older firmware/codepages can mangle them (see asciiSafe()).

const asciiSafe = (s = '') => String(s).replace(/₹/g, 'Rs.').replace(/[^\x00-\x7F]/g, '');

const bytesInit        = () => new Uint8Array([ESC, 0x40]); // ESC @ — initialize printer
const bytesBoldOn       = () => new Uint8Array([ESC, 0x45, 1]);
const bytesBoldOff      = () => new Uint8Array([ESC, 0x45, 0]);
const bytesAlignLeft    = () => new Uint8Array([ESC, 0x61, 0]);
const bytesAlignCenter  = () => new Uint8Array([ESC, 0x61, 1]);
const bytesDoubleOn     = () => new Uint8Array([GS, 0x21, 0x11]);  // double width+height
const bytesDoubleOff    = () => new Uint8Array([GS, 0x21, 0x00]);
const bytesFeed         = (lines = 1) => new Uint8Array(Array(lines).fill(LF));
const bytesText         = (s) => encoder.encode(asciiSafe(s));

const concatBytes = (chunks) => {
  const total = chunks.reduce((n, c) => n + c.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) { out.set(c, offset); offset += c.length; }
  return out;
};

const LINE_WIDTH = 32; // characters per line on a 58mm printer (approx, Font A)

/**
 * Build one exactly-LINE_WIDTH-character item line: "1. Tomato ....... 3 kg".
 * The previous version measured the name/qty against LINE_WIDTH but then
 * printed it with a separate "1. " / "12. " prefix tacked on afterwards —
 * once the prefix was included the real line length went past the
 * printer's physical character width, so the terminal wrapped mid-line and
 * the unit (e.g. "kg") landed on its own line instead of staying aligned
 * next to the quantity. Folding the prefix into the same width budget here
 * fixes that for any item, including double-digit numbering (10., 11.…).
 */
const itemLine = (index, name, qtyUnit) => {
  const prefix = `${index + 1}. `;
  const maxNameLen = Math.max(3, LINE_WIDTH - prefix.length - qtyUnit.length - 1);
  const truncated = String(name).length > maxNameLen
    ? String(name).slice(0, maxNameLen - 1) + '.'
    : String(name);
  const dots = '.'.repeat(Math.max(1, LINE_WIDTH - prefix.length - truncated.length - qtyUnit.length));
  return `${prefix}${truncated}${dots}${qtyUnit}`;
};

// Per-item checklist row — plain ASCII brackets, not unicode checkbox
// glyphs, so it renders correctly on every printer regardless of codepage
// (unicode ☐ often prints as "?" on cheap ESC/POS firmware).
const ITEM_CHECKBOX_ROW = '   [ ] Packed   [ ] Delivered';

// Office line printed on every packing slip / pack label (company number, NOT customer data).
const OFFICE_PHONE = '+91 95000 50027';
const TAMIL_FONT = '"Noto Sans Tamil","Latha","Tamil Sangam MN","Nirmala UI",Arial,sans-serif';

/**
 * Tamil can't be sent as text to a cheap ESC/POS printer (no Tamil codepage), so
 * it is drawn as a picture: word-wrapped to the 58 mm paper (384 dots) and sent
 * as GS v 0 raster bytes. Returns an empty array in non-browser contexts.
 */
function rasterWrapped(text, { px = 22, bold = false, indentDots = 0, align = 'left' } = {}) {
  if (!text || typeof document === 'undefined') return new Uint8Array(0);
  const widthDots = 384;
  const font = `${bold ? 'bold ' : ''}${px}px ${TAMIL_FONT}`;
  const measure = document.createElement('canvas').getContext('2d');
  measure.font = font;
  const maxW = widthDots - indentDots - 6;
  const lines = [];
  let cur = '';
  for (const word of String(text).split(/\s+/)) {
    const test = cur ? `${cur} ${word}` : word;
    if (cur && measure.measureText(test).width > maxW) { lines.push(cur); cur = word; } else cur = test;
  }
  if (cur) lines.push(cur);
  const lineH = Math.round(px * 1.5), H = lineH * lines.length + 4;
  const canvas = document.createElement('canvas');
  canvas.width = widthDots; canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, widthDots, H);
  ctx.fillStyle = '#000'; ctx.textBaseline = 'middle'; ctx.font = font;
  ctx.textAlign = align === 'center' ? 'center' : 'left';
  lines.forEach((ln, i) => ctx.fillText(ln, align === 'center' ? widthDots / 2 : indentDots, lineH * i + lineH / 2 + 2));
  const { data } = ctx.getImageData(0, 0, widthDots, H);
  const bytesPerRow = widthDots / 8;
  const out = new Uint8Array(8 + bytesPerRow * H);
  out.set([GS, 0x76, 0x30, 0x00, bytesPerRow & 0xff, bytesPerRow >> 8, H & 0xff, H >> 8], 0);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < widthDots; x++) {
      if (data[(y * widthDots + x) * 4] < 150) out[8 + y * bytesPerRow + (x >> 3)] |= 0x80 >> (x & 7);
    }
  }
  return out;
}

/**
 * Build the raw ESC/POS byte stream for one order's packing slip.
 * @param {object} order - { orderId, placedAt, customerName, customerArea, customerAddress, deliverySlot, items }
 * @param {object} [opts] - { itemsOnly: array of item names to restrict to (pack label mode) }
 */
function buildEscPosSlip(order, opts = {}) {
  const items = opts.itemsOnly
    ? order.items.filter(it => opts.itemsOnly.includes(it.name))
    : order.items;
  const isLabel = !!opts.itemsOnly;

  const chunks = [bytesInit(), bytesAlignCenter(), bytesDoubleOn(), bytesBoldOn()];
  chunks.push(bytesText('EPTOMART\n'));
  chunks.push(bytesDoubleOff());
  chunks.push(bytesText(isLabel ? 'PACK LABEL\n' : 'PACKING SLIP\n'));
  chunks.push(bytesBoldOff(), bytesAlignLeft());
  chunks.push(bytesText('-'.repeat(LINE_WIDTH) + '\n'));
  chunks.push(bytesText(`Order: ${order.orderId}\n`));
  // order.timeLabel is optional and only ever set by the Custom Print panel
  // (a manually-entered date/time isn't a full timestamp worth trusting for
  // display precision the way a real order's placedAt is) — real orders
  // never set it, so their printed slips are completely unchanged.
  chunks.push(bytesText(`Date: ${new Date(order.placedAt).toLocaleDateString('en-IN')}${order.timeLabel ? ' ' + order.timeLabel : ''}\n`));
  if (order.showDelivery && order.deliveryDay) chunks.push(bytesText(`Deliver on: ${new Date(order.deliveryDay).toLocaleDateString('en-IN')}\n`));
  if (order.deliverySlot) chunks.push(bytesText(`Slot: ${order.deliverySlot}\n`));
  chunks.push(bytesBoldOn());
  chunks.push(bytesText(`Customer: ${order.customerName}\n`));
  chunks.push(bytesBoldOff());
  // Customer phone numbers are deliberately NEVER printed on slips/labels (privacy —
  // printed paper gets handled by many people). Only Super Admin can see phones, on screen.
  // Full slip (stays with the order): print the full delivery address.
  // Pack label (may be handled loosely, stuck on a single pack): print just
  // the area/locality, not the full private street address.
  if (!isLabel && order.customerAddress) {
    chunks.push(bytesText(`Address: ${order.customerAddress}\n`)); // printer auto-wraps long lines
  } else if (isLabel && order.customerArea) {
    chunks.push(bytesText(`Location: ${order.customerArea}\n`));
  }
  chunks.push(bytesText('-'.repeat(LINE_WIDTH) + '\n'));

  if (isLabel) {
    chunks.push(bytesText(`Items in this pack (${items.length}):\n\n`));
  }

  items.forEach((it, i) => {
    const qtyUnit = `${it.qty}${it.unit ? ' ' + it.unit : ''}`;
    chunks.push(bytesText(`${itemLine(i, it.name, qtyUnit)}\n`));
    if (it.nameTamil) chunks.push(rasterWrapped(it.nameTamil, { px: 22, bold: true, indentDots: 30 }));
    if (it.gradeName) chunks.push(bytesText(`   Grade: ${it.gradeName}\n`));
    // Packed/Delivered checkboxes per item (not just once at the end) — the
    // packer ticks each item off individually while packing, and again when
    // it's checked out for delivery, rather than one checkbox covering the
    // whole order. Pack labels (isLabel) skip these — they're stuck on a
    // pack for identification, not used as a packing checklist.
    if (!isLabel) chunks.push(bytesText(`${ITEM_CHECKBOX_ROW}\n`));
    chunks.push(bytesText('\n'));
  });

  chunks.push(bytesText('-'.repeat(LINE_WIDTH) + '\n'));
  // Office number for delivery queries (English + Tamil)
  chunks.push(bytesAlignCenter());
  chunks.push(bytesText('Delivery queries? Call office:\n'));
  chunks.push(rasterWrapped('டெலிவரி தொடர்பான விசாரணைகளுக்கு அலுவலகத்தை அழைக்கவும்', { px: 20, align: 'center' }));
  chunks.push(bytesBoldOn(), bytesText(`${OFFICE_PHONE}\n`), bytesBoldOff());
  chunks.push(bytesAlignLeft());
  chunks.push(bytesFeed(4)); // leave room to tear the paper by hand (no auto-cutter assumed)
  return concatBytes(chunks);
}

// ── Web Bluetooth connection ──────────────────────────────────
// Best-effort: cheap ESC/POS-over-BLE printers use several different vendor
// service/characteristic UUIDs depending on the internal Bluetooth module.
// We list the common ones as optionalServices and pick whichever writable
// characteristic the paired device actually exposes.
const CANDIDATE_SERVICE_UUIDS = [
  '000018f0-0000-1000-8000-00805f9b34fb', // common generic printer service
  '49535343-fe7d-4ae5-8fa9-9fafd205e455', // Microchip RN4870/BM70-based modules (common in clone printers)
  '0000ffe0-0000-1000-8000-00805f9b34fb', // HM-10-style BLE serial module
  '0000ff00-0000-1000-8000-00805f9b34fb', // another common clone-printer service
];

let connectedDevice = null;
let writeCharacteristic = null;

function isBluetoothSupported() {
  return typeof navigator !== 'undefined' && !!navigator.bluetooth;
}

/**
 * Opens the browser's Bluetooth device picker and connects to whichever
 * writable GATT characteristic it can find. Throws if unsupported, if the
 * user cancels the picker, or if no writable characteristic is found (most
 * likely meaning the printer only speaks classic Bluetooth SPP, which Web
 * Bluetooth cannot reach — use the print-dialog fallback in that case).
 */
async function connectPrinter() {
  if (!isBluetoothSupported()) {
    throw new Error('Web Bluetooth is not supported in this browser. Use the "Print via System Dialog" option instead.');
  }

  const device = await navigator.bluetooth.requestDevice({
    acceptAllDevices: true,
    optionalServices: CANDIDATE_SERVICE_UUIDS,
  });

  const server = await device.gatt.connect();
  let found = null;
  for (const uuid of CANDIDATE_SERVICE_UUIDS) {
    try {
      const service = await server.getPrimaryService(uuid);
      const characteristics = await service.getCharacteristics();
      found = characteristics.find(c => c.properties.write || c.properties.writeWithoutResponse) || null;
      if (found) break;
    } catch { /* this service isn't present on this device — try the next one */ }
  }

  if (!found) {
    device.gatt.disconnect();
    throw new Error('Connected, but no printable Bluetooth service was found on this device. It may use classic Bluetooth (not supported by browsers) — use "Print via System Dialog" instead.');
  }

  connectedDevice = device;
  writeCharacteristic = found;
  device.addEventListener('gattserverdisconnected', () => {
    connectedDevice = null;
    writeCharacteristic = null;
  });

  return { name: device.name || 'Thermal Printer' };
}

function disconnectPrinter() {
  if (connectedDevice?.gatt?.connected) connectedDevice.gatt.disconnect();
  connectedDevice = null;
  writeCharacteristic = null;
}

function isPrinterConnected() {
  return !!(connectedDevice?.gatt?.connected && writeCharacteristic);
}

/** Writes bytes in small chunks — most BLE printers reject large single writes. */
async function writeBytesChunked(bytes, chunkSize = 100) {
  if (!isPrinterConnected()) throw new Error('Printer not connected');
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.slice(i, i + chunkSize);
    if (writeCharacteristic.properties.writeWithoutResponse) {
      await writeCharacteristic.writeValueWithoutResponse(chunk);
    } else {
      await writeCharacteristic.writeValue(chunk);
    }
    await new Promise(r => setTimeout(r, 20)); // let the printer's small buffer drain
  }
}

// Public alias — lets other verticals (e.g. Eptomart Express) send their own
// ESC/POS byte streams over this same shared Bluetooth connection, without
// duplicating the connect/pair/GATT-characteristic logic above or exporting
// the module-private writeCharacteristic itself. Connect/disconnect state is
// intentionally a single shared singleton across the whole app — one printer
// pairing per browser session/device, reused by whichever admin/manager
// screen needs to print next.
const printRawBytes = writeBytesChunked;

/** Print a full order slip or (if itemsOnly is given) a pack label over Bluetooth. */
async function printViaBluetooth(order, opts = {}) {
  const bytes = buildEscPosSlip(order, opts);
  await writeBytesChunked(bytes);
}

// ── System print-dialog fallback (works on any device/browser) ─
function buildPrintHtml(order, opts = {}) {
  const items = opts.itemsOnly
    ? order.items.filter(it => opts.itemsOnly.includes(it.name))
    : order.items;
  const isLabel = !!opts.itemsOnly;

  // flex-shrink:0 + white-space:nowrap on the qty column keeps quantity+unit
  // on the same line as the name (never wraps to its own line); the name
  // column truncates with an ellipsis instead of wrapping and pushing the
  // qty/unit out of alignment on the narrow receipt width.
  const rows = items.map((it, i) => `
    <div style="padding:2px 0;border-bottom:1px dashed #ccc">
      <div style="display:flex;justify-content:space-between;font-size:12px">
        <span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding-right:6px">${i + 1}. ${it.name}${it.gradeName ? ` (${it.gradeName})` : ''}</span>
        <span style="flex-shrink:0;white-space:nowrap">${it.qty}${it.unit ? ' ' + it.unit : ''}</span>
      </div>
      ${it.nameTamil ? `<div style="font-size:12px;font-weight:bold;margin-left:14px;font-family:${TAMIL_FONT.replace(/"/g, "'")}">${it.nameTamil}</div>` : ''}
      ${!isLabel ? '<div style="font-size:11px;margin:3px 0 1px 8px">[&nbsp;&nbsp;] Packed&nbsp;&nbsp;&nbsp;[&nbsp;&nbsp;] Delivered</div>' : ''}
    </div>`).join('');

  return `<!DOCTYPE html><html><head><meta charset="utf-8">
<style>
  @page { size: 58mm auto; margin: 2mm; }
  body { font-family: 'Courier New', monospace; font-size: 12px; width: 54mm; margin: 0; }
  .center { text-align: center; }
  hr { border: none; border-top: 1px dashed #000; }
</style></head><body>
  <div class="center"><strong style="font-size:16px">EPTOMART</strong><br>${isLabel ? 'PACK LABEL' : 'PACKING SLIP'}</div>
  <hr>
  <div>Order: ${order.orderId}</div>
  <div>Date: ${new Date(order.placedAt).toLocaleDateString('en-IN')}${order.timeLabel ? ' ' + order.timeLabel : ''}</div>
  ${order.showDelivery && order.deliveryDay ? `<div>Deliver on: ${new Date(order.deliveryDay).toLocaleDateString('en-IN')}</div>` : ''}
  ${order.deliverySlot ? `<div>Slot: ${order.deliverySlot}</div>` : ''}
  <div><strong>Customer: ${order.customerName}</strong></div>
  ${!isLabel && order.customerAddress ? `<div>Address: ${order.customerAddress}</div>` : ''}
  ${isLabel && order.customerArea ? `<div>Location: ${order.customerArea}</div>` : ''}
  <hr>
  ${isLabel ? `<div>Items in this pack (${items.length}):</div><br>` : ''}
  ${rows}
  <hr>
  <div class="center" style="font-size:11px">Delivery queries? Call office:<br><span style="font-family:${TAMIL_FONT.replace(/"/g, "'")}">டெலிவரி தொடர்பான விசாரணைகளுக்கு அலுவலகத்தை அழைக்கவும்</span><br><strong style="font-size:13px">${OFFICE_PHONE}</strong></div>
</body></html>`;
}

/**
 * Sends HTML through the browser's normal Print dialog using a hidden
 * iframe (never navigates away from the admin page). Shared by the regular
 * order slip printing and the Custom Print bill below.
 */
function printHtmlViaDialog(html) {
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);
  iframe.contentDocument.open();
  iframe.contentDocument.write(html);
  iframe.contentDocument.close();
  iframe.onload = () => {
    iframe.contentWindow.focus();
    iframe.contentWindow.print();
    setTimeout(() => document.body.removeChild(iframe), 1000);
  };
}

/**
 * Prints via the browser's normal Print dialog. Works on any device/browser
 * as long as the thermal printer is available as a system printer.
 */
function printViaDialog(order, opts = {}) {
  printHtmlViaDialog(buildPrintHtml(order, opts));
}

// ══════════════════════════════════════════════════════════════
// CUSTOM PRINT BILL — separate, standalone print format used only by the
// Custom Print panel (a walk-in/manual sale that isn't a real order). Shows
// price + quantity + line total + grand total + a thank-you note —
// deliberately doesn't say "custom" anywhere on the printed bill, so it
// reads like a normal receipt. Completely separate from
// buildEscPosSlip/buildPrintHtml above — printing a real order's packing
// slip or pack label is entirely untouched by any of this.
// (No rotating quote — dropped per feedback; every item's unit price and
// line total are printed directly under its name/qty, and the grand total
// sits right after, all on the same single-page receipt.)
// ══════════════════════════════════════════════════════════════

const fmtRs = (n) => `Rs.${(Math.round(Number(n) * 100) / 100).toFixed(2)}`;
// Compact number format for the per-item line (no "Rs." prefix, no ".00" on
// whole numbers) — keeps name + qty + rate + amount fitting on one line as
// often as possible on a narrow 32-char thermal line.
const fmtCompact = (n) => {
  const v = Math.round(Number(n) * 100) / 100;
  return Number.isInteger(v) ? String(v) : v.toFixed(2);
};

/**
 * Builds one item's print lines as "N. Name qty @rate=amt" on a single line
 * whenever it fits; if the name is too long for that, wraps word-by-word
 * (never cutting a word in half) with the qty/rate/amt trailing onto the
 * wrapped line if they fit there, or their own indented line otherwise.
 * Used only by the Custom Print bill — real order slips keep using
 * itemLine() (fixed single-line-with-truncation), which is untouched.
 */
const wrapItemLines = (index, name, qtyUnit, rate, amt) => {
  const prefix = `${index + 1}. `;
  const indent = ' '.repeat(prefix.length);
  const tail = `@${fmtCompact(rate)}=${fmtCompact(amt)}`;
  const words = [...String(name).split(/\s+/).filter(Boolean), qtyUnit, tail];

  const lines = [];
  let current = prefix;
  for (const word of words) {
    const isFirstWordOnLine = current === prefix || current === indent;
    let candidate = isFirstWordOnLine ? current + word : `${current} ${word}`;
    if (candidate.length > LINE_WIDTH && word.length > LINE_WIDTH - indent.length) {
      // Single token longer than the whole line width — hard-break by chars.
      if (!isFirstWordOnLine) lines.push(current);
      let rest = word;
      while (rest.length > LINE_WIDTH - indent.length) {
        lines.push(indent + rest.slice(0, LINE_WIDTH - indent.length));
        rest = rest.slice(LINE_WIDTH - indent.length);
      }
      current = indent + rest;
      continue;
    }
    if (candidate.length > LINE_WIDTH) {
      lines.push(current);
      current = indent + word;
    } else {
      current = candidate;
    }
  }
  lines.push(current);
  return lines;
};

/**
 * Word-wraps a plain "Label: value" line so a long value (e.g. a full
 * address like "Valasaravakkam, Chennai") never gets cut mid-word by the
 * printer's own hardware auto-wrap — continuation lines are indented under
 * the value so the label still reads cleanly.
 */
const wrapLabeled = (label, value, width = LINE_WIDTH) => {
  const prefix = label ? `${label}: ` : '';
  const indent = ' '.repeat(prefix.length);
  const words = String(value).split(/\s+/).filter(Boolean);

  const lines = [];
  let current = prefix;
  for (const word of words) {
    const isEmpty = current === prefix || current === indent;
    let candidate = isEmpty ? current + word : `${current} ${word}`;
    if (candidate.length > width) {
      if (!isEmpty) lines.push(current);
      let rest = word;
      while (rest.length > width - indent.length) {
        lines.push(indent + rest.slice(0, width - indent.length));
        rest = rest.slice(width - indent.length);
      }
      current = indent + rest;
    } else {
      current = candidate;
    }
  }
  lines.push(current);
  return lines;
};

/** Pads `left` and `right` onto ONE line of exactly `width` chars (right-aligned amount). */
const twoCol = (left, right, width = LINE_WIDTH) => {
  const l = String(left), r = String(right);
  const gap = Math.max(1, width - l.length - r.length);
  return l + ' '.repeat(gap) + r;
};

/**
 * Prints one 32-character line as a PICTURE so it can contain the real rupee
 * sign — this printer's text mode garbles ₹ (verified with the test strip:
 * raw / FS & / FS C 1 all print junk; the picture method is exact). Each
 * character is drawn on a fixed 12-dot grid, the same width as the printer's
 * own text font, so picture lines line up perfectly with normal text lines.
 */
function rasterMonoLine(text, { bold = false } = {}) {
  const CHAR_W = 12, H = 24, widthDots = LINE_WIDTH * CHAR_W;      // 384 dots = 58mm
  const canvas = document.createElement('canvas');
  canvas.width = widthDots; canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, widthDots, H);
  ctx.fillStyle = '#000'; ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
  ctx.font = `${bold ? 'bold ' : ''}21px "Courier New", Courier, monospace`;
  Array.from(String(text)).slice(0, LINE_WIDTH).forEach((ch, i) => {
    if (ch !== ' ') ctx.fillText(ch, i * CHAR_W + CHAR_W / 2, H / 2 + 1);
  });
  const { data } = ctx.getImageData(0, 0, widthDots, H);
  const bytesPerRow = widthDots / 8;
  const out = new Uint8Array(8 + bytesPerRow * H);
  out.set([GS, 0x76, 0x30, 0x00, bytesPerRow & 0xff, bytesPerRow >> 8, H & 0xff, H >> 8], 0);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < widthDots; x++) {
      if (data[(y * widthDots + x) * 4] < 140) out[8 + y * bytesPerRow + (x >> 3)] |= 0x80 >> (x & 7);
    }
  }
  return out;
}

/**
 * One receipt row drawn as a picture: `left` text at the left (optionally
 * indented), `right` text flush to the right edge, in a large bold face so
 * rates and amounts are easy to read. Shrinks automatically if a long row
 * would not fit the 384-dot paper width.
 */
function rasterRow(left, right, { px = 28, bold = true, indentDots = 0 } = {}) {
  const widthDots = LINE_WIDTH * 12;                  // 384 = 58mm
  const canvas = document.createElement('canvas');
  const ctx0 = canvas.getContext('2d');
  const family = 'Arial, Helvetica, sans-serif';
  let size = px;
  const fontOf = (n) => `${bold ? 'bold ' : ''}${n}px ${family}`;
  const fits = (n) => { ctx0.font = fontOf(n); return indentDots + ctx0.measureText(left).width + 14 + ctx0.measureText(right).width <= widthDots - 6; };
  while (size > 16 && !fits(size)) size -= 1;
  const H = Math.round(size * 1.4);
  canvas.width = widthDots; canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, widthDots, H);
  ctx.fillStyle = '#000'; ctx.textBaseline = 'middle'; ctx.font = fontOf(size);
  ctx.textAlign = 'left';  ctx.fillText(left, indentDots, H / 2 + 1);
  ctx.textAlign = 'right'; ctx.fillText(right, widthDots - 4, H / 2 + 1);
  const { data } = ctx.getImageData(0, 0, widthDots, H);
  const bytesPerRow = widthDots / 8;
  const out = new Uint8Array(8 + bytesPerRow * H);
  out.set([GS, 0x76, 0x30, 0x00, bytesPerRow & 0xff, bytesPerRow >> 8, H & 0xff, H >> 8], 0);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < widthDots; x++) {
      if (data[(y * widthDots + x) * 4] < 150) out[8 + y * bytesPerRow + (x >> 3)] |= 0x80 >> (x & 7);
    }
  }
  return out;
}

/**
 * Aligned item block (replaces the ragged "N. name qty @rate=amt" run-on):
 *   1. Tomato nattu
 *      2 kg x 46              92.00
 * The name wraps on word boundaries under a hanging indent; the second line
 * always carries qty x rate on the left and the line amount flush right, so
 * every amount lines up in one column down the receipt.
 */
const alignedItemLines = (index, name, qtyUnit, rate, amt) => {
  const prefix = `${index + 1}. `;
  const indent = ' '.repeat(prefix.length);
  const nameLines = wrapLabeled('', name, LINE_WIDTH - prefix.length).map((ln, i) => (i === 0 ? prefix : indent) + ln.trim());
  const detailLeft = `${indent}${qtyUnit} x \u20B9${fmtCompact(rate)}`;
  return [...nameLines, twoCol(detailLeft, `\u20B9${Number(amt).toFixed(2)}`)];
};

/**
 * @param {object} bill - { billNo, dateStr, timeLabel, customerName, customerArea, items: [{name, unit, qty, price}] }
 */
function buildCustomBillEscPos(bill) {
  const grandTotal = bill.items.reduce((sum, it) => sum + (Number(it.qty) || 0) * (Number(it.price) || 0), 0);

  const chunks = [bytesInit(), bytesAlignCenter(), bytesDoubleOn(), bytesBoldOn()];
  chunks.push(bytesText('EPTOMART\n'));
  chunks.push(bytesDoubleOff(), bytesBoldOff());
  chunks.push(bytesText('Koyambedu Daily\n'));
  chunks.push(bytesAlignLeft());
  chunks.push(bytesText('-'.repeat(LINE_WIDTH) + '\n'));
  for (const line of wrapLabeled('Bill No', bill.billNo)) chunks.push(bytesText(`${line}\n`));
  for (const line of wrapLabeled('Date', `${bill.dateStr}${bill.timeLabel ? ' ' + bill.timeLabel : ''}`)) chunks.push(bytesText(`${line}\n`));
  chunks.push(bytesBoldOn());
  for (const line of wrapLabeled('Customer', bill.customerName)) chunks.push(bytesText(`${line}\n`));
  chunks.push(bytesBoldOff());
  // Address/area text is free-form and can easily run past one line — wrap
  // on word boundaries instead of letting the printer hardware auto-wrap
  // mid-word (that's what was cutting "Chennai" into "Chenna"/"i").
  if (bill.customerArea) {
    for (const line of wrapLabeled('Location', bill.customerArea)) chunks.push(bytesText(`${line}\n`));
  }
  chunks.push(bytesText('-'.repeat(LINE_WIDTH) + '\n'));
  chunks.push(rasterRow('Item / Qty x Rate', 'Amount (\u20B9)', { px: 22 }));
  chunks.push(bytesText('-'.repeat(LINE_WIDTH) + '\n'));

  bill.items.forEach((it, i) => {
    const qtyUnit = `${it.qty}${it.unit ? ' ' + it.unit : ''}`;
    const lineTotal = (Number(it.qty) || 0) * (Number(it.price) || 0);
    const lines = alignedItemLines(i, it.name, qtyUnit, it.price, lineTotal);
    lines.slice(0, -1).forEach(line => chunks.push(bytesText(`${line}\n`)));
    // qty x rate on the left, amount on the right: big, bold, real ₹ (picture row)
    chunks.push(rasterRow(`${qtyUnit} x \u20B9${fmtCompact(it.price)}`, `\u20B9${lineTotal.toFixed(2)}`, { px: 28, indentDots: 36 }));
  });

  chunks.push(bytesText('-'.repeat(LINE_WIDTH) + '\n'));
  // Bold only (no double-width) for the total — double-width halves the
  // usable characters per physical line, which was silently wrapping
  // "TOTAL: Rs.1869.00" mid-number into "...1869.0" / "0" on this printer.
  chunks.push(bytesText(`${twoCol('Items:', String(bill.items.length))}\n`));
  chunks.push(rasterRow('TOTAL', `\u20B9${(Math.round(grandTotal * 100) / 100).toFixed(2)}`, { px: 36 }));
  chunks.push(bytesText('-'.repeat(LINE_WIDTH) + '\n'));
  chunks.push(bytesAlignCenter());
  // Thought for the day (same thought all day, from a bank of ~1000), then thanks.
  const thought = bill.thought || thoughtForDate(new Date());
  chunks.push(bytesBoldOn());
  chunks.push(bytesText('Thought for the day\n'));
  chunks.push(bytesBoldOff());
  for (const line of wrapLabeled('', thought, LINE_WIDTH)) chunks.push(bytesText(`${line.trim()}\n`));
  chunks.push(bytesText('\n'));
  chunks.push(bytesBoldOn());
  chunks.push(bytesText('Thank you for your purchase!\n'));
  chunks.push(bytesBoldOff());
  chunks.push(bytesAlignLeft());

  chunks.push(bytesFeed(4));
  return concatBytes(chunks);
}

function buildCustomBillHtml(bill) {
  const grandTotal = bill.items.reduce((sum, it) => sum + (Number(it.qty) || 0) * (Number(it.price) || 0), 0);

  // Name, qty, rate and amount all sit in one wrapping row — on a short
  // name they land on a single visual line; a long name simply wraps onto
  // a second line (word-by-word, never mid-word) instead of forcing rate/
  // amount onto a separate line every time.
  const rows = bill.items.map((it, i) => {
    const lineTotal = (Number(it.qty) || 0) * (Number(it.price) || 0);
    return `
    <div style="padding:3px 0;border-bottom:1px dashed #ccc;font-size:12px;line-height:1.35">
      <div style="padding-left:1.6em;text-indent:-1.6em;word-break:break-word">${i + 1}. ${it.name}</div>
      <div style="display:flex;justify-content:space-between;padding-left:1.6em">
        <span>${it.qty}${it.unit ? ' ' + it.unit : ''} x ₹${fmtCompact(it.price)}</span>
        <span style="flex-shrink:0">₹${lineTotal.toFixed(2)}</span>
      </div>
    </div>`;
  }).join('');

  return `<!DOCTYPE html><html><head><meta charset="utf-8">
<style>
  @page { size: 58mm auto; margin: 2mm; }
  body { font-family: 'Courier New', monospace; font-size: 12px; width: 54mm; margin: 0; }
  .center { text-align: center; }
  hr { border: none; border-top: 1px dashed #000; }
</style></head><body>
  <div class="center"><strong style="font-size:16px">EPTOMART</strong><br>Koyambedu Daily</div>
  <hr>
  <div>Bill No: ${bill.billNo}</div>
  <div>Date: ${bill.dateStr}${bill.timeLabel ? ' ' + bill.timeLabel : ''}</div>
  <div><strong>Customer: ${bill.customerName}</strong></div>
  ${bill.customerArea ? `<div>Location: ${bill.customerArea}</div>` : ''}
  <hr>
  <div style="display:flex;justify-content:space-between;font-weight:bold;font-size:12px"><span>Item / Qty x Rate</span><span>Amount</span></div>
  <hr>
  ${rows}
  <hr>
  <div style="display:flex;justify-content:space-between;font-size:12px"><span>Items:</span><span>${bill.items.length}</span></div>
  <div style="display:flex;justify-content:space-between;font-weight:bold;font-size:14px;margin:4px 0">
    <span>TOTAL</span><span>₹${(Math.round(grandTotal*100)/100).toFixed(2)}</span>
  </div>
  <hr>
  <div class="center" style="margin-top:8px;font-size:11px"><strong>Thought for the day</strong><br>${bill.thought || thoughtForDate(new Date())}</div>
  <div class="center" style="margin-top:8px"><strong>Thank you for your purchase!</strong></div>
</body></html>`;
}

async function printCustomBillViaBluetooth(bill) {
  await writeBytesChunked(buildCustomBillEscPos(bill));
}

function printCustomBillViaDialog(bill) {
  printHtmlViaDialog(buildCustomBillHtml(bill));
}


// ══════════════════════════════════════════════════════════════
// ₹ SYMBOL TEST — thermal printers have no standard code for ₹, so we print
// the same symbol several different ways on ONE strip; whichever line shows a
// real ₹ tells us which method this particular printer supports.
//   A: raw UTF-8 bytes          B: UTF-8 mode on (FS &)    C: UTF-8 mode on (FS C 1)
//   D: drawn as a picture (raster) — works on any ESC/POS printer
// ══════════════════════════════════════════════════════════════
const FS = 0x1c;
const RUPEE_UTF8 = new Uint8Array([0xe2, 0x82, 0xb9]);

/** Render text to a monochrome bitmap and return GS v 0 raster bytes (58mm = 384 dots wide). */
function rasterTextBytes(text, { fontPx = 26, bold = true, widthDots = 384 } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = widthDots;
  canvas.height = Math.ceil(fontPx * 1.5);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#000'; ctx.textBaseline = 'middle';
  ctx.font = `${bold ? 'bold ' : ''}${fontPx}px Arial, Helvetica, sans-serif`;
  ctx.fillText(text, 4, canvas.height / 2);
  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const bytesPerRow = widthDots / 8;
  const out = new Uint8Array(8 + bytesPerRow * canvas.height);
  out.set([GS, 0x76, 0x30, 0x00, bytesPerRow & 0xff, bytesPerRow >> 8, canvas.height & 0xff, canvas.height >> 8], 0);
  for (let y = 0; y < canvas.height; y++) {
    for (let x = 0; x < widthDots; x++) {
      const i = (y * widthDots + x) * 4;
      if (data[i] < 128) out[8 + y * bytesPerRow + (x >> 3)] |= 0x80 >> (x & 7);
    }
  }
  return out;
}

function buildRupeeTestBytes() {
  const T = (str) => bytesText(str + '\n');
  return concatBytes([
    bytesInit(), bytesAlignLeft(),
    bytesBoldOn(), T('RUPEE SYMBOL TEST'), bytesBoldOff(),
    T('-'.repeat(LINE_WIDTH)),
    bytesText('A raw UTF-8   : '), RUPEE_UTF8, bytesText(' 100\n'),
    new Uint8Array([FS, 0x26]),                                   // FS &  : UTF-8 / Kanji mode on
    bytesText('B FS &       : '), RUPEE_UTF8, bytesText(' 100\n'),
    new Uint8Array([FS, 0x2e]),                                   // FS .  : mode off
    new Uint8Array([FS, 0x43, 0x01]),                             // FS C 1: UTF-8 code mode
    bytesText('C FS C 1     : '), RUPEE_UTF8, bytesText(' 100\n'),
    new Uint8Array([FS, 0x43, 0x00]),
    bytesInit(),
    bytesText('D picture    :\n'),
    rasterTextBytes('\u20B9 100   Rate \u20B9 46   \u20B9 92.00'),
    T('-'.repeat(LINE_WIDTH)),
    T('Tell us which line shows'),
    T('a proper rupee sign.'),
    bytesFeed(4),
  ]);
}

/** Prints the ₹ test strip over the connected Bluetooth printer. */
async function printRupeeTest() {
  await writeBytesChunked(buildRupeeTestBytes());
}


// ══════════════════════════════════════════════════════════════
// PROCUREMENT LIST (supplier-facing) — plain 58mm list grouped by category.
// doc: { dateLabel, supplier, note, groups:[{category, items:[{name, qty, unit, breakdown, packingNote}]}], total }
// Item name on the left, quantity flush right on the same line when it fits
// (otherwise the name wraps by whole words and the quantity sits right-aligned
// on the last line). No prices anywhere — same content rules as the share text.
// ══════════════════════════════════════════════════════════════
function buildProcurementEscPos(doc) {
  const chunks = [bytesInit(), bytesAlignCenter(), bytesDoubleOn(), bytesBoldOn()];
  chunks.push(bytesText('EPTOMART\n'));
  chunks.push(bytesDoubleOff());
  chunks.push(bytesText('PROCUREMENT LIST\n'));
  chunks.push(bytesBoldOff(), bytesAlignLeft());
  chunks.push(bytesText('-'.repeat(LINE_WIDTH) + '\n'));
  for (const line of wrapLabeled('Date', doc.dateLabel)) chunks.push(bytesText(`${line}\n`));
  if (doc.supplier) for (const line of wrapLabeled('Supplier', doc.supplier)) chunks.push(bytesText(`${line}\n`));
  if (doc.note) chunks.push(bytesText(`${doc.note}\n`));
  chunks.push(bytesText('-'.repeat(LINE_WIDTH) + '\n'));

  for (const g of doc.groups) {
    chunks.push(bytesBoldOn());
    chunks.push(bytesText(`${String(g.category).toUpperCase()}\n`));
    chunks.push(bytesBoldOff());
    g.items.forEach((it, i) => {
      const qty = `${it.qty}${it.unit ? ' ' + it.unit : ''}`;
      const name = `${i + 1}. ${it.name}`;
      if (name.length + 1 + qty.length <= LINE_WIDTH) {
        chunks.push(bytesText(`${twoCol(name, qty)}\n`));
      } else {
        const lines = wrapLabeled('', name, LINE_WIDTH - 3).map((l, k) => (k === 0 ? '' : '   ') + l.trimEnd());
        lines.forEach(l => chunks.push(bytesText(`${l}\n`)));
        chunks.push(bytesText(`${twoCol('', qty)}\n`));
      }
      if (it.breakdown) for (const l of wrapLabeled('', it.breakdown, LINE_WIDTH - 3)) chunks.push(bytesText(`   ${l.trim()}\n`));
      if (it.packingNote) for (const l of wrapLabeled('Pack as', it.packingNote, LINE_WIDTH - 3)) chunks.push(bytesText(`   ${l}\n`));
    });
    chunks.push(bytesText('-'.repeat(LINE_WIDTH) + '\n'));
  }
  chunks.push(bytesBoldOn());
  chunks.push(bytesText(`${twoCol('Total items', String(doc.total))}\n`));
  chunks.push(bytesBoldOff());
  chunks.push(bytesAlignCenter());
  chunks.push(bytesText('Thank you! - Team Eptomart\n'));
  chunks.push(bytesAlignLeft());
  chunks.push(bytesFeed(4));
  return concatBytes(chunks);
}

async function printProcurementViaBluetooth(doc) {
  await writeBytesChunked(buildProcurementEscPos(doc));
}

export {
  isBluetoothSupported,
  connectPrinter,
  disconnectPrinter,
  isPrinterConnected,
  printViaBluetooth,
  printViaDialog,
  printCustomBillViaBluetooth,
  printCustomBillViaDialog,
  printRupeeTest,
  printProcurementViaBluetooth,
  // Shared low-level primitives — exported additively so other verticals can
  // compose their own ESC/POS documents over the same Bluetooth connection
  // instead of re-implementing byte-level printer commands from scratch.
  // Nothing above this line changes; existing callers (Koyambedu Daily's
  // Printer tab) are unaffected.
  printRawBytes,
  bytesInit, bytesBoldOn, bytesBoldOff, bytesAlignLeft, bytesAlignCenter,
  bytesDoubleOn, bytesDoubleOff, bytesFeed, bytesText, concatBytes,
  LINE_WIDTH, asciiSafe,
};
