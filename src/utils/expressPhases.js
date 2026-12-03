// Express order phases — one definition used by the store screens, admin, POS and the customer's My Orders.
// placed → confirmed → preparing → packed → out_for_delivery → delivered   (cancelled is separate)
export const PHASES = [
  { key: 'placed',           label: 'Placed',            action: null,                  color: 'bg-gray-100 text-gray-600' },
  { key: 'confirmed',        label: 'Confirmed',         action: 'Confirm order',       color: 'bg-blue-100 text-blue-700' },
  { key: 'preparing',        label: 'Picking & packing', action: 'Start picking',       color: 'bg-amber-100 text-amber-700' },
  { key: 'packed',           label: 'Packed',            action: 'Mark packed',         color: 'bg-orange-100 text-orange-700' },
  { key: 'out_for_delivery', label: 'Out for delivery',  action: 'Send out for delivery', color: 'bg-indigo-100 text-indigo-700' },
  { key: 'delivered',        label: 'Delivered',         action: 'Mark delivered',      color: 'bg-green-100 text-green-700' },
];
export const STATUS_LABEL = { ...Object.fromEntries(PHASES.map(p => [p.key, p.label])), cancelled: 'Cancelled' };
export const STATUS_COLOR = { ...Object.fromEntries(PHASES.map(p => [p.key, p.color])), cancelled: 'bg-red-100 text-red-700' };
export const phaseIndex = (status) => PHASES.findIndex(p => p.key === status);
export const nextPhase = (status) => { const i = phaseIndex(status); return i >= 0 && i < PHASES.length - 1 ? PHASES[i + 1] : null; };
export const laterPhases = (status) => { const i = phaseIndex(status); return i >= 0 ? PHASES.slice(i + 1) : []; };
