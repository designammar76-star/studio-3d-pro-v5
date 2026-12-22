import { describe, expect, it } from 'vitest';
import {
  buildMeasureResult,
  computeBoundingDimensions,
  computeDelta3D,
  computeDistance3D,
  formatMetric,
} from '../../src/domain/geometry/MeasureMath';

describe('MeasureMath', () => {
  it('computes 3D Euclidean distance accurately', () => {
    expect(computeDistance3D([0, 0, 0], [3, 4, 0])).toBeCloseTo(5, 6);
    expect(computeDistance3D([-1, -2, -2], [2, 2, 10])).toBeCloseTo(13, 6);
  });

  it('returns 0 for identical points', () => {
    expect(computeDistance3D([2, 3, 4], [2, 3, 4])).toBe(0);
  });

  it('computes signed axis deltas', () => {
    expect(computeDelta3D([1, 2, 3], [4, 0, 5])).toEqual([3, -2, 2]);
  });

  it('builds a decoupled MeasureResult object', () => {
    const start: [number, number, number] = [0, 0, 0];
    const end: [number, number, number] = [0, 2, 0];
    const res = buildMeasureResult(start, end);
    expect(res.distance).toBe(2);
    expect(res.delta).toEqual([0, 2, 0]);
    start[0] = 99;
    expect(res.start[0]).toBe(0);
  });

  it('computes bounding dimensions clamping negatives to 0', () => {
    expect(computeBoundingDimensions([-1, 0, -2], [3, 4, 2])).toEqual({
      width: 4,
      height: 4,
      depth: 4,
    });
    expect(computeBoundingDimensions([5, 5, 5], [1, 1, 1])).toEqual({
      width: 0,
      height: 0,
      depth: 0,
    });
  });

  it('formats meters and centimeters cleanly', () => {
    expect(formatMetric(2.345)).toBe('2.35 م');
    expect(formatMetric(0.45)).toBe('45.0 سم');
    expect(formatMetric(0)).toBe('0.00 م');
    expect(formatMetric(-1)).toBe('0.00 م');
  });
});
