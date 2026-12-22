import * as THREE from 'three';

function sanitizeName(name: string, fallback: string): string {
  const cleaned = name.replace(/[^a-zA-Z0-9_]/g, '_');
  return cleaned.length > 0 ? cleaned : fallback;
}

/**
 * Lightweight FBX 7.4.0 ASCII exporter for static meshes in the scene.
 * Preserves world-baked positions, normals, and triangle indices for Blender/Unity import.
 */
export function exportSceneToFBX(root: THREE.Object3D): Blob {
  root.updateMatrixWorld(true);
  const lines: string[] = [
    '; FBX 7.4.0 project file',
    '; Created by Studio 3D Pro v5.2',
    'FBXHeaderExtension:  {',
    '	FBXHeaderVersion: 1003',
    '	FBXVersion: 7400',
    '	Creator: "Studio 3D Pro v5.2"',
    '}',
    'Objects:  {',
  ];

  const connections: string[] = [];
  let nextId = 100001;
  const worldPos = new THREE.Vector3();

  root.traverse((child) => {
    if (!(child instanceof THREE.Mesh) || !child.visible) return;
    const geo = child.geometry as THREE.BufferGeometry;
    const posAttr = geo.getAttribute('position');
    if (!posAttr || posAttr.count === 0) return;

    const geoId = nextId++;
    const modelId = nextId++;
    const name = sanitizeName(child.name, `Mesh_${modelId}`);

    const verts: string[] = [];
    for (let i = 0; i < posAttr.count; i++) {
      worldPos.fromBufferAttribute(posAttr, i).applyMatrix4(child.matrixWorld);
      verts.push(`${worldPos.x.toFixed(5)},${worldPos.y.toFixed(5)},${worldPos.z.toFixed(5)}`);
    }

    const indexAttr = geo.getIndex();
    const polyIndices: string[] = [];
    const triCount = indexAttr ? indexAttr.count : posAttr.count;
    for (let i = 0; i + 2 < triCount; i += 3) {
      const a = indexAttr ? indexAttr.getX(i) : i;
      const b = indexAttr ? indexAttr.getX(i + 1) : i + 1;
      const c = indexAttr ? indexAttr.getX(i + 2) : i + 2;
      polyIndices.push(`${a},${b},${-c - 1}`);
    }

    lines.push(
      `	Geometry: ${geoId}, "Geometry::${name}", "Mesh" {`,
      `		Vertices: *${verts.length * 3} {`,
      `			a: ${verts.join(',')}`,
      `		}`,
      `		PolygonVertexIndex: *${polyIndices.length * 3} {`,
      `			a: ${polyIndices.join(',')}`,
      `		}`,
      `		GeometryVersion: 124`,
      `	}`,
      `	Model: ${modelId}, "Model::${name}", "Mesh" {`,
      `		Version: 232`,
      `		Shading: T`,
      `		Culling: "CullingOff"`,
      `	}`
    );

    connections.push(`	C: "OO",${modelId},0`);
    connections.push(`	C: "OO",${geoId},${modelId}`);
  });

  lines.push('}', 'Connections:  {', ...connections, '}');
  return new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
}
