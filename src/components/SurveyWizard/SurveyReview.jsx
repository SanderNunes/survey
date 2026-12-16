import React from 'react';
import { AlertTriangle, Loader2, Pencil } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export default function SurveyReview({ review, onEdit, onBack, onFinish, saving }) {
  const { t } = useTranslation();
  const blocking = review.errors.length > 0;

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg sm:text-xl font-bold text-gray-800">{t('luanda.review.title')}</h2>
        <p className="text-sm text-gray-600">{t('luanda.review.intro')}</p>
      </div>

      {review.warnings.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-sm text-amber-800">
          <p className="font-semibold flex items-center mb-1">
            <AlertTriangle className="w-4 h-4 mr-2" />{t('luanda.review.warningsTitle')}
          </p>
          <ul className="list-disc pl-5 space-y-1">
            {review.warnings.map((w) => <li key={w.id}>{w.message}</li>)}
          </ul>
        </div>
      )}

      {blocking && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-3 text-sm text-red-700">
          <p className="font-semibold">{t('luanda.review.errorsTitle')}</p>
        </div>
      )}

      {review.sections.map((section) => (
        <section key={section.id} className="bg-white rounded-lg shadow-sm border border-gray-100">
          <h3 className="px-4 py-2 bg-gray-50 text-sm font-semibold text-gray-700 rounded-t-lg">{section.title}</h3>
          <ul className="divide-y divide-gray-100">
            {section.items.map((item) => {
              const bad = item.errors.length > 0 || item.display === null;
              return (
                <li key={item.id} className="px-4 py-3 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm text-gray-600">{item.label}</p>
                    <p className={`text-sm sm:text-base font-medium whitespace-pre-line ${bad ? 'text-red-600' : 'text-black'}`}>
                      {item.display ?? t('luanda.review.unanswered')}
                      {item.autofilled && (
                        <span className="ml-2 text-xs font-normal text-gray-400">{t('luanda.review.autofilled')}</span>
                      )}
                    </p>
                    {item.errors.filter((e) => e.code !== 'required').map((e) => (
                      <p key={e.code} className="text-xs text-red-600">{t(`luanda.errors.${e.code}`)}</p>
                    ))}
                  </div>
                  {!item.autofilled && (
                    <button
                      type="button"
                      onClick={() => onEdit(item.id)}
                      className="shrink-0 flex items-center text-sm text-primary hover:underline"
                    >
                      <Pencil className="w-3 h-3 mr-1" />{t('luanda.review.edit')}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}

      <div className="flex justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="px-4 py-3 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50"
        >
          {t('luanda.review.back')}
        </button>
        <button
          type="button"
          onClick={onFinish}
          disabled={!review.complete || saving}
          className="flex items-center px-5 py-3 bg-primary text-white rounded-lg hover:bg-primaryDark disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {saving && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
          {saving ? t('luanda.review.finishing') : t('luanda.review.finish')}
        </button>
      </div>
    </div>
  );
}
