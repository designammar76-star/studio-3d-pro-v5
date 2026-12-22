import * as THREE from 'three';
import type { SceneEntity } from '../../domain/scene/types';
import type { ResourceRegistry } from '../resources/ResourceRegistry';

const ROAD_W = 2.4;
const SW_W = 0.45;
const ROAD_H = 0.04;
const SW_H = 0.11;
const SEG_L = 4.0;

function reg<T extends THREE.BufferGeometry | THREE.Material>(
  registry: ResourceRegistry,
  obj: T
): T {
  return registry.register(obj);
}

function makeMat(
  registry: ResourceRegistry,
  color: string | number,
  roughness = 0.55,
  metalness = 0.12,
  emissive = 0x000000
): THREE.MeshStandardMaterial {
  return reg(
    registry,
    new THREE.MeshStandardMaterial({
      color,
      roughness,
      metalness,
      emissive,
      emissiveIntensity: emissive ? 0.6 : 0,
    })
  );
}

function addPart(
  group: THREE.Group,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  registry: ResourceRegistry,
  pos?: [number, number, number],
  rotY = 0
): THREE.Mesh {
  reg(registry, geometry);
  const mesh = new THREE.Mesh(geometry, material);
  if (pos) mesh.position.set(pos[0], pos[1], pos[2]);
  if (rotY) mesh.rotation.y = rotY;
  group.add(mesh);
  return mesh;
}

function addCrosswalk(
  group: THREE.Group,
  mat: THREE.Material,
  registry: ResourceRegistry,
  cx: number,
  cz: number,
  alongX: boolean
) {
  const count = 6;
  const span = ROAD_W - 0.34;
  const step = span / count;
  for (let i = 0; i < count; i++) {
    const off = -span * 0.5 + step * (i + 0.5);
    if (alongX) {
      addPart(group, new THREE.BoxGeometry(step * 0.52, 0.01, 0.42), mat, registry, [cx + off, ROAD_H + 0.008, cz]);
    } else {
      addPart(group, new THREE.BoxGeometry(0.42, 0.01, step * 0.52), mat, registry, [cx, ROAD_H + 0.008, cz + off]);
    }
  }
}

