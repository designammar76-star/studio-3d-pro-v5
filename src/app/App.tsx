import { useEffect, useRef, useState } from 'react';
import { Viewport } from '../ui/viewport/Viewport';
import { sceneController } from '../application/services/SceneController';
import { formatDimensions, formatMetric } from '../domain/geometry/MeasureMath';
import { metersToUnit } from '../domain/geometry/SnapMath';
import {
  EXPORT_FOLDER_NAME,
  deleteExportedFile,
  formatFileSize,
  listExportedFiles,
  shareExportedFile,
  type SavedModelFile,
} from '../infrastructure/capacitor/FileBridge';
import {
  CAMERA_PRESETS,
  COLOR_GRADE_PRESETS,
  LIGHTING_PRESETS,
  type ColorGradeId,
  type ColorGradeSettings,
} from '../domain/lighting/presets';
import { TEMPLATE_CATALOG } from '../domain/templates/catalog';
import { MATERIAL_PRESET_LIST } from '../engine/materials/ProceduralMaterials';
import { DEFAULT_PBR_MATERIAL_SETTINGS, type PBRMaterialSettings } from '../domain/materials/PBRMaterial';
import { useEditorStore } from '../stores/editor.store';
import { useSceneStore } from '../stores/scene.store';

type DockTab = 'templates' | 'city' | 'edit' | 'materials' | 'lighting' | 'camera' | 'files';

