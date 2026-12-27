# Daftar v2.11 — Universal A4 Print Fix

## Changes
- Disabled the embedded Bithra/Seed of Success header and footer as default print stationery.
- Changed the fallback report logo to `galaxy-logo.jpg`; disabled the legacy watermark by default.
- Migrated legacy header/footer image toggles so old embedded images are not silently re-enabled. User-uploaded custom header/footer images remain supported.
- Replaced the old Seed of Success footer text with neutral Galaxy-TEK branding when detected.
- Avoided injecting a second header/footer when the report HTML already contains `.doc-header`, `.dpe-hdr`, `<footer>`, `.doc-footer`, or `.dpe-ftr`.
- Changed default A4 margins to 10 mm on all sides; per-side settings remain adjustable in Print Studio.
- Explicitly requests Android ISO A4 media size for non-thermal PDF jobs. Thermal/receipt/barcode jobs retain the previous printer-selected media behavior.

## Validation
- `node --check` passed for `www/app.js`, `www/daftar_print_engine.js`, and `www/daftar_ui_pro.js`.
- Android native source was reviewed for API usage; a full APK build is still required to validate compilation and device PrintManager behavior.

## Important
Android may remember a previously selected paper size per print service. This release explicitly requests ISO A4 for A4 jobs; if the print service UI still overrides it, select A4 once in the Android print dialog and save that printer preference.
