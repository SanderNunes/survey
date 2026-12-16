import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useTranslation } from 'react-i18next';
import { buildMapPoints } from '@/surveys/admin/mapPoints';
import { TILE_ATTRIBUTION, TILE_URL } from './mapConfig';
import { photoKey, photoLoader } from './usePhoto';

const LUANDA = [-8.84, 13.23];

const PALETTE = {
  SHOP: '#2563eb', CANTINA: '#16a34a', KIOSK: '#f59e0b', BANCA: '#dc2626',
  ROULOTTE: '#9333ea', STREET_VENDOR: '#0891b2', OTHER: '#6b7280', UNKNOWN: '#9ca3af',
};
const colorOf = (code) => PALETTE[code] ?? PALETTE.OTHER;

const el = (tag, text, cls) => {
  const n = document.createElement(tag);
  if (text !== undefined) n.textContent = text; // textContent only: interview answers are untrusted
  if (cls) n.className = cls;
  return n;
};

/** Popup card for one point. The photo is fetched only when the admin asks for it. */
function buildCard(p, { index, api, onOpen, t, fmt, track }) {
  const root = el('div', undefined, 'text-sm space-y-1');
  root.style.minWidth = '200px';
  root.appendChild(el('div', p.outletType.label, 'font-semibold'));
  root.appendChild(el('div', `${p.municipality} · ${fmt(p.completed_at)}`));
  if (p.brands.length) root.appendChild(el('div', `${t('luanda.admin.mapView.brands')}: ${p.brands.join(', ')}`));
  root.appendChild(el('div', `${t('luanda.admin.mapView.interviewer')}: ${p.interviewer}`));
  if (p.accuracy_m !== null) root.appendChild(el('div', `±${Math.round(p.accuracy_m)} m`));

  const entry = index ? index[p.survey_id] : null;
  const photoBox = el('div');
  if (entry && entry.photoName) {
    const key = photoKey(entry);
    const draw = () => {
      const { status, url } = photoLoader.snapshot(key);
      if (status === 'ready') {
        const img = document.createElement('img');
        img.src = url;
        img.alt = t('luanda.admin.photoAlt');
        img.style.maxWidth = '240px';
        img.style.maxHeight = '200px';
        img.style.cursor = 'zoom-in';
        img.className = 'rounded border';
        img.addEventListener('click', () => onOpen(p.record));
        photoBox.replaceChildren(img);
      } else if (status === 'error') {
        const msg = el('div', t('luanda.admin.photoError'), 'text-red-600');
        const retry = el('button', t('luanda.admin.gallery.photoRetry'), 'text-primary underline');
        retry.type = 'button';
        retry.addEventListener('click', () => photoLoader.request(key, fetchPhoto, true));
        photoBox.replaceChildren(msg, retry);
      } else {
        photoBox.replaceChildren(el('div', t('luanda.admin.gallery.photoLoading'), 'text-gray-500'));
      }
    };
    const fetchPhoto = () => api.getPhotoBlob(entry.list, entry.id, entry.photoName, entry.attachmentId);
    track(photoLoader.subscribe(key, draw)); // released when the popup closes
    photoLoader.request(key, fetchPhoto);
    draw();
  } else {
    photoBox.appendChild(el('div', t('luanda.admin.gallery.noPhoto'), 'text-gray-400'));
  }
  root.appendChild(photoBox);

  const open = el('button', t('luanda.admin.mapView.openRecord'), 'text-primary underline block');
  open.type = 'button';
  open.addEventListener('click', () => onOpen(p.record));
  root.appendChild(open);
  return root;
}

