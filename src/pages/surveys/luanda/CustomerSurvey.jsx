import React from 'react';
import { customerSurveyConfig } from '@/config/luandaCustomerSurvey';
import LuandaSurveyPage from './LuandaSurveyPage';

// D9 (pending Legal): consent / eligibility text for respondents. Not invented here.
// When a string is supplied a confirmation screen is shown before the first question.
const CONSENT_TEXT = null;

export default function CustomerSurvey() {
  return (
    <LuandaSurveyPage
      config={customerSurveyConfig}
      formType="luanda_customer"
      consentText={CONSENT_TEXT}
    />
  );
}
