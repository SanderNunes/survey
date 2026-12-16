import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { BAND_COLOR, KIND_COLOR } from './mapIcons';
import { NEUTRAL, OPERATOR_COLOR } from '@/components/admin/charts/palette';

const OP_LABEL = { UNITEL: 'Unitel', AFRICELL: 'Africell', MOVICEL: 'Movicel' };

/** Compact legend that follows the active mode. */
export default function MapLegend({ mode, operators, selectedOperators, onToggleOperator }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(() => typeof window === 'undefined' || window.innerWidth >= 768);
  const dot = (c) => <span className="inline-block h-3 w-3 rounded-full border border-white shadow" style={{ background: c }} aria-hidden="true" />;
  return (
    <div className="absolute bottom-8 left-3 z-[500] max-w-[15rem] rounded-lg border border-gray-200 bg-white/95 p-2 text-xs text-gray-600 shadow-sm space-y-1">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full items-center justify-between gap-2 font-semibold text-gray-700">
        {t('luanda.admin.mapView.legendTitle')}<ChevronDown className={`w-3.5 h-3.5 transition ${open ? '' : '-rotate-90'}`} aria-hidden="true" />
      </button>
      {open && mode === 'locations' && (
        <>
          <p className="flex items-center gap-1.5">{dot(KIND_COLOR.retail)}{t('luanda.admin.mapView.legendRetail')}</p>
          <p className="flex items-center gap-1.5 text-gray-400">{dot(KIND_COLOR.customer)}{t('luanda.admin.mapView.legendCustomer')} ({t('luanda.admin.mapView.legendCustomerNote')})</p>
          <p className="flex items-center gap-1.5"><span className="inline-block h-4 w-4 rounded-full bg-[#6d0255] text-white text-[9px] leading-4 text-center" aria-hidden="true">9</span>{t('luanda.admin.mapView.legendCluster')}</p>
          <p className="flex items-center gap-1.5">{['high', 'moderate', 'low'].map((b) => <span key={b}>{dot(BAND_COLOR[b])}</span>)}{t('luanda.admin.mapView.legendAccuracy')}</p>
        </>
      )}
      {open && mode === 'density' && (
        <>
          <div className="h-2 rounded" style={{ background: 'linear-gradient(90deg,#fde68a,#f59e0b,#c2410c,#6d0255)' }} aria-hidden="true" />
          <p className="flex justify-between"><span>{t('luanda.admin.mapView.densityLow')}</span><span>{t('luanda.admin.mapView.densityHigh')}</span></p>
          <p>{t('luanda.admin.mapView.densityNote')}</p>
        </>
      )}
      {open && mode === 'operators' && (
        <>
          <div className="flex flex-wrap gap-1">
            {operators.map(({ code, count }) => (
              <button key={code} type="button" onClick={() => onToggleOperator(code)} aria-pressed={selectedOperators.includes(code)}
                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 ${selectedOperators.includes(code) ? 'border-primary bg-primary/10' : ''}`}>
                {dot(OPERATOR_COLOR[code] ?? NEUTRAL)}{OP_LABEL[code] ?? code} ({count})
              </button>
            ))}
          </div>
          <p>{t('luanda.admin.mapView.operatorNote')}</p>
        </>
      )}
    </div>
  );
}
