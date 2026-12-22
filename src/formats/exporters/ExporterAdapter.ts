import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { OBJExporter } from 'three/examples/jsm/exporters/OBJExporter.js';
import { STLExporter } from 'three/examples/jsm/exporters/STLExporter.js';

export async function exportSceneToGLB(root: THREE.Object3D): Promise<Blob> {
  const exporter = new GLTFExporter();
  return new Promise((resolve, reject) => {
    exporter.parse(
      root,
      (res) => {
        if (res instanceof ArrayBuffer) {
          resolve(new Blob([res], { type: 'model/gltf-binary' }));
        } else {
          resolve(new Blob([JSON.stringify(res)], { type: 'application/json' }));
        }
      },
      reject,
      { binary: true }
    );
  });
}

export function exportSceneToOBJ(root: THREE.Object3D): Blob {
  const exporter = new OBJExporter();
  return new Blob([exporter.parse(root)], { type: 'text/plain;charset=utf-8' });
}

export function exportSceneToSTL(root: THREE.Object3D): Blob {
  const exporter = new STLExporter();
  const data = exporter.parse(root, { binary: true });
  const copy = new Uint8Array(data.buffer, data.byteOffset, data.byteLength).slice();
  return new Blob([copy], { type: 'application/octet-stream' });
}

export function captureCanvasPNG(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('تعذر التقاط صورة PNG من المشهد.'));
    }, 'image/png');
  });
}
