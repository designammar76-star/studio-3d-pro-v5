import { describe, expect, it } from 'vitest';
import { buildS3DManifest, migrateS3DSceneFile, validateS3DSceneFile } from '../../src/domain/project/schema';
import { packProjectArchive, unpackProjectArchive } from '../../src/infrastructure/storage/ProjectStorage';

const scene = { schemaVersion: 2 as const, lightingPreset: 'studio' as const, exposure: 1, entities: [] };

describe('S3D Project Schema', () => {
  it('builds a version 2 manifest and retains the timestamp parameter position', () => {
    const manifest = buildS3DManifest('p-1', 'MyCity', '2026-12-22T00:00:00Z');
    expect(manifest.format).toBe('S3D');
    expect(manifest.formatVersion).toBe('2.0.0');
    expect(manifest.project.name).toBe('MyCity');
    expect(manifest.project.createdAt).toBe('2026-12-22T00:00:00Z');
  });
  it('accepts valid v1 and v2 scenes and rejects incomplete values', () => {
    expect(validateS3DSceneFile({ schemaVersion: 1, lightingPreset: 'studio', exposure: 1, entities: [] })).toBe(true);
    expect(validateS3DSceneFile(scene)).toBe(true);
    expect(validateS3DSceneFile({ schemaVersion: 2, entities: [] })).toBe(false);
    expect(validateS3DSceneFile(null)).toBe(false);
  });
  it('migrates v1 to v2 without dropping entity or legacy settings', () => {
    const legacy = { schemaVersion: 1, lightingPreset: 'studio', exposure: 1.2, entities: [{ id: 'e1' }] };
    const migrated = migrateS3DSceneFile(legacy);
    expect(migrated?.schemaVersion).toBe(2);
    expect(migrated?.entities).toEqual(legacy.entities);
    expect(migrated?.exposure).toBe(1.2);
  });
  it('round-trips binary assets through the S3D archive', () => {
    const data = new Uint8Array([0, 1, 2, 127, 128, 255]);
    const zipped = packProjectArchive('asset-test', scene, [{
      id: 'model-1', kind: 'model', filename: 'model.glb', mimeType: 'model/gltf-binary',
      sizeBytes: data.byteLength, data,
    }]);
    const restored = unpackProjectArchive(zipped);
    expect(restored.scene.schemaVersion).toBe(2);
    expect(restored.assets).toHaveLength(1);
    expect(restored.assets[0].filename).toBe('model.glb');
    expect(Array.from(restored.assets[0].data)).toEqual(Array.from(data));
  });
  it('rejects malformed asset IDs', () => {
    expect(() => packProjectArchive('bad', scene, [{
      id: '../model', kind: 'model', filename: 'model.glb', mimeType: 'model/gltf-binary',
      sizeBytes: 0, data: new Uint8Array(),
    }])).toThrow();
  });
  it('rejects invalid ZIP input', () => {
    expect(() => unpackProjectArchive(new Uint8Array([1, 2, 3]))).toThrow();
  });
});
