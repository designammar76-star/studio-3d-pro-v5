# Sprint 1 Implementation Plan — Foundation

**الهدف:** تأسيس البنية الجديدة (`Vite + React + TypeScript + Three.js WebGL2 + Zustand + Capacitor 6.1`) دون حذف أو تعديل `v4.2`/`v4.5` المرجعيين.
**المدة المقدرة:** 5–7 أيام عمل.

## المهام المرتبة وبوابات القبول
1. **تأسيس المشروع (S1-01..S1-04):**
   - إنشاء مجلد مشروع جديد منفصل (`studio-3d-pro-v5/`) بـ Vite + React + TypeScript Strict + ESLint/Prettier + Vitest.
   - ربط Capacitor 6.1 Android (دون ترقية Capacitor في هذه المرحلة).
2. **نواة المحرك المستقلة (S1-05..S1-09, S1-14, S1-15):**
   - `src/engine/core/Engine.ts`: تهيئة WebGL2 Renderer، Scene، Camera، Render Loop قابلة للبدء والإيقاف، Resize مع حد أقصى لـ `devicePixelRatio`، والشبكة والمحاور.
   - `src/engine/resources/ResourceRegistry.ts`: تسجيل وتحرير الموارد (`BufferGeometry`, `Material`, `Texture`, `RenderTarget`) مع Reference Counting.
   - معالجات `webglcontextlost` و`webglcontextrestored`.
3. **إدارة الحالة والربط بالواجهة (S1-10..S1-13):**
   - `src/stores/editor.store.ts` و`src/stores/scene.store.ts` (بيانات نقية فقط — لا كائنات Three.js داخل Zustand).
   - مكوّن `Viewport.tsx` عربي RTL يربط `<canvas>` بالمحرك فقط.
   - إنشاء القوالب الأساسية (`Cube`, `Sphere`, `Cylinder`, `Cone`) وتحديدها باللمس/النقر عبر `Raycaster`.
4. **الاختبارات والتحقق (S1-16..S1-17):**
   - اختبارات وحدة Vitest لدورة حياة المحرك و`ResourceRegistry` وعدم تكرار حلقات الرسم.
   - بناء وتجربة Debug APK على جهاز Android فعلي (اللمس، تدوير الشاشة، RTL، واستهلاك الذاكرة).

## بوابة الخروج من Sprint 1
- بناء ناجح (`tsc --noEmit && vite build && vitest run`).
- تشغيل مستقر في Android WebView.
- صفر استيراد لـ React داخل `src/engine/`.
- إبقاء `studio_3d_pro_v4.2_apk_project.zip` و`studio_3d_pro_v4.5_apk_project.zip` دون أي تعديل كمرجع Regression.
