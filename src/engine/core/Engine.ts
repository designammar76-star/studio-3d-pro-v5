import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import {
  buildMeasureResult,
  computeBoundingDimensions,
  type BoundingDimensions,
  type MeasureResult,
} from '../../domain/geometry/MeasureMath';
import {
  clampAboveGroundDeltaY,
  computeMagneticSnap,
  computeScaleForTargetSize,
  type AABB,
  type SnapGuide,
} from '../../domain/geometry/SnapMath';
import type { CameraPreset, LightingPreset } from '../../domain/lighting/presets';
import type {
  MaterialPresetId,
  SceneEntity,
  TransformData,
  UVMode,
  Vec3,
} from '../../domain/scene/types';
import { createProceduralMaterial } from '../materials/ProceduralMaterials';
import { buildTemplateObject } from '../adapters/TemplateFactory';
import { ResourceRegistry } from '../resources/ResourceRegistry';

export interface EngineCallbacks {
  onSelect?: (entityId: string | null, additive: boolean) => void;
  onSubPartSelect?: (entityId: string, partLabel: string) => void;
  onTransformCommit?: (entityId: string, before: TransformData, after: TransformData) => void;
  onMeasureUpdate?: (result: MeasureResult | null, hasStart: boolean) => void;
  onContextLost?: () => void;
  onContextRestored?: () => void;
}

export interface EngineOptions {
  maxDpr?: number;
  backgroundColor?: string;
}

export interface EngineRenderStats {
  drawCalls: number;
  triangles: number;
  geometries: number;
  textures: number;
  objects: number;
}

export interface ExtractedPart {
  name: string;
  object: THREE.Object3D;
  color: string;
  transform: TransformData;
}

type HandleFace = '+x' | '-x' | '+y' | '-y' | '+z' | '-z';

interface EdgeHandleDragState {
  entityId: string;
  face: HandleFace;
  axisIndex: 0 | 1 | 2;
  sign: 1 | -1;
  plane: THREE.Plane;
  startPoint: THREE.Vector3;
  startBox: THREE.Box3;
  startTransform: TransformData;
  startObjPos: THREE.Vector3;
  startObjScale: THREE.Vector3;
}

const HANDLE_FACES: Array<{ face: HandleFace; axis: 0 | 1 | 2; sign: 1 | -1 }> = [
  { face: '+x', axis: 0, sign: 1 },
  { face: '-x', axis: 0, sign: -1 },
  { face: '+y', axis: 1, sign: 1 },
  { face: '-y', axis: 1, sign: -1 },
  { face: '+z', axis: 2, sign: 1 },
  { face: '-z', axis: 2, sign: -1 },
];

/**
 * Pure Three.js WebGL2 engine. Completely decoupled from React and Zustand.
 */
export class StudioEngine {
  private readonly canvas: HTMLCanvasElement;
  private readonly callbacks: EngineCallbacks;
  private readonly maxDpr: number;
  private readonly registry = new ResourceRegistry();

  private renderer: THREE.WebGLRenderer | null = null;
  private pmrem: THREE.PMREMGenerator | null = null;
  private envRenderTarget: THREE.WebGLRenderTarget | null = null;
  private scene: THREE.Scene;
  private contentRoot = new THREE.Group();
  private measureGroup = new THREE.Group();
  private guideGroup = new THREE.Group();
  private selectionGroup = new THREE.Group();
  private handleGroup = new THREE.Group();
  private camera: THREE.PerspectiveCamera;
  private orbit: OrbitControls | null = null;
  private transformGizmo: TransformControls | null = null;

  private hemiLight: THREE.HemisphereLight;
  private keyLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;

  private gridHelper: THREE.GridHelper;
  private axesHelper: THREE.AxesHelper;
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private planeHit = new THREE.Vector3();

  private objects = new Map<string, THREE.Object3D>();
  private animatedTextures = new Set<THREE.Texture>();
  private entitySnapshots = new Map<string, SceneEntity>();
  private selectedId: string | null = null;
  private selectedIds: string[] = [];
  private selectedSubMesh: THREE.Mesh | null = null;
  private transformMode: 'translate' | 'rotate' | 'scale' = 'translate';
  private magnetEnabled = true;
  private partMaterialMode = false;
  private dragStartTransform: TransformData | null = null;

  // Edge-anchored scale handles
  private handleMeshes: THREE.Mesh[] = [];
  private handleGeo: THREE.BoxGeometry;
  private handleMatX: THREE.MeshBasicMaterial;
  private handleMatY: THREE.MeshBasicMaterial;
  private handleMatZ: THREE.MeshBasicMaterial;
  private edgeDrag: EdgeHandleDragState | null = null;

  // Measurement tool
  private measureMode = false;
  private measureStart: Vec3 | null = null;
  private measureMarkerGeo: THREE.SphereGeometry;
  private measureMarkerMat: THREE.MeshBasicMaterial;
  private measureLineMat: THREE.LineBasicMaterial;
  private guideLineMat: THREE.LineBasicMaterial;

  private rafId: number | null = null;
  private disposed = false;
  private contextLost = false;

