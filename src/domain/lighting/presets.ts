export type LightingPresetId = 'studio' | 'sunset' | 'showroom' | 'dramatic';

export interface LightingPreset {
  id: LightingPresetId;
  label: string;
  keyColor: string;
  keyIntensity: number;
  keyPos: [number, number, number];
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  rimColor: string;
  rimIntensity: number;
  exposure: number;
  background: string;
}

export const LIGHTING_PRESETS: LightingPreset[] = [
  {
    id: 'studio', label: 'استوديو', keyColor: '#ffffff', keyIntensity: 1.35, keyPos: [8, 12, 6],
    hemiSky: '#f8fafc', hemiGround: '#1e293b', hemiIntensity: 0.8,
    rimColor: '#93c5fd', rimIntensity: 0.5, exposure: 1.0, background: '#0b0f17',
  },
  {
    id: 'sunset', label: 'غروب', keyColor: '#ffb482', keyIntensity: 1.65, keyPos: [14, 5, 8],
    hemiSky: '#fda4af', hemiGround: '#1e1b2e', hemiIntensity: 0.65,
    rimColor: '#a78bfa', rimIntensity: 0.55, exposure: 1.08, background: '#17111e',
  },
  {
    id: 'showroom', label: 'معرض', keyColor: '#f8fafc', keyIntensity: 1.55, keyPos: [4, 15, 4],
    hemiSky: '#ffffff', hemiGround: '#334155', hemiIntensity: 0.95,
    rimColor: '#e2e8f0', rimIntensity: 0.6, exposure: 1.12, background: '#141923',
  },
  {
    id: 'dramatic', label: 'درامي', keyColor: '#fff7ed', keyIntensity: 1.9, keyPos: [-10, 9, 4],
    hemiSky: '#64748b', hemiGround: '#090d14', hemiIntensity: 0.35,
    rimColor: '#f43f5e', rimIntensity: 0.85, exposure: 0.92, background: '#06080d',
  },
];

export type ColorGradeId = 'natural' | 'cinema' | 'vivid' | 'mono';

export interface ColorGradeSettings {
  exposure: number;
  contrast: number;
  saturation: number;
  brightness: number;
  hueRotate: number;
  sepia: number;
  /** Warm/cool white-balance adjustment, normalized to [-1, 1]. */
  temperature: number;
  /** Green/magenta tint adjustment, normalized to [-1, 1]. */
  tint: number;
}

const clampGradeValue = (value: number | undefined, fallback: number, min: number, max: number): number => {
  if (value === undefined || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
};

/** Normalizes persisted/UI grade values before passing them to the renderer. */
export function normalizeColorGradeSettings(
  settings: Partial<ColorGradeSettings> = {}
): ColorGradeSettings {
  return {
    exposure: clampGradeValue(settings.exposure, 1, 0.1, 4),
    contrast: clampGradeValue(settings.contrast, 1, 0, 2),
    saturation: clampGradeValue(settings.saturation, 1, 0, 2),
    brightness: clampGradeValue(settings.brightness, 1, 0, 2),
    hueRotate: clampGradeValue(settings.hueRotate, 0, -180, 180),
    sepia: clampGradeValue(settings.sepia, 0, 0, 1),
    temperature: clampGradeValue(settings.temperature, 0, -1, 1),
    tint: clampGradeValue(settings.tint, 0, -1, 1),
  };
}

export const COLOR_GRADE_PRESETS: Record<ColorGradeId, { label: string; settings: ColorGradeSettings }> = {
  natural: { label: 'طبيعي', settings: { exposure: 1.0, contrast: 1.0, saturation: 1.0, brightness: 1.0, hueRotate: 0, sepia: 0, temperature: 0, tint: 0 } },
  cinema:  { label: 'سينمائي', settings: { exposure: 1.05, contrast: 1.18, saturation: 0.9, brightness: 0.96, hueRotate: -6, sepia: 0.14, temperature: 0.18, tint: 0.04 } },
  vivid:   { label: 'زاهي', settings: { exposure: 1.1, contrast: 1.14, saturation: 1.42, brightness: 1.04, hueRotate: 0, sepia: 0, temperature: 0.02, tint: 0 } },
  mono:    { label: 'أحادي', settings: { exposure: 1.02, contrast: 1.25, saturation: 0.0, brightness: 1.0, hueRotate: 0, sepia: 0.04, temperature: 0, tint: 0 } },
};

export type CameraPresetId = 'hero' | 'front' | 'side' | 'rear' | 'top';

export interface CameraPreset {
  id: CameraPresetId;
  label: string;
  position: [number, number, number];
  target: [number, number, number];
}

export const CAMERA_PRESETS: CameraPreset[] = [
  { id: 'hero', label: 'رئيسي', position: [6.5, 5.2, 7.2], target: [0, 0.5, 0] },
  { id: 'front', label: 'أمامي', position: [0, 3.0, 9.5], target: [0, 0.5, 0] },
  { id: 'side', label: 'جانبي', position: [9.5, 3.0, 0], target: [0, 0.5, 0] },
  { id: 'rear', label: 'خلفي', position: [0, 3.0, -9.5], target: [0, 0.5, 0] },
  { id: 'top', label: 'علوي', position: [0, 14.0, 0.01], target: [0, 0, 0] },
];
