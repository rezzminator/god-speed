import { describe, expect, it } from 'vitest';
import { inkOn } from '../plugins/god-speed/src/color';

describe('ink on the fill', () => {
  it.each([
    ['warning', 'inverseText'],
    ['claude', 'inverseText'],
    ['#ffffff', '#000000'],
    ['#000000', '#ffffff'],
    ['#ffbb00', '#000000'],
    ['#1e3a8a', '#ffffff'],
    // Black's contrast passes white's between #757575 and #767676.
    ['#767676', '#000000'],
    ['#757575', '#ffffff'],
  ])('%s takes %s', (fill, ink) => {
    expect(inkOn(fill)).toBe(ink);
  });
});
