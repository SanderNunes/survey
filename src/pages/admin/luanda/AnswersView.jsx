import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import * as XLSX from 'xlsx';
import { Download, Search } from 'lucide-react';
import { distribution, questionCatalog } from '@/surveys/admin/aggregate';
import ChartCard from '@/components/admin/charts/ChartCard';
import DonutChart from '@/components/admin/charts/DonutChart';
import HistogramChart from '@/components/admin/charts/HistogramChart';
import HorizontalBarChart from '@/components/admin/charts/HorizontalBarChart';
import StackedBarChart from '@/components/admin/charts/StackedBarChart';
import { numericBins } from '@/components/admin/charts/chartData';
import { LIKERT, MAX_CATEGORIES } from '@/components/admin/charts/palette';
import Bar from './Bar';
import { SURVEY_NAME } from './common';

const slicesOf = (rows, total) => rows.map((r) => ({ key: r.label, label: r.label, value: r.count, pct: r.pct, ids: r.surveyIds, base: total }));

/** Chart by question type: single = donut/bar, multiple = bar (never a donut), Likert = ordered stacked bar. */
function RowsChart({ type, rows, total, title, filtersText, onShowIds, t }) {
  const slices = slicesOf(rows, total);
  const go = (d) => onShowIds(d.ids, `${title}: ${d.label}`);
  const table = { columns: [t('luanda.admin.charts.category'), t('luanda.admin.charts.count'), '%'], rows: slices.map((s) => [s.label, s.value, s.pct ?? '']) };
  let chart;
  if (type === 'LIK') {
    const ordered = [...slices].sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }));
    const series = ordered.map((s) => ({ key: s.key, label: s.label, color: LIKERT[Math.min(4, Math.max(0, (parseInt(s.label, 10) || 1) - 1))] }));
    chart = <StackedBarChart percent rows={[{ name: title.length > 22 ? `${title.slice(0, 21)}…` : title, ...Object.fromEntries(ordered.map((s) => [s.key, s.value])) }]} series={series}
      onSegment={(d, s) => go(ordered.find((x) => x.key === s.key))} />;
  } else if (type === 'SC' && slices.length < MAX_CATEGORIES) {
    chart = <DonutChart data={slices} centerLabel={total} onSlice={go} />;
  } else {
    chart = <HorizontalBarChart data={slices} onBar={go} />;
  }
  return (
    <ChartCard title={title} base={total} answered={total} missing={0} small={total < 30} filters={filtersText} table={table} onTableRow={(i) => go(slices[i])}
      empty={slices.length === 0} emptyMessage={t('luanda.admin.empty')}>
      {chart}
    </ChartCard>
  );
}

