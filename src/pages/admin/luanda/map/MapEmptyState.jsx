import React from 'react';
import { useTranslation } from 'react-i18next';
import { MapPinOff } from 'lucide-react';

/** Overlay shown over the (still usable) map when there is nothing to plot. */
export default function MapEmptyState({ kind, onClear, notes = [] }) {
  const { t } = useTranslation();
  return (
    <div className="pointer-events-none absolute inset-0 z-[400] flex items-center justify-center p-4">
      <div className="pointer-events-auto max-w-xs rounded-xl border border-gray-200 bg-white/95 p-4 text-center text-sm text-gray-600 shadow">
        <MapPinOff className="mx-auto mb-1 h-6 w-6 text-gray-400" aria-hidden="true" />
        <p className="font-medium text-gray-700">{t(kind === 'noMatch' ? 'luanda.admin.mapView.noMatch' : 'luanda.admin.mapView.noCoords')}</p>
        {kind !== 'noMatch' && <p className="mt-1 text-xs">{t('luanda.admin.mapView.noCoordsHint')}</p>}
        {notes.map((n) => <p key={n} className="mt-1 text-xs text-gray-500">{n}</p>)}
        {onClear && <button type="button" onClick={onClear} className="mt-2 text-primary hover:underline">{t('luanda.admin.mapView.clearFilters')}</button>}
      </div>
    </div>
  );
}
