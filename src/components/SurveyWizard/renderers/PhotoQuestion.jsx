import React, { useEffect, useRef, useState } from 'react';
import { Camera, Loader2, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { preparePhoto } from '@/surveys/capture/photo';
import { getAttachmentStore } from '@/surveys/storage/luandaAttachmentStore';
import { StorageError } from '@/surveys/storage/luandaLocalStore';

/**
 * Branding photo. The blob goes to the owner-bound LuandaAttachmentsDB; the
 * interview draft only keeps the reference {attachment_id, mime_type, size_bytes, sha256}.
 */
export default function PhotoQuestion({ question, onChange, context }) {
  const { t } = useTranslation();
  const store = useRef(getAttachmentStore()).current;
  const inputRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const owner = context?.owner;
  const surveyId = context?.surveyId;
  const ref = question.value;

  // Load the preview; if the stored blob vanished (storage eviction) ask for a retake.
  useEffect(() => {
    let url = null;
    let cancelled = false;
    if (!ref?.attachment_id || !owner) { setPreviewUrl(null); return undefined; }
    store.getPhoto(owner, ref.attachment_id).then((rec) => {
      if (cancelled) return;
      if (!rec) { setError('missing'); onChange(undefined); return; }
      url = URL.createObjectURL(rec.blob);
      setPreviewUrl(url);
    }).catch(() => {});
    return () => { cancelled = true; if (url) URL.revokeObjectURL(url); };
  }, [ref?.attachment_id, owner, store]); // eslint-disable-line react-hooks/exhaustive-deps

  const onFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !owner) return;
    setBusy(true);
    setError(null);
    try {
      const prepared = await preparePhoto(file);
      if (!prepared.ok) { setError(prepared.error); return; }
      const attachment_id = crypto.randomUUID();
      await store.putPhoto(owner, surveyId, { attachment_id, ...prepared });
      const previous = ref?.attachment_id;
      onChange({ attachment_id, mime_type: prepared.mime_type, size_bytes: prepared.size_bytes, sha256: prepared.sha256 });
      if (previous) store.deletePhoto(owner, previous).catch(() => {});
    } catch (err) {
      setError(err instanceof StorageError ? 'storage' : 'read');
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (ref?.attachment_id && owner) await store.deletePhoto(owner, ref.attachment_id).catch(() => {});
    setPreviewUrl(null);
    onChange(undefined);
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-gray-600">{t('luanda.photo.guidance')}</p>

      {previewUrl && (
        <img src={previewUrl} alt={t('luanda.photo.attached')} className="w-full max-h-72 object-contain rounded-lg border border-gray-200 bg-gray-50" />
      )}
      {ref && <p className="text-sm text-green-700">{t('luanda.photo.attached')}</p>}
      {error && (
        <p role="alert" className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg p-3">
          {error === 'missing' ? t('luanda.photo.missing') : t(`luanda.photo.errors.${error}`)}
        </p>
      )}

      <input ref={inputRef} type="file" accept="image/*" capture="environment" onChange={onFile} className="hidden" />
      <div className="flex gap-3">
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={busy}
          className="flex items-center px-5 py-3 bg-primary text-white rounded-lg hover:bg-primaryDark disabled:opacity-50"
        >
          {busy ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Camera className="w-4 h-4 mr-2" />}
          {busy ? t('luanda.photo.processing') : ref ? t('luanda.photo.retake') : t('luanda.photo.take')}
        </button>
        {ref && (
          <button type="button" onClick={remove} disabled={busy} className="flex items-center px-4 py-3 border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50">
            <Trash2 className="w-4 h-4 mr-2" />{t('luanda.photo.remove')}
          </button>
        )}
      </div>
    </div>
  );
}
