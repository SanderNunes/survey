// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import i18n from '@/i18n';
import { customerSurveyConfig } from '@/config/luandaCustomerSurvey';
import { retailSurveyConfig } from '@/config/luandaRetailSurvey';
import { buildResultEnvelope } from '@/surveys/engine/resultEnvelope.js';
import { CUSTOMER_HAPPY, PHOTO_VALUE, RETAIL_HAPPY, resolveWith } from '@/surveys/testHelpers.js';
import { THEMES, computeTheme } from '@/surveys/admin/insights/themes.js';
import { CROSS_SPECS } from '@/surveys/admin/insights/crossTabs.js';
import AnalysisView from './AnalysisView.jsx';

const downloads = [];
vi.mock('./download.js', () => ({ downloadWorkbook: (sheets, name) => downloads.push({ sheets, name }), stamp: () => '2026-12-16' }));
afterEach(() => { cleanup(); downloads.length = 0; });

const mk = (cfg, type, id, answers) => ({ survey_id: id, survey_type: type, owner_id: 'o1', interviewer: 'Ana', started_at: '2026-12-15T10:00:00Z', completed_at: '2026-12-15T10:10:00Z', envelope: buildResultEnvelope(cfg, resolveWith(cfg, answers)) });
const records = [
  mk(customerSurveyConfig, 'luanda_customer', 'c1', CUSTOMER_HAPPY),
  mk(customerSurveyConfig, 'luanda_customer', 'c2', { ...CUSTOMER_HAPPY, municipality: 'BELAS', main_voice_operator: 'UNITEL' }),
  mk(retailSurveyConfig, 'luanda_retail', 'r1', { ...RETAIL_HAPPY, gps: { status: 'captured', latitude: -8.8, longitude: 13.2, accuracy_m: 10, captured_at: '2026-12-15T10:00:00Z' }, branding: ['AFRICELL'], branding_photo: PHOTO_VALUE, outlet_type: 'KIOSK' }),
];
const ui = (props = {}) => render(<I18nextProvider i18n={i18n}><AnalysisView records={records} onShowIds={props.onShowIds ?? (() => {})} filtersText="Hoje" /></I18nextProvider>);

describe('Análise: themes', () => {
  it('Portuguese: shows base, eligibility and the market-share caveat; no [object Object]', async () => {
    await i18n.changeLanguage('pt');
    ui();
    expect(screen.getByRole('button', { name: 'Por tema', pressed: true })).toBeTruthy();
    expect(screen.getAllByText(/Base: 2 entrevistas/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Quem entra/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/não são a quota de mercado/i).length).toBeGreaterThan(0);
    expect(document.body.textContent).not.toContain('[object Object]');
    expect(screen.getAllByText(/Amostra pequena/).length).toBeGreaterThan(0);
  });

  it('theme buttons are keyboard operable and switch the metrics', async () => {
    await i18n.changeLanguage('pt');
    ui();
    const satisfaction = screen.getByRole('button', { name: 'Satisfação' });
    satisfaction.focus();
    await userEvent.keyboard('{Enter}');
    expect(satisfaction.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getAllByText(/Média \(escala ordinal/).length).toBeGreaterThan(0);
  });

  it('clicking a bar drills down to the matching interviews', async () => {
    await i18n.changeLanguage('pt');
    const onShowIds = vi.fn();
    ui({ onShowIds });
    const card = screen.getByRole('region', { name: /Município/ });
    await userEvent.click(within(card).getAllByRole('button', { name: /Belas/ })[0]);
    expect(onShowIds).toHaveBeenCalledWith(['c2'], expect.stringContaining('Belas'));
  });

  it('every chart card offers table, expand, PNG and Excel, and keeps an accessible table', async () => {
    await i18n.changeLanguage('pt');
    ui();
    expect(screen.getAllByRole('button', { name: 'Exportar dados (Excel)' }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('button', { name: 'Exportar imagem PNG' }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('button', { name: 'Expandir gráfico' }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('table').length).toBeGreaterThan(0);
  });

  it('geography lists municipalities with no interviews', async () => {
    await i18n.changeLanguage('pt');
    ui();
    await userEvent.click(screen.getByRole('button', { name: 'Distribuição das entrevistas' }));
    expect(screen.getAllByText(/Talatona \(sem entrevistas\)/).length).toBe(2);
    expect(screen.getByText(/Não mede a cobertura da rede/)).toBeTruthy();
  });

  it('empty dataset shows an empty state, not zeros', async () => {
    await i18n.changeLanguage('pt');
    render(<I18nextProvider i18n={i18n}><AnalysisView records={[]} onShowIds={() => {}} filtersText="" /></I18nextProvider>);
    expect(screen.getByText(/Sem entrevistas para analisar/)).toBeTruthy();
  });
});

describe('Análise: cross-analysis', () => {
  it('shows row base, small-sample badge and drills down from a cell', async () => {
    await i18n.changeLanguage('pt');
    const onShowIds = vi.fn();
    ui({ onShowIds });
    await userEvent.click(screen.getByRole('button', { name: 'Cruzamentos' }));
    expect(screen.getAllByText('< 30').length).toBeGreaterThan(0);
    const table = screen.getByRole('table');
    await userEvent.click(within(table).getAllByRole('button')[0]);
    expect(onShowIds).toHaveBeenCalled();
    await userEvent.selectOptions(screen.getByRole('combobox'), 'branding_x_recsim');
    expect(screen.getAllByText(/Marca Africell visível/).length).toBeGreaterThan(0);
  });
});

describe('translations cover every key used', () => {
  const metricsOf = () => THEMES.filter((t) => t.survey).flatMap((t) => computeTheme(t, records));
  it.each(['pt', 'en', 'fr'])('%s has themes, eligibility, cross titles, derived titles and labels', async (lng) => {
    await i18n.changeLanguage(lng);
    const has = (k) => i18n.exists(k, { lng });
    for (const th of THEMES) { expect(has(`luanda.admin.insights.themes.${th.id}.title`)).toBe(true); expect(has(`luanda.admin.insights.themes.${th.id}.question`)).toBe(true); }
    for (const m of metricsOf()) {
      expect(has(`luanda.admin.insights.elig.${m.eligibleKey}`)).toBe(true);
      if (m.title.key) expect(has(`luanda.admin.insights.metrics.${m.title.key}`)).toBe(true);
      for (const r of m.rows ?? []) if (r.labelKey) expect(has(`luanda.admin.insights.labels.${r.labelKey}`)).toBe(true);
    }
    for (const s of CROSS_SPECS) expect(has(`luanda.admin.insights.cross.${s.id}`)).toBe(true);
    expect(i18n.t('luanda.admin.insights.base', { base: 1, answered: 1, missing: 0 })).not.toBe('luanda.admin.insights.base');
  });
  it('English and French really differ from Portuguese', async () => {
    const t = (lng, k) => i18n.t(k, { lng });
    expect(t('en', 'luanda.admin.insights.small')).not.toBe(t('pt', 'luanda.admin.insights.small'));
    expect(t('fr', 'luanda.admin.insights.small')).not.toBe(t('pt', 'luanda.admin.insights.small'));
  });
});