export default function AnswersView({ records, onShowIds, filtersText }) {
  const { t } = useTranslation();
  const catalog = useMemo(() => questionCatalog(records), [records]);
  const [selKey, setSelKey] = useState(null);
  const [q, setQ] = useState('');
  const [textQ, setTextQ] = useState('');
  const list = catalog.filter((c) => !q || `${c.label} ${c.number ?? ''}`.toLowerCase().includes(q.toLowerCase()));
  const sel = catalog.find((c) => c.key === selKey) ?? list[0] ?? null;
  const dist = useMemo(() => (sel ? distribution(records, sel) : null), [records, sel]);

  const exportDist = () => {
    const rows = (dist.rows ?? dist.fields?.flatMap((f) => f.rows.map((r) => ({ ...r, label: `${f.id}: ${r.label}` }))) ?? [])
      .map((r) => ({ Resposta: r.label, Total: r.count, Percentagem: r.pct }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Respostas');
    XLSX.writeFile(wb, `luanda-respostas-${sel.id.replace(/[^\w-]/g, '_')}.xlsx`);
  };

  let section = null;
  return (
    <div className="grid md:grid-cols-[320px_1fr] gap-3">
      <div className="bg-white rounded-xl shadow p-3 space-y-2 md:max-h-[70vh] md:overflow-y-auto">
        <label className="relative block">
          <Search className="w-4 h-4 absolute left-3 top-3 text-gray-400" aria-hidden="true" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('luanda.admin.searchQuestion')} className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-sm" />
        </label>
        {catalog.length === 0 && <p className="text-sm text-gray-500">{t('luanda.admin.empty')}</p>}
        {list.map((c) => {
          const head = `${c.survey_type}|${c.section}` !== section ? (section = `${c.survey_type}|${c.section}`, (
            <p key={`h${c.key}`} className="pt-2 text-xs font-semibold uppercase tracking-wide text-gray-500">{SURVEY_NAME[c.survey_type]} · {c.section}</p>
          )) : null;
          return (
            <React.Fragment key={c.key}>
              {head}
              <button type="button" onClick={() => setSelKey(c.key)} className={`w-full text-left rounded-lg px-2 py-1.5 text-sm ${sel?.key === c.key ? 'bg-primary text-white' : 'hover:bg-gray-50'}`}>
                {c.number ? `${c.number}. ` : ''}{c.label} <span className="opacity-70">({c.count})</span>
              </button>
            </React.Fragment>
          );
        })}
      </div>
      <div className="bg-white rounded-xl shadow p-4 space-y-3">
        {!sel || !dist ? <p className="text-sm text-gray-500">{t('luanda.admin.pickQuestion')}</p> : (
          <>
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-semibold text-gray-800">{sel.number ? `${sel.number}. ` : ''}{sel.label}</h3>
                <p className="text-sm text-gray-500">{SURVEY_NAME[sel.survey_type]} · {t('luanda.admin.respondents', { count: dist.total })}</p>
              </div>
              {(dist.rows || dist.fields) && (
                <button type="button" onClick={exportDist} className="flex items-center gap-1 px-3 py-2 rounded-lg border text-sm"><Download className="w-4 h-4" />{t('luanda.admin.exportExcel')}</button>
              )}
            </div>
            {dist.rows && <RowsChart type={dist.type} rows={dist.rows} total={dist.total} title={sel.label} filtersText={filtersText} onShowIds={onShowIds} t={t} />}
            {dist.stats && (() => {
              const nb = numericBins(dist.values ?? [], 6);
              return (
                <ChartCard title={sel.label} base={dist.total} answered={nb.total} missing={dist.total - nb.total} small={nb.total < 30} filters={filtersText}
                  table={{ columns: [t('luanda.admin.charts.range'), t('luanda.admin.charts.interviews'), '%'], rows: nb.bins.map((b) => [b.label, b.count, nb.total ? Math.round((b.count / nb.total) * 1000) / 10 : '']) }}
                  note={t('luanda.admin.insights.selfReported')}>
                  <div className="space-y-2"><HistogramChart bins={nb.bins} base={nb.total} /><p className="text-sm text-gray-700">{t('luanda.admin.stats', dist.stats)}</p></div>
                </ChartCard>
              );
            })()}
            {dist.fields && dist.fields.map((f) => (
              <div key={f.id} className="space-y-1">
                {f.rows.length > 0 && <RowsChart type="MC" rows={f.rows} total={f.n} title={`${sel.label} · ${f.id}`} filtersText={filtersText} onShowIds={onShowIds} t={t} />}
                {f.stats && <p className="text-sm text-gray-700">{f.id}: {t('luanda.admin.stats', { ...f.stats, mean: '–' })}</p>}
              </div>
            ))}
            {dist.texts && (
              <>
              <label className="block text-sm text-gray-600"><span className="sr-only">{t('luanda.admin.searchQuestion')}</span>
                <input value={textQ} onChange={(e) => setTextQ(e.target.value)} placeholder={t('luanda.admin.search')} className="w-full border rounded-lg px-3 py-2 text-sm" /></label>
              <ul className="divide-y divide-gray-100 text-sm">
                {dist.texts.filter((x) => !textQ || x.text.toLowerCase().includes(textQ.toLowerCase())).map((x) => (
                  <li key={x.surveyId} className="py-1.5"><button type="button" className="text-left hover:text-primary" onClick={() => onShowIds([x.surveyId], x.text)}>{x.text}</button></li>
                ))}
              </ul>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
