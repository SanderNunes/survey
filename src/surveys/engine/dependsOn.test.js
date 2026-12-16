import { describe, expect, it } from 'vitest';
import { customerSurveyConfig } from '@/config/luandaCustomerSurvey';
import { retailSurveyConfig } from '@/config/luandaRetailSurvey';
import { resolveQuestions } from './resolveQuestions.js';
import { CUSTOMER_HAPPY, RETAIL_HAPPY } from '../testHelpers.js';

// Every function a question owns may read only the ids it declares in dependsOn
// (plus repeatFor.source / boundTo). Soft checks are owned by "soft:<id>".
function undeclaredReads(config, answers) {
  const bad = new Set();
  const onRead = (owner, readId) => {
    if (owner.startsWith('soft:')) {
      const check = config.softChecks.find((c) => `soft:${c.id}` === owner);
      if (!(check.dependsOn || []).includes(readId)) bad.add(`${owner} reads ${readId}`);
      return;
    }
    const def = config.byId[owner];
    const allowed = new Set([...(def.dependsOn || []), def.repeatFor?.source, def.boundTo].filter(Boolean));
    if (!allowed.has(readId)) bad.add(`${owner} reads ${readId}`);
  };
  resolveQuestions(config, { answers }, { onRead });
  return [...bad];
}

describe('declared dependencies match actual reads', () => {
  const customerScenarios = [
    CUSTOMER_HAPPY,
    {},
    { known_operators: ['AFRICELL'], used_operators: ['AFRICELL'] },
    { known_operators: ['AFRICELL', 'UNITEL'], used_operators: ['UNITEL'], payment_accounts: ['NONE'] },
  ];
  const retailScenarios = [
    RETAIL_HAPPY,
    {},
    { airtime_operators: ['UNITEL'], sim_operators: ['UNITEL'], 'stockouts:UNITEL': ['EVC'] },
  ];

  it('customer', () => {
    for (const s of customerScenarios) expect(undeclaredReads(customerSurveyConfig, s)).toEqual([]);
  });

  it('retail', () => {
    for (const s of retailScenarios) expect(undeclaredReads(retailSurveyConfig, s)).toEqual([]);
  });
});
