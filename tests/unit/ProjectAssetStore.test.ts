import { describe, expect, it } from 'vitest';
import { ProjectAssetStore } from '../../src/infrastructure/storage/ProjectAssetStore';

describe('ProjectAssetStore', () => {
  it('stores a blob with metadata and restores it as a File', () => {
    const store = new ProjectAssetStore();
    const data = new Uint8Array([1, 2, 3, 255]);
    const blob = new Blob([data.buffer], { type: 'application/octet-stream' });
    const id = store.addBlob(blob, 'fixture.bin', 'model', 'application/octet-stream');
    const file = store.getFile(id);
    expect(file).not.toBeNull();
    expect(file?.name).toBe('fixture.bin');
    expect(file?.type).toBe('application/octet-stream');
    expect(file?.size).toBe(4);
  });

  it('round-trips the exact binary data through snapshots', async () => {
    const store = new ProjectAssetStore();
    const data = new Uint8Array([0, 1, 127, 128, 255]);
    const id = store.addBlob(new Blob([data.buffer]), 'bytes.bin', 'texture');
    const snapshot = await store.snapshot();
    expect(snapshot[0].id).toBe(id);
    expect(Array.from(snapshot[0].data)).toEqual(Array.from(data));
    expect(snapshot[0].sizeBytes).toBe(data.byteLength);
  });

  it('replaces the complete asset set from a project bundle', async () => {
    const first = new ProjectAssetStore();
    const data = new Uint8Array([7, 8]);
    const id = first.addBlob(new Blob([data.buffer]), 'asset.bin', 'environment');
    const bundle = await first.snapshot();

    const restored = new ProjectAssetStore();
    restored.addBlob(new Blob([new Uint8Array([9]).buffer]), 'old.bin', 'texture');
    restored.replace(bundle);
    expect(restored.has(id)).toBe(true);
    expect(restored.getKind(id)).toBe('environment');
    expect(restored.getFile(id)?.name).toBe('asset.bin');
    const restoredSnapshot = await restored.snapshot();
    expect(Array.from(restoredSnapshot[0].data)).toEqual(Array.from(data));
  });

  it('replaces a binary without changing its asset ID or kind', async () => {
    const store = new ProjectAssetStore();
    const id = store.addBlob(new Blob([new Uint8Array([1, 2]).buffer]), 'before.glb', 'model');
    store.replaceBlob(id, new Blob([new Uint8Array([9, 8, 7]).buffer]), 'after.glb', 'model/gltf-binary');
    const snapshot = await store.snapshot();
    expect(snapshot).toHaveLength(1);
    expect(snapshot[0].id).toBe(id);
    expect(snapshot[0].kind).toBe('model');
    expect(snapshot[0].filename).toBe('after.glb');
    expect(Array.from(snapshot[0].data)).toEqual([9, 8, 7]);
  });

  it('retains only referenced assets of the selected kind', async () => {
    const store = new ProjectAssetStore();
    const modelA = store.addBlob(new Blob([new Uint8Array([1]).buffer]), 'a.glb', 'model');
    store.addBlob(new Blob([new Uint8Array([2]).buffer]), 'b.glb', 'model');
    const texture = store.addBlob(new Blob([new Uint8Array([3]).buffer]), 't.png', 'texture');
    store.retainKind('model', [modelA]);
    const snapshot = await store.snapshot();
    expect(snapshot.map((asset) => asset.id)).toContain(modelA);
    expect(snapshot.map((asset) => asset.id)).toContain(texture);
    expect(snapshot.some((asset) => asset.kind === 'model' && asset.id !== modelA)).toBe(false);
  });
});
