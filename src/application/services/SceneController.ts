import * as THREE from 'three';
import {
  computeSnappedRoadPosition,
  generateGridArray,
  generateLinearArray,
} from '../../domain/city/CityMath';
import type { BoundingDimensions } from '../../domain/geometry/MeasureMath';
import { normalizePBRMaterialOverrides, type PBRMaterialOverrides, type PBRMaterialSettings } from '../../domain/materials/PBRMaterial';
import { S3D_SCHEMA_VERSION, migrateS3DSceneFile, type S3DAssetFile, type S3DSceneFile } from '../../domain/project/schema';
import { unitToMeters, type MeasurementUnit } from '../../domain/geometry/SnapMath';
import {
  CAMERA_PRESETS,
  COLOR_GRADE_PRESETS,
  LIGHTING_PRESETS,
  normalizeColorGradeSettings,
  type CameraPresetId,
  type ColorGradeSettings,
  type LightingPresetId,
} from '../../domain/lighting/presets';
import {
  cloneTransform,
  createDefaultTransform,
  type MaterialPresetId,
  type SceneEntity,
  type TemplateId,
  type TransformData,
  type UVMode,
} from '../../domain/scene/types';
import { getTemplateMeta } from '../../domain/templates/catalog';
import type { StudioEngine } from '../../engine/core/Engine';
import {
  captureCanvasPNG,
  exportSceneToGLB,
  exportSceneToOBJ,
  exportSceneToSTL,
} from '../../formats/exporters/ExporterAdapter';
import { exportSceneToFBX } from '../../formats/exporters/FBXExporterAdapter';
import { loadHDRFromFile, loadModelFromFile } from '../../formats/importers/ImporterAdapter';
import { buildExportFilename, saveAndShareBlob } from '../../infrastructure/capacitor/FileBridge';
import {
  loadAutosave,
  packProjectToS3D,
  saveAutosave,
  unpackProjectBundleFromS3D,
} from '../../infrastructure/storage/ProjectStorage';
import { ProjectAssetStore } from '../../infrastructure/storage/ProjectAssetStore';
import type { VehicleType } from '../../domain/physics/VehiclePhysics';
import { useEditorStore, type TransformMode, type ViewMode, type WeatherMode } from '../../stores/editor.store';
import { useSceneStore } from '../../stores/scene.store';
import { HistoryStack } from '../history/HistoryStack';

let seq = 1;

export class SceneController {
  private engine: StudioEngine | null = null;
  private readonly projectAssets = new ProjectAssetStore();
  private environmentAssetId: string | undefined;
  private readonly history = new HistoryStack(100);
  private clipboard: SceneEntity | null = null;
  private pasteSeq = 0;
  private lightingPreset: LightingPresetId = 'studio';
  private exposure = 1.0;
  private colorGrade: ColorGradeSettings = { ...COLOR_GRADE_PRESETS.natural.settings };
  private lightingControls = {
    keyLightIntensity: LIGHTING_PRESETS[0].keyIntensity,
    hemisphereIntensity: LIGHTING_PRESETS[0].hemiIntensity,
    rimLightIntensity: LIGHTING_PRESETS[0].rimIntensity,
    environmentIntensity: 1,
    environmentRotation: 0,
  };

  attachEngine(engine: StudioEngine | null): void {
    this.engine = engine;
    if (engine) {
      const ed = useEditorStore.getState();
      engine.setGridVisible(ed.gridVisible);
      engine.setGridSnap(ed.gridSnap, ed.gridStep);
      engine.setTransformMode(ed.transformMode);
      engine.setMeasureMode(ed.measureMode);
      engine.setMagnetEnabled(ed.magnetEnabled);
      engine.setPartMaterialMode(ed.partMaterialMode);
      engine.setSelectedEntities(ed.selectedEntityIds);
      engine.setWeather(ed.weather);
      engine.setTimeOfDay(ed.timeOfDay);
      engine.setViewMode(ed.viewMode);
      const preset = LIGHTING_PRESETS.find((p) => p.id === this.lightingPreset) ?? LIGHTING_PRESETS[0];
      engine.applyLightingPreset(preset);
      engine.setColorGrade(this.colorGrade);
      this.syncLightingControls();
    }
  }

