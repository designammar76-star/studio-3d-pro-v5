import { describe, expect, it } from 'vitest';
import {
  createVehicleState,
  speedToKmh,
  stepVehiclePhysics,
} from '../../src/domain/physics/VehiclePhysics';
import {
  createDefaultWalkState,
  stepWalkPhysics,
} from '../../src/domain/physics/WalkPhysics';

describe('WalkPhysics', () => {
  it('applies gravity and lands on ground y=0', () => {
    let s = { ...createDefaultWalkState(0, 0), position: [0, 2, 0] as [number, number, number], grounded: false };
    for (let i = 0; i < 60; i++) {
      s = stepWalkPhysics(s, { forward: 0, strafe: 0, jump: false, yaw: 0, dt: 0.03 }, []);
    }
    expect(s.grounded).toBe(true);
    expect(s.position[1]).toBeCloseTo(0, 4);
  });

  it('automatically steps up onto low stairs', () => {
    const stair = { min: [-2, 0, -2] as [number, number, number], max: [2, 0.4, 2] as [number, number, number] };
    let s = createDefaultWalkState(0, 2.3);
    s = stepWalkPhysics(s, { forward: 1, strafe: 0, jump: false, yaw: 0, dt: 0.05 }, [stair]);
    expect(s.position[1]).toBeCloseTo(0.4, 3);
  });

  it('blocks walking through tall solid walls', () => {
    const wall = { min: [-2, 0, 0] as [number, number, number], max: [2, 3, 1] as [number, number, number] };
    let s = createDefaultWalkState(0, 1.35);
    const startZ = s.position[2];
    s = stepWalkPhysics(s, { forward: 1, strafe: 0, jump: false, yaw: 0, dt: 0.05 }, [wall]);
    expect(s.position[2]).toBeCloseTo(startZ, 4);
  });
});

describe('VehiclePhysics', () => {
  it('accelerates forward and converts speed to km/h', () => {
    let v = createVehicleState('bmwX5', 0, 0);
    for (let i = 0; i < 40; i++) {
      v = stepVehiclePhysics(v, { throttle: 1, steer: 0, dt: 0.05 }, []);
    }
    expect(v.speed).toBeGreaterThan(5);
    expect(v.position[2]).toBeLessThan(-5);
    expect(speedToKmh(v.speed)).toBeGreaterThan(18);
  });

  it('turns heading when steering at speed', () => {
    let v = { ...createVehicleState('motorcycle', 0, 0), speed: 10 };
    const h0 = v.heading;
    for (let i = 0; i < 15; i++) {
      v = stepVehiclePhysics(v, { throttle: 0.4, steer: 1, dt: 0.04 }, []);
    }
    expect(v.heading).toBeLessThan(h0);
  });
});
