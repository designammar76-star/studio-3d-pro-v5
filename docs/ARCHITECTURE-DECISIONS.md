# Architecture Decision Records (ADR) — Studio 3D Pro

- **ADR-001 — فصل المعمارية إلى 5 طبقات داخل تطبيق واحد:** اعتماد Presentation / Application / Domain / Engine / Infrastructure داخل مشروع واحد (بدون Monorepo حالياً) لتقليل التعقيد مع ضمان الاستقلال الكامل لـ Engine عن React.
- **ADR-002 — Three.js مباشر (بدون React Three Fiber) مع WebGL2:** يمنح تحكماً مباشراً في دورة الرسم، Picking، `ResourceRegistry`، و`InstancedMesh` على أجهزة Android.
- **ADR-003 — Zustand للبيانات المنطقية فقط:** يُمنع تخزين `Mesh`/`Material`/`Texture` داخل المتاجر؛ تُحفظ التحويلات والمعرّفات فقط وتُزامَن مع `SceneAdapter`.
- **ADR-004 — الإبقاء على Capacitor 6.1 خلال مراحل الترحيل الأولى:** عزل مخاطر إعادة بناء المحرك عن مخاطر ترقية المنصة، ثم تقييم الترقية لاحقاً بشكل مستقل.
- **ADR-005 — الإبقاء على `exportFBX()` كـ Adapter معزول عند النقل:** لأن Three.js لا يوفّر `FBXExporter` قياسياً مكافئاً لـ FBX 7.4 ASCII الحالي.
- **ADR-006 — تخزين محلي هجين (IndexedDB + `.s3d` ZIP):** استخدام Dexie للتخزين التشغيلي والنسخ الاحتياطي، وحاوية `.s3d` المضغوطة (`fflate`) للمشاركة والنقل دون Base64 داخل JSON.
- **ADR-007 — الإبقاء على Legacy دون تعديل:** الاحتفاظ بـ `v4.2` و`v4.5` للقراءة والمقارنة البصرية والوظيفية حتى اجتياز `FEATURE-PARITY-MATRIX.md` بالكامل.
