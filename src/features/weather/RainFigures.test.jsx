import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import RainFigures from './RainFigures.jsx';

const red = (props) => {
  const { container } = render(<RainFigures {...props} />);
  return [...container.querySelectorAll('.ww-alert')].map((el) => el.textContent);
};

describe('RainFigures', () => {
  afterEach(cleanup);

  it('turns red only above 45% chance and above 5 mm/hour, each on its own', () => {
    expect(red({ chance: 45, mm: 5 })).toEqual([]);
    expect(red({ chance: 46, mm: 5 })).toEqual(['46%']);
    expect(red({ chance: 45, mm: 5.1 })).toEqual(['5.1 mm/h']);
    expect(red({ chance: 90, mm: 12 })).toEqual(['90%', '12 mm/h']);
    expect(red({ chance: null, mm: null })).toEqual([]);
  });
});
