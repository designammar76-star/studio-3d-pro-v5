import { CAMERA_PRESETS, LIGHTING_PRESETS, type CameraPresetId, type LightingPresetId } from '../../domain/lighting/presets';
import {
  cloneTransform,
  createDefaultTransform,
  type SceneEntity,
  type TemplateId,
  type TransformData,
} from '../../domain/scene/types';
import { getTemplateMeta } from '../../domain/templates/catalog';
import type { StudioEngine } from '../../engine/core/Engine';
import {
  captureCanvasPNG,
  exportSceneToGLB,
  exportSceneToOBJ,
  exportSceneToSTL,
} from '../../formats/exporters/ExporterAdapter';
import { loadHDRFromFile, loadModelFromFile } from '../../formats/importers/ImporterAdapter';
import { saveAndShareBlob } from '../../infrastructure/capacitor/FileBridge';
import {
  loadAutosave,
  packProjectToS3D,
  saveAutosave,
  unpackProjectFromS3D,
} from '../../infrastructure/storage/ProjectStorage';
import { useEditorStore, type TransformMode } from '../../stores/editor.store';
import { useSceneStore } from '../../stores/scene.store';
import { HistoryStack } from '../history/HistoryStack';

let seq = 1;

export class SceneController {
  private engine: StudioEngine | null = null;
  private readonly history = new HistoryStack(100);
  private clipboard: SceneEntity | null = null;
  private pasteSeq = 0;
  private lightingPreset: LightingPresetId = 'studio';
  private exposure = 1.0;

  attachEngine(engine: StudioEngine | null): void {
    this.engine = engine;
    if (engine) {
      const ed = useEditorStore.getState();
      engine.setGridVisible(ed.gridVisible);
      engine.setGridSnap(ed.gridSnap, ed.gridStep);
      engine.setTransformMode(ed.transformMode);
      const preset = LIGHTING_PRESETS.find((p) => p.id === this.lightingPreset) ?? LIGHTING_PRESETS[0];
      engine.applyLightingPreset(preset);
    }
  }

  private syncHistoryFlags(): void {
    useEditorStore.getState().setHistoryFlags(this.history.canUndo, this.history.canRedo);
  }

  private addEntityInternal(entity: SceneEntity): void {
    useSceneStore.getState().addEntity(entity);
    this.engine?.addEntity(entity);
    useEditorStore.getState().selectEntity(entity.id);
    this.engine?.setSelectedEntity(entity.id);
  }

  private removeEntityInternal(id: string): void {
    useSceneStore.getState().removeEntity(id);
    this.engine?.removeEntity(id);
    if (useEditorStore.getState().selectedEntityId === id) {
      useEditorStore.getState().selectEntity(null);
    }
  }

  createTemplate(templateId: TemplateId): SceneEntity {
    const meta = getTemplateMeta(templateId);
    const id = `${templateId.replace('.', '-')}-${seq++}`;
    const offset = meta.isStreetModule ? 0 : ((seq - 2) % 5) * 1.4 - 2.2;
    const entity: SceneEntity = {
      id,
      name: `${meta.label} ${seq - 1}`,
      category: meta.category,
      templateId,
      color: meta.defaultColor,
      visible: true,
      transform: createDefaultTransform(offset, 0, 0),
    };
    this.history.execute({
      label: `إضافة ${entity.name}`,
      execute: () => this.addEntityInternal(entity),
      undo: () => this.removeEntityInternal(entity.id),
    });
    this.syncHistoryFlags();
    return entity;
  }

  removeEntity(id: string): void {
    const existing = useSceneStore.getState().entities[id];
    if (!existing) return;
    const snapshot: SceneEntity = { ...existing, transform: cloneTransform(existing.transform) };
    this.history.execute({
      label: `حذف ${snapshot.name}`,
      execute: () => this.removeEntityInternal(id),
      undo: () => this.addEntityInternal(snapshot),
    });
    this.syncHistoryFlags();
  }

