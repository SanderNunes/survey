import React, { useCallback, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Trash2 } from 'lucide-react';
import { useDialogFocus } from '@/components/admin/useDialogFocus';
import StatusBadge from '@/components/admin/StatusBadge';
import { enrich } from '@/surveys/admin/filters';
import { errorReason, planShortDelete, recycleAll } from '@/surveys/admin/deleteShort';
import { SURVEY_NAME, dur, fmt } from './common';
import { downloadWorkbook, stamp } from './download';
import { recordSheet } from './recordSheet';

const TONE = { waiting: 'neutral', deleting: 'info', deleted: 'ok', failed: 'danger' };

function DeleteDialog({ run, onClose, onConfirm }) {
  const { t } = useTranslation();
  const { targets, phase, status, backupFailed } = run;
  // Esc must do nothing while deleting; the ref keeps one stable handler for the focus hook.
  const running = useRef(false);
  running.current = phase === 'running';
  const escape = useCallback(() => { if (!running.current) onClose(); }, [onClose]);
  const ref = useDialogFocus(escape);
  const total = targets.length;
  const retail = targets.filter((r) => r.survey_type === 'luanda_retail').length;
  const states = Object.values(status).map((s) => s.state);
  const deleted = states.filter((s) => s === 'deleted').length;
  const failed = states.filter((s) => s === 'failed').length;
  const done = deleted + failed;

  return (
    <div ref={ref} role="dialog" aria-modal="true" aria-labelledby="delete-short-title"
      className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-xl max-w-lg w-full max-h-full flex flex-col p-5 gap-3">
        <h2 id="delete-short-title" className="text-base font-semibold text-gray-800">{t('luanda.admin.deleteShort.title', { total })}</h2>
        {phase === 'confirm' && <p className="text-sm text-gray-600">{t('luanda.admin.deleteShort.body', { customer: total - retail, retail })}</p>}
        {phase !== 'confirm' && !backupFailed && (
          <div className="space-y-1">
            <div role="progressbar" aria-label={t('luanda.admin.deleteShort.progress', { done, total })} aria-valuemin={0} aria-valuemax={total} aria-valuenow={done}
              className="h-2 rounded-full bg-gray-200 overflow-hidden">
              <div className="h-full bg-red-600 transition-all" style={{ width: `${total ? (done / total) * 100 : 0}%` }} />
            </div>
            <p role="status" className="text-sm text-gray-600">
              {phase === 'done' ? t('luanda.admin.deleteShort.result', { deleted, failed }) : t('luanda.admin.deleteShort.progress', { done, total })}
            </p>
          </div>
        )}
        {backupFailed && <p role="alert" className="text-sm text-red-700">{t('luanda.admin.deleteShort.backupFailed')}</p>}
        <ul tabIndex={0} aria-label={t('luanda.admin.deleteShort.list')} className="min-h-0 max-h-[50vh] overflow-y-auto divide-y divide-gray-100 border rounded-lg">
          {targets.map((r) => {
            const s = status[r.survey_id];
            const reason = s?.error ? errorReason(s.error) : null;
            return (
              <li key={r.survey_id} className="p-2 text-sm">
                <div className="flex items-start justify-between gap-2">
                  <span className="min-w-0">
                    <span className="block font-medium text-gray-800 truncate">{r.interviewer || r.owner_id} · {enrich(r).municipality}</span>
                    <span className="block text-xs text-gray-500">{SURVEY_NAME[r.survey_type] ?? r.survey_type} · {fmt(r.completed_at)} · {dur(r)}</span>
                  </span>
                  {phase !== 'confirm' && !backupFailed && (
                    <StatusBadge tone={TONE[s?.state ?? 'waiting']}>{t(`luanda.admin.deleteShort.status.${s?.state ?? 'waiting'}`)}</StatusBadge>
                  )}
                </div>
                {reason && <p className="mt-1 text-xs text-red-700 break-words">{reason.text ?? t(`luanda.admin.deleteShort.reason.${reason.key}`)}</p>}
              </li>
            );
          })}
        </ul>
        <div className="flex justify-end gap-2">
          {phase === 'done' ? (
            <button type="button" onClick={onClose} className="px-3 py-2 rounded-lg border bg-white text-sm">{t('luanda.admin.deleteShort.close')}</button>
          ) : (
            <>
              <button type="button" data-autofocus onClick={onClose} disabled={phase === 'running'} className="px-3 py-2 rounded-lg border bg-white text-sm disabled:opacity-50">{t('luanda.admin.deleteShort.cancel')}</button>
              <button type="button" onClick={onConfirm} disabled={phase === 'running'} className="px-3 py-2 rounded-lg bg-red-600 text-white text-sm disabled:opacity-50">
                {phase === 'running' ? t('luanda.admin.deleteShort.busy') : t('luanda.admin.deleteShort.confirm')}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/** Deletes every loaded interview under 3 minutes, whatever the filters show. */
export default function DeleteShortButton({ data, flags, api, onDone }) {
  const { t } = useTranslation();
  // A copy taken when the dialog opens, so the reload afterwards does not empty the list.
  const [run, setRun] = useState(null);
  const { targets, skipped } = useMemo(() => planShortDelete(data), [data]);
  const close = useCallback(() => setRun(null), []);
  const open = () => setRun({ targets, index: data.index, phase: 'confirm', status: {} });

  const confirm = async () => {
    const { targets: chosen, index } = run;
    const patch = (p) => setRun((cur) => cur && { ...cur, ...p });
    patch({ phase: 'running' });
    // The backup comes first: if it cannot be built, nothing is deleted.
    try {
      downloadWorkbook([recordSheet(chosen, flags)], `luanda-deleted-${stamp()}.xlsx`);
    } catch {
      patch({ phase: 'done', backupFailed: true });
      return;
    }
    await recycleAll(api, chosen, index, (id, state, error) => setRun((cur) => cur && { ...cur, status: { ...cur.status, [id]: { state, error } } }));
    patch({ phase: 'done' });
    await onDone();
  };

  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      {skipped.length > 0 && <span className="text-sm text-gray-600">{t('luanda.admin.deleteShort.skipped', { total: skipped.length })}</span>}
      <button type="button" onClick={open} disabled={targets.length === 0}
        className="flex items-center gap-1 px-3 py-2 rounded-lg border border-red-300 bg-white text-red-700 text-sm disabled:opacity-50">
        <Trash2 className="w-4 h-4" aria-hidden="true" />
        {t('luanda.admin.deleteShort.button', { total: targets.length })}
      </button>
      {run && <DeleteDialog run={run} onClose={close} onConfirm={confirm} />}
    </div>
  );
}
