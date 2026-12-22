import type { Vec3 } from '../scene/types';

export type MeasurementUnit = 'm' | 'cm';

export interface AABB {
  min: Vec3;
  max: Vec3;
}

export interface SnapGuide {
  axis: 'x' | 'z';
  position: number;
  kind: 'min' | 'max' | 'center' | 'flush';
  from: Vec3;
  to: Vec3;
}

export interface MagneticSnapResult {
  delta: Vec3;
  snappedX: boolean;
  snappedZ: boolean;
  clampedGroundY: boolean;
  guides: SnapGuide[];
}

export function metersToUnit(meters: number, unit: MeasurementUnit): number {
  return unit === 'cm' ? meters * 100 : meters;
}

export function unitToMeters(value: number, unit: MeasurementUnit): number {
  return unit === 'cm' ? value / 100 : value;
}

/**
 * Ensures an object's world AABB bottom never sinks below groundLevel (default y = 0).
 * Returns the vertical delta to apply (0 if already above ground).
 */
export function clampAboveGroundDeltaY(box: AABB, groundLevel = 0): number {
  return box.min[1] < groundLevel ? groundLevel - box.min[1] : 0;
}

/**
 * Computes co-linear edge/center magnetic snap between a moving AABB and other static AABBs
 * on X and Z axes — works even when objects are separated in space.
 * Also clamps bottom face to y >= groundLevel so objects never sink underground.
 */
export function computeMagneticSnap(
  movingBox: AABB,
  otherBoxes: AABB[],
  tolerance = 0.25,
  groundLevel = 0
): MagneticSnapResult {
  const groundDeltaY = clampAboveGroundDeltaY(movingBox, groundLevel);
  const clampedGroundY = groundDeltaY > 1e-6;

  const movMinX = movingBox.min[0];
  const movMaxX = movingBox.max[0];
  const movCenX = (movMinX + movMaxX) * 0.5;
  const movMinZ = movingBox.min[2];
  const movMaxZ = movingBox.max[2];
  const movCenZ = (movMinZ + movMaxZ) * 0.5;

  let bestAbsX = tolerance;
  let bestDeltaX = 0;
  let snappedX = false;
  let bestGuideX: SnapGuide | null = null;

  let bestAbsZ = tolerance;
  let bestDeltaZ = 0;
  let snappedZ = false;
  let bestGuideZ: SnapGuide | null = null;

  const guideY = Math.max(groundLevel + 0.02, movingBox.min[1] + groundDeltaY + 0.02);

  for (const other of otherBoxes) {
    const oMinX = other.min[0];
    const oMaxX = other.max[0];
    const oCenX = (oMinX + oMaxX) * 0.5;
    const oMinZ = other.min[2];
    const oMaxZ = other.max[2];
    const oCenZ = (oMinZ + oMaxZ) * 0.5;

    const xCandidates: Array<{ delta: number; pos: number; kind: SnapGuide['kind'] }> = [
      { delta: oMinX - movMinX, pos: oMinX, kind: 'min' },
      { delta: oMaxX - movMaxX, pos: oMaxX, kind: 'max' },
      { delta: oCenX - movCenX, pos: oCenX, kind: 'center' },
      { delta: oMaxX - movMinX, pos: oMaxX, kind: 'flush' },
      { delta: oMinX - movMaxX, pos: oMinX, kind: 'flush' },
    ];

    for (const c of xCandidates) {
      const abs = Math.abs(c.delta);
      if (abs <= bestAbsX) {
        bestAbsX = abs;
        bestDeltaX = c.delta;
        snappedX = true;
        const zStart = Math.min(movMinZ, oMinZ) - 0.5;
        const zEnd = Math.max(movMaxZ, oMaxZ) + 0.5;
        bestGuideX = {
          axis: 'x',
          position: c.pos,
          kind: c.kind,
          from: [c.pos, guideY, zStart],
          to: [c.pos, guideY, zEnd],
        };
      }
    }

    const zCandidates: Array<{ delta: number; pos: number; kind: SnapGuide['kind'] }> = [
      { delta: oMinZ - movMinZ, pos: oMinZ, kind: 'min' },
      { delta: oMaxZ - movMaxZ, pos: oMaxZ, kind: 'max' },
      { delta: oCenZ - movCenZ, pos: oCenZ, kind: 'center' },
      { delta: oMaxZ - movMinZ, pos: oMaxZ, kind: 'flush' },
      { delta: oMinZ - movMaxZ, pos: oMinZ, kind: 'flush' },
    ];

    for (const c of zCandidates) {
      const abs = Math.abs(c.delta);
      if (abs <= bestAbsZ) {
        bestAbsZ = abs;
        bestDeltaZ = c.delta;
        snappedZ = true;
        const xStart = Math.min(movMinX, oMinX) - 0.5;
        const xEnd = Math.max(movMaxX, oMaxX) + 0.5;
        bestGuideZ = {
          axis: 'z',
          position: c.pos,
          kind: c.kind,
          from: [xStart, guideY, c.pos],
          to: [xEnd, guideY, c.pos],
        };
      }
    }
  }

  const guides: SnapGuide[] = [];
  if (bestGuideX) guides.push(bestGuideX);
  if (bestGuideZ) guides.push(bestGuideZ);

  return {
    delta: [bestDeltaX, groundDeltaY, bestDeltaZ],
    snappedX,
    snappedZ,
    clampedGroundY,
    guides,
  };
}

/**
 * Given current box size, current scale on one axis, and a new desired size in meters,
 * returns the safe new scale value clamped above a tiny positive floor.
 */
export function computeScaleForTargetSize(
  currentSizeMeters: number,
  currentScaleAxis: number,
  targetSizeMeters: number,
  minScale = 0.02
): number {
  if (!Number.isFinite(currentSizeMeters) || currentSizeMeters <= 1e-6) {
    return Math.max(minScale, currentScaleAxis);
  }
  if (!Number.isFinite(targetSizeMeters) || targetSizeMeters <= 0) {
    return Math.max(minScale, currentScaleAxis);
  }
  return Math.max(minScale, currentScaleAxis * (targetSizeMeters / currentSizeMeters));
}
