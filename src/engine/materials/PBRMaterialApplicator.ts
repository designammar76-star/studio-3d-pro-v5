import * as THREE from 'three';
import {
  normalizePBRMaterialOverrides,
  type PBRMaterialOverrides,
  type PBRMaterialSettings,
} from '../../domain/materials/PBRMaterial';

interface MaterialBaseline {
  roughness: number;
  metalness: number;
  opacity: number;
  transparent: boolean;
  depthWrite: boolean;
  normalScaleX: number;
  normalScaleY: number;
  aoMapIntensity: number;
  emissiveIntensity: number;
  envMapIntensity: number;
}

const baselines = new WeakMap<THREE.MeshStandardMaterial, MaterialBaseline>();

function getBaseline(material: THREE.MeshStandardMaterial): MaterialBaseline {
  const existing = baselines.get(material);
  if (existing) return existing;
  const baseline: MaterialBaseline = {
    roughness: material.roughness,
    metalness: material.metalness,
    opacity: material.opacity,
    transparent: material.transparent,
    depthWrite: material.depthWrite,
    normalScaleX: material.normalScale.x,
    normalScaleY: material.normalScale.y,
    aoMapIntensity: material.aoMapIntensity,
    emissiveIntensity: material.emissiveIntensity,
    envMapIntensity: material.envMapIntensity,
  };
  baselines.set(material, baseline);
  return baseline;
}

/**
 * Applies only explicitly supplied scalar overrides. Existing color/normal/AO/emissive
 * maps and imported shader/material properties are kept intact. Passing {} restores
 * the material's values as they were before the first PBR override.
 */
export function applyPBRMaterialOverrides(
  material: THREE.Material,
  input?: PBRMaterialOverrides
): boolean {
  if (!(material instanceof THREE.MeshStandardMaterial)) return false;
  const baseline = getBaseline(material);
  const settings = normalizePBRMaterialOverrides(input);
  const previousTransparent = material.transparent;
  const previousDepthWrite = material.depthWrite;

  material.roughness = settings.roughness ?? baseline.roughness;
  material.metalness = settings.metalness ?? baseline.metalness;
  material.opacity = settings.opacity ?? baseline.opacity;
  material.transparent = settings.opacity === undefined
    ? baseline.transparent
    : settings.opacity < 0.999 || baseline.transparent;
  material.depthWrite = settings.opacity !== undefined && settings.opacity < 0.999
    ? false
    : baseline.depthWrite;
  material.normalScale.set(
    settings.normalScale ?? baseline.normalScaleX,
    settings.normalScale ?? baseline.normalScaleY
  );
  material.aoMapIntensity = settings.aoMapIntensity ?? baseline.aoMapIntensity;
  material.emissiveIntensity = settings.emissiveIntensity ?? baseline.emissiveIntensity;
  material.envMapIntensity = settings.envMapIntensity ?? baseline.envMapIntensity;

  if (previousTransparent !== material.transparent || previousDepthWrite !== material.depthWrite) {
    material.needsUpdate = true;
  }
  return true;
}

export function applyPBROverridesToObject(
  object: THREE.Object3D,
  settings?: PBRMaterialOverrides
): number {
  const materials = new Set<THREE.Material>();
  object.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      if (Array.isArray(child.material)) child.material.forEach((material) => materials.add(material));
      else materials.add(child.material);
    }
  });
  let updated = 0;
  for (const material of materials) {
    if (applyPBRMaterialOverrides(material, settings)) updated += 1;
  }
  return updated;
}

/** Returns an average material inspector value for the selected object's supported materials. */
export function summarizePBRMaterialSettings(
  object: THREE.Object3D
): PBRMaterialSettings | null {
  const materials = new Set<THREE.MeshStandardMaterial>();
  object.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    const candidates = Array.isArray(child.material) ? child.material : [child.material];
    for (const material of candidates) {
      if (material instanceof THREE.MeshStandardMaterial) materials.add(material);
    }
  });
  if (materials.size === 0) return null;

  const total = {
    roughness: 0,
    metalness: 0,
    opacity: 0,
    normalScale: 0,
    aoMapIntensity: 0,
    emissiveIntensity: 0,
    envMapIntensity: 0,
  };
  for (const material of materials) {
    total.roughness += material.roughness;
    total.metalness += material.metalness;
    total.opacity += material.opacity;
    total.normalScale += (material.normalScale.x + material.normalScale.y) * 0.5;
    total.aoMapIntensity += material.aoMapIntensity;
    total.emissiveIntensity += material.emissiveIntensity;
    total.envMapIntensity += material.envMapIntensity;
  }
  const count = materials.size;
  return {
    roughness: total.roughness / count,
    metalness: total.metalness / count,
    opacity: total.opacity / count,
    normalScale: total.normalScale / count,
    aoMapIntensity: total.aoMapIntensity / count,
    emissiveIntensity: total.emissiveIntensity / count,
    envMapIntensity: total.envMapIntensity / count,
  };
}
