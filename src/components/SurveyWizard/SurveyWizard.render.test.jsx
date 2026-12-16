import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import '@/i18n';
import { customerSurveyConfig as cfg } from '@/config/luandaCustomerSurvey';
import { resolveQuestions } from '@/surveys/engine/resolveQuestions';
import { CUSTOMER_HAPPY } from '@/surveys/testHelpers.js';
import SurveyWizard from './SurveyWizard';

// Smoke test: every renderer and the review screen render without throwing,
// in Portuguese, from a fake engine object (no DOM available in this repo's test env).
function fakeEngine(answers, currentId, mode = 'questions') {
  const resolved = resolveQuestions(cfg, { answers });
  const ids = resolved.questions.map((q) => q.id);
  return {
    resolved, mode, total: ids.length,
    current: resolved.questions.find((q) => q.id === currentId) ?? null,
    currentIndex: ids.indexOf(currentId),
    setAnswer() {}, setOther() {}, goNext() {}, goBack() {}, jumpTo() {},
  };
}

const html = (engine) =>
  renderToStaticMarkup(<SurveyWizard config={cfg} engine={engine} onFinish={() => {}} />);

describe('SurveyWizard render (smoke)', () => {
  it('renders each question type in Portuguese', () => {
    const cases = {
      neighbourhood: 'Bairro',                       // TXT
      sex: 'Masculino',                              // SC radio cards
      municipality: 'Kilamba Kiaxi',                 // SC (8 options => select)
      known_operators: 'Pode seleccionar várias',    // MC
      'satisfaction:UNITEL': 'Muito satisfeito',     // LIK
      payment_accounts: 'Esta opção exclui as outras', // MC exclusive hint
    };
    for (const [id, expected] of Object.entries(cases)) {
      const out = html(fakeEngine(CUSTOMER_HAPPY, id));
      expect(out, id).toContain(expected);
      expect(out, id).toContain('Pergunta ');
    }
  });

  it('renders the review screen with labels, not codes, and the finish button', () => {
    const out = html(fakeEngine(CUSTOMER_HAPPY, 'sex', 'review'));
    expect(out).toContain('Rever respostas');
    expect(out).toContain('Concluir inquérito');
    expect(out).toContain('Muito satisfeito');
    expect(out).not.toContain('NETWORK_QUALITY');
  });

  it('shows the unanswered state and a disabled finish button when incomplete', () => {
    const out = html(fakeEngine({ sex: 'M' }, 'sex', 'review'));
    expect(out).toContain('Sem resposta');
    expect(out).toMatch(/<button[^>]*disabled[^>]*>[^<]*(<svg[^>]*>.*?<\/svg>)?Concluir inquérito/);
  });
});
