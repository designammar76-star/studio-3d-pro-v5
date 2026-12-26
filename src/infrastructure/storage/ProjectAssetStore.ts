import type { S3DAssetFile, S3DAssetKind } from '../../domain/project/schema';

interface InMemoryAsset {
  id: string;
  kind: S3DAssetKind;
  filename: string;
  mimeType: string;
  blob: Blob;
}

async function readBlobBytes(blob: Blob): Promise<Uint8Array> {
  if (typeof blob.arrayBuffer === 'function') {
    return new Uint8Array(await blob.arrayBuffer());
  }
  if (typeof FileReader === 'undefined') {
    throw new Error('هذه البيئة لا تدعم قراءة ملفات المشروع الثنائية.');
  }
  return new Promise<Uint8Array>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (reader.result instanceof ArrayBuffer) resolve(new Uint8Array(reader.result));
      else reject(new Error('تعذرت قراءة بيانات الملف الثنائي.'));
    };
    reader.onerror = () => reject(reader.error ?? new Error('فشلت قراءة ملف المشروع.'));
    reader.readAsArrayBuffer(blob);
  });
}

/**
 * Holds the original binary files for the current project without eagerly
 * duplicating their bytes. Binary copies are materialized only at save/export.
 */
export class ProjectAssetStore {
  private readonly assets = new Map<string, InMemoryAsset>();
  private sequence = 0;

  addFile(file: File, kind: S3DAssetKind): string {
    return this.addBlob(file, file.name || `asset-${kind}`, kind, file.type);
  }

  addBlob(blob: Blob, filename: string, kind: S3DAssetKind, mimeType = blob.type): string {
    const safeName = filename.replace(/[\\/\\0]/g, '_').slice(0, 160) || `asset-${kind}`;
    this.sequence += 1;
    const id = `asset-${kind}-${Date.now().toString(36)}-${this.sequence.toString(36)}`;
    this.assets.set(id, {
      id,
      kind,
      filename: safeName,
      mimeType: mimeType || 'application/octet-stream',
      blob,
    });
    return id;
  }

  getFile(id: string): File | null {
    const asset = this.assets.get(id);
    if (!asset) return null;
    return new File([asset.blob], asset.filename, { type: asset.mimeType });
  }

  replaceBlob(id: string, blob: Blob, filename?: string, mimeType = blob.type): void {
    const existing = this.assets.get(id);
    if (!existing) {
      throw new Error(`لا يوجد أصل بالمعرّف ${id} لاستبداله.`);
    }

    const safeName = (filename ?? existing.filename)
      .replace(/[\\/\\0]/g, '_')
      .slice(0, 160) || existing.filename;

    this.assets.set(id, {
      ...existing,
      filename: safeName,
      mimeType: mimeType || existing.mimeType,
      blob,
    });
  }

  has(id: string): boolean {
    return this.assets.has(id);
  }

  getKind(id: string): S3DAssetKind | null {
    return this.assets.get(id)?.kind ?? null;
  }

  remove(id: string): void {
    this.assets.delete(id);
  }

  retainKind(kind: S3DAssetKind, keepIds: Iterable<string>): void {
    const keep = new Set(keepIds);
    for (const [id, asset] of this.assets) {
      if (asset.kind === kind && !keep.has(id)) this.assets.delete(id);
    }
  }

  clear(): void {
    this.assets.clear();
  }

  replace(assets: S3DAssetFile[]): void {
    this.clear();
    for (const asset of assets) {
      const copy = new Uint8Array(asset.data.byteLength);
      copy.set(asset.data);
      this.assets.set(asset.id, {
        id: asset.id,
        kind: asset.kind,
        filename: asset.filename,
        mimeType: asset.mimeType,
        blob: new Blob([copy.buffer], { type: asset.mimeType }),
      });
    }
  }

  async snapshot(): Promise<S3DAssetFile[]> {
    const result: S3DAssetFile[] = [];
    for (const asset of this.assets.values()) {
      result.push({
        id: asset.id,
        kind: asset.kind,
        filename: asset.filename,
        mimeType: asset.mimeType,
        sizeBytes: asset.blob.size,
        data: await readBlobBytes(asset.blob),
      });
    }
    return result;
  }
}
