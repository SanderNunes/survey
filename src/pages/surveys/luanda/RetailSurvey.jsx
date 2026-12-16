import React from 'react';
import { useTranslation } from 'react-i18next';
import { retailSurveyConfig } from '@/config/luandaRetailSurvey';
import { getAttachmentStore } from '@/surveys/storage/luandaAttachmentStore';
import LuandaSurveyPage from './LuandaSurveyPage';

// An unfinished interview that is explicitly discarded also discards its photos.
// Photos of completed interviews are kept (pending) for Phase 4 sync.
const discardPhotos = (owner, surveyId) => getAttachmentStore().deleteForSurvey(owner, surveyId);

export default function RetailSurvey() {
  const { t } = useTranslation();
  return (
    <LuandaSurveyPage
      config={retailSurveyConfig}
      formType="luanda_retail"
      deviceNote={t('luanda.retail.deviceNote')}
      onDiscard={discardPhotos}
    />
  );
}
