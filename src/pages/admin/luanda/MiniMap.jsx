import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { TILE_ATTRIBUTION, TILE_URL } from './mapConfig';

/** Small non-interactive-by-default map with one pin (the fix) and its accuracy circle. */
export default function MiniMap({ lat, lng, accuracy, label }) {
  const box = useRef(null);
  useEffect(() => {
    const m = L.map(box.current, { center: [lat, lng], zoom: 16, scrollWheelZoom: false, attributionControl: true });
    L.tileLayer(TILE_URL, { attribution: TILE_ATTRIBUTION, subdomains: 'abcd', maxZoom: 19 }).addTo(m);
    L.circleMarker([lat, lng], { radius: 8, color: '#2563eb', fillOpacity: 0.7 }).addTo(m);
    if (Number.isFinite(accuracy) && accuracy > 0) L.circle([lat, lng], { radius: accuracy, color: '#2563eb', weight: 1, fillOpacity: 0.08 }).addTo(m);
    return () => m.remove();
  }, [lat, lng, accuracy]);
  return <div ref={box} role="img" aria-label={label} className="h-40 w-full rounded-lg border border-gray-200 z-0" />;
}
