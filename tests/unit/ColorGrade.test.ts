import { describe, expect, it } from 'vitest';
import { createWhiteBalanceMatrix } from '../../src/domain/lighting/WhiteBalance';
import {
  COLOR_GRADE_PRESETS,
  normalizeColorGradeSettings,
} from '../../src/domain/lighting/presets';

describe('Bradford white balance', () => {
  it('returns identity for neutral temperature and tint', () => {
    expect(Array.from(createWhiteBalanceMatrix(0, 0))).toEqual([1, 0, 0, 0, 1, 0, 0, 0, 1]);
  });

  it('produces finite matrices for warm, cool, and tint extremes', () => {
    for (const [temperature, tint] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      expect(Array.from(createWhiteBalanceMatrix(temperature, tint)).every(Number.isFinite)).toBe(true);
    }
  });
});

describe('normalizeColorGradeSettings', () => {
  it('preserves the natural grade defaults', () => {
    expect(normalizeColorGradeSettings()).toEqual(COLOR_GRADE_PRESETS.natural.settings);
  });

  it('clamps values to safe renderer ranges', () => {
    expect(normalizeColorGradeSettings({
      exposure: 20,
      contrast: -2,
      saturation: 4,
      brightness: -1,
      hueRotate: 360,
      sepia: 2,
      temperature: -3,
      tint: 3,
    })).toEqual({
      exposure: 4,
      contrast: 0,
      saturation: 2,
      brightness: 0,
      hueRotate: 180,
      sepia: 1,
      temperature: -1,
      tint: 1,
    });
  });

  it('replaces non-finite values with neutral defaults', () => {
    expect(normalizeColorGradeSettings({
      exposure: Number.NaN,
      contrast: Number.POSITIVE_INFINITY,
      saturation: Number.NEGATIVE_INFINITY,
      brightness: Number.NaN,
      hueRotate: Number.NaN,
      sepia: Number.POSITIVE_INFINITY,
      temperature: Number.NaN,
      tint: Number.NEGATIVE_INFINITY,
    })).toEqual(COLOR_GRADE_PRESETS.natural.settings);
  });

  it('keeps the existing color preset ids and provides white-balance defaults', () => {
    expect(Object.keys(COLOR_GRADE_PRESETS)).toEqual(['natural', 'cinema', 'vivid', 'mono']);
    expect(COLOR_GRADE_PRESETS.natural.settings.temperature).toBe(0);
    expect(COLOR_GRADE_PRESETS.natural.settings.tint).toBe(0);
  });
});

describe('createWhiteBalanceMatrix', () => {
  it('returns an identity transform for neutral white balance', () => {
    expect(Array.from(createWhiteBalanceMatrix(0, 0))).toEqual([1, 0, 0, 0, 1, 0, 0, 0, 1]);
  });

  it('warms the neutral axis when temperature is positive', () => {
    const matrix = createWhiteBalanceMatrix(1, 0);
    const white = [
      matrix[0] + matrix[3] + matrix[6],
      matrix[1] + matrix[4] + matrix[7],
      matrix[2] + matrix[5] + matrix[8],
    ];
    expect(white[0]).toBeGreaterThan(white[2]);
  });

  it('cools the neutral axis when temperature is negative', () => {
    const matrix = createWhiteBalanceMatrix(-1, 0);
    const white = [
      matrix[0] + matrix[3] + matrix[6],
      matrix[1] + matrix[4] + matrix[7],
      matrix[2] + matrix[5] + matrix[8],
    ];
    expect(white[2]).toBeGreaterThan(white[0]);
  });

  it('returns finite matrix values at extreme tint settings', () => {
    for (const value of [-1, 1]) {
      expect(Array.from(createWhiteBalanceMatrix(0.8, value)).every(Number.isFinite)).toBe(true);
    }
  });
});
