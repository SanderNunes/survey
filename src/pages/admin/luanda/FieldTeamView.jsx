import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { fieldTeamRows } from '@/surveys/admin/fieldTeam';
import { Download } from 'lucide-react';
import EmptyState from '@/components/admin/EmptyState';
import ChartCard from '@/components/admin/charts/ChartCard';
import HeatmapChart from '@/components/admin/charts/HeatmapChart';
import StackedBarChart from '@/components/admin/charts/StackedBarChart';
import TrendChart from '@/components/admin/charts/TrendChart';
import { activityMatrix, byInterviewer, perDayBySurvey } from '@/components/admin/charts/chartData';
import { SURVEY_COLOR } from '@/components/admin/charts/palette';
import { teamSheets } from '@/surveys/admin/insights/exportSheets';
import { downloadWorkbook, stamp } from './download';
import { fmt, fmtDay } from './common';

const secs = (s) => (s === null ? '—' : `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`);

/** Factual per-interviewer table. Flags are prompts for review, not conclusions about people. */
export default function FieldTeamView({ records, flags, onPick, onShowIds, filtersText }) {
  const { t, i18n } = useTranslation();
  const rows = useMemo(() => fieldTeamRows(records, flags), [records, flags]);
  const charts = useMemo(() => ({ people: byInterviewer(records), days: perDayBySurvey(records, 14), act: activityMatrix(records) }), [records]);
  if (rows.length === 0) return <EmptyState message={t('luanda.admin.empty')} />;
  const base = records.length;
  const series = [
    { key: 'customer', label: t('luanda.admin.charts.customers'), color: SURVEY_COLOR.luanda_customer },
    { key: 'retail', label: t('luanda.admin.charts.retail'), color: SURVEY_COLOR.luanda_retail },
  ];
  const wd = new Intl.DateTimeFormat(i18n.language, { weekday: 'short', timeZone: 'UTC' });
  const rowLabels = [0, 1, 2, 3, 4, 5, 6].map((d) => wd.format(new Date(Date.UTC(2024, 0, 1 + d)))); // 2024-01-01 is a Monday
  const hours = Array.from({ length: 24 }, (_, h) => String(h).padStart(2, '0'));
  const trend = charts.days.map((d) => ({ ...d, label: fmtDay(d.day) }));
  const cols = [t('luanda.admin.team.interviewer'), t('luanda.admin.charts.customers'), t('luanda.admin.charts.retail')];
  const peopleRows = charts.people.map((p) => ({ name: p.name, customer: p.customer, retail: p.retail }));

  return (
    <div className="space-y-4">
      <ChartCard title={t('luanda.admin.charts.byInterviewer')} base={base} answered={base} missing={0} filters={filtersText}
        table={{ columns: cols, rows: charts.people.map((p) => [p.name, p.customer, p.retail]) }}
        exportRows={charts.people.map((p, i) => [t('luanda.admin.charts.interviewerN', { n: i + 1 }), p.customer, p.retail])}
        onTableRow={(i) => onPick({ interviewer: charts.people[i].owner_id })}>
        <StackedBarChart rows={peopleRows} series={series} onSegment={(d) => { const p = charts.people.find((x) => x.name === d.name); if (p) onPick({ interviewer: p.owner_id }); }} />
      </ChartCard>
      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard title={t('luanda.admin.charts.trend')} base={base} answered={base} missing={0} filters={filtersText}
          table={{ columns: [t('luanda.admin.col.date'), t('luanda.admin.charts.customers'), t('luanda.admin.charts.retail')], rows: trend.map((d) => [d.label, d.customer, d.retail]) }}>
          <TrendChart data={trend} series={series} />
        </ChartCard>
        <ChartCard title={t('luanda.admin.charts.activity')} subtitle={t('luanda.admin.charts.activityNote', { count: charts.act.invalid })} base={base} answered={base - charts.act.invalid} missing={charts.act.invalid} filters={filtersText}
          table={{ columns: [t('luanda.admin.col.date'), ...hours], rows: rowLabels.map((r, i) => [r, ...charts.act.matrix[i]]) }}>
          <HeatmapChart matrix={charts.act.matrix} rowLabels={rowLabels} colLabels={hours} max={charts.act.max}
            onCell={onShowIds ? (i, j) => onShowIds(charts.act.ids[i][j], `${rowLabels[i]} ${hours[j]}h`) : undefined} />
        </ChartCard>
      </div>
      <p className="text-xs text-gray-500">{t('luanda.admin.teamNote')}</p>
      <p className="text-xs text-gray-500">{t('luanda.admin.teamAvgNote')}</p>
      <div className="flex justify-end"><button type="button" onClick={() => downloadWorkbook(teamSheets(rows, { filters: filtersText }), `luanda-equipa-${stamp()}.xlsx`)} className="flex items-center gap-1 px-3 py-2 rounded-lg border bg-white text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"><Download className="w-4 h-4" />{t('luanda.admin.insights.export')}</button></div>
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-x-auto">
        <table className="w-full text-sm">
          <caption className="sr-only">{t('luanda.admin.views.team')}</caption>
          <thead><tr className="text-left text-gray-500">
            {['interviewer', 'interviews', 'today', 'activeDays', 'avgActive', 'avgCalendar', 'flagged', 'median', 'last'].map((c) => (
              <th key={c} scope="col" className="p-2 font-medium">{t(`luanda.admin.team.${c}`)}</th>
            ))}
          </tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.owner_id} className="border-t border-gray-100">
                <td className="p-2"><button type="button" className="text-primary hover:underline text-left" onClick={() => onPick({ interviewer: r.owner_id })}>{r.name}</button></td>
                <td className="p-2">{r.interviews}</td>
                <td className="p-2">{r.today}</td>
                <td className="p-2">{r.activeDays}</td>
                <td className="p-2">{r.avgPerActiveDay ?? '—'}</td>
                <td className="p-2">{r.avgPerCalendarDay ?? '—'}</td>
                <td className="p-2">{r.flaggedInterviews}{r.flaggedPct === null ? '' : ` (${r.flaggedPct}%)`}</td>
                <td className="p-2 whitespace-nowrap">{secs(r.medianDurationS)}</td>
                <td className="p-2 whitespace-nowrap">{fmt(r.lastInterviewAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