export function App() {
  const [tab, setTab] = useState<DockTab>('templates');
  const [toast, setToast] = useState<string | null>(null);
  const [exploreMode, setExploreMode] = useState(false);
  const [grade, setGrade] = useState<ColorGradeSettings>(COLOR_GRADE_PRESETS.natural.settings);
  const gradeRef = useRef(grade);
  const [lightControls, setLightControls] = useState({
    keyLightIntensity: LIGHTING_PRESETS[0].keyIntensity,
    hemisphereIntensity: LIGHTING_PRESETS[0].hemiIntensity,
    rimLightIntensity: LIGHTING_PRESETS[0].rimIntensity,
    environmentIntensity: 1,
    environmentRotation: 0,
  });
  const lightControlsRef = useRef(lightControls);
  const [modelsOpen, setModelsOpen] = useState(false);
  const [savedFiles, setSavedFiles] = useState<SavedModelFile[]>([]);
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [steerUi, setSteerUi] = useState(0);
  const [throttleUi, setThrottleUi] = useState(0);
  const [pbrControls, setPbrControls] = useState<PBRMaterialSettings>({ ...DEFAULT_PBR_MATERIAL_SETTINGS });
  const [supportsPhysicalPBR, setSupportsPhysicalPBR] = useState(false);

  const updatePBR = (patch: Partial<PBRMaterialSettings>) => {
    setPbrControls((current) => ({ ...current, ...patch }));
    sceneController.setSelectedPBRMaterialSettings(patch);
  };

  const resetPBR = () => {
    if (sceneController.resetSelectedPBRMaterialSettings() && selectedId) {
      const summary = sceneController.getPBRMaterialSummary(selectedId);
      setPbrControls({ ...DEFAULT_PBR_MATERIAL_SETTINGS, ...(summary ?? {}) });
      notify('تمت استعادة قيم الخامة الأصلية');
    }
  };

  const updateDrive = (nextThrottle: number, nextSteer: number) => {
    setThrottleUi(nextThrottle);
    setSteerUi(nextSteer);
    sceneController.setVehicleControl(nextThrottle, nextSteer);
  };

  const openSavedModels = async () => {
    setModelsOpen(true);
    setLoadingFiles(true);
    const files = await listExportedFiles();
    setSavedFiles(files);
    setLoadingFiles(false);
  };

  const modelInputRef = useRef<HTMLInputElement | null>(null);
  const hdrInputRef = useRef<HTMLInputElement | null>(null);
  const texInputRef = useRef<HTMLInputElement | null>(null);
  const s3dInputRef = useRef<HTMLInputElement | null>(null);

  const selectedId = useEditorStore((s) => s.selectedEntityId);
  const selectedIds = useEditorStore((s) => s.selectedEntityIds);
  const multiSelectMode = useEditorStore((s) => s.multiSelectMode);
  const partMaterialMode = useEditorStore((s) => s.partMaterialMode);
  const selectedSubPartLabel = useEditorStore((s) => s.selectedSubPartLabel);
  const unit = useEditorStore((s) => s.unit);
  const magnetEnabled = useEditorStore((s) => s.magnetEnabled);
  const settingsOpen = useEditorStore((s) => s.settingsOpen);
  const viewMode = useEditorStore((s) => s.viewMode);
  const weather = useEditorStore((s) => s.weather);
  const timeOfDay = useEditorStore((s) => s.timeOfDay);
  const activeVehicle = useEditorStore((s) => s.activeVehicle);
  const vehicleSpeedKmh = useEditorStore((s) => s.vehicleSpeedKmh);
  const transformMode = useEditorStore((s) => s.transformMode);
  const activeCategory = useEditorStore((s) => s.activeCategory);
  const gridVisible = useEditorStore((s) => s.gridVisible);
  const gridSnap = useEditorStore((s) => s.gridSnap);
  const measureMode = useEditorStore((s) => s.measureMode);
  const measureResult = useEditorStore((s) => s.measureResult);
  const measureHasStart = useEditorStore((s) => s.measureHasStart);
  const showStats = useEditorStore((s) => s.showStats);
  const renderStats = useEditorStore((s) => s.renderStats);
  const canUndo = useEditorStore((s) => s.canUndo);
  const canRedo = useEditorStore((s) => s.canRedo);
  const hasClipboard = useEditorStore((s) => s.hasClipboard);
  const contextStatus = useEditorStore((s) => s.contextStatus);
  const errorMessage = useEditorStore((s) => s.errorMessage);
  const entities = useSceneStore((s) => s.entities);
  const entityOrder = useSceneStore((s) => s.entityOrder);
  const selected = selectedId ? entities[selectedId] : null;

  useEffect(() => {
    if (!selectedId) {
      setPbrControls({ ...DEFAULT_PBR_MATERIAL_SETTINGS });
      setSupportsPhysicalPBR(false);
      return;
    }
    const summary = sceneController.getPBRMaterialSummary(selectedId);
    setSupportsPhysicalPBR(sceneController.hasPhysicalPBRMaterials(selectedId));
    setPbrControls({
      ...DEFAULT_PBR_MATERIAL_SETTINGS,
      ...(summary ?? {}),
      ...(selected?.pbr ?? {}),
    });
  }, [selectedId, selected?.pbr, partMaterialMode]);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2600);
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

  const applyGradePreset = (id: ColorGradeId) => {
    const next = COLOR_GRADE_PRESETS[id].settings;
    gradeRef.current = next;
    setGrade(next);
    sceneController.setColorGrade(next);
    notify(`تدرج الألوان: ${COLOR_GRADE_PRESETS[id].label}`);
  };

  const updateGrade = (patch: Partial<ColorGradeSettings>) => {
    const next = { ...gradeRef.current, ...patch };
    gradeRef.current = next;
    setGrade(next);
    sceneController.setColorGrade(next);
  };
  const updateLightingControls = (patch: Partial<typeof lightControls>) => {
    const next = { ...lightControlsRef.current, ...patch };
    lightControlsRef.current = next;
    setLightControls(next);
    sceneController.setKeyLightIntensity(next.keyLightIntensity);
    sceneController.setHemisphereLightIntensity(next.hemisphereIntensity);
    sceneController.setRimLightIntensity(next.rimLightIntensity);
    sceneController.setEnvironmentIntensity(next.environmentIntensity);
    sceneController.setEnvironmentRotation(next.environmentRotation);
  };

  const visibleTemplates = TEMPLATE_CATALOG.filter((t) => t.category === activeCategory);
  const selectedDims = selectedId ? sceneController.getSelectedDimensions() : null;
  const currentUvMode = selected?.uvMode ?? 'tile';
  const currentUvRepeat = selected?.uvRepeat ?? 2;
  const unitLabel = unit === 'cm' ? 'سم' : 'م';

  const handleDimensionInput = (axis: 'x' | 'y' | 'z', raw: string) => {
    const num = parseFloat(raw);
    if (Number.isFinite(num) && num > 0) {
      sceneController.setSelectedDimension(axis, num);
    }
  };

  return (
    <div className="app-shell" dir="rtl">
      <input
        ref={modelInputRef}
        type="file"
        hidden
        accept="*/*"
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
        ref={texInputRef}
        type="file"
        hidden
        accept="image/*"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (f) {
            try {
              await sceneController.applyCustomTextureFile(f);
              notify(`تم تطبيق الصورة: ${f.name}`);
            } catch (err) {
              notify(err instanceof Error ? err.message : 'فشل تحميل الصورة');
            }
          }
          e.target.value = '';
        }}
      />
      <input
        ref={hdrInputRef}
        type="file"
        hidden
        accept="*/*"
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
        accept="*/*"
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
          <h1>Studio 3D Pro v5.8</h1>
          <span className="subtitle">
            {entityOrder.length} مجسم • {unit === 'cm' ? 'وحدة: سم' : 'وحدة: م'}
          </span>
        </div>
        <div className="top-actions">
          <button className={`chip ${viewMode === '2d' ? 'info-active' : ''}`} onClick={() => sceneController.setViewMode('2d')}>2D</button>
          <button className={`chip ${viewMode === '3d' ? 'active' : ''}`} onClick={() => sceneController.setViewMode('3d')}>3D</button>
          <button className={`chip ${viewMode === 'fpv' ? 'ok-active' : ''}`} onClick={() => sceneController.setViewMode('fpv')}>منظور</button>
          <button
            className={`chip ${magnetEnabled ? 'ok-active' : ''}`}
            onClick={() => {
              sceneController.setMagnetEnabled(!magnetEnabled);
              notify(!magnetEnabled ? 'تم تفعيل المغناطيس الذكي' : 'تم إيقاف المغناطيس');
            }}
            aria-label="المغناطيس الذكي"
          >
            مغناطيس
          </button>
          <button
            className={`chip ${measureMode ? 'info-active' : ''}`}
            onClick={() => sceneController.setMeasureMode(!measureMode)}
            aria-label="أداة القياس"
          >
            قياس
          </button>
          <button className="icon-btn" disabled={!canUndo} onClick={() => sceneController.undo()} aria-label="تراجع">↶</button>
          <button className="icon-btn" disabled={!canRedo} onClick={() => sceneController.redo()} aria-label="إعادة">↷</button>
          <button
            className={`icon-btn ${settingsOpen ? 'active' : ''}`}
            onClick={() => useEditorStore.getState().setSettingsOpen(!settingsOpen)}
            aria-label="الإعدادات"
          >
            ⚙
          </button>
        </div>
      </header>

      <main className="viewport-wrap">
        <Viewport />
        {contextStatus !== 'active' && (
          <div className="status-banner">{errorMessage ?? 'مشكلة في عرض WebGL2'}</div>
        )}
        <div className={`selection-pill ${measureMode || partMaterialMode ? 'measure' : ''}`}>
          {measureMode
            ? measureResult
              ? `المسافة: ${formatMetric(measureResult.distance, unit)} (ΔX ${formatMetric(Math.abs(measureResult.delta[0]), unit)} | ΔY ${formatMetric(Math.abs(measureResult.delta[1]), unit)} | ΔZ ${formatMetric(Math.abs(measureResult.delta[2]), unit)})`
              : measureHasStart
                ? 'انقر على النقطة الثانية لقياس المسافة'
                : 'وضع القياس: انقر على النقطة الأولى'
            : partMaterialMode
              ? selectedSubPartLabel
                ? `قطعة محددة: ${selectedSubPartLabel}`
                : 'انقر على قطعة داخل المجسم لتلوينها وحدها'
              : selectedIds.length > 1
                ? `تم تحديد ${selectedIds.length} مجسمات`
                : selected
                  ? selectedDims
                    ? `${selected.name} • ${formatDimensions(selectedDims, unit)}`
                    : `المحدد: ${selected.name}`
                  : entityOrder.length === 0
                    ? 'ابدأ بإضافة قالب أو استيراد ملف 3D'
                    : 'انقر على مجسم لتحديده'}
        </div>

        {settingsOpen && (
          <div className="settings-sheet" role="dialog" aria-label="الإعدادات">
            <div className="settings-header">
              <strong>إعدادات الدقة والمغناطيس</strong>
              <button className="icon-btn" onClick={() => useEditorStore.getState().setSettingsOpen(false)}>✕</button>
            </div>
            <div className="settings-row">
              <span>وحدة القياس:</span>
              <div className="settings-btns">
                <button className={`chip ${unit === 'cm' ? 'active' : ''}`} onClick={() => sceneController.setUnit('cm')}>سنتيمتر (cm)</button>
                <button className={`chip ${unit === 'm' ? 'active' : ''}`} onClick={() => sceneController.setUnit('m')}>متر (m)</button>
              </div>
            </div>
            <div className="settings-row">
              <span>المغناطيس الذكي:</span>
              <button className={`chip ${magnetEnabled ? 'ok-active' : ''}`} onClick={() => sceneController.setMagnetEnabled(!magnetEnabled)}>
                {magnetEnabled ? 'مفعّل (منع الغوص + محاذاة الحواف)' : 'متوقف'}
              </button>
            </div>
            <div className="settings-row">
              <span>الطقس (منظور):</span>
              <div className="settings-btns">
                <button className={`chip ${weather === 'sunny' ? 'active' : ''}`} onClick={() => sceneController.setWeather('sunny')}>شمس</button>
                <button className={`chip ${weather === 'cloudy' ? 'active' : ''}`} onClick={() => sceneController.setWeather('cloudy')}>غيوم</button>
                <button className={`chip ${weather === 'rainy' ? 'active' : ''}`} onClick={() => sceneController.setWeather('rainy')}>مطر</button>
              </div>
            </div>
            <div className="settings-row">
              <span>الوقت: {Math.floor(timeOfDay).toString().padStart(2, '0')}:00</span>
              <input
                type="range" min="0" max="23.5" step="0.5" value={timeOfDay}
                onChange={(e) => sceneController.setTimeOfDay(parseFloat(e.target.value))}
              />
            </div>
            <div className="settings-row">
              <span>مؤشر الأداء:</span>
              <button className={`chip ${showStats ? 'active' : ''}`} onClick={() => sceneController.toggleStats()}>
                {showStats ? 'إخفاء إحصائيات GPU' : 'إظهار إحصائيات GPU'}
              </button>
            </div>
          </div>
        )}

        {modelsOpen && (
          <div className="settings-sheet" role="dialog" aria-label="ملفاتي المحفوظة">
            <div className="settings-header">
              <strong>مجلد {EXPORT_FOLDER_NAME}</strong>
              <button className="icon-btn" onClick={() => setModelsOpen(false)}>✕</button>
            </div>
            <div className="saved-path" dir="ltr">Documents/{EXPORT_FOLDER_NAME}/</div>
            {loadingFiles ? (
              <div className="saved-empty">جاري قراءة المجلد...</div>
            ) : savedFiles.length === 0 ? (
              <div className="saved-empty">لا توجد ملفات محفوظة بعد — صدّر GLB أو FBX أو .s3d وسيظهر هنا.</div>
            ) : (
              <div className="saved-list">
                {savedFiles.map((f) => (
                  <div key={f.name} className="saved-item">
                    <div className="saved-meta">
                      <span dir="ltr">{f.name}</span>
                      <small>{formatFileSize(f.sizeBytes)}</small>
                    </div>
                    <div className="saved-actions">
                      <button className="chip" onClick={() => shareExportedFile(f)}>مشاركة</button>
                      <button
                        className="chip danger"
                        onClick={async () => {
                          await deleteExportedFile(f.name);
                          setSavedFiles((prev) => prev.filter((x) => x.name !== f.name));
                          notify('تم حذف الملف');
                        }}
                      >
                        حذف
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {showStats && (
          <div className="stats-pill" dir="ltr">
            <div>FPS: {renderStats.fps > 0 ? renderStats.fps.toFixed(1) : '—'} | Frame: {renderStats.frameTimeMs > 0 ? renderStats.frameTimeMs.toFixed(1) : '—'} ms</div>
            <div>Render CPU: {renderStats.renderTimeMs.toFixed(2)} ms</div>
            <div>Draws: {renderStats.drawCalls} | Tris: {renderStats.triangles.toLocaleString()}</div>
            <div>Geo: {renderStats.geometries} | Tex: {renderStats.textures} | Objects: {renderStats.objects}</div>
          </div>
        )}
        {viewMode === 'fpv' && (
          <div className="fpv-bar">
            <button className={`chip ${activeVehicle === 'bmwX5' ? 'active' : ''}`} onClick={() => sceneController.enterVehicle('bmwX5')}>BMW X5</button>
            <button className={`chip ${activeVehicle === 'motorcycle' ? 'active' : ''}`} onClick={() => sceneController.enterVehicle('motorcycle')}>دراجة</button>
            {activeVehicle && (
              <button className="chip danger" onClick={() => sceneController.exitVehicle()}>نزول</button>
            )}
            {activeVehicle && (
              <span className="speed-pill" dir="ltr">{vehicleSpeedKmh} km/h</span>
            )}
          </div>
        )}

        {viewMode === 'fpv' && !activeVehicle && (
          <div className="explore-pad" aria-label="التحكم في المشي">
            <button
              onPointerDown={() => sceneController.setWalkInput(1, 0)}
              onPointerUp={() => sceneController.setWalkInput(0, 0)}
              onPointerLeave={() => sceneController.setWalkInput(0, 0)}
            >▲</button>
            <div className="explore-row">
              <button
                onPointerDown={() => sceneController.setWalkInput(0, -1)}
                onPointerUp={() => sceneController.setWalkInput(0, 0)}
                onPointerLeave={() => sceneController.setWalkInput(0, 0)}
              >◀</button>
              <button onClick={() => sceneController.setWalkInput(0, 0, true)}>⤒</button>
              <button
                onPointerDown={() => sceneController.setWalkInput(0, 1)}
                onPointerUp={() => sceneController.setWalkInput(0, 0)}
                onPointerLeave={() => sceneController.setWalkInput(0, 0)}
              >▶</button>
            </div>
            <button
              onPointerDown={() => sceneController.setWalkInput(-1, 0)}
              onPointerUp={() => sceneController.setWalkInput(0, 0)}
              onPointerLeave={() => sceneController.setWalkInput(0, 0)}
            >▼</button>
          </div>
        )}

        {viewMode === 'fpv' && activeVehicle && (
          <div className="drive-hud">
            <div className="steer-group">
              <button
                className="steer-btn"
                onPointerDown={() => updateDrive(throttleUi, -1)}
                onPointerUp={() => updateDrive(throttleUi, 0)}
                onPointerLeave={() => updateDrive(throttleUi, 0)}
              >◀</button>
              <svg
                className="steering-wheel"
                style={{ transform: `rotate(${steerUi * 52}deg)` }}
                viewBox="0 0 64 64"
              >
                <circle cx="32" cy="32" r="24" stroke="currentColor" strokeWidth="6" fill="none" />
                <circle cx="32" cy="32" r="6" fill="currentColor" />
                <line x1="8" y1="32" x2="26" y2="32" stroke="currentColor" strokeWidth="5" />
                <line x1="38" y1="32" x2="56" y2="32" stroke="currentColor" strokeWidth="5" />
                <line x1="32" y1="38" x2="32" y2="56" stroke="currentColor" strokeWidth="5" />
              </svg>
              <button
                className="steer-btn"
                onPointerDown={() => updateDrive(throttleUi, 1)}
                onPointerUp={() => updateDrive(throttleUi, 0)}
                onPointerLeave={() => updateDrive(throttleUi, 0)}
              >▶</button>
            </div>
            <div className="pedal-group">
              <button
                className="pedal gas"
                onPointerDown={() => updateDrive(1, steerUi)}
                onPointerUp={() => updateDrive(0, steerUi)}
                onPointerLeave={() => updateDrive(0, steerUi)}
              >بنزين</button>
              <button
                className="pedal brake"
                onPointerDown={() => updateDrive(-1, steerUi)}
                onPointerUp={() => updateDrive(0, steerUi)}
                onPointerLeave={() => updateDrive(0, steerUi)}
              >رجوع</button>
            </div>
          </div>
        )}

        {exploreMode && (
          <div className="explore-pad" aria-label="التحكم في الاستكشاف">
            <button onClick={() => sceneController.moveExplore(0.8, 0)}>▲</button>
            <div className="explore-row">
              <button onClick={() => sceneController.moveExplore(0, 0.22)}>◀</button>
              <button onClick={() => sceneController.moveExplore(-0.8, 0)}>▼</button>
              <button onClick={() => sceneController.moveExplore(0, -0.22)}>▶</button>
            </div>
          </div>
        )}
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

        {tab === 'city' && (
          <div className="rail">
            <button
              className="chip active"
              disabled={!selectedId}
              onClick={() => {
                const ok = sceneController.snapSelectedRoadToNearest();
                notify(ok ? 'تم التصاق الشارع بأقرب حافة!' : 'لا يوجد شارع قريب للالتصاق');
              }}
            >
              التصاق حافة
            </button>
            <button
              className="chip ok-active"
              disabled={!selectedId}
              onClick={() => {
                const ok = sceneController.snapSelectedToMagneticGuides();
                notify(ok ? 'تمت المحاذاة المغناطيسية' : 'لا توجد حافة قريبة للمحاذاة');
              }}
            >
              محاذاة خط
            </button>
            <button
              className="chip"
              disabled={!selectedId}
              onClick={() => {
                const n = sceneController.arrayCloneSelected(3, 4.0, 'z');
                notify(`تم التكرار الخطي (${n} عناصر)`);
              }}
            >
              تكرار ×3 (Z)
            </button>
            <button
              className="chip"
              disabled={!selectedId}
              onClick={() => {
                const n = sceneController.arrayCloneSelected(3, 4.0, 'x');
                notify(`تم التكرار الخطي (${n} عناصر)`);
              }}
            >
              تكرار ×3 (X)
            </button>
            <button
              className="chip"
              disabled={!selectedId}
              onClick={() => {
                const n = sceneController.gridCloneSelected(2, 2, 4.0);
                notify(`تم التكرار الشبكي (${n} عناصر)`);
              }}
            >
              شبكة 2×2
            </button>
            <button
              className="chip"
              disabled={!selectedId}
              onClick={() => sceneController.rotateSelectedY(45)}
            >
              تدوير 45°
            </button>
          </div>
        )}

        {tab === 'edit' && (
          <div className="rail">
            <button
              className={`chip ${multiSelectMode ? 'info-active' : ''}`}
              onClick={() => {
                sceneController.setMultiSelectMode(!multiSelectMode);
                notify(!multiSelectMode ? 'تم تفعيل التحديد المتعدد' : 'تم العودة للتحديد الفردي');
              }}
            >
              تحديد متعدد {selectedIds.length > 1 ? `(${selectedIds.length})` : ''}
            </button>
            <select
              className="obj-select"
              value={selectedId ?? ''}
              onChange={(e) => {
                const id = e.target.value || null;
                sceneController.syncSelectionToEngine(id ? [id] : []);
              }}
            >
              <option value="">— اختر مجسماً —</option>
              {entityOrder.map((id) => (
                <option key={id} value={id}>{entities[id]?.name ?? id}</option>
              ))}
            </select>
            {(['translate', 'rotate', 'scale'] as const).map((m) => (
              <button
                key={m}
                className={`chip ${transformMode === m ? 'active' : ''}`}
                onClick={() => sceneController.setTransformMode(m)}
              >
                {m === 'translate' ? 'تحريك' : m === 'rotate' ? 'تدوير' : 'حجم (حواف وزوايا)'}
              </button>
            ))}
            {selected && (
              <label className="slider-wrap">
                <span>حجم عام {selected.transform.scale[0].toFixed(2)}×</span>
                <input
                  type="range"
                  min="0.1"
                  max="4.0"
                  step="0.05"
                  value={Math.min(4, Math.max(0.1, selected.transform.scale[0]))}
                  onChange={(e) => sceneController.setSelectedUniformScale(parseFloat(e.target.value))}
                />
              </label>
            )}
            {selectedDims && (
              <div className="dim-inputs" dir="ltr">
                <label>W<input type="number" step={unit === 'cm' ? '1' : '0.1'} defaultValue={metersToUnit(selectedDims.width, unit).toFixed(unit === 'cm' ? 0 : 2)} key={`w-${selectedId}-${unit}-${Math.round(selectedDims.width * 100)}`} onBlur={(e) => handleDimensionInput('x', e.target.value)} /></label>
                <label>H<input type="number" step={unit === 'cm' ? '1' : '0.1'} defaultValue={metersToUnit(selectedDims.height, unit).toFixed(unit === 'cm' ? 0 : 2)} key={`h-${selectedId}-${unit}-${Math.round(selectedDims.height * 100)}`} onBlur={(e) => handleDimensionInput('y', e.target.value)} /></label>
                <label>D<input type="number" step={unit === 'cm' ? '1' : '0.1'} defaultValue={metersToUnit(selectedDims.depth, unit).toFixed(unit === 'cm' ? 0 : 2)} key={`d-${selectedId}-${unit}-${Math.round(selectedDims.depth * 100)}`} onBlur={(e) => handleDimensionInput('z', e.target.value)} /></label>
                <span className="unit-tag">{unitLabel}</span>
              </div>
            )}
            <button
              className="chip"
              disabled={!selectedId}
              onClick={() => {
                const count = sceneController.splitSelectedEntity();
                notify(count > 1 ? `تم فصل المجسم إلى ${count} قطع مستقلة` : 'هذا المجسم مكوّن من قطعة واحدة');
              }}
            >
              فصل المكونات
            </button>
            <button className="chip" disabled={!selectedId} onClick={() => sceneController.snapSelectedToMagneticGuides()}>محاذاة خط</button>
            <button className="chip" disabled={!selectedId} onClick={() => sceneController.focusSelected()}>تركيز</button>
            <button className="chip" disabled={!selectedId} onClick={() => sceneController.rotateSelectedY(45)}>↻ 45°</button>
            <button className="chip" disabled={!selectedId} onClick={() => sceneController.rotateSelectedY(90)}>↻ 90°</button>
            <button className="chip" disabled={!selectedId} onClick={() => sceneController.snapSelectedToGround()}>أرض 0</button>
            <button className="chip" disabled={!selectedId} onClick={() => { sceneController.resetSelectedTransform(); notify('تم التوسيط'); }}>توسيط</button>
            <button className="chip" disabled={!selectedId} onClick={() => { if (sceneController.copySelected()) notify('تم النسخ'); }}>نسخ</button>
            <button className="chip" disabled={!hasClipboard} onClick={() => { if (sceneController.pasteClipboard()) notify('تم اللصق'); }}>لصق</button>
            <button className="chip" disabled={!selectedId} onClick={() => { if (sceneController.duplicateSelected()) notify('تم التكرار'); }}>تكرار</button>
            <button className="chip" disabled={!selectedId} onClick={() => sceneController.toggleSelectedVisibility()}>
              {selected && !selected.visible ? 'إظهار' : 'إخفاء'}
            </button>
            <button className="chip danger" disabled={selectedIds.length === 0} onClick={() => { const n = sceneController.removeSelected(); if (n > 0) notify(`تم حذف ${n} عنصر`); }}>
              حذف {selectedIds.length > 1 ? `(${selectedIds.length})` : ''}
            </button>
          </div>
        )}

        {tab === 'materials' && (
          <div className="rail">
            <button
              className={`chip ${partMaterialMode ? 'info-active' : ''}`}
              onClick={() => {
                sceneController.setPartMaterialMode(!partMaterialMode);
                notify(!partMaterialMode ? 'انقر على قطعة من المجسم لتلوينها وحدها' : 'تم العودة لتلوين المجسم كامل');
              }}
            >
              {partMaterialMode ? 'خامة لقطعة ✓' : 'خامة لقطعة'}
            </button>
            <input
              type="color"
              className="color-input"
              disabled={!selectedId}
              value={selected?.color ?? '#e11d48'}
              onChange={(e) => sceneController.setSelectedColor(e.target.value)}
            />
            <button
              className="chip active"
              disabled={!selectedId}
              onClick={() => texInputRef.current?.click()}
            >
              رفع صورة إكساء
            </button>
            <button
              className={`chip ${currentUvMode === 'tile' ? 'info-active' : ''}`}
              disabled={!selectedId}
              onClick={() => sceneController.setSelectedUVMapping('tile', currentUvRepeat)}
            >
              مكرر (Tile)
            </button>
            <button
              className={`chip ${currentUvMode === 'fit' ? 'info-active' : ''}`}
              disabled={!selectedId}
              onClick={() => sceneController.setSelectedUVMapping('fit', 1)}
            >
              ملاءمة (Fit)
            </button>
            {currentUvMode === 'tile' && (
              <label className="slider-wrap">
                <span>تكرار {currentUvRepeat}</span>
                <input
                  type="range"
                  min="1"
                  max="8"
                  step="1"
                  disabled={!selectedId}
                  value={currentUvRepeat}
                  onChange={(e) => sceneController.setSelectedUVMapping('tile', parseInt(e.target.value, 10))}
                />
              </label>
            )}
            <span className="sep" />
            <div className="pbr-section" aria-label="إعدادات PBR">
              <strong>الخامات الفيزيائية (PBR)</strong>
              <button className="chip" disabled={!selectedId || partMaterialMode} onClick={resetPBR}>
                إعادة القيم الأصلية
              </button>
              <label className="slider-wrap">
                <span>الخشونة {pbrControls.roughness.toFixed(2)}</span>
                <input
                  type="range" min="0" max="1" step="0.01"
                  disabled={!selectedId || partMaterialMode}
                  value={pbrControls.roughness}
                  onChange={(e) => updatePBR({ roughness: parseFloat(e.target.value) })}
                />
              </label>
              <label className="slider-wrap">
                <span>المعدنية {pbrControls.metalness.toFixed(2)}</span>
                <input
                  type="range" min="0" max="1" step="0.01"
                  disabled={!selectedId || partMaterialMode}
                  value={pbrControls.metalness}
                  onChange={(e) => updatePBR({ metalness: parseFloat(e.target.value) })}
                />
              </label>
              <label className="slider-wrap">
                <span>الشفافية {pbrControls.opacity.toFixed(2)}</span>
                <input
                  type="range" min="0.05" max="1" step="0.01"
                  disabled={!selectedId || partMaterialMode}
                  value={pbrControls.opacity}
                  onChange={(e) => updatePBR({ opacity: parseFloat(e.target.value) })}
                />
              </label>
              <label className="slider-wrap">
                <span>قوة Normal Map {pbrControls.normalScale.toFixed(2)}</span>
                <input
                  type="range" min="0" max="2" step="0.05"
                  disabled={!selectedId || partMaterialMode}
                  value={pbrControls.normalScale}
                  onChange={(e) => updatePBR({ normalScale: parseFloat(e.target.value) })}
                />
              </label>
              <label className="slider-wrap">
                <span>قوة AO {pbrControls.aoMapIntensity.toFixed(2)}</span>
                <input
                  type="range" min="0" max="2" step="0.05"
                  disabled={!selectedId || partMaterialMode}
                  value={pbrControls.aoMapIntensity}
                  onChange={(e) => updatePBR({ aoMapIntensity: parseFloat(e.target.value) })}
                />
              </label>
              <label className="slider-wrap">
                <span>شدة الانبعاث {pbrControls.emissiveIntensity.toFixed(2)}</span>
                <input
                  type="range" min="0" max="5" step="0.05"
                  disabled={!selectedId || partMaterialMode}
                  value={pbrControls.emissiveIntensity}
                  onChange={(e) => updatePBR({ emissiveIntensity: parseFloat(e.target.value) })}
                />
              </label>
              <label className="slider-wrap">
                <span>انعكاسات البيئة {pbrControls.envMapIntensity.toFixed(2)}</span>
                <input
                  type="range" min="0" max="5" step="0.05"
                  disabled={!selectedId || partMaterialMode}
                  value={pbrControls.envMapIntensity}
                  onChange={(e) => updatePBR({ envMapIntensity: parseFloat(e.target.value) })}
                />
              </label>
              {partMaterialMode && <small>أوقف وضع الخامة للقطعة لتعديل قيم PBR للمجسم بالكامل.</small>}
            </div>
            {supportsPhysicalPBR && (
              <div className="pbr-section" aria-label="خصائص المواد الفيزيائية المتقدمة">
                <strong>خصائص Physical المتقدمة</strong>
                <label className="slider-wrap"><span>Clearcoat {(pbrControls.clearcoat ?? 0).toFixed(2)}</span>
                  <input type="range" min="0" max="1" step="0.01" disabled={!selectedId || partMaterialMode} value={pbrControls.clearcoat ?? 0}
                    onChange={(e) => updatePBR({ clearcoat: parseFloat(e.target.value) })} />
                </label>
                <label className="slider-wrap"><span>خشونة Clearcoat {(pbrControls.clearcoatRoughness ?? 0).toFixed(2)}</span>
                  <input type="range" min="0" max="1" step="0.01" disabled={!selectedId || partMaterialMode} value={pbrControls.clearcoatRoughness ?? 0}
                    onChange={(e) => updatePBR({ clearcoatRoughness: parseFloat(e.target.value) })} />
                </label>
                <label className="slider-wrap"><span>Transmission {(pbrControls.transmission ?? 0).toFixed(2)}</span>
                  <input type="range" min="0" max="1" step="0.01" disabled={!selectedId || partMaterialMode} value={pbrControls.transmission ?? 0}
                    onChange={(e) => updatePBR({ transmission: parseFloat(e.target.value) })} />
                </label>
                <label className="slider-wrap"><span>IOR {(pbrControls.ior ?? 1.5).toFixed(2)}</span>
                  <input type="range" min="1" max="2.333" step="0.01" disabled={!selectedId || partMaterialMode} value={pbrControls.ior ?? 1.5}
                    onChange={(e) => updatePBR({ ior: parseFloat(e.target.value) })} />
                </label>
                <label className="slider-wrap"><span>Sheen {(pbrControls.sheen ?? 0).toFixed(2)}</span>
                  <input type="range" min="0" max="1" step="0.01" disabled={!selectedId || partMaterialMode} value={pbrControls.sheen ?? 0}
                    onChange={(e) => updatePBR({ sheen: parseFloat(e.target.value) })} />
                </label>
                <label className="slider-wrap"><span>خشونة Sheen {(pbrControls.sheenRoughness ?? 1).toFixed(2)}</span>
                  <input type="range" min="0" max="1" step="0.01" disabled={!selectedId || partMaterialMode} value={pbrControls.sheenRoughness ?? 1}
                    onChange={(e) => updatePBR({ sheenRoughness: parseFloat(e.target.value) })} />
                </label>
                <label className="slider-wrap"><span>Iridescence {(pbrControls.iridescence ?? 0).toFixed(2)}</span>
                  <input type="range" min="0" max="1" step="0.01" disabled={!selectedId || partMaterialMode} value={pbrControls.iridescence ?? 0}
                    onChange={(e) => updatePBR({ iridescence: parseFloat(e.target.value) })} />
                </label>
                <label className="slider-wrap"><span>Iridescence IOR {(pbrControls.iridescenceIOR ?? 1.3).toFixed(2)}</span>
                  <input type="range" min="1" max="2.333" step="0.01" disabled={!selectedId || partMaterialMode} value={pbrControls.iridescenceIOR ?? 1.3}
                    onChange={(e) => updatePBR({ iridescenceIOR: parseFloat(e.target.value) })} />
                </label>
              </div>
            )}
            {MATERIAL_PRESET_LIST.map((m) => (
              <button
                key={m.id}
                className="chip"
                disabled={!selectedId}
                onClick={() => {
                  sceneController.applyMaterialPreset(m.id);
                  notify(partMaterialMode && selectedSubPartLabel ? `خامة ${m.label} للقطعة` : `خامة: ${m.label}`);
                }}
              >
                {m.label}
              </button>
            ))}
          </div>
        )}

        {tab === 'lighting' && (
          <div className="rail">
            {LIGHTING_PRESETS.map((p) => (
              <button key={p.id} className="chip" onClick={() => {
                sceneController.applyLightingPreset(p.id);
                updateGrade({ exposure: p.exposure });
                updateLightingControls({
                  keyLightIntensity: p.keyIntensity,
                  hemisphereIntensity: p.hemiIntensity,
                  rimLightIntensity: p.rimIntensity,
                });
                notify(`إضاءة: ${p.label}`);
              }}>
                {p.label}
              </button>
            ))}
            <button className="chip" onClick={() => hdrInputRef.current?.click()}>HDR</button>
            <label className="slider-wrap">
              <span>الضوء الرئيسي</span>
              <input
                type="range" min="0" max="4" step="0.05" value={lightControls.keyLightIntensity}
                onChange={(e) => updateLightingControls({ keyLightIntensity: parseFloat(e.target.value) })}
              />
            </label>
            <label className="slider-wrap">
              <span>إضاءة السماء</span>
              <input
                type="range" min="0" max="2" step="0.05" value={lightControls.hemisphereIntensity}
                onChange={(e) => updateLightingControls({ hemisphereIntensity: parseFloat(e.target.value) })}
              />
            </label>
            <label className="slider-wrap">
              <span>ضوء الحافة</span>
              <input
                type="range" min="0" max="2" step="0.05" value={lightControls.rimLightIntensity}
                onChange={(e) => updateLightingControls({ rimLightIntensity: parseFloat(e.target.value) })}
              />
            </label>
            <label className="slider-wrap">
              <span>قوة بيئة HDR</span>
              <input
                type="range" min="0" max="3" step="0.05" value={lightControls.environmentIntensity}
                onChange={(e) => updateLightingControls({ environmentIntensity: parseFloat(e.target.value) })}
              />
            </label>
            <label className="slider-wrap">
              <span>دوران HDR</span>
              <input
                type="range" min="-180" max="180" step="5" value={lightControls.environmentRotation}
                onChange={(e) => updateLightingControls({ environmentRotation: parseFloat(e.target.value) })}
              />
            </label>
            <span className="sep" />
            {(Object.keys(COLOR_GRADE_PRESETS) as ColorGradeId[]).map((gid) => (
              <button key={gid} className="chip" onClick={() => applyGradePreset(gid)}>
                {COLOR_GRADE_PRESETS[gid].label}
              </button>
            ))}
            <label className="slider-wrap">
              <span>تعريض</span>
              <input
                type="range" min="0.4" max="2.2" step="0.05" value={grade.exposure}
                onChange={(e) => updateGrade({ exposure: parseFloat(e.target.value) })}
              />
            </label>
            <label className="slider-wrap">
              <span>تباين</span>
              <input
                type="range" min="0.6" max="1.8" step="0.05" value={grade.contrast}
                onChange={(e) => updateGrade({ contrast: parseFloat(e.target.value) })}
              />
            </label>
            <label className="slider-wrap">
              <span>تشبع</span>
              <input
                type="range" min="0.0" max="2.0" step="0.05" value={grade.saturation}
                onChange={(e) => updateGrade({ saturation: parseFloat(e.target.value) })}
              />
            </label>
            <label className="slider-wrap">
              <span>حرارة اللون</span>
              <input
                type="range" min="-1" max="1" step="0.05" value={grade.temperature}
                onChange={(e) => updateGrade({ temperature: parseFloat(e.target.value) })}
              />
            </label>
            <label className="slider-wrap">
              <span>الصبغة (أخضر / أرجواني)</span>
              <input
                type="range" min="-1" max="1" step="0.05" value={grade.tint}
                onChange={(e) => updateGrade({ tint: parseFloat(e.target.value) })}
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
            <button className={`chip ${gridSnap ? 'active' : ''}`} onClick={() => sceneController.toggleGridSnap()}>التقاط 0.5</button>
            <button className={`chip ${exploreMode ? 'active' : ''}`} onClick={() => setExploreMode((v) => !v)}>استكشاف</button>
            <button className={`chip ${measureMode ? 'info-active' : ''}`} onClick={() => sceneController.setMeasureMode(!measureMode)}>قياس 3D</button>
            {measureMode && (
              <button className="chip" onClick={() => sceneController.clearMeasurements()}>مسح القياس</button>
            )}
            <button className={`chip ${showStats ? 'active' : ''}`} onClick={() => sceneController.toggleStats()}>إحصائيات GPU</button>
          </div>
        )}

        {tab === 'files' && (
          <div className="rail">
            <button className="folder-badge" dir="ltr" onClick={openSavedModels}>📁 {EXPORT_FOLDER_NAME}</button>
            <button className="chip active" onClick={() => modelInputRef.current?.click()}>استيراد مجسم</button>
            <button className="chip" onClick={async () => { const p = await sceneController.exportAs('glb'); notify(`تم حفظ ${p}`); }}>GLB</button>
            <button className="chip" onClick={async () => { const p = await sceneController.exportAs('fbx'); notify(`تم حفظ ${p}`); }}>FBX</button>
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
          <button className={`nav-tab ${tab === 'templates' ? 'active' : ''}`} onClick={() => setTab('templates')}>
            <svg viewBox="0 0 24 24"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/></svg>
            <span>قوالب</span>
          </button>
          <button className={`nav-tab ${tab === 'city' ? 'active' : ''}`} onClick={() => setTab('city')}>
            <svg viewBox="0 0 24 24"><path d="M3 21h18M5 21V7l7-4 7 4v14M9 21v-4h6v4"/></svg>
            <span>مدينة</span>
          </button>
          <button className={`nav-tab ${tab === 'edit' ? 'active' : ''}`} onClick={() => setTab('edit')}>
            <svg viewBox="0 0 24 24"><polyline points="5 9 2 12 5 15"/><polyline points="19 9 22 12 19 15"/><line x1="2" y1="12" x2="22" y2="12"/><line x1="12" y1="2" x2="12" y2="22"/></svg>
            <span>تحرير</span>
          </button>
          <button className={`nav-tab ${tab === 'materials' ? 'active' : ''}`} onClick={() => setTab('materials')}>
            <svg viewBox="0 0 24 24"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>
            <span>خامات</span>
          </button>
          <button className={`nav-tab ${tab === 'lighting' ? 'active' : ''}`} onClick={() => setTab('lighting')}>
            <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2"/></svg>
            <span>إضاءة</span>
          </button>
          <button className={`nav-tab ${tab === 'camera' ? 'active' : ''}`} onClick={() => setTab('camera')}>
            <svg viewBox="0 0 24 24"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>
            <span>كاميرا</span>
          </button>
          <button className={`nav-tab ${tab === 'files' ? 'active' : ''}`} onClick={() => setTab('files')}>
            <svg viewBox="0 0 24 24"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
            <span>ملفات</span>
          </button>
        </nav>
      </section>
    </div>
  );
}
