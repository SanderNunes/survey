import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle, Loader2, Wifi, WifiOff } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import SurveyWizard from '@/components/SurveyWizard/SurveyWizard';
import { useAuditLog } from '@/hooks/useAuditLog';
import { useSurveyEngine } from '@/hooks/useSurveyEngine';
import LuandaSyncRunner from '@/hooks/LuandaSyncRunner';
import { useSurveyOwner } from '@/hooks/useSurveyOwner';
import SyncStatusPanel from '@/components/SurveyWizard/SyncStatusPanel';
import { LUANDA_SYNC_ENABLED } from '@/surveys/flags';
import { getLastAuth } from '@/surveys/session/authMarker';
import { createCampaignSource } from '@/surveys/session/campaignSource';
import { findPossibleDuplicates } from '@/surveys/quality/duplicates';
import { getDraftStore, getQueueStore } from '@/surveys/storage/luandaRuntime';
import { canStartNewSurvey } from '@/surveys/session/offlinePolicy';

/**
 * Shared page for a Luanda questionnaire: draft resume / discard, wizard,
 * completion screen. Questionnaire-specific bits come in through props.
 *
 * @param {object}   props.config       defined survey (customer or retail)
 * @param {string}   props.formType     audit form type, e.g. 'luanda_customer'
 * @param {?string}  props.consentText  D9 (pending Legal): shown before the first question when set
 * @param {?string}  props.deviceNote   short notice shown above the wizard
 * @param {Function} props.onDiscard    async (owner, surveyId) => void, called on explicit draft discard
 */
/**
 * D15/ADR 4.7: only STARTING a new interview is gated, and only when sync is
 * enabled (the policy depends on the online sign-in the sync runner records).
 */
function startPolicy(owner, type) {
  if (!LUANDA_SYNC_ENABLED) return { allowed: true, reason: null, modeUnknown: false, campaign: null };
  const campaign = createCampaignSource({ type, load: async () => null }).get();
  return { ...canStartNewSurvey({ now: Date.now(), lastAuthAt: getLastAuth(owner), campaign }), campaign };
}

