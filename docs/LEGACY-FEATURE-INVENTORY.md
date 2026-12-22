# Legacy Feature Inventory — Studio 3D Pro

**نطاق التدقيق:**
- الأرشيف المرجعي الأصلي المرفوع: `studio_3d_pro_v4.2_apk_project.zip` (ملف `www/index.html` بحجم **911,659 بايت**، **3,144 سطراً**، **78 دالة**).
- النسخة المحدّثة داخل الجلسة: `studio_3d_pro_v4.5_apk_project.zip` (تضم إضافات القوالب الـ 15 وأدوات النسخ/اللصق/التكرار/التدوير/المحاذاة/الإخفاء فوق `v4.2`).

## 1. الاستيراد والعرض (Importers)
- `parseOBJ()` (L1236) — استيراد OBJ.
- `parseSTL()` (L1261) — استيراد STL (Binary & ASCII).
- `parseFBXAscii()` (L1273) — استيراد FBX ASCII فقط (لا يوجد محلل FBX Binary).
- `parseGLB()` (L1303) — استيراد GLB.
- `parseGLTF()` (L1331) — استيراد GLTF.
- `handleModelFile()` (L1377) — موجّه اختيار المحلل حسب الامتداد.
- `parseRGBE()` (L956) و`handleHDRFile()` (L983) — استيراد بيئات HDR (Radiance RGBE).
- زر `btn-upload-tex` — رفع صور خامات مخصصة (`#tex-input`).

## 2. التصدير والحفظ (Exporters & Bridge)
- `exportFBX()` (L1487) — تصدير `FBX 7.4 ASCII` مع `computeBoxUVs()` (L1416).
- `exportOBJ()` (L1755) — تصدير OBJ مع ألوان الرؤوس RGB.
- `exportSTL()` (L1782) — تصدير STL.
- `exportGLB()` (L1802) — تصدير GLB (glTF 2.0).
- `btn-shot` — التقاط لقطة شاشة PNG عبر `canvas.toBlob()` (L2127).
- `deliverFile()` (L1396) — جسر الحفظ الفعلي عبر `window.AndroidExport.saveFile(filename, base64Data, mimeType)` المعرّف في `MainActivity.java` (وليس `@capacitor/filesystem`).

## 3. الإضاءة وموازنة الألوان
- `LIGHT_PRESETS` (L1912): أربعة أنماط (استوديو، غروب، معرض، درامي).
- أشرطة التحكم: شدة الإضاءة الرئيسية والمساعدة والمحيطة واللمعان (Rim)، زاوية وارتفاع الضوء.
- بيئة HDR: تفعيل/إزالة، شدة الانعكاس (`s-hdri`)، وتدوير HDR (`s-hdrrot`).
- موازنة الألوان (`data-grade`): طبيعي، سينمائي، زاهي، أحادي + Exposure / Contrast / Saturation / Temperature / Tint / Gamma.

## 4. الخامات والقوام الإجرائي
- `buildProceduralTextures()` (L725) و`PROC_TEX` (L937): `tire`, `carbon`, `brushed`, `grass`, `tileLight`, `tileDark`, `asphalt`, `waterPool`, `waterFlow`, `marbleWhite`, `marbleBlack`, `woodOak`, `woodWalnut`.
- وضع التكرار: Tile (`btn-tmode-tile`) مقابل Fit (`btn-tmode-fit`).
- تحريك الماء والنافورة: `flowOn`, `flowSpd`, `flowDirIdx`, `syncFlowUI()` (L3079), `getDanceFactor()` (L2333).

## 5. أدوات تحرير المشهد والكاميرا
- التحديد بالنقر/اللمس (GPU Color Picking): `pickPartAt()` (L2197).
- نطاق التحويل: كامل المجسم أو جزء محدد (`setXformScope()`, L2951).
- Gizmos ثنائية الأبعاد فوق Canvas: `drawGizmoOverlay()` (L2699), `hitTestGizmo()` (L2816), `dragGizmo()` (L2833).
- التراجع والإعادة: `captureSnapshot()` (L2435), `applySnapshot()` (L2453), `pushUndo()` (L2486), `doUndo()` (L2493), `doRedo()` (L2500).
- الكاميرات الجاهزة (`CAMS`): رئيسي، جانبي، أمامي، خلفي، علوي + دوران تلقائي، شبكة، أرضية، تحريك (Pan).
- وضع استكشاف بالدراجة: `stepBikeCamera()` (L2158), `setBikeMode()` (L2587).
- مجسم شعار تجريبي مضمّن: `addDemoEmblem()` (L1213).

## 6. الإضافات المنفذة في `v4.5` (خارج أرشيف v4.2 الأصلي)
- تبويب **القوالب** (15 قالباً: مكعب/كرة/أسطوانة/مخروط، شارع مستقيم/تقاطع X/T/Y/منحني 45°، عمود إنارة/إشارة مرور/رصيف/قمع مروري/شجرة/مبنى).
- النسخ واللصق والتكرار (`Ctrl+C` / `Ctrl+V` / `Ctrl+D`).
- التدوير السريع (`↻ 45°` و`↻ 90°`)، المحاذاة للشبكة (`0.5`)، وإخفاء/إظهار المجسم.
- توسيع مدى تحريك `s-tx` و`s-tz` إلى `[-16, 16]`.
