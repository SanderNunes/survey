import React, { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RefreshCw } from 'lucide-react';
import { useSharePoint } from '@/hooks/useSharePoint';
import { useSurveyOwner } from '@/hooks/useSurveyOwner';
import { createLuandaAdminApi } from '@/surveys/admin/luandaAdminApi';
import { EMPTY_FILTERS, applyFilters, describeFilters, facets as makeFacets } from '@/surveys/admin/filters';
import { loadFilters, saveFilters } from '@/surveys/admin/filterStore';
import { computeFlags } from '@/surveys/quality/indicators';
import QualityDashboard from '@/pages/surveys/luanda/QualityDashboard';
import PageSkeleton from '@/components/admin/PageSkeleton';
import ErrorBoundary from '@/components/ErrorBoundary';
import ErrorState from '@/components/admin/ErrorState';
import FilterBar from './luanda/FilterBar';
import SummaryView from './luanda/SummaryView';
import RecordsView from './luanda/RecordsView';
import AnalysisView from './luanda/AnalysisView';
import FieldTeamView from './luanda/FieldTeamView';
import RecordDetail from './luanda/RecordDetail';
import DeleteShortButton from './luanda/DeleteShortButton';
import CampaignControl from './luanda/CampaignControl';
import { photoLoader } from './luanda/usePhoto';

// Leaflet is loaded only when the map view is opened.
const MapView = lazy(() => import('./luanda/map/SurveyMap'));

const VIEWS = ['summary', 'records', 'map', 'analysis', 'quality', 'team', 'campaigns'];

