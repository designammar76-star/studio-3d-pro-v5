import { create } from 'zustand';
import type { MeasureResult } from '../domain/geometry/MeasureMath';
import type { MeasurementUnit } from '../domain/geometry/SnapMath';
import type { VehicleType } from '../domain/physics/VehiclePhysics';
import type { TemplateCategory } from '../domain/scene/types';

export type ContextStatus = 'active' | 'lost' | 'unsupported';
export type TransformMode = 'translate' | 'rotate' | 'scale';
export type ViewMode = '2d' | '3d' | 'fpv';
export type WeatherMode = 'sunny' | 'cloudy' | 'rainy';

export interface RenderStats {
  drawCalls: number;
  triangles: number;
  geometries: number;
  textures: number;
  objects: number;
  frameTimeMs: number;
  fps: number;
  renderTimeMs: number;
}

interface EditorState {
  selectedEntityId: string | null;
  selectedEntityIds: string[];
  multiSelectMode: boolean;
  partMaterialMode: boolean;
  selectedSubPartLabel: string | null;
  unit: MeasurementUnit;
  magnetEnabled: boolean;
  settingsOpen: boolean;
  viewMode: ViewMode;
  weather: WeatherMode;
  timeOfDay: number;
  activeVehicle: VehicleType | null;
  vehicleSpeedKmh: number;
  transformMode: TransformMode;
  activeCategory: TemplateCategory;
  gridVisible: boolean;
  gridSnap: boolean;
  gridStep: number;
  measureMode: boolean;
  measureResult: MeasureResult | null;
  measureHasStart: boolean;
  showStats: boolean;
  renderStats: RenderStats;
  canUndo: boolean;
  canRedo: boolean;
  hasClipboard: boolean;
  contextStatus: ContextStatus;
  errorMessage: string | null;
  selectEntity: (id: string | null, additive?: boolean) => void;
  setSelectedEntities: (ids: string[]) => void;
  setMultiSelectMode: (enabled: boolean) => void;
  setPartMaterialMode: (enabled: boolean) => void;
  setSelectedSubPartLabel: (label: string | null) => void;
  setUnit: (unit: MeasurementUnit) => void;
  setMagnetEnabled: (enabled: boolean) => void;
  setSettingsOpen: (open: boolean) => void;
  setViewMode: (mode: ViewMode) => void;
  setWeather: (weather: WeatherMode) => void;
  setTimeOfDay: (hour: number) => void;
  setActiveVehicle: (vehicle: VehicleType | null) => void;
  setVehicleSpeedKmh: (kmh: number) => void;
  setTransformMode: (mode: TransformMode) => void;
  setActiveCategory: (cat: TemplateCategory) => void;
  setGridVisible: (visible: boolean) => void;
  setGridSnap: (enabled: boolean) => void;
  setMeasureMode: (enabled: boolean) => void;
  setMeasureResult: (res: MeasureResult | null) => void;
  setMeasureHasStart: (has: boolean) => void;
  setShowStats: (show: boolean) => void;
  setRenderStats: (stats: RenderStats) => void;
  setHistoryFlags: (canUndo: boolean, canRedo: boolean) => void;
  setHasClipboard: (has: boolean) => void;
  setContextStatus: (status: ContextStatus, errorMessage?: string | null) => void;
}

export const useEditorStore = create<EditorState>((set) => ({
  selectedEntityId: null,
  selectedEntityIds: [],
  multiSelectMode: false,
  partMaterialMode: false,
  selectedSubPartLabel: null,
  unit: 'cm',
  magnetEnabled: true,
  settingsOpen: false,
  viewMode: '3d',
  weather: 'sunny',
  timeOfDay: 13.5,
  activeVehicle: null,
  vehicleSpeedKmh: 0,
  transformMode: 'translate',
  activeCategory: 'geo',
  gridVisible: true,
  gridSnap: false,
  gridStep: 0.5,
  measureMode: false,
  measureResult: null,
  measureHasStart: false,
  showStats: false,
  renderStats: { drawCalls: 0, triangles: 0, geometries: 0, textures: 0, objects: 0, frameTimeMs: 0, fps: 0, renderTimeMs: 0 },
  canUndo: false,
  canRedo: false,
  hasClipboard: false,
  contextStatus: 'active',
  errorMessage: null,
  selectEntity: (id, additive = false) =>
    set((state) => {
      if (!id) {
        return additive
          ? state
          : { selectedEntityId: null, selectedEntityIds: [], selectedSubPartLabel: null };
      }
      if (additive || state.multiSelectMode) {
        const exists = state.selectedEntityIds.includes(id);
        const nextIds = exists
          ? state.selectedEntityIds.filter((x) => x !== id)
          : [...state.selectedEntityIds, id];
        const primary = nextIds.length > 0 ? nextIds[nextIds.length - 1] : null;
        return {
          selectedEntityId: primary,
          selectedEntityIds: nextIds,
          selectedSubPartLabel: null,
        };
      }
      return {
        selectedEntityId: id,
        selectedEntityIds: [id],
        selectedSubPartLabel: null,
      };
    }),
  setSelectedEntities: (ids) =>
    set({
      selectedEntityIds: ids,
      selectedEntityId: ids.length > 0 ? ids[ids.length - 1] : null,
      selectedSubPartLabel: null,
    }),
  setMultiSelectMode: (multiSelectMode) => set({ multiSelectMode }),
  setPartMaterialMode: (partMaterialMode) =>
    set({ partMaterialMode, ...(partMaterialMode ? {} : { selectedSubPartLabel: null }) }),
  setSelectedSubPartLabel: (selectedSubPartLabel) => set({ selectedSubPartLabel }),
  setUnit: (unit) => set({ unit }),
  setMagnetEnabled: (magnetEnabled) => set({ magnetEnabled }),
  setSettingsOpen: (settingsOpen) => set({ settingsOpen }),
  setViewMode: (viewMode) => set({ viewMode }),
  setWeather: (weather) => set({ weather }),
  setTimeOfDay: (timeOfDay) => set({ timeOfDay }),
  setActiveVehicle: (activeVehicle) => set({ activeVehicle }),
  setVehicleSpeedKmh: (vehicleSpeedKmh) => set({ vehicleSpeedKmh }),
  setTransformMode: (transformMode) => set({ transformMode }),
  setActiveCategory: (activeCategory) => set({ activeCategory }),
  setGridVisible: (gridVisible) => set({ gridVisible }),
  setGridSnap: (gridSnap) => set({ gridSnap }),
  setMeasureMode: (measureMode) =>
    set({ measureMode, measureHasStart: false, ...(measureMode ? {} : { measureResult: null }) }),
  setMeasureResult: (measureResult) => set({ measureResult }),
  setMeasureHasStart: (measureHasStart) => set({ measureHasStart }),
  setShowStats: (showStats) => set({ showStats }),
  setRenderStats: (renderStats) => set({ renderStats }),
  setHistoryFlags: (canUndo, canRedo) => set({ canUndo, canRedo }),
  setHasClipboard: (hasClipboard) => set({ hasClipboard }),
  setContextStatus: (contextStatus, errorMessage = null) =>
    set({ contextStatus, errorMessage }),
}));
