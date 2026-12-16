import React, { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Download, Image as ImageIcon, Maximize2, Table2, X } from 'lucide-react';
import StatusBadge from '@/components/admin/StatusBadge';
import { useDialogFocus } from '../useDialogFocus';
import ChartDataTable from './ChartDataTable';
import ChartEmptyState from './ChartEmptyState';
import { exportExcel, exportPng } from './useChartExport';

function Dialog({ title, onClose, children }) {
  const { t } = useTranslation();
  const ref = useDialogFocus(onClose);
  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-3" role="dialog" aria-modal="true" aria-label={title}>
      <div ref={ref} className="bg-white rounded-2xl w-full max-w-5xl max-h-[92vh] overflow-y-auto p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-semibold text-gray-800">{title}</h3>
          <button type="button" data-autofocus onClick={onClose} aria-label={t('luanda.admin.close')} className="p-2 rounded-lg hover:bg-gray-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"><X className="w-4 h-4" /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

/**
 * Card around any chart: title, base/answered/missing line, small-sample badge, toolbar
 * (table, expand, PNG, Excel). `table` is the single source for the accessible table AND the Excel
 * export, so what is exported is exactly what is listed. `exportRows` can pseudonymise names.
 * `children` is a node or `(expanded) => node`.
 */
export default function ChartCard({ title, subtitle, base, answered, missing, small, table, exportRows, filters, note, empty, emptyMessage, children, onTableRow, id }) {
  const { t } = useTranslation();
  const [showTable, setShowTable] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const box = useRef(null);
  const slug = useMemo(() => (id ?? title).toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40), [id, title]);
  const day = new Date().toISOString().slice(0, 10);
  const body = (isExpanded) => (typeof children === 'function' ? children(isExpanded) : children);

  const doPng = () => exportPng(box.current, { title, filename: `luanda-${slug}-${day}.png` });
  const doXlsx = () => exportExcel({ title, columns: table.columns, rows: exportRows ?? table.rows, base, answered, missing, filters, filename: `luanda-${slug}-${day}.xlsx` });
  const btn = 'p-1.5 rounded-lg border bg-white hover:bg-gray-50 disabled:opacity-40 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary';

  const content = (isExpanded) => (
    <>
      {empty ? <ChartEmptyState message={emptyMessage} /> : (
        <>
          <div ref={isExpanded ? undefined : box} role="group" aria-label={title} className={showTable ? 'hidden' : ''}>{body(isExpanded)}</div>
          {table && (
            <div className={showTable || isExpanded ? '' : 'sr-only'}>
              <ChartDataTable caption={title} columns={table.columns} rows={table.rows} onRowClick={onTableRow} />
            </div>
          )}
        </>
      )}
    </>
  );

  return (
    <section className="bg-white rounded-xl border border-gray-200 shadow-sm p-4 space-y-2" aria-label={title}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h4 className="font-semibold text-gray-800 text-sm">{title}</h4>
          {subtitle && <p className="text-xs text-gray-500">{subtitle}</p>}
        </div>
        {!empty && table && (
          <div className="flex gap-1 shrink-0">
            <button type="button" className={btn} aria-pressed={showTable} aria-label={t('luanda.admin.charts.table')} title={t('luanda.admin.charts.table')} onClick={() => setShowTable(!showTable)}><Table2 className="w-4 h-4" /></button>
            <button type="button" className={btn} aria-label={t('luanda.admin.charts.expand')} title={t('luanda.admin.charts.expand')} onClick={() => setExpanded(true)}><Maximize2 className="w-4 h-4" /></button>
            <button type="button" className={btn} aria-label={t('luanda.admin.charts.png')} title={t('luanda.admin.charts.png')} onClick={doPng}><ImageIcon className="w-4 h-4" /></button>
            <button type="button" className={btn} aria-label={t('luanda.admin.charts.excel')} title={t('luanda.admin.charts.excel')} onClick={doXlsx}><Download className="w-4 h-4" /></button>
          </div>
        )}
      </div>
      {base !== undefined && <p className="text-xs text-gray-500">{t('luanda.admin.insights.base', { base, answered, missing })}</p>}
      {small && base > 0 && <StatusBadge tone="warn">{t('luanda.admin.insights.small')}</StatusBadge>}
      {content(false)}
      {note && <p className="text-xs text-gray-400">{note}</p>}
      {expanded && <Dialog title={title} onClose={() => setExpanded(false)}>{content(true)}</Dialog>}
    </section>
  );
}
