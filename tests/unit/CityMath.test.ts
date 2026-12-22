import { describe, expect, it } from 'vitest';
import {
  computeSnappedRoadPosition,
  generateGridArray,
  generateLinearArray,
  snapToGrid,
} from '../../src/domain/city/CityMath';
import { createDefaultTransform, type SceneEntity } from '../../src/domain/scene/types';

describe('CityMath', () => {
  it('snaps coordinates accurately to grid step', () => {
    expect(snapToGrid([1.24, 0, -2.76], 0.5)).toEqual([1.0, 0, -3.0]);
  });

  it('generates linear and grid array transforms', () => {
    const base = createDefaultTransform(0, 0, 0);
    const lin = generateLinearArray(base, 3, 4.0, 'z');
    expect(lin.map((t) => t.position[2])).toEqual([4, 8, 12]);

    const grid = generateGridArray(base, 2, 2, 4, 4);
    expect(grid).toHaveLength(3);
  });

  it('snaps a nearby straight road edge to an existing road', () => {
    const r1: SceneEntity = {
      id: 'r1', name: 'R1', category: 'street', templateId: 'road.straight',
      color: '#334155', visible: true, transform: createDefaultTransform(0, 0, 0),
    };
    const r2: SceneEntity = {
      id: 'r2', name: 'R2', category: 'street', templateId: 'road.straight',
      color: '#334155', visible: true, transform: createDefaultTransform(0.3, 0, 4.4),
    };
    const snapped = computeSnappedRoadPosition(r2, [r1, r2], 2.5);
    expect(snapped).not.toBeNull();
    expect(snapped![0]).toBeCloseTo(0, 3);
    expect(snapped![2]).toBeCloseTo(4, 3);
  });
});
