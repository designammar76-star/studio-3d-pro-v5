import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';

function normalizeImportedObject(obj: THREE.Object3D): THREE.Object3D {
  const wrapper = new THREE.Group();
  wrapper.add(obj);
  obj.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(obj);
  if (!box.isEmpty()) {
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const maxDim = Math.max(size.x, size.y, size.z, 0.001);
    const scale = 3.0 / maxDim;
    obj.scale.multiplyScalar(scale);
    obj.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
  }
  return wrapper;
}

function detectFormat(buffer: ArrayBuffer, filename: string): string {
  const ext = filename.split('.').pop()?.toLowerCase() ?? '';
  if (['glb', 'gltf', 'obj', 'stl', 'fbx'].includes(ext)) return ext;

  const bytes = new Uint8Array(buffer);
  if (bytes.length >= 4 && bytes[0] === 0x67 && bytes[1] === 0x6c && bytes[2] === 0x54 && bytes[3] === 0x46) {
    return 'glb';
  }
  const head = new TextDecoder().decode(bytes.subarray(0, Math.min(256, bytes.length))).trimStart();
  if (head.startsWith('{') && head.includes('"asset"')) return 'gltf';
  if (head.includes('Kaydara FBX') || head.includes('FBXHeaderExtension')) return 'fbx';
  if (head.startsWith('solid ')) return 'stl';
  if (/^(#|v\s|o\s|g\s)/m.test(head)) return 'obj';
  if (bytes.length >= 84) {
    const dv = new DataView(buffer);
    const triCount = dv.getUint32(80, true);
    if (84 + triCount * 50 === bytes.length) return 'stl';
  }
  return ext || 'unknown';
}

async function readFileAsArrayBuffer(file: File): Promise<ArrayBuffer> {
  if (typeof file.arrayBuffer === 'function') {
    try {
      const buf = await file.arrayBuffer();
      if (buf.byteLength > 0) return buf;
    } catch {
      // Fallback to FileReader for Android WebView content:// URIs
    }
  }
  return new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (reader.result instanceof ArrayBuffer) resolve(reader.result);
      else reject(new Error('تعذر قراءة بيانات الملف'));
    };
    reader.onerror = () => reject(reader.error ?? new Error('تعذر قراءة الملف من الجهاز'));
    reader.readAsArrayBuffer(file);
  });
}

export async function loadModelFromFile(file: File): Promise<THREE.Object3D> {
  const buffer = await readFileAsArrayBuffer(file);
  if (buffer.byteLength === 0) {
    throw new Error('الملف فارغ أو تعذر الوصول إلى محتواه على الجهاز');
  }
  const fmt = detectFormat(buffer, file.name || '');
  let obj: THREE.Object3D;

  if (fmt === 'glb' || fmt === 'gltf') {
    const loader = new GLTFLoader();
    obj = await new Promise((resolve, reject) => {
      loader.parse(
        buffer,
        '',
        (gltf) => {
          if (!gltf?.scene) reject(new Error('ملف GLB/GLTF لا يحتوي على مشهد صالح'));
          else resolve(gltf.scene);
        },
        (err) => {
          const msg = err instanceof Error ? err.message : String(err);
          reject(new Error(`فشل تحليل ملف GLB/GLTF: ${msg}`));
        }
      );
    });
  } else if (fmt === 'obj') {
    const loader = new OBJLoader();
    obj = loader.parse(new TextDecoder().decode(buffer));
  } else if (fmt === 'stl') {
    const loader = new STLLoader();
    const geo = loader.parse(buffer);
    geo.computeVertexNormals();
    obj = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.45, metalness: 0.25 })
    );
  } else if (fmt === 'fbx') {
    const loader = new FBXLoader();
    obj = loader.parse(buffer, '');
  } else {
    throw new Error(`صيغة الملف غير مدعومة (${fmt})`);
  }

  return normalizeImportedObject(obj);
}

export async function loadHDRFromFile(file: File): Promise<THREE.DataTexture> {
  const loader = new RGBELoader();
  const buffer = await readFileAsArrayBuffer(file);
  const texData = loader.parse(buffer);
  const data =
    texData.data instanceof Float32Array
      ? new Float32Array(texData.data)
      : new Uint8Array(texData.data);
  const texture = new THREE.DataTexture(data, texData.width, texData.height, THREE.RGBAFormat);
  texture.mapping = THREE.EquirectangularReflectionMapping;
  texture.needsUpdate = true;
  return texture;
}
