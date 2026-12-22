import { create } from 'zustand';
import type { TemplateCategory } from '../domain/scene/types';

export type ContextStatus = 'active' | 'lost' | 'unsupported';
export type TransformMode = 'translate' | 'rotate' | 'scale';

interface EditorState {
  selectedEntityId: string | null;
  transformMode: TransformMode;
  activeCategory: TemplateCategory;
  gridVisible: boolean;
  gridSnap: boolean;
  gridStep: number;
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
  setHistoryFlags: (canUndo, canRedo) => set({ canUndo, canRedo }),
  setHasClipboard: (hasClipboard) => set({ hasClipboard }),
  setContextStatus: (contextStatus, errorMessage = null) =>
    set({ contextStatus, errorMessage }),
}));