  private syncHistoryFlags(): void {
    useEditorStore.getState().setHistoryFlags(this.history.canUndo, this.history.canRedo);
  }

  private addEntityInternal(entity: SceneEntity): void {
    useSceneStore.getState().addEntity(entity);
    this.engine?.addEntity(entity);

    if (entity.modelAssetId && this.engine) {
      const file = this.projectAssets.getFile(entity.modelAssetId);
      if (file) {
        void loadModelFromFile(file).then((object) => {
          if (!useSceneStore.getState().entities[entity.id] || !this.engine) {
            object.traverse((child) => {
              if (child instanceof THREE.Mesh) {
                child.geometry.dispose();
                const materials = Array.isArray(child.material) ? child.material : [child.material];
                materials.forEach((material) => material.dispose());
              }
            });
            return;
          }
          this.engine.addImportedObject(entity.id, object, entity);
        }).catch((error) => console.error('Failed to restore duplicated model asset:', error));
      }
    } else if (entity.materialPreset) {
      this.engine?.applyMaterialPreset(entity.id, entity.materialPreset);
    }

    if (entity.customTextureAssetId && !entity.modelAssetId && this.engine) {
      const textureFile = this.projectAssets.getFile(entity.customTextureAssetId);
      if (textureFile) {
        void this.engine.applyCustomTexture(entity.id, textureFile, entity.uvMode ?? 'tile', entity.uvRepeat ?? 2)
          .catch((error) => console.error('Failed to restore duplicated custom texture:', error));
      }
    }

    useEditorStore.getState().selectEntity(entity.id, false);
    this.engine?.setSelectedEntity(entity.id);
  }

  private removeEntityInternal(id: string): void {
    useSceneStore.getState().removeEntity(id);
    this.engine?.removeEntity(id);
    const ed = useEditorStore.getState();
    const nextIds = ed.selectedEntityIds.filter((x) => x !== id);
    if (nextIds.length !== ed.selectedEntityIds.length) {
      ed.setSelectedEntities(nextIds);
      this.engine?.setSelectedEntities(nextIds);
    }
  }

  private getTargetEntityIds(): string[] {
    const ed = useEditorStore.getState();
    if (ed.selectedEntityIds.length > 0) return ed.selectedEntityIds;
    return ed.selectedEntityId ? [ed.selectedEntityId] : [];
  }

  setUnit(unit: MeasurementUnit): void {
    useEditorStore.getState().setUnit(unit);
  }

  setViewMode(mode: ViewMode): void {
    useEditorStore.getState().setViewMode(mode);
    if (mode !== 'fpv') useEditorStore.getState().setActiveVehicle(null);
    this.engine?.setViewMode(mode);
  }

  setWeather(weather: WeatherMode): void {
    useEditorStore.getState().setWeather(weather);
    this.engine?.setWeather(weather);
  }

  setTimeOfDay(hour: number): void {
    useEditorStore.getState().setTimeOfDay(hour);
    this.engine?.setTimeOfDay(hour);
  }

  setWalkInput(forward: number, strafe: number, jump = false): void {
    this.engine?.setWalkInput(forward, strafe, jump);
  }

  enterVehicle(type: VehicleType): void {
    useEditorStore.getState().setViewMode('fpv');
    useEditorStore.getState().setActiveVehicle(type);
    this.engine?.spawnAndEnterVehicle(type);
  }

  exitVehicle(): void {
    useEditorStore.getState().setActiveVehicle(null);
    useEditorStore.getState().setVehicleSpeedKmh(0);
    this.engine?.exitVehicle();
  }

  setVehicleControl(throttle: number, steer: number): void {
    this.engine?.setVehicleControl(throttle, steer);
  }

  setSelectedUniformScale(factor: number): void {
    const id = useEditorStore.getState().selectedEntityId;
    if (!id || !this.engine) return;
    const entity = useSceneStore.getState().entities[id];
    if (!entity) return;
    const before = cloneTransform(entity.transform);
    const after = this.engine.setUniformScale(id, factor);
    if (after) this.commitTransform(id, before, after);
  }

  setMagnetEnabled(enabled: boolean): void {
    useEditorStore.getState().setMagnetEnabled(enabled);
    this.engine?.setMagnetEnabled(enabled);
  }

