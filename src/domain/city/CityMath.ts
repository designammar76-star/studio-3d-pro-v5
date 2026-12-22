import type { SceneEntity, TransformData, Vec3 } from '../scene/types';
import { cloneTransform } from '../scene/types';

export function snapValue(value: number, step: number): number {
  if (step <= 0) return value;
  return Math.round(value / step) * step;
}

export function snapToGrid(pos: Vec3, step = 0.5): Vec3 {
  return [snapValue(pos[0], step), pos[1], snapValue(pos[2], step)];
}

/**
 * Generates linear array transforms using P_i = P_0 + i * spacing * dir.
 */
export function generateLinearArray(
  baseTransform: TransformData,
  count: number,
  spacing: number,
  axis: 'x' | 'z' = 'z'
): TransformData[] {
  const results: TransformData[] = [];
  for (let i = 1; i <= count; i++) {
    const next = cloneTransform(baseTransform);
    if (axis === 'x') next.position[0] += i * spacing;
    else next.position[2] += i * spacing;
    results.push(next);
  }
  return results;
}

/**
 * Generates grid array offsets excluding the origin cell (0,0).
 */
export function generateGridArray(
  baseTransform: TransformData,
  cols: number,
  rows: number,
  spacingX: number,
  spacingZ: number
): TransformData[] {
  const results: TransformData[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (r === 0 && c === 0) continue;
      const next = cloneTransform(baseTransform);
      next.position[0] += c * spacingX;
      next.position[2] += r * spacingZ;
      results.push(next);
    }
  }
  return results;
}

export interface RoadEdgePort {
  entityId: string;
  position: Vec3;
  yawRad: number;
}

const ROAD_LOCAL_PORTS: Record<string, Array<{ x: number; z: number; yawOffset: number }>> = {
  'road.straight': [
    { x: 0, z: -2.0, yawOffset: 0 },
    { x: 0, z: 2.0, yawOffset: 0 },
  ],
  'road.crossX': [
    { x: 0, z: -2.0, yawOffset: 0 },
    { x: 0, z: 2.0, yawOffset: 0 },
    { x: -2.0, z: 0, yawOffset: Math.PI / 2 },
    { x: 2.0, z: 0, yawOffset: Math.PI / 2 },
  ],
  'road.crossT': [
    { x: -2.0, z: 0, yawOffset: Math.PI / 2 },
    { x: 2.0, z: 0, yawOffset: Math.PI / 2 },
    { x: 0, z: 2.0, yawOffset: 0 },
  ],
  'road.crossY': [
    { x: 0, z: 2.6, yawOffset: 0 },
    { x: 2.13, z: -1.49, yawOffset: (125 * Math.PI) / 180 },
    { x: -2.13, z: -1.49, yawOffset: (-125 * Math.PI) / 180 },
  ],
};

function rotateLocalXZ(x: number, z: number, yaw: number): [number, number] {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return [c * x + s * z, -s * x + c * z];
}

export function getWorldRoadPorts(entity: SceneEntity): RoadEdgePort[] {
  const local = ROAD_LOCAL_PORTS[entity.templateId];
  if (!local) return [];
  const yaw = entity.transform.rotation[1];
  return local.map((p) => {
    const [rx, rz] = rotateLocalXZ(p.x * entity.transform.scale[0], p.z * entity.transform.scale[2], yaw);
    return {
      entityId: entity.id,
      position: [entity.transform.position[0] + rx, entity.transform.position[1], entity.transform.position[2] + rz],
      yawRad: yaw + p.yawOffset,
    };
  });
}

/**
 * Finds the nearest compatible road edge port within snapRadius and returns
 * the snapped world position for the target entity.
 */
export function computeSnappedRoadPosition(
  target: SceneEntity,
  others: SceneEntity[],
  snapRadius = 2.5
): Vec3 | null {
  const targetPorts = getWorldRoadPorts(target);
  if (targetPorts.length === 0) return null;

  let bestDist = snapRadius;
  let bestDelta: [number, number] | null = null;

  for (const other of others) {
    if (other.id === target.id || !other.visible) continue;
    const otherPorts = getWorldRoadPorts(other);
    for (const op of otherPorts) {
      for (const tp of targetPorts) {
        const dx = op.position[0] - tp.position[0];
        const dz = op.position[2] - tp.position[2];
        const dist = Math.hypot(dx, dz);
        if (dist < bestDist && dist > 0.01) {
          bestDist = dist;
          bestDelta = [dx, dz];
        }
      }
    }
  }

  if (!bestDelta) return null;
  return [
    target.transform.position[0] + bestDelta[0],
    target.transform.position[1],
    target.transform.position[2] + bestDelta[1],
  ];
}
