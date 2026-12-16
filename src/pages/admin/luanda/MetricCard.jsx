import React from 'react';
import ChartCard from '@/components/admin/charts/ChartCard';
import DonutChart from '@/components/admin/charts/DonutChart';
import HistogramChart from '@/components/admin/charts/HistogramChart';
import HorizontalBarChart from '@/components/admin/charts/HorizontalBarChart';
import StackedBarChart from '@/components/admin/charts/StackedBarChart';
import { chartForMetric, likertSegments, numericBins, toSlices } from '@/components/admin/charts/chartData';
import { LIKERT } from '@/components/admin/charts/palette';
import { useMetricText } from './useMetricText';

/**
 * One metric as a chart chosen by its type (single = donut/bar, multiple = bar, Likert = ordered stacked
 * bar, numeric = histogram). Base, eligibility, missing bucket and drill-down are always visible.
 * Proportions are among the interviewed, never market share.
 */
export default function MetricCard({ metric: m, filtersText, onShowIds }) {
  const { t, title, rowLabel, eligibility } = useMetricText();
  const name = title(m);
  const kind = chartForMetric(m);
  const slices = m.rows ? toSlices(m) : [];
  const go = (d) => onShowIds(d.ids, `${name}: ${rowLabel(d)}`);
  const lab = (d) => rowLabel(d);

  let table; let chart; let extra = null;
  if (kind === 'histogram') {
    const nb = numericBins(m.values ?? [], 6);
    table = { columns: [t('luanda.admin.charts.range'), t('luanda.admin.charts.interviews'), '%'], rows: nb.bins.map((b) => [b.label, b.count, nb.total ? Math.round((b.count / nb.total) * 1000) / 10 : '']) };
    chart = <HistogramChart bins={nb.bins} base={nb.total} />;
    extra = (
      <div className="text-sm text-gray-800 space-y-1">
        <p>{t('luanda.admin.insights.stats', { min: m.stats.min, median: m.stats.median, max: m.stats.max, unit: m.unit ? ` ${m.unit}` : '' })}</p>
        {m.zeroCount > 0 && <p className="text-xs text-gray-500">{t('luanda.admin.insights.free', { count: m.zeroCount })}</p>}
        <p className="text-xs text-gray-400">{t('luanda.admin.insights.selfReported')}</p>
      </div>
    );
  } else if (kind === 'likert') {
    const seg = likertSegments(m);
    const series = seg.map((s, i) => ({ key: s.key, label: s.label, color: LIKERT[i] }));
    const row = { name: name.length > 22 ? `${name.slice(0, 21)}…` : name, ...Object.fromEntries(seg.map((s) => [s.key, s.value])) };
    table = { columns: [t('luanda.admin.charts.category'), t('luanda.admin.charts.count'), '%'], rows: seg.map((s) => [s.label, s.value, s.pct]) };
    chart = <StackedBarChart rows={[row]} series={series} percent onSegment={(d, s) => onShowIds(seg.find((x) => x.key === s.key).ids, `${name}: ${s.label}`)} />;
    extra = (
      <>
        <p className="text-xs text-gray-500">{t('luanda.admin.charts.scale')}</p>
        {m.mean !== null && <p className="text-xs text-gray-600">{t('luanda.admin.insights.mean', { mean: m.mean })}</p>}
      </>
    );
  } else if (kind !== 'empty') {
    table = { columns: [t('luanda.admin.charts.category'), t('luanda.admin.charts.count'), '% '], rows: slices.map((s) => [lab(s), s.value, s.pct ?? '']) };
    chart = kind === 'donut'
      ? <DonutChart data={slices} labelOf={lab} centerLabel={m.answered} onSlice={go} />
      : <HorizontalBarChart data={slices} labelOf={lab} onBar={go} />;
    extra = (
      <>
        {m.tiedTop.length > 0 && <p className="text-xs text-gray-600">{t('luanda.admin.insights.tie')}: {slices.filter((s) => m.tiedTop.includes(s.key)).map(lab).join(', ')}</p>}
        {m.kind === 'rank' && m.opinionBase > 0 && <p className="text-xs text-gray-600">{t('luanda.admin.insights.opinion', { pct: m.africellOpinionPct, n: m.opinionBase })}</p>}
      </>
    );
  }

  return (
    <ChartCard title={name} subtitle={`${t('luanda.admin.insights.eligibility')}: ${eligibility(m)}`} base={m.base} answered={m.answered} missing={m.missing} small={m.small}
      filters={filtersText} id={m.id} table={table} empty={kind === 'empty'} emptyMessage={t('luanda.admin.insights.noValues')}
      onTableRow={kind === 'donut' || kind === 'bar' ? (i) => go(slices[i]) : undefined}
      note={kind === 'histogram' || kind === 'empty' ? undefined : t('luanda.admin.insights.drill')}>
      {() => <div className="space-y-2">{chart}{extra}</div>}
    </ChartCard>
  );
}
