import { useEffect, useRef } from 'react';
import { StudioEngine } from '../../engine/core/Engine';
import { sceneController } from '../../application/services/SceneController';
import { useEditorStore } from '../../stores/editor.store';

export function Viewport() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let engine: StudioEngine | null = null;
    try {
      engine = new StudioEngine(canvas, {
        onSelect: (id) => useEditorStore.getState().selectEntity(id),
        onTransformCommit: (id, before, after) =>
          sceneController.commitTransform(id, before, after),
        onContextLost: () =>
          useEditorStore.getState().setContextStatus('lost', 'تم فقدان سياق WebGL مؤقتاً'),
        onContextRestored: () =>
          useEditorStore.getState().setContextStatus('active', null),
      });
      sceneController.attachEngine(engine);
      useEditorStore.getState().setContextStatus('active', null);
    } catch (err) {
      useEditorStore
        .getState()
        .setContextStatus('unsupported', err instanceof Error ? err.message : 'WebGL2 غير متاح');
    }

    return () => {
      sceneController.attachEngine(null);
      engine?.dispose();
    };
  }, []);

  return <canvas ref={canvasRef} className="viewport-canvas" />;
}