/** Admin view of the Luanda surveys. Reads live from SharePoint with the admin's own token. */
export default function LuandaTab({ api: apiProp, view: viewProp, onViewChange }) {
  const { t } = useTranslation();
  const { sp } = useSharePoint();
  const owner = useSurveyOwner();
  const scope = owner ? `${owner.tenantId}:${owner.ownerId}` : null;
  const api = useMemo(() => apiProp ?? createLuandaAdminApi(sp), [apiProp, sp]);
  const [localView, setLocalView] = useState('summary');
  const view = viewProp ?? localView;
  const setView = onViewChange ?? setLocalView;
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [filters, setFiltersState] = useState({ ...EMPTY_FILTERS });
  const [idFilter, setIdFilter] = useState(null); // { ids:Set, label }
  const [detail, setDetail] = useState(null); // { id, list: [records] }

  // Photos live only in memory while the admin looks at them.
  useEffect(() => () => photoLoader.clear(), []);

  // Filter preferences belong to the signed-in account; free-text search is never stored.
  useEffect(() => { if (scope) setFiltersState({ ...EMPTY_FILTERS, ...loadFilters(scope) }); }, [scope]);
  const setFilters = useCallback((f) => { setFiltersState(f); if (scope) saveFilters(scope, f); }, [scope]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try { setData(await api.loadSurveys()); } catch { setError(t('luanda.admin.loadError')); } finally { setLoading(false); }
  }, [api, t]);
  useEffect(() => { if (sp || apiProp) load(); }, [sp, apiProp, load]);

  const all = useMemo(() => data?.records ?? [], [data]);
  // Quality flags are computed on the COMPLETE loaded dataset, then only displayed through filters.
  const flags = useMemo(() => computeFlags(all), [all]);
  const facets = useMemo(() => makeFacets(all), [all]);
  const filtered = useMemo(() => {
    const r = applyFilters(all, filters, { flags });
    return idFilter ? r.filter((x) => idFilter.ids.has(x.survey_id)) : r;
  }, [all, filters, flags, idFilter]);
  const scoped = useMemo(() => ({ ...(data ?? { unreadable: [], conflicts: [] }), records: filtered }), [data, filtered]);

  const filtersText = useMemo(() => describeFilters(filters, idFilter ? 'filtro por selecção activo' : ''), [filters, idFilter]);
  const clearAll = () => { setFilters({ ...EMPTY_FILTERS }); setIdFilter(null); };
  const pick = (patch) => { setFilters({ ...filters, ...patch }); setView('records'); };
  const showIds = (ids, label) => { setIdFilter({ ids: new Set(ids), label }); setView('records'); };
  const open = (record, list) => setDetail({ id: record.survey_id, list });

  const cur = detail?.list.findIndex((r) => r.survey_id === detail.id) ?? -1;
  const step = (d) => { const n = detail.list[cur + d]; if (n) setDetail({ ...detail, id: n.survey_id }); };
  const dataView = view !== 'campaigns';
  const failed = data?.failed ?? [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <nav aria-label={t('luanda.admin.sections')} className="max-w-full overflow-x-auto">
          <ul className="inline-flex items-center gap-1 bg-gray-100 rounded-xl p-1 list-none m-0">
            {VIEWS.map((v) => (
              <li key={v} className="shrink-0">
                <button type="button" onClick={() => setView(v)} aria-current={view === v ? 'page' : undefined}
                  className={`px-3 sm:px-4 py-2 text-sm font-medium rounded-lg whitespace-nowrap transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-primary ${view === v ? 'bg-white text-gray-800 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}>
                  {t(`luanda.admin.views.${v}`)}
                </button>
              </li>
            ))}
          </ul>
        </nav>
        <button type="button" onClick={load} className="ml-auto p-2 rounded-lg border bg-white hover:bg-gray-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary" aria-label={t('luanda.admin.refresh')}>
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {dataView && error && <ErrorState message={error} retryLabel={t('luanda.admin.retry')} onRetry={load} />}
      {dataView && failed.length > 0 && (
        <ErrorState tone="partial" message={t('luanda.admin.partial', { lists: failed.join(', ') })} retryLabel={t('luanda.admin.retry')} onRetry={load} />
      )}
      {dataView && data?.missing.length > 0 && (
        <ErrorState tone="partial" message={data.missing.map((l) => t('luanda.admin.listMissing', { list: l })).join(' ')} />
      )}
      {dataView && loading && !data && <PageSkeleton label={t('luanda.wizard.loading')} />}

      {data && dataView && (
        <FilterBar filters={filters} setFilters={setFilters} facets={facets} count={filtered.length} total={all.length}
          idFilter={idFilter} clearIdFilter={() => setIdFilter(null)} />
      )}

      {data && view === 'summary' && <SummaryView records={filtered} flags={flags} data={data} onPick={pick} onShowIds={showIds} filtersText={filtersText} />}
      {import.meta.env.DEV && data && view === 'records' && <DeleteShortButton data={data} flags={flags} api={api} onDone={load} />}
      {data && view === 'records' && <RecordsView records={filtered} flags={flags} onOpen={open} onClear={clearAll} index={data.index} api={api} />}
      {data && view === 'map' && (
        <ErrorBoundary fallback={<ErrorState message={t('luanda.admin.mapView.mapError')} />}>
          <Suspense fallback={<PageSkeleton label={t('luanda.admin.mapView.loadingMap')} />}>
            <MapView records={filtered} index={data.index} api={api} onClearShared={clearAll}
              onOpen={(rec) => open(rec, filtered.filter((r) => r.survey_type === 'luanda_retail'))} />
          </Suspense>
        </ErrorBoundary>
      )}
      {data && view === 'analysis' && <AnalysisView records={filtered} onShowIds={showIds} filtersText={filtersText} />}
      {data && view === 'quality' && <QualityDashboard data={scoped} flags={flags} sourceName="SharePoint" onShowIds={showIds} filtersText={filtersText} />}
      {data && view === 'team' && <FieldTeamView records={filtered} flags={flags} onPick={pick} onShowIds={showIds} filtersText={filtersText} />}
      {view === 'campaigns' && <CampaignControl api={api} />}

      {detail && cur >= 0 && (
        <RecordDetail
          record={detail.list[cur]} flags={flags.get(detail.id) ?? []} index={data?.index?.[detail.id]} api={api}
          allRecords={all} onOpenRelated={(id) => setDetail({ id, list: all })}
          position={`${cur + 1} / ${detail.list.length}`}
          onPrev={cur > 0 ? () => step(-1) : null} onNext={cur < detail.list.length - 1 ? () => step(1) : null}
          onClose={() => setDetail(null)}
        />
      )}
    </div>
  );
}
