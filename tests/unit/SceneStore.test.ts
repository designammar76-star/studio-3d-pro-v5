import { describe, expect, it } from 'vitest';
import { useSceneStore } from '../../src/stores/scene.store';
import { createDefaultTransform } from '../../src/domain/scene/types';

describe('useSceneStore', () => {
  it('adds, updates, hides, and removes pure scene entities', () => {
    const store = useSceneStore.getState();
    store.clear();

    store.addEntity({
      id: 'cube-1',
      name: 'مكعب 1',
      category: 'geo',
      templateId: 'cube',
      color: '#e11d48',
      visible: true,
      transform: createDefaultTransform(0, 0, 0),
    });

    expect(useSceneStore.getState().entityOrder).toEqual(['cube-1']);

    store.updateTransform('cube-1', createDefaultTransform(2, 1, -3));
    expect(useSceneStore.getState().entities['cube-1'].transform.position).toEqual([2, 1, -3]);

    store.setVisibility('cube-1', false);
    expect(useSceneStore.getState().entities['cube-1'].visible).toBe(false);

    store.removeEntity('cube-1');
    expect(useSceneStore.getState().entityOrder).toEqual([]);
  });
});