  private readonly handleResizeBound = () => this.resize();
  private readonly handlePointerDownBound = (e: PointerEvent) => this.onPointerDown(e);
  private readonly handlePointerMoveBound = (e: PointerEvent) => this.onPointerMove(e);
  private readonly handlePointerUpBound = () => this.onPointerUp();
  private readonly handleContextLostBound = (e: Event) => this.onContextLost(e);
  private readonly handleContextRestoredBound = () => this.onContextRestored();

  constructor(
    canvas: HTMLCanvasElement,
    callbacks: EngineCallbacks = {},
    options: EngineOptions = {}
  ) {
    this.canvas = canvas;
    this.callbacks = callbacks;
    this.maxDpr = options.maxDpr ?? 2;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(options.backgroundColor ?? '#0b0f17');
    this.contentRoot.name = 'StudioContentRoot';
    this.measureGroup.name = 'StudioMeasureOverlay';
    this.guideGroup.name = 'StudioSnapGuides';
    this.selectionGroup.name = 'StudioSelectionBoxes';
    this.handleGroup.name = 'StudioScaleHandles';
    this.scene.add(
      this.contentRoot,
      this.measureGroup,
      this.guideGroup,
      this.selectionGroup,
      this.handleGroup
    );

    const w = Math.max(1, canvas.clientWidth || window.innerWidth);
    const h = Math.max(1, canvas.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(50, w / h, 0.05, 300);
    this.camera.position.set(6.5, 5.2, 7.2);

    this.gridHelper = new THREE.GridHelper(32, 64, 0x3b4252, 0x1e2430);
    this.scene.add(this.gridHelper);

    this.axesHelper = new THREE.AxesHelper(2.4);
    this.scene.add(this.axesHelper);

    this.hemiLight = new THREE.HemisphereLight(0xf8fafc, 0x1e293b, 0.8);
    this.keyLight = new THREE.DirectionalLight(0xffffff, 1.35);
    this.keyLight.position.set(8, 12, 6);
    this.rimLight = new THREE.DirectionalLight(0x93c5fd, 0.5);
    this.rimLight.position.set(-7, 5, -8);
    this.scene.add(this.hemiLight, this.keyLight, this.rimLight);

    this.measureMarkerGeo = new THREE.SphereGeometry(0.11, 14, 14);
    this.measureMarkerMat = new THREE.MeshBasicMaterial({ color: 0x06b6d4, depthTest: false });
    this.measureLineMat = new THREE.LineBasicMaterial({ color: 0x22d3ee, depthTest: false });
    this.guideLineMat = new THREE.LineBasicMaterial({ color: 0x10b981, depthTest: false });

    this.handleGeo = new THREE.BoxGeometry(0.22, 0.22, 0.22);
    this.handleMatX = new THREE.MeshBasicMaterial({ color: 0xf43f5e, depthTest: false });
    this.handleMatY = new THREE.MeshBasicMaterial({ color: 0x22c55e, depthTest: false });
    this.handleMatZ = new THREE.MeshBasicMaterial({ color: 0x38bdf8, depthTest: false });
    this.initEdgeHandles();

    this.initRenderer();
    this.bindEvents();
    this.resize();
    this.startLoop();
  }

  private initEdgeHandles(): void {
    for (const def of HANDLE_FACES) {
      const mat =
        def.axis === 0 ? this.handleMatX : def.axis === 1 ? this.handleMatY : this.handleMatZ;
      const mesh = new THREE.Mesh(this.handleGeo, mat);
      mesh.renderOrder = 1000;
      mesh.userData.handleFace = def.face;
      mesh.visible = false;
      this.handleMeshes.push(mesh);
      this.handleGroup.add(mesh);
    }
    this.handleGroup.visible = false;
  }

  private initRenderer(): void {
    const gl = this.canvas.getContext('webgl2', {
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    if (!gl) {
      throw new Error('WebGL2 غير مدعوم على هذا الجهاز أو المتصفح.');
    }

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      context: gl,
      antialias: true,
      preserveDrawingBuffer: true,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;

    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.pmrem.compileEquirectangularShader();

    this.orbit = new OrbitControls(this.camera, this.canvas);
    this.orbit.enableDamping = true;
    this.orbit.dampingFactor = 0.08;
    this.orbit.target.set(0, 0.5, 0);
    this.orbit.update();

    this.transformGizmo = new TransformControls(this.camera, this.canvas);
    this.transformGizmo.addEventListener('dragging-changed', (ev) => {
      const isDragging = Boolean((ev as { value?: boolean }).value);
      if (this.orbit) this.orbit.enabled = !isDragging;
      if (isDragging && this.selectedId) {
        const obj = this.objects.get(this.selectedId);
        if (obj) this.dragStartTransform = this.readTransform(obj);
      } else if (!isDragging && this.selectedId && this.dragStartTransform) {
        this.clearSnapGuides();
        const obj = this.objects.get(this.selectedId);
        if (obj) {
          this.applyGroundClampToObject(obj);
          const after = this.readTransform(obj);
          this.callbacks.onTransformCommit?.(this.selectedId, this.dragStartTransform, after);
        }
        this.dragStartTransform = null;
        this.refreshSelectionVisuals();
      }
    });
    this.transformGizmo.addEventListener('objectChange', () => {
      if (!this.selectedId) return;
      const obj = this.objects.get(this.selectedId);
      if (!obj) return;
      if (this.magnetEnabled && this.transformMode === 'translate') {
        this.applyLiveMagneticSnap(this.selectedId, obj);
      } else if (this.magnetEnabled) {
        this.applyGroundClampToObject(obj);
      }
      this.refreshSelectionVisuals();
    });
    this.scene.add(this.transformGizmo.getHelper());
  }

  private getObjectAABB(obj: THREE.Object3D): AABB | null {
    const box = new THREE.Box3().setFromObject(obj);
    if (box.isEmpty()) return null;
    return {
      min: [box.min.x, box.min.y, box.min.z],
      max: [box.max.x, box.max.y, box.max.z],
    };
  }

  private applyGroundClampToObject(obj: THREE.Object3D): void {
    const aabb = this.getObjectAABB(obj);
    if (!aabb) return;
    const dy = clampAboveGroundDeltaY(aabb, 0);
    if (dy > 1e-5) {
      obj.position.y += dy;
      obj.updateMatrixWorld(true);
    }
  }

  private applyLiveMagneticSnap(movingId: string, obj: THREE.Object3D): void {
    obj.updateMatrixWorld(true);
    const movingBox = this.getObjectAABB(obj);
    if (!movingBox) return;

    const others: AABB[] = [];
    for (const [id, otherObj] of this.objects.entries()) {
      if (id === movingId || !otherObj.visible || this.selectedIds.includes(id)) continue;
      otherObj.updateMatrixWorld(true);
      const b = this.getObjectAABB(otherObj);
      if (b) others.push(b);
    }

    const res = computeMagneticSnap(movingBox, others, 0.35, 0);
    if (res.clampedGroundY || res.snappedX || res.snappedZ) {
      obj.position.x += res.delta[0];
      obj.position.y += res.delta[1];
      obj.position.z += res.delta[2];
      obj.updateMatrixWorld(true);
    }
    this.renderSnapGuides(res.guides);
  }

  private renderSnapGuides(guides: SnapGuide[]): void {
    this.clearSnapGuides();
    for (const g of guides) {
      const geo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(g.from[0], g.from[1], g.from[2]),
        new THREE.Vector3(g.to[0], g.to[1], g.to[2]),
      ]);
      const line = new THREE.Line(geo, this.guideLineMat);
      line.renderOrder = 998;
      this.guideGroup.add(line);
    }
  }

  private clearSnapGuides(): void {
    while (this.guideGroup.children.length > 0) {
      const child = this.guideGroup.children[0];
      this.guideGroup.remove(child);
      if (child instanceof THREE.Line) child.geometry.dispose();
    }
  }

  private refreshSelectionVisuals(): void {
    while (this.selectionGroup.children.length > 0) {
      const child = this.selectionGroup.children[0];
      this.selectionGroup.remove(child);
      if (child instanceof THREE.BoxHelper) {
        child.geometry.dispose();
        const m = child.material;
        if (Array.isArray(m)) m.forEach((x) => x.dispose());
        else m.dispose();
      }
    }

    for (const id of this.selectedIds) {
      const obj = this.objects.get(id);
      if (!obj || !obj.visible) continue;
      const color = id === this.selectedId ? 0xf43f5e : 0x22d3ee;
      const helper = new THREE.BoxHelper(obj, color);
      helper.renderOrder = 995;
      this.selectionGroup.add(helper);
    }

    if (this.partMaterialMode && this.selectedSubMesh && this.selectedSubMesh.visible) {
      const subHelper = new THREE.BoxHelper(this.selectedSubMesh, 0xf59e0b);
      subHelper.renderOrder = 996;
      this.selectionGroup.add(subHelper);
    }

    this.refreshEdgeHandles();
  }

  private refreshEdgeHandles(): void {
    const showHandles =
      this.transformMode === 'scale' &&
      !this.measureMode &&
      !this.partMaterialMode &&
      this.selectedId !== null;
    if (!showHandles || !this.selectedId) {
      this.handleGroup.visible = false;
      this.handleMeshes.forEach((m) => (m.visible = false));
      return;
    }

    const obj = this.objects.get(this.selectedId);
    if (!obj || !obj.visible) {
      this.handleGroup.visible = false;
      return;
    }

    obj.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(obj);
    if (box.isEmpty()) {
      this.handleGroup.visible = false;
      return;
    }

    const center = new THREE.Vector3();
    box.getCenter(center);

    this.handleGroup.visible = true;
    HANDLE_FACES.forEach((def, idx) => {
      const mesh = this.handleMeshes[idx];
      mesh.visible = true;
      mesh.position.copy(center);
      if (def.face === '+x') mesh.position.x = box.max.x;
      else if (def.face === '-x') mesh.position.x = box.min.x;
      else if (def.face === '+y') mesh.position.y = box.max.y;
      else if (def.face === '-y') mesh.position.y = box.min.y;
      else if (def.face === '+z') mesh.position.z = box.max.z;
      else if (def.face === '-z') mesh.position.z = box.min.z;
    });
  }

  private readTransform(obj: THREE.Object3D): TransformData {
    return {
      position: [obj.position.x, obj.position.y, obj.position.z],
      rotation: [obj.rotation.x, obj.rotation.y, obj.rotation.z],
      scale: [obj.scale.x, obj.scale.y, obj.scale.z],
    };
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResizeBound);
    this.canvas.addEventListener('pointerdown', this.handlePointerDownBound);
    window.addEventListener('pointermove', this.handlePointerMoveBound);
    window.addEventListener('pointerup', this.handlePointerUpBound);
    this.canvas.addEventListener('webglcontextlost', this.handleContextLostBound, false);
    this.canvas.addEventListener('webglcontextrestored', this.handleContextRestoredBound, false);
  }

