import Dexie, { type Table } from 'dexie';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import {
  buildS3DManifest,
  validateS3DSceneFile,
  type S3DSceneFile,
} from '../../domain/project/schema';

export interface StoredProjectRecord {
  id: string;
  name: string;
  updatedAt: number;
  scene: S3DSceneFile;
}

class StudioDatabase extends Dexie {
  projects!: Table<StoredProjectRecord, string>;

  constructor() {
    super('studio_3d_pro_v5');
    this.version(1).stores({
      projects: 'id, updatedAt',
    });
  }
}

const db = new StudioDatabase();
const ACTIVE_PROJECT_ID = 'autosave-current';

export async function saveAutosave(name: string, scene: S3DSceneFile): Promise<void> {
  await db.projects.put({
    id: ACTIVE_PROJECT_ID,
    name,
    updatedAt: Date.now(),
    scene,
  });
}

export async function loadAutosave(): Promise<StoredProjectRecord | undefined> {
  return db.projects.get(ACTIVE_PROJECT_ID);
}

export function packProjectToS3D(name: string, scene: S3DSceneFile): Blob {
  const manifest = buildS3DManifest(ACTIVE_PROJECT_ID, name);
  const zipped = zipSync({
    'manifest.json': strToU8(JSON.stringify(manifest, null, 2)),
    'scene.json': strToU8(JSON.stringify(scene, null, 2)),
  });
  return new Blob([zipped], { type: 'application/zip' });
}

export async function unpackProjectFromS3D(file: File): Promise<S3DSceneFile> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const archive = unzipSync(bytes);
  const sceneBytes = archive['scene.json'];
  if (!sceneBytes) {
    throw new Error('ملف .s3d غير صالح: ينقصه scene.json');
  }
  const parsed: unknown = JSON.parse(strFromU8(sceneBytes));
  if (!validateS3DSceneFile(parsed)) {
    throw new Error('بيانات المشهد داخل .s3d غير متوافقة.');
  }
  return parsed;
}
