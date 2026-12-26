import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { normalizePBRMaterialOverrides } from '../../src/domain/materials/PBRMaterial';
import { applyPBRMaterialOverrides, applyPBROverridesToObject, cloneMaterialForProjectSnapshot, hasPhysicalPBRMaterials, summarizePBRMaterialSettings } from '../../src/engine/materials/PBRMaterialApplicator';

describe('normalizePBRMaterialOverrides', () => {
  it('keeps missing properties absent so imported material values are preserved', () => {
    expect(normalizePBRMaterialOverrides({ roughness: 0.25 })).toEqual({ roughness: 0.25 });
  });
  it('clamps common and physical values to supported ranges', () => {
    expect(normalizePBRMaterialOverrides({
      roughness: 2, metalness: -1, opacity: 2, normalScale: 4, aoMapIntensity: -1,
      emissiveIntensity: 9, envMapIntensity: 8, clearcoat: 2, clearcoatRoughness: -1,
      transmission: 2, ior: 4, sheen: -1, sheenRoughness: 2, iridescence: -1, iridescenceIOR: 4,
    })).toEqual({
      roughness: 1, metalness: 0, opacity: 1, normalScale: 2, aoMapIntensity: 0,
      emissiveIntensity: 5, envMapIntensity: 5, clearcoat: 1, clearcoatRoughness: 0,
      transmission: 1, ior: 2.333, sheen: 0, sheenRoughness: 1, iridescence: 0, iridescenceIOR: 2.333,
    });
  });
  it('ignores non-finite values', () => {
    expect(normalizePBRMaterialOverrides({ roughness: Number.NaN, metalness: Number.POSITIVE_INFINITY })).toEqual({});
  });
});

describe('applyPBRMaterialOverrides', () => {
  it('updates standard material parameters while retaining existing maps and color', () => {
    const map = new THREE.Texture();
    const material = new THREE.MeshStandardMaterial({ color: 0x123456, map, roughness: 0.72, metalness: 0.13 });
    const originalColor = material.color.getHex();
    expect(applyPBRMaterialOverrides(material, { roughness: 0.2, metalness: 0.8 })).toBe(true);
    expect(material.roughness).toBe(0.2);
    expect(material.metalness).toBe(0.8);
    expect(material.map).toBe(map);
    expect(material.color.getHex()).toBe(originalColor);
    material.dispose(); map.dispose();
  });
  it('restores baseline values when overrides are cleared', () => {
    const material = new THREE.MeshStandardMaterial({ roughness: 0.73, metalness: 0.17, opacity: 0.8, transparent: true, depthWrite: false });
    applyPBRMaterialOverrides(material, { roughness: 0.1, opacity: 0.4 });
    applyPBRMaterialOverrides(material, {});
    expect(material.roughness).toBe(0.73);
    expect(material.opacity).toBe(0.8);
    expect(material.transparent).toBe(true);
    expect(material.depthWrite).toBe(false);
    material.dispose();
  });
  it('exports baseline material values while keeping live PBR overrides intact', () => {
    const material = new THREE.MeshPhysicalMaterial({
      roughness: 0.78,
      metalness: 0.15,
      clearcoat: 0.22,
      transmission: 0.05,
    });
    applyPBRMaterialOverrides(material, { roughness: 0.12, clearcoat: 0.9, transmission: 0.8 });
    const snapshot = cloneMaterialForProjectSnapshot(material) as THREE.MeshPhysicalMaterial;
    expect(snapshot.roughness).toBe(0.78);
    expect(snapshot.metalness).toBe(0.15);
    expect(snapshot.clearcoat).toBe(0.22);
    expect(snapshot.transmission).toBe(0.05);
    expect(material.roughness).toBe(0.12);
    expect(material.clearcoat).toBe(0.9);
    expect(material.transmission).toBe(0.8);
    snapshot.dispose();
    material.dispose();
  });

  it('applies and restores physical-only settings on MeshPhysicalMaterial', () => {
    const material = new THREE.MeshPhysicalMaterial({ clearcoat: 0.2, clearcoatRoughness: 0.4, transmission: 0.1, ior: 1.33, sheen: 0.25, iridescence: 0.15 });
    applyPBRMaterialOverrides(material, { clearcoat: 0.9, clearcoatRoughness: 0.1, transmission: 0.7, ior: 2.1, sheen: 0.8, iridescence: 0.6 });
    expect(material.clearcoat).toBe(0.9); expect(material.transmission).toBe(0.7);
    expect(material.ior).toBe(2.1); expect(material.sheen).toBe(0.8); expect(material.iridescence).toBe(0.6);
    applyPBRMaterialOverrides(material, {});
    expect(material.clearcoat).toBe(0.2); expect(material.clearcoatRoughness).toBe(0.4);
    expect(material.transmission).toBe(0.1); expect(material.ior).toBe(1.33);
    expect(material.sheen).toBe(0.25); expect(material.iridescence).toBe(0.15);
    material.dispose();
  });
  it('does not mutate unsupported basic materials', () => {
    const material = new THREE.MeshBasicMaterial({ color: 0xff0000 });
    expect(applyPBRMaterialOverrides(material, { roughness: 0.1 })).toBe(false);
    material.dispose();
  });
  it('applies once per unique material and summarizes physical values', () => {
    const root = new THREE.Group();
    const material = new THREE.MeshPhysicalMaterial({ roughness: 0.6, metalness: 0.2 });
    root.add(new THREE.Mesh(new THREE.BoxGeometry(), material), new THREE.Mesh(new THREE.SphereGeometry(), material));
    expect(applyPBROverridesToObject(root, { roughness: 0.3, clearcoat: 0.7 })).toBe(1);
    expect(summarizePBRMaterialSettings(root)?.roughness).toBeCloseTo(0.3);
    expect(summarizePBRMaterialSettings(root)?.metalness).toBeCloseTo(0.2);
    expect(summarizePBRMaterialSettings(root)?.clearcoat).toBeCloseTo(0.7);
    expect(hasPhysicalPBRMaterials(root)).toBe(true);
    root.traverse((child) => { if (child instanceof THREE.Mesh) child.geometry.dispose(); });
    material.dispose();
  });
  it('does not report physical features for standard-only materials', () => {
    const root = new THREE.Group();
    root.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial()));
    expect(hasPhysicalPBRMaterials(root)).toBe(false);
    root.traverse((child) => { if (child instanceof THREE.Mesh) { child.geometry.dispose(); child.material.dispose(); } });
  });
});