  private unbindEvents(): void {
    window.removeEventListener('resize', this.handleResizeBound);
    this.canvas.removeEventListener('pointerdown', this.handlePointerDownBound);
    window.removeEventListener('pointermove', this.handlePointerMoveBound);
    window.removeEventListener('pointerup', this.handlePointerUpBound);
    this.canvas.removeEventListener('webglcontextlost', this.handleContextLostBound);
    this.canvas.removeEventListener('webglcontextrestored', this.handleContextRestoredBound);
  }

  private onContextLost(e: Event): void {
    e.preventDefault();
    this.contextLost = true;
    this.stopLoop();
    this.callbacks.onContextLost?.();
  }

  private onContextRestored(): void {
    this.contextLost = false;
    for (const entity of this.entitySnapshots.values()) {
      this.removeObjectOnly(entity.id);
      this.createObjectForEntity(entity);
    }
    this.setSelectedEntities(this.selectedIds);
    this.startLoop();
    this.callbacks.onContextRestored?.();
  }

  private handleMeasurePick(rect: DOMRect, e: PointerEvent): void {
    this.setPointerNDC(rect, e);
    this.raycaster.setFromCamera(this.pointer, this.camera);

    const candidates = Array.from(this.objects.values()).filter((o) => o.visible);
    const hits = this.raycaster.intersectObjects(candidates, true);
    let point: Vec3 | null = null;
    if (hits.length > 0) {
      const p = hits[0].point;
      point = [p.x, p.y, p.z];
    } else if (this.raycaster.ray.intersectPlane(this.groundPlane, this.planeHit)) {
      point = [this.planeHit.x, this.planeHit.y, this.planeHit.z];
    }
    if (!point) return;

    if (!this.measureStart) {
      this.clearMeasureVisuals();
      this.measureStart = point;
      const m = new THREE.Mesh(this.measureMarkerGeo, this.measureMarkerMat);
      m.position.set(point[0], point[1], point[2]);
      m.renderOrder = 999;
      this.measureGroup.add(m);
      this.callbacks.onMeasureUpdate?.(null, true);
      return;
    }

    const start = this.measureStart;
    this.measureStart = null;
    const endMarker = new THREE.Mesh(this.measureMarkerGeo, this.measureMarkerMat);
    endMarker.position.set(point[0], point[1], point[2]);
    endMarker.renderOrder = 999;
    this.measureGroup.add(endMarker);

    const lineGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(start[0], start[1], start[2]),
      new THREE.Vector3(point[0], point[1], point[2]),
    ]);
    const line = new THREE.Line(lineGeo, this.measureLineMat);
    line.renderOrder = 999;
    this.measureGroup.add(line);

    const result = buildMeasureResult(start, point);
    this.callbacks.onMeasureUpdate?.(result, false);
  }

  private setPointerNDC(rect: DOMRect, e: PointerEvent): void {
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private tryStartEdgeHandleDrag(rect: DOMRect, e: PointerEvent): boolean {
    if (!this.handleGroup.visible || !this.selectedId) return false;
    this.setPointerNDC(rect, e);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.handleMeshes.filter((m) => m.visible), false);
    if (hits.length === 0) return false;

    const face = hits[0].object.userData.handleFace as HandleFace | undefined;
    if (!face) return false;
    const def = HANDLE_FACES.find((f) => f.face === face);
    if (!def) return false;
    const obj = this.objects.get(this.selectedId);
    if (!obj) return false;

    obj.updateMatrixWorld(true);
    const startBox = new THREE.Box3().setFromObject(obj);
    if (startBox.isEmpty()) return false;

    const camDir = new THREE.Vector3();
    this.camera.getWorldDirection(camDir);
    const axisVec = new THREE.Vector3(
      def.axis === 0 ? 1 : 0,
      def.axis === 1 ? 1 : 0,
      def.axis === 2 ? 1 : 0
    );
    const normal = new THREE.Vector3().crossVectors(axisVec, camDir).cross(axisVec).normalize();
    if (normal.lengthSq() < 0.001) normal.copy(camDir).negate();

    const startPoint = hits[0].object.position.clone();
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, startPoint);

    this.edgeDrag = {
      entityId: this.selectedId,
      face,
      axisIndex: def.axis,
      sign: def.sign,
      plane,
      startPoint,
      startBox,
      startTransform: this.readTransform(obj),
      startObjPos: obj.position.clone(),
      startObjScale: obj.scale.clone(),
    };
    if (this.orbit) this.orbit.enabled = false;
    return true;
  }

  private onPointerDown(e: PointerEvent): void {
    if (this.contextLost || this.disposed || this.transformGizmo?.dragging) return;
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    if (this.measureMode) {
      this.handleMeasurePick(rect, e);
      return;
    }

    if (this.tryStartEdgeHandleDrag(rect, e)) return;

    this.setPointerNDC(rect, e);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const candidates = Array.from(this.objects.values()).filter((o) => o.visible);
    const hits = this.raycaster.intersectObjects(candidates, true);

    if (hits.length > 0 && hits[0].object instanceof THREE.Mesh) {
      const hitMesh = hits[0].object;
      const hitId = (hitMesh.userData.entityId as string | undefined) ?? null;
      if (this.partMaterialMode && hitId) {
        this.selectedSubMesh = hitMesh;
        const partLabel = hitMesh.name || 'قطعة فرعية';
        this.callbacks.onSubPartSelect?.(hitId, partLabel);
        this.refreshSelectionVisuals();
        return;
      }
      this.selectedSubMesh = null;
      this.callbacks.onSelect?.(hitId, e.shiftKey);
      return;
    }

    this.selectedSubMesh = null;
    this.callbacks.onSelect?.(null, e.shiftKey);
  }

  private onPointerMove(e: PointerEvent): void {
    if (!this.edgeDrag || this.disposed) return;
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    this.setPointerNDC(rect, e);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    if (!this.raycaster.ray.intersectPlane(this.edgeDrag.plane, this.planeHit)) return;

    const obj = this.objects.get(this.edgeDrag.entityId);
    if (!obj) return;

    const axis = this.edgeDrag.axisIndex;
    const deltaAxis =
      (this.planeHit.getComponent(axis) - this.edgeDrag.startPoint.getComponent(axis)) *
      this.edgeDrag.sign;

    const startSize =
      this.edgeDrag.startBox.max.getComponent(axis) - this.edgeDrag.startBox.min.getComponent(axis);
    const targetSize = Math.max(0.05, startSize + deltaAxis);
    const ratio = startSize > 1e-5 ? targetSize / startSize : 1;

    // Anchor the opposite edge in world space
    const anchorPos =
      this.edgeDrag.sign === 1
        ? this.edgeDrag.startBox.min.getComponent(axis)
        : this.edgeDrag.startBox.max.getComponent(axis);
    const newScaleAxis = Math.max(0.02, this.edgeDrag.startObjScale.getComponent(axis) * ratio);
    obj.scale.setComponent(axis, newScaleAxis);

    const startCenterOffset =
      this.edgeDrag.startObjPos.getComponent(axis) - anchorPos;
    obj.position.setComponent(axis, anchorPos + startCenterOffset * ratio);
    obj.updateMatrixWorld(true);

    if (this.magnetEnabled) {
      this.applyGroundClampToObject(obj);
    }
    this.refreshSelectionVisuals();
  }

  private onPointerUp(): void {
    if (!this.edgeDrag) return;
    const drag = this.edgeDrag;
    this.edgeDrag = null;
    if (this.orbit) this.orbit.enabled = true;
    const obj = this.objects.get(drag.entityId);
    if (obj) {
      const after = this.readTransform(obj);
      this.callbacks.onTransformCommit?.(drag.entityId, drag.startTransform, after);
    }
    this.refreshSelectionVisuals();
  }

  setMagnetEnabled(enabled: boolean): void {
    this.magnetEnabled = enabled;
    if (!enabled) this.clearSnapGuides();
  }

  setPartMaterialMode(enabled: boolean): void {
    this.partMaterialMode = enabled;
    if (!enabled) this.selectedSubMesh = null;
    this.syncGizmoAttachment();
    this.refreshSelectionVisuals();
  }

  snapEntityToMagneticGuides(id: string): boolean {
    const obj = this.objects.get(id);
    if (!obj) return false;
    obj.updateMatrixWorld(true);
    const movingBox = this.getObjectAABB(obj);
    if (!movingBox) return false;

    const others: AABB[] = [];
    for (const [oid, oObj] of this.objects.entries()) {
      if (oid === id || !oObj.visible) continue;
      oObj.updateMatrixWorld(true);
      const b = this.getObjectAABB(oObj);
      if (b) others.push(b);
    }
    const res = computeMagneticSnap(movingBox, others, 1.5, 0);
    if (!res.clampedGroundY && !res.snappedX && !res.snappedZ) return false;
    obj.position.x += res.delta[0];
    obj.position.y += res.delta[1];
    obj.position.z += res.delta[2];
    obj.updateMatrixWorld(true);
    this.renderSnapGuides(res.guides);
    this.refreshSelectionVisuals();
    return true;
  }

  setEntityDimension(id: string, axis: 'x' | 'y' | 'z', targetMeters: number): TransformData | null {
    const obj = this.objects.get(id);
    if (!obj) return null;
    obj.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(obj);
    if (box.isEmpty()) return null;

    const size = new THREE.Vector3();
    box.getSize(size);
    const idx = axis === 'x' ? 0 : axis === 'y' ? 1 : 2;
    const nextScale = computeScaleForTargetSize(
      size.getComponent(idx),
      obj.scale.getComponent(idx),
      targetMeters
    );
    obj.scale.setComponent(idx, nextScale);
    obj.updateMatrixWorld(true);
    if (this.magnetEnabled) {
      this.applyGroundClampToObject(obj);
    }
    this.refreshSelectionVisuals();
    return this.readTransform(obj);
  }

  extractEntityParts(id: string): ExtractedPart[] {
    const obj = this.objects.get(id);
    if (!obj) return [];
    obj.updateMatrixWorld(true);
    const meshes: THREE.Mesh[] = [];
    obj.traverse((child) => {
      if (child instanceof THREE.Mesh) meshes.push(child);
    });
    if (meshes.length <= 1) return [];

    const worldPos = new THREE.Vector3();
    const worldQuat = new THREE.Quaternion();
    const worldScale = new THREE.Vector3();

    return meshes.map((m, i) => {
      m.getWorldPosition(worldPos);
      m.getWorldQuaternion(worldQuat);
      m.getWorldScale(worldScale);
      const euler = new THREE.Euler().setFromQuaternion(worldQuat);
      const geo = m.geometry.clone();
      const mat = Array.isArray(m.material)
        ? m.material.map((x) => x.clone())
        : m.material.clone();
      const standalone = new THREE.Mesh(geo, mat);
      standalone.name = m.name || `قطعة ${i + 1}`;
      standalone.position.copy(worldPos);
      standalone.rotation.copy(euler);
      standalone.scale.copy(worldScale);

      let hex = '#cbd5e1';
      if (mat instanceof THREE.MeshStandardMaterial) {
        hex = `#${mat.color.getHexString()}`;
      }
      return {
        name: standalone.name,
        object: standalone,
        color: hex,
        transform: this.readTransform(standalone),
      };
    });
  }

  setMeasureMode(enabled: boolean): void {
    this.measureMode = enabled;
    this.measureStart = null;
    if (enabled) {
      this.transformGizmo?.detach();
    } else {
      this.clearMeasureVisuals();
      this.syncGizmoAttachment();
    }
    this.refreshSelectionVisuals();
  }

  clearMeasureVisuals(): void {
    this.measureStart = null;
    while (this.measureGroup.children.length > 0) {
      const child = this.measureGroup.children[0];
      this.measureGroup.remove(child);
      if (child instanceof THREE.Line) child.geometry.dispose();
    }
  }

  getEntityTransform(id: string): TransformData | null {
    const obj = this.objects.get(id);
    return obj ? this.readTransform(obj) : null;
  }

  getEntityDimensions(id: string): BoundingDimensions | null {
    const obj = this.objects.get(id);
    if (!obj) return null;
    const box = new THREE.Box3().setFromObject(obj);
    if (box.isEmpty()) return null;
    return computeBoundingDimensions(
      [box.min.x, box.min.y, box.min.z],
      [box.max.x, box.max.y, box.max.z]
    );
  }

  focusEntity(id: string): boolean {
    const obj = this.objects.get(id);
    if (!obj || !this.orbit) return false;
    const box = new THREE.Box3().setFromObject(obj);
    if (box.isEmpty()) return false;
    const center = new THREE.Vector3();
    const size = new THREE.Vector3();
    box.getCenter(center);
    box.getSize(size);
    const maxDim = Math.max(size.x, size.y, size.z, 0.8);
    const dist = maxDim * 2.2 + 1.5;
    const dir = this.camera.position.clone().sub(this.orbit.target).normalize();
    if (dir.lengthSq() < 0.001) dir.set(1, 0.8, 1).normalize();
    this.orbit.target.copy(center);
    this.camera.position.copy(center).add(dir.multiplyScalar(dist));
    this.orbit.update();
    return true;
  }

  getStats(): EngineRenderStats {
    const info = this.renderer?.info;
    return {
      drawCalls: info?.render.calls ?? 0,
      triangles: info?.render.triangles ?? 0,
      geometries: info?.memory.geometries ?? 0,
      textures: info?.memory.textures ?? 0,
      objects: this.objects.size,
    };
  }

  private createObjectForEntity(entity: SceneEntity): void {
    const obj = buildTemplateObject(entity, this.registry);
    obj.visible = entity.visible;
    this.applyTransformToObject(obj, entity.transform);
    this.contentRoot.add(obj);
    this.objects.set(entity.id, obj);
  }

  private applyTransformToObject(obj: THREE.Object3D, t: TransformData): void {
    obj.position.set(t.position[0], t.position[1], t.position[2]);
    obj.rotation.set(t.rotation[0], t.rotation[1], t.rotation[2]);
    obj.scale.set(t.scale[0], t.scale[1], t.scale[2]);
  }

  private removeObjectOnly(id: string): void {
    const obj = this.objects.get(id);
    if (!obj) return;
    if (this.selectedId === id) this.transformGizmo?.detach();
    this.contentRoot.remove(obj);
    obj.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        if (this.selectedSubMesh === child) this.selectedSubMesh = null;
        this.registry.release(child.geometry);
        if (Array.isArray(child.material)) child.material.forEach((m) => this.registry.release(m));
        else this.registry.release(child.material);
      }
    });
    this.objects.delete(id);
  }

  addEntity(entity: SceneEntity): void {
    this.entitySnapshots.set(entity.id, entity);
    this.removeObjectOnly(entity.id);
    this.createObjectForEntity(entity);
  }

  addImportedObject(id: string, object: THREE.Object3D): void {
    object.traverse((child) => {
      child.userData.entityId = id;
      if (child instanceof THREE.Mesh) {
        this.registry.register(child.geometry);
        if (Array.isArray(child.material)) child.material.forEach((m) => this.registry.register(m));
        else this.registry.register(child.material);
      }
    });
    this.contentRoot.add(object);
    this.objects.set(id, object);
  }

  private getTargetMeshes(id: string): THREE.Mesh[] {
    if (this.partMaterialMode && this.selectedSubMesh && this.selectedSubMesh.userData.entityId === id) {
      return [this.selectedSubMesh];
    }
    const obj = this.objects.get(id);
    if (!obj) return [];
    const meshes: THREE.Mesh[] = [];
    obj.traverse((child) => {
      if (child instanceof THREE.Mesh) meshes.push(child);
    });
    return meshes;
  }

  applyMaterialPreset(id: string, preset: MaterialPresetId): void {
    const targets = this.getTargetMeshes(id);
    if (targets.length === 0) return;
    const { material, animatedTexture } = createProceduralMaterial(preset, this.registry);
    if (animatedTexture) this.animatedTextures.add(animatedTexture);
    for (const mesh of targets) {
      if (Array.isArray(mesh.material)) mesh.material.forEach((m) => this.registry.release(m));
      else this.registry.release(mesh.material);
      mesh.material = material;
      this.registry.register(material);
    }
  }

  async applyCustomTexture(
    id: string,
    file: File,
    uvMode: UVMode = 'tile',
    repeat = 2
  ): Promise<void> {
    const targets = this.getTargetMeshes(id);
    if (targets.length === 0) throw new Error('يرجى تحديد مجسم أو قطعة أولاً.');
    const url = URL.createObjectURL(file);
    try {
      const loader = new THREE.TextureLoader();
      const tex = await loader.loadAsync(url);
      tex.colorSpace = THREE.SRGBColorSpace;
      this.applyUVParamsToTexture(tex, uvMode, repeat);
      this.registry.register(tex);
      const material = this.registry.register(
        new THREE.MeshStandardMaterial({
          map: tex,
          roughness: 0.6,
          metalness: 0.08,
        })
      );
      for (const mesh of targets) {
        if (Array.isArray(mesh.material)) mesh.material.forEach((m) => this.registry.release(m));
        else this.registry.release(mesh.material);
        mesh.material = material;
        this.registry.register(material);
      }
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  updateMaterialUV(id: string, uvMode: UVMode, repeat: number): void {
    const targets = this.getTargetMeshes(id);
    for (const mesh of targets) {
      if (mesh.material instanceof THREE.MeshStandardMaterial && mesh.material.map) {
        this.applyUVParamsToTexture(mesh.material.map, uvMode, repeat);
      }
    }
  }

  private applyUVParamsToTexture(tex: THREE.Texture, uvMode: UVMode, repeat: number): void {
    const r = Math.max(1, Math.min(12, repeat));
    if (uvMode === 'fit') {
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.repeat.set(1, 1);
    } else {
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(r, r);
    }
    tex.needsUpdate = true;
  }

  moveCameraRelative(forward: number, turnRad: number): void {
    if (!this.orbit) return;
    const dir = new THREE.Vector3();
    this.camera.getWorldDirection(dir);
    dir.y = 0;
    if (dir.lengthSq() > 0.0001) dir.normalize();
    if (turnRad !== 0) {
      const offset = this.camera.position.clone().sub(this.orbit.target);
      offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), turnRad);
      this.camera.position.copy(this.orbit.target).add(offset);
    }
    if (forward !== 0) {
      const delta = dir.multiplyScalar(forward);
      this.camera.position.add(delta);
      this.orbit.target.add(delta);
    }
    this.orbit.update();
  }

  setEntityColor(id: string, hexColor: string): void {
    const targets = this.getTargetMeshes(id);
    for (const mesh of targets) {
      if (mesh.material instanceof THREE.MeshStandardMaterial) {
        mesh.material.color.set(hexColor);
      }
    }
  }

  applyTransform(id: string, transform: TransformData): void {
    const snap = this.entitySnapshots.get(id);
    if (snap) this.entitySnapshots.set(id, { ...snap, transform });
    const obj = this.objects.get(id);
    if (obj) {
      this.applyTransformToObject(obj, transform);
      this.refreshSelectionVisuals();
    }
  }

  setEntityVisibility(id: string, visible: boolean): void {
    const snap = this.entitySnapshots.get(id);
    if (snap) this.entitySnapshots.set(id, { ...snap, visible });
    const obj = this.objects.get(id);
    if (obj) obj.visible = visible;
    if (!visible && this.selectedId === id) this.transformGizmo?.detach();
    this.refreshSelectionVisuals();
  }

  removeEntity(id: string): void {
    this.entitySnapshots.delete(id);
    this.removeObjectOnly(id);
    if (this.selectedId === id) this.selectedId = null;
    this.selectedIds = this.selectedIds.filter((x) => x !== id);
    this.refreshSelectionVisuals();
  }

  clearScene(): void {
    for (const id of Array.from(this.objects.keys())) {
      this.removeEntity(id);
    }
    this.clearMeasureVisuals();
    this.clearSnapGuides();
    this.refreshSelectionVisuals();
  }

  setSelectedEntity(id: string | null): void {
    this.selectedId = id;
    this.selectedIds = id ? [id] : [];
    this.syncGizmoAttachment();
    this.refreshSelectionVisuals();
  }

  setSelectedEntities(ids: string[]): void {
    this.selectedIds = [...ids];
    this.selectedId = ids.length > 0 ? ids[ids.length - 1] : null;
    this.syncGizmoAttachment();
    this.refreshSelectionVisuals();
  }

  private syncGizmoAttachment(): void {
    // Use edge-anchored handles in scale mode, center gizmo for translate/rotate
    if (
      !this.selectedId ||
      this.measureMode ||
      this.partMaterialMode ||
      this.transformMode === 'scale'
    ) {
      this.transformGizmo?.detach();
      return;
    }
    const obj = this.objects.get(this.selectedId);
    if (obj && obj.visible) this.transformGizmo?.attach(obj);
    else this.transformGizmo?.detach();
  }

  setTransformMode(mode: 'translate' | 'rotate' | 'scale'): void {
    this.transformMode = mode;
    this.transformGizmo?.setMode(mode);
    this.syncGizmoAttachment();
    this.refreshSelectionVisuals();
  }

  setGridSnap(enabled: boolean, step = 0.5): void {
    if (!this.transformGizmo) return;
    this.transformGizmo.setTranslationSnap(enabled ? step : null);
    this.transformGizmo.setRotationSnap(enabled ? Math.PI / 4 : null);
  }

  setGridVisible(visible: boolean): void {
    this.gridHelper.visible = visible;
    this.axesHelper.visible = visible;
  }

  applyLightingPreset(preset: LightingPreset): void {
    this.keyLight.color.set(preset.keyColor);
    this.keyLight.intensity = preset.keyIntensity;
    this.keyLight.position.set(preset.keyPos[0], preset.keyPos[1], preset.keyPos[2]);
    this.hemiLight.color.set(preset.hemiSky);
    this.hemiLight.groundColor.set(preset.hemiGround);
    this.hemiLight.intensity = preset.hemiIntensity;
    this.rimLight.color.set(preset.rimColor);
    this.rimLight.intensity = preset.rimIntensity;
    this.scene.background = new THREE.Color(preset.background);
    if (this.renderer) this.renderer.toneMappingExposure = preset.exposure;
  }

  setExposure(exposure: number): void {
    if (this.renderer) this.renderer.toneMappingExposure = exposure;
  }

  setEnvironmentHDR(texture: THREE.DataTexture): void {
    if (!this.pmrem) return;
    if (this.envRenderTarget) this.envRenderTarget.dispose();
    this.envRenderTarget = this.pmrem.fromEquirectangular(texture);
    this.scene.environment = this.envRenderTarget.texture;
    texture.dispose();
  }

  clearEnvironmentHDR(): void {
    this.scene.environment = null;
    if (this.envRenderTarget) {
      this.envRenderTarget.dispose();
      this.envRenderTarget = null;
    }
  }

  applyCameraPreset(preset: CameraPreset): void {
    this.camera.position.set(preset.position[0], preset.position[1], preset.position[2]);
    if (this.orbit) {
      this.orbit.target.set(preset.target[0], preset.target[1], preset.target[2]);
      this.orbit.update();
    }
  }

  getExportRoot(): THREE.Object3D {
    return this.contentRoot;
  }

  getCanvas(): HTMLCanvasElement {
    return this.canvas;
  }

  resize(): void {
    if (!this.renderer || this.disposed) return;
    const width = Math.max(1, this.canvas.clientWidth || window.innerWidth);
    const height = Math.max(1, this.canvas.clientHeight || window.innerHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, this.maxDpr);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  startLoop(): void {
    if (this.rafId !== null || this.disposed || this.contextLost) return;
    const tick = () => {
      if (this.disposed || this.contextLost) {
        this.rafId = null;
        return;
      }
      for (const tex of this.animatedTextures) {
        tex.offset.y = (tex.offset.y + 0.006) % 1;
      }
      this.orbit?.update();
      this.renderer?.render(this.scene, this.camera);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  stopLoop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.stopLoop();
    this.unbindEvents();
    this.clearMeasureVisuals();
    this.clearSnapGuides();
    this.handleGeo.dispose();
    this.handleMatX.dispose();
    this.handleMatY.dispose();
    this.handleMatZ.dispose();
    this.measureMarkerGeo.dispose();
    this.measureMarkerMat.dispose();
    this.measureLineMat.dispose();
    this.guideLineMat.dispose();
    this.clearEnvironmentHDR();
    this.pmrem?.dispose();
    this.transformGizmo?.detach();
    this.transformGizmo?.dispose();
    this.orbit?.dispose();
    this.objects.clear();
    this.animatedTextures.clear();
    this.entitySnapshots.clear();
    this.registry.disposeAll();
    this.gridHelper.geometry.dispose();
    (this.gridHelper.material as THREE.Material).dispose();
    this.axesHelper.geometry.dispose();
    (this.axesHelper.material as THREE.Material).dispose();
    this.renderer?.dispose();
    this.renderer = null;
  }
}
