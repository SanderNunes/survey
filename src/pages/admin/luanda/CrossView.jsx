import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Download } from 'lucide-react';
import EmptyState from '@/components/admin/EmptyState';
import StatusBadge from '@/components/admin/StatusBadge';
import { CROSS_SPECS, computeCross } from '@/surveys/admin/insights/crossTabs';
import { crossSheets } from '@/surveys/admin/insights/exportSheets';
import StackedBarChart from '@/components/admin/charts/StackedBarChart';
import { CATEGORICAL, NEUTRAL, OPERATOR_COLOR } from '@/components/admin/charts/palette';
import { downloadWorkbook, stamp } from './download';

export default function CrossView({ records, filtersText, onShowIds }) {
  const { t } = useTranslation();
  const [id, setId] = useState(CROSS_SPECS[0].id);
  const [mode, setMode] = useState('table');
  const spec = CROSS_SPECS.find((s) => s.id === id);
  const table = useMemo(() => computeCross(spec, records), [spec, records]);
  const pre = 'luanda.admin.insights';
  const label = (x) => (x.labelKey ? t(`${pre}.labels.${x.labelKey}`) : x.label);
  const title = t(`${pre}.cross.${id}`);
  const maxPct = Math.max(1, ...table.rows.flatMap((r) => r.cells.map((c) => c.pct ?? 0)));

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-2">
        <label className="text-sm text-gray-600 flex-1 min-w-[16rem]">
          <span className="block mb-1">{t(`${pre}.crossPick`)}</span>
          <select value={id} onChange={(e) => setId(e.target.value)} className="w-full border rounded-lg px-3 py-2 bg-white text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-primary">
            {CROSS_SPECS.map((s) => <option key={s.id} value={s.id}>{t(`${pre}.cross.${s.id}`)}</option>)}
          </select>
        </label>
        <button type="button" onClick={() => downloadWorkbook(crossSheets(table, { t, title, filters: filtersText }), `luanda-cruzamento-${id}-${stamp()}.xlsx`)}
          disabled={table.both === 0} className="flex items-center gap-1 px-3 py-2 rounded-lg border bg-white text-sm disabled:opacity-40 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary">
          <Download className="w-4 h-4" />{t(`${pre}.export`)}
        </button>
      </div>

      <p className="text-xs text-gray-500">{t(`${pre}.base`, { base: table.base, answered: table.both, missing: table.excluded })}</p>
      {table.excluded > 0 && <p className="text-xs text-gray-500">{t(`${pre}.excluded`, { count: table.excluded })}</p>}

      <div className="flex gap-2" role="group" aria-label={t('luanda.admin.charts.view')}>
        {['table', 'chart'].map((m) => (
          <button key={m} type="button" aria-pressed={mode === m} onClick={() => setMode(m)}
            className={`px-3 py-1.5 rounded-lg text-sm border focus:outline-none focus-visible:ring-2 focus-visible:ring-primary ${mode === m ? 'bg-primary text-white border-primary' : 'bg-white text-gray-700'}`}>
            {t(m === 'table' ? 'luanda.admin.charts.viewTable' : 'luanda.admin.charts.viewChart')}
          </button>
        ))}
      </div>

      {mode === 'chart' && table.both > 0 && (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-4 space-y-2">
          <h4 className="font-semibold text-gray-800 text-sm">{title}</h4>
          <StackedBarChart percent
            rows={table.rows.map((r) => ({ name: `${label(r)} (n=${r.n})`, ...Object.fromEntries(r.cells.map((c) => [String(c.code), c.count])) }))}
            series={table.cols.map((c, i) => ({ key: String(c.code), label: label(c), color: OPERATOR_COLOR[c.code] ?? (['DONT_KNOW', 'NONE'].includes(c.code) ? NEUTRAL : CATEGORICAL[i % CATEGORICAL.length]) }))} />
          <p className="text-xs text-gray-400">{t(`${pre}.excluded`, { count: table.excluded })}</p>
        </div>
      )}

      {mode === 'table' && (table.both === 0 ? <EmptyState message={t(`${pre}.noData`)} /> : (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-x-auto">
          <table className="w-full text-sm">
            <caption className="sr-only">{title}</caption>
            <thead>
              <tr className="text-left text-gray-500">
                <th scope="col" className="p-2" />
                <th scope="col" className="p-2 font-medium">{t(`${pre}.rowBase`, { n: '' })}</th>
                {table.cols.map((c) => <th key={String(c.code)} scope="col" className="p-2 font-medium">{label(c)}</th>)}
              </tr>
            </thead>
            <tbody>
              {table.rows.map((r) => (
                <tr key={String(r.code)} className="border-t border-gray-100">
                  <th scope="row" className="p-2 text-left font-medium text-gray-800">{label(r)}</th>
                  <td className="p-2 whitespace-nowrap">
                    {r.n} {r.small && <StatusBadge tone="warn" title={t(`${pre}.small`)}>{'< 30'}</StatusBadge>}
                  </td>
                  {r.cells.map((c) => (
                    <td key={String(c.code)} className="p-1">
                      <button type="button" disabled={c.count === 0} onClick={() => onShowIds(c.ids, `${title}: ${label(r)} / ${label(table.cols.find((x) => x.code === c.code))}`)}
                        className="w-full rounded-md px-2 py-1 text-left disabled:text-gray-300 hover:ring-1 hover:ring-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                        style={{ background: c.count ? `rgba(36,30,70,${0.06 + 0.4 * ((c.pct ?? 0) / maxPct)})` : undefined }}>
                        {c.count} <span className="text-xs text-gray-500">({c.pct ?? 0}%)</span>
                      </button>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
      {mode === 'chart' && table.both === 0 && <EmptyState message={t(`${pre}.noData`)} />}
      <p className="text-xs text-gray-400">{t('luanda.admin.analysis.notMarketShare')}</p>
    </div>
  );
}
