import { describe, expect, it } from 'vitest';
import {
  clampAboveGroundDeltaY,
  computeMagneticSnap,
  computeScaleForTargetSize,
  metersToUnit,
  unitToMeters,
} from '../../src/domain/geometry/SnapMath';

describe('SnapMath', () => {
  it('converts accurately between meters and centimeters', () => {
    expect(metersToUnit(1.5, 'cm')).toBeCloseTo(150, 6);
    expect(metersToUnit(1.5, 'm')).toBe(1.5);
    expect(unitToMeters(250, 'cm')).toBeCloseTo(2.5, 6);
    expect(unitToMeters(2.5, 'm')).toBe(2.5);
  });

  it('clamps objects above ground plane y=0', () => {
    expect(clampAboveGroundDeltaY({ min: [0, -0.75, 0], max: [1, 0.25, 1] })).toBeCloseTo(0.75, 6);
    expect(clampAboveGroundDeltaY({ min: [0, 0.4, 0], max: [1, 1.4, 1] })).toBe(0);
  });

  it('aligns co-linear edges even when objects are separated', () => {
    const other = { min: [0, 0, 0] as [number, number, number], max: [2, 2, 2] as [number, number, number] };
    // Object sits far away on Z (z=10..12) but its min.x=0.18 is close to other.min.x=0
    const moving = { min: [0.18, -0.3, 10] as [number, number, number], max: [2.18, 1.7, 12] as [number, number, number] };
    const res = computeMagneticSnap(moving, [other], 0.3, 0);
    expect(res.snappedX).toBe(true);
    expect(res.delta[0]).toBeCloseTo(-0.18, 6);
    expect(res.clampedGroundY).toBe(true);
    expect(res.delta[1]).toBeCloseTo(0.3, 6);
    expect(res.guides.length).toBeGreaterThanOrEqual(1);
    expect(res.guides[0].axis).toBe('x');
  });

  it('computes safe scale for target dimension in meters', () => {
    expect(computeScaleForTargetSize(2, 1, 5)).toBeCloseTo(2.5, 6);
    expect(computeScaleForTargetSize(0, 1, 5)).toBe(1);
    expect(computeScaleForTargetSize(10, 1, 0.001, 0.02)).toBe(0.02);
  });
});
