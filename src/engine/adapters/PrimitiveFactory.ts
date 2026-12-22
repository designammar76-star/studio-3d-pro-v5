import * as THREE from 'three';
import type { PrimitiveType } from '../../domain/scene/types';
import type { ResourceRegistry } from '../resources/ResourceRegistry';

export function createPrimitiveGeometry(
  type: PrimitiveType,
  registry: ResourceRegistry
): THREE.BufferGeometry {
  let geometry: THREE.BufferGeometry;
  switch (type) {
    case 'cube':
      geometry = new THREE.BoxGeometry(1, 1, 1);
      geometry.translate(0, 0.5, 0);
      break;
    case 'sphere':
      geometry = new THREE.SphereGeometry(0.5, 28, 18);
      geometry.translate(0, 0.5, 0);
      break;
    case 'cylinder':
      geometry = new THREE.CylinderGeometry(0.48, 0.48, 1.2, 28);
      geometry.translate(0, 0.6, 0);
      break;
    case 'cone':
      geometry = new THREE.ConeGeometry(0.54, 1.28, 28);
      geometry.translate(0, 0.64, 0);
      break;
  }
  return registry.register(geometry);
}
