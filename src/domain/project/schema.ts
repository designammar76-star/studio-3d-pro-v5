import type { SceneEntity } from '../scene/types';
import type { LightingPresetId } from '../lighting/presets';

export const S3D_FORMAT_VERSION = '1.0.0';

export interface S3DManifest {
  format: 'S3D';
  formatVersion: string;
  application: { name: string; version: string };
  project: { id: string; name: string; createdAt: string; modifiedAt: string };
  scene: { path: string; units: 'meters'; upAxis: 'Y' };
}

export interface S3DSceneFile {
  schemaVersion: 1;
  lightingPreset: LightingPresetId;
  exposure: number;
  entities: SceneEntity[];
}

export function buildS3DManifest(projectId: string, name: string, nowIso = new Date().toISOString()): S3DManifest {
  return {
    format: 'S3D',
    formatVersion: S3D_FORMAT_VERSION,
    application: { name: 'Studio 3D Pro', version: '5.0.0' },
    project: { id: projectId, name, createdAt: nowIso, modifiedAt: nowIso },
    scene: { path: 'scene.json', units: 'meters', upAxis: 'Y' },
  };
}

export function validateS3DSceneFile(raw: unknown): raw is S3DSceneFile {
  if (!raw || typeof raw !== 'object') return false;
  const obj = raw as Record<string, unknown>;
  return obj.schemaVersion === 1 && Array.isArray(obj.entities);
}
