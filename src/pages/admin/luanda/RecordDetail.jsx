import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown, ChevronLeft, ChevronRight, Copy, MapPin, X } from 'lucide-react';
import { describeEnvelope } from '@/surveys/admin/answerLabels';
import { isLateSync, syncLagMinutes } from '@/surveys/admin/syncInfo';
import StatusBadge from '@/components/admin/StatusBadge';
import { SURVEY_NAME, fmt } from './common';

const mark = (text, q) => {
  if (!q) return text;
  const i = String(text).toLowerCase().indexOf(q.toLowerCase());
  if (i < 0) return text;
  return <>{String(text).slice(0, i)}<mark className="bg-yellow-200">{String(text).slice(i, i + q.length)}</mark>{String(text).slice(i + q.length)}</>;
};

export default function RecordDetail({ record, flags, index, api, position, onPrev, onNext, onClose }) {
  const { t } = useTranslation();
  const [q, setQ] = useState('');
  const [closed, setClosed] = useState({});
  const [photo, setPhoto] = useState({ url: null, error: false, loading: false });
  const [copied, setCopied] = useState(false);
  const rows = useMemo(() => describeEnvelope(record.envelope), [record]);
  const gps = rows.find((r) => r.type === 'GPS')?.raw?.answer;
  const dialogRef = useRef(null);
  const closeRef = useRef(null);
  const opener = useRef(typeof document === 'undefined' ? null : document.activeElement);

  // Focus: into the dialog on open, back to whatever opened it on close.
  useEffect(() => {
    closeRef.current?.focus();
    const back = opener.current;
    return () => { if (back && typeof back.focus === 'function') back.focus(); };
  }, []);

  useEffect(() => { setQ(''); setPhoto({ url: null, error: false, loading: false }); setCopied(false); }, [record]);
  useEffect(() => () => { if (photo.url) URL.revokeObjectURL(photo.url); }, [photo.url]);
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Tab' && dialogRef.current) { // keep Tab inside the dialog
        const f = [...dialogRef.current.querySelectorAll('button, a[href], input, [tabindex]:not([tabindex="-1"])')].filter((n) => !n.disabled);
        if (f.length === 0) return;
        const first = f[0]; const last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
        return;
      }
      if (e.target?.tagName === 'INPUT') return;
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowLeft' && onPrev) onPrev();
      else if (e.key === 'ArrowRight' && onNext) onNext();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, onPrev, onNext]);

  const loadPhoto = async () => {
    setPhoto({ url: null, error: false, loading: true });
    try {
      const blob = await api.getPhotoBlob(index.list, index.id, index.photoName);
      setPhoto({ url: URL.createObjectURL(blob), error: false, loading: false });
    } catch {
      setPhoto({ url: null, error: true, loading: false });
    }
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(record.survey_id); setCopied(true); } catch { /* clipboard unavailable */ }
  };

  const needle = q.trim().toLowerCase();
  const visible = rows.filter((r) => !needle || `${r.question} ${r.answer}`.toLowerCase().includes(needle));
  const sections = [...new Set(visible.map((r) => r.section))];

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-end sm:items-center justify-center p-0 sm:p-4" role="dialog" aria-modal="true" aria-labelledby="luanda-record-title">
      <div ref={dialogRef} className="bg-white w-full sm:max-w-2xl max-h-[92vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl">
        <div className="sticky top-0 bg-white border-b p-3 space-y-2 z-10">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h3 id="luanda-record-title" className="font-semibold text-gray-800">{SURVEY_NAME[record.survey_type] ?? record.survey_type}</h3>
              <p className="text-xs text-gray-500">{record.interviewer || record.owner_id} · {fmt(record.completed_at)}</p>
              <p className="text-xs text-gray-400 flex items-center gap-1 break-all">{record.survey_id}
                <button type="button" onClick={copy} className="p-1 rounded hover:bg-gray-100" aria-label={t('luanda.admin.copyId')}><Copy className="w-3.5 h-3.5" /></button>
                {copied && <span className="text-green-600">{t('luanda.admin.copied')}</span>}
              </p>
            </div>
            <button type="button" ref={closeRef} onClick={onClose} aria-label={t('luanda.admin.close')} className="p-2 rounded-lg hover:bg-gray-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"><X className="w-5 h-5" /></button>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={onPrev} disabled={!onPrev} className="p-1.5 rounded border disabled:opacity-40" aria-label={t('luanda.admin.prev')}><ChevronLeft className="w-4 h-4" /></button>
            <span className="text-xs text-gray-500">{position}</span>
            <button type="button" onClick={onNext} disabled={!onNext} className="p-1.5 rounded border disabled:opacity-40" aria-label={t('luanda.admin.next')}><ChevronRight className="w-4 h-4" /></button>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('luanda.admin.searchInRecord')} className="flex-1 border border-gray-300 rounded-lg px-3 py-1.5 text-sm" />
          </div>
        </div>
        <div className="p-4 space-y-3">
          {flags.length > 0 && (
            <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2">{flags.map((f) => `${f.message}${f.detail ? ` (${f.detail})` : ''}`).join(' · ')}</p>
          )}
          {syncLagMinutes(record) !== null && (
            <p className="text-xs text-gray-500 flex items-center gap-2">
              {t('luanda.admin.deliveredAfter', { minutes: syncLagMinutes(record) })}
              {isLateSync(record) && <StatusBadge tone="neutral" title={t('luanda.admin.lateSyncHint')}>{t('luanda.admin.lateSync')}</StatusBadge>}
            </p>
          )}
          {gps?.status === 'captured' && (
            <a className="inline-flex items-center gap-1 text-sm text-primary hover:underline" target="_blank" rel="noopener noreferrer"
              href={`https://www.google.com/maps?q=${gps.latitude},${gps.longitude}`}>
              <MapPin className="w-4 h-4" />{t('luanda.admin.openMap')} (±{Math.round(gps.accuracy_m)} m)
            </a>
          )}
          {index?.photoName && (
            <div className="space-y-1">
              {!photo.url && <button type="button" onClick={loadPhoto} disabled={photo.loading} className="text-sm text-primary hover:underline">{photo.loading ? t('luanda.wizard.loading') : t('luanda.admin.showPhoto')}</button>}
              {photo.error && <p role="alert" className="text-sm text-red-600">{t('luanda.admin.photoError')}</p>}
              {photo.url && <img src={photo.url} alt={t('luanda.admin.photoAlt')} className="max-h-72 rounded-lg border" />}
            </div>
          )}
          {visible.length === 0 && <p className="text-sm text-gray-500">{t('luanda.admin.noMatch')}</p>}
          {sections.map((s) => (
            <section key={s}>
              <button type="button" onClick={() => setClosed((c) => ({ ...c, [s]: !c[s] }))} className="w-full flex items-center justify-between font-semibold text-gray-700 py-1" aria-expanded={!closed[s]}>
                {s || '–'}<ChevronDown className={`w-4 h-4 transition ${closed[s] ? '-rotate-90' : ''}`} />
              </button>
              {!closed[s] && (
                <dl className="text-sm divide-y divide-gray-100">
                  {visible.filter((r) => r.section === s).map((r) => (
                    <div key={r.id} className="py-1.5">
                      <dt className="text-gray-500">{r.number ? `${r.number}. ` : ''}{mark(r.question, needle)}</dt>
                      <dd className="text-gray-900">{mark(r.answer || '–', needle)}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
