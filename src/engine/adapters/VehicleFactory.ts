import * as THREE from 'three';
import type { VehicleType } from '../../domain/physics/VehiclePhysics';

export interface VehicleRig {
  root: THREE.Group;
  wheels: THREE.Object3D[];
  frontPivots: THREE.Object3D[];
}

function makeWheel(radius: number, width: number, tireMat: THREE.Material, rimMat: THREE.Material): THREE.Group {
  const wheel = new THREE.Group();
  const tire = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 20), tireMat);
  tire.rotation.z = Math.PI / 2;
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.62, radius * 0.62, width + 0.02, 12), rimMat);
  rim.rotation.z = Math.PI / 2;
  wheel.add(tire, rim);
  return wheel;
}

/**
 * Procedural BMW X5-inspired luxury SUV and Sport Motorcycle builders.
 * Returns spinning wheel and front steering pivot references for live driving animation.
 */
export function buildVehicleRig(type: VehicleType): VehicleRig {
  const root = new THREE.Group();
  const wheels: THREE.Object3D[] = [];
  const frontPivots: THREE.Object3D[] = [];

  const tireMat = new THREE.MeshStandardMaterial({ color: 0x17191e, roughness: 0.9, metalness: 0.05 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.25, metalness: 0.9 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.08, metalness: 0.75, transparent: true, opacity: 0.78 });
  const lightFront = new THREE.MeshStandardMaterial({ color: 0xe0f2fe, emissive: 0xbae6fd, emissiveIntensity: 1.4 });
  const lightRear = new THREE.MeshStandardMaterial({ color: 0xdc2626, emissive: 0xef4444, emissiveIntensity: 1.1 });

  if (type === 'bmwX5') {
    root.name = 'Vehicle_BMW_X5';
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.28, metalness: 0.72 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.2, metalness: 0.95 });

    // Lower SUV body
    const lower = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.72, 4.7), bodyMat);
    lower.position.set(0, 0.78, 0);
    root.add(lower);

    // Sculpted cabin greenhouse
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.64, 2.75), bodyMat);
    cabin.position.set(0, 1.42, 0.35);
    root.add(cabin);

    // Tinted windows band
    const windows = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.44, 2.5), glassMat);
    windows.position.set(0, 1.42, 0.35);
    root.add(windows);

    // Signature twin-kidney grille (front = -Z)
    const grilleL = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.28, 0.08), chromeMat);
    grilleL.position.set(-0.26, 0.84, -2.35);
    const grilleR = grilleL.clone();
    grilleR.position.x = 0.26;
    root.add(grilleL, grilleR);

    // LED headlights & taillights
    const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.12, 0.06), lightFront);
    hlL.position.set(-0.72, 0.92, -2.35);
    const hlR = hlL.clone();
    hlR.position.x = 0.72;
    const tlL = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.06), lightRear);
    tlL.position.set(-0.72, 0.96, 2.35);
    const tlR = tlL.clone();
    tlR.position.x = 0.72;
    root.add(hlL, hlR, tlL, tlR);

    // Roof rails
    const railL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 2.2), chromeMat);
    railL.position.set(-0.68, 1.77, 0.4);
    const railR = railL.clone();
    railR.position.x = 0.68;
    root.add(railL, railR);

    // 4 wheels (front pivots steer)
    const positions: Array<[number, number, number, boolean]> = [
      [-0.98, 0.42, -1.48, true],
      [0.98, 0.42, -1.48, true],
      [-0.98, 0.42, 1.48, false],
      [0.98, 0.42, 1.48, false],
    ];
    for (const [x, y, z, isFront] of positions) {
      const w = makeWheel(0.42, 0.3, tireMat, rimMat);
      wheels.push(w);
      if (isFront) {
        const pivot = new THREE.Group();
        pivot.position.set(x, y, z);
        pivot.add(w);
        frontPivots.push(pivot);
        root.add(pivot);
      } else {
        w.position.set(x, y, z);
        root.add(w);
      }
    }
  } else {
    root.name = 'Vehicle_Motorcycle';
    const paintMat = new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.25, metalness: 0.65 });
    const metalMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.35, metalness: 0.85 });

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 1.45), metalMat);
    chassis.position.set(0, 0.62, 0);
    const tank = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.26, 0.62), paintMat);
    tank.position.set(0, 0.92, -0.18);
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.14, 0.65), tireMat);
    seat.position.set(0, 0.86, 0.42);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.12), lightFront);
    head.position.set(0, 0.95, -0.85);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.08, 0.08), lightRear);
    tail.position.set(0, 0.86, 0.82);

    const frontPivot = new THREE.Group();
    frontPivot.position.set(0, 0.36, -0.78);
    const frontWheel = makeWheel(0.36, 0.14, tireMat, rimMat);
    const handleBar = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.72, 10), metalMat);
    handleBar.rotation.z = Math.PI / 2;
    handleBar.position.set(0, 0.72, 0.05);
    frontPivot.add(frontWheel, handleBar);
    frontPivots.push(frontPivot);
    wheels.push(frontWheel);

    const rearWheel = makeWheel(0.36, 0.18, tireMat, rimMat);
    rearWheel.position.set(0, 0.36, 0.76);
    wheels.push(rearWheel);

    root.add(chassis, tank, seat, head, tail, frontPivot, rearWheel);
  }

  return { root, wheels, frontPivots };
}
