import type { Vec3 } from '../scene/types';
import type { MeasurementUnit } from './SnapMath';

export interface MeasureResult {
  start: Vec3;
  end: Vec3;
  distance: number;
  delta: Vec3;
}

export interface BoundingDimensions {
  width: number;
  height: number;
  depth: number;
}

/**
 * Pure 3D distance between two world-space points.
 * Zero framework or WebGL dependencies.
 */
export function computeDistance3D(a: Vec3, b: Vec3): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const dz = b[2] - a[2];
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

/**
 * Signed axis-aligned deltas (end - start).
 */
export function computeDelta3D(a: Vec3, b: Vec3): Vec3 {
  return [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
}

export function buildMeasureResult(start: Vec3, end: Vec3): MeasureResult {
  return {
    start: [start[0], start[1], start[2]],
    end: [end[0], end[1], end[2]],
    distance: computeDistance3D(start, end),
    delta: computeDelta3D(start, end),
  };
}

/**
 * Computes axis-aligned dimensions from min/max corners.
 */
export function computeBoundingDimensions(min: Vec3, max: Vec3): BoundingDimensions {
  return {
    width: Math.max(0, max[0] - min[0]),
    height: Math.max(0, max[1] - min[1]),
    depth: Math.max(0, max[2] - min[2]),
  };
}

/**
 * Human-readable metric formatting respecting user-selected unit (m / cm).
 */
export function formatMetric(meters: number, unit?: MeasurementUnit): string {
  if (!Number.isFinite(meters) || meters < 0) return unit === 'cm' ? '0.0 سم' : '0.00 م';
  if (unit === 'cm') return `${(meters * 100).toFixed(1)} سم`;
  if (unit === 'm') return `${meters.toFixed(2)} م`;
  if (meters < 1.0 && meters > 0) {
    return `${(meters * 100).toFixed(1)} سم`;
  }
  return `${meters.toFixed(2)} م`;
}

export function formatDimensions(dims: BoundingDimensions, unit: MeasurementUnit): string {
  const factor = unit === 'cm' ? 100 : 1;
  const suffix = unit === 'cm' ? 'سم' : 'م';
  const dec = unit === 'cm' ? 1 : 2;
  return `${(dims.width * factor).toFixed(dec)}×${(dims.height * factor).toFixed(dec)}×${(dims.depth * factor).toFixed(dec)} ${suffix}`;
}
