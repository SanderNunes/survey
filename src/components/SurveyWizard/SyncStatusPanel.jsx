import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Download, RefreshCw } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { LUANDA_SYNC_ENABLED } from '@/surveys/flags';
import { getAttachmentStore, getQueueStore } from '@/surveys/storage/luandaRuntime';
import { SYNC_CHANGED, SYNC_NOW, SYNC_STATE } from '@/surveys/sync/events';
import { buildPendingExport } from '@/surveys/sync/exportPending';
import { deriveOverallStatus } from '@/surveys/sync/status';

const TONE = {
  synced: 'text-green-700', saved_on_device: 'text-gray-700', syncing: 'text-blue-700',
  attachments_pending: 'text-amber-700', sync_pending: 'text-amber-700',
  retry_pending: 'text-amber-700', action_required: 'text-red-700', conflict: 'text-red-700',
};

/** Pure view, exported for tests. */
export function SyncStatusView({ rows, others, enabled, onSyncNow, onExport, run = {} }) {
  const { t } = useTranslation();
  return (
    <div className="bg-white rounded-xl shadow-md p-4 space-y-3 text-left">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-semibold text-gray-800">{t('luanda.sync.title')}</h3>
        {enabled && (
          <button type="button" onClick={onSyncNow} disabled={run.syncing} className="flex items-center text-sm text-primary hover:underline disabled:opacity-60">
            <RefreshCw className={`w-4 h-4 mr-1 ${run.syncing ? 'animate-spin' : ''}`} />
            {run.syncing ? t('luanda.sync.running') : t('luanda.sync.syncNow')}
          </button>
        )}
      </div>
      {enabled && run.notice === 'offline' && <p role="status" className="text-sm text-amber-700">{t('luanda.sync.offline')}</p>}
      {enabled && run.notice === 'noRunner' && <p role="status" className="text-sm text-amber-700">{t('luanda.sync.noRunner')}</p>}
      {enabled && run.notice === 'idle' && run.lastRunAt && (
        <p role="status" className="text-xs text-gray-500">{t('luanda.sync.lastRun', { time: new Date(run.lastRunAt).toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' }) })}</p>
      )}
      {!enabled && <p className="text-sm text-gray-600">{t('luanda.sync.disabled')}</p>}
      {rows.length === 0
        ? <p className="text-sm text-gray-500">{t('luanda.sync.empty')}</p>
        : (
          <ul className="divide-y divide-gray-100">
            {rows.map((r) => (
              <li key={r.survey_id} className="py-2 flex items-center justify-between gap-3 text-sm">
                <span className="text-gray-700">
                  {t(`luanda.sync.type.${r.survey_type}`)} · {new Date(r.completed_at).toLocaleString('pt-PT')}
                </span>
                <span className={`font-medium ${TONE[r.overall]}`}>{t(`luanda.sync.status.${r.overall}`)}</span>
              </li>
            ))}
          </ul>
        )}
      {others > 0 && <p className="text-sm text-amber-700">{t('luanda.done.otherUsers', { count: others })}</p>}
      {rows.some((r) => r.status === 'open') && (
        <button type="button" onClick={onExport} className="flex items-center text-sm text-gray-700 hover:underline">
          <Download className="w-4 h-4 mr-1" />{t('luanda.sync.export')}
        </button>
      )}
    </div>
  );
}

/** The signed-in owner's queue. Own records only; other accounts are a count. */
export default function SyncStatusPanel({ owner }) {
  const { t } = useTranslation();
  const [state, setState] = useState({ rows: [], others: 0 });
  const [run, setRun] = useState({ syncing: false, notice: null, lastRunAt: null });
  const waiting = useRef(null);

  useEffect(() => {
    const onState = (e) => {
      clearTimeout(waiting.current);
      const { state: s, at } = e.detail || {};
      setRun((r) => (s === 'running' ? { ...r, syncing: true, notice: null }
        : s === 'offline' ? { ...r, syncing: false, notice: 'offline' }
        : { syncing: false, notice: 'idle', lastRunAt: at }));
    };
    window.addEventListener(SYNC_STATE, onState);
    return () => { window.removeEventListener(SYNC_STATE, onState); clearTimeout(waiting.current); };
  }, []);

  const syncNow = () => {
    // If nothing answers, say so: a lost click must never be silent.
    clearTimeout(waiting.current);
    waiting.current = setTimeout(() => setRun((r) => ({ ...r, notice: 'noRunner' })), 1500);
    window.dispatchEvent(new Event(SYNC_NOW));
  };

  const refresh = useCallback(async () => {
    if (!owner) return;
    const queue = getQueueStore();
    const [list, others] = await Promise.all([queue.list(owner), queue.countOtherOwners(owner)]);
    const now = Date.now();
    setState({ rows: list.map((r) => ({ ...r, overall: deriveOverallStatus(r, now) })).reverse(), others });
  }, [owner]);

  useEffect(() => {
    refresh().catch(() => {});
    window.addEventListener(SYNC_CHANGED, refresh);
    return () => window.removeEventListener(SYNC_CHANGED, refresh);
  }, [refresh]);

  const onExport = async () => {
    if (!window.confirm(t('luanda.sync.exportWarning'))) return;
    const data = await buildPendingExport({ owner, queue: getQueueStore(), attachments: getAttachmentStore() });
    const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `luanda-pendentes-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <SyncStatusView
      rows={state.rows}
      others={state.others}
      enabled={LUANDA_SYNC_ENABLED}
      onSyncNow={syncNow}
      run={run}
      onExport={onExport}
    />
  );
}
