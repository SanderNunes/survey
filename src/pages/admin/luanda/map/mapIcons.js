// Leaflet DivIcons for the survey map. Markup is built only from constants and numbers
// (never from survey text), so nothing here can inject HTML.
import L from 'leaflet';
import { NEUTRAL, OPERATOR_COLOR } from '@/components/admin/charts/palette';

export const KIND_COLOR = Object.freeze({ retail: '#a8328c', customer: '#257de0' });
export const BAND_COLOR = Object.freeze({ high: '#008a17', moderate: '#f2a600', low: '#ec4647', unknown: '#9ca3af' });

const STORE = 'M5.5 9 7 6h10l1.5 3v1a1.7 1.7 0 0 1-3.1 1 1.7 1.7 0 0 1-3.4 0 1.7 1.7 0 0 1-3.4 0A1.7 1.7 0 0 1 5.5 10V9zM7 13h10v5H7v-5z'; // shop: awning + body
const PERSON = 'M12 5a3 3 0 1 1 0 6 3 3 0 0 1 0-6zm-6 13a6 6 0 0 1 12 0v1H6v-1z'; // person

const wrap = (inner, selected, size) =>
  `<span class="lmi-pin${selected ? ' lmi-selected' : ''}" style="width:${size}px;height:${size}px">${inner}</span>`;

/** Single survey record: colour = survey type, glyph differs per type (not colour alone). */
export function pinIcon(kind, selected = false) {
  const c = KIND_COLOR[kind] ?? KIND_COLOR.retail;
  const size = selected ? 36 : 30;
  const svg = `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="${c}" stroke="#fff" stroke-width="2"/><path d="${kind === 'customer' ? PERSON : STORE}" fill="#fff"/></svg>`;
  return L.divIcon({ className: 'lmi-icon', html: wrap(svg, selected, size), iconSize: [size, size], iconAnchor: [size / 2, size / 2] });
}

/** Operator presence: a donut split equally between the brands observed at the outlet. */
export function donutIcon(operatorCodes, selected = false) {
  const size = selected ? 38 : 32;
  const codes = operatorCodes.length ? operatorCodes : [null];
  const r = 9;
  const circ = 2 * Math.PI * r;
  const seg = circ / codes.length;
  const arcs = codes.map((code, i) => {
    const col = (code && OPERATOR_COLOR[code]) || NEUTRAL;
    return `<circle cx="12" cy="12" r="${r}" fill="none" stroke="${col}" stroke-width="5" stroke-dasharray="${seg.toFixed(3)} ${(circ - seg).toFixed(3)}" stroke-dashoffset="${(-i * seg).toFixed(3)}" transform="rotate(-90 12 12)"/>`;
  }).join('');
  const svg = `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true"><circle cx="12" cy="12" r="11.5" fill="#fff"/>${arcs}<circle cx="12" cy="12" r="6" fill="#fff"/></svg>`;
  return L.divIcon({ className: 'lmi-icon', html: wrap(svg, selected, size), iconSize: [size, size], iconAnchor: [size / 2, size / 2] });
}

/** Cluster bubble: size grows with log(count), never covers a large part of the map. */
export function clusterIcon(count) {
  const size = Math.round(Math.min(56, 30 + Math.log2(Math.max(count, 1)) * 5));
  return L.divIcon({
    className: 'lmi-icon',
    html: `<span class="lmi-cluster" style="width:${size}px;height:${size}px;line-height:${size}px">${Number(count)}</span>`,
    iconSize: [size, size],
  });
}
