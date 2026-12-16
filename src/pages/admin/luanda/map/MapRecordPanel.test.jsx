// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@/i18n';

vi.mock('../PhotoThumb', () => ({ default: () => <div data-testid="photo" /> }));
vi.mock('../PhotoLightbox', () => ({ default: () => null }));

import MapRecordPanel from './MapRecordPanel';

const point = {
  survey_id: 's1', surveyType: 'luanda_retail', lat: -8.84, lng: 13.23, accuracy_m: 12, accuracyBand: 'high',
  outletType: { code: 'SHOP', label: 'Loja' }, municipality: 'Belas', operators: ['UNITEL'],
  brands: [{ code: 'UNITEL', label: 'Unitel' }], interviewer: '<b>Ana</b>', completed_at: '2026-12-10T10:00:00Z', record: { survey_id: 's1' },
};

afterEach(cleanup);

describe('MapRecordPanel', () => {
  const setup = (over = {}) => {
    const props = { point, entry: null, api: {}, onClose: vi.fn(), onOpen: vi.fn(), onCenter: vi.fn(), ...over };
    render(<MapRecordPanel {...props} />);
    return props;
  };

  it('opens the record, centres and closes', () => {
    const p = setup();
    fireEvent.click(screen.getByRole('button', { name: /view full record/i }));
    expect(p.onOpen).toHaveBeenCalledWith(point.record);
    fireEvent.click(screen.getByRole('button', { name: /centre/i }));
    expect(p.onCenter).toHaveBeenCalledWith(point);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(p.onClose).toHaveBeenCalled();
  });

  it('copies coordinates', async () => {
    const writeText = vi.fn().mockResolvedValue();
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    setup();
    fireEvent.click(screen.getByRole('button', { name: /copy/i }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith('-8.840000, 13.230000'));
  });

  it('renders survey text as plain text, never HTML', () => {
    setup();
    expect(screen.getByText('<b>Ana</b>')).toBeTruthy();
    expect(document.querySelector('aside b')).toBeNull();
  });
});
