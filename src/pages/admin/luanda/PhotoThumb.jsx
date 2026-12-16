import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Camera, ImageOff, Loader2 } from 'lucide-react';
import { usePhoto } from './usePhoto';

/**
 * Photo of an interview. Loads only once it is on screen (`lazy`), shows a skeleton, an error with retry,
 * or a quiet placeholder when the interview has no photo. `onOpen(url)` makes it clickable (lightbox).
 */
export default function PhotoThumb({ api, entry, className = '', lazy = true, onOpen, fit = 'cover' }) {
  const { t } = useTranslation();
  const box = useRef(null);
  const [seen, setSeen] = useState(!lazy || typeof IntersectionObserver === 'undefined');
  useEffect(() => {
    if (seen || !box.current) return undefined;
    const io = new IntersectionObserver((list) => { if (list.some((x) => x.isIntersecting)) { setSeen(true); io.disconnect(); } }, { rootMargin: '120px' });
    io.observe(box.current);
    return () => io.disconnect();
  }, [seen]);
  const { status, url, retry } = usePhoto(api, entry, seen);

  let body;
  if (status === 'none') {
    body = <span className="flex flex-col items-center gap-1 text-gray-300"><Camera className="w-6 h-6" aria-hidden="true" /><span className="text-[11px]">{t('luanda.admin.gallery.noPhoto')}</span></span>;
  } else if (status === 'ready') {
    const img = <img src={url} alt={t('luanda.admin.photoAlt')} className={`h-full w-full ${fit === 'cover' ? 'object-cover' : 'object-contain'}`} loading="lazy" />;
    body = onOpen
      ? <button type="button" onClick={() => onOpen(url)} aria-label={t('luanda.admin.gallery.openPhoto')} className="h-full w-full cursor-zoom-in focus:outline-none focus-visible:ring-2 focus-visible:ring-primary">{img}</button>
      : img;
  } else if (status === 'error') {
    body = (
      <span role="alert" className="flex flex-col items-center gap-1 text-xs text-red-600 p-2 text-center">
        <ImageOff className="w-5 h-5" aria-hidden="true" />
        {t('luanda.admin.photoError')}
        <button type="button" onClick={(e) => { e.stopPropagation(); retry(); }} className="underline text-primary">{t('luanda.admin.gallery.photoRetry')}</button>
      </span>
    );
  } else {
    body = <span className="flex items-center gap-1 text-xs text-gray-400"><Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />{status === 'loading' ? t('luanda.admin.gallery.photoLoading') : ''}</span>;
  }
  return <div ref={box} className={`flex items-center justify-center overflow-hidden bg-gray-100 ${className}`}>{body}</div>;
}
