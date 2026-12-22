import { create } from 'zustand';
import type { MeasureResult } from '../domain/geometry/MeasureMath';
import type { TemplateCategory } from '../domain/scene/types';

export type ContextStatus = 'active' | 'lost' | 'unsupported';
export type TransformMode = 'translate' | 'rotate' | 'scale';

export interface RenderStats {
  drawCalls: number;
  triangles: number;
  geometries: number;
  textures: number;
  objects: number;
}

interface EditorState {
  selectedEntityId: string | null;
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
  selectEntity: (id: string | null) => void;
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
  transformMode: 'translate',
  activeCategory: 'geo',
  gridVisible: true,
  gridSnap: false,
  gridStep: 0.5,
  measureMode: false,
  measureResult: null,
  measureHasStart: false,
  showStats: false,
  renderStats: { drawCalls: 0, triangles: 0, geometries: 0, textures: 0, objects: 0 },
  canUndo: false,
  canRedo: false,
  hasClipboard: false,
  contextStatus: 'active',
  errorMessage: null,
  selectEntity: (id) => set({ selectedEntityId: id }),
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
