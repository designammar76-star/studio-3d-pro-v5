import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';

export async function loadModelFromFile(file: File): Promise<THREE.Object3D> {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  const buffer = await file.arrayBuffer();

  if (ext === 'glb' || ext === 'gltf') {
    const loader = new GLTFLoader();
    return new Promise((resolve, reject) => {
      loader.parse(buffer, '', (gltf) => resolve(gltf.scene), reject);
    });
  }

  if (ext === 'obj') {
    const loader = new OBJLoader();
    const text = new TextDecoder().decode(buffer);
    return loader.parse(text);
  }

  if (ext === 'stl') {
    const loader = new STLLoader();
    const geo = loader.parse(buffer);
    geo.computeVertexNormals();
    return new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.45, metalness: 0.25 })
    );
  }

  if (ext === 'fbx') {
    const loader = new FBXLoader();
    return loader.parse(buffer, '');
  }

  throw new Error(`صيغة الملف غير مدعومة: .${ext}`);
}

export async function loadHDRFromFile(file: File): Promise<THREE.DataTexture> {
  const loader = new RGBELoader();
  const buffer = await file.arrayBuffer();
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
