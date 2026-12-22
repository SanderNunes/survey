import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import i18n from '@/i18n';
import { customerSurveyConfig } from '@/config/luandaCustomerSurvey';
import { buildResultEnvelope } from '@/surveys/engine/resultEnvelope.js';
import { CUSTOMER_HAPPY, resolveWith } from '@/surveys/testHelpers.js';
import { EMPTY_FILTERS, facets } from '@/surveys/admin/filters';
import FilterBar from './FilterBar';
import SummaryView from './SummaryView';
import RecordsView from './RecordsView';
import AnswersView from './AnswersView';
import RecordDetail from './RecordDetail';

await i18n.changeLanguage('pt');
const env = buildResultEnvelope(customerSurveyConfig, resolveWith(customerSurveyConfig, CUSTOMER_HAPPY));
const now = new Date().toISOString();
const records = [
  { survey_id: 'a1', survey_type: 'luanda_customer', owner_id: 'o1', interviewer: 'Ana', started_at: now, completed_at: now, envelope: env },
  { survey_id: 'a2', survey_type: 'luanda_customer', owner_id: 'o2', interviewer: 'Rui', started_at: now, completed_at: now, envelope: env },
];
const flags = new Map([['a1', [{ code: 'short_duration', message: 'Entrevista muito curta', detail: '30 s' }]]]);
const wrap = (el) => renderToStaticMarkup(<I18nextProvider i18n={i18n}>{el}</I18nextProvider>);
const clean = (h) => { expect(h).not.toContain('[object Object]'); expect(h).not.toContain('undefined'); };

describe('admin Luanda views', () => {
  it('filter bar shows counts, chips and municipality/interviewer options', () => {
    const h = wrap(<FilterBar filters={{ ...EMPTY_FILTERS, preset: 'today' }} setFilters={() => {}} facets={facets(records)} count={2} total={2} />);
    for (const w of ['Filtros', '2 de 2', 'Hoje', '7 dias', 'Só sinalizados', 'Ana (1)', 'Luanda (2)']) expect(h).toContain(w);
    clean(h);
  });
  it('summary has KPIs, per-day bars and clickable breakdowns', () => {
    const h = wrap(<SummaryView records={records} flags={flags} data={{ unreadable: [], conflicts: [] }} onPick={() => {}} />);
    for (const w of ['Total', 'Últimos 7 dias', 'Entrevistas por município', 'Entrevistadores ativos', 'Hoje']) expect(h).toContain(w);
    clean(h);
  });
  it('records table shows flags, preview and an empty state with clear action', () => {
    const h = wrap(<RecordsView records={records} flags={flags} onOpen={() => {}} onClear={() => {}} />);
    expect(h).toContain('Entrevista demasiado curta');
    expect(h).toContain('Clientes');
    clean(h);
    expect(wrap(<RecordsView records={[]} flags={flags} onOpen={() => {}} onClear={() => {}} />)).toContain('Limpar filtros');
  });
  it('answers view lists questions and a distribution', () => {
    const h = wrap(<AnswersView records={records} onShowIds={() => {}} />);
    expect(h).toContain('2 respostas');
    expect(h).toContain('100%');
    clean(h);
  });
  it('record detail has flags, search, navigation and labelled answers', () => {
    const h = wrap(<RecordDetail record={records[0]} flags={flags.get('a1')} index={{ list: 'x', id: 1, photoName: null }} api={{}} position="1 / 2" onPrev={null} onNext={() => {}} onClose={() => {}} />);
    for (const w of ['Requer revisão', 'Entrevista demasiado curta', '30 s', '1 / 2', 'Município', 'Luanda', 'Copiar id']) expect(h).toContain(w);
    clean(h);
  });
});
