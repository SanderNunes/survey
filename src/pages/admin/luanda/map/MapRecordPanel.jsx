import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Copy, Crosshair, ExternalLink, X } from 'lucide-react';
import StatusBadge from '@/components/admin/StatusBadge';
import { NEUTRAL, OPERATOR_COLOR } from '@/components/admin/charts/palette';
import PhotoThumb from '../PhotoThumb';
import PhotoLightbox from '../PhotoLightbox';
import { BAND_COLOR } from './mapIcons';

const LOCALE = { en: 'en-GB', pt: 'pt-AO', fr: 'fr-FR' };
const BAND_TONE = { high: 'ok', moderate: 'warn', low: 'danger', unknown: 'neutral' };

/**
 * Record details: floating panel on desktop, bottom sheet on small screens (same component, responsive classes).
 * All values render as React text nodes (never HTML).
 */
export default function MapRecordPanel({ point, entry, api, onClose, onOpen, onCenter }) {
  const { t, i18n } = useTranslation();
  const [copied, setCopied] = useState(false);
  const [light, setLight] = useState(null);
  const p = 'luanda.admin.mapView.';
  useEffect(() => { setCopied(false); setLight(null); }, [point.survey_id]);
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape' && !light) onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose, light]);

  const when = new Date(point.completed_at).toLocaleString(LOCALE[i18n.language?.slice(0, 2)] ?? 'pt-AO', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const coords = `${point.lat.toFixed(6)}, ${point.lng.toFixed(6)}`;
  const copy = async () => {
    try { await navigator.clipboard.writeText(coords); setCopied(true); } catch { /* clipboard unavailable */ }
  };
  const row = (label, value) => (
    <div className="flex justify-between gap-3 py-1.5 text-sm"><dt className="text-gray-500">{label}</dt><dd className="text-gray-900 text-right">{value}</dd></div>
  );

  return (
    <aside aria-label={t(`${p}fieldwork`)}
      className="absolute z-[600] flex flex-col bg-white shadow-xl border border-gray-200 inset-x-0 bottom-0 max-h-[72%] rounded-t-2xl md:inset-x-auto md:bottom-8 md:right-3 md:top-3 md:max-h-none md:w-80 md:rounded-xl">
      <div className="flex shrink-0 items-start justify-between gap-2 border-b bg-white p-3">
        <div className="min-w-0">
          <StatusBadge tone={point.surveyType === 'luanda_retail' ? 'warn' : 'info'}>{t(point.surveyType === 'luanda_retail' ? `${p}surveyRetail` : `${p}surveyCustomer`)}</StatusBadge>
          <h3 className="mt-1 font-semibold text-gray-800 truncate">{point.outletType.label}</h3>
          <p className="text-xs text-gray-500">{point.municipality} · {when}</p>
        </div>
        <button type="button" data-autofocus onClick={onClose} aria-label={t(`${p}panelClose`)} className="p-1.5 rounded-lg hover:bg-gray-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"><X className="w-4 h-4" /></button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-3 space-y-3">
        <PhotoThumb api={api} entry={entry} onOpen={(url) => setLight({ url, name: entry.photoName })} className="aspect-[2/1] w-full rounded-lg border border-gray-200" />

        <section>
          <h4 className="text-xs font-semibold uppercase tracking-wider text-gray-400 mb-1">{t(`${p}brandsTitle`)}</h4>
          {point.brands.length === 0 ? <p className="text-sm text-gray-400">{t(`${p}noBrands`)}</p> : (
            <ul className="flex flex-wrap gap-1.5">
              {point.brands.map((b) => (
                <li key={b.code} className="inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs text-gray-700">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: OPERATOR_COLOR[b.code] ?? NEUTRAL }} aria-hidden="true" />{b.label}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section>
          <h4 className="text-xs font-semibold uppercase tracking-wider text-gray-400">{t(`${p}fieldwork`)}</h4>
          <dl className="divide-y divide-gray-100">
            {row(t(`${p}fInterviewer`), point.interviewer || '–')}
            {row(t(`${p}fDate`), when)}
            {row(t(`${p}fMunicipality`), point.municipality)}
            {row(t(`${p}fAccuracy`), (
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: BAND_COLOR[point.accuracyBand] }} aria-hidden="true" />
                {point.accuracy_m === null ? t(`${p}bandUnknown`) : `±${Math.round(point.accuracy_m)} m`}
                <StatusBadge tone={BAND_TONE[point.accuracyBand]}>{t(`${p}band${point.accuracyBand[0].toUpperCase()}${point.accuracyBand.slice(1)}`).split(' (')[0]}</StatusBadge>
              </span>
            ))}
            {row(t(`${p}fCoordinates`), <span className="font-mono text-xs">{coords}</span>)}
          </dl>
          <p className="mt-1 text-[11px] text-gray-400">{t(`${p}accuracyNote`)}</p>
        </section>

      </div>
      <div className="shrink-0 border-t bg-white p-3">
        <div className="flex flex-col gap-2">
          <button type="button" onClick={() => onOpen(point.record)} className="inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-white hover:bg-primaryDark focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 focus-visible:ring-primary">
            <ExternalLink className="w-4 h-4" aria-hidden="true" />{t(`${p}viewRecord`)}
          </button>
          <div className="flex gap-2">
            <button type="button" onClick={() => onCenter(point)} className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border px-2 py-1.5 text-sm text-gray-700 hover:bg-gray-50"><Crosshair className="w-4 h-4" aria-hidden="true" />{t(`${p}centre`)}</button>
            <button type="button" onClick={copy} className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border px-2 py-1.5 text-sm text-gray-700 hover:bg-gray-50"><Copy className="w-4 h-4" aria-hidden="true" />{copied ? t(`${p}copied`) : t(`${p}copy`)}</button>
          </div>
        </div>
      </div>
      {light && <PhotoLightbox url={light.url} name={light.name} onClose={() => setLight(null)} />}
    </aside>
  );
}
