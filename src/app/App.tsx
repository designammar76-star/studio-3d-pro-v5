import { useEffect, useRef, useState } from 'react';
import { Viewport } from '../ui/viewport/Viewport';
import { sceneController } from '../application/services/SceneController';
import { CAMERA_PRESETS, LIGHTING_PRESETS } from '../domain/lighting/presets';
import { TEMPLATE_CATALOG } from '../domain/templates/catalog';
import { useEditorStore } from '../stores/editor.store';
import { useSceneStore } from '../stores/scene.store';

type DockTab = 'templates' | 'edit' | 'lighting' | 'camera' | 'files';

export function App() {
  const [tab, setTab] = useState<DockTab>('templates');
  const [toast, setToast] = useState<string | null>(null);
  const modelInputRef = useRef<HTMLInputElement | null>(null);
  const hdrInputRef = useRef<HTMLInputElement | null>(null);
  const s3dInputRef = useRef<HTMLInputElement | null>(null);

  const selectedId = useEditorStore((s) => s.selectedEntityId);
  const transformMode = useEditorStore((s) => s.transformMode);
  const activeCategory = useEditorStore((s) => s.activeCategory);
  const gridVisible = useEditorStore((s) => s.gridVisible);
  const gridSnap = useEditorStore((s) => s.gridSnap);
  const canUndo = useEditorStore((s) => s.canUndo);
  const canRedo = useEditorStore((s) => s.canRedo);
  const hasClipboard = useEditorStore((s) => s.hasClipboard);
  const contextStatus = useEditorStore((s) => s.contextStatus);
  const errorMessage = useEditorStore((s) => s.errorMessage);
  const entityCount = useSceneStore((s) => s.entityOrder.length);
  const selected = useSceneStore((s) => (selectedId ? s.entities[selectedId] : null));

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2400);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const k = e.key.toLowerCase();
      if (k === 'z') {
        e.preventDefault();
        if (e.shiftKey) sceneController.redo();
        else sceneController.undo();
      } else if (k === 'y') {
        e.preventDefault();
        sceneController.redo();
      } else if (k === 'c') {
        e.preventDefault();
        if (sceneController.copySelected()) notify('تم النسخ إلى الحافظة');
      } else if (k === 'v') {
        e.preventDefault();
        if (sceneController.pasteClipboard()) notify('تم اللصق');
      } else if (k === 'd') {
        e.preventDefault();
        if (sceneController.duplicateSelected()) notify('تم التكرار');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const visibleTemplates = TEMPLATE_CATALOG.filter((t) => t.category === activeCategory);

  return (
    <div className="app-shell" dir="rtl">
      <input
        ref={modelInputRef}
        type="file"
        hidden
        accept=".glb,.gltf,.obj,.stl,.fbx"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (f) {
            try {
              await sceneController.importModelFile(f);
              notify(`تم استيراد ${f.name}`);
            } catch (err) {
              notify(err instanceof Error ? err.message : 'فشل الاستيراد');
            }
          }
          e.target.value = '';
        }}
      />
      <input
        ref={hdrInputRef}
        type="file"
        hidden
        accept=".hdr"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (f) {
            try {
              await sceneController.importHDRFile(f);
              notify(`تم تحميل بيئة HDR: ${f.name}`);
            } catch (err) {
              notify(err instanceof Error ? err.message : 'فشل تحميل HDR');
            }
          }
          e.target.value = '';
        }}
      />
      <input
        ref={s3dInputRef}
        type="file"
        hidden
        accept=".s3d,.zip"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (f) {
            try {
              const count = await sceneController.importS3D(f);
              notify(`تم فتح المشروع (${count} عنصر)`);
            } catch (err) {
              notify(err instanceof Error ? err.message : 'ملف .s3d غير صالح');
            }
          }
          e.target.value = '';
        }}
      />

      <header className="topbar">
        <div>
          <h1>Studio 3D Pro v5</h1>
          <span className="subtitle">{entityCount} مجسم • WebGL2</span>
        </div>
        <div className="top-actions">
          <button className="icon-btn" disabled={!canUndo} onClick={() => sceneController.undo()} title="تراجع">↶</button>
          <button className="icon-btn" disabled={!canRedo} onClick={() => sceneController.redo()} title="إعادة">↷</button>
          <button className={`chip ${gridSnap ? 'active' : ''}`} onClick={() => sceneController.toggleGridSnap()}>⊞ 0.5</button>
        </div>
      </header>

      <main className="viewport-wrap">
        <Viewport />
        {contextStatus !== 'active' && (
          <div className="status-banner">{errorMessage ?? 'مشكلة في عرض WebGL2'}</div>
        )}
        <div className="selection-pill">
          {selected ? `المحدد: ${selected.name}` : 'انقر على مجسم أو أضف قالباً'}
        </div>
        {toast && <div className="toast-pill">{toast}</div>}
      </main>

      <section className="dock-panel">
        {tab === 'templates' && (
          <div className="rail">
            <button className={`chip ${activeCategory === 'geo' ? 'active' : ''}`} onClick={() => useEditorStore.getState().setActiveCategory('geo')}>هندسة</button>
            <button className={`chip ${activeCategory === 'street' ? 'active' : ''}`} onClick={() => useEditorStore.getState().setActiveCategory('street')}>شوارع</button>
            <button className={`chip ${activeCategory === 'urban' ? 'active' : ''}`} onClick={() => useEditorStore.getState().setActiveCategory('urban')}>لوازم مدن</button>
            <span className="sep" />
            {visibleTemplates.map((tpl) => (
              <button key={tpl.id} className="tpl-btn" onClick={() => sceneController.createTemplate(tpl.id)}>
                + {tpl.label}
              </button>
            ))}
          </div>
        )}

        {tab === 'edit' && (
          <div className="rail">
            {(['translate', 'rotate', 'scale'] as const).map((m) => (
              <button
                key={m}
                className={`chip ${transformMode === m ? 'active' : ''}`}
                onClick={() => sceneController.setTransformMode(m)}
              >
                {m === 'translate' ? 'تحريك' : m === 'rotate' ? 'تدوير' : 'حجم'}
              </button>
            ))}
            <button className="chip" disabled={!selectedId} onClick={() => sceneController.rotateSelectedY(45)}>↻ 45°</button>
            <button className="chip" disabled={!selectedId} onClick={() => sceneController.rotateSelectedY(90)}>↻ 90°</button>
            <button className="chip" disabled={!selectedId} onClick={() => sceneController.snapSelectedToGround()}>أرض 0</button>
            <input
              type="color"
              className="color-input"
              disabled={!selectedId}
              value={selected?.color ?? '#e11d48'}
              onChange={(e) => sceneController.setSelectedColor(e.target.value)}
            />
            <button className="chip" disabled={!selectedId} onClick={() => { if (sceneController.copySelected()) notify('تم النسخ'); }}>نسخ</button>
            <button className="chip" disabled={!hasClipboard} onClick={() => { if (sceneController.pasteClipboard()) notify('تم اللصق'); }}>لصق</button>
            <button className="chip" disabled={!selectedId} onClick={() => { if (sceneController.duplicateSelected()) notify('تم التكرار'); }}>تكرار</button>
            <button className="chip" disabled={!selectedId} onClick={() => sceneController.toggleSelectedVisibility()}>
              {selected && !selected.visible ? 'إظهار' : 'إخفاء'}
            </button>
            <button className="chip danger" disabled={!selectedId} onClick={() => selectedId && sceneController.removeEntity(selectedId)}>حذف</button>
          </div>
        )}

        {tab === 'lighting' && (
          <div className="rail">
            {LIGHTING_PRESETS.map((p) => (
              <button key={p.id} className="chip" onClick={() => { sceneController.applyLightingPreset(p.id); notify(`إضاءة: ${p.label}`); }}>
                {p.label}
              </button>
            ))}
            <button className="chip" onClick={() => hdrInputRef.current?.click()}>تحميل HDR</button>
            <label className="slider-wrap">
              <span>تعريض</span>
              <input
                type="range"
                min="0.4"
                max="2.2"
                step="0.05"
                defaultValue="1.0"
                onChange={(e) => sceneController.setExposure(parseFloat(e.target.value))}
              />
            </label>
          </div>
        )}

        {tab === 'camera' && (
          <div className="rail">
            {CAMERA_PRESETS.map((c) => (
              <button key={c.id} className="chip" onClick={() => sceneController.applyCameraPreset(c.id)}>
                {c.label}
              </button>
            ))}
            <button className={`chip ${gridVisible ? 'active' : ''}`} onClick={() => sceneController.toggleGrid()}>الشبكة</button>
          </div>
        )}

        {tab === 'files' && (
          <div className="rail">
            <button className="chip active" onClick={() => modelInputRef.current?.click()}>استيراد مجسم</button>
            <button className="chip" onClick={async () => { const p = await sceneController.exportAs('glb'); notify(`تم حفظ ${p}`); }}>GLB</button>
            <button className="chip" onClick={async () => { const p = await sceneController.exportAs('obj'); notify(`تم حفظ ${p}`); }}>OBJ</button>
            <button className="chip" onClick={async () => { const p = await sceneController.exportAs('stl'); notify(`تم حفظ ${p}`); }}>STL</button>
            <button className="chip" onClick={async () => { const p = await sceneController.exportAs('png'); notify(`تم حفظ ${p}`); }}>PNG</button>
            <span className="sep" />
            <button className="chip" onClick={async () => { await sceneController.saveProjectLocal(); notify('تم الحفظ المحلي'); }}>حفظ محلي</button>
            <button className="chip" onClick={async () => { const n = await sceneController.loadProjectLocal(); notify(`تم تحميل ${n} عنصر`); }}>استرجاع</button>
            <button className="chip" onClick={async () => { const p = await sceneController.exportS3D(); notify(`تم تصدير ${p}`); }}>تصدير .s3d</button>
            <button className="chip" onClick={() => s3dInputRef.current?.click()}>فتح .s3d</button>
          </div>
        )}

        <nav className="main-tabs" aria-label="الأقسام الرئيسية">
          <button className={`nav-tab ${tab === 'templates' ? 'active' : ''}`} onClick={() => setTab('templates')}>القوالب</button>
          <button className={`nav-tab ${tab === 'edit' ? 'active' : ''}`} onClick={() => setTab('edit')}>تحرير</button>
          <button className={`nav-tab ${tab === 'lighting' ? 'active' : ''}`} onClick={() => setTab('lighting')}>إضاءة</button>
          <button className={`nav-tab ${tab === 'camera' ? 'active' : ''}`} onClick={() => setTab('camera')}>كاميرا</button>
          <button className={`nav-tab ${tab === 'files' ? 'active' : ''}`} onClick={() => setTab('files')}>ملفات</button>
        </nav>
      </section>
    </div>
  );
}
