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
    let statsTimer: number | null = null;
    try {
      engine = new StudioEngine(canvas, {
        onSelect: (id, additive) => {
          const st = useEditorStore.getState();
          st.selectEntity(id, additive);
          engine?.setSelectedEntities(useEditorStore.getState().selectedEntityIds);
        },
        onSubPartSelect: (entityId, partLabel) => {
          const st = useEditorStore.getState();
          st.setSelectedEntities([entityId]);
          st.setSelectedSubPartLabel(partLabel);
        },
        onTransformCommit: (id, before, after) =>
          sceneController.commitTransform(id, before, after),
        onMeasureUpdate: (res, hasStart) => {
          const st = useEditorStore.getState();
          st.setMeasureResult(res);
          st.setMeasureHasStart(hasStart);
        },
        onVehicleSpeed: (kmh) => useEditorStore.getState().setVehicleSpeedKmh(kmh),
        onContextLost: () =>
          useEditorStore.getState().setContextStatus('lost', 'تم فقدان سياق WebGL مؤقتاً'),
        onContextRestored: () =>
          useEditorStore.getState().setContextStatus('active', null),
      });
      sceneController.attachEngine(engine);
      useEditorStore.getState().setContextStatus('active', null);

      statsTimer = window.setInterval(() => {
        if (engine && useEditorStore.getState().showStats) {
          useEditorStore.getState().setRenderStats(engine.getStats());
        }
      }, 600);
    } catch (err) {
      useEditorStore
        .getState()
        .setContextStatus('unsupported', err instanceof Error ? err.message : 'WebGL2 غير متاح');
    }

    return () => {
      if (statsTimer !== null) window.clearInterval(statsTimer);
      sceneController.attachEngine(null);
      engine?.dispose();
    };
  }, []);

  return <canvas ref={canvasRef} className="viewport-canvas" />;
}
