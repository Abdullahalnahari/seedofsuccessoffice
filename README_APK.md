# دفتري (Daftar) — Android Offline APK (PRO)

تطبيق محاسبي أوفلاين متكامل مبني باستخدام **Capacitor + Android SQLite** مع بناء آلي محمي عبر **GitHub Actions**.

## نظام الترخيص والحماية
- **نظام التفعيل:** توقيع رقمي غير متماثل **ECDSA P-256 (`GNEC1`)** مرتبط بكود الجهاز والباقة وتاريخ الانتهاء (مفتاح عام للتحقق فقط في نسخة العملاء).
- **التشفير والتأمين:** `PBKDF2-210k AES-256-GCM` للنسخ الاحتياطي المشفّر، `JS Obfuscation` أثناء البناء في CI فقط، `R8/ProGuard`، `Origin Guard`، `CSP`، وصلاحيات `RBAC` صارمة مع فصل `manage_hr` تماماً عن المالية.
- **مخرج البناء:** نسخة Release موقّعة بشهادة الإنتاج من GitHub Secrets:
  `android/app/build/outputs/apk/release/app-release.apk`

## المتغيرات المطلوبة في GitHub Secrets
- `DAFTAR_KEYSTORE_B64`
- `DAFTAR_KEYSTORE_PASSWORD`
- `DAFTAR_KEY_ALIAS`
- `DAFTAR_KEY_PASSWORD`

## الوحدات الرئيسية (`www/`)
- `offline_db.js` — قاعدة البيانات المحلية وواجهة `/api/*` والتشفير والنسخ الاحتياطي.
- `app.js` — الواجهة الرئيسية والعملاء والفواتير ونقطة البيع السريع (متعددة الفواتير).
- `daftar_inventory.js` — مركز الأصناف والمخازن والمشتريات والحركة والجرد وتقارير PDF.
- `daftar_hr.js` — وحدة الموارد البشرية الكاملة (التايم لاين، الموظفين، الرواتب، الإجازات، السلف، العُهد).
- `daftar_ui_pro.js` — إدارة النوافذ متعددة الكشوف والفواتير، القالب الموحّد A4، والخطوط المخصصة.
- `version.js` — تعريف رقم الإصدار (`version` و`code`).

## البناء والاختبار
1. فحص الصياغة محلياً:
   ```bash
   node --check www/*.js
   ```
2. رفع المشروع إلى GitHub لبناء `app-release.apk` تلقائياً عبر `.github/workflows/build-apk.yml`.
3. التحقق من توقيع الـ APK بواسطة `apksigner` في CI قبل النشر في GitHub Releases.
