import React from 'react';
import { AlertTriangle } from 'lucide-react';

/** tone "error" = nothing could be shown; "partial" = some data is shown and some is missing. */
export default function ErrorState({ message, retryLabel, onRetry, tone = 'error' }) {
  const cls = tone === 'partial' ? 'bg-amber-50 border-amber-200 text-amber-800' : 'bg-red-50 border-red-200 text-red-700';
  return (
    <div role="alert" className={`flex items-start gap-2 border rounded-lg p-3 text-sm ${cls}`}>
      <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
      <p className="flex-1">{message}</p>
      {onRetry && <button type="button" onClick={onRetry} className="underline whitespace-nowrap">{retryLabel}</button>}
    </div>
  );
}
