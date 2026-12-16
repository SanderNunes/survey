// Basemaps for the admin maps. Both use OpenStreetMap tiles (keyless, attribution required): "light" is the
// same tiles calmed down with a CSS filter (desaturated, lighter) so survey markers stand out; "standard" is
// unmodified. CARTO Positron was evaluated and rejected: its keyless endpoint now serves an "API KEY
// REQUIRED" watermark. Each tile request carries only the viewed area (no survey data); see docs/luanda/security.md.
export const BASEMAPS = Object.freeze({
  light: {
    id: 'light',
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    subdomains: 'abc',
    maxZoom: 19,
    className: 'lmi-tiles-light',
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  },
  standard: {
    id: 'standard',
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    subdomains: 'abc',
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  },
});
export const DEFAULT_BASEMAP = 'light';
export const LUANDA_VIEW = Object.freeze({ center: [-8.84, 13.23], zoom: 11 });

// Kept for the record-dialog mini map.
export const TILE_URL = BASEMAPS.light.url;
export const TILE_ATTRIBUTION = BASEMAPS.light.attribution;
