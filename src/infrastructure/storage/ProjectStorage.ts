import Dexie, { type Table } from 'dexie';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import {
  buildS3DManifest,
  migrateS3DSceneFile,
  type S3DAssetFile,
  type S3DAssetKind,
  type S3DManifest,
  type S3DProjectBundle,
  type S3DSceneFile,
} from '../../domain/project/schema';

const MAX_ARCHIVE_BYTES = 256 * 1024 * 1024;
const MAX_UNCOMPRESSED_BYTES = 512 * 1024 * 1024;
const MAX_ARCHIVE_ENTRIES = 256;
const SAFE_ASSET_ID = /^[a-zA-Z0-9_-]{1,96}$/;

export interface StoredProjectRecord {
  id: string;
  name: string;
  updatedAt: number;
  scene: S3DSceneFile;
  assets?: S3DAssetFile[];
}

class StudioDatabase extends Dexie {
  projects!: Table<StoredProjectRecord, string>;

  constructor() {
    super('studio_3d_pro_v5');
    this.version(1).stores({ projects: 'id, updatedAt' });
  }
}

const db = new StudioDatabase();
const ACTIVE_PROJECT_ID = 'autosave-current';

export async function saveAutosave(
  name: string,
  scene: S3DSceneFile,
  assets: S3DAssetFile[] = []
): Promise<void> {
  await db.projects.put({
    id: ACTIVE_PROJECT_ID,
    name,
    updatedAt: Date.now(),
    scene,
    assets,
  });
}

export async function loadAutosave(): Promise<StoredProjectRecord | undefined> {
  return db.projects.get(ACTIVE_PROJECT_ID);
}

/**
 * Reject oversized or unsafe ZIP structures before decompression.
 * This limits entry count and expanded bytes to reduce accidental memory exhaustion.
 */
