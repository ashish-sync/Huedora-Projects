import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import EngineeredBy from './EngineeredBy.jsx';
import { ENGINEERED_BY_LABEL, HUEDORA_WEBSITE_URL } from '../shared/brandAssets.js';

describe('EngineeredBy', () => {
  it('renders the HueDora credit with a semi-bold link to the official site', () => {
    render(<EngineeredBy />);
    expect(screen.getByLabelText(ENGINEERED_BY_LABEL)).toBeTruthy();
    const link = screen.getByRole('link', { name: 'HueDora & Co.' });
    expect(link).toBeTruthy();
    expect(link.getAttribute('href')).toBe(HUEDORA_WEBSITE_URL);
    expect(link.classList.contains('engineered-by__link')).toBe(true);
  });
});
