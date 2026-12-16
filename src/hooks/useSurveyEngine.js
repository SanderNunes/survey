import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { emptyState, resolveQuestions } from '@/surveys/engine/resolveQuestions';
import { buildResultEnvelope } from '@/surveys/engine/resultEnvelope';
import { LUANDA_SUPABASE_ENABLED } from '@/surveys/flags';
import { SYNC_CHANGED } from '@/surveys/sync/events';
import { getDraftStore, getQueueStore } from '@/surveys/storage/luandaRuntime';
import { createLuandaStore, StorageError } from '@/surveys/storage/luandaLocalStore';
import {
  nextStep, prevStep, repositionAfterChange, stepIds,
} from '@/surveys/wizard/navigation';

const AUTOSAVE_MS = 1000;

/**
 * Drives a Luanda questionnaire: holds the interviewer's answers, resolves
 * them through the pure engine on every change, tracks the current step and
 * mirrors a draft to owner-scoped localStorage (debounced + flushed when the
 * page is hidden). No network.
 */
export function useSurveyEngine(config, owner) {
  const store = useMemo(() => createLuandaStore(), []);
  const [raw, setRaw] = useState(emptyState);
  const [surveyId, setSurveyId] = useState(() => crypto.randomUUID());
  const [startedAt, setStartedAt] = useState(null);
  const [currentId, setCurrentId] = useState(null);
  const [mode, setMode] = useState('questions'); // questions | review | done
  const [storageError, setStorageError] = useState(null);

  const resolved = useMemo(() => resolveQuestions(config, raw), [config, raw]);
  const ids = useMemo(() => stepIds(resolved), [resolved]);
  const effectiveId = currentId && ids.includes(currentId) ? currentId : ids[0] ?? null;
  const current = resolved.questions.find((q) => q.id === effectiveId) ?? null;

  const latest = useRef({});
  // Draft writes are serialised, and blocked once the interview is completed,
  // so a late autosave can never resurrect a draft after completion.
  const writeChain = useRef(Promise.resolve());
  const finished = useRef(false);
  latest.current = { resolved, surveyId, startedAt, owner, mode };

  // ── Draft autosave ────────────────────────────────────────────────────────
  // Drafts are encrypted in IndexedDB. The write is async; on pagehide it is
  // started but cannot be awaited, so the last ~1 s of edits can be lost on an
  // abrupt kill (documented residual risk).
  const saveNow = useCallback(() => {
    const { resolved: r, surveyId: sid, startedAt: started, owner: o, mode: m } = latest.current;
    if (!o || !started || m === 'done' || finished.current) return Promise.resolve();
    const state = r.state;
    writeChain.current = writeChain.current.then(() => {
      if (finished.current) return undefined;
      return getDraftStore().saveDraft(o, config, { surveyId: sid, startedAt: started, state })
        .then(() => setStorageError(null))
        .catch((err) => setStorageError(err instanceof StorageError ? err.message : 'storage'));
    });
    return writeChain.current;
  }, [config]);

  useEffect(() => {
    if (!startedAt || mode === 'done') return undefined;
    const t = setTimeout(saveNow, AUTOSAVE_MS);
    return () => clearTimeout(t);
  }, [raw, startedAt, mode, saveNow]);

  useEffect(() => {
    const flush = () => saveNow();
    const onVisibility = () => { if (document.visibilityState === 'hidden') saveNow(); };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [saveNow]);

  // ── Answering ─────────────────────────────────────────────────────────────
  const commit = useCallback((nextRaw) => {
    const nextResolved = resolveQuestions(config, nextRaw);
    const before = stepIds(latest.current.resolved);
    setRaw(nextResolved.state); // canonical: stale answers are already gone
    setStartedAt((s) => s ?? new Date().toISOString());
    setCurrentId((id) => repositionAfterChange(nextResolved, id ?? before[0], before));
  }, [config]);

  const setAnswer = useCallback((id, value) => {
    const r = latest.current.resolved.state;
    const answers = { ...r.answers };
    if (value === undefined) delete answers[id];
    else answers[id] = value;
    commit({ ...r, answers });
  }, [commit]);

  const setOther = useCallback((id, text) => {
    const r = latest.current.resolved.state;
    commit({ ...r, other: { ...r.other, [id]: text } });
  }, [commit]);

  // ── Navigation ────────────────────────────────────────────────────────────
  const goNext = useCallback(() => {
    const n = nextStep(latest.current.resolved, effectiveId);
    if (n === null) setMode('review');
    else setCurrentId(n);
  }, [effectiveId]);

  const goBack = useCallback(() => {
    if (latest.current.mode === 'review') {
      setMode('questions');
      return;
    }
    const p = prevStep(latest.current.resolved, effectiveId);
    if (p !== null) setCurrentId(p);
  }, [effectiveId]);

  const jumpTo = useCallback((id) => {
    setCurrentId(id);
    setMode('questions');
  }, []);

  const toReview = useCallback(() => setMode('review'), []);

  // ── Lifecycle ─────────────────────────────────────────────────────────────
  const reset = useCallback(() => {
    finished.current = false;
    setRaw(emptyState());
    setSurveyId(crypto.randomUUID());
    setStartedAt(null);
    setCurrentId(null);
    setMode('questions');
    setStorageError(null);
  }, []);

  const resume = useCallback((draft) => {
    const r = resolveQuestions(config, draft.state);
    setRaw(r.state);
    setSurveyId(draft.survey_id);
    setStartedAt(draft.started_at);
    setCurrentId(r.nextQuestionId ?? stepIds(r)[0] ?? null);
    setMode('questions');
  }, [config]);

  /**
   * Queues the completed interview in the encrypted local queue (one
   * transaction, photo manifest verified) and only then drops the draft.
   * `meta` carries {campaignId, modeUnknown} from the offline policy.
   */
  const complete = useCallback(async (meta = {}) => {
    const { resolved: r, surveyId: sid, startedAt: started, owner: o } = latest.current;
    if (!r.complete || !o) return false;
    const completedAt = new Date().toISOString();
    try {
      finished.current = true;
      await writeChain.current;
      await getQueueStore().enqueue(o, config, {
        surveyId: sid,
        startedAt: started,
        completedAt,
        state: r.state,
        envelope: buildResultEnvelope(config, r, { now: completedAt }),
        required: LUANDA_SUPABASE_ENABLED ? ['supabase', 'sharepoint'] : ['sharepoint'],
        campaignId: meta.campaignId ?? null,
        modeUnknown: !!meta.modeUnknown,
      });
      await getDraftStore().clearDraft(o, config.type);
      setMode('done');
      setStorageError(null);
      window.dispatchEvent(new Event(SYNC_CHANGED));
      return true;
    } catch (err) {
      finished.current = false; // not completed: autosave must keep working
      setStorageError(err instanceof StorageError ? err.message : 'storage');
      return false;
    }
  }, [config]);

  return {
    store, resolved, current, currentIndex: ids.indexOf(effectiveId), total: ids.length,
    mode, surveyId, startedAt, storageError,
    setAnswer, setOther, goNext, goBack, jumpTo, toReview, reset, resume, complete,
  };
}
