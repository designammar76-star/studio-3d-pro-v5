import type { AABB } from '../geometry/SnapMath';
import type { Vec3 } from '../scene/types';

export type VehicleType = 'bmwX5' | 'motorcycle';

export interface VehicleSpec {
  type: VehicleType;
  label: string;
  maxSpeed: number; // m/s
  reverseSpeed: number;
  acceleration: number;
  brakeDecel: number;
  friction: number;
  turnRate: number; // rad/s at nominal speed
  halfWidth: number;
  halfLength: number;
  cameraHeight: number;
  cameraBack: number;
}

export const VEHICLE_SPECS: Record<VehicleType, VehicleSpec> = {
  bmwX5: {
    type: 'bmwX5',
    label: 'BMW X5',
    maxSpeed: 22,
    reverseSpeed: 7,
    acceleration: 9.5,
    brakeDecel: 16,
    friction: 4.0,
    turnRate: 1.75,
    halfWidth: 1.0,
    halfLength: 2.35,
    cameraHeight: 2.6,
    cameraBack: 6.4,
  },
  motorcycle: {
    type: 'motorcycle',
    label: 'دراجة نارية',
    maxSpeed: 28,
    reverseSpeed: 4,
    acceleration: 13.5,
    brakeDecel: 18,
    friction: 3.5,
    turnRate: 2.35,
    halfWidth: 0.45,
    halfLength: 1.15,
    cameraHeight: 1.9,
    cameraBack: 4.2,
  },
};

export interface VehicleState {
  type: VehicleType;
  position: Vec3;
  heading: number; // radians, 0 faces -Z
  speed: number; // m/s signed
  steerAngle: number; // -1..1
  wheelSpin: number; // cumulative radians
}

export interface VehicleInput {
  throttle: number; // -1 (reverse/brake) .. 1 (gas)
  steer: number; // -1 (left) .. 1 (right)
  dt: number;
}

export function createVehicleState(type: VehicleType, x = 0, z = 0): VehicleState {
  return {
    type,
    position: [x, 0, z],
    heading: 0,
    speed: 0,
    steerAngle: 0,
    wheelSpin: 0,
  };
}

export function speedToKmh(speedMs: number): number {
  return Math.round(Math.abs(speedMs) * 3.6);
}

/**
 * Pure vehicle kinematics with steering scaled by speed, rolling friction, and AABB collision stop.
 */
export function stepVehiclePhysics(
  state: VehicleState,
  input: VehicleInput,
  colliders: AABB[]
): VehicleState {
  const dt = Math.min(Math.max(input.dt, 0), 0.05);
  const spec = VEHICLE_SPECS[state.type];

  let speed = state.speed;
  if (input.throttle > 0) {
    speed += input.throttle * spec.acceleration * dt;
  } else if (input.throttle < 0) {
    if (speed > 0.2) speed += input.throttle * spec.brakeDecel * dt;
    else speed += input.throttle * spec.acceleration * 0.65 * dt;
  } else {
    if (Math.abs(speed) <= spec.friction * dt) speed = 0;
    else speed -= Math.sign(speed) * spec.friction * dt;
  }

  speed = Math.max(-spec.reverseSpeed, Math.min(spec.maxSpeed, speed));

  const steerTarget = Math.max(-1, Math.min(1, input.steer));
  const steerAngle = state.steerAngle + (steerTarget - state.steerAngle) * Math.min(1, dt * 8);

  let heading = state.heading;
  if (Math.abs(speed) > 0.15) {
    const dirSign = speed >= 0 ? 1 : -1;
    const speedFactor = Math.min(1, Math.abs(speed) / 5.5);
    heading -= steerAngle * spec.turnRate * speedFactor * dirSign * dt;
  }

  const nextX = state.position[0] - Math.sin(heading) * speed * dt;
  const nextZ = state.position[2] - Math.cos(heading) * speed * dt;
  const pad = Math.max(spec.halfWidth, spec.halfLength * 0.6);

  let blocked = false;
  for (const box of colliders) {
    const ox = nextX + pad > box.min[0] && nextX - pad < box.max[0];
    const oz = nextZ + pad > box.min[2] && nextZ - pad < box.max[2];
    const oy = box.max[1] > 0.45 && box.min[1] < 1.8;
    if (ox && oz && oy) {
      blocked = true;
      break;
    }
  }

  return {
    ...state,
    position: blocked ? state.position : [nextX, 0, nextZ],
    heading,
    speed: blocked ? -speed * 0.2 : speed,
    steerAngle,
    wheelSpin: state.wheelSpin + speed * dt * 2.4,
  };
}
