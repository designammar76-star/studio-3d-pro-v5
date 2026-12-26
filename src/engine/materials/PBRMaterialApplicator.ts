import * as THREE from 'three';
import {
  normalizePBRMaterialOverrides,
  type PBRMaterialOverrides,
  type PBRMaterialSettings,
} from '../../domain/materials/PBRMaterial';

interface MaterialBaseline {
  roughness: number; metalness: number; opacity: number; transparent: boolean; depthWrite: boolean;
  normalScaleX: number; normalScaleY: number; aoMapIntensity: number; emissiveIntensity: number; envMapIntensity: number;
  physical?: {
    clearcoat: number; clearcoatRoughness: number; transmission: number; ior: number;
    sheen: number; sheenRoughness: number; iridescence: number; iridescenceIOR: number;
  };
}
const baselines = new WeakMap<THREE.MeshStandardMaterial, MaterialBaseline>();
function getBaseline(material: THREE.MeshStandardMaterial): MaterialBaseline {
  const existing = baselines.get(material);
  if (existing) return existing;
  const baseline: MaterialBaseline = {
    roughness: material.roughness, metalness: material.metalness, opacity: material.opacity,
    transparent: material.transparent, depthWrite: material.depthWrite,
    normalScaleX: material.normalScale.x, normalScaleY: material.normalScale.y,
    aoMapIntensity: material.aoMapIntensity, emissiveIntensity: material.emissiveIntensity,
    envMapIntensity: material.envMapIntensity,
    ...(material instanceof THREE.MeshPhysicalMaterial ? { physical: {
      clearcoat: material.clearcoat, clearcoatRoughness: material.clearcoatRoughness,
      transmission: material.transmission, ior: material.ior, sheen: material.sheen,
      sheenRoughness: material.sheenRoughness, iridescence: material.iridescence,
      iridescenceIOR: material.iridescenceIOR,
    } } : {}),
  };
  baselines.set(material, baseline);
  return baseline;
}
/** Apply sparse scalar overrides without replacing maps, base color, or imported material data. */
export function applyPBRMaterialOverrides(material: THREE.Material, input?: PBRMaterialOverrides): boolean {
  if (!(material instanceof THREE.MeshStandardMaterial)) return false;
  const baseline = getBaseline(material);
  const settings = normalizePBRMaterialOverrides(input);
  const previousTransparent = material.transparent;
  const previousDepthWrite = material.depthWrite;
  material.roughness = settings.roughness ?? baseline.roughness;
  material.metalness = settings.metalness ?? baseline.metalness;
  material.opacity = settings.opacity ?? baseline.opacity;
  material.transparent = settings.opacity === undefined ? baseline.transparent : settings.opacity < 0.999 || baseline.transparent;
  material.depthWrite = settings.opacity !== undefined && settings.opacity < 0.999 ? false : baseline.depthWrite;
  material.normalScale.set(settings.normalScale ?? baseline.normalScaleX, settings.normalScale ?? baseline.normalScaleY);
  material.aoMapIntensity = settings.aoMapIntensity ?? baseline.aoMapIntensity;
  material.emissiveIntensity = settings.emissiveIntensity ?? baseline.emissiveIntensity;
  material.envMapIntensity = settings.envMapIntensity ?? baseline.envMapIntensity;
  if (material instanceof THREE.MeshPhysicalMaterial && baseline.physical) {
    material.clearcoat = settings.clearcoat ?? baseline.physical.clearcoat;
    material.clearcoatRoughness = settings.clearcoatRoughness ?? baseline.physical.clearcoatRoughness;
    material.transmission = settings.transmission ?? baseline.physical.transmission;
    material.ior = settings.ior ?? baseline.physical.ior;
    material.sheen = settings.sheen ?? baseline.physical.sheen;
    material.sheenRoughness = settings.sheenRoughness ?? baseline.physical.sheenRoughness;
    material.iridescence = settings.iridescence ?? baseline.physical.iridescence;
    material.iridescenceIOR = settings.iridescenceIOR ?? baseline.physical.iridescenceIOR;
  }
  if (previousTransparent !== material.transparent || previousDepthWrite !== material.depthWrite) material.needsUpdate = true;
  return true;
}
export function applyPBROverridesToObject(object: THREE.Object3D, settings?: PBRMaterialOverrides): number {
  const materials = new Set<THREE.Material>();
  object.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      if (Array.isArray(child.material)) child.material.forEach((material) => materials.add(material));
      else materials.add(child.material);
    }
  });
  let updated = 0;
  for (const material of materials) if (applyPBRMaterialOverrides(material, settings)) updated += 1;
  return updated;
}
export function hasPhysicalPBRMaterials(object: THREE.Object3D): boolean {
  let found = false;
  object.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    const materials = Array.isArray(child.material) ? child.material : [child.material];
    if (materials.some((material) => material instanceof THREE.MeshPhysicalMaterial)) found = true;
  });
  return found;
}
export function summarizePBRMaterialSettings(object: THREE.Object3D): PBRMaterialSettings | null {
  const materials = new Set<THREE.MeshStandardMaterial>();
  object.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    const candidates = Array.isArray(child.material) ? child.material : [child.material];
    for (const material of candidates) if (material instanceof THREE.MeshStandardMaterial) materials.add(material);
  });
  if (materials.size === 0) return null;
  const total = { roughness: 0, metalness: 0, opacity: 0, normalScale: 0, aoMapIntensity: 0, emissiveIntensity: 0, envMapIntensity: 0 };
  const physical = { clearcoat: 0, clearcoatRoughness: 0, transmission: 0, ior: 0, sheen: 0, sheenRoughness: 0, iridescence: 0, iridescenceIOR: 0 };
  let physicalCount = 0;
  for (const material of materials) {
    total.roughness += material.roughness; total.metalness += material.metalness; total.opacity += material.opacity;
    total.normalScale += (material.normalScale.x + material.normalScale.y) * 0.5;
    total.aoMapIntensity += material.aoMapIntensity; total.emissiveIntensity += material.emissiveIntensity;
    total.envMapIntensity += material.envMapIntensity;
    if (material instanceof THREE.MeshPhysicalMaterial) {
      physical.clearcoat += material.clearcoat; physical.clearcoatRoughness += material.clearcoatRoughness;
      physical.transmission += material.transmission; physical.ior += material.ior; physical.sheen += material.sheen;
      physical.sheenRoughness += material.sheenRoughness; physical.iridescence += material.iridescence;
      physical.iridescenceIOR += material.iridescenceIOR; physicalCount += 1;
    }
  }
  const count = materials.size;
  const summary: PBRMaterialSettings = {
    roughness: total.roughness / count, metalness: total.metalness / count, opacity: total.opacity / count,
    normalScale: total.normalScale / count, aoMapIntensity: total.aoMapIntensity / count,
    emissiveIntensity: total.emissiveIntensity / count, envMapIntensity: total.envMapIntensity / count,
  };
  if (physicalCount > 0) {
    summary.clearcoat = physical.clearcoat / physicalCount;
    summary.clearcoatRoughness = physical.clearcoatRoughness / physicalCount;
    summary.transmission = physical.transmission / physicalCount;
    summary.ior = physical.ior / physicalCount;
    summary.sheen = physical.sheen / physicalCount;
    summary.sheenRoughness = physical.sheenRoughness / physicalCount;
    summary.iridescence = physical.iridescence / physicalCount;
    summary.iridescenceIOR = physical.iridescenceIOR / physicalCount;
  }
  return summary;
}

