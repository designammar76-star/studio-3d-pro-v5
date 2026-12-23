# Studio 3D Pro v5.8 — الحزمة الكاملة (جميع ميزات v5.6 + v5.7 + إصلاحات v5.8)

حزمة عمل متكاملة وجاهزة للرفع إلى **GitHub** أو التشغيل المحلي، مبنية وفق خطة `Studio_3D_Pro_Gemini_Handoff.md` مع تضمين وثائق التدقيق الست داخل مجلد `docs/`.

## ما تتضمنه الحزمة
- **معمارية من 5 طبقات:** `domain/`، `stores/` (Zustand بيانات نقية)، `engine/` (Three.js WebGL2 مستقل تماماً)، `application/` (Commands + Undo/Redo + Clipboard)، `ui/` (واجهة عربية RTL للهاتف أولاً).
- **مكتبة القوالب الـ 15 كاملة:** هندسة (مكعب/كرة/أسطوانة/مخروط)، شوارع معيارية (شارع مستقيم/تقاطع X/T/Y/منحني 45°)، لوازم مدن (عمود إنارة/إشارة مرور/رصيف/قمع مروري/شجرة/مبنى).
- **أدوات التحرير:** `TransformControls` (تحريك/تدوير/حجم)، `Undo/Redo` (`Ctrl+Z`/`Y`)، `Copy/Paste/Duplicate` (`Ctrl+C`/`V`/`D`)، تدوير سريع `45°/90°`، إسقاط للأرض `0`، محاذاة للشبكة `0.5`، وإخفاء/إظهار.
- **الأمان وإدارة الذاكرة:** `ResourceRegistry` بعدّاد مراجع (Reference Counting) ومعالجات `webglcontextlost`/`restored`.
- **أتمتة بناء APK:** ملف `.github/workflows/build-apk.yml` جاهز لفحص الأنواع والاختبارات وبناء `app-debug.apk` تلقائياً.

## أوامر التشغيل محلياً
```bash
npm install
npm run typecheck
npm run test
npm run build
npx cap add android
npx cap sync android
```