  setMultiSelectMode(enabled: boolean): void {
    useEditorStore.getState().setMultiSelectMode(enabled);
  }

  setPartMaterialMode(enabled: boolean): void {
    useEditorStore.getState().setPartMaterialMode(enabled);
    this.engine?.setPartMaterialMode(enabled);
  }

  syncSelectionToEngine(ids: string[]): void {
    useEditorStore.getState().setSelectedEntities(ids);
    this.engine?.setSelectedEntities(ids);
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
      uvMode: 'tile',
      uvRepeat: 2,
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

  removeSelected(): number {
    const ids = this.getTargetEntityIds();
    if (ids.length === 0) return 0;
    const snapshots = ids
      .map((id) => useSceneStore.getState().entities[id])
      .filter((e): e is SceneEntity => Boolean(e))
      .map((e) => ({ ...e, transform: cloneTransform(e.transform) }));
    if (snapshots.length === 0) return 0;
    this.history.execute({
      label: `حذف ${snapshots.length} عنصر`,
      execute: () => snapshots.forEach((s) => this.removeEntityInternal(s.id)),
      undo: () => snapshots.forEach((s) => this.addEntityInternal(s)),
    });
    this.syncHistoryFlags();
    return snapshots.length;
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

  setSelectedDimension(axis: 'x' | 'y' | 'z', valueInUnit: number): boolean {
    const id = useEditorStore.getState().selectedEntityId;
    if (!id || !this.engine) return false;
    const entity = useSceneStore.getState().entities[id];
    if (!entity) return false;
    const unit = useEditorStore.getState().unit;
    const targetMeters = unitToMeters(valueInUnit, unit);
    if (!Number.isFinite(targetMeters) || targetMeters <= 0.005) return false;

    const before = cloneTransform(entity.transform);
    const after = this.engine.setEntityDimension(id, axis, targetMeters);
    if (!after) return false;
    this.commitTransform(id, before, after);
    return true;
  }

  snapSelectedToMagneticGuides(): boolean {
    const id = useEditorStore.getState().selectedEntityId;
    if (!id || !this.engine) return false;
    const entity = useSceneStore.getState().entities[id];
    if (!entity) return false;
    const before = cloneTransform(entity.transform);
    const ok = this.engine.snapEntityToMagneticGuides(id);
    if (!ok) return false;
    const after = this.engine.getEntityTransform(id);
    if (after) this.commitTransform(id, before, after);
    return true;
  }

  splitSelectedEntity(): number {
    const id = useEditorStore.getState().selectedEntityId;
    if (!id || !this.engine) return 0;
    const parent = useSceneStore.getState().entities[id];
    if (!parent) return 0;

    const parts = this.engine.extractEntityParts(id);
    if (parts.length <= 1) return 0;

    const createdIds: string[] = [];
    this.removeEntityInternal(id);
    parts.forEach((part, idx) => {
      const partId = `${parent.id}-part-${idx + 1}-${seq++}`;
      const entity: SceneEntity = {
        id: partId,
        name: `${parent.name} — ${part.name}`,
        category: 'imported',
        templateId: 'imported.mesh',
        color: part.color,
        uvMode: parent.uvMode ?? 'tile',
        uvRepeat: parent.uvRepeat ?? 1,
        visible: true,
        transform: part.transform,
      };
      useSceneStore.getState().addEntity(entity);
      this.engine?.addImportedObject(partId, part.object);
      createdIds.push(partId);
    });

    useEditorStore.getState().setSelectedEntities(createdIds);
    this.engine.setSelectedEntities(createdIds);
    this.syncHistoryFlags();
    return createdIds.length;
  }

  resetSelectedTransform(): void {
    const id = useEditorStore.getState().selectedEntityId;
    if (!id) return;
    const entity = useSceneStore.getState().entities[id];
    if (!entity) return;
    this.commitTransform(id, entity.transform, createDefaultTransform(0, 0, 0));
  }

  focusSelected(): boolean {
    const id = useEditorStore.getState().selectedEntityId;
    if (!id || !this.engine) return false;
    return this.engine.focusEntity(id);
  }

  getSelectedDimensions(): BoundingDimensions | null {
    const id = useEditorStore.getState().selectedEntityId;
    if (!id || !this.engine) return null;
    return this.engine.getEntityDimensions(id);
  }

  setMeasureMode(enabled: boolean): void {
    useEditorStore.getState().setMeasureMode(enabled);
    this.engine?.setMeasureMode(enabled);
  }

  clearMeasurements(): void {
    this.engine?.clearMeasureVisuals();
    useEditorStore.getState().setMeasureResult(null);
    useEditorStore.getState().setMeasureHasStart(false);
  }

  toggleStats(): void {
    const next = !useEditorStore.getState().showStats;
    useEditorStore.getState().setShowStats(next);
    if (next && this.engine) {
      useEditorStore.getState().setRenderStats(this.engine.getStats());
    }
  }

  setSelectedColor(hex: string): void {
    const ids = this.getTargetEntityIds();
    const partMode = useEditorStore.getState().partMaterialMode;
    for (const id of ids) {
      const entity = useSceneStore.getState().entities[id];
      if (!entity) continue;
      if (!partMode) useSceneStore.getState().addEntity({ ...entity, color: hex });
      this.engine?.setEntityColor(id, hex);
    }
  }

  rotateSelectedY(deltaDeg: number): void {
    const ids = this.getTargetEntityIds();
    for (const id of ids) {
      const entity = useSceneStore.getState().entities[id];
      if (!entity) continue;
      const before = cloneTransform(entity.transform);
      const after = cloneTransform(entity.transform);
      after.rotation[1] += (deltaDeg * Math.PI) / 180;
      this.commitTransform(id, before, after);
    }
  }

  snapSelectedToGround(): void {
    const ids = this.getTargetEntityIds();
    for (const id of ids) {
      const entity = useSceneStore.getState().entities[id];
      if (!entity) continue;
      const before = cloneTransform(entity.transform);
      const after = cloneTransform(entity.transform);
      after.position[1] = 0;
      this.commitTransform(id, before, after);
    }
  }

  toggleSelectedVisibility(): void {
    const ids = this.getTargetEntityIds();
    if (ids.length === 0) return;
    const primary = useSceneStore.getState().entities[ids[ids.length - 1]];
    if (!primary) return;
    const next = !primary.visible;
    const prevMap = ids.map((id) => ({
      id,
      prev: useSceneStore.getState().entities[id]?.visible ?? true,
    }));
    this.history.execute({
      label: next ? 'إظهار' : 'إخفاء',
      execute: () => {
        prevMap.forEach(({ id }) => {
          useSceneStore.getState().setVisibility(id, next);
          this.engine?.setEntityVisibility(id, next);
        });
      },
      undo: () => {
        prevMap.forEach(({ id, prev }) => {
          useSceneStore.getState().setVisibility(id, prev);
          this.engine?.setEntityVisibility(id, prev);
        });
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
    this.colorGrade = normalizeColorGradeSettings({ ...this.colorGrade, exposure: preset.exposure });
    this.lightingControls = {
      ...this.lightingControls,
      keyLightIntensity: preset.keyIntensity,
      hemisphereIntensity: preset.hemiIntensity,
      rimLightIntensity: preset.rimIntensity,
    };
    this.engine?.applyLightingPreset(preset);
    this.engine?.setColorGrade(this.colorGrade);
    this.syncLightingControls();
  }

  private syncLightingControls(): void {
    if (!this.engine) return;
    this.engine.setKeyLightIntensity(this.lightingControls.keyLightIntensity);
    this.engine.setHemisphereLightIntensity(this.lightingControls.hemisphereIntensity);
    this.engine.setRimLightIntensity(this.lightingControls.rimLightIntensity);
    this.engine.setEnvironmentIntensity(this.lightingControls.environmentIntensity);
    this.engine.setEnvironmentRotation(this.lightingControls.environmentRotation);
  }

  setKeyLightIntensity(value: number): void {
    this.lightingControls.keyLightIntensity = value;
    this.engine?.setKeyLightIntensity(value);
  }

  setHemisphereLightIntensity(value: number): void {
    this.lightingControls.hemisphereIntensity = value;
    this.engine?.setHemisphereLightIntensity(value);
  }

  setRimLightIntensity(value: number): void {
    this.lightingControls.rimLightIntensity = value;
    this.engine?.setRimLightIntensity(value);
  }

  setEnvironmentIntensity(value: number): void {
    this.lightingControls.environmentIntensity = value;
    this.engine?.setEnvironmentIntensity(value);
  }

  setEnvironmentRotation(degrees: number): void {
    this.lightingControls.environmentRotation = degrees;
    this.engine?.setEnvironmentRotation(degrees);
  }

  setExposure(val: number): void {
    this.colorGrade = normalizeColorGradeSettings({ ...this.colorGrade, exposure: val });
    this.exposure = this.colorGrade.exposure;
    this.engine?.setColorGrade(this.colorGrade);
  }

  setColorGrade(settings: ColorGradeSettings): void {
    this.colorGrade = normalizeColorGradeSettings(settings);
    this.exposure = this.colorGrade.exposure;
    this.engine?.setColorGrade(this.colorGrade);
  }

  setSelectedPBRMaterialSettings(patch: PBRMaterialOverrides): boolean {
    const editor = useEditorStore.getState();
    if (editor.partMaterialMode) return false;
    const ids = this.getTargetEntityIds();
    if (ids.length === 0) return false;

    for (const id of ids) {
      const entity = useSceneStore.getState().entities[id];
      if (!entity) continue;
      const normalized = normalizePBRMaterialOverrides({ ...entity.pbr, ...patch });
      const nextEntity: SceneEntity = Object.keys(normalized).length > 0
        ? { ...entity, pbr: normalized }
        : (() => {
            const { pbr: _pbr, ...withoutPbr } = entity;
            return withoutPbr;
          })();
      useSceneStore.getState().addEntity(nextEntity);
      this.engine?.setPBRMaterialSettings(id, normalized);
    }
    return true;
  }

  resetSelectedPBRMaterialSettings(): boolean {
    const editor = useEditorStore.getState();
    if (editor.partMaterialMode) return false;
    const ids = this.getTargetEntityIds();
    if (ids.length === 0) return false;

    for (const id of ids) {
      const entity = useSceneStore.getState().entities[id];
      if (!entity) continue;
      const { pbr: _pbr, ...withoutPbr } = entity;
      useSceneStore.getState().addEntity(withoutPbr);
      this.engine?.setPBRMaterialSettings(id, {});
    }
    return true;
  }

  getPBRMaterialSummary(id: string): PBRMaterialSettings | null {
    return this.engine?.getPBRMaterialSummary(id) ?? null;
  }

  hasPhysicalPBRMaterials(id: string): boolean {
    return this.engine?.hasPhysicalPBRMaterials(id) ?? false;
  }

  applyCameraPreset(id: CameraPresetId): void {
    const preset = CAMERA_PRESETS.find((p) => p.id === id);
    if (preset) this.engine?.applyCameraPreset(preset);
  }

  async importModelFile(file: File): Promise<SceneEntity | null> {
    if (!this.engine) return null;
    const obj = await loadModelFromFile(file);
    const modelAssetId = this.projectAssets.addFile(file, 'model');
    const id = `imported-${seq++}`;
    const entity: SceneEntity = {
      id,
      name: file.name || `مستورد ${seq - 1}`,
      category: 'imported',
      templateId: 'imported.mesh',
      color: '#cbd5e1',
      uvMode: 'tile',
      uvRepeat: 1,
      modelAssetId,
      visible: true,
      transform: createDefaultTransform(0, 0, 0),
    };
    useSceneStore.getState().addEntity(entity);
    this.engine.addImportedObject(id, obj, entity);
    useEditorStore.getState().selectEntity(id, false);
    this.engine.setSelectedEntity(id);
    if (useEditorStore.getState().viewMode !== 'fpv') {
      this.engine.focusEntity(id);
    }
    return entity;
  }

  applyMaterialPreset(preset: MaterialPresetId): void {
    const ids = this.getTargetEntityIds();
    const partMode = useEditorStore.getState().partMaterialMode;
    for (const id of ids) {
      const entity = useSceneStore.getState().entities[id];
      if (!entity) continue;
      if (!partMode) useSceneStore.getState().addEntity({ ...entity, materialPreset: preset });
      this.engine?.applyMaterialPreset(id, preset);
      this.engine?.updateMaterialUV(id, entity.uvMode ?? 'tile', entity.uvRepeat ?? 2);
    }
  }

  async applyCustomTextureFile(file: File): Promise<void> {
    const id = useEditorStore.getState().selectedEntityId;
    if (!id || !this.engine) throw new Error('يرجى تحديد مجسم أولاً.');
    const entity = useSceneStore.getState().entities[id];
    const uvMode = entity?.uvMode ?? 'tile';
    const uvRepeat = entity?.uvRepeat ?? 2;
    await this.engine.applyCustomTexture(id, file, uvMode, uvRepeat);
    const assetId = this.projectAssets.addFile(file, 'texture');
    if (entity) {
      useSceneStore.getState().addEntity({ ...entity, customTextureAssetId: assetId });
    }
  }

  setSelectedUVMapping(uvMode: UVMode, uvRepeat: number): void {
    const ids = this.getTargetEntityIds();
    for (const id of ids) {
      const entity = useSceneStore.getState().entities[id];
      if (!entity) continue;
      useSceneStore.getState().addEntity({ ...entity, uvMode, uvRepeat });
      this.engine?.updateMaterialUV(id, uvMode, uvRepeat);
    }
  }

  arrayCloneSelected(count: number, spacing = 4.0, axis: 'x' | 'z' = 'z'): number {
    const id = useEditorStore.getState().selectedEntityId;
    if (!id) return 0;
    const base = useSceneStore.getState().entities[id];
    if (!base) return 0;
    const transforms = generateLinearArray(base.transform, count, spacing, axis);
    const created: SceneEntity[] = transforms.map((t, idx) => ({
      ...base,
      id: `${base.templateId.replace('.', '-')}-${seq++}`,
      name: `${base.name} #${idx + 1}`,
      transform: t,
    }));
    this.history.execute({
      label: `تكرار خطي ×${count}`,
      execute: () => created.forEach((e) => this.addEntityInternal(e)),
      undo: () => created.forEach((e) => this.removeEntityInternal(e.id)),
    });
    this.syncHistoryFlags();
    return created.length;
  }

  gridCloneSelected(cols = 2, rows = 2, spacing = 4.0): number {
    const id = useEditorStore.getState().selectedEntityId;
    if (!id) return 0;
    const base = useSceneStore.getState().entities[id];
    if (!base) return 0;
    const transforms = generateGridArray(base.transform, cols, rows, spacing, spacing);
    const created: SceneEntity[] = transforms.map((t, idx) => ({
      ...base,
      id: `${base.templateId.replace('.', '-')}-${seq++}`,
      name: `${base.name} G${idx + 1}`,
      transform: t,
    }));
    this.history.execute({
      label: `تكرار شبكي ${cols}×${rows}`,
      execute: () => created.forEach((e) => this.addEntityInternal(e)),
      undo: () => created.forEach((e) => this.removeEntityInternal(e.id)),
    });
    this.syncHistoryFlags();
    return created.length;
  }

  snapSelectedRoadToNearest(): boolean {
    const id = useEditorStore.getState().selectedEntityId;
    if (!id) return false;
    const st = useSceneStore.getState();
    const target = st.entities[id];
    if (!target) return false;
    const others = st.entityOrder.map((eid) => st.entities[eid]).filter(Boolean);
    const snappedPos = computeSnappedRoadPosition(target, others, 3.0);
    if (!snappedPos) return false;
    const before = cloneTransform(target.transform);
    const after = cloneTransform(target.transform);
    after.position = snappedPos;
    this.commitTransform(id, before, after);
    return true;
  }

  moveExplore(forward: number, turnRad: number): void {
    this.engine?.moveCameraRelative(forward, turnRad);
  }

  async importHDRFile(file: File): Promise<void> {
    if (!this.engine) return;
    const tex = await loadHDRFromFile(file);
    this.engine.setEnvironmentHDR(tex);
    this.environmentAssetId = this.projectAssets.addFile(file, 'environment');
  }

  async exportAs(format: 'glb' | 'obj' | 'stl' | 'fbx' | 'png'): Promise<string> {
    if (!this.engine) throw new Error('المحرك غير جاهز');
    const root = this.engine.getExportRoot();
    let blob: Blob;
    if (format === 'glb') blob = await exportSceneToGLB(root);
    else if (format === 'obj') blob = exportSceneToOBJ(root);
    else if (format === 'stl') blob = exportSceneToSTL(root);
    else if (format === 'fbx') blob = exportSceneToFBX(root);
    else blob = await captureCanvasPNG(this.engine.getCanvas());
    const filename = buildExportFilename('studio_3d_model', format);
    return saveAndShareBlob(blob, filename, false);
  }

  private async buildProjectSnapshot(): Promise<{ scene: S3DSceneFile; assets: S3DAssetFile[] }> {
    if (!this.engine) throw new Error('المحرك غير جاهز لحفظ المشروع.');

    const st = useSceneStore.getState();
    const currentEntities = st.entityOrder.map((id) => st.entities[id]).filter(Boolean);
    const entities: SceneEntity[] = [];
    const modelAssetIds: string[] = [];

    for (const entity of currentEntities) {
      if (entity.category === 'imported') {
        const snapshot = this.engine.getEntitySnapshotForExport(entity.id);
        if (!snapshot) throw new Error(`تعذر التقاط المجسم المستورد: ${entity.name}`);
        const blob = await exportSceneToGLB(snapshot);
        const filename = `${entity.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80) || 'model'}.glb`;
        const modelAssetId = this.projectAssets.addBlob(blob, filename, 'model', 'model/gltf-binary');
        modelAssetIds.push(modelAssetId);
        entities.push({ ...entity, modelAssetId });
      } else {
        entities.push(entity);
      }
    }

    // Drop stale model snapshots only after every current model has been exported successfully.
    this.projectAssets.retainKind('model', modelAssetIds);
    this.projectAssets.retainKind(
      'texture',
      entities.map((entity) => entity.customTextureAssetId).filter((id): id is string => Boolean(id))
    );
    this.projectAssets.retainKind('environment', this.environmentAssetId ? [this.environmentAssetId] : []);

    for (const entity of entities) {
      if (entity.modelAssetId && this.projectAssets.getKind(entity.modelAssetId) !== 'model') {
        throw new Error(`ملف المجسم ${entity.name} مفقود أو نوعه غير صحيح.`);
      }
      if (entity.customTextureAssetId && this.projectAssets.getKind(entity.customTextureAssetId) !== 'texture') {
        throw new Error(`ملف الإكساء المرتبط بـ ${entity.name} مفقود أو نوعه غير صحيح.`);
      }
    }
    if (this.environmentAssetId && this.projectAssets.getKind(this.environmentAssetId) !== 'environment') {
      throw new Error('ملف بيئة HDR المرتبط بالمشروع مفقود أو نوعه غير صحيح.');
    }

    const scene: S3DSceneFile = {
      schemaVersion: S3D_SCHEMA_VERSION,
      lightingPreset: this.lightingPreset,
      exposure: this.exposure,
      entities,
      colorGrade: { ...this.colorGrade },
      lighting: { ...this.lightingControls },
      camera: this.engine.getCameraState(),
      environmentAssetId: this.environmentAssetId,
    };
    return { scene, assets: await this.projectAssets.snapshot() };
  }

  async saveProjectLocal(name = 'StudioProject'): Promise<void> {
    const bundle = await this.buildProjectSnapshot();
    await saveAutosave(name, bundle.scene, bundle.assets);
  }

  async loadProjectLocal(): Promise<number> {
    const record = await loadAutosave();
    if (!record) return 0;
    const scene = migrateS3DSceneFile(record.scene);
    if (!scene) throw new Error('بيانات الحفظ المحلي غير متوافقة.');
    await this.restoreSceneFile(scene, record.assets ?? []);
    return scene.entities.length;
  }

  async exportS3D(name = 'StudioProject'): Promise<string> {
    const bundle = await this.buildProjectSnapshot();
    const blob = packProjectToS3D(name, bundle.scene, bundle.assets);
    const filename = buildExportFilename(name, 's3d');
    return saveAndShareBlob(blob, filename, true);
  }

  async importS3D(file: File): Promise<number> {
    const bundle = await unpackProjectBundleFromS3D(file);
    const scene = migrateS3DSceneFile(bundle.scene);
    if (!scene) throw new Error('ملف .s3d لا يحتوي على بيانات مشهد صالحة.');
    await this.restoreSceneFile(scene, bundle.assets);
    return scene.entities.length;
  }

  private async restoreSceneFile(scene: S3DSceneFile, assets: S3DAssetFile[]): Promise<void> {
    if (!this.engine) throw new Error('المحرك غير جاهز لاستعادة المشروع.');

    // Validate every reference and decode assets before touching the active scene.
    const incomingStore = new ProjectAssetStore();
    incomingStore.replace(assets);
    const modelObjects = new Map<string, THREE.Object3D>();

    for (const entity of scene.entities) {
      if (entity.modelAssetId) {
        if (incomingStore.getKind(entity.modelAssetId) !== 'model') {
          throw new Error(`مرجع المجسم ${entity.name} لا يشير إلى أصل من نوع model.`);
        }
        const modelFile = incomingStore.getFile(entity.modelAssetId);
        if (!modelFile) throw new Error(`ملف المجسم ${entity.name} غير موجود في المشروع.`);
        modelObjects.set(entity.id, await loadModelFromFile(modelFile));
      }
      if (entity.customTextureAssetId && incomingStore.getKind(entity.customTextureAssetId) !== 'texture') {
        throw new Error(`ملف الإكساء الخاص بـ ${entity.name} مفقود أو نوعه غير صحيح.`);
      }
    }

    let environmentTexture: THREE.DataTexture | null = null;
    if (scene.environmentAssetId) {
      if (incomingStore.getKind(scene.environmentAssetId) !== 'environment') {
        throw new Error('مرجع بيئة HDR لا يشير إلى أصل من نوع environment.');
      }
      const environmentFile = incomingStore.getFile(scene.environmentAssetId);
      if (!environmentFile) throw new Error('ملف بيئة HDR غير موجود في المشروع.');
      environmentTexture = await loadHDRFromFile(environmentFile);
    }

    this.projectAssets.replace(assets);
    this.environmentAssetId = scene.environmentAssetId;

    this.history.clear();
    useSceneStore.getState().clear();
    this.engine.clearScene();
    this.engine.clearEnvironmentHDR();

    this.applyLightingPreset(scene.lightingPreset);
    this.setColorGrade(scene.colorGrade ?? COLOR_GRADE_PRESETS.natural.settings);

    if (scene.lighting) {
      const finiteOr = (value: number, fallback: number) => Number.isFinite(value) ? value : fallback;
      this.lightingControls = {
        keyLightIntensity: finiteOr(scene.lighting.keyLightIntensity, LIGHTING_PRESETS[0].keyIntensity),
        hemisphereIntensity: finiteOr(scene.lighting.hemisphereIntensity, LIGHTING_PRESETS[0].hemiIntensity),
        rimLightIntensity: finiteOr(scene.lighting.rimLightIntensity, LIGHTING_PRESETS[0].rimIntensity),
        environmentIntensity: finiteOr(scene.lighting.environmentIntensity, 1),
        environmentRotation: finiteOr(scene.lighting.environmentRotation, 0),
      };
      this.syncLightingControls();
    }

    if (environmentTexture) this.engine.setEnvironmentHDR(environmentTexture);

    for (const entity of scene.entities) {
      useSceneStore.getState().addEntity(entity);
      const modelObject = modelObjects.get(entity.id);
      if (modelObject) {
        this.engine.addImportedObject(entity.id, modelObject, entity);
      } else {
        this.engine.addEntity(entity);
        if (entity.materialPreset) this.engine.applyMaterialPreset(entity.id, entity.materialPreset);
        if (entity.customTextureAssetId) {
          const textureFile = this.projectAssets.getFile(entity.customTextureAssetId);
          if (textureFile) {
            await this.engine.applyCustomTexture(entity.id, textureFile, entity.uvMode ?? 'tile', entity.uvRepeat ?? 2);
          }
        }
      }
    }

    if (scene.camera) this.engine.setCameraState(scene.camera);
    const lastEntity = scene.entities[scene.entities.length - 1];
    if (lastEntity) {
      useEditorStore.getState().selectEntity(lastEntity.id, false);
      this.engine.setSelectedEntity(lastEntity.id);
    }
    this.syncHistoryFlags();
  }
}

export const sceneController = new SceneController();
