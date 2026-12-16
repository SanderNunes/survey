import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import i18n from '@/i18n';
import QualityReview from './QualityReview';

await i18n.changeLanguage('pt');

describe('QualityReview (smoke, Portuguese)', () => {
  it('renders the explanation, the file picker and no data before a file is chosen', () => {
    const html = renderToStaticMarkup(<QualityReview />);
    expect(html).toContain('Revisão de qualidade');
    expect(html).toContain('não são enviados nem guardados');
    expect(html).toContain('nunca rejeições automáticas');
    expect(html).toContain('type="file"');
    expect(html).not.toContain('Sinalizados (');
  });
});
