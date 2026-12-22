import { describe, expect, it } from 'vitest';
import {
  EXPORT_FOLDER_NAME,
  buildExportFilename,
  formatFileSize,
  getDisplayExportPath,
  sanitizeFilename,
} from '../../src/infrastructure/capacitor/FileBridge';

describe('FileBridge helpers', () => {
  it('uses the exact requested folder name', () => {
    expect(EXPORT_FOLDER_NAME).toBe('Studio 3d pro models');
  });

  it('sanitizes unsafe characters in filenames', () => {
    expect(sanitizeFilename('my model:v1/2.glb')).toBe('my_model_v1_2.glb');
    expect(sanitizeFilename('   ')).toBe('studio_3d_export.bin');
  });

  it('builds deterministic timestamped export filenames', () => {
    const dt = new Date(2026, 11, 22, 9, 5, 3);
    expect(buildExportFilename('studio_3d_model', 'glb', dt)).toBe(
      'studio_3d_model_20261222_090503.glb'
    );
    expect(buildExportFilename('project', '.S3D', dt)).toBe(
      'project_20261222_090503.s3d'
    );
  });

  it('formats user-facing Android display path', () => {
    expect(getDisplayExportPath('car.glb')).toBe('Documents/Studio 3d pro models/car.glb');
  });

  it('formats file sizes cleanly', () => {
    expect(formatFileSize(0)).toBe('0 B');
    expect(formatFileSize(512)).toBe('512 B');
    expect(formatFileSize(2048)).toBe('2.0 KB');
    expect(formatFileSize(3 * 1024 * 1024)).toBe('3.00 MB');
  });
});
