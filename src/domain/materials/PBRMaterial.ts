export interface PBRMaterialSettings {
  roughness: number; metalness: number; opacity: number; normalScale: number;
  aoMapIntensity: number; emissiveIntensity: number; envMapIntensity: number;
  clearcoat?: number; clearcoatRoughness?: number; transmission?: number; ior?: number;
  sheen?: number; sheenRoughness?: number; iridescence?: number; iridescenceIOR?: number;
}
export type PBRMaterialOverrides = Partial<PBRMaterialSettings>;
export const DEFAULT_PBR_MATERIAL_SETTINGS: PBRMaterialSettings = {
  roughness: 0.5, metalness: 0, opacity: 1, normalScale: 1,
  aoMapIntensity: 1, emissiveIntensity: 1, envMapIntensity: 1,
};
const clampFinite = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));
/** Missing fields retain their imported material value. */
export function normalizePBRMaterialOverrides(input: PBRMaterialOverrides | undefined): PBRMaterialOverrides {
  if (!input) return {};
  const output: PBRMaterialOverrides = {};
  const ranges: Record<keyof PBRMaterialSettings, [number, number]> = {
    roughness: [0, 1], metalness: [0, 1], opacity: [0, 1], normalScale: [0, 2],
    aoMapIntensity: [0, 2], emissiveIntensity: [0, 5], envMapIntensity: [0, 5],
    clearcoat: [0, 1], clearcoatRoughness: [0, 1], transmission: [0, 1], ior: [1, 2.333],
    sheen: [0, 1], sheenRoughness: [0, 1], iridescence: [0, 1], iridescenceIOR: [1, 2.333],
  };
  for (const key of Object.keys(ranges) as Array<keyof PBRMaterialSettings>) {
    const value = input[key];
    if (typeof value === 'number' && Number.isFinite(value)) {
      output[key] = clampFinite(value, ranges[key][0], ranges[key][1]);
    }
  }
  return output;
}
