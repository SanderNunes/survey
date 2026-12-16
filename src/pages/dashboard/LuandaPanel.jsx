import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, ClipboardList, Cloud, CloudOff, Database, MapPin, Plus, RefreshCw, Wifi, WifiOff } from 'lucide-react';
import SyncStatusPanel from '@/components/SurveyWizard/SyncStatusPanel';
import LuandaSyncRunner from '@/hooks/LuandaSyncRunner';
import { LUANDA_SYNC_ENABLED } from '@/surveys/flags';
import { useSurveyOwner } from '@/hooks/useSurveyOwner';
import { useLuandaSurveyorStats } from '@/hooks/useLuandaSurveyorStats';
import { SYNC_CHANGED } from '@/surveys/sync/events';
import { StatCard, StatusPill, ProgressRow, formatNumber } from './parts';

export const LUANDA_TABS = [
  { id: 'luanda_customer', to: '/home/survey/customer' },
  { id: 'luanda_retail', to: '/home/survey/retail' },
];

const LOCALE_MAP = { en: 'en-US', pt: 'pt-AO', fr: 'fr-FR' };

function useOnline() {
  const [online, setOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine);
  useEffect(() => {
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    return () => {
      window.removeEventListener('online', up);
      window.removeEventListener('offline', down);
    };
  }, []);
  return online;
}

export default function LuandaPanel({ tab }) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const owner = useSurveyOwner();
  const online = useOnline();
  const { stats, source, loading, error, updatedAt, refresh } = useLuandaSurveyorStats(tab.id, owner, online);

  // Re-read after a sync run finishes (queue shrinks, SharePoint grows).
  useEffect(() => {
    const h = () => refresh();
    window.addEventListener(SYNC_CHANGED, h);
    return () => window.removeEventListener(SYNC_CHANGED, h);
  }, [refresh]);

  const rows = Object.entries(stats.municipalities).sort((a, b) => b[1] - a[1]);
  const max = rows.length ? rows[0][1] : 0;
  const time = updatedAt
    ? updatedAt.toLocaleTimeString(LOCALE_MAP[i18n.language] || 'en-US', { hour: '2-digit', minute: '2-digit' })
    : '';

  return (
    <div className="mx-auto max-w-6xl px-4 py-5 sm:px-6 lg:px-8">
      <div className="mb-5 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="min-w-0">
          <p className="text-sm font-medium text-gray-400">{t('dashboard.greeting')}</p>
          <h1 className="truncate text-2xl font-bold text-primaryDark sm:text-3xl">{owner?.displayName || t('dashboard.surveyor')}</h1>
          <p className="mt-1 text-sm text-gray-500">{t(`dashboard.subtitle.${tab.id}`)}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <StatusPill
            icon={online ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
            className={online ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}
          >
            {online ? t('ui.online') : t('ui.offline')}
          </StatusPill>
          <StatusPill
            icon={source === 'server' ? <Cloud className="h-3.5 w-3.5" /> : <CloudOff className="h-3.5 w-3.5" />}
            className={source === 'server' ? 'bg-blue-50 text-blue-700' : 'bg-gray-100 text-gray-600'}
          >
            {source === 'server' ? t('dashboard.sourceServer') : t('dashboard.sourceLocal')}
          </StatusPill>
          <button
            type="button"
            onClick={refresh}
            disabled={loading}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-500 shadow-sm transition-colors hover:bg-gray-50 disabled:opacity-50"
            title={t('dashboard.refresh')}
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard icon={<ClipboardList className="h-4 w-4" />} label={t('dashboard.total')} value={formatNumber(stats.total)} sub={t(`dashboard.subtitle.${tab.id}`)} />
            <StatCard icon={<Cloud className="h-4 w-4" />} label={t('dashboard.sharePoint')} value={formatNumber(stats.sharePoint)} sub={source === 'server' ? t('dashboard.luandaSynced') : t('dashboard.waitingForData')} />
            <StatCard icon={<Database className="h-4 w-4" />} label={t('dashboard.localUnsynced')} value={formatNumber(stats.localUnsynced)} sub={t('dashboard.localNotInSharePoint')} tone="amber" />
            <StatCard icon={<CheckCircle2 className="h-4 w-4" />} label={t('dashboard.today')} value={formatNumber(stats.today)} sub={time ? t('dashboard.lastUpdated', { time }) : t('dashboard.waitingForData')} tone="green" />
          </div>

          <section className="rounded-lg border border-gray-200 bg-white p-4 shadow-sm sm:p-5">
            <div className="mb-4 flex items-center gap-2">
              <MapPin className="h-4 w-4 text-primary" />
              <h2 className="text-base font-bold text-gray-900">{t('dashboard.byMunicipality')}</h2>
            </div>
            {rows.length === 0 && !loading ? (
              <div className="rounded-lg border border-dashed border-gray-200 bg-gray-50 p-5 text-center">
                <p className="text-sm font-semibold text-gray-700">{t('dashboard.noProgress')}</p>
                <p className="mt-1 text-xs text-gray-500">{t('dashboard.noProgressHint')}</p>
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {rows.map(([name, done]) => <ProgressRow key={name} name={name} done={done} max={max} />)}
              </div>
            )}
            {error && <p className="mt-3 text-xs text-amber-700">{t('dashboard.statsError')}</p>}
          </section>
        </div>

        <aside className="space-y-4">
          <button
            type="button"
            onClick={() => navigate(tab.to)}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-3.5 text-base font-semibold text-white shadow-sm transition-colors hover:bg-primaryDark active:scale-[0.99]"
          >
            <Plus className="h-5 w-5" />
            <span>{t('dashboard.startSurvey')}</span>
          </button>
          {owner && (
            <section aria-label={t('dashboard.syncTitle')} className="space-y-2">
              {LUANDA_SYNC_ENABLED && <LuandaSyncRunner owner={owner} />}
              <SyncStatusPanel owner={owner} />
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}
