import { useEffect, useRef } from 'react';

/** Focus into the dialog on open, trap Tab, close on Esc, return focus to the opener on close. */
export function useDialogFocus(onClose) {
  const ref = useRef(null);
  const opener = useRef(typeof document === 'undefined' ? null : document.activeElement);
  useEffect(() => {
    const el = ref.current;
    el?.querySelector('[data-autofocus]')?.focus();
    const back = opener.current;
    const onKey = (e) => {
      if (e.key === 'Escape') { onClose(); return; }
      if (e.key !== 'Tab' || !el) return;
      const f = [...el.querySelectorAll('button, a[href], input, select, [tabindex]:not([tabindex="-1"])')].filter((n) => !n.disabled);
      if (f.length === 0) return;
      const first = f[0]; const last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); if (back && typeof back.focus === 'function') back.focus(); };
  }, [onClose]);
  return ref;
}
