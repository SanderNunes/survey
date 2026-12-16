import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Download, X, ZoomIn, ZoomOut } from 'lucide-react';
import { useDialogFocus } from '@/components/admin/useDialogFocus';

/** Full-screen photo viewer. Esc/close button/backdrop close it; zoom toggles fit/actual size. */
export default function PhotoLightbox({ url, name = 'foto.jpg', onClose }) {
  const { t } = useTranslation();
  const [zoom, setZoom] = useState(false);
  const ref = useDialogFocus(onClose);
  return (
    <div ref={ref} className="fixed inset-0 z-[60] bg-black/90 flex flex-col" role="dialog" aria-modal="true" aria-label={t('luanda.admin.photoAlt')}>
      <div className="flex items-center justify-end gap-2 p-3">
        <button type="button" onClick={() => setZoom((z) => !z)} aria-pressed={zoom} aria-label={zoom ? t('luanda.admin.gallery.zoomOut') : t('luanda.admin.gallery.zoomIn')} className="p-2 rounded-lg text-white hover:bg-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-white">
          {zoom ? <ZoomOut className="w-5 h-5" /> : <ZoomIn className="w-5 h-5" />}
        </button>
        <a href={url} download={name} aria-label={t('luanda.admin.gallery.download')} className="p-2 rounded-lg text-white hover:bg-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-white"><Download className="w-5 h-5" /></a>
        <button type="button" data-autofocus onClick={onClose} aria-label={t('luanda.admin.gallery.closePhoto')} className="p-2 rounded-lg text-white hover:bg-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-white"><X className="w-5 h-5" /></button>
      </div>
      <div className={`flex-1 min-h-0 ${zoom ? 'overflow-auto' : 'flex items-center justify-center p-3'}`} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
        <img src={url} alt={t('luanda.admin.photoAlt')} onClick={() => setZoom((z) => !z)}
          className={zoom ? 'max-w-none cursor-zoom-out' : 'max-h-full max-w-full object-contain cursor-zoom-in'} />
      </div>
    </div>
  );
}
