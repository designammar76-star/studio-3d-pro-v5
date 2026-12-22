import { create } from 'zustand';
import type { SceneEntity, TransformData } from '../domain/scene/types';

interface SceneState {
  entities: Record<string, SceneEntity>;
  entityOrder: string[];
  addEntity: (entity: SceneEntity) => void;
  updateTransform: (id: string, transform: TransformData) => void;
  setVisibility: (id: string, visible: boolean) => void;
  removeEntity: (id: string) => void;
  clear: () => void;
}

export const useSceneStore = create<SceneState>((set) => ({
  entities: {},
  entityOrder: [],
  addEntity: (entity) =>
    set((state) => ({
      entities: { ...state.entities, [entity.id]: entity },
      entityOrder: state.entityOrder.includes(entity.id)
        ? state.entityOrder
        : [...state.entityOrder, entity.id],
    })),
  updateTransform: (id, transform) =>
    set((state) => {
      const existing = state.entities[id];
      if (!existing) return state;
      return {
        entities: {
          ...state.entities,
          [id]: { ...existing, transform },
        },
      };
    }),
  setVisibility: (id, visible) =>
    set((state) => {
      const existing = state.entities[id];
      if (!existing) return state;
      return {
        entities: {
          ...state.entities,
          [id]: { ...existing, visible },
        },
      };
    }),
  removeEntity: (id) =>
    set((state) => {
      const next = { ...state.entities };
      delete next[id];
      return {
        entities: next,
        entityOrder: state.entityOrder.filter((eid) => eid !== id),
      };
    }),
  clear: () => set({ entities: {}, entityOrder: [] }),
}));
