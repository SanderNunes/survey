import React, { createElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Maximize2, Minimize2, Minus, Plus, RotateCcw, Scan } from 'lucide-react';

/** Compact control group. Never asks for the device location. */
export default function MapControls({ onZoomIn, onZoomOut, onFit, onReset, onFullscreen, fullscreen }) {
  const { t } = useTranslation();
  const items = [
    [onZoomIn, Plus, 'zoomIn'], [onZoomOut, Minus, 'zoomOut'], [onFit, Scan, 'fit'], [onReset, RotateCcw, 'reset'],
    [onFullscreen, fullscreen ? Minimize2 : Maximize2, fullscreen ? 'exitFullscreen' : 'fullscreen'],
  ];
  return (
    <div className="absolute left-3 top-3 z-[500] flex flex-col overflow-hidden rounded-lg border border-gray-200 bg-white shadow-sm divide-y divide-gray-100">
      {items.map(([fn, icon, key]) => (
        <button key={key} type="button" onClick={fn} title={t(`luanda.admin.mapView.${key}`)} aria-label={t(`luanda.admin.mapView.${key}`)}
          className="p-2 text-gray-700 hover:bg-gray-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary">
          {createElement(icon, { className: 'w-4 h-4', 'aria-hidden': true })}
        </button>
      ))}
    </div>
  );
}
