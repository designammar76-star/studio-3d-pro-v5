import { describe, expect, it } from 'vitest';
import { FrameMetrics } from '../../src/engine/diagnostics/FrameMetrics';

describe('FrameMetrics', () => {
  it('returns zero metrics before samples are recorded', () => {
    expect(new FrameMetrics().snapshot()).toEqual({ frameTimeMs: 0, fps: 0 });
  });

  it('calculates average frame interval and approximate FPS', () => {
    const metrics = new FrameMetrics(4);
    metrics.record(16);
    metrics.record(20);
    expect(metrics.snapshot().frameTimeMs).toBe(18);
    expect(metrics.snapshot().fps).toBeCloseTo(1000 / 18);
  });

  it('keeps only the most recent samples after capacity is reached', () => {
    const metrics = new FrameMetrics(3);
    [10, 20, 30, 40].forEach((value) => metrics.record(value));
    expect(metrics.snapshot().frameTimeMs).toBe(30);
  });

  it('ignores invalid and non-positive intervals', () => {
    const metrics = new FrameMetrics(3);
    [0, -1, Number.NaN, Number.POSITIVE_INFINITY, 16].forEach((value) => metrics.record(value));
    expect(metrics.snapshot()).toEqual({ frameTimeMs: 16, fps: 62.5 });
  });

  it('resets all collected samples', () => {
    const metrics = new FrameMetrics(2);
    metrics.record(16);
    metrics.reset();
    expect(metrics.snapshot()).toEqual({ frameTimeMs: 0, fps: 0 });
  });

  it('rejects an invalid capacity', () => {
    expect(() => new FrameMetrics(0)).toThrow(RangeError);
    expect(() => new FrameMetrics(1.5)).toThrow(RangeError);
  });
});
