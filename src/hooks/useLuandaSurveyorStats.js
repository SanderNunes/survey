import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSharePoint } from '@/hooks/useSharePoint';
import { CUSTOMER_LIST, RETAIL_LIST, createLuandaAdminApi } from '@/surveys/admin/luandaAdminApi';
import { aggregateMine, municipalityOf } from '@/surveys/admin/mySurveyStats';
import { getQueueStore } from '@/surveys/storage/luandaRuntime';

const LISTS = { luanda_customer: CUSTOMER_LIST, luanda_retail: RETAIL_LIST };
const EMPTY = aggregateMine({});

/**
 * The signed-in interviewer's own counts for one Luanda survey type:
 * SharePoint (synced) + this device's open queue. Never throws; `source` says what was readable.
 */
export function useLuandaSurveyorStats(surveyType, owner, isOnline = true) {
  const { sp } = useSharePoint();
  const api = useMemo(() => (sp ? createLuandaAdminApi(sp) : null), [sp]);
  const [state, setState] = useState({ stats: EMPTY, source: 'local', loading: true, error: false, updatedAt: null });

  const refresh = useCallback(async () => {
    if (!owner) return;
    setState((s) => ({ ...s, loading: true }));
    let local = [];
    try {
      const queue = getQueueStore();
      const open = (await queue.listOpen(owner)).filter((r) => r.survey_type === surveyType);
      local = await Promise.all(open.map(async (r) => {
        let municipality = null;
        try { municipality = municipalityOf((await queue.readPayload(owner, r.survey_id))?.envelope ?? null); } catch { /* unknown */ }
        return { survey_id: r.survey_id, completed_at: r.completed_at, municipality };
      }));
    } catch { /* local queue unreadable: show what we can */ }

    let synced = [];
    let source = 'local';
    let error = false;
    if (api && isOnline) {
      try {
        const res = await api.loadMyRows(LISTS[surveyType], owner.ownerId);
        synced = res.rows;
        source = 'server';
      } catch { error = true; }
    }
    setState({ stats: aggregateMine({ synced, local }), source, loading: false, error, updatedAt: new Date() });
  }, [api, owner, surveyType, isOnline]);

  useEffect(() => { refresh(); }, [refresh]);
  return { ...state, refresh };
}
