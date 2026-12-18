// Price tier for a quantity: the tier with the highest fromQty <= qty. Gaps between tiers take the lower
// tier; a quantity below the first tier takes the first (dearest per unit) tier — never the cheapest bulk price.
export function pickVariant(variants, qty) {
  const list = (variants || []).filter(v => v && v.fromQty != null).sort((a, b) => Number(a.fromQty) - Number(b.fromQty));
  if (!list.length) return undefined;
  const q = Number(qty) || 0;
  let pick = list[0];
  for (const v of list) if (Number(v.fromQty) <= q) pick = v;
  return pick;
}

// Smallest orderable quantity of a tier list (lowest fromQty); null when there are no tiers.
export function minQtyOfVariants(variants) {
  const f = (variants || []).map(v => Number(v?.fromQty)).filter(n => Number.isFinite(n) && n > 0);
  return f.length ? Math.min(...f) : null;
}
