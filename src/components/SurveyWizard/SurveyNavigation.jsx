import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export default function SurveyNavigation({ canGoBack, canGoNext, isLast, onBack, onNext }) {
  const { t } = useTranslation();
  return (
    <div className="flex justify-between gap-3 mt-6">
      <button
        type="button"
        onClick={onBack}
        disabled={!canGoBack}
        className="flex items-center px-4 py-3 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed"
      >
        <ChevronLeft className="w-4 h-4 mr-1" />
        {t('luanda.wizard.previous')}
      </button>
      <button
        type="button"
        onClick={onNext}
        disabled={!canGoNext}
        className="flex items-center px-5 py-3 bg-primary text-white rounded-lg hover:bg-primaryDark disabled:opacity-40 disabled:cursor-not-allowed"
      >
        {isLast ? t('luanda.wizard.toReview') : t('luanda.wizard.next')}
        <ChevronRight className="w-4 h-4 ml-1" />
      </button>
    </div>
  );
}
