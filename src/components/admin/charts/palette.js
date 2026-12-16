// Chart colours. Operator colours are fixed per entity (never repainted by a filter).
// Hues validated with the dataviz validator (adjacent and all-pairs CVD and normal-vision
// floors pass). Orange is below 3:1 on white, so every chart ships visible labels and a table.
export const OPERATOR_COLOR = { UNITEL: '#f47230', AFRICELL: '#a8328c', MOVICEL: '#257de0' };
export const NEUTRAL = '#9ca3af'; // "Não sei", "Nenhuma", "Não vende", missing
export const SINGLE = '#241E46'; // one-measure bars use the app's primary token
export const SURVEY_COLOR = { luanda_customer: '#6a4ce2', luanda_retail: '#00b894' };
// Categorical order for non-operator categories (fixed order, never cycled; extra categories fold into "Outros").
export const CATEGORICAL = ['#6a4ce2', '#00b894', '#f2a600', '#008a17', '#ec4647', '#257de0'];
export const MAX_CATEGORIES = CATEGORICAL.length;
export const LIKERT = ['#a8328c', '#d58bc6', '#d1d5db', '#8fb8ee', '#257de0']; // 1..5 diverging, neutral midpoint
export const FLAG_TONE = { flagged: '#ec4647', clean: '#008a17' };

/** Colour for a category: fixed operator colour, neutral for non-answers, else the next categorical slot. */
export function colorFor(item, index) {
  if (item.color) return item.color;
  if (item.nonOperator) return NEUTRAL;
  if (OPERATOR_COLOR[item.key]) return OPERATOR_COLOR[item.key];
  return CATEGORICAL[index % CATEGORICAL.length];
}

/** Sequential ramp from white to the primary token for heatmaps. t in 0..1. */
export function rampColor(t) {
  const k = Math.max(0, Math.min(1, t));
  const from = [244, 242, 250]; const to = [36, 30, 70];
  return `rgb(${from.map((f, i) => Math.round(f + (to[i] - f) * k)).join(',')})`;
}
