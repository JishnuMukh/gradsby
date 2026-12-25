import { describe, expect, it } from 'vitest';
import { pellIntensity, pellStatus, scheduledPell, termPell } from '../../../src/core/finance';

describe('scheduledPell', () => {
  it.each([
    [-1500, 7395],
    [0, 7395],
    [2, 7395],
    [3, 7390],
    [2500, 4895],
    [6655, 740],
    [6656, 0],
    [14_789, 0],
    [14_790, 0],
  ])('SAI %i gives $%i', (sai, expected) => {
    expect(scheduledPell(sai)).toBe(expected);
  });

  it('separates awards that need a minimum check from ineligible ones', () => {
    expect(pellStatus(6655)).toBe('eligible');
    expect(pellStatus(6656)).toBe('minimum-check');
    expect(pellStatus(14_789)).toBe('minimum-check');
    expect(pellStatus(14_790)).toBe('ineligible');
  });
});

describe('pellIntensity', () => {
  it.each([
    [0, 0],
    [1, 8],
    [6, 50],
    [7, 58],
    [10.5, 88],
    [11, 92],
    [12, 100],
    [18, 100],
  ])('%d credits is %i%%', (credits, expected) => {
    expect(pellIntensity(credits, 12)).toBe(expected);
  });
});

describe('termPell', () => {
  it('pays two full terms that add up to the yearly award', () => {
    expect(termPell(7395, 15, 12) * 2).toBe(7395);
  });

  it('scales by intensity', () => {
    expect(termPell(7395, 6, 12)).toBe(1848.75);
    expect(termPell(4895, 11, 12)).toBe(2251.7);
  });
});
