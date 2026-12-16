import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { facets as makeFacets, localDay } from '@/surveys/admin/filters';
import KPICard from '@/components/admin/KPICard';
import EmptyState from '@/components/admin/EmptyState';
import ChartCard from '@/components/admin/charts/ChartCard';
import DonutChart from '@/components/admin/charts/DonutChart';
import HorizontalBarChart from '@/components/admin/charts/HorizontalBarChart';
import TrendChart from '@/components/admin/charts/TrendChart';
import { composition, perDayBySurvey } from '@/components/admin/charts/chartData';
import { FLAG_TONE, SURVEY_COLOR } from '@/components/admin/charts/palette';
import { SURVEY_NAME, fmtDay } from './common';

/** Executive view: real numbers from delivered interviews only (no targets, scores or estimates). */
export default function SummaryView({ records, flags, data, onPick, onShowIds, filtersText }) {
  const { t } = useTranslation();
  const k = useMemo(() => {
    const today = localDay(new Date().toISOString());
    const days = perDayBySurvey(records, 14);
    const f = makeFacets(records);
    const comp = composition(records, flags);
    const week = days.slice(-7).reduce((s, d) => s + d.customer + d.retail, 0);
    const byType = ['luanda_customer', 'luanda_retail'].map((tp) => ({ key: tp, tp, ids: records.filter((r) => r.survey_type === tp).map((r) => r.survey_id) }));
    return {
      total: records.length, today: records.filter((r) => localDay(r.completed_at) === today).length, week,
      comp, pct: records.length ? Math.round((comp.flagged / records.length) * 100) : null,
      interviewers: f.interviewers.length, days, facets: f, byType,
    };
  }, [records, flags]);

  if (records.length === 0) return <EmptyState message={t('luanda.admin.empty')} />;
  const base = records.length;
  const typeSlices = k.byType.map((x) => ({ key: x.key, label: SURVEY_NAME[x.tp], value: x.ids.length, pct: Math.round((x.ids.length / base) * 1000) / 10, ids: x.ids, base }));
  const compSlices = [
    { key: 'clean', color: FLAG_TONE.clean, label: t('luanda.admin.charts.clean'), value: k.comp.clean, pct: Math.round((k.comp.clean / base) * 1000) / 10, ids: k.comp.cleanIds, base },
    { key: 'flagged', color: FLAG_TONE.flagged, label: t('luanda.admin.charts.flagged'), value: k.comp.flagged, pct: Math.round((k.comp.flagged / base) * 1000) / 10, ids: k.comp.flaggedIds, base },
  ];
  const muni = k.facets.municipalities.map((m) => ({ key: m.key, label: m.label, value: m.count, pct: Math.round((m.count / base) * 1000) / 10, base }));
  const tbl = (slices) => ({ columns: [t('luanda.admin.charts.category'), t('luanda.admin.charts.count'), '%'], rows: slices.map((s) => [s.label, s.value, s.pct]) });
  const series = [
    { key: 'customer', label: t('luanda.admin.charts.customers'), color: SURVEY_COLOR.luanda_customer },
    { key: 'retail', label: t('luanda.admin.charts.retail'), color: SURVEY_COLOR.luanda_retail },
  ];
  const trend = k.days.map((d) => ({ ...d, label: fmtDay(d.day) }));
  const missing = 0;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <KPICard label={t('luanda.admin.kpi.total')} value={k.total} />
        <KPICard label={t('luanda.admin.kpi.today')} value={k.today} />
        <KPICard label={t('luanda.admin.kpi.week')} value={k.week} />
        <KPICard label={t('luanda.admin.kpi.interviewers')} value={k.interviewers} />
        <KPICard label={t('luanda.admin.kpi.flagged')} value={k.comp.flagged} hint={k.pct === null ? undefined : `${k.pct}%`} />
      </div>
      <p className="text-xs text-gray-500">{t('luanda.admin.deliveredOnly')}</p>
      {(data.unreadable.length > 0 || data.conflicts.length > 0) && (
        <div className="bg-amber-50 border border-amber-200 text-amber-800 text-sm rounded-lg p-3">
          {t('luanda.quality.unreadable', { count: data.unreadable.length })} · {t('luanda.quality.conflicts', { count: data.conflicts.length })}
        </div>
      )}

      <ChartCard title={t('luanda.admin.charts.trend')} subtitle={t('luanda.admin.perDay')} base={base} answered={base} missing={missing} filters={filtersText}
        table={{ columns: [t('luanda.admin.col.date'), t('luanda.admin.charts.customers'), t('luanda.admin.charts.retail')], rows: trend.map((d) => [d.label, d.customer, d.retail]) }}>
        <TrendChart data={trend} series={series} />
      </ChartCard>

      <div className="grid gap-4 md:grid-cols-2">
        <ChartCard title={t('luanda.admin.charts.surveyType')} base={base} answered={base} missing={missing} table={tbl(typeSlices)} filters={filtersText}
          onTableRow={(i) => onPick({ survey: typeSlices[i].key })}>
          <DonutChart data={typeSlices.map((s) => ({ ...s, key: s.key }))} centerLabel={base} onSlice={(d) => onPick({ survey: d.key })} />
        </ChartCard>
        <ChartCard title={t('luanda.admin.charts.qualityStatus')} subtitle={t('luanda.admin.charts.flagNote')} base={base} answered={base} missing={missing} table={tbl(compSlices)} filters={filtersText}>
          <DonutChart data={compSlices} centerLabel={`${k.pct ?? 0}%`} onSlice={(d) => onShowIds(d.ids, d.label)} />
        </ChartCard>
      </div>

      <ChartCard title={t('luanda.admin.charts.byMunicipality')} base={base} answered={muni.reduce((s, m) => s + m.value, 0)} missing={base - muni.reduce((s, m) => s + m.value, 0)} table={tbl(muni)} filters={filtersText}
        onTableRow={(i) => onPick({ municipality: muni[i].key })}>
        <HorizontalBarChart data={muni} onBar={(d) => onPick({ municipality: d.key })} />
      </ChartCard>
    </div>
  );
}
