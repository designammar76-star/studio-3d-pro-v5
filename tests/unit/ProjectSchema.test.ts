import { describe, expect, it } from 'vitest';
import { buildS3DManifest, validateS3DSceneFile } from '../../src/domain/project/schema';

describe('S3D Project Schema', () => {
  it('builds a valid S3D v1.0.0 manifest', () => {
    const manifest = buildS3DManifest('p-1', 'MyCity', '2026-12-22T00:00:00Z');
    expect(manifest.format).toBe('S3D');
    expect(manifest.formatVersion).toBe('1.0.0');
    expect(manifest.project.name).toBe('MyCity');
  });

  it('validates scene files safely', () => {
    expect(validateS3DSceneFile({ schemaVersion: 1, lightingPreset: 'studio', exposure: 1, entities: [] })).toBe(true);
    expect(validateS3DSceneFile({ schemaVersion: 2, entities: [] })).toBe(false);
    expect(validateS3DSceneFile(null)).toBe(false);
  });
});
