import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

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

export async function saveAndShareBlob(
  blob: Blob,
  filename: string,
  shareAfterSave = false
): Promise<string> {
  const safeName = filename.replace(/[^a-zA-Z0-9._-]/g, '_');

  if (Capacitor.isNativePlatform()) {
    const data = await blobToBase64(blob);
    const written = await Filesystem.writeFile({
      path: `Studio3D/${safeName}`,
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
    return written.uri;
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
