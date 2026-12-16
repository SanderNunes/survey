import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Filter, Search, X } from 'lucide-react';
import { EMPTY_FILTERS, activeFilterCount, presetRange } from '@/surveys/admin/filters';
import { SURVEY_NAME } from './common';

const PRESETS = ['all', 'today', '7d', '30d', 'custom'];

export default function FilterBar({ filters, setFilters, facets, count, total, idFilter, clearIdFilter }) {
  const { t } = useTranslation();
  // Collapsed by default on phones (below the `sm` breakpoint), open on larger screens.
  const [open, setOpen] = useState(() => (typeof window === 'undefined' || typeof window.matchMedia !== 'function' ? true : window.matchMedia('(min-width: 640px)').matches));
  const set = (patch) => setFilters({ ...filters, ...patch });
  const n = activeFilterCount(filters) + (idFilter ? 1 : 0);
  const chip = 'px-3 py-1.5 rounded-full border text-sm';
  const on = 'bg-primary text-white border-primary';

  return (
    <div className="bg-white rounded-xl shadow p-3 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <button type="button" onClick={() => setOpen(!open)} className="flex items-center gap-2 text-sm font-medium text-gray-700" aria-expanded={open} aria-controls="luanda-filters">
          <Filter className="w-4 h-4" />{t('luanda.admin.filters')}{n > 0 && <span className="rounded-full bg-primary text-white text-xs px-2">{n}</span>}
        </button>
        <span className="text-sm text-gray-600">{t('luanda.admin.showing', { count, total })}</span>
        {n > 0 && (
          <button type="button" onClick={() => { setFilters({ ...EMPTY_FILTERS }); clearIdFilter?.(); }} className="text-sm text-primary hover:underline flex items-center gap-1">
            <X className="w-3.5 h-3.5" />{t('luanda.admin.clear')}
          </button>
        )}
      </div>
      {idFilter && (
        <p className="text-sm bg-blue-50 border border-blue-200 rounded-lg px-3 py-1.5 flex items-center justify-between gap-2">
          <span>{idFilter.label}</span>
          <button type="button" onClick={clearIdFilter} aria-label={t('luanda.admin.clear')}><X className="w-4 h-4" /></button>
        </p>
      )}
      {open && (
        <div id="luanda-filters" className="space-y-3">
          <div className="flex flex-wrap gap-2">
            {[['', t('luanda.quality.all')], ['luanda_customer', SURVEY_NAME.luanda_customer], ['luanda_retail', SURVEY_NAME.luanda_retail]].map(([v, l]) => (
              <button key={v} type="button" onClick={() => set({ survey: v })} className={`${chip} ${filters.survey === v ? on : 'bg-white'}`}>{l}</button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            {PRESETS.map((p) => (
              <button key={p} type="button" className={`${chip} ${filters.preset === p ? on : 'bg-white'}`}
                onClick={() => set({ preset: p, ...(p === 'custom' ? {} : presetRange(p)) })}>
                {t(`luanda.admin.preset.${p}`)}
              </button>
            ))}
            {filters.preset === 'custom' && (
              <>
                <input type="date" value={filters.from ?? ''} onChange={(e) => set({ from: e.target.value || null })} className="border border-gray-300 rounded-lg px-2 py-1 text-sm" aria-label={t('luanda.admin.from')} />
                <input type="date" value={filters.to ?? ''} onChange={(e) => set({ to: e.target.value || null })} className="border border-gray-300 rounded-lg px-2 py-1 text-sm" aria-label={t('luanda.admin.to')} />
              </>
            )}
          </div>
          <div className="grid sm:grid-cols-3 gap-2">
            <select value={filters.municipality} onChange={(e) => set({ municipality: e.target.value })} className="border border-gray-300 rounded-lg px-3 py-2 text-sm" aria-label={t('luanda.admin.col.municipality')}>
              <option value="">{t('luanda.admin.allMunicipalities')}</option>
              {facets.municipalities.map((m) => <option key={m.key} value={m.key}>{m.label} ({m.count})</option>)}
            </select>
            <select value={filters.interviewer} onChange={(e) => set({ interviewer: e.target.value })} className="border border-gray-300 rounded-lg px-3 py-2 text-sm" aria-label={t('luanda.quality.interviewer')}>
              <option value="">{t('luanda.admin.allInterviewers')}</option>
              {facets.interviewers.map((m) => <option key={m.key} value={m.key}>{m.label} ({m.count})</option>)}
            </select>
            <label className="flex items-center gap-2 text-sm px-1">
              <input type="checkbox" checked={filters.flaggedOnly} onChange={(e) => set({ flaggedOnly: e.target.checked })} />{t('luanda.admin.flaggedOnly')}
            </label>
          </div>
          <label className="relative block">
            <Search className="w-4 h-4 absolute left-3 top-3 text-gray-400" aria-hidden="true" />
            <input value={filters.text} onChange={(e) => set({ text: e.target.value })} placeholder={t('luanda.admin.searchAnswers')}
              className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-sm" />
          </label>
        </div>
      )}
    </div>
  );
}
