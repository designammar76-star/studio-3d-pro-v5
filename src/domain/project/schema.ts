import type { SceneEntity, Vec3 } from '../scene/types';
import type { LightingPresetId } from '../lighting/presets';
import type { ColorGradeSettings } from '../lighting/presets';

export const S3D_FORMAT_VERSION = '2.0.0';
export const S3D_SCHEMA_VERSION = 2 as const;

export interface S3DCameraState {
  position: Vec3;
  target: Vec3;
}

export interface S3DLightingState {
  keyLightIntensity: number;
  hemisphereIntensity: number;
  rimLightIntensity: number;
  environmentIntensity: number;
  environmentRotation: number;
}

export type S3DAssetKind = 'model' | 'texture' | 'environment';

export interface S3DAssetMetadata {
  id: string;
  kind: S3DAssetKind;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  path: string;
}

export interface S3DAssetFile extends Omit<S3DAssetMetadata, 'path'> {
  data: Uint8Array;
}

export interface S3DManifest {
  format: 'S3D';
  formatVersion: string;
  application: { name: string; version: string };
  project: { id: string; name: string; createdAt: string; modifiedAt: string };
  scene: { path: string; units: 'meters'; upAxis: 'Y' };
  assets: S3DAssetMetadata[];
}

export interface S3DSceneFile {
  /** Version 1 remains in the union for typed legacy callers; new files are version 2. */
  schemaVersion: 1 | 2;
  lightingPreset: LightingPresetId;
  exposure: number;
  entities: SceneEntity[];
  colorGrade?: ColorGradeSettings;
  lighting?: S3DLightingState;
  camera?: S3DCameraState;
  environmentAssetId?: string;
}

export interface S3DProjectBundle {
  scene: S3DSceneFile;
  assets: S3DAssetFile[];
}

export function buildS3DManifest(
  projectId: string,
  name: string,
  assets: S3DAssetMetadata[] = [],
  nowIso = new Date().toISOString()
): S3DManifest {
  return {
    format: 'S3D',
    formatVersion: S3D_FORMAT_VERSION,
    application: { name: 'Studio 3D Pro', version: '5.0.0' },
    project: { id: projectId, name, createdAt: nowIso, modifiedAt: nowIso },
    scene: { path: 'scene.json', units: 'meters', upAxis: 'Y' },
    assets,
  };
}

export function migrateS3DSceneFile(raw: unknown): S3DSceneFile | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.entities)) return null;
  if (obj.schemaVersion !== 1 && obj.schemaVersion !== 2) return null;
  if (typeof obj.lightingPreset !== 'string' || typeof obj.exposure !== 'number') return null;
  return {
    ...(obj as unknown as S3DSceneFile),
    schemaVersion: S3D_SCHEMA_VERSION,
  };
}

export function validateS3DSceneFile(raw: unknown): raw is S3DSceneFile {
  return migrateS3DSceneFile(raw) !== null;
}
