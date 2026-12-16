import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { MarkerClusterGroup } from 'leaflet.markercluster';
import { HeatLayer } from 'leaflet.heat';
import { useTranslation } from 'react-i18next';
import { AlertTriangle } from 'lucide-react';
import ErrorState from '@/components/admin/ErrorState';
import { buildMapPoints, filterPoints, operatorsSeen, summarizePoints } from '@/surveys/admin/mapPoints';
import { BASEMAPS, DEFAULT_BASEMAP, LUANDA_VIEW } from '../mapConfig';
import { BAND_COLOR, clusterIcon, donutIcon, pinIcon } from './mapIcons';
import MapToolbar from './MapToolbar';
import MapControls from './MapControls';
import MapLegend from './MapLegend';
import MapRecordPanel from './MapRecordPanel';
import MapSummary from './MapSummary';
import MapEmptyState from './MapEmptyState';
import './map.css';

const NO_FILTERS = { operators: [], band: '', photo: '' };
const iconFor = (p, mode, selected) => (mode === 'operators' ? donutIcon(p.operators, selected) : pinIcon(p.surveyType === 'luanda_customer' ? 'customer' : 'retail', selected));

/**
 * Geospatial map of the survey records it is given (already filtered by the dashboard filter bar).
 * One Leaflet instance for the life of the component; layers and selection are updated in place,
 * so selecting/closing a record never moves the viewport.
 */
