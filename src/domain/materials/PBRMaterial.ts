export interface PBRMaterialSettings {
  /** Linear-light micro-surface roughness. */
  roughness: number;
  /** Metallic response [0, 1]. */
  metalness: number;
  /** Material opacity [0, 1]. */
  opacity: number;
  /** Normal-map strength, applied uniformly to X and Y. */
  normalScale: number;
  /** Ambient-occlusion map intensity. */
  aoMapIntensity: number;
  /** Emissive map/color intensity. */
  emissiveIntensity: number;
  /** Environment reflection contribution multiplier. */
  envMapIntensity: number;
}

export type PBRMaterialOverrides = Partial<PBRMaterialSettings>;

export const DEFAULT_PBR_MATERIAL_SETTINGS: PBRMaterialSettings = {
  roughness: 0.5,
  metalness: 0,
  opacity: 1,
  normalScale: 1,
  aoMapIntensity: 1,
  emissiveIntensity: 1,
  envMapIntensity: 1,
};

const clampFinite = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

/** Validate only explicitly supplied overrides; absent fields retain each material's imported value. */
export function normalizePBRMaterialOverrides(
  input: PBRMaterialOverrides | undefined
): PBRMaterialOverrides {
  if (!input) return {};
  const output: PBRMaterialOverrides = {};
  const ranges: Record<keyof PBRMaterialSettings, [number, number]> = {
    roughness: [0, 1],
    metalness: [0, 1],
    opacity: [0, 1],
    normalScale: [0, 2],
    aoMapIntensity: [0, 2],
    emissiveIntensity: [0, 5],
    envMapIntensity: [0, 5],
  };
  for (const key of Object.keys(ranges) as Array<keyof PBRMaterialSettings>) {
    const value = input[key];
    if (typeof value === 'number' && Number.isFinite(value)) {
      output[key] = clampFinite(value, ranges[key][0], ranges[key][1]);
    }
  }
  return output;
}
