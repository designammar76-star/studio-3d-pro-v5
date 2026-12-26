export interface FrameMetricsSnapshot {
  frameTimeMs: number;
  fps: number;
}

/**
 * Fixed-size rolling frame interval sampler.
 * Uses a typed ring buffer to avoid per-frame allocations and array shifting.
 */
export class FrameMetrics {
  private readonly samples: Float32Array;
  private nextIndex = 0;
  private count = 0;

  constructor(readonly capacity = 60) {
    if (!Number.isInteger(capacity) || capacity < 1) {
      throw new RangeError('Frame metrics capacity must be a positive integer.');
    }
    this.samples = new Float32Array(capacity);
  }

  record(intervalMs: number): void {
    if (!Number.isFinite(intervalMs) || intervalMs <= 0) return;
    this.samples[this.nextIndex] = intervalMs;
    this.nextIndex = (this.nextIndex + 1) % this.capacity;
    this.count = Math.min(this.count + 1, this.capacity);
  }

  snapshot(): FrameMetricsSnapshot {
    if (this.count === 0) return { frameTimeMs: 0, fps: 0 };

    let total = 0;
    for (let i = 0; i < this.count; i += 1) total += this.samples[i];
    const frameTimeMs = total / this.count;
    return {
      frameTimeMs,
      fps: frameTimeMs > 0 ? 1000 / frameTimeMs : 0,
    };
  }

  reset(): void {
    this.samples.fill(0);
    this.nextIndex = 0;
    this.count = 0;
  }
}
