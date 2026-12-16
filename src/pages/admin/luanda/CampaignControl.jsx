import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle } from 'lucide-react';
import { MODES } from '@/surveys/admin/luandaAdminApi';
import { SURVEY_NAME } from './common';

export default function CampaignControl({ api }) {
  const { t } = useTranslation();
  const [state, setState] = useState({ loading: true, rows: [], missing: false, error: null });
  const [pending, setPending] = useState(null); // { row, mode }
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const { rows, missing } = await api.loadCampaigns();
      setState({ loading: false, rows, missing, error: null });
    } catch {
      setState({ loading: false, rows: [], missing: false, error: t('luanda.admin.loadError') });
    }
  }, [api, t]);
  useEffect(() => { load(); }, [load]);

  const confirm = async () => {
    setBusy(true);
    try {
      await api.setCampaignMode(pending.row.id, pending.mode);
      setPending(null);
      await load();
    } catch {
      setState((s) => ({ ...s, error: t('luanda.admin.modeError') }));
      setPending(null);
    } finally {
      setBusy(false);
    }
  };

  if (state.loading) return <p className="text-sm text-gray-500">{t('luanda.wizard.loading')}</p>;
  if (state.missing) return <p className="text-sm text-amber-700">{t('luanda.admin.listMissing', { list: 'Luanda_Campaigns' })}</p>;
  return (
    <div className="space-y-3">
      <p className="text-sm text-gray-600">{t('luanda.admin.campaignHelp')}</p>
      <ul className="text-xs text-gray-500 list-disc pl-5 space-y-1">
        <li>{t('luanda.admin.campaignNoteDefault')}</li>
        <li>{t('luanda.admin.campaignNoteGps')}</li>
      </ul>
      {state.error && <p role="alert" className="text-sm text-red-600">{state.error}</p>}
      {state.rows.length === 0 && <p className="text-sm text-gray-500">{t('luanda.admin.noCampaigns')}</p>}
      {state.rows.map((row) => (
        <div key={row.id} className="bg-white rounded-xl shadow p-4 space-y-2">
          <p className="font-medium text-gray-800">{SURVEY_NAME[row.type] ?? row.title}</p>
          {row.raw !== row.mode && <p className="text-xs text-red-600">{t('luanda.admin.unknownMode', { value: String(row.raw ?? '') })}</p>}
          <div className="flex flex-wrap gap-2">
            {MODES.map((m) => (
              <button
                key={m} type="button" disabled={m === row.mode || busy} onClick={() => setPending({ row, mode: m })}
                className={`px-3 py-2 rounded-lg border text-sm ${m === row.mode ? 'bg-primary text-white' : 'bg-white hover:bg-gray-50'} disabled:opacity-60`}
              >
                {t(`luanda.admin.mode.${m}`)}
              </button>
            ))}
          </div>
        </div>
      ))}
      {pending && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white rounded-2xl p-5 max-w-md w-full space-y-3">
            <h3 className="font-semibold flex items-center gap-2"><AlertTriangle className="w-5 h-5 text-amber-600" />{t('luanda.admin.confirmTitle')}</h3>
            <p className="text-sm text-gray-700">
              {t('luanda.admin.confirmBody', { survey: SURVEY_NAME[pending.row.type] ?? pending.row.title, mode: t(`luanda.admin.mode.${pending.mode}`) })}
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setPending(null)} className="px-3 py-2 rounded-lg border text-sm">{t('luanda.admin.cancel')}</button>
              <button type="button" onClick={confirm} disabled={busy} className="px-3 py-2 rounded-lg bg-primary text-white text-sm disabled:opacity-60">{t('luanda.admin.confirm')}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

