import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import ChartCard from '@/components/admin/charts/ChartCard';
import DonutChart from '@/components/admin/charts/DonutChart';
import HistogramChart from '@/components/admin/charts/HistogramChart';
import HorizontalBarChart from '@/components/admin/charts/HorizontalBarChart';
import { composition, durationBins, flagCounts, gpsAccuracyBins } from '@/components/admin/charts/chartData';
import { FLAG_TONE } from '@/components/admin/charts/palette';
import { FLAG_CODES } from '@/surveys/quality/indicators';
import { flagLabel } from '@/pages/admin/luanda/flagText';

/**
 * Visual quality monitoring. Flags come from the COMPLETE dataset (computed by the caller);
 * `records` are the ones being displayed. No coordinates, photos or phone numbers are drawn.
 */
export default function QualityCharts({ records, flags, onShowIds, filtersText }) {
  const { t } = useTranslation();
  const m = useMemo(() => {
    const counts = flagCounts(records, flags);
    return { counts, comp: composition(records, flags), dur: durationBins(records), gps: gpsAccuracyBins(records) };
  }, [records, flags]);
  const base = records.length;
  const go = (ids, label) => onShowIds?.(ids, label);
  const pct = (n, d) => (d ? Math.round((n / d) * 1000) / 10 : null);

  const flagRows = FLAG_CODES.filter((c) => m.counts.get(c)).map((c) => ({
    key: c, label: flagLabel(t, { code: c }), value: m.counts.get(c), pct: pct(m.counts.get(c), base), base,
    ids: records.filter((r) => (flags.get(r.survey_id) ?? []).some((f) => f.code === c)).map((r) => r.survey_id),
  }));
  const compSlices = [
    { key: 'clean', color: FLAG_TONE.clean, label: t('luanda.admin.charts.clean'), value: m.comp.clean, pct: pct(m.comp.clean, base), ids: m.comp.cleanIds, base },
    { key: 'flagged', color: FLAG_TONE.flagged, label: t('luanda.admin.charts.flagged'), value: m.comp.flagged, pct: pct(m.comp.flagged, base), ids: m.comp.flaggedIds, base },
  ];
  const tbl = (rows) => ({ columns: [t('luanda.admin.charts.category'), t('luanda.admin.charts.count'), '%'], rows: rows.map((r) => [r.label, r.value, r.pct ?? '']) });
  const binTbl = (bins, total) => ({ columns: [t('luanda.admin.charts.range'), t('luanda.admin.charts.interviews'), '%'], rows: bins.map((b) => [b.label, b.count, pct(b.count, total) ?? '']) });
  const zone = (b) => (b.from < 25 ? FLAG_TONE.clean : b.from < 50 ? '#f2a600' : FLAG_TONE.flagged);
  const gpsLabel = (b) => `${b.label} · ${b.from < 25 ? t('luanda.admin.charts.accept') : b.from < 50 ? t('luanda.admin.charts.warn') : t('luanda.admin.charts.recapture')}`;

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <ChartCard title={t('luanda.admin.charts.qualityStatus')} subtitle={t('luanda.admin.charts.flagNote')} base={base} answered={base} missing={0} table={tbl(compSlices)} filters={filtersText}>
        <DonutChart data={compSlices} centerLabel={`${pct(m.comp.flagged, base) ?? 0}%`} onSlice={(d) => go(d.ids, d.label)} />
      </ChartCard>
      <ChartCard title={t('luanda.admin.charts.flagIndicators')} subtitle={t('luanda.admin.charts.flagNote')} base={base} answered={base} missing={0}
        empty={flagRows.length === 0} emptyMessage={t('luanda.quality.none')} table={tbl(flagRows)} filters={filtersText} onTableRow={(i) => go(flagRows[i].ids, flagRows[i].label)}>
        <HorizontalBarChart data={flagRows} onBar={(d) => go(d.ids, d.label)} />
      </ChartCard>
      <ChartCard title={t('luanda.admin.charts.duration')} subtitle={t('luanda.admin.charts.durationNote', { count: m.dur.unknown })} base={base} answered={m.dur.total} missing={m.dur.unknown}
        small={m.dur.total < 30} empty={m.dur.total === 0} emptyMessage={t('luanda.admin.insights.noData')} table={binTbl(m.dur.bins, m.dur.total)} filters={filtersText}>
        <HistogramChart bins={m.dur.bins} base={m.dur.total} />
      </ChartCard>
      <ChartCard title={t('luanda.admin.charts.gps')} subtitle={t('luanda.admin.charts.gpsNote', { count: m.gps.noGps })} base={m.gps.retailCount} answered={m.gps.total} missing={m.gps.noGps}
        small={m.gps.total < 30} empty={m.gps.total === 0} emptyMessage={t('luanda.admin.insights.noData')}
        table={{ columns: [t('luanda.admin.charts.range'), t('luanda.admin.charts.interviews'), '%'], rows: m.gps.bins.map((b) => [gpsLabel(b), b.count, pct(b.count, m.gps.total) ?? '']) }} filters={filtersText}>
        <HistogramChart bins={m.gps.bins} base={m.gps.total} colorOf={zone} />
      </ChartCard>
    </div>
  );
}
