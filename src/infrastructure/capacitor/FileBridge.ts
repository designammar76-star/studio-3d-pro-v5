import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

/**
 * Public folder visible in Android Files app under:
 * Internal Storage / Documents / Studio 3d pro models
 * (Uses Directory.Documents to comply with Android 10–14 Scoped Storage without dangerous permissions.)
 */
export const EXPORT_FOLDER_NAME = 'Studio 3d pro models';

export function sanitizeFilename(filename: string): string {
  const cleaned = filename.trim().replace(/[^a-zA-Z0-9._-]/g, '_');
  return cleaned.length > 0 ? cleaned : 'studio_3d_export.bin';
}

export function buildExportFilename(prefix: string, extension: string, now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = [
    now.getFullYear(),
    pad(now.getMonth() + 1),
    pad(now.getDate()),
    '_',
    pad(now.getHours()),
    pad(now.getMinutes()),
    pad(now.getSeconds()),
  ].join('');
  const cleanExt = extension.replace(/^\.+/, '').toLowerCase();
  const cleanPrefix = sanitizeFilename(prefix).replace(/\.+$/, '');
  return `${cleanPrefix}_${stamp}.${cleanExt}`;
}

export function getDisplayExportPath(filename: string): string {
  return `Documents/${EXPORT_FOLDER_NAME}/${sanitizeFilename(filename)}`;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(reader.error ?? new Error('فشل قراءة البيانات'));
    reader.readAsDataURL(blob);
  });
}

async function ensureExportFolder(): Promise<void> {
  try {
    await Filesystem.mkdir({
      path: EXPORT_FOLDER_NAME,
      directory: Directory.Documents,
      recursive: true,
    });
  } catch {
    // Folder may already exist on Android; writeFile with recursive: true handles it cleanly.
  }
}

export async function saveAndShareBlob(
  blob: Blob,
  filename: string,
  shareAfterSave = false
): Promise<string> {
  const safeName = sanitizeFilename(filename);

  if (Capacitor.isNativePlatform()) {
    const data = await blobToBase64(blob);
    const targetPath = `${EXPORT_FOLDER_NAME}/${safeName}`;

    try {
      await ensureExportFolder();
      const written = await Filesystem.writeFile({
        path: targetPath,
        data,
        directory: Directory.Documents,
        recursive: true,
      });
      if (shareAfterSave) {
        await Share.share({
          title: safeName,
          url: written.uri,
          dialogTitle: 'مشاركة الملف ثلاثي الأبعاد',
        });
      }
      return getDisplayExportPath(safeName);
    } catch {
      // Fallback for older Android WebViews or restricted document storage:
      const fallback = await Filesystem.writeFile({
        path: `${EXPORT_FOLDER_NAME}/${safeName}`,
        data,
        directory: Directory.Cache,
        recursive: true,
      });
      await Share.share({
        title: safeName,
        url: fallback.uri,
        dialogTitle: 'حفظ ومشاركة الملف',
      });
      return `${safeName} (عبر المشاركة)`;
    }
  }

  // Browser / Desktop fallback
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = safeName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return safeName;
}
