# Legacy Architecture Audit — Studio 3D Pro

## 1. نتائج التحقق من الإصدار والبنية
- الأرشيف المرفوع هو **`v4.2`** صراحةً في `<title>` والهيدر (`ستوديو 3D v4.2`) وفي جميع المصدّرات (`Studio 3D Pro v4.2`).
- نسخة `v4.5` تم بناؤها لاحقاً داخل نفس الجلسة انطلاقاً من `v4.2`.
- كامل منطق التطبيق والعرض وبيانات النموذج التجريبي (`DEMO_MESHES` بطول 756,839 حرفاً في سطر واحد L479) مدمج داخل **`www/index.html`**.
- **عدد الملفات في الأرشيف:** 23 ملفاً فقط (ملف ويب واحد + ملفات أيقونات وأندرويد + `build-apk.yml`).

## 2. الاعتمادات الفعلية
- **داخل الويب:** صفر مكتبات خارجية (`THREE`: 0 نتائج، `BABYLON`: 0 نتائج). محرك WebGL1 يدوي بالكامل (`getContext` بدون `webgl2`).
- **في `package.json`:** `@capacitor/core ^6.1.0`, `@capacitor/android ^6.1.0`, `@capacitor/filesystem ^6.0.0`, `@capacitor/share ^6.0.0`.
- **ملاحظة حرجة:** الكود الفعلي في `www/index.html` يحتوي **0 إشارات** إلى `Capacitor`؛ أي أن `@capacitor/filesystem` و`@capacitor/share` مثبتان لكنهما غير مستخدمين فعلياً. الحفظ يتم عبر `@JavascriptInterface` يدوي اسمه `AndroidExport.saveFile` في `MainActivity.java`.

## 3. تدفق البيانات والحالة العالمية
- الحالة العالمية متناثرة في متغيرات عامة: `sceneObjects`, `activeObjIdx`, `selectedPartUid`, `nextUid`, `modelCenter`, `modelRadius`, `showFloor`, `wireframe`, `autoSpin`, `bikeMode`.
- التراجع والإعادة يعتمدان على `captureSnapshot()` / `applySnapshot()` في الذاكرة فقط.
- **التخزين الدائم:** `localStorage` = 0 نتائج، `indexedDB` = 0 نتائج (لا يوجد حفظ للمشاريع بين الجلسات).
- **العمال الخلفيون:** `Worker(` = 0 نتائج (كل التحليل والتصدير يعملان على Main Thread).

## 4. إدارة الموارد والذاكرة وAndroid
- `deleteBuffer`: نتيجة واحدة فقط في `disposeObj()` (L1168).
- `deleteTexture`: **0 نتائج** (لا يتم تحرير القوام المرفوعة عند التغيير أو الحذف).
- `webglcontextlost`: **0 نتائج** (لا توجد آلية استعادة عند فقدان سياق WebGL).
- `AndroidManifest.xml` يعلن `android:glEsVersion="0x00020000"` (OpenGL ES 2.0) كحد أدنى.
- تمرير الملفات المصدّرة يتم كسلسلة **Base64** كاملة عبر `JavascriptInterface` في الذاكرة، ما يشكّل خطر نفاد ذاكرة مع الملفات الضخمة.
- `build-apk.yml` يبني Debug APK عبر GitHub Actions (`./gradlew assembleDebug`).