export default function MapView({ records, index, api, onOpen }) {
  const { t, i18n } = useTranslation();
  const data = useMemo(() => buildMapPoints(records), [records]);
  const [hidden, setHidden] = useState(() => new Set());
  const box = useRef(null);
  const map = useRef(null);
  const layer = useRef(null);
  const releases = useRef([]);
  const fittedFor = useRef(null);

  const fmt = (iso) => new Date(iso).toLocaleString(i18n.language || 'pt', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

  useEffect(() => {
    const m = L.map(box.current, { center: LUANDA, zoom: 11 });
    L.tileLayer(TILE_URL, { attribution: TILE_ATTRIBUTION, maxZoom: 19 }).addTo(m);
    layer.current = L.layerGroup().addTo(m);
    map.current = m;
    const release = () => { releases.current.forEach((f) => f()); releases.current = []; };
    m.on('popupclose', release);
    return () => { release(); m.remove(); map.current = null; };
  }, []);

  useEffect(() => {
    const m = map.current;
    if (!m) return;
    layer.current.clearLayers();
    const shown = data.points.filter((p) => !hidden.has(p.outletType.code));
    for (const p of shown) {
      const c = colorOf(p.outletType.code);
      const marker = L.circleMarker([p.lat, p.lng], {
        radius: 8, color: c, fillColor: c, fillOpacity: 0.65, weight: p.lowAccuracy ? 2 : 1,
        dashArray: p.lowAccuracy ? '3 3' : undefined,
      });
      marker.bindPopup(() => buildCard(p, { index, api, onOpen, t, fmt, track: (off) => releases.current.push(off) }));
      marker.addTo(layer.current);
    }
    if (fittedFor.current !== data && data.points.length) {
      m.fitBounds(L.latLngBounds(data.points.map((p) => [p.lat, p.lng])), { padding: [30, 30], maxZoom: 16 });
      fittedFor.current = data;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, hidden, index, api, onOpen, t]);

  const toggle = (code) => setHidden((h) => { const n = new Set(h); if (n.has(code)) n.delete(code); else n.add(code); return n; });

  return (
    <div className="space-y-3">
      <div className="bg-white rounded-xl border border-gray-200 p-3 space-y-2">
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label={t('luanda.admin.mapView.legend')}>
          {data.types.map((ty) => (
            <button key={ty.code} type="button" onClick={() => toggle(ty.code)} aria-pressed={!hidden.has(ty.code)}
              className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium ${hidden.has(ty.code) ? 'opacity-40' : ''}`}>
              <span className="inline-block h-3 w-3 rounded-full" style={{ background: colorOf(ty.code) }} aria-hidden="true" />
              {ty.label} ({ty.count})
            </button>
          ))}
        </div>
        <p className="text-xs text-gray-500">
          {t('luanda.admin.mapView.shown', { count: data.points.length })}
          {data.skipped > 0 && ` · ${t('luanda.admin.mapView.skipped', { count: data.skipped })}`}
          {' · '}{t('luanda.admin.mapView.dashedHint')}
        </p>
      </div>

      <div ref={box} className="h-[60vh] min-h-[320px] w-full rounded-xl border border-gray-200 z-0" role="region" aria-label={t('luanda.admin.views.map')} />

      {data.byMunicipality.length > 0 && (
        <div className="bg-white rounded-xl border border-gray-200 overflow-x-auto">
          <table className="w-full text-sm text-left">
            <caption className="text-left text-xs font-semibold text-gray-500 px-3 pt-3">{t('luanda.admin.mapView.crossTitle')}</caption>
            <thead>
              <tr className="text-xs text-gray-500 border-b">
                <th className="px-3 py-2">{t('luanda.admin.mapView.municipality')}</th>
                {data.types.map((ty) => <th key={ty.code} className="px-3 py-2 text-center">{ty.label}</th>)}
                <th className="px-3 py-2 text-center">{t('luanda.admin.mapView.total')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {data.byMunicipality.map((row) => (
                <tr key={row.municipality}>
                  <td className="px-3 py-2 font-medium text-gray-700">{row.municipality}</td>
                  {data.types.map((ty) => <td key={ty.code} className="px-3 py-2 text-center text-gray-600">{row.byType[ty.code] ?? 0}</td>)}
                  <td className="px-3 py-2 text-center font-semibold">{row.total}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
