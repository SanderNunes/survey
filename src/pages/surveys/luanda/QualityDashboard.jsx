import React, { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { FLAG_CODES, computeFlags, quotaBalance, summarizeByInterviewer } from '@/surveys/quality/indicators';
import { flaggedToWorkbookBytes } from '@/surveys/quality/importExport';
import QualityCharts from './QualityCharts';
import { flagLabel, flagLine } from '@/pages/admin/luanda/flagText';

/**
 * Quality dashboard over already-normalised records ({records, unreadable,
 * conflicts}). Shared by the file-import page and the admin panel. Flags are
 * prompts for a person to look, never automatic rejections.
 */
export default function QualityDashboard({ data, sourceName, flags: fullFlags, onShowIds, filtersText }) {
  const { t, i18n } = useTranslation();
  const [filter, setFilter] = useState('');

  const view = useMemo(() => {
    if (!data) return null;
    // Flags come from the COMPLETE dataset when the caller supplies them, so that a display
    // filter can never hide a duplicate, impossible trip or per-hour excess. Counts and lists
    // below only cover the records being displayed.
    const flags = fullFlags ?? computeFlags(data.records);
    const counts = Object.fromEntries(FLAG_CODES.map((c) => [c, 0]));
    for (const r of data.records) for (const f of flags.get(r.survey_id) ?? []) counts[f.code] += 1;
    const flagged = data.records.filter((r) => (flags.get(r.survey_id) ?? []).length > 0);
    return {
      flags, counts, flagged,
      interviewers: summarizeByInterviewer(data.records, flags),
      quotas: quotaBalance(data.records),
    };
  }, [data, fullFlags]);

  const shown = view?.flagged.filter((r) => !filter || (view.flags.get(r.survey_id) ?? []).some((f) => f.code === filter)) ?? [];

  const exportFlagged = () => {
    const rows = shown.map((r) => ({
      SurveyId: r.survey_id, Tipo: r.survey_type, Entrevistador: r.interviewer || r.owner_id,
      Inicio: r.started_at, Fim: r.completed_at,
      Sinalizacoes: (view.flags.get(r.survey_id) ?? []).map((f) => `${f.message}${f.detail ? ` (${f.detail})` : ''}`).join('; '),
      Relacionados: (view.flags.get(r.survey_id) ?? []).flatMap((f) => f.related ?? []).join(', '),
    }));
    const url = URL.createObjectURL(new Blob([flaggedToWorkbookBytes(rows)], { type: 'application/octet-stream' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `luanda-sinalizados-${new Date().toISOString().slice(0, 10)}.xlsx`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <>
        {view && (
          <>
            <p className="text-sm text-gray-700">
              {t('luanda.quality.loaded', { file: sourceName, count: data.records.length, flagged: view.flagged.length })}
            </p>

            {(data.unreadable.length > 0 || data.conflicts.length > 0) && (
              <div className="bg-amber-50 border border-amber-200 text-amber-800 text-sm rounded-lg p-3 space-y-1">
                {data.unreadable.length > 0 && (
                  <p>{t('luanda.quality.unreadable', { count: data.unreadable.length })}: {data.unreadable.map((u) => `${t('luanda.quality.line')} ${u.line}`).join(', ')}</p>
                )}
                {data.conflicts.length > 0 && (
                  <p>{t('luanda.quality.conflicts', { count: data.conflicts.length })}: {data.conflicts.map((c) => c.survey_id).join(', ')}</p>
                )}
              </div>
            )}

            <QualityCharts records={data.records} flags={view.flags} onShowIds={onShowIds} filtersText={filtersText} />

            <div className="bg-white rounded-xl shadow-md p-4">
              <h2 className="font-semibold mb-2">{t('luanda.quality.flagsTitle')}</h2>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => setFilter('')} className={`px-3 py-1 rounded-full border text-sm ${filter === '' ? 'bg-primary text-white' : 'bg-white'}`}>
                  {t('luanda.quality.all')}
                </button>
                {FLAG_CODES.filter((c) => view.counts[c] > 0).map((c) => (
                  <button key={c} type="button" onClick={() => setFilter(c)} className={`px-3 py-1 rounded-full border text-sm ${filter === c ? 'bg-primary text-white' : 'bg-white'}`}>
                    {flagLabel(t, { code: c })} ({view.counts[c]})
                  </button>
                ))}
              </div>
            </div>

            <div className="bg-white rounded-xl shadow-md p-4 overflow-x-auto">
              <h2 className="font-semibold mb-2">{t('luanda.quality.interviewers')}</h2>
              <table className="w-full text-sm">
                <thead><tr className="text-left text-gray-500">
                  <th className="pr-3">{t('luanda.quality.interviewer')}</th><th className="pr-3">{t('luanda.quality.submitted')}</th>
                  <th className="pr-3">{t('luanda.quality.flagged')}</th><th>{t('luanda.quality.median')}</th>
                </tr></thead>
                <tbody>
                  {view.interviewers.map((r) => (
                    <tr key={r.owner_id} className="border-t border-gray-100">
                      <td className="pr-3 py-1">{r.interviewer}</td><td className="pr-3">{r.submitted}</td>
                      <td className="pr-3">{r.flagged} ({r.flaggedPct}%)</td><td>{r.medianDurationS === null ? '–' : `${Math.round(r.medianDurationS)} s`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="bg-white rounded-xl shadow-md p-4">
              <div className="flex items-center justify-between mb-2">
                <h2 className="font-semibold">{t('luanda.quality.flaggedList', { count: shown.length })}</h2>
                {shown.length > 0 && (
                  <button type="button" onClick={exportFlagged} className="flex items-center text-sm text-primary hover:underline">
                    <Download className="w-4 h-4 mr-1" />{t('luanda.quality.exportFlagged')}
                  </button>
                )}
              </div>
              {shown.length === 0 ? <p className="text-sm text-gray-500">{t('luanda.quality.none')}</p> : (
                <ul className="divide-y divide-gray-100 text-sm">
                  {shown.map((r) => (
                    <li key={r.survey_id} className="py-2">
                      <p className="font-medium text-gray-800">{r.survey_id} · {r.interviewer || r.owner_id} · {new Date(r.completed_at).toLocaleString('pt-PT')}</p>
                      <p className="text-amber-700">{(view.flags.get(r.survey_id) ?? []).map((f) => flagLine(t, f, i18n.language)).join(' · ')}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </>
        )}
    </>
  );
}
