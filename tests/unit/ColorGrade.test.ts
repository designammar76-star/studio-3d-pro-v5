import { describe, expect, it } from 'vitest';
import {
  COLOR_GRADE_PRESETS,
  normalizeColorGradeSettings,
} from '../../src/domain/lighting/presets';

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
