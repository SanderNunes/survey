import React, { createElement, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import * as XLSX from 'xlsx';
import { ArrowDown, ArrowUp, Download, LayoutGrid, Table2 } from 'lucide-react';
import { describeEnvelope } from '@/surveys/admin/answerLabels';
import { enrich } from '@/surveys/admin/filters';
import { isLateSync } from '@/surveys/admin/syncInfo';
import StatusBadge from '@/components/admin/StatusBadge';
import EmptyState from '@/components/admin/EmptyState';
import { SURVEY_NAME, fmt, outletLabel } from './common';
import PhotoThumb from './PhotoThumb';

const VIEW_KEY = 'luanda.admin.recordsMode';
const readMode = () => { try { return window.localStorage.getItem(VIEW_KEY) === 'gallery' ? 'gallery' : 'table'; } catch { return 'table'; } };

const COLS = [
  ['date', (r) => r.completed_at],
  ['survey', (r) => r.survey_type],
  ['interviewer', (r) => (r.interviewer || r.owner_id || '').toLowerCase()],
  ['municipality', (r) => enrich(r).municipality],
  ['outlet', (r) => (outletLabel(r) ?? '').toLowerCase()],
  ['duration', (r) => (Date.parse(r.completed_at) - Date.parse(r.started_at)) || 0],
  ['flags', (r, flags) => flags.get(r.survey_id)?.length ?? 0],
];
const preview = (r) => describeEnvelope(r.envelope).filter((a) => a.answer).slice(0, 3).map((a) => `${a.answer}`).join(' · ');
const dur = (r) => { const s = Math.round((Date.parse(r.completed_at) - Date.parse(r.started_at)) / 1000); return Number.isFinite(s) ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : '–'; };

export default function RecordsView({ records, flags, onOpen, onClear, index, api }) {
  const { t } = useTranslation();
  const [sort, setSort] = useState({ col: 'date', dir: 'desc' });
  const [size, setSize] = useState(25);
  const [page, setPage] = useState(1);
  const [mode, setModeState] = useState(readMode);
  const setMode = (m) => { setModeState(m); try { window.localStorage.setItem(VIEW_KEY, m); } catch { /* preference only */ } };
  const entryOf = (r) => (r.survey_type === 'luanda_retail' && index ? index[r.survey_id] ?? null : null);

  const sorted = useMemo(() => {
    const get = COLS.find(([c]) => c === sort.col)[1];
    const m = sort.dir === 'asc' ? 1 : -1;
    return [...records].sort((a, b) => {
      const x = get(a, flags); const y = get(b, flags);
      return (x < y ? -1 : x > y ? 1 : 0) * m;
    });
  }, [records, flags, sort]);
  const pages = Math.max(1, Math.ceil(sorted.length / size));
  const cur = Math.min(page, pages);
  const rows = sorted.slice((cur - 1) * size, cur * size);

  const exportExcel = () => {
    const data = sorted.map((r) => ({
      SurveyId: r.survey_id, Tipo: SURVEY_NAME[r.survey_type] ?? r.survey_type, Entrevistador: r.interviewer || r.owner_id,
      Inicio: r.started_at, Fim: r.completed_at, Sinalizacoes: (flags.get(r.survey_id) ?? []).map((f) => f.message).join('; '),
      ...Object.fromEntries(describeEnvelope(r.envelope).map((a) => [`${a.number ?? ''} ${a.question}`.trim(), a.answer])),
    }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data), 'Luanda');
    XLSX.writeFile(wb, `luanda-${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm text-gray-600">{t('luanda.admin.count', { count: sorted.length })}</span>
        <div role="group" aria-label={t('luanda.admin.gallery.viewMode')} className="ml-auto inline-flex rounded-lg border bg-white p-0.5">
          {[['table', Table2, 'viewTable'], ['gallery', LayoutGrid, 'viewGallery']].map(([m, icon, label]) => (
            <button key={m} type="button" onClick={() => setMode(m)} aria-pressed={mode === m}
              className={`flex items-center gap-1 px-2.5 py-1.5 text-sm rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-primary ${mode === m ? 'bg-primary text-white' : 'text-gray-600 hover:bg-gray-50'}`}>
              {createElement(icon, { className: 'w-4 h-4', 'aria-hidden': true })}{t(`luanda.admin.gallery.${label}`)}
            </button>
          ))}
        </div>
        <button type="button" onClick={exportExcel} disabled={sorted.length === 0} className="flex items-center gap-1 px-3 py-2 rounded-lg border bg-white text-sm disabled:opacity-50">
          <Download className="w-4 h-4" />{t('luanda.admin.exportFiltered')}
        </button>
      </div>
      {mode === 'gallery' && (
        <ul className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3" aria-label={t('luanda.admin.views.records')}>
          {rows.map((r) => {
            const fl = flags.get(r.survey_id) ?? [];
            return (
              <li key={r.survey_id}>
                <button type="button" onClick={() => onOpen(r, sorted)} className="w-full text-left bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                  <PhotoThumb api={api} entry={entryOf(r)} className="aspect-[4/3] w-full" />
                  <span className="block p-3 space-y-1">
                    <span className="flex items-center justify-between gap-2">
                      <StatusBadge tone={r.survey_type === 'luanda_retail' ? 'warn' : 'info'}>{outletLabel(r) ?? SURVEY_NAME[r.survey_type] ?? r.survey_type}</StatusBadge>
                      {fl.length > 0 && <StatusBadge tone="warn" title={fl.map((f) => f.message).join(' · ')}>{t('luanda.admin.flagCount', { count: fl.length })}</StatusBadge>}
                    </span>
                    <span className="block text-sm font-medium text-gray-800 truncate">{enrich(r).municipality}</span>
                    <span className="block text-xs text-gray-500 truncate">{r.interviewer || r.owner_id}</span>
                    <span className="block text-xs text-gray-400">{fmt(r.completed_at)}</span>
                  </span>
                </button>
              </li>
            );
          })}
          {rows.length === 0 && <li className="col-span-full"><EmptyState message={t('luanda.admin.empty')} action={t('luanda.admin.clear')} onAction={onClear} /></li>}
        </ul>
      )}
      <ul className={`${mode === 'gallery' ? 'hidden' : 'sm:hidden'} space-y-2`} aria-label={t('luanda.admin.views.records')}>
        {rows.map((r) => {
          const fl = flags.get(r.survey_id) ?? [];
          return (
            <li key={r.survey_id}>
              <button type="button" onClick={() => onOpen(r, sorted)} className="w-full text-left bg-white rounded-xl border border-gray-200 shadow-sm p-3 flex gap-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                {entryOf(r) && <PhotoThumb api={api} entry={entryOf(r)} className="h-16 w-16 shrink-0 rounded-lg" />}
                <span className="block min-w-0 flex-1">
                <span className="flex items-center justify-between gap-2">
                  <StatusBadge tone={r.survey_type === 'luanda_retail' ? 'warn' : 'info'}>{SURVEY_NAME[r.survey_type] ?? r.survey_type}</StatusBadge>
                  <span className="text-xs text-gray-500">{fmt(r.completed_at)}</span>
                </span>
                <span className="block text-sm font-medium text-gray-800 mt-1">{r.interviewer || r.owner_id} · {enrich(r).municipality}</span>
                <span className="block text-xs text-gray-500 truncate">{preview(r)}</span>
                <span className="flex flex-wrap gap-1 mt-1">
                  {fl.length > 0 && <StatusBadge tone="warn">{t('luanda.admin.flagCount', { count: fl.length })}</StatusBadge>}
                  {isLateSync(r) && <StatusBadge tone="neutral" title={t('luanda.admin.lateSyncHint')}>{t('luanda.admin.lateSync')}</StatusBadge>}
                </span>
                </span>
              </button>
            </li>
          );
        })}
        {rows.length === 0 && <li><EmptyState message={t('luanda.admin.empty')} action={t('luanda.admin.clear')} onAction={onClear} /></li>}
      </ul>
      <div className={`${mode === 'gallery' ? 'hidden' : 'hidden sm:block'} bg-white rounded-xl shadow overflow-x-auto max-h-[70vh]`}>
        <table className="w-full text-sm">
          <thead className="sticky top-0 bg-white shadow-[0_1px_0_#e5e7eb]">
            <tr className="text-left text-gray-500">
              {COLS.map(([c]) => (
                <th key={c} scope="col" className="p-2">
                  <button type="button" className="flex items-center gap-1 font-medium" onClick={() => setSort((s) => ({ col: c, dir: s.col === c && s.dir === 'desc' ? 'asc' : 'desc' }))}>
                    {t(`luanda.admin.col.${c}`)}
                    {sort.col === c && (sort.dir === 'asc' ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />)}
                  </button>
                </th>
              ))}
              <th scope="col" className="p-2">{t('luanda.admin.col.preview')}</th>
              <th scope="col" className="p-2">{t('luanda.admin.gallery.colPhoto')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const fl = flags.get(r.survey_id) ?? [];
              return (
                <tr key={r.survey_id} tabIndex={0} onClick={() => onOpen(r, sorted)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen(r, sorted); } }} className="border-t border-gray-100 cursor-pointer hover:bg-blue-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary">
                  <td className="p-2 whitespace-nowrap">{fmt(r.completed_at)}</td>
                  <td className="p-2"><span className={`rounded-full px-2 py-0.5 text-xs ${r.survey_type === 'luanda_retail' ? 'bg-amber-100 text-amber-800' : 'bg-blue-100 text-blue-800'}`}>{SURVEY_NAME[r.survey_type] ?? r.survey_type}</span></td>
                  <td className="p-2">{r.interviewer || r.owner_id}</td>
                  <td className="p-2">{enrich(r).municipality}</td>
                  <td className="p-2">{outletLabel(r) ?? '–'}</td>
                  <td className="p-2 whitespace-nowrap">{dur(r)}</td>
                  <td className="p-2 whitespace-nowrap">{fl.length > 0 && <StatusBadge tone="warn" title={fl.map((f) => f.message).join(' · ')}>{fl.length}</StatusBadge>}{isLateSync(r) && <span className="ml-1"><StatusBadge tone="neutral" title={t('luanda.admin.lateSyncHint')}>{t('luanda.admin.lateSync')}</StatusBadge></span>}</td>
                  <td className="p-2 text-gray-500 max-w-[260px] truncate">{preview(r)}</td>
                  <td className="p-1">{entryOf(r) ? <PhotoThumb api={api} entry={entryOf(r)} className="h-10 w-10 rounded" /> : null}</td>
                </tr>
              );
            })}
            {rows.length === 0 && (
              <tr><td colSpan={9} className="p-6 text-center text-gray-500">
                {t('luanda.admin.empty')} <button type="button" onClick={onClear} className="text-primary hover:underline ml-1">{t('luanda.admin.clear')}</button>
              </td></tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="flex items-center justify-between text-sm text-gray-600">
        <select value={size} onChange={(e) => { setSize(Number(e.target.value)); setPage(1); }} className="border border-gray-300 rounded-lg px-2 py-1" aria-label={t('luanda.admin.pageSize')}>
          {[25, 50, 100].map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
        <span className="flex items-center gap-2">
          <button type="button" disabled={cur <= 1} onClick={() => setPage(cur - 1)} className="px-3 py-1 rounded border disabled:opacity-40">‹</button>
          {cur} / {pages}
          <button type="button" disabled={cur >= pages} onClick={() => setPage(cur + 1)} className="px-3 py-1 rounded border disabled:opacity-40">›</button>
        </span>
      </div>
    </div>
  );
}