  commitTransform(id: string, before: TransformData, after: TransformData): void {
    const b = cloneTransform(before);
    const a = cloneTransform(after);
    this.history.execute({
      label: 'تحويل مجسم',
      execute: () => {
        useSceneStore.getState().updateTransform(id, a);
        this.engine?.applyTransform(id, a);
      },
      undo: () => {
        useSceneStore.getState().updateTransform(id, b);
        this.engine?.applyTransform(id, b);
      },
    });
    this.syncHistoryFlags();
  }

  setSelectedColor(hex: string): void {
    const id = useEditorStore.getState().selectedEntityId;
    if (!id) return;
    const entity = useSceneStore.getState().entities[id];
    if (!entity) return;
    useSceneStore.getState().addEntity({ ...entity, color: hex });
    this.engine?.setEntityColor(id, hex);
  }

  rotateSelectedY(deltaDeg: number): void {
    const id = useEditorStore.getState().selectedEntityId;
    if (!id) return;
    const entity = useSceneStore.getState().entities[id];
    if (!entity) return;
    const before = cloneTransform(entity.transform);
    const after = cloneTransform(entity.transform);
    after.rotation[1] += (deltaDeg * Math.PI) / 180;
    this.commitTransform(id, before, after);
  }

  snapSelectedToGround(): void {
    const id = useEditorStore.getState().selectedEntityId;
    if (!id) return;
    const entity = useSceneStore.getState().entities[id];
    if (!entity) return;
    const before = cloneTransform(entity.transform);
    const after = cloneTransform(entity.transform);
    after.position[1] = 0;
    this.commitTransform(id, before, after);
  }

  toggleSelectedVisibility(): void {
    const id = useEditorStore.getState().selectedEntityId;
    if (!id) return;
    const entity = useSceneStore.getState().entities[id];
    if (!entity) return;
    const next = !entity.visible;
    const prev = entity.visible;
    this.history.execute({
      label: next ? 'إظهار' : 'إخفاء',
      execute: () => {
        useSceneStore.getState().setVisibility(id, next);
        this.engine?.setEntityVisibility(id, next);
      },
      undo: () => {
        useSceneStore.getState().setVisibility(id, prev);
        this.engine?.setEntityVisibility(id, prev);
      },
    });
    this.syncHistoryFlags();
  }

  copySelected(): boolean {
    const id = useEditorStore.getState().selectedEntityId;
    if (!id) return false;
    const entity = useSceneStore.getState().entities[id];
    if (!entity) return false;
    this.clipboard = { ...entity, transform: cloneTransform(entity.transform) };
    this.pasteSeq = 0;
    useEditorStore.getState().setHasClipboard(true);
    return true;
  }

  pasteClipboard(): SceneEntity | null {
    if (!this.clipboard) return null;
    this.pasteSeq += 1;
    const ed = useEditorStore.getState();
    const rawX = this.clipboard.transform.position[0] + 1.5 * this.pasteSeq;
    const nextX = ed.gridSnap ? Math.round(rawX / ed.gridStep) * ed.gridStep : rawX;
    const clone: SceneEntity = {
      ...this.clipboard,
      id: `${this.clipboard.templateId.replace('.', '-')}-${seq++}`,
      name: `${this.clipboard.name} (نسخة ${this.pasteSeq})`,
      visible: true,
      transform: {
        ...cloneTransform(this.clipboard.transform),
        position: [nextX, this.clipboard.transform.position[1], this.clipboard.transform.position[2]],
      },
    };
    this.history.execute({
      label: `لصق ${clone.name}`,
      execute: () => this.addEntityInternal(clone),
      undo: () => this.removeEntityInternal(clone.id),
    });
    this.syncHistoryFlags();
    return clone;
  }

  duplicateSelected(): SceneEntity | null {
    if (!this.copySelected()) return null;
    return this.pasteClipboard();
  }

  undo(): void {
    this.history.undo();
    this.syncHistoryFlags();
  }

  redo(): void {
    this.history.redo();
    this.syncHistoryFlags();
  }