export default function SurveyMap({ records, index, api, onOpen, onClearShared }) {
  const { t } = useTranslation();
  const built = useMemo(() => buildMapPoints(records), [records]);
  const [mode, setMode] = useState('locations');
  const [basemap, setBasemap] = useState(DEFAULT_BASEMAP);
  const [local, setLocal] = useState(NO_FILTERS);
  const [selectedId, setSelectedId] = useState(null);
  const [tileFail, setTileFail] = useState(false);
  const [fs, setFs] = useState(false);
  const [mapError, setMapError] = useState(null);
  const [ready, setReady] = useState(false);

  const points = useMemo(() => filterPoints(built.points, local, index ?? {}), [built, local, index]);
  const byId = useMemo(() => new Map(points.map((p) => [p.survey_id, p])), [points]);
  const summary = useMemo(() => summarizePoints(points, built), [points, built]);
  const operators = useMemo(() => operatorsSeen(built.points), [built]);
  const selected = selectedId ? byId.get(selectedId) ?? null : null;
  const activeCount = (local.operators.length ? 1 : 0) + (local.band ? 1 : 0) + (local.photo ? 1 : 0);

  const wrap = useRef(null);
  const box = useRef(null);
  const map = useRef(null);
  const tiles = useRef(null);
  const layer = useRef(null);
  const accuracy = useRef(null);
  const markers = useRef(new Map());
  const selRef = useRef(null);
  const prevSel = useRef(null);
  const errors = useRef(0);
  const modeRef = useRef(mode);
  selRef.current = selectedId;
  modeRef.current = mode;

  // --- map instance: created once -------------------------------------------------------------
  useEffect(() => {
    let m;
    const mk = markers.current;
    try {
      m = L.map(box.current, {
        center: LUANDA_VIEW.center, zoom: LUANDA_VIEW.zoom, zoomControl: false, attributionControl: false,
        scrollWheelZoom: false, dragging: !L.Browser.mobile, tap: false, // one finger scrolls the page on phones
      });
      L.control.attribution({ position: 'bottomleft', prefix: false }).addTo(m);
      m.on('focus', () => m.scrollWheelZoom.enable());
      m.on('blur', () => m.scrollWheelZoom.disable());
      m.on('click', () => setSelectedId(null));
      accuracy.current = L.layerGroup().addTo(m);
      map.current = m;
      setReady(true);
    } catch (err) {
      setMapError(err);
    }
    return () => { if (m) m.remove(); map.current = null; layer.current = null; tiles.current = null; mk.clear(); };
  }, []);

  // --- basemap ---------------------------------------------------------------------------------
  useEffect(() => {
    const m = map.current;
    if (!m) return undefined;
    const cfg = BASEMAPS[basemap];
    errors.current = 0;
    setTileFail(false);
    const tl = L.tileLayer(cfg.url, { attribution: cfg.attribution, subdomains: cfg.subdomains, maxZoom: cfg.maxZoom, className: cfg.className });
    tl.on('tileerror', () => { errors.current += 1; if (errors.current >= 4) setTileFail(true); });
    tl.on('tileload', () => { errors.current = 0; setTileFail(false); });
    tl.addTo(m);
    tiles.current = tl;
    return () => { m.removeLayer(tl); };
  }, [basemap, ready]);

  // --- data layer (rebuilt when points or mode change; never touches the viewport) ----------------
  useEffect(() => {
    const m = map.current;
    if (!m) return undefined;
    markers.current.clear();
    if (points.length === 0) return undefined;
    let next;
    if (mode === 'density') {
      try {
        next = new HeatLayer(points.map((p) => [p.lat, p.lng, 1]), {
          radius: 24, blur: 20, maxZoom: 16, minOpacity: 0.35,
          gradient: { 0.3: '#fde68a', 0.55: '#f59e0b', 0.8: '#c2410c', 1: '#6d0255' },
        });
      } catch {
        next = L.layerGroup(points.map((p) => L.circleMarker([p.lat, p.lng], { radius: 14, stroke: false, fillColor: '#c2410c', fillOpacity: 0.18 })));
      }
    } else {
      next = new MarkerClusterGroup({
        chunkedLoading: true, showCoverageOnHover: false, maxClusterRadius: 48, spiderfyOnMaxZoom: true,
        iconCreateFunction: (c) => clusterIcon(c.getChildCount()),
      });
      for (const p of points) {
        const label = `${p.outletType.label}, ${p.municipality}`;
        const marker = L.marker([p.lat, p.lng], { icon: iconFor(p, mode, p.survey_id === selRef.current), keyboard: true, title: label });
        marker.on('click', () => setSelectedId(p.survey_id));
        marker.on('add', () => {
          const el = marker.getElement();
          if (el) { el.setAttribute('role', 'button'); el.setAttribute('aria-label', label); }
        });
        markers.current.set(p.survey_id, marker);
        next.addLayer(marker);
      }
    }
    next.addTo(m);
    layer.current = next;
    return () => { m.removeLayer(next); layer.current = null; };
  }, [points, mode, ready]);

  // --- viewport: fit when the dataset changes (not on selection, mode or map-only filters) ---------
  useEffect(() => {
    const m = map.current;
    if (!m || built.points.length === 0) return;
    m.fitBounds(L.latLngBounds(built.points.map((p) => [p.lat, p.lng])), { padding: [40, 40], maxZoom: 16 });
  }, [built, ready]);

  // --- selection: swap icons and draw the accuracy circle in real metres, no viewport change -------
  useEffect(() => {
    const prev = prevSel.current;
    if (prev && markers.current.has(prev) && byId.has(prev)) markers.current.get(prev).setIcon(iconFor(byId.get(prev), mode, false));
    if (selected && markers.current.has(selected.survey_id)) markers.current.get(selected.survey_id).setIcon(iconFor(selected, mode, true));
    prevSel.current = selected ? selected.survey_id : null;
    const acc = accuracy.current;
    if (!acc) return;
    acc.clearLayers();
    if (selected && selected.accuracy_m > 0) {
      acc.addLayer(L.circle([selected.lat, selected.lng], { radius: selected.accuracy_m, color: BAND_COLOR[selected.accuracyBand], weight: 1.5, fillOpacity: 0.12, interactive: false }));
    }
  }, [selected, byId, mode]);

  // A selection that no longer exists (filters/mode) is dropped; density has no individual points.
  useEffect(() => { if (selectedId && (mode === 'density' || !byId.has(selectedId))) setSelectedId(null); }, [selectedId, byId, mode]);

  // --- fullscreen (native when available, CSS fallback otherwise) ---------------------------------
  useEffect(() => {
    const onChange = () => { if (document.fullscreenElement === wrap.current || !document.fullscreenElement) setFs(!!document.fullscreenElement); };
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);
  useEffect(() => {
    const id = setTimeout(() => map.current && map.current.invalidateSize(), 120);
    if (fs && !document.fullscreenElement) { // CSS fallback: Esc exits
      const onKey = (e) => { if (e.key === 'Escape') setFs(false); };
      document.addEventListener('keydown', onKey);
      return () => { clearTimeout(id); document.removeEventListener('keydown', onKey); };
    }
    return () => clearTimeout(id);
  }, [fs]);
  const toggleFullscreen = async () => {
    const el = wrap.current;
    try {
      if (document.fullscreenEnabled && el && el.requestFullscreen) {
        if (document.fullscreenElement) await document.exitFullscreen(); else await el.requestFullscreen();
        return;
      }
    } catch { /* fall back to the CSS mode */ }
    setFs((v) => !v);
  };

  // --- controls ----------------------------------------------------------------------------------
  const fit = useCallback(() => {
    if (map.current && points.length) map.current.fitBounds(L.latLngBounds(points.map((p) => [p.lat, p.lng])), { padding: [40, 40], maxZoom: 16 });
  }, [points]);
  const reset = () => map.current && map.current.setView(LUANDA_VIEW.center, LUANDA_VIEW.zoom);
  const centre = (p) => map.current && map.current.setView([p.lat, p.lng], Math.max(map.current.getZoom(), 16));
  const toggleOperator = (code) => setLocal((l) => ({ ...l, operators: l.operators.includes(code) ? l.operators.filter((c) => c !== code) : [...l.operators, code] }));

  const noData = built.points.length === 0;
  const emptyKind = noData ? 'noCoords' : points.length === 0 ? 'noMatch' : null;
  const notes = noData ? [built.invalid && t('luanda.admin.mapView.invalidNote', { count: built.invalid }), built.withoutFix && t('luanda.admin.mapView.withoutFixNote', { count: built.withoutFix })].filter(Boolean) : [];

  return (
    <section ref={wrap} aria-label={t('luanda.admin.mapView.title')}
      className={`survey-map space-y-3 ${fs ? 'fixed inset-0 z-[70] overflow-auto bg-gray-50 p-3 [&:fullscreen]:static' : ''} [&:fullscreen]:bg-gray-50 [&:fullscreen]:p-3 [&:fullscreen]:overflow-auto`}>
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-2 p-3 sm:p-4 border-b border-gray-100">
          <div>
            <h2 className="text-base font-semibold text-gray-800">{t('luanda.admin.mapView.title')}</h2>
            <p className="text-xs text-gray-500">{t('luanda.admin.mapView.subtitle')}</p>
          </div>
          <span className="rounded-full bg-primary/10 text-primary text-xs font-medium px-2.5 py-1" aria-live="polite">{t('luanda.admin.mapView.mappedCount', { count: points.length })}</span>
        </div>
        <div className="p-3 sm:p-4 space-y-3">
          <MapToolbar mode={mode} onMode={setMode} basemap={basemap} onBasemap={setBasemap}
            filters={{ value: local, onChange: setLocal, operators, activeCount, onClear: () => setLocal(NO_FILTERS) }} />
          {tileFail && (
            <div role="alert" className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2 text-sm text-amber-800">
              <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
              <p className="flex-1">{t('luanda.admin.mapView.tileError')}</p>
              <button type="button" onClick={() => setBasemap(basemap === 'light' ? 'standard' : 'light')} className="underline whitespace-nowrap">{t('luanda.admin.mapView.tileSwitch')}</button>
            </div>
          )}
          {mapError ? (
            <ErrorState message={t('luanda.admin.mapView.mapError')} retryLabel={t('luanda.admin.mapView.retry')} onRetry={() => window.location.reload()} />
          ) : (
            <div className="relative overflow-hidden rounded-xl border border-gray-200">
              <div ref={box} className={`w-full ${fs ? 'h-[68vh]' : 'h-[52vh] md:h-[60vh]'} min-h-[340px]`} style={{ touchAction: 'pan-y' }} role="region" aria-label={t('luanda.admin.views.map')} tabIndex={0} />
              {!ready && <div className="absolute inset-0 z-[300] flex items-center justify-center bg-gray-50 text-sm text-gray-500">{t('luanda.admin.mapView.loadingMap')}</div>}
              <MapControls onZoomIn={() => map.current && map.current.zoomIn()} onZoomOut={() => map.current && map.current.zoomOut()} onFit={fit} onReset={reset} onFullscreen={toggleFullscreen} fullscreen={fs} />
              {!emptyKind && <MapLegend mode={mode} operators={operators} selectedOperators={local.operators} onToggleOperator={toggleOperator} />}
              {emptyKind && <MapEmptyState kind={emptyKind} notes={notes} onClear={emptyKind === 'noMatch' ? () => { setLocal(NO_FILTERS); if (onClearShared) onClearShared(); } : undefined} />}
              {selected && (
                <MapRecordPanel point={selected} entry={index ? index[selected.survey_id] ?? null : null} api={api}
                  onClose={() => setSelectedId(null)} onOpen={onOpen} onCenter={centre} />
              )}
            </div>
          )}
        </div>
      </div>
      <MapSummary summary={summary} />
    </section>
  );
}
