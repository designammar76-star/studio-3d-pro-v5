import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  normalizePBRMaterialOverrides,
} from '../../src/domain/materials/PBRMaterial';
import {
  applyPBRMaterialOverrides,
  applyPBROverridesToObject,
  summarizePBRMaterialSettings,
} from '../../src/engine/materials/PBRMaterialApplicator';

describe('normalizePBRMaterialOverrides', () => {
  it('keeps missing properties absent so imported material values are preserved', () => {
    expect(normalizePBRMaterialOverrides({ roughness: 0.25 })).toEqual({ roughness: 0.25 });
  });

  it('clamps finite values to the supported PBR ranges', () => {
    expect(normalizePBRMaterialOverrides({
      roughness: 2,
      metalness: -1,
      opacity: 2,
      normalScale: 4,
      aoMapIntensity: -1,
      emissiveIntensity: 9,
      envMapIntensity: 8,
    })).toEqual({
      roughness: 1,
      metalness: 0,
      opacity: 1,
      normalScale: 2,
      aoMapIntensity: 0,
      emissiveIntensity: 5,
      envMapIntensity: 5,
    });
  });

  it('ignores non-finite values', () => {
    expect(normalizePBRMaterialOverrides({
      roughness: Number.NaN,
      metalness: Number.POSITIVE_INFINITY,
    })).toEqual({});
  });
});

describe('applyPBRMaterialOverrides', () => {
  it('updates standard material parameters while retaining existing maps and color', () => {
    const map = new THREE.Texture();
    const material = new THREE.MeshStandardMaterial({
      color: 0x123456,
      map,
      roughness: 0.72,
      metalness: 0.13,
    });
    const originalColor = material.color.getHex();
    expect(applyPBRMaterialOverrides(material, { roughness: 0.2, metalness: 0.8 })).toBe(true);
    expect(material.roughness).toBe(0.2);
    expect(material.metalness).toBe(0.8);
    expect(material.map).toBe(map);
    expect(material.color.getHex()).toBe(originalColor);
    material.dispose();
    map.dispose();
  });

  it('restores baseline values when overrides are cleared', () => {
    const material = new THREE.MeshStandardMaterial({
      roughness: 0.73,
      metalness: 0.17,
      opacity: 0.8,
      transparent: true,
      depthWrite: false,
    });
    applyPBRMaterialOverrides(material, { roughness: 0.1, opacity: 0.4 });
    applyPBRMaterialOverrides(material, {});
    expect(material.roughness).toBe(0.73);
    expect(material.opacity).toBe(0.8);
    expect(material.transparent).toBe(true);
    expect(material.depthWrite).toBe(false);
    material.dispose();
  });

  it('does not mutate unsupported basic materials', () => {
    const material = new THREE.MeshBasicMaterial({ color: 0xff0000 });
    expect(applyPBRMaterialOverrides(material, { roughness: 0.1 })).toBe(false);
    material.dispose();
  });

  it('applies overrides once per unique material and summarizes an object', () => {
    const root = new THREE.Group();
    const material = new THREE.MeshPhysicalMaterial({ roughness: 0.6, metalness: 0.2 });
    root.add(
      new THREE.Mesh(new THREE.BoxGeometry(), material),
      new THREE.Mesh(new THREE.SphereGeometry(), material)
    );
    expect(applyPBROverridesToObject(root, { roughness: 0.3 })).toBe(1);
    expect(summarizePBRMaterialSettings(root)?.roughness).toBeCloseTo(0.3);
    expect(summarizePBRMaterialSettings(root)?.metalness).toBeCloseTo(0.2);
    root.traverse((child) => {
      if (child instanceof THREE.Mesh) child.geometry.dispose();
    });
    material.dispose();
  });
});
