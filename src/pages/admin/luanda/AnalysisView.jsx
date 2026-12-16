import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import AnswersView from './AnswersView';
import ThemeView from './ThemeView';
import CrossView from './CrossView';

const MODES = ['theme', 'cross', 'question'];
const KEY = { theme: 'byTheme', cross: 'byCross', question: 'byQuestion' };

/** Análise: themes (business questions), cross-analysis, and the raw per-question explorer. */
export default function AnalysisView({ records, onShowIds, filtersText }) {
  const { t } = useTranslation();
  const [mode, setMode] = useState('theme');
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2" role="group" aria-label={t('luanda.admin.views.analysis')}>
        {MODES.map((m) => (
          <button key={m} type="button" aria-pressed={mode === m} onClick={() => setMode(m)}
            className={`px-3 py-2 rounded-lg text-sm border focus:outline-none focus-visible:ring-2 focus-visible:ring-primary ${mode === m ? 'bg-primary text-white border-primary' : 'bg-white text-gray-700'}`}>
            {t(`luanda.admin.analysis.${KEY[m]}`)}
          </button>
        ))}
      </div>
      <p className="text-xs text-gray-500">{t('luanda.admin.analysis.notMarketShare')}</p>
      {mode === 'theme' && <ThemeView records={records} filtersText={filtersText} onShowIds={onShowIds} />}
      {mode === 'cross' && <CrossView records={records} filtersText={filtersText} onShowIds={onShowIds} />}
      {mode === 'question' && <AnswersView records={records} onShowIds={onShowIds} filtersText={filtersText} />}
    </div>
  );
}
