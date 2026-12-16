import React, { useState } from 'react';
import { Loader2, MapPin } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { DEFAULT_THRESHOLDS, GpsError, captureGps, classifyAccuracy } from '@/surveys/capture/gps';

const STATE_STYLE = {
  accept: 'bg-green-50 border-green-200 text-green-800',
  warn: 'bg-amber-50 border-amber-200 text-amber-800',
  recapture: 'bg-red-50 border-red-200 text-red-700',
};

/** Captures one high-accuracy GPS fix. Works offline; needs HTTPS and permission. */
export default function GpsQuestion({ question, onChange, context }) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [errorCode, setErrorCode] = useState(null);
  const thresholds = context?.gpsThresholds || DEFAULT_THRESHOLDS;
  const value = question.value;
  const captured = value?.status === 'captured';
  const state = captured ? classifyAccuracy(value.accuracy_m, thresholds) : null;

  const capture = async () => {
    setBusy(true);
    setErrorCode(null);
    try {
      onChange(await captureGps());
    } catch (err) {
      setErrorCode(err instanceof GpsError ? err.code : 'position_unavailable');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-gray-600">{t('luanda.gps.hint')}</p>

      {captured && (
        <div className={`border rounded-lg p-3 text-sm ${STATE_STYLE[state]}`}>
          <p className="font-semibold">{t('luanda.gps.captured')}</p>
          <p>{value.latitude.toFixed(5)}, {value.longitude.toFixed(5)}</p>
          <p>{t('luanda.gps.accuracy', { m: Math.round(value.accuracy_m) })}</p>
          <p className="mt-1">{t(`luanda.gps.state.${state}`)}</p>
        </div>
      )}

      {errorCode && (
        <p role="alert" className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg p-3">
          {t(`luanda.gps.errors.${errorCode}`)}
        </p>
      )}

      <button
        type="button"
        onClick={capture}
        disabled={busy}
        className="flex items-center px-5 py-3 bg-primary text-white rounded-lg hover:bg-primaryDark disabled:opacity-50"
      >
        {busy ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <MapPin className="w-4 h-4 mr-2" />}
        {busy ? t('luanda.gps.capturing') : captured ? t('luanda.gps.retry') : t('luanda.gps.capture')}
      </button>
    </div>
  );
}
