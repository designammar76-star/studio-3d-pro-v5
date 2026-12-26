export type Vec3 = [number, number, number];

export type TemplateCategory = 'geo' | 'street' | 'urban' | 'imported';

export type TemplateId =
  | 'cube'
  | 'sphere'
  | 'cylinder'
  | 'cone'
  | 'road.straight'
  | 'road.crossX'
  | 'road.crossT'
  | 'road.crossY'
  | 'road.curve45'
  | 'urban.lamp'
  | 'urban.trafficLight'
  | 'urban.sidewalk'
  | 'urban.coneBarrier'
  | 'urban.tree'
  | 'urban.building'
  | 'imported.mesh';

export type MaterialPresetId =
  | 'none'
  | 'asphalt'
  | 'tileLight'
  | 'grass'
  | 'carbon'
  | 'brushed'
  | 'marbleWhite'
  | 'woodOak'
  | 'waterFlow'
  | 'glass';

export type UVMode = 'tile' | 'fit';

import type { PBRMaterialOverrides } from '../materials/PBRMaterial';

export interface TransformData {
  position: Vec3;
  rotation: Vec3;
  scale: Vec3;
}

export interface SceneEntity {
  id: string;
  name: string;
  category: TemplateCategory;
  templateId: TemplateId;
  color: string;
  materialPreset?: MaterialPresetId;
  uvMode?: UVMode;
  uvRepeat?: number;
  /** Explicit scalar PBR overrides; unspecified fields retain imported material values. */
  pbr?: PBRMaterialOverrides;
  /** Binary model snapshot stored in the enclosing .s3d project bundle. */
  modelAssetId?: string;
  /** Optional custom texture binary stored in the enclosing project bundle. */
  customTextureAssetId?: string;
  visible: boolean;
  transform: TransformData;
}

export function createDefaultTransform(x = 0, y = 0, z = 0): TransformData {
  return { position: [x, y, z], rotation: [0, 0, 0], scale: [1, 1, 1] };
}

export function cloneTransform(t: TransformData): TransformData {
  return {
    position: [t.position[0], t.position[1], t.position[2]],
    rotation: [t.rotation[0], t.rotation[1], t.rotation[2]],
    scale: [t.scale[0], t.scale[1], t.scale[2]],
  };
}
