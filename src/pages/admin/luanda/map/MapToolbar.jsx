import React, { createElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Flame, Layers, MapPin, Radio } from 'lucide-react';
import MapFilters from './MapFilters';

const MODES = [['locations', MapPin], ['density', Flame], ['operators', Radio]];

/** Mode switch, basemap selector and the local filters popover. */
export default function MapToolbar({ mode, onMode, basemap, onBasemap, filters }) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div role="group" aria-label={t('luanda.admin.mapView.modeLabel')} className="inline-flex rounded-lg border bg-white p-0.5">
        {MODES.map(([id, icon]) => (
          <button key={id} type="button" onClick={() => onMode(id)} aria-pressed={mode === id}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 text-sm rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-primary ${mode === id ? 'bg-primary text-white' : 'text-gray-600 hover:bg-gray-50'}`}>
            {createElement(icon, { className: 'w-4 h-4', 'aria-hidden': true })}
            <span className="hidden sm:inline">{t(`luanda.admin.mapView.mode${id[0].toUpperCase()}${id.slice(1)}`)}</span>
            <span className="sm:hidden sr-only">{t(`luanda.admin.mapView.mode${id[0].toUpperCase()}${id.slice(1)}`)}</span>
          </button>
        ))}
      </div>
      <MapFilters {...filters} />
      <label className="ml-auto inline-flex items-center gap-1.5 text-sm text-gray-600">
        <Layers className="w-4 h-4" aria-hidden="true" />
        <span className="sr-only">{t('luanda.admin.mapView.layerLabel')}</span>
        <select value={basemap} onChange={(e) => onBasemap(e.target.value)} className="border border-gray-300 rounded-lg px-2 py-1.5 text-sm bg-white">
          <option value="light">{t('luanda.admin.mapView.layerLight')}</option>
          <option value="standard">{t('luanda.admin.mapView.layerStandard')}</option>
        </select>
      </label>
    </div>
  );
}
