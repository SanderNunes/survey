import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import EmptyState from '@/components/admin/EmptyState';
import { THEMES, computeGeography, computeTheme } from '@/surveys/admin/insights/themes';
import MetricCard from './MetricCard';
import Bar from './Bar';

const GROUPS = [
  ['customer', () => THEMES.filter((x) => x.survey === 'luanda_customer')],
  ['retail', () => THEMES.filter((x) => x.survey === 'luanda_retail')],
  ['geography', () => THEMES.filter((x) => x.id === 'geography')],
];

export default function ThemeView({ records, filtersText, onShowIds }) {
  const { t } = useTranslation();
  const [themeId, setThemeId] = useState('profile');
  const theme = THEMES.find((x) => x.id === themeId);
  const metrics = useMemo(() => (theme.id === 'geography' ? [] : computeTheme(theme, records)), [theme, records]);
  const geo = useMemo(() => (theme.id === 'geography' ? computeGeography(records) : []), [theme, records]);
  const pre = 'luanda.admin.insights';

  return (
    <div className="space-y-3">
      <div className="space-y-2">
        {GROUPS.map(([g, list]) => (
          <div key={g} role="group" aria-label={t(`${pre}.groups.${g}`)} className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-semibold uppercase tracking-wider text-gray-400 w-full sm:w-auto sm:mr-1">{t(`${pre}.groups.${g}`)}</span>
            {list().map((x) => (
              <button key={x.id} type="button" aria-pressed={x.id === themeId} onClick={() => setThemeId(x.id)}
                className={`px-3 py-1.5 rounded-full border text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-primary ${x.id === themeId ? 'bg-primary text-white border-primary' : 'bg-white text-gray-700'}`}>
                {t(`${pre}.themes.${x.id}.title`)}
              </button>
            ))}
          </div>
        ))}
      </div>

      <div>
        <h3 className="font-semibold text-gray-800">{t(`${pre}.themes.${theme.id}.title`)}</h3>
        <p className="text-sm text-gray-500">{t(`${pre}.themes.${theme.id}.question`)}</p>
        <p className="text-xs text-gray-400 mt-1">{t(`${pre}.drill`)}</p>
      </div>

      {records.length === 0 && <EmptyState message={t(`${pre}.noData`)} />}

      {theme.id === 'geography' && records.length > 0 && (
        <div className="space-y-3">
          <p className="text-xs text-gray-500">{t(`${pre}.geoNote`)}</p>
          <div className="grid gap-3 md:grid-cols-2">
            {geo.map((g) => {
              const max = Math.max(1, ...g.rows.map((r) => r.count));
              return (
                <section key={g.survey} className="bg-white rounded-xl border border-gray-200 shadow-sm p-4 space-y-1" aria-label={t(`${pre}.groups.${g.survey === 'luanda_customer' ? 'customer' : 'retail'}`)}>
                  <h4 className="font-semibold text-sm text-gray-800">{t(`${pre}.groups.${g.survey === 'luanda_customer' ? 'customer' : 'retail'}`)}</h4>
                  <p className="text-xs text-gray-500">{t(`${pre}.base`, { base: g.base, answered: g.answered, missing: g.base - g.answered })}</p>
                  {g.rows.map((r) => (
                    <Bar key={r.code} label={r.count === 0 ? `${r.label} (${t(`${pre}.noInterviews`)})` : r.label} count={r.count} pct={Math.round((r.count / max) * 100)}
                      tone={r.count === 0 ? 'bg-gray-300' : 'bg-primary'} onClick={r.count ? () => onShowIds(r.ids, r.label) : undefined} />
                  ))}
                </section>
              );
            })}
          </div>
        </div>
      )}

      {theme.id !== 'geography' && records.length > 0 && (
        <div className="grid gap-3 md:grid-cols-2">
          {metrics.map((m) => <MetricCard key={m.id} metric={m} filtersText={filtersText} onShowIds={onShowIds} />)}
        </div>
      )}
    </div>
  );
}
