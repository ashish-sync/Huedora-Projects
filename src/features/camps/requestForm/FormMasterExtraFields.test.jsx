import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FormMasterExtraFields } from './FormMasterExtraFields.jsx';
import { validateFieldValue } from '../../masters/formFieldRuntime.js';

const fields = [
  { key: 'ageBand', label: 'Patient Age Band', type: 'select', options: ['18-40', '40-60'], required: true },
  { key: 'campNote', label: 'Camp Note', type: 'text', helpText: 'Anything the team should know' },
  { key: 'busNeeded', label: 'Bus needed', type: 'checkbox' },
  { key: 'busStops', label: 'Bus stops', type: 'text', showWhen: { field: 'busNeeded', operator: 'eq', value: 'true' } },
];

describe('FormMasterExtraFields', () => {
  afterEach(() => cleanup());

  it('draws the extra fields under Additional details and reports changes by key', async () => {
    const onChange = vi.fn();
    render(<FormMasterExtraFields fields={fields} values={{}} onChange={onChange} />);
    expect(screen.getByRole('heading', { name: 'Additional details' })).toBeTruthy();
    expect(screen.getByText('Anything the team should know')).toBeTruthy();
    expect(screen.queryByText('Bus stops')).toBeNull();

    await userEvent.selectOptions(screen.getByRole('combobox'), '40-60');
    expect(onChange).toHaveBeenCalledWith('ageBand', '40-60');
    await userEvent.click(screen.getByRole('checkbox'));
    expect(onChange).toHaveBeenCalledWith('busNeeded', true);
  });

  it('shows a conditional field once its condition is met', () => {
    render(<FormMasterExtraFields fields={fields} values={{ busNeeded: true }} onChange={() => {}} />);
    expect(screen.getByText('Bus stops')).toBeTruthy();
  });

  it('draws nothing when the form has no extra fields', () => {
    const { container } = render(<FormMasterExtraFields fields={[]} values={{}} onChange={() => {}} />);
    expect(container.innerHTML).toBe('');
  });

  it('accepts only listed options for a dropdown', () => {
    expect(validateFieldValue(fields[0], '40-60')).toBe('');
    expect(validateFieldValue(fields[0], '90+')).toMatch(/listed options/);
  });
});
