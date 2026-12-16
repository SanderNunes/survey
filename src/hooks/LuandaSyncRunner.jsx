import { useEffect, useRef } from 'react';
import { useMsal } from '@azure/msal-react';
import { useSharePoint } from '@/hooks/useSharePoint';
import { loginRequest } from '@/utils/msal-config';
import { LUANDA_SUPABASE_ENABLED } from '@/surveys/flags';
import { createCampaignSource, createSharePointCampaignLoader } from '@/surveys/session/campaignSource';
import { recordAuth } from '@/surveys/session/authMarker';
import { getAttachmentStore, getQueueStore } from '@/surveys/storage/luandaRuntime';
import { createSharePointPhotoDestination, createSharePointSurveyDestination } from '@/surveys/sync/destinations/sharepointDestination';
import { createSupabaseDestination } from '@/surveys/sync/destinations/supabaseDestination';
import { SYNC_CHANGED, SYNC_NOW, SYNC_STATE } from '@/surveys/sync/events';
import { createSyncEngine } from '@/surveys/sync/luandaSyncEngine';

const CAMPAIGN_TYPES = ['luanda_customer', 'luanda_retail'];
const INTERVAL_MS = 60_000;

/** Silent token only. A background sync must never open a popup. */
async function silentToken(instance, account) {
  try {
    const r = await instance.acquireTokenSilent({
      ...loginRequest, account, scopes: ['https://africellcloud.sharepoint.com/.default'],
    });
    return r.accessToken;
  } catch {
    return null;
  }
}

/**
 * Runs the browser sync for the signed-in owner. Renders nothing. Mounted only
 * when VITE_LUANDA_SYNC_ENABLED is on, so with the flag off no SharePoint hook,
 * token request or network call is created by the Luanda surveys.
 */
export default function LuandaSyncRunner({ owner, onReady }) {
  const { instance, accounts } = useMsal();
  const { sp } = useSharePoint();
  const spRef = useRef(null);
  spRef.current = sp;
  const busy = useRef(false);

  useEffect(() => {
    if (!owner || !accounts[0]) return undefined;
    const engine = createSyncEngine({
      queue: getQueueStore(),
      attachments: getAttachmentStore(),
      destinations: {
        sharepoint: createSharePointSurveyDestination({ getSp: () => spRef.current }),
        attachments: createSharePointPhotoDestination({ getSp: () => spRef.current }),
        // Disabled unless D1 is approved; never falls back to the anonymous client.
        supabase: createSupabaseDestination({ enabled: LUANDA_SUPABASE_ENABLED, getAuthenticatedClient: async () => null }),
      },
      getToken: async () => {
        const token = await silentToken(instance, accounts[0]);
        if (token) recordAuth(owner);
        return token;
      },
      onChange: () => window.dispatchEvent(new Event(SYNC_CHANGED)),
    });
    const sources = CAMPAIGN_TYPES.map((type) => createCampaignSource({
      type, load: createSharePointCampaignLoader({ getSp: () => spRef.current, type }),
    }));

    const emit = (state) => window.dispatchEvent(new CustomEvent(SYNC_STATE, { detail: { state, at: Date.now() } }));
    const tick = async () => {
      if (!navigator.onLine) { emit('offline'); return; }
      if (busy.current) { emit('running'); return; }
      busy.current = true;
      emit('running');
      try {
        await Promise.all(sources.map((s) => s.refresh()));
        await engine.processOwner(owner);
      } finally {
        busy.current = false;
        window.dispatchEvent(new Event(SYNC_CHANGED));
        emit('idle');
      }
    };

    // Ready once the first attempt finished (or immediately when offline), so
    // the offline-period check never runs against a half-loaded session.
    (async () => {
      if (navigator.onLine) {
        const token = await silentToken(instance, accounts[0]);
        if (token) recordAuth(owner);
      }
      onReady?.();
      tick();
    })();

    const id = setInterval(() => { if (document.visibilityState === 'visible') tick(); }, INTERVAL_MS);
    window.addEventListener('online', tick);
    window.addEventListener(SYNC_NOW, tick);
    return () => {
      clearInterval(id);
      window.removeEventListener('online', tick);
      window.removeEventListener(SYNC_NOW, tick);
    };
  }, [owner, instance, accounts, onReady]);

  return null;
}