/**
 * Makes an export-only copy of a material and restores the pre-override scalar
 * values when they were captured. This keeps entity PBR overrides in scene.json
 * instead of baking them into the model asset.
 */
export function cloneMaterialForProjectSnapshot(material: THREE.Material): THREE.Material {
  const clone = material.clone();
  if (!(material instanceof THREE.MeshStandardMaterial) || !(clone instanceof THREE.MeshStandardMaterial)) {
    return clone;
  }
  const baseline = baselines.get(material);
  if (!baseline) return clone;

  clone.roughness = baseline.roughness;
  clone.metalness = baseline.metalness;
  clone.opacity = baseline.opacity;
  clone.transparent = baseline.transparent;
  clone.depthWrite = baseline.depthWrite;
  clone.normalScale.set(baseline.normalScaleX, baseline.normalScaleY);
  clone.aoMapIntensity = baseline.aoMapIntensity;
  clone.emissiveIntensity = baseline.emissiveIntensity;
  clone.envMapIntensity = baseline.envMapIntensity;

  if (clone instanceof THREE.MeshPhysicalMaterial && baseline.physical) {
    clone.clearcoat = baseline.physical.clearcoat;
    clone.clearcoatRoughness = baseline.physical.clearcoatRoughness;
    clone.transmission = baseline.physical.transmission;
    clone.ior = baseline.physical.ior;
    clone.sheen = baseline.physical.sheen;
    clone.sheenRoughness = baseline.physical.sheenRoughness;
    clone.iridescence = baseline.physical.iridescence;
    clone.iridescenceIOR = baseline.physical.iridescenceIOR;
  }
  clone.needsUpdate = true;
  return clone;
}
