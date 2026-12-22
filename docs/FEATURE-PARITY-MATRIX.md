# Feature Parity Matrix — Studio 3D Pro

| الميزة | v4.2 (الأصلي) | v4.5 (الحالي) | المحرك الجديد (Target) | نوع الاختبار المطلوب | الحالة |
|---|---|---|---|---|---|
| استيراد FBX ASCII | موجود (`L1273`) | موجود | `FBXLoader` Adapter | Round-trip + عينة مرجعية | Pending |
| استيراد FBX Binary | غير موجود | غير موجود | توثيق حدود `FBXLoader` | اختبار عينة Binary | Gap |
| استيراد GLB / GLTF | موجود (`L1303`/`L1331`) | موجود | `GLTFLoader` Adapter | Round-trip + مواد | Pending |
| استيراد OBJ / STL | موجود (`L1236`/`L1261`) | موجود | `OBJLoader` / `STLLoader` | هندسة + Normals | Pending |
| استيراد HDR (RGBE) | موجود (`L956`) | موجود | `RGBELoader` + `PMREM` | مقارنة إضاءة بصرية | Pending |
| صور خامات مخصصة | موجود (`#tex-input`) | موجود | `TextureLoader` + Registry | Tile/Fit + Dispose | Pending |
| تصدير FBX 7.4 ASCII | موجود (`L1487`) | موجود | Adapter مخصص / موثق | فتح في Blender | Pending |
| تصدير GLB / OBJ / STL | موجود (`L1802`/`L1755`/`L1782`) | موجود | Exporters قياسية | Round-trip | Pending |
| تصدير PNG | موجود (`L2127`) | موجود | `toBlob` + Native Bridge | اختبار Android فعلي | Pending |
| موازنة الألوان (6 منزلقات + 4 فلاتر) | موجود | موجود | Post-processing Shader | مقارنة بصرية | Pending |
| إضاءة HDR + 4 أنماط جاهزة | موجود (`L1912`) | موجود | Lighting System | مقارنة بصرية | Pending |
| القوام الإجرائي (13 خامة) | موجود (`L937`) | موجود | PBR Material Library | فحص بصري | Pending |
| ماء HDR متحرك + نافورة راقصة | موجود (`L2333`/`L3079`) | موجود | Custom Water Shader | حركة + اتجاه/سرعة | Pending |
| قوالب هندسية (4) | غير موجود | موجود | Geometry Factory | وحدة + بصري | Gap in v4.2 |
| قوالب شوارع (5 مع منحني 45°) | غير موجود | موجود | Modular Road / Graph | محاذاة + حواف | Gap in v4.2 |
| لوازم مدن (6) | غير موجود | موجود | Urban Asset Library | وحدة + بصري | Gap in v4.2 |
| GPU Picking (تحديد مجسم/جزء) | موجود (`L2197`) | موجود | Raycaster + InstanceID | اختبار لمس | Pending |
| Gizmos (تحريك/أبعاد) + منزلقات | موجود (`L2699`) | موجود | `TransformControls` | تفاعل + Undo | Pending |
| Undo / Redo | موجود (`L2486`) | موجود | Command History Stack | اختبارات وحدة | Pending |
| Copy / Paste / Duplicate (`Ctrl+C/V/D`) | غير موجود | موجود | Clipboard Service | اختبارات وحدة | Gap in v4.2 |
| Rotate 45°/90° + Grid Snap 0.5 + Hide | غير موجود | موجود | Editor Commands | اختبارات وحدة | Gap in v4.2 |
| وضع استكشاف بالدراجة | موجود (`L2587`) | موجود | Explore Mode Controller | اختبار لمس وكيبورد | Pending |
| حفظ المشاريع (`.s3d` + IndexedDB) | غير موجود | غير موجود | Dexie + `fflate` ZIP | استرداد بعد إغلاق | New |
