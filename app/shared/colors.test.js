import { describe, expect, it } from 'vitest';
import { isHexColor } from './colors.js';

describe('isHexColor', () => {
  it('accepts #rrggbb in any case', () => {
    expect(isHexColor('#a1B2c3')).toBe(true);
  });

  it('rejects everything else', () => {
    for (const value of [null, undefined, '', 'red', '#abc', '#abcdeg', '#abcdef0', 123]) {
      expect(isHexColor(value)).toBe(false);
    }
  });
});