function preflightZipArchive(bytes: Uint8Array): void {
  if (bytes.byteLength > MAX_ARCHIVE_BYTES) {
    throw new Error('ملف المشروع أكبر من الحد المدعوم حالياً (256 MB).');
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const searchStart = Math.max(0, bytes.byteLength - 22 - 0xffff);
  let eocd = -1;
  for (let offset = bytes.byteLength - 22; offset >= searchStart; offset -= 1) {
    if (view.getUint32(offset, true) === 0x06054b50) {
      eocd = offset;
      break;
    }
  }
  if (eocd < 0 || eocd + 22 > bytes.byteLength) {
    throw new Error('ملف .s3d ليس أرشيف ZIP صالحاً.');
  }

  const diskNumber = view.getUint16(eocd + 4, true);
  const centralDisk = view.getUint16(eocd + 6, true);
  const entriesOnDisk = view.getUint16(eocd + 8, true);
  const entryCount = view.getUint16(eocd + 10, true);
  const centralSize = view.getUint32(eocd + 12, true);
  const centralOffset = view.getUint32(eocd + 16, true);
  const commentLength = view.getUint16(eocd + 20, true);

  if (
    diskNumber !== 0 || centralDisk !== 0 || entriesOnDisk !== entryCount ||
    entryCount > MAX_ARCHIVE_ENTRIES || entryCount === 0xffff ||
    centralSize === 0xffffffff || centralOffset === 0xffffffff ||
    eocd + 22 + commentLength > bytes.byteLength ||
    centralOffset + centralSize > eocd
  ) {
    throw new Error('بنية ملف المشروع غير مدعومة أو غير آمنة.');
  }

  let cursor = centralOffset;
  let expandedTotal = 0;
  const decoder = new TextDecoder();
  for (let index = 0; index < entryCount; index += 1) {
    if (cursor + 46 > centralOffset + centralSize || view.getUint32(cursor, true) !== 0x02014b50) {
      throw new Error('فهرس ملفات المشروع تالف.');
    }
    const flags = view.getUint16(cursor + 8, true);
    const method = view.getUint16(cursor + 10, true);
    const compressedSize = view.getUint32(cursor + 20, true);
    const expandedSize = view.getUint32(cursor + 24, true);
    const nameLength = view.getUint16(cursor + 28, true);
    const extraLength = view.getUint16(cursor + 30, true);
    const entryCommentLength = view.getUint16(cursor + 32, true);
    const end = cursor + 46 + nameLength + extraLength + entryCommentLength;

    if (
      end > centralOffset + centralSize ||
      (flags & 1) !== 0 ||
      (method !== 0 && method !== 8) ||
      compressedSize === 0xffffffff || expandedSize === 0xffffffff
    ) {
      throw new Error('يحتوي المشروع على ملف مضغوط أو مشفّر غير مدعوم.');
    }

    const path = decoder.decode(bytes.subarray(cursor + 46, cursor + 46 + nameLength));
    if (
      path.startsWith('/') || path.startsWith('\\') ||
      path.split('/').some((part) => part === '..' || part === '.') ||
      path.includes('\\') || path.includes('\0')
    ) {
      throw new Error('يحتوي المشروع على مسار ملف غير صالح.');
    }

    expandedTotal += expandedSize;
    if (expandedTotal > MAX_UNCOMPRESSED_BYTES) {
      throw new Error('حجم البيانات بعد فك ضغط المشروع يتجاوز 512 MB.');
    }
    cursor = end;
  }
  if (cursor !== centralOffset + centralSize) {
    throw new Error('فهرس ملفات المشروع غير متطابق.');
  }
}

function isAssetKind(value: unknown): value is S3DAssetKind {
  return value === 'model' || value === 'texture' || value === 'environment';
}

function validateAssetList(assets: S3DAssetFile[]): void {
  if (assets.length > MAX_ARCHIVE_ENTRIES - 2) {
    throw new Error('عدد ملفات الأصول في المشروع يتجاوز الحد المدعوم.');
  }
  const ids = new Set<string>();
  let total = 0;
  for (const asset of assets) {
    if (!SAFE_ASSET_ID.test(asset.id) || ids.has(asset.id) || !isAssetKind(asset.kind)) {
      throw new Error('معرّف أحد ملفات الأصول غير صالح أو مكرر.');
    }
    if (
      !asset.filename || asset.filename.length > 160 ||
      asset.filename.includes('/') || asset.filename.includes('\\') ||
      !Number.isInteger(asset.sizeBytes) || asset.sizeBytes < 0 ||
      asset.data.byteLength !== asset.sizeBytes
    ) {
      throw new Error(`بيانات الأصل ${asset.id} غير متطابقة.`);
    }
    ids.add(asset.id);
    total += asset.sizeBytes;
  }
  if (total > MAX_UNCOMPRESSED_BYTES) {
    throw new Error('إجمالي ملفات الأصول يتجاوز 512 MB.');
  }
}

export function packProjectArchive(
  name: string,
  scene: S3DSceneFile,
  assets: S3DAssetFile[] = []
): Uint8Array {
  validateAssetList(assets);
  const metadata = assets.map((asset) => ({
    id: asset.id,
    kind: asset.kind,
    filename: asset.filename,
    mimeType: asset.mimeType,
    sizeBytes: asset.sizeBytes,
    path: `assets/${asset.id}`,
  }));
  const manifest: S3DManifest = buildS3DManifest(
    ACTIVE_PROJECT_ID,
    name,
    new Date().toISOString(),
    metadata
  );
  const entries: Record<string, Uint8Array> = {
    'manifest.json': strToU8(JSON.stringify(manifest, null, 2)),
    'scene.json': strToU8(JSON.stringify(scene, null, 2)),
  };
  for (const asset of assets) entries[`assets/${asset.id}`] = asset.data;
  // GLB/HDR/texture assets are already compressed or binary; level 0 avoids CPU-heavy recompression.
  return zipSync(entries, { level: 0 });
}

export function unpackProjectArchive(bytes: Uint8Array): S3DProjectBundle {
  preflightZipArchive(bytes);
  const archive = unzipSync(bytes);
  const sceneBytes = archive['scene.json'];
  if (!sceneBytes) throw new Error('ملف .s3d غير صالح: ينقصه scene.json');

  let parsedScene: unknown;
  try {
    parsedScene = JSON.parse(strFromU8(sceneBytes));
  } catch {
    throw new Error('ملف scene.json داخل المشروع ليس JSON صالحاً.');
  }
  const scene = migrateS3DSceneFile(parsedScene);
  if (!scene) throw new Error('بيانات المشهد داخل .s3d غير متوافقة.');

  let manifest: unknown;
  if (archive['manifest.json']) {
    try {
      manifest = JSON.parse(strFromU8(archive['manifest.json']));
    } catch {
      throw new Error('ملف manifest.json داخل المشروع تالف.');
    }
  }

  const rawAssets = manifest && typeof manifest === 'object'
    ? (manifest as Record<string, unknown>).assets
    : undefined;
  if (rawAssets !== undefined && !Array.isArray(rawAssets)) {
    throw new Error('قائمة ملفات الأصول داخل manifest غير صالحة.');
  }

  const assets: S3DAssetFile[] = [];
  const ids = new Set<string>();
  let total = 0;
  for (const raw of (rawAssets ?? []) as unknown[]) {
    if (!raw || typeof raw !== 'object') throw new Error('بيانات أصل غير صالحة.');
    const meta = raw as Record<string, unknown>;
    const id = meta.id;
    const kind = meta.kind;
    const filename = meta.filename;
    const mimeType = meta.mimeType;
    const sizeBytes = meta.sizeBytes;
    const path = meta.path;
    if (
      typeof id !== 'string' || !SAFE_ASSET_ID.test(id) || ids.has(id) ||
      !isAssetKind(kind) || typeof filename !== 'string' || !filename ||
      filename.length > 160 || filename.includes('/') || filename.includes('\\') ||
      typeof mimeType !== 'string' || mimeType.length > 128 ||
      typeof sizeBytes !== 'number' || !Number.isInteger(sizeBytes) || sizeBytes < 0 ||
      path !== `assets/${id}`
    ) {
      throw new Error('بيانات أحد الأصول في manifest غير متوافقة.');
    }
    const data = archive[path];
    if (!data || data.byteLength !== sizeBytes) {
      throw new Error(`الأصل ${filename} مفقود أو حجمه غير متطابق.`);
    }
    total += data.byteLength;
    if (total > MAX_UNCOMPRESSED_BYTES) {
      throw new Error('إجمالي ملفات الأصول يتجاوز 512 MB.');
    }
    ids.add(id);
    assets.push({ id, kind, filename, mimeType, sizeBytes, data });
  }

  return { scene, assets };
}

export function packProjectToS3D(
  name: string,
  scene: S3DSceneFile,
  assets: S3DAssetFile[] = []
): Blob {
  const zipped = packProjectArchive(name, scene, assets);
  const output = new Uint8Array(zipped.byteLength);
  output.set(zipped);
  return new Blob([output.buffer], { type: 'application/zip' });
}

export async function unpackProjectBundleFromS3D(file: File): Promise<S3DProjectBundle> {
  if (file.size > MAX_ARCHIVE_BYTES) {
    throw new Error('ملف المشروع أكبر من الحد المدعوم حالياً (256 MB).');
  }
  return unpackProjectArchive(new Uint8Array(await file.arrayBuffer()));
}

/** Backward-compatible scene-only helper retained for older integrations. */
export async function unpackProjectFromS3D(file: File): Promise<S3DSceneFile> {
  const bundle = await unpackProjectBundleFromS3D(file);
  return bundle.scene;
}
