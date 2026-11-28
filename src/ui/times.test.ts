import { describe, expect, it } from 'vitest';
import { average, best, formatTime, randomScramble } from './times';

describe('nivel 4: cronómetro', () => {
  it('formatea con décimas', () => {
    expect(formatTime(23456)).toBe('23,4 s');
    expect(formatTime(65300)).toBe('1:05,3');
    expect(formatTime(0)).toBe('0,0 s');
  });
  it('mejor tiempo y media de los 5 últimos', () => {
    const t = [9000, 8000, 12000, 7000, 10000, 11000].map((ms) => ({ ms, at: '' }));
    expect(best(t)).toBe(7000);
    expect(average(t)).toBe((8000 + 12000 + 7000 + 10000 + 11000) / 5);
    expect(best([])).toBeNull();
  });
  it('la mezcla no repite la misma cara seguida', () => {
    const s = randomScramble(40);
    expect(s).toHaveLength(40);
    for (let i = 1; i < s.length; i++) expect(s[i][0]).not.toBe(s[i - 1][0]);
  });
});
