import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { canAdvance, buildReviewModel } from '@/surveys/wizard/navigation';
import SurveyNavigation from './SurveyNavigation';
import SurveyProgress from './SurveyProgress';
import SurveyReview from './SurveyReview';
import { renderers } from './renderers';

/**
 * Presentational wizard: renders the current question (or the review screen)
 * for a `useSurveyEngine` instance. All questionnaire logic lives in the engine.
 */
export default function SurveyWizard({ config, engine, onFinish, saving = false, owner = null, externalWarnings = [] }) {
  const { t } = useTranslation();
  const { current, currentIndex, total, mode, resolved } = engine;

  const review = useMemo(() => {
    const model = buildReviewModel(config, resolved);
    // Soft warnings from outside the engine (e.g. possible duplicate). Never block.
    return { ...model, warnings: [...model.warnings, ...externalWarnings] };
  }, [config, resolved, externalWarnings]);

  if (mode === 'review') {
    return (
      <SurveyReview
        review={review}
        onEdit={engine.jumpTo}
        onBack={engine.goBack}
        onFinish={onFinish}
        saving={saving}
      />
    );
  }

  if (!current) return null;

  const Renderer = renderers[current.type];
  const section = config.sections.find((s) => s.id === current.section);
  const visibleErrors = current.errors.filter((e) => e.code !== 'required');
  const isLast = currentIndex === total - 1;
  // Extra context for capture/grid renderers.
  const context = {
    owner,
    surveyId: engine.surveyId,
    gpsThresholds: config.gpsThresholds,
    siblings: resolved.questions.filter((q) => q.templateId === current.templateId),
  };

  return (
    <div>
      <SurveyProgress sectionTitle={section?.title ?? ''} index={currentIndex} total={total} />
      <div className="bg-white rounded-xl shadow-md p-4 sm:p-6">
        <h2 className="text-lg sm:text-xl font-semibold text-gray-800 mb-4">{current.label}</h2>
        {Renderer ? (
          <Renderer
            key={current.id}
            question={current}
            context={context}
            onChange={(value) => engine.setAnswer(current.id, value)}
            onOtherChange={(text) => engine.setOther(current.id, text)}
          />
        ) : (
          <p className="text-sm text-red-600">Tipo de pergunta não suportado: {current.type}</p>
        )}
        {current.answered && visibleErrors.map((e) => (
          <p key={e.code} className="mt-2 text-sm text-red-600">{t(`luanda.errors.${e.code}`)}</p>
        ))}
      </div>
      <SurveyNavigation
        canGoBack={currentIndex > 0}
        canGoNext={canAdvance(current)}
        isLast={isLast}
        onBack={engine.goBack}
        onNext={engine.goNext}
      />
    </div>
  );
}