export function buildTemplateObject(
  entity: SceneEntity,
  registry: ResourceRegistry
): THREE.Group {
  const group = new THREE.Group();
  group.userData.entityId = entity.id;

  const asphalt = () => makeMat(registry, 0x262930, 0.88, 0.05);
  const sidewalk = () => makeMat(registry, 0xcbd5e1, 0.78, 0.04);
  const whiteMark = () => makeMat(registry, 0xf8fafc, 0.7, 0.02);
  const grass = () => makeMat(registry, 0x2f8544, 0.92, 0.0);

  switch (entity.templateId) {
    case 'cube': {
      const g = new THREE.BoxGeometry(1, 1, 1);
      g.translate(0, 0.5, 0);
      addPart(group, g, makeMat(registry, entity.color, 0.38, 0.25), registry);
      break;
    }
    case 'sphere': {
      const g = new THREE.SphereGeometry(0.5, 28, 18);
      g.translate(0, 0.5, 0);
      addPart(group, g, makeMat(registry, entity.color, 0.3, 0.35), registry);
      break;
    }
    case 'cylinder': {
      const g = new THREE.CylinderGeometry(0.48, 0.48, 1.2, 28);
      g.translate(0, 0.6, 0);
      addPart(group, g, makeMat(registry, entity.color, 0.35, 0.28), registry);
      break;
    }
    case 'cone': {
      const g = new THREE.ConeGeometry(0.54, 1.28, 28);
      g.translate(0, 0.64, 0);
      addPart(group, g, makeMat(registry, entity.color, 0.42, 0.2), registry);
      break;
    }
    case 'road.straight': {
      const aMat = asphalt(), sMat = sidewalk(), mMat = whiteMark();
      addPart(group, new THREE.BoxGeometry(ROAD_W, ROAD_H, SEG_L), aMat, registry, [0, ROAD_H * 0.5, 0]);
      addPart(group, new THREE.BoxGeometry(SW_W, SW_H, SEG_L), sMat, registry, [-(ROAD_W + SW_W) * 0.5, SW_H * 0.5, 0]);
      addPart(group, new THREE.BoxGeometry(SW_W, SW_H, SEG_L), sMat, registry, [(ROAD_W + SW_W) * 0.5, SW_H * 0.5, 0]);
      addPart(group, new THREE.BoxGeometry(0.06, 0.01, SEG_L - 0.04), mMat, registry, [-ROAD_W * 0.5 + 0.08, ROAD_H + 0.008, 0]);
      addPart(group, new THREE.BoxGeometry(0.06, 0.01, SEG_L - 0.04), mMat, registry, [ROAD_W * 0.5 - 0.08, ROAD_H + 0.008, 0]);
      for (const z of [-1.45, -0.48, 0.48, 1.45]) {
        addPart(group, new THREE.BoxGeometry(0.08, 0.01, 0.65), mMat, registry, [0, ROAD_H + 0.008, z]);
      }
      break;
    }
    case 'road.crossX': {
      const aMat = asphalt(), sMat = sidewalk(), mMat = whiteMark();
      addPart(group, new THREE.BoxGeometry(ROAD_W, ROAD_H, SEG_L), aMat, registry, [0, ROAD_H * 0.5, 0]);
      addPart(group, new THREE.BoxGeometry(SEG_L, ROAD_H, ROAD_W), aMat, registry, [0, ROAD_H * 0.5, 0]);
      const cs = (SEG_L - ROAD_W) * 0.5;
      const co = ROAD_W * 0.5 + cs * 0.5;
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          addPart(group, new THREE.BoxGeometry(cs, SW_H, cs), sMat, registry, [sx * co, SW_H * 0.5, sz * co]);
        }
      }
      addCrosswalk(group, mMat, registry, 0, -1.42, true);
      addCrosswalk(group, mMat, registry, 0, 1.42, true);
      addCrosswalk(group, mMat, registry, -1.42, 0, false);
      addCrosswalk(group, mMat, registry, 1.42, 0, false);
      break;
    }
    case 'road.crossT': {
      const aMat = asphalt(), sMat = sidewalk(), mMat = whiteMark();
      addPart(group, new THREE.BoxGeometry(SEG_L, ROAD_H, ROAD_W), aMat, registry, [0, ROAD_H * 0.5, 0]);
      addPart(group, new THREE.BoxGeometry(ROAD_W, ROAD_H, SEG_L * 0.5), aMat, registry, [0, ROAD_H * 0.5, SEG_L * 0.25]);
      addPart(group, new THREE.BoxGeometry(SEG_L, SW_H, SW_W), sMat, registry, [0, SW_H * 0.5, -(ROAD_W + SW_W) * 0.5]);
      const cs = (SEG_L - ROAD_W) * 0.5;
      const co = ROAD_W * 0.5 + cs * 0.5;
      addPart(group, new THREE.BoxGeometry(cs, SW_H, cs), sMat, registry, [-co, SW_H * 0.5, co]);
      addPart(group, new THREE.BoxGeometry(cs, SW_H, cs), sMat, registry, [co, SW_H * 0.5, co]);
      addCrosswalk(group, mMat, registry, 0, 1.42, true);
      break;
    }
    case 'road.crossY': {
      const aMat = asphalt(), sMat = sidewalk(), gMat = grass();
      const armLen = 2.6;
      addPart(group, new THREE.CylinderGeometry(ROAD_W * 0.68, ROAD_W * 0.68, ROAD_H, 24), aMat, registry, [0, ROAD_H * 0.5, 0]);
      for (const deg of [0, 125, -125]) {
        const rad = (deg * Math.PI) / 180;
        const arm = new THREE.Group();
        arm.rotation.y = rad;
        addPart(arm, new THREE.BoxGeometry(ROAD_W, ROAD_H, armLen), aMat, registry, [0, ROAD_H * 0.5, armLen * 0.5]);
        addPart(arm, new THREE.BoxGeometry(SW_W, SW_H, armLen - 0.7), sMat, registry, [-(ROAD_W + SW_W) * 0.5, SW_H * 0.5, armLen * 0.5 + 0.35]);
        addPart(arm, new THREE.BoxGeometry(SW_W, SW_H, armLen - 0.7), sMat, registry, [(ROAD_W + SW_W) * 0.5, SW_H * 0.5, armLen * 0.5 + 0.35]);
        group.add(arm);
      }
      addPart(group, new THREE.CylinderGeometry(0.45, 0.45, SW_H, 3), sMat, registry, [0, SW_H * 0.5, 0]);
      addPart(group, new THREE.CylinderGeometry(0.32, 0.32, 0.04, 3), gMat, registry, [0, SW_H + 0.02, 0]);
      break;
    }
    case 'road.curve45': {
      const aMat = asphalt(), sMat = sidewalk(), mMat = whiteMark();
      const R = 5.0;
      const arc = Math.PI / 4; // exact 45°
      const a0 = -arc * 0.5;
      const makeArc = (rIn: number, rOut: number, h: number) => {
        const shape = new THREE.Shape();
        shape.absarc(0, 0, rOut, a0, a0 + arc, false);
        shape.absarc(0, 0, rIn, a0 + arc, a0, true);
        shape.closePath();
        const geo = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false, curveSegments: 24 });
        geo.rotateX(-Math.PI / 2);
        geo.translate(-R, 0, 0);
        return geo;
      };
      addPart(group, makeArc(R - ROAD_W * 0.5, R + ROAD_W * 0.5, ROAD_H), aMat, registry);
      addPart(group, makeArc(R - ROAD_W * 0.5 - SW_W, R - ROAD_W * 0.5, SW_H), sMat, registry);
      addPart(group, makeArc(R + ROAD_W * 0.5, R + ROAD_W * 0.5 + SW_W, SW_H), sMat, registry);
      addPart(group, makeArc(R - 0.04, R + 0.04, ROAD_H + 0.01), mMat, registry);
      break;
    }
    case 'urban.lamp': {
      const metal = makeMat(registry, 0x475569, 0.35, 0.85);
      const glow = makeMat(registry, 0xfef3c7, 0.2, 0.1, 0xfde68a);
      addPart(group, new THREE.CylinderGeometry(0.09, 0.13, 0.28, 16), metal, registry, [0, 0.14, 0]);
      addPart(group, new THREE.CylinderGeometry(0.042, 0.055, 2.72, 16), metal, registry, [0, 1.64, 0]);
      addPart(group, new THREE.BoxGeometry(0.72, 0.055, 0.055), metal, registry, [0.32, 2.98, 0]);
      addPart(group, new THREE.BoxGeometry(0.28, 0.08, 0.14), glow, registry, [0.64, 2.91, 0]);
      break;
    }
    case 'urban.trafficLight': {
      const metal = makeMat(registry, 0x1e293b, 0.4, 0.78);
      addPart(group, new THREE.CylinderGeometry(0.08, 0.11, 0.22, 14), metal, registry, [0, 0.11, 0]);
      addPart(group, new THREE.CylinderGeometry(0.045, 0.045, 2.2, 14), metal, registry, [0, 1.32, 0]);
      addPart(group, new THREE.BoxGeometry(0.26, 0.68, 0.2), metal, registry, [0, 2.42, 0.06]);
      addPart(group, new THREE.SphereGeometry(0.068, 14, 10), makeMat(registry, 0xef4444, 0.2, 0.1, 0xdc2626), registry, [0, 2.63, 0.17]);
      addPart(group, new THREE.SphereGeometry(0.068, 14, 10), makeMat(registry, 0xf59e0b, 0.2, 0.1, 0xd97706), registry, [0, 2.42, 0.17]);
      addPart(group, new THREE.SphereGeometry(0.068, 14, 10), makeMat(registry, 0x22c55e, 0.2, 0.1, 0x16a34a), registry, [0, 2.21, 0.17]);
      break;
    }
    case 'urban.sidewalk': {
      addPart(group, new THREE.BoxGeometry(2.4, SW_H, 1.0), sidewalk(), registry, [0, SW_H * 0.5, 0]);
      addPart(group, new THREE.BoxGeometry(2.0, 0.05, 0.66), grass(), registry, [0, SW_H + 0.025, 0]);
      break;
    }
    case 'urban.coneBarrier': {
      const orange = makeMat(registry, 0xf97316, 0.5, 0.05);
      addPart(group, new THREE.BoxGeometry(0.44, 0.06, 0.44), orange, registry, [0, 0.03, 0]);
      addPart(group, new THREE.ConeGeometry(0.16, 0.64, 18), orange, registry, [0, 0.38, 0]);
      addPart(group, new THREE.CylinderGeometry(0.068, 0.095, 0.11, 18), whiteMark(), registry, [0, 0.39, 0]);
      break;
    }
    case 'urban.tree': {
      addPart(group, new THREE.CylinderGeometry(0.09, 0.14, 1.35, 14), makeMat(registry, 0x7c4a2d, 0.9, 0.0), registry, [0, 0.675, 0]);
      const gMat = grass();
      addPart(group, new THREE.SphereGeometry(0.78, 18, 12), gMat, registry, [0, 1.85, 0]);
      addPart(group, new THREE.SphereGeometry(0.46, 14, 10), gMat, registry, [0.42, 1.62, 0.22]);
      addPart(group, new THREE.SphereGeometry(0.48, 14, 10), gMat, registry, [-0.4, 1.68, -0.18]);
      break;
    }
    case 'urban.building': {
      const body = makeMat(registry, 0xdbe2ea, 0.72, 0.08);
      const glass = makeMat(registry, 0x2563eb, 0.12, 0.75);
      addPart(group, new THREE.BoxGeometry(2.2, 3.0, 2.0), body, registry, [0, 1.5, 0]);
      addPart(group, new THREE.BoxGeometry(2.34, 0.16, 2.14), body, registry, [0, 3.08, 0]);
      for (const y of [0.85, 1.65, 2.45]) {
        addPart(group, new THREE.BoxGeometry(1.82, 0.48, 0.03), glass, registry, [0, y, 1.01]);
        addPart(group, new THREE.BoxGeometry(1.82, 0.48, 0.03), glass, registry, [0, y, -1.01]);
      }
      break;
    }
  }

  group.traverse((child) => {
    child.userData.entityId = entity.id;
  });
  return group;
}
