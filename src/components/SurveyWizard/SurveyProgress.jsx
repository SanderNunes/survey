import React from 'react';
import { useTranslation } from 'react-i18next';

export default function SurveyProgress({ sectionTitle, index, total }) {
  const { t } = useTranslation();
  const pct = total ? Math.round(((index + 1) / total) * 100) : 0;
  return (
    <div className="mb-4 sm:mb-6">
      <div className="flex items-center justify-between text-xs sm:text-sm text-gray-600 mb-2">
        <span className="font-medium">{sectionTitle}</span>
        <span>{t('luanda.wizard.progress', { current: index + 1, total })}</span>
      </div>
      <div className="w-full h-2 bg-gray-200 rounded-full overflow-hidden">
        <div className="h-full bg-primary transition-all duration-300" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
