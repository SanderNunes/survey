import React from 'react';
import { useTranslation } from 'react-i18next';
import KPICard from '@/components/admin/KPICard';

/** Figures from the records actually on the map. null = unknown (shown as a dash), never a fake 0. */
export default function MapSummary({ summary }) {
  const { t } = useTranslation();
  const p = 'luanda.admin.mapView.';
  return (
    <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3" role="group" aria-label={t(`${p}title`)}>
      <KPICard label={t(`${p}sMapped`)} value={summary.mapped} hint={t(`${p}sMappedHint`, { total: summary.total })} />
      <KPICard label={t(`${p}sRetail`)} value={summary.retail} />
      <KPICard label={t(`${p}sCustomer`)} value={summary.customer} hint={summary.customer === 0 ? t(`${p}sCustomerHint`) : undefined} />
      <KPICard label={t(`${p}sMunicipalities`)} value={summary.municipalities} />
      <KPICard label={t(`${p}sCoverage`)} value={summary.coverage === null ? null : `${summary.coverage}%`} hint={t(`${p}sCoverageHint`)} />
      <KPICard label={t(`${p}sAvgAccuracy`)} value={summary.avgAccuracy === null ? null : `±${summary.avgAccuracy} m`} />
    </div>
  );
}