export default function LuandaSurveyPage({ config, formType, consentText = null, deviceNote = null, onDiscard }) {
  const { t } = useTranslation();
  const owner = useSurveyOwner();
  const engine = useSurveyEngine(config, owner);
  const { logSurveyEvent, AUDIT_ACTIONS } = useAuditLog({ province: 'luanda', formType });

  const [phase, setPhase] = useState('checking'); // checking | resume | incompatible | blocked | consent | active
  const [dupWarnings, setDupWarnings] = useState([]);
  const [syncReady, setSyncReady] = useState(!LUANDA_SYNC_ENABLED);
  const [policy, setPolicy] = useState(null);
  const [pendingDraft, setPendingDraft] = useState(null);
  const [saving, setSaving] = useState(false);
  const [isOnline, setIsOnline] = useState(navigator.onLine);

  useEffect(() => {
    const on = () => setIsOnline(true);
    const off = () => setIsOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); };
  }, []);

  // Look for an existing draft of THIS account only. Drafts are encrypted in
  // IndexedDB; an old plaintext localStorage draft is moved there first.
  useEffect(() => {
    if (!owner || phase !== 'checking' || !syncReady) return undefined;
    let cancelled = false;
    (async () => {
      try {
        const drafts = getDraftStore();
        await drafts.migrateLocalDraft(owner, config, engine.store);
        const found = await drafts.loadDraft(owner, config);
        if (cancelled) return;
        if (found.status === 'ok') { setPendingDraft(found.draft); setPhase('resume'); return; }
        if (found.status === 'incompatible') { setPendingDraft(found.draft); setPhase('incompatible'); return; }
        const p = startPolicy(owner, config.type);
        setPolicy(p);
        setPhase(p.allowed ? (consentText ? 'consent' : 'active') : 'blocked');
      } catch {
        // Never start a new interview over a draft that exists but cannot be read.
        if (!cancelled) setPhase('unreadable');
      }
    })();
    return () => { cancelled = true; };
  }, [owner, phase, engine.store, config, consentText, syncReady]);

  // Retail only: soft duplicate warning against this interviewer's own earlier interviews.
  const inReview = engine.mode === 'review';
  const answers = engine.resolved.state.answers;
  useEffect(() => {
    if (!inReview || config.type !== 'luanda_retail' || !owner) { setDupWarnings([]); return undefined; }
    let cancelled = false;
    getQueueStore().signatures(owner)
      .then((sigs) => {
        if (cancelled) return;
        const others = sigs.filter((s) => s.survey_id !== engine.surveyId);
        setDupWarnings(findPossibleDuplicates({ phone: answers.seller_phone, gps: answers.gps }, others));
      })
      .catch(() => { if (!cancelled) setDupWarnings([]); }); // the warning is best-effort
    return () => { cancelled = true; };
  }, [inReview, owner, answers.seller_phone, answers.gps, config.type, engine.surveyId]);

  // Audit the first answer of a new interview (fire-and-forget, local table only).
  const startedAt = engine.startedAt;
  const surveyId = engine.surveyId;
  useEffect(() => {
    if (startedAt) logSurveyEvent(AUDIT_ACTIONS.SURVEY_OPENED, surveyId, { metadata: { survey_type: config.type } });
  }, [startedAt]); // eslint-disable-line react-hooks/exhaustive-deps

  const discard = useCallback(async () => {
    if (!window.confirm(t('luanda.resume.confirmDiscard'))) return;
    const discardedSurveyId = pendingDraft?.survey_id ?? engine.surveyId;
    try { await getDraftStore().clearDraft(owner, config.type); } catch { return; } // keep the draft if it cannot be removed
    if (onDiscard) Promise.resolve(onDiscard(owner, discardedSurveyId)).catch(() => {});
    setPendingDraft(null);
    engine.reset();
    setPhase('checking');
  }, [engine, owner, t, config.type, pendingDraft, onDiscard]);

  const finish = useCallback(async () => {
    setSaving(true);
    const p = startPolicy(owner, config.type);
    const ok = await engine.complete({ campaignId: p.campaign?.campaignId ?? null, modeUnknown: p.modeUnknown });
    setSaving(false);
    if (ok) logSurveyEvent(AUDIT_ACTIONS.SURVEY_COMPLETED, engine.surveyId, { metadata: { survey_type: config.type } });
  }, [engine, owner, logSurveyEvent, AUDIT_ACTIONS, config.type]);

  const startNew = useCallback(() => {
    engine.reset();
    setPhase('checking');
  }, [engine]);

  const onSyncReady = useCallback(() => setSyncReady(true), []);

  const shell = (children) => (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-blue-100 py-4 px-3 sm:py-8 sm:px-4">
      <div className={`fixed bottom-4 right-4 z-40 px-3 py-2 rounded-full shadow-lg ${isOnline ? 'bg-green-500 text-white' : 'bg-red-500 text-white'}`}>
        <div className="flex items-center gap-2 text-xs sm:text-sm">
          {isOnline ? <Wifi className="w-3 h-3 sm:w-4 sm:h-4" /> : <WifiOff className="w-3 h-3 sm:w-4 sm:h-4" />}
          <span className="hidden sm:inline">{isOnline ? t('luanda.wizard.online') : t('luanda.wizard.offline')}</span>
        </div>
      </div>
      {LUANDA_SYNC_ENABLED && owner && <LuandaSyncRunner owner={owner} onReady={onSyncReady} />}
      <div className="max-w-2xl mx-auto">
        <h1 className="text-xl sm:text-2xl font-bold text-gray-800 mb-4">{config.title}</h1>
        {children}
      </div>
    </div>
  );

  if (!owner || phase === 'checking') {
    return shell(
      <div className="flex justify-center py-12"><Loader2 className="w-8 h-8 text-primary animate-spin" aria-label={t('luanda.wizard.loading')} /></div>,
    );
  }

  if (phase === 'resume') {
    return shell(
      <div className="bg-white rounded-xl shadow-md p-5 space-y-4">
        <h2 className="text-lg font-semibold">{t('luanda.resume.title')}</h2>
        <p className="text-gray-700">
          {t('luanda.resume.body', { date: new Date(pendingDraft.started_at).toLocaleString('pt-PT') })}
        </p>
        <div className="flex gap-3">
          <button type="button" onClick={() => { engine.resume(pendingDraft); setPhase('active'); }} className="px-5 py-3 bg-primary text-white rounded-lg hover:bg-primaryDark">
            {t('luanda.resume.resume')}
          </button>
          <button type="button" onClick={discard} className="px-5 py-3 border border-gray-300 rounded-lg hover:bg-gray-50">
            {t('luanda.resume.discard')}
          </button>
        </div>
      </div>,
    );
  }

  if (phase === 'unreadable') {
    return shell(
      <div className="bg-white rounded-xl shadow-md p-5 space-y-4">
        <h2 className="text-lg font-semibold">{t('luanda.resume.unreadableTitle')}</h2>
        <p className="text-gray-700">{t('luanda.resume.unreadableBody')}</p>
        <button type="button" onClick={discard} className="px-5 py-3 border border-gray-300 rounded-lg hover:bg-gray-50">
          {t('luanda.resume.discard')}
        </button>
      </div>,
    );
  }

  if (phase === 'incompatible') {
    return shell(
      <div className="bg-white rounded-xl shadow-md p-5 space-y-4">
        <h2 className="text-lg font-semibold">{t('luanda.resume.incompatibleTitle')}</h2>
        <p className="text-gray-700">{t('luanda.resume.incompatibleBody')}</p>
        <button type="button" onClick={discard} className="px-5 py-3 border border-gray-300 rounded-lg hover:bg-gray-50">
          {t('luanda.resume.discard')}
        </button>
      </div>,
    );
  }

  if (phase === 'blocked') {
    return shell(
      <div className="space-y-4">
        <div className="bg-white rounded-xl shadow-md p-5 space-y-3">
          <h2 className="text-lg font-semibold">{t('luanda.policy.blockedTitle')}</h2>
          <p className="text-gray-700">{t(`luanda.policy.${policy?.reason}`)}</p>
        </div>
        <SyncStatusPanel owner={owner} />
      </div>,
    );
  }

  if (phase === 'consent') {
    return shell(
      <div className="bg-white rounded-xl shadow-md p-5 space-y-4">
        <p className="text-gray-800 whitespace-pre-line">{consentText}</p>
        <button type="button" onClick={() => setPhase('active')} className="px-5 py-3 bg-primary text-white rounded-lg hover:bg-primaryDark">
          {t('luanda.wizard.next')}
        </button>
      </div>,
    );
  }

  if (engine.mode === 'done') {
    return shell(
      <div className="bg-white rounded-xl shadow-md p-6 text-center space-y-3">
        <CheckCircle className="w-12 h-12 text-green-500 mx-auto" />
        <h2 className="text-xl font-semibold">{t('luanda.done.title')}</h2>
        <p className="text-gray-700">{t('luanda.done.body')}</p>
        <SyncStatusPanel owner={owner} />
        <button type="button" onClick={startNew} className="mt-2 px-5 py-3 bg-primary text-white rounded-lg hover:bg-primaryDark">
          {t('luanda.done.newSurvey')}
        </button>
      </div>,
    );
  }

  return shell(
    <>
      {deviceNote && (
        <p className="mb-3 text-xs sm:text-sm text-gray-600 bg-white/70 border border-gray-200 rounded-lg p-3">{deviceNote}</p>
      )}
      {engine.storageError && (
        <div role="alert" className="mb-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg p-3">
          {engine.storageError === 'storage' ? t('luanda.errors.storage') : engine.storageError}
        </div>
      )}
      <SurveyWizard config={config} engine={engine} onFinish={finish} saving={saving} owner={owner} externalWarnings={dupWarnings} />
    </>,
  );
}
