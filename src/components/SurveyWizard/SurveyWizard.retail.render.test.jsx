import 'fake-indexeddb/auto';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import '@/i18n';
import { retailSurveyConfig as cfg } from '@/config/luandaRetailSurvey';
import { resolveQuestions } from '@/surveys/engine/resolveQuestions';
import { PHOTO_VALUE, RETAIL_HAPPY } from '@/surveys/testHelpers.js';
import SurveyWizard from './SurveyWizard';

const OWNER = { ownerId: 'oid', tenantId: 't' };

function fakeEngine(answers, currentId, mode = 'questions') {
  const resolved = resolveQuestions(cfg, { answers });
  const ids = resolved.questions.map((q) => q.id);
  return {
    resolved, mode, total: ids.length, surveyId: 'sid-1',
    current: resolved.questions.find((q) => q.id === currentId) ?? null,
    currentIndex: ids.indexOf(currentId),
    setAnswer() {}, setOther() {}, goNext() {}, goBack() {}, jumpTo() {},
  };
}
const html = (engine) =>
  renderToStaticMarkup(<SurveyWizard config={cfg} engine={engine} onFinish={() => {}} owner={OWNER} />);

const fix = (accuracy_m) => ({
  status: 'captured', latitude: -8.84, longitude: 13.29, accuracy_m, captured_at: '2026-12-15T10:00:00Z',
});

describe('retail wizard render (smoke, Portuguese)', () => {
  it('renders the per-operator sales grid with progress and the visible fields only', () => {
    const out = html(fakeEngine(RETAIL_HAPPY, 'daily_sales:AFRICELL'));
    expect(out).toContain('Quais são as vendas diárias de Africell?');
    expect(out).toContain('2 de 2 operadoras preenchidas');
    expect(out).toContain('Recargas electrónicas (EVC)');
    expect(out).toContain('Cartões de raspar (SC)');
    expect(out).toContain('Cartões SIM vendidos por dia');
    const airtimeOnly = html(fakeEngine({ airtime_operators: ['UNITEL'], sim_operators: ['NONE'] }, 'daily_sales:UNITEL'));
    expect(airtimeOnly).not.toContain('Cartões SIM vendidos por dia');
  });

  it('renders numeric price with unit and numeric keypad', () => {
    const out = html(fakeEngine(RETAIL_HAPPY, 'sim_price:AFRICELL'));
    expect(out).toContain('inputMode="numeric"');
    expect(out).toContain('Kz');
  });

  it('renders the phone question with a telephone keypad and placeholder', () => {
    const out = html(fakeEngine(RETAIL_HAPPY, 'seller_phone'));
    expect(out).toContain('Número de telefone do vendedor');
    expect(out).toContain('inputMode="tel"');
    expect(out).toContain('placeholder="9XXXXXXXX"');
    expect(out).toContain('maxLength="9"');
  });

  it('renders GPS states: empty, good, moderate and insufficient accuracy', () => {
    expect(html(fakeEngine({}, 'gps'))).toContain('Capturar localização');
    const good = html(fakeEngine({ gps: fix(10) }, 'gps'));
    expect(good).toContain('Localização capturada');
    expect(good).toContain('Boa precisão');
    expect(good).toContain('Tentar novamente');
    expect(html(fakeEngine({ gps: fix(40) }, 'gps'))).toContain('Precisão moderada');
    expect(html(fakeEngine({ gps: fix(80) }, 'gps'))).toContain('Precisão insuficiente');
  });

  it('renders the photo question with guidance, empty and attached', () => {
    const empty = html(fakeEngine({}, 'branding_photo'));
    expect(empty).toContain('Tirar fotografia');
    expect(empty).toContain('Não inclua pessoas nem documentos de identificação');
    expect(empty).toContain('capture="environment"');
    const attached = html(fakeEngine({ branding_photo: PHOTO_VALUE }, 'branding_photo'));
    expect(attached).toContain('Fotografia anexada');
    expect(attached).toContain('Repetir fotografia');
  });

  it('renders the stock question with only "Sem stock" while D5 is pending', () => {
    const answers = {
      airtime_operators: ['UNITEL'], 'daily_sales:UNITEL': { evc_band: 'LT_5000', sc_band: 'LT_5000' },
    };
    const out = html(fakeEngine(answers, 'sc_stock:UNITEL'));
    expect(out).toContain('Sem stock');
    expect(out).not.toMatch(/\d+ ?Kz<\/span>/);
  });

  it('review screen shows formatted GPS, photo and grid', () => {
    const out = html(fakeEngine(RETAIL_HAPPY, 'sex', 'review'));
    expect(out).toContain('-8.8400, 13.2900 (±12 m)');
    expect(out).toContain('Fotografia anexada');
    expect(out).toContain('Cartões SIM vendidos por dia: 3');
    expect(out).not.toContain('[object');
  });
});

import { SyncStatusView } from './SyncStatusPanel';

describe('sync status panel (smoke, Portuguese)', () => {
  const row = (overall, type = 'luanda_retail') => ({ survey_id: overall, survey_type: type, completed_at: '2026-12-15T09:10:00Z', status: 'open', overall });
  const view = (rows, props = {}) => renderToStaticMarkup(<SyncStatusView rows={rows} others={0} enabled onSyncNow={() => {}} onExport={() => {}} {...props} />);

  it('shows each derived status in Portuguese and never says "Sincronizado" for open records', () => {
    const out = view(['saved_on_device', 'attachments_pending', 'retry_pending', 'action_required', 'conflict', 'syncing', 'sync_pending'].map((s) => row(s)));
    for (const label of ['Guardado no dispositivo', 'Anexos pendentes', 'Nova tentativa pendente', 'Requer intervenção', 'Conflito', 'A sincronizar', 'Sincronização pendente']) {
      expect(out).toContain(label);
    }
    expect(out).not.toContain('>Sincronizado<');
    expect(out).toContain('Exportar pendentes');
  });

  it('says sync is disabled when the flag is off and counts other accounts only', () => {
    const out = view([row('saved_on_device')], { enabled: false, others: 2 });
    expect(out).toContain('Sincronização desactivada');
    expect(out).not.toContain('Sincronizar agora');
    expect(out).toContain('2 registo(s) pendente(s) de outro utilizador');
  });

  it('empty queue', () => {
    expect(view([])).toContain('Sem inquéritos guardados');
  });
});
