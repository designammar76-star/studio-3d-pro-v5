import type { AABB } from '../geometry/SnapMath';
import type { Vec3 } from '../scene/types';

export interface WalkState {
  position: Vec3; // feet position on world Y
  velocityY: number;
  grounded: boolean;
  eyeHeight: number;
  radius: number;
  maxStepHeight: number;
}

export interface WalkInput {
  forward: number; // -1..1
  strafe: number; // -1..1
  jump: boolean;
  yaw: number; // radians
  dt: number; // seconds
}

const GRAVITY = 18.0;
const JUMP_SPEED = 6.2;
const WALK_SPEED = 4.6;

export function createDefaultWalkState(x = 0, z = 6): WalkState {
  return {
    position: [x, 0, z],
    velocityY: 0,
    grounded: true,
    eyeHeight: 1.65,
    radius: 0.36,
    maxStepHeight: 0.58,
  };
}

/**
 * Pure fixed-timestep first-person walker physics:
 * - Horizontal movement with AABB wall collision
 * - Auto step-up climbing for stairs / low curbs (<= maxStepHeight)
 * - Gravity, jumping, and landing on top of solid objects or ground plane y=0
 */
export function stepWalkPhysics(
  state: WalkState,
  input: WalkInput,
  colliders: AABB[],
  groundLevel = 0
): WalkState {
  const dt = Math.min(Math.max(input.dt, 0), 0.05);
  let [x, y, z] = state.position;
  let vy = state.velocityY;
  let grounded = state.grounded;

  // Forward direction aligned with yaw (0 looks toward -Z)
  const sinY = Math.sin(input.yaw);
  const cosY = Math.cos(input.yaw);
  const moveX = (-sinY * input.forward + cosY * input.strafe) * WALK_SPEED * dt;
  const moveZ = (-cosY * input.forward - sinY * input.strafe) * WALK_SPEED * dt;

  const tryAxis = (nextX: number, nextZ: number): { x: number; y: number; z: number } => {
    let curY = y;
    for (const box of colliders) {
      const overlapsX = nextX + state.radius > box.min[0] && nextX - state.radius < box.max[0];
      const overlapsZ = nextZ + state.radius > box.min[2] && nextZ - state.radius < box.max[2];
      if (!overlapsX || !overlapsZ) continue;

      const overlapsY = curY < box.max[1] - 0.01 && curY + state.eyeHeight > box.min[1];
      if (!overlapsY) continue;

      const stepDiff = box.max[1] - curY;
      if (stepDiff > 0 && stepDiff <= state.maxStepHeight) {
        curY = box.max[1];
      } else {
        return { x, y, z };
      }
    }
    return { x: nextX, y: curY, z: nextZ };
  };

  const afterX = tryAxis(x + moveX, z);
  x = afterX.x;
  y = afterX.y;
  const afterZ = tryAxis(x, z + moveZ);
  z = afterZ.z;
  y = afterZ.y;

  if (input.jump && grounded) {
    vy = JUMP_SPEED;
    grounded = false;
  }

  vy -= GRAVITY * dt;
  let nextY = y + vy * dt;

  // Floor / roof support query
  let supportY = groundLevel;
  for (const box of colliders) {
    const insideX = x + state.radius * 0.7 > box.min[0] && x - state.radius * 0.7 < box.max[0];
    const insideZ = z + state.radius * 0.7 > box.min[2] && z - state.radius * 0.7 < box.max[2];
    if (insideX && insideZ && y >= box.max[1] - state.maxStepHeight && box.max[1] > supportY) {
      supportY = box.max[1];
    }
  }

  if (nextY <= supportY) {
    nextY = supportY;
    vy = 0;
    grounded = true;
  } else {
    grounded = false;
  }

  return {
    ...state,
    position: [x, nextY, z],
    velocityY: vy,
    grounded,
  };
}
