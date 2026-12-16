import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { SlidersHorizontal } from 'lucide-react';
import { OPERATOR_COLOR, NEUTRAL } from '@/components/admin/charts/palette';

const OP_LABEL = { UNITEL: 'Unitel', AFRICELL: 'Africell', MOVICEL: 'Movicel' };

/** Map-only filters (operator, accuracy, photo). Survey/municipality/interviewer/date live in the shared bar. */
export default function MapFilters({ value, onChange, operators, activeCount, onClear }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    const onDoc = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onDoc);
    return () => { document.removeEventListener('keydown', onKey); document.removeEventListener('mousedown', onDoc); };
  }, [open]);
  const toggleOp = (code) => onChange({ ...value, operators: value.operators.includes(code) ? value.operators.filter((c) => c !== code) : [...value.operators, code] });
  return (
    <div ref={box} className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="dialog"
        className="inline-flex items-center gap-1.5 rounded-lg border bg-white px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary">
        <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />{t('luanda.admin.mapView.filters')}
        {activeCount > 0 && <span className="rounded-full bg-primary text-white text-xs px-1.5">{activeCount}</span>}
      </button>
      {open && (
        <div role="dialog" aria-label={t('luanda.admin.mapView.filters')}
          className="fixed inset-x-0 bottom-0 z-[1000] rounded-t-2xl border bg-white p-4 shadow-xl space-y-3 sm:absolute sm:inset-x-auto sm:bottom-auto sm:left-0 sm:top-full sm:mt-1 sm:w-72 sm:rounded-xl">
          <fieldset>
            <legend className="text-xs font-semibold uppercase tracking-wider text-gray-400 mb-1">{t('luanda.admin.mapView.filterOperator')}</legend>
            <div className="flex flex-wrap gap-1.5">
              {operators.map(({ code, count }) => (
                <button key={code} type="button" onClick={() => toggleOp(code)} aria-pressed={value.operators.includes(code)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs ${value.operators.includes(code) ? 'border-primary bg-primary/10' : 'hover:bg-gray-50'}`}>
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: OPERATOR_COLOR[code] ?? NEUTRAL }} aria-hidden="true" />{OP_LABEL[code] ?? code} ({count})
                </button>
              ))}
            </div>
          </fieldset>
          <label className="block text-sm">
            <span className="text-xs font-semibold uppercase tracking-wider text-gray-400">{t('luanda.admin.mapView.filterAccuracy')}</span>
            <select value={value.band} onChange={(e) => onChange({ ...value, band: e.target.value })} className="mt-1 w-full border border-gray-300 rounded-lg px-2 py-1.5">
              <option value="">{t('luanda.admin.mapView.any')}</option>
              {['high', 'moderate', 'low', 'unknown'].map((b) => <option key={b} value={b}>{t(`luanda.admin.mapView.band${b[0].toUpperCase()}${b.slice(1)}`)}</option>)}
            </select>
          </label>
          <label className="block text-sm">
            <span className="text-xs font-semibold uppercase tracking-wider text-gray-400">{t('luanda.admin.mapView.filterPhoto')}</span>
            <select value={value.photo} onChange={(e) => onChange({ ...value, photo: e.target.value })} className="mt-1 w-full border border-gray-300 rounded-lg px-2 py-1.5">
              <option value="">{t('luanda.admin.mapView.any')}</option>
              <option value="with">{t('luanda.admin.mapView.withPhoto')}</option>
              <option value="without">{t('luanda.admin.mapView.withoutPhoto')}</option>
            </select>
          </label>
          <p className="text-xs text-gray-500">{t('luanda.admin.mapView.sharedNote')}</p>
          <div className="flex justify-between">
            <button type="button" onClick={onClear} disabled={activeCount === 0} className="text-sm text-primary hover:underline disabled:opacity-40 disabled:no-underline">{t('luanda.admin.mapView.clearFilters')}</button>
            <button type="button" onClick={() => setOpen(false)} className="text-sm text-gray-600 hover:underline">{t('luanda.admin.close')}</button>
          </div>
        </div>
      )}
    </div>
  );
}
