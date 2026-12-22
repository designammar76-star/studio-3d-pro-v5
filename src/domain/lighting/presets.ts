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
    id: 'studio',
    label: 'استوديو',
    keyColor: '#ffffff',
    keyIntensity: 1.35,
    keyPos: [8, 12, 6],
    hemiSky: '#f8fafc',
    hemiGround: '#1e293b',
    hemiIntensity: 0.8,
    rimColor: '#93c5fd',
    rimIntensity: 0.5,
    exposure: 1.0,
    background: '#0b0f17',
  },
  {
    id: 'sunset',
    label: 'غروب',
    keyColor: '#ffb482',
    keyIntensity: 1.65,
    keyPos: [14, 5, 8],
    hemiSky: '#fda4af',
    hemiGround: '#1e1b2e',
    hemiIntensity: 0.65,
    rimColor: '#a78bfa',
    rimIntensity: 0.55,
    exposure: 1.08,
    background: '#17111e',
  },
  {
    id: 'showroom',
    label: 'معرض',
    keyColor: '#f8fafc',
    keyIntensity: 1.55,
    keyPos: [4, 15, 4],
    hemiSky: '#ffffff',
    hemiGround: '#334155',
    hemiIntensity: 0.95,
    rimColor: '#e2e8f0',
    rimIntensity: 0.6,
    exposure: 1.12,
    background: '#141923',
  },
  {
    id: 'dramatic',
    label: 'درامي',
    keyColor: '#fff7ed',
    keyIntensity: 1.9,
    keyPos: [-10, 9, 4],
    hemiSky: '#64748b',
    hemiGround: '#090d14',
    hemiIntensity: 0.35,
    rimColor: '#f43f5e',
    rimIntensity: 0.85,
    exposure: 0.92,
    background: '#06080d',
  },
];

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
