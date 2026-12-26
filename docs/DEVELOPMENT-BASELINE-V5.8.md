# Studio 3D Pro v5.8 — Engineering Baseline

**Baseline commit:** `2df5de8dbb0e6d2b0110686dd1897791cd318f9a`  
**Release workflow:** [Build Studio 3D Pro v5.8 APK #8](https://github.com/designammar76-star/studio-3d-pro-v5/actions/runs/51293326700)  
**Baseline status:** GitHub Actions completed successfully on 2026-12-23. This records CI evidence only; it does not assert device-level validation.

## Scope and compatibility

The production application remains the existing React 18 + TypeScript 5 + Three.js 0.170 + Capacitor 6 application. This development track must preserve the existing application and all currently available editing, scene, import/export, camera, city, vehicle, and material functionality. The parallel `native-android` preview is not the production target for this work.

No feature may be removed or silently downgraded. Changes must be additive or behavior-preserving unless an explicit migration is reviewed and approved.

## Verified baseline

- React 18.3.1, TypeScript 5.6.3, Three.js 0.170.0, Vite 5.4.11, Capacitor 6.1.0, Zustand 5.0.0, Dexie 4.0.10, Vitest 2.1.5.
- The Three.js renderer uses WebGL2, sRGB output, ACES Filmic tone mapping, and PMREM for equirectangular environment maps.
- The engine has camera controls, transform controls, scene selection, measurement, snapping, weather/vehicle systems, and a resource registry.
- HDR environment loading and four lighting presets exist.
- The current color-grade UI applies CSS `filter` to the complete viewport wrapper. Only exposure is forwarded to the renderer; this is not a scene color-grading pipeline.
- Procedural material presets exist, but the current material controls do not constitute a complete PBR authoring workflow.
- The current project schema stores scene entity descriptions and a limited set of settings; it does not establish a complete portable asset package containing imported model bytes, texture assets, HDR environments, and full camera state.
- The Capacitor file bridge uses Base64 conversion in its current file-transfer path; large-file memory behavior needs measurement.
- The current CI workflow runs typecheck, Vitest, Vite build, Capacitor sync, and Android debug APK assembly.

## Baseline CI evidence

The v5.8 release workflow #8 completed successfully. The recorded run reports 9 test files and 29 passing unit tests, followed by successful web and Android debug builds. These results are not a substitute for Android device testing, visual regression tests, large-asset tests, or performance profiling.

## Prioritized engineering sequence

### E0 — Preserve and characterize
- Maintain a feature parity matrix for every existing user-facing capability and its implementation.
- Add reproducible fixtures for GLB/GLTF, OBJ, STL, FBX, HDR, textures, and representative scenes.
- Record current behavior before modifying engine or storage contracts.

### E1 — Renderer lifecycle and performance
- Instrument frame time, draw calls, triangles, geometry/texture counts, and context lifecycle.
- Validate disposal and restoration paths.
- Measure DPR, antialiasing, preserveDrawingBuffer, idle rendering, and large-scene behavior on Android.
- Move expensive parsing off the UI thread only after compatibility tests exist.

### E2 — Scene color pipeline and lighting
- Replace viewport-wide CSS filters with a renderer-owned color pipeline.
- Keep scene-linear operations, tone mapping, and display color-space conversion in a documented order.
- Make exposure, contrast, saturation, white balance, temperature, tint, and grading settings explicit typed state.
- Expand HDR/IBL controls and physical light controls without breaking existing presets.
- Validate with fixed reference scenes and image comparisons.

### E3 — PBR materials
- Introduce a typed PBR material model for base color, metallic, roughness, normal, AO, emissive, opacity, and UV configuration.
- Preserve current procedural presets and imported material data.
- Add material preview, reusable library, and resource-safe replacement.

### E4 — Complete project persistence
- Version the .s3d schema and package scene, camera, lighting, materials, models, textures, and environment assets.
- Add safe migrations, integrity validation, and round-trip tests.
- Avoid unnecessary Base64 copies for large assets.

### E5 — Editor UX and Android hardening
- Split large UI areas into focused panels while preserving navigation and features.
- Improve RTL/LTR, touch targets, responsive layouts, and loading/error states.
- Verify file access, lifecycle, import/export, and APK behavior on physical Android devices.


## E2 implementation note — renderer-owned color grading

The E2 color pipeline replaces viewport-wide CSS filtering with a Three.js post-processing chain: `RenderPass → ColorGradePass → OutputPass`. Exposure remains in the renderer's ACES tone-mapping stage; brightness, contrast, saturation, hue rotation, and sepia are applied in the dedicated shader. Temperature/tint use a Bradford chromatic-adaptation matrix computed in linear sRGB from an approximate correlated color temperature and tint offset. The intermediate target prefers HalfFloat when `EXT_color_buffer_float` is available and falls back to UnsignedByte otherwise. Existing color-grade preset IDs are retained. The renderer now exposes key, hemisphere, rim, environment intensity, and environment rotation controls; HDR intensity and rotation affect `Scene.environment`, not the scene background. Android GPU, HDR range, and memory characteristics still require device validation.

## Required quality gates

Every implementation slice must:
1. Preserve all existing feature-parity checks.
2. Pass TypeScript typecheck and the complete unit test suite.
3. Pass production web build.
4. Pass Android debug build when Android-facing code or dependencies change.
5. Include focused regression tests for changed behavior.
6. Report device measurements only when they were actually collected.
7. Be reviewed in a separate branch/PR; never push directly to `main`.

## First implementation target

Start with E1 instrumentation and lifecycle characterization, then implement E2 as a renderer-owned color pipeline. Do not implement color grading by applying CSS filters to the viewport or by mutating imported materials as a substitute for post-processing.

## E3 implementation note — non-destructive PBR overrides

The first E3 slice adds sparse PBR overrides to scene entities for roughness, metalness, opacity, normal-map strength, AO intensity, emissive intensity, and environment-reflection intensity. Overrides are applied to existing `MeshStandardMaterial` / `MeshPhysicalMaterial` instances without replacing or modifying imported texture maps, base colors, or unrelated material fields. Original scalar values are captured in a WeakMap and restored when overrides are reset. PBR controls are entity-wide and intentionally disabled while sub-part material mode is active, because a single entity-level setting cannot safely model independent per-part material state. Existing procedural presets, custom texture upload, color selection, and UV controls remain in place. Project JSON schema v1 tolerates the new optional entity field, while complete imported asset packaging remains an E4 task.

## E3-B implementation note — advanced physical materials

The PBR editor detects `MeshPhysicalMaterial` and exposes Clearcoat, Clearcoat Roughness, Transmission, IOR, Sheen, Sheen Roughness, Iridescence, and Iridescence IOR only when the selected model contains physical materials. These controls update native Three.js physical properties on existing GLTF materials and preserve extension texture maps. Sparse values are range-validated and restore captured original values when reset. Models containing only `MeshStandardMaterial` do not show controls that would have no effect.
