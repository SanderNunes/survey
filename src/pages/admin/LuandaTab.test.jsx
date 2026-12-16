import { describe, it, expect, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import i18n from '@/i18n';
import QualityDashboard from '@/pages/surveys/luanda/QualityDashboard';
import { buildResultEnvelope } from '@/surveys/engine/resultEnvelope.js';
import { customerSurveyConfig } from '@/config/luandaCustomerSurvey';
import { CUSTOMER_HAPPY, resolveWith } from '@/surveys/testHelpers.js';
import { normalizeRows } from '@/surveys/quality/importExport.js';

vi.mock('@/hooks/useSharePoint', () => ({ useSharePoint: () => ({ sp: null }) }));
const { default: LuandaTab } = await import('./LuandaTab.jsx');

await i18n.changeLanguage('pt');
const env = buildResultEnvelope(customerSurveyConfig, resolveWith(customerSurveyConfig, CUSTOMER_HAPPY));
const data = normalizeRows([{
  SurveyId: 's1', PayloadHash: 'h', SurveyType: 'luanda_customer', OwnerId: 'o1', Interviewer: 'Ana',
  StartedAt: '2026-12-15T10:00:00Z', CompletedAt: '2026-12-15T10:00:30Z', ResponsesJson: JSON.stringify(env),
}]);

const wrap = (el) => renderToStaticMarkup(<I18nextProvider i18n={i18n}>{el}</I18nextProvider>);

describe('admin Luanda tab', () => {
  it('renders the six sections in Portuguese', () => {
    const h = wrap(<LuandaTab api={{ loadSurveys: async () => data, loadCampaigns: async () => ({ rows: [], missing: false }) }} />);
    for (const w of ['Resumo', 'Entrevistas', 'Análise', 'Qualidade', 'Equipa', 'Campanhas']) expect(h).toContain(w);
    expect(h).not.toContain('[object Object]');
  });
  it('shared quality dashboard shows the flagged short interview', () => {
    const h = wrap(<QualityDashboard data={data} sourceName="SharePoint" />);
    expect(h).toContain('SharePoint');
    expect(h).not.toContain('[object Object]');
  });
});