  setTransformMode(mode: TransformMode): void {
    useEditorStore.getState().setTransformMode(mode);
    this.engine?.setTransformMode(mode);
  }

  toggleGrid(): void {
    const next = !useEditorStore.getState().gridVisible;
    useEditorStore.getState().setGridVisible(next);
    this.engine?.setGridVisible(next);
  }

  toggleGridSnap(): void {
    const ed = useEditorStore.getState();
    const next = !ed.gridSnap;
    ed.setGridSnap(next);
    this.engine?.setGridSnap(next, ed.gridStep);
  }

  applyLightingPreset(id: LightingPresetId): void {
    const preset = LIGHTING_PRESETS.find((p) => p.id === id);
    if (!preset) return;
    this.lightingPreset = id;
    this.exposure = preset.exposure;
    this.engine?.applyLightingPreset(preset);
  }

  setExposure(val: number): void {
    this.exposure = val;
    this.engine?.setExposure(val);
  }

  applyCameraPreset(id: CameraPresetId): void {
    const preset = CAMERA_PRESETS.find((p) => p.id === id);
    if (preset) this.engine?.applyCameraPreset(preset);
  }

  async importModelFile(file: File): Promise<void> {
    if (!this.engine) return;
    const obj = await loadModelFromFile(file);
    const id = `imported-${seq++}`;
    this.engine.addImportedObject(id, obj);
    useEditorStore.getState().selectEntity(id);
    this.engine.setSelectedEntity(id);
  }

  async importHDRFile(file: File): Promise<void> {
    if (!this.engine) return;
    const tex = await loadHDRFromFile(file);
    this.engine.setEnvironmentHDR(tex);
  }

  async exportAs(format: 'glb' | 'obj' | 'stl' | 'png'): Promise<string> {
    if (!this.engine) throw new Error('المحرك غير جاهز');
    const root = this.engine.getExportRoot();
    let blob: Blob;
    if (format === 'glb') blob = await exportSceneToGLB(root);
    else if (format === 'obj') blob = exportSceneToOBJ(root);
    else if (format === 'stl') blob = exportSceneToSTL(root);
    else blob = await captureCanvasPNG(this.engine.getCanvas());
    return saveAndShareBlob(blob, `studio_3d_export.${format}`, false);
  }

  async saveProjectLocal(name = 'StudioProject'): Promise<void> {
    const st = useSceneStore.getState();
    const entities = st.entityOrder.map((id) => st.entities[id]).filter(Boolean);
    await saveAutosave(name, {
      schemaVersion: 1,
      lightingPreset: this.lightingPreset,
      exposure: this.exposure,
      entities,
    });
  }

  async loadProjectLocal(): Promise<number> {
    const rec = await loadAutosave();
    if (!rec) return 0;
    this.restoreSceneFile(rec.scene);
    return rec.scene.entities.length;
  }

  async exportS3D(name = 'StudioProject'): Promise<string> {
    const st = useSceneStore.getState();
    const entities = st.entityOrder.map((id) => st.entities[id]).filter(Boolean);
    const blob = packProjectToS3D(name, {
      schemaVersion: 1,
      lightingPreset: this.lightingPreset,
      exposure: this.exposure,
      entities,
    });
    return saveAndShareBlob(blob, `${name}.s3d`, true);
  }

  async importS3D(file: File): Promise<number> {
    const scene = await unpackProjectFromS3D(file);
    this.restoreSceneFile(scene);
    return scene.entities.length;
  }

  private restoreSceneFile(scene: { lightingPreset: LightingPresetId; exposure: number; entities: SceneEntity[] }): void {
    this.history.clear();
    useSceneStore.getState().clear();
    this.engine?.clearScene();
    this.applyLightingPreset(scene.lightingPreset);
    this.setExposure(scene.exposure);
    for (const entity of scene.entities) {
      this.addEntityInternal(entity);
    }
    this.syncHistoryFlags();
  }
}

export const sceneController = new SceneController();
