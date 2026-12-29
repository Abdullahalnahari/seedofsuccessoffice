package net.galaxynet.daftar;

import android.app.Activity;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import org.json.JSONArray;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothSocket;
import android.content.pm.PackageManager;
import java.util.Set;
import java.util.UUID;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.provider.ContactsContract;
import android.provider.MediaStore;
import android.accounts.Account;
import com.google.android.gms.auth.GoogleAuthUtil;
import com.google.android.gms.auth.api.signin.GoogleSignIn;
import com.google.android.gms.auth.api.signin.GoogleSignInAccount;
import com.google.android.gms.auth.api.signin.GoogleSignInClient;
import com.google.android.gms.auth.api.signin.GoogleSignInOptions;
import com.google.android.gms.common.api.Scope;
import org.json.JSONObject;

import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import android.util.Base64;
import java.net.URL;
import javax.net.ssl.SSLSocket;
import javax.net.ssl.SSLSocketFactory;
import android.app.KeyguardManager;
import java.security.MessageDigest;
import java.security.KeyFactory;
import java.security.PublicKey;
import java.security.Signature;
import java.security.spec.X509EncodedKeySpec;
import java.security.SecureRandom;
import javax.crypto.Cipher;
import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.PBEKeySpec;
import javax.crypto.spec.SecretKeySpec;
import org.json.JSONObject;

import java.nio.charset.StandardCharsets;

public class DaftarNativeBridge {
    private static final String DB_FILE = "daftar_db.json";
    private final Activity activity;
    private WebView activePrintWebView;
    private final DaftarSqliteStore sqliteStore;

    private static final int MAX_DB_BYTES = 64 * 1024 * 1024; // 64 MiB cap

    private boolean isTrustedOrigin() {
        try {
            if (activity instanceof MainActivity) {
                String url = ((MainActivity) activity).getCurrentWebViewUrl();
                if (url == null || url.isEmpty()) return false;
                return url.equals("https://localhost") || url.startsWith("https://localhost/");
            }
        } catch (Exception ignored) {}
        return false;
    }

    public DaftarNativeBridge(Activity activity) {
        this.activity = activity;
        this.sqliteStore = new DaftarSqliteStore(activity);
    }

    @JavascriptInterface
    public String loadDb() {
        if (!isTrustedOrigin()) return "";
        try {
            if (sqliteStore != null) {
                String fromSql = sqliteStore.loadFullJson();
                if (fromSql != null && fromSql.length() > 2) return fromSql;
            }
        } catch (Exception ignored) {}
        try {
            File f = new File(activity.getFilesDir(), DB_FILE);
            if (!f.exists()) return "";
            FileInputStream fis = new FileInputStream(f);
            ByteArrayOutputStream bos = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int n;
            while ((n = fis.read(buf)) != -1) {
                bos.write(buf, 0, n);
            }
            fis.close();
            return new String(bos.toByteArray(), StandardCharsets.UTF_8);
        } catch (Exception e) {
            return "";
        }
    }

    @JavascriptInterface
    public boolean saveDb(String json) {
        if (!isTrustedOrigin()) return false;
        if (json != null && json.length() > MAX_DB_BYTES) return false;
        if (json == null) return false;
        boolean sqlOk = false;
        try {
            if (sqliteStore != null) {
                sqlOk = sqliteStore.saveFullJson(json);
            }
        } catch (Exception ignored) {}
        try {
            File dir = activity.getFilesDir();
            File tmp = new File(dir, DB_FILE + ".tmp");
            File target = new File(dir, DB_FILE);
            FileOutputStream fos = new FileOutputStream(tmp, false);
            fos.write(json.getBytes(StandardCharsets.UTF_8));
            fos.flush();
            fos.getFD().sync();
            fos.close();
            if (target.exists()) target.delete();
            boolean jsonOk = tmp.renameTo(target);
            return sqlOk || jsonOk;
        } catch (Exception e) {
            return sqlOk;
        }
    }

    @JavascriptInterface
    public String saveBackupToDownloads(String json, String filename) {
        if (!isTrustedOrigin()) return "";
        if (json == null || json.isEmpty()) return "ERR:EMPTY";
        String safeName = (filename == null || filename.trim().isEmpty()) ? "daftar_backup.json" : filename.trim();
        byte[] bytes = json.getBytes(StandardCharsets.UTF_8);

        // Always keep a copy in internal backups dir too
        try {
            File bdir = new File(activity.getFilesDir(), "backups");
            if (!bdir.exists()) bdir.mkdirs();
            FileOutputStream bfos = new FileOutputStream(new File(bdir, safeName), false);
            bfos.write(bytes);
            bfos.flush();
            bfos.close();
        } catch (Exception ignored) {}

        // Save directly to public Downloads folder via MediaStore (Android 10+)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            try {
                ContentResolver resolver = activity.getContentResolver();
                ContentValues values = new ContentValues();
                values.put(MediaStore.Downloads.DISPLAY_NAME, safeName);
                values.put(MediaStore.Downloads.MIME_TYPE, "application/json");
                values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
                Uri uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                if (uri != null) {
                    OutputStream os = resolver.openOutputStream(uri);
                    if (os != null) {
                        os.write(bytes);
                        os.flush();
                        os.close();
                        return "OK:Download/" + safeName;
                    }
                }
            } catch (Exception e) {
                return "ERR:" + e.getMessage();
            }
        }

        // Fallback for Android 9 and below
        try {
            File dl = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
            if (!dl.exists()) dl.mkdirs();
            File out = new File(dl, safeName);
            FileOutputStream fos = new FileOutputStream(out, false);
            fos.write(bytes);
            fos.flush();
            fos.close();
            return "OK:" + out.getAbsolutePath();
        } catch (Exception e) {
            return "ERR:" + e.getMessage();
        }
    }

    @JavascriptInterface
    public void shareText(final String text, final String title) {
        if (!isTrustedOrigin()) return;
        final String safeTitle = (title == null || title.isEmpty()) ? "نسخة احتياطية — دفتري" : title;
        activity.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                try {
                    Intent sendIntent = new Intent(Intent.ACTION_SEND);
                    sendIntent.setType("text/plain");
                    sendIntent.putExtra(Intent.EXTRA_SUBJECT, safeTitle);
                    sendIntent.putExtra(Intent.EXTRA_TEXT, text == null ? "" : text);
                    activity.startActivity(Intent.createChooser(sendIntent, safeTitle));
                } catch (Exception ignored) {}
            }
        });
    }


    private void detachOldPrintWebView() {
        try {
            if (activePrintWebView != null && activePrintWebView.getParent() instanceof android.view.ViewGroup) {
                ((android.view.ViewGroup) activePrintWebView.getParent()).removeView(activePrintWebView);
            }
            if (activePrintWebView != null) {
                activePrintWebView.destroy();
                activePrintWebView = null;
            }
        } catch (Exception ignored) {}
    }

    private WebView attachOffscreenPrintView(boolean isLand) {
        detachOldPrintWebView();
        WebView wv = new WebView(activity);
        activePrintWebView = wv;
        wv.getSettings().setJavaScriptEnabled(false);
        wv.getSettings().setAllowFileAccess(true);
        wv.getSettings().setAllowContentAccess(true);
        wv.getSettings().setUseWideViewPort(false);
        wv.getSettings().setLoadWithOverviewMode(false);
        wv.getSettings().setTextZoom(100);
        wv.getSettings().setBuiltInZoomControls(false);
        wv.setAlpha(0f);
        wv.setTranslationX(-10000f);
        int w = isLand ? 1123 : 794;
        int h = isLand ? 794 : 1123;
        android.view.ViewGroup root = activity.findViewById(android.R.id.content);
        if (root != null) {
            root.addView(wv, new android.widget.FrameLayout.LayoutParams(w, h));
        }
        return wv;
    }

    @JavascriptInterface
    public void printHtmlNow(final String html, final String jobName) {
        if (!isTrustedOrigin()) return;
        final String safeHtml = (html == null) ? "" : html;
        final String safeName = (jobName == null || jobName.trim().isEmpty()) ? "SeedOfSuccess_A4" : jobName.trim();
        final boolean isLand = safeHtml.contains("A4 landscape") || safeHtml.contains("size:A4 landscape");
        activity.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                try {
                    android.widget.Toast.makeText(activity, "⏳ جاري فتح نافذة الطباعة / PDF...", android.widget.Toast.LENGTH_SHORT).show();
                    final WebView printView = attachOffscreenPrintView(isLand);
                    final boolean[] fired = new boolean[]{false};
                    final Runnable openPrint = new Runnable() {
                        @Override
                        public void run() {
                            if (fired[0]) return;
                            fired[0] = true;
                            try {
                                PrintManager pm = (PrintManager) activity.getSystemService(Context.PRINT_SERVICE);
                                if (pm == null) {
                                    android.widget.Toast.makeText(activity, "خدمة الطباعة غير متوفرة على هذا الجهاز", android.widget.Toast.LENGTH_LONG).show();
                                    return;
                                }
                                int w = isLand ? 1123 : 794;
                                int h = isLand ? 794 : 1123;
                                printView.layout(0, 0, w, h);
                                PrintAttributes attrs = new PrintAttributes.Builder()
                                    .setMediaSize(isLand ? PrintAttributes.MediaSize.ISO_A4.asLandscape() : PrintAttributes.MediaSize.ISO_A4.asPortrait())
                                    .setMinMargins(PrintAttributes.Margins.NO_MARGINS)
                                    .setColorMode(PrintAttributes.COLOR_MODE_COLOR)
                                    .build();
                                PrintDocumentAdapter adapter = printView.createPrintDocumentAdapter(safeName);
                                pm.print(safeName, adapter, attrs);
                            } catch (Exception ex) {
                                android.widget.Toast.makeText(activity, "تعذر فتح الطباعة: " + ex.getMessage(), android.widget.Toast.LENGTH_LONG).show();
                            }
                        }
                    };
                    printView.setWebViewClient(new WebViewClient() {
                        @Override
                        public void onPageFinished(WebView view, String url) {
                            view.postDelayed(openPrint, 400);
                        }
                    });
                    printView.loadDataWithBaseURL("https://localhost/", safeHtml, "text/html", "UTF-8", null);
                    // Safety fallback if onPageFinished is delayed
                    printView.postDelayed(openPrint, 1800);
                } catch (Exception ex) {
                    android.widget.Toast.makeText(activity, "خطأ في الطباعة: " + ex.getMessage(), android.widget.Toast.LENGTH_LONG).show();
                }
            }
        });
    }

    @JavascriptInterface
    public void savePdfToSeedFolder(final String html, final String fileName) {
        if (!isTrustedOrigin()) return;
        final String safeHtml = (html == null) ? "" : html;
        final String rawName = (fileName == null || fileName.trim().isEmpty())
            ? ("SeedOfSuccess_" + System.currentTimeMillis() + ".pdf")
            : fileName.trim().replaceAll("[\\/:*?\"<>|]", "_");
        final String safeFile = rawName.toLowerCase().endsWith(".pdf") ? rawName : (rawName + ".pdf");
        final boolean isLand = safeHtml.contains("A4 landscape") || safeHtml.contains("size:A4 landscape");
        activity.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                try {
                    android.widget.Toast.makeText(activity, "⏳ جاري حفظ ملف PDF في مجلد SeedOfSuccess...", android.widget.Toast.LENGTH_SHORT).show();
                    final WebView wv = attachOffscreenPrintView(isLand);
                    final boolean[] done = new boolean[]{false};
                    final Runnable renderAndSave = new Runnable() {
                        @Override
                        public void run() {
                            if (done[0]) return;
                            done[0] = true;
                            try {
                                float density = activity.getResources().getDisplayMetrics().density;
                                if (density <= 0f) density = 1f;
                                int pdfW = isLand ? 1123 : 794;
                                int pdfH = isLand ? 794 : 1123;
                                int viewW = Math.round(pdfW * density);
                                int minViewH = Math.round(pdfH * density);
                                wv.getSettings().setUseWideViewPort(true);
                                wv.getSettings().setLoadWithOverviewMode(true);
                                wv.setInitialScale(0);
                                int mw = android.view.View.MeasureSpec.makeMeasureSpec(viewW, android.view.View.MeasureSpec.EXACTLY);
                                int mh = android.view.View.MeasureSpec.makeMeasureSpec(0, android.view.View.MeasureSpec.UNSPECIFIED);
                                wv.measure(mw, mh);
                                int totalViewH = Math.max(minViewH, wv.getMeasuredHeight());
                                wv.layout(0, 0, viewW, totalViewH);

                                android.graphics.pdf.PdfDocument doc = new android.graphics.pdf.PdfDocument();
                                int pageCount = (int) Math.ceil((double) totalViewH / (double) minViewH);
                                if (pageCount < 1) pageCount = 1;
                                if (pageCount > 20) pageCount = 20;
                                if (pageCount > 1 && (totalViewH - (pageCount - 1) * minViewH) < Math.round(minViewH * 0.06f)) {
                                    pageCount--;
                                }
                                for (int p = 0; p < pageCount; p++) {
                                    android.graphics.pdf.PdfDocument.PageInfo pi =
                                        new android.graphics.pdf.PdfDocument.PageInfo.Builder(pdfW, pdfH, p + 1).create();
                                    android.graphics.pdf.PdfDocument.Page pg = doc.startPage(pi);
                                    android.graphics.Canvas c = pg.getCanvas();
                                    c.drawColor(android.graphics.Color.WHITE);
                                    c.save();
                                    c.scale(1f / density, 1f / density);
                                    c.translate(0, -p * minViewH);
                                    wv.draw(c);
                                    c.restore();
                                    doc.finishPage(pg);
                                }
                                ByteArrayOutputStream bos = new ByteArrayOutputStream();
                                doc.writeTo(bos);
                                doc.close();
                                byte[] pdfBytes = bos.toByteArray();

                                String savedPath = "Downloads/SeedOfSuccess/" + safeFile;
                                if (Build.VERSION.SDK_INT >= 29) {
                                    ContentValues cv = new ContentValues();
                                    cv.put(MediaStore.Downloads.DISPLAY_NAME, safeFile);
                                    cv.put(MediaStore.Downloads.MIME_TYPE, "application/pdf");
                                    cv.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/SeedOfSuccess");
                                    ContentResolver cr = activity.getContentResolver();
                                    Uri uri = cr.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, cv);
                                    if (uri != null) {
                                        OutputStream os = cr.openOutputStream(uri);
                                        if (os != null) { os.write(pdfBytes); os.flush(); os.close(); }
                                    } else {
                                        throw new Exception("تعذر إنشاء الملف في مجلد التنزيلات");
                                    }
                                } else {
                                    File dir = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), "SeedOfSuccess");
                                    if (!dir.exists()) dir.mkdirs();
                                    File out = new File(dir, safeFile);
                                    FileOutputStream fos = new FileOutputStream(out);
                                    fos.write(pdfBytes); fos.flush(); fos.close();
                                    savedPath = out.getAbsolutePath();
                                }
                                android.widget.Toast.makeText(activity, "✅ تم حفظ PDF بنجاح في: " + savedPath, android.widget.Toast.LENGTH_LONG).show();
                            } catch (Exception ex) {
                                android.widget.Toast.makeText(activity, "❌ تعذر حفظ PDF: " + ex.getMessage(), android.widget.Toast.LENGTH_LONG).show();
                            }
                        }
                    };
                    wv.setWebViewClient(new WebViewClient() {
                        @Override
                        public void onPageFinished(WebView view, String url) {
                            view.postDelayed(renderAndSave, 500);
                        }
                    });
                    final String vpMeta = "<meta name=\"viewport\" content=\"width=" + (isLand ? 1123 : 794) + ", initial-scale=1.0, maximum-scale=1.0, user-scalable=no\">";
                    final String htmlWithVp = safeHtml.contains("name=\"viewport\"") ? safeHtml : safeHtml.replaceFirst("(?i)<head[^>]*>", "$0" + vpMeta);
                    wv.getSettings().setUseWideViewPort(true);
                    wv.getSettings().setLoadWithOverviewMode(true);
                    wv.loadDataWithBaseURL("https://localhost/", htmlWithVp, "text/html", "UTF-8", null);
                    wv.postDelayed(renderAndSave, 2000);
                } catch (Exception ex) {
                    android.widget.Toast.makeText(activity, "❌ خطأ في حفظ PDF: " + ex.getMessage(), android.widget.Toast.LENGTH_LONG).show();
                }
            }
        });
    }

    @JavascriptInterface
    public void printHtml(final String html, final String jobName) {
        if (!isTrustedOrigin()) return;
        final String safeHtml = (html == null) ? "" : html;
        final String safeName = (jobName == null || jobName.trim().isEmpty()) ? "seed_of_success_report" : jobName.trim();
        activity.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                try {
                    final WebView printView = new WebView(activity);
                    activePrintWebView = printView;
                    printView.getSettings().setJavaScriptEnabled(false);
                    printView.getSettings().setAllowFileAccess(true);
                    printView.getSettings().setAllowContentAccess(true);
                    printView.getSettings().setUseWideViewPort(false);
                    printView.getSettings().setLoadWithOverviewMode(false);
                    printView.getSettings().setTextZoom(100);
                    printView.getSettings().setBuiltInZoomControls(false);
                    printView.setWebViewClient(new WebViewClient() {
                        private boolean started = false;
                        @Override
                        public void onPageFinished(final WebView view, String url) {
                            if (started) return;
                            started = true;
                            view.postDelayed(new Runnable() {
                                @Override
                                public void run() {
                                    try {
                                        PrintManager pm = (PrintManager) activity.getSystemService(Context.PRINT_SERVICE);
                                        if (pm != null) {
                                            boolean isLand = safeHtml.contains("A4 landscape") || safeHtml.contains("size:A4 landscape");
                                            PrintAttributes attrs = new PrintAttributes.Builder()
                                                .setMediaSize(isLand ? PrintAttributes.MediaSize.ISO_A4.asLandscape() : PrintAttributes.MediaSize.ISO_A4.asPortrait())
                                                .setMinMargins(PrintAttributes.Margins.NO_MARGINS)
                                                .setColorMode(PrintAttributes.COLOR_MODE_COLOR)
                                                .build();
                                            PrintDocumentAdapter adapter = view.createPrintDocumentAdapter(safeName);
                                            pm.print(safeName, adapter, attrs);
                                        }
                                    } catch (Exception ex) {
                                        android.widget.Toast.makeText(activity, "تعذر فتح الطباعة: " + ex.getMessage(), android.widget.Toast.LENGTH_LONG).show();
                                    }
                                }
                            }, 280);
                        }
                    });
                    printView.loadDataWithBaseURL("https://localhost/", safeHtml, "text/html", "UTF-8", null);
                } catch (Exception ex) {
                    android.widget.Toast.makeText(activity, "تعذر تجهيز المستند للطباعة: " + ex.getMessage(), android.widget.Toast.LENGTH_LONG).show();
                }
            }
        });
    }

    @JavascriptInterface
    public String sendTelegramDocument(String botToken, String chatId, String filename, String jsonContent, String caption) {
        if (!isTrustedOrigin()) return "";
        if (botToken == null || botToken.trim().isEmpty()) return "ERR:يرجى إدخال Bot Token أولاً وحفظ الإعدادات";
        if (chatId == null || chatId.trim().isEmpty()) return "ERR:يرجى إدخال Chat ID أولاً وحفظ الإعدادات";
        if (jsonContent == null || jsonContent.isEmpty()) return "ERR:النسخة الاحتياطية فارغة";

        String token = botToken.trim();
        String chat = chatId.trim();
        String safeName = (filename == null || filename.trim().isEmpty()) ? "daftar_backup.json" : filename.trim();
        String safeCaption = (caption == null) ? "" : caption.trim();
        String boundary = "----DaftarGalaxyNet" + System.currentTimeMillis();
        String lineEnd = "\r\n";

        HttpURLConnection conn = null;
        try {
            URL url = new URL("https://api.telegram.org/bot" + token + "/sendDocument");
            conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("POST");
            conn.setDoOutput(true);
            conn.setDoInput(true);
            conn.setConnectTimeout(15000);
            conn.setReadTimeout(25000);
            conn.setRequestProperty("Content-Type", "multipart/form-data; boundary=" + boundary);

            OutputStream os = conn.getOutputStream();
            StringBuilder sb = new StringBuilder();

            // chat_id
            sb.append("--").append(boundary).append(lineEnd);
            sb.append("Content-Disposition: form-data; name=\"chat_id\"").append(lineEnd).append(lineEnd);
            sb.append(chat).append(lineEnd);

            // caption
            if (!safeCaption.isEmpty()) {
                sb.append("--").append(boundary).append(lineEnd);
                sb.append("Content-Disposition: form-data; name=\"caption\"").append(lineEnd).append(lineEnd);
                sb.append(safeCaption).append(lineEnd);
            }

            // document header
            sb.append("--").append(boundary).append(lineEnd);
            sb.append("Content-Disposition: form-data; name=\"document\"; filename=\"").append(safeName).append("\"").append(lineEnd);
            sb.append("Content-Type: application/json; charset=UTF-8").append(lineEnd).append(lineEnd);

            os.write(sb.toString().getBytes(StandardCharsets.UTF_8));
            os.write(jsonContent.getBytes(StandardCharsets.UTF_8));
            os.write((lineEnd + "--" + boundary + "--" + lineEnd).getBytes(StandardCharsets.UTF_8));
            os.flush();
            os.close();

            int code = conn.getResponseCode();
            InputStream is = (code >= 200 && code < 300) ? conn.getInputStream() : conn.getErrorStream();
            String respText = "";
            if (is != null) {
                BufferedReader br = new BufferedReader(new InputStreamReader(is, StandardCharsets.UTF_8));
                StringBuilder rb = new StringBuilder();
                String line;
                while ((line = br.readLine()) != null) rb.append(line);
                br.close();
                respText = rb.toString();
            }

            if (code >= 200 && code < 300 && respText.contains("\"ok\":true")) {
                return "OK:" + safeName;
            }
            // Extract description from Telegram JSON error if present
            int idx = respText.indexOf("\"description\":\"");
            if (idx >= 0) {
                int start = idx + 15;
                int end = respText.indexOf("\"", start);
                if (end > start) {
                    return "ERR:تيليجرام رفض الطلب: " + respText.substring(start, end);
                }
            }
            return "ERR:فشل الإرسال (HTTP " + code + ")";
        } catch (Exception e) {
            return "ERR:تعذر الاتصال بتيليجرام — تأكد من الإنترنت أو VPN (" + e.getMessage() + ")";
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    @JavascriptInterface
    public String saveAutoBackupToDocuments(String json, String filename, String folderName) {
        if (!isTrustedOrigin()) return "";
        if (json == null || json.isEmpty()) return "ERR:EMPTY";
        String safeFolder = (folderName == null || folderName.trim().isEmpty()) ? "Daftar_GalaxyNet_Backups" : folderName.trim();
        String safeName = (filename == null || filename.trim().isEmpty()) ? "daftar_latest_auto.json" : filename.trim();
        byte[] bytes = json.getBytes(StandardCharsets.UTF_8);

        // Always keep internal copy and prune old auto backups (keep last 30)
        try {
            File bdir = new File(activity.getFilesDir(), "auto_backups");
            if (!bdir.exists()) bdir.mkdirs();
            FileOutputStream bfos = new FileOutputStream(new File(bdir, safeName), false);
            bfos.write(bytes);
            bfos.flush();
            bfos.close();
            File[] files = bdir.listFiles();
            if (files != null && files.length > 30) {
                java.util.Arrays.sort(files, new java.util.Comparator<File>() {
                    @Override
                    public int compare(File a, File b) {
                        return Long.compare(a.lastModified(), b.lastModified());
                    }
                });
                for (int i = 0; i < files.length - 30; i++) {
                    if (!files[i].getName().equals("daftar_latest_auto.json")) {
                        files[i].delete();
                    }
                }
            }
        } catch (Exception ignored) {}

        // Save into Documents/<safeFolder>/ via MediaStore (Android 10+)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            try {
                ContentResolver resolver = activity.getContentResolver();
                String relPath = Environment.DIRECTORY_DOCUMENTS + "/" + safeFolder + "/";
                Uri collection = MediaStore.Files.getContentUri("external");
                // Remove existing file with same name in that folder so it updates cleanly in place
                try {
                    String sel = MediaStore.MediaColumns.DISPLAY_NAME + "=? AND " + MediaStore.MediaColumns.RELATIVE_PATH + "=?";
                    resolver.delete(collection, sel, new String[]{safeName, relPath});
                } catch (Exception ignored) {}

                ContentValues values = new ContentValues();
                values.put(MediaStore.MediaColumns.DISPLAY_NAME, safeName);
                values.put(MediaStore.MediaColumns.MIME_TYPE, "application/json");
                values.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOCUMENTS + "/" + safeFolder);
                Uri uri = resolver.insert(collection, values);
                if (uri != null) {
                    OutputStream os = resolver.openOutputStream(uri);
                    if (os != null) {
                        os.write(bytes);
                        os.flush();
                        os.close();
                        return "OK:Documents/" + safeFolder + "/" + safeName;
                    }
                }
            } catch (Exception e) {
                return "ERR:" + e.getMessage();
            }
        }

        // Fallback for Android 9 and below
        try {
            File docs = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOCUMENTS), safeFolder);
            if (!docs.exists()) docs.mkdirs();
            File out = new File(docs, safeName);
            FileOutputStream fos = new FileOutputStream(out, false);
            fos.write(bytes);
            fos.flush();
            fos.close();
            return "OK:Documents/" + safeFolder + "/" + safeName;
        } catch (Exception e) {
            return "ERR:" + e.getMessage();
        }
    }

    @JavascriptInterface
    public String detectTelegramChatId(String botToken) {
        if (!isTrustedOrigin()) return "";
        if (botToken == null || botToken.trim().isEmpty()) return "ERR:أدخل Bot Token أولاً";
        String token = botToken.trim();
        HttpURLConnection conn = null;
        try {
            URL url = new URL("https://api.telegram.org/bot" + token + "/getUpdates");
            conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("GET");
            conn.setConnectTimeout(15000);
            conn.setReadTimeout(20000);
            int code = conn.getResponseCode();
            InputStream is = (code >= 200 && code < 300) ? conn.getInputStream() : conn.getErrorStream();
            String respText = "";
            if (is != null) {
                BufferedReader br = new BufferedReader(new InputStreamReader(is, StandardCharsets.UTF_8));
                StringBuilder rb = new StringBuilder();
                String line;
                while ((line = br.readLine()) != null) rb.append(line);
                br.close();
                respText = rb.toString();
            }
            if (code >= 200 && code < 300 && respText.contains("\"ok\":true")) {
                // Find the LAST "chat":{"id":<number>
                String marker = "\"chat\":{\"id\":";
                int idx = respText.lastIndexOf(marker);
                if (idx >= 0) {
                    int start = idx + marker.length();
                    int end = start;
                    while (end < respText.length() && (Character.isDigit(respText.charAt(end)) || respText.charAt(end) == '-')) {
                        end++;
                    }
                    String cid = respText.substring(start, end).trim();
                    if (!cid.isEmpty()) return "OK:" + cid;
                }
                return "ERR:افتح البوت في تيليجرام واضغط Start ثم أرسل له كلمة (مرحبا)، ثم اضغط الزر مرة أخرى";
            }
            return "ERR:تعذر التحقق من التوكن (HTTP " + code + ")";
        } catch (Exception e) {
            return "ERR:تعذر الاتصال بتيليجرام — تأكد من الإنترنت";
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    @JavascriptInterface
    public void exitApp() {
        if (!isTrustedOrigin()) return;
        activity.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                try {
                    activity.finishAffinity();
                } catch (Exception e) {
                    activity.finish();
                }
            }
        });
    }

    private String smtpReadReply(BufferedReader br) throws Exception {
        StringBuilder sb = new StringBuilder();
        String line;
        while ((line = br.readLine()) != null) {
            sb.append(line).append("\n");
            if (line.length() >= 4 && line.charAt(3) == ' ') break;
            if (line.length() == 3) break;
        }
        return sb.toString();
    }

    private void smtpWriteLine(OutputStream os, String line) throws Exception {
        os.write((line + "\r\n").getBytes(StandardCharsets.UTF_8));
        os.flush();
    }

    @JavascriptInterface
    public String sendEmailBackup(String host, int port, String user, String pass, String toEmail, String subject, String bodyText, String filename, String jsonContent) {
        if (!isTrustedOrigin()) return "";
        String h = (host == null || host.trim().isEmpty()) ? "smtp.gmail.com" : host.trim();
        int p = (port <= 0) ? 465 : port;
        String u = (user == null) ? "" : user.trim();
        String pw = (pass == null) ? "" : pass.replace(" ", "").trim();
        String to = (toEmail == null || toEmail.trim().isEmpty()) ? u : toEmail.trim();
        if (u.isEmpty() || pw.isEmpty() || to.isEmpty()) {
            return "ERR:يرجى إدخال بريد الإرسال (SMTP User) وكلمة مرور التطبيق (App Password) والبريد المستلم أولاً";
        }
        String safeName = (filename == null || filename.trim().isEmpty()) ? "daftar_backup.json" : filename.trim();
        String boundary = "----DaftarBackupMIME" + System.currentTimeMillis();
        SSLSocket socket = null;
        try {
            SSLSocketFactory factory = (SSLSocketFactory) SSLSocketFactory.getDefault();
            socket = (SSLSocket) factory.createSocket(h, p);
            socket.setSoTimeout(25000);
            BufferedReader br = new BufferedReader(new InputStreamReader(socket.getInputStream(), StandardCharsets.UTF_8));
            OutputStream os = socket.getOutputStream();

            String r = smtpReadReply(br);
            if (!r.startsWith("220")) return "ERR:فشل الاتصال بخادم SMTP: " + r.trim();

            smtpWriteLine(os, "EHLO daftar.galaxynet");
            r = smtpReadReply(br);
            if (!r.startsWith("250")) return "ERR:رفض الخادم EHLO: " + r.trim();

            smtpWriteLine(os, "AUTH LOGIN");
            r = smtpReadReply(br);
            if (!r.startsWith("334")) return "ERR:رفض الخادم تسجيل الدخول: " + r.trim();

            smtpWriteLine(os, Base64.encodeToString(u.getBytes(StandardCharsets.UTF_8), Base64.NO_WRAP));
            r = smtpReadReply(br);
            if (!r.startsWith("334")) return "ERR:اسم المستخدم غير مقبول";

            smtpWriteLine(os, Base64.encodeToString(pw.getBytes(StandardCharsets.UTF_8), Base64.NO_WRAP));
            r = smtpReadReply(br);
            if (!r.startsWith("235")) return "ERR:فشل تسجيل الدخول — تأكد من استخدام App Password (16 حرفاً) وليس كلمة مرور Gmail العادية";

            smtpWriteLine(os, "MAIL FROM:<" + u + ">");
            r = smtpReadReply(br);
            if (!r.startsWith("250")) return "ERR:رفض المرسل: " + r.trim();

            smtpWriteLine(os, "RCPT TO:<" + to + ">");
            r = smtpReadReply(br);
            if (!r.startsWith("250") && !r.startsWith("251")) return "ERR:رفض البريد المستلم: " + r.trim();

            smtpWriteLine(os, "DATA");
            r = smtpReadReply(br);
            if (!r.startsWith("354")) return "ERR:تعذر بدء إرسال الرسالة";

            String encSubject = "=?UTF-8?B?" + Base64.encodeToString((subject == null ? "نسخة احتياطية - دفتري" : subject).getBytes(StandardCharsets.UTF_8), Base64.NO_WRAP) + "?=";
            String b64Body = Base64.encodeToString((bodyText == null ? "" : bodyText).getBytes(StandardCharsets.UTF_8), Base64.DEFAULT);
            String b64Attach = Base64.encodeToString((jsonContent == null ? "{}" : jsonContent).getBytes(StandardCharsets.UTF_8), Base64.DEFAULT);

            StringBuilder mime = new StringBuilder();
            mime.append("From: ").append(u).append("\r\n");
            mime.append("To: ").append(to).append("\r\n");
            mime.append("Subject: ").append(encSubject).append("\r\n");
            mime.append("MIME-Version: 1.0\r\n");
            mime.append("Content-Type: multipart/mixed; boundary=\"").append(boundary).append("\"\r\n\r\n");

            mime.append("--").append(boundary).append("\r\n");
            mime.append("Content-Type: text/plain; charset=UTF-8\r\n");
            mime.append("Content-Transfer-Encoding: base64\r\n\r\n");
            mime.append(b64Body).append("\r\n");

            mime.append("--").append(boundary).append("\r\n");
            mime.append("Content-Type: application/json; name=\"").append(safeName).append("\"\r\n");
            mime.append("Content-Disposition: attachment; filename=\"").append(safeName).append("\"\r\n");
            mime.append("Content-Transfer-Encoding: base64\r\n\r\n");
            mime.append(b64Attach).append("\r\n");

            mime.append("--").append(boundary).append("--\r\n.\r\n");
            os.write(mime.toString().getBytes(StandardCharsets.UTF_8));
            os.flush();

            r = smtpReadReply(br);
            smtpWriteLine(os, "QUIT");
            if (!r.startsWith("250")) return "ERR:فشل قبول الرسالة: " + r.trim();
            return "OK:" + safeName;
        } catch (Exception e) {
            return "ERR:تعذر إرسال الإيميل (" + e.getMessage() + ") — تأكد من الإنترنت والمنفذ 465";
        } finally {
            try { if (socket != null) socket.close(); } catch (Exception ignored) {}
        }
    }

    @JavascriptInterface
    public String sha256Hex(String input) {
        if (!isTrustedOrigin()) return "";
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] hash = md.digest((input == null ? "" : input).getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder();
            for (byte b : hash) sb.append(String.format("%02x", b));
            return sb.toString();
        } catch (Exception e) {
            return "";
        }
    }

    @JavascriptInterface
    public String encryptBackupJson(String plainJson, String password) {
        if (!isTrustedOrigin()) return "";
        if (plainJson == null || plainJson.isEmpty()) return "ERR:البيانات فارغة";
        if (password == null || password.trim().isEmpty()) return plainJson;
        try {
            byte[] salt = new byte[16];
            byte[] iv = new byte[12];
            SecureRandom sr = new SecureRandom();
            sr.nextBytes(salt);
            sr.nextBytes(iv);

            PBEKeySpec spec = new PBEKeySpec(password.trim().toCharArray(), salt, 210000, 256);
            SecretKeyFactory skf = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256");
            byte[] keyBytes = skf.generateSecret(spec).getEncoded();
            SecretKeySpec key = new SecretKeySpec(keyBytes, "AES");

            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.ENCRYPT_MODE, key, new GCMParameterSpec(128, iv));
            byte[] enc = cipher.doFinal(plainJson.getBytes(StandardCharsets.UTF_8));

            JSONObject out = new JSONObject();
            out.put("daftar_encrypted", true);
            out.put("alg", "AES-256-GCM");
            out.put("iter", 210000);
            out.put("salt", Base64.encodeToString(salt, Base64.NO_WRAP));
            out.put("iv", Base64.encodeToString(iv, Base64.NO_WRAP));
            out.put("data", Base64.encodeToString(enc, Base64.NO_WRAP));
            return out.toString(2);
        } catch (Exception e) {
            return "ERR:فشل التشفير: " + e.getMessage();
        }
    }

    @JavascriptInterface
    public String decryptBackupJson(String wrapperJson, String password) {
        if (!isTrustedOrigin()) return "";
        if (wrapperJson == null || wrapperJson.isEmpty()) return "ERR:الملف فارغ";
        if (password == null || password.trim().isEmpty()) return "ERR:يرجى إدخال رمز فك التشفير";
        try {
            JSONObject obj = new JSONObject(wrapperJson);
            if (!obj.optBoolean("daftar_encrypted", false)) return wrapperJson;
            int iter = obj.optInt("iter", 10000);
            byte[] salt = Base64.decode(obj.getString("salt"), Base64.NO_WRAP);
            byte[] iv = Base64.decode(obj.getString("iv"), Base64.NO_WRAP);
            byte[] enc = Base64.decode(obj.getString("data"), Base64.NO_WRAP);

            PBEKeySpec spec = new PBEKeySpec(password.trim().toCharArray(), salt, iter, 256);
            SecretKeyFactory skf = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256");
            byte[] keyBytes = skf.generateSecret(spec).getEncoded();
            SecretKeySpec key = new SecretKeySpec(keyBytes, "AES");

            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, key, new GCMParameterSpec(128, iv));
            byte[] dec = cipher.doFinal(enc);
            return new String(dec, StandardCharsets.UTF_8);
        } catch (Exception e) {
            return "ERR:رمز فك التشفير غير صحيح أو الملف تالف";
        }
    }

    @JavascriptInterface
    public boolean isDeviceLockSecure() {
        if (!isTrustedOrigin()) return false;
        try {
            KeyguardManager km = (KeyguardManager) activity.getSystemService(Context.KEYGUARD_SERVICE);
            return km != null && km.isDeviceSecure();
        } catch (Exception e) {
            return false;
        }
    }

    @JavascriptInterface
    public void promptDeviceCredential(final String title, final String desc) {
        if (!isTrustedOrigin()) return;
        activity.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                try {
                    KeyguardManager km = (KeyguardManager) activity.getSystemService(Context.KEYGUARD_SERVICE);
                    if (km != null && km.isDeviceSecure()) {
                        Intent intent = km.createConfirmDeviceCredentialIntent(
                            (title == null || title.isEmpty()) ? "قفل تطبيق دفتري" : title,
                            (desc == null || desc.isEmpty()) ? "تحقق بالبصمة أو قفل الهاتف للدخول" : desc
                        );
                        if (intent != null) {
                            activity.startActivityForResult(intent, 7833);
                            return;
                        }
                    }
                    notifyLockResult(false, "لا يوجد قفل بصمة/شاشة مفعّل على الهاتف — استخدم رمز PIN");
                } catch (Exception e) {
                    notifyLockResult(false, "تعذر فتح قفل البصمة — استخدم رمز PIN");
                }
            }
        });
    }

    private void notifyLockResult(final boolean ok, final String msg) {
        activity.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                try {
                    WebView wv = activity.findViewById(android.R.id.content).findViewWithTag("daftar_wv");
                    if (wv == null) {
                        // Broadcast to Capacitor WebView via MainActivity helper if present
                        if (activity instanceof MainActivity) {
                            ((MainActivity) activity).dispatchBiometricResult(ok, msg);
                        }
                    }
                } catch (Exception ignored) {}
            }
        });
    }

    @JavascriptInterface
    public String sendTelegramMessage(String botToken, String chatId, String text) {
        if (!isTrustedOrigin()) return "";
        if (botToken == null || botToken.trim().isEmpty()) return "ERR:أدخل Bot Token أولاً";
        if (chatId == null || chatId.trim().isEmpty()) return "ERR:أدخل Chat ID أولاً";
        if (text == null || text.trim().isEmpty()) return "ERR:النص فارغ";
        HttpURLConnection conn = null;
        try {
            URL url = new URL("https://api.telegram.org/bot" + botToken.trim() + "/sendMessage");
            conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("POST");
            conn.setDoOutput(true);
            conn.setConnectTimeout(15000);
            conn.setReadTimeout(20000);
            conn.setRequestProperty("Content-Type", "application/json; charset=UTF-8");

            JSONObject body = new JSONObject();
            body.put("chat_id", chatId.trim());
            body.put("text", text);
            OutputStream os = conn.getOutputStream();
            os.write(body.toString().getBytes(StandardCharsets.UTF_8));
            os.flush();
            os.close();

            int code = conn.getResponseCode();
            InputStream is = (code >= 200 && code < 300) ? conn.getInputStream() : conn.getErrorStream();
            String respText = "";
            if (is != null) {
                BufferedReader br = new BufferedReader(new InputStreamReader(is, StandardCharsets.UTF_8));
                StringBuilder rb = new StringBuilder();
                String line;
                while ((line = br.readLine()) != null) rb.append(line);
                br.close();
                respText = rb.toString();
            }
            if (code >= 200 && code < 300 && respText.contains("\"ok\":true")) {
                return "OK:SENT";
            }
            return "ERR:رفض تيليجرام الإرسال (HTTP " + code + ")";
        } catch (Exception e) {
            return "ERR:تعذر الاتصال بتيليجرام — تأكد من الإنترنت";
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    @JavascriptInterface
    public String saveHtmlToDownloads(String html, String filename) {
        if (!isTrustedOrigin()) return "";
        if (html == null || html.isEmpty()) return "ERR:EMPTY";
        String safeName = (filename == null || filename.trim().isEmpty()) ? "daftar_document.html" : filename.trim();
        byte[] bytes = html.getBytes(StandardCharsets.UTF_8);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            try {
                ContentResolver resolver = activity.getContentResolver();
                ContentValues values = new ContentValues();
                values.put(MediaStore.Downloads.DISPLAY_NAME, safeName);
                values.put(MediaStore.Downloads.MIME_TYPE, "text/html");
                values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
                Uri uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                if (uri != null) {
                    OutputStream os = resolver.openOutputStream(uri);
                    if (os != null) {
                        os.write(bytes);
                        os.flush();
                        os.close();
                        return "OK:Download/" + safeName;
                    }
                }
            } catch (Exception e) {
                return "ERR:" + e.getMessage();
            }
        }
        try {
            File dl = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
            if (!dl.exists()) dl.mkdirs();
            File out = new File(dl, safeName);
            FileOutputStream fos = new FileOutputStream(out, false);
            fos.write(bytes);
            fos.flush();
            fos.close();
            return "OK:" + out.getAbsolutePath();
        } catch (Exception e) {
            return "ERR:" + e.getMessage();
        }
    }

    @JavascriptInterface
    public String getAppVersionName() {
        if (!isTrustedOrigin()) return "";
        try {
            return activity.getPackageManager().getPackageInfo(activity.getPackageName(), 0).versionName;
        } catch (Exception e) {
            return "1.0";
        }
    }



    private WebView findWebView(android.view.View v) {
        if (v == null) return null;
        if (v instanceof WebView) return (WebView) v;
        if (v instanceof android.view.ViewGroup) {
            android.view.ViewGroup vg = (android.view.ViewGroup) v;
            for (int i = 0; i < vg.getChildCount(); i++) {
                WebView found = findWebView(vg.getChildAt(i));
                if (found != null) return found;
            }
        }
        return null;
    }

    @JavascriptInterface
    public void checkGitHubReleaseAsync(final String ownerRepo) {
        if (!isTrustedOrigin()) return;
        new Thread(new Runnable() {
            @Override
            public void run() {
                final String result = checkGitHubRelease(ownerRepo);
                activity.runOnUiThread(new Runnable() {
                    @Override
                    public void run() {
                        try {
                            String jsArg = JSONObject.quote(result != null ? result : "");
                            WebView wv = findWebView(activity.getWindow().getDecorView());
                            if (wv != null) {
                                wv.evaluateJavascript("window.onUpdateCheckResult && window.onUpdateCheckResult(" + jsArg + ");", null);
                            }
                        } catch (Exception ignored) {}
                    }
                });
            }
        }).start();
    }

    @JavascriptInterface
    public String checkGitHubRelease(String ownerRepo) {
        if (!isTrustedOrigin()) return "";
        String repo = (ownerRepo == null || ownerRepo.trim().isEmpty()) ? "Abdullahalnahari/daftar-app" : ownerRepo.trim();
        // 1. Primary: fast raw version.json (no GitHub API rate limit)
        HttpURLConnection rawConn = null;
        try {
            URL rawUrl = new URL("https://raw.githubusercontent.com/" + repo + "/main/version.json");
            rawConn = (HttpURLConnection) rawUrl.openConnection();
            rawConn.setRequestMethod("GET");
            rawConn.setRequestProperty("User-Agent", "Daftar-GalaxyNet-App");
            rawConn.setConnectTimeout(5000);
            rawConn.setReadTimeout(6000);
            if (rawConn.getResponseCode() == 200) {
                BufferedReader br = new BufferedReader(new InputStreamReader(rawConn.getInputStream(), StandardCharsets.UTF_8));
                StringBuilder rb = new StringBuilder();
                String line;
                while ((line = br.readLine()) != null) rb.append(line);
                br.close();
                JSONObject v = new JSONObject(rb.toString());
                String ver = v.optString("version", "").trim();
                if (!ver.isEmpty()) {
                    JSONObject out = new JSONObject();
                    out.put("ok", true);
                    out.put("source", "version.json");
                    out.put("tag", ver.startsWith("v") ? ver : "v" + ver);
                    out.put("name", "تحديث دفتري " + (ver.startsWith("v") ? ver : "v" + ver));
                    out.put("url", v.optString("download_url", "https://github.com/" + repo + "/releases/latest"));
                    out.put("body", v.optString("notes", ""));
                    out.put("current", getAppVersionName());
                    return out.toString();
                }
            }
        } catch (Exception ignored) {
            // Fall through to GitHub Releases API
        } finally {
            if (rawConn != null) rawConn.disconnect();
        }
        // 2. Fallback: GitHub Releases latest API
        HttpURLConnection conn = null;
        try {
            URL url = new URL("https://api.github.com/repos/" + repo + "/releases/latest");
            conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("GET");
            conn.setRequestProperty("Accept", "application/vnd.github+json");
            conn.setRequestProperty("User-Agent", "Daftar-GalaxyNet-App");
            conn.setConnectTimeout(5000);
            conn.setReadTimeout(6000);
            int code = conn.getResponseCode();
            if (code < 200 || code >= 300) {
                return "ERR:تعذر فحص التحديثات (HTTP " + code + ")";
            }
            BufferedReader br = new BufferedReader(new InputStreamReader(conn.getInputStream(), StandardCharsets.UTF_8));
            StringBuilder rb = new StringBuilder();
            String line;
            while ((line = br.readLine()) != null) rb.append(line);
            br.close();
            JSONObject obj = new JSONObject(rb.toString());
            JSONObject out = new JSONObject();
            out.put("ok", true);
            out.put("source", "github_api");
            out.put("tag", obj.optString("tag_name", ""));
            out.put("name", obj.optString("name", ""));
            out.put("url", obj.optString("html_url", "https://github.com/" + repo + "/releases/latest"));
            out.put("body", obj.optString("body", ""));
            out.put("current", getAppVersionName());
            return out.toString();
        } catch (Exception e) {
            return "ERR:تعذر الاتصال بـ GitHub — تأكد من الإنترنت";
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    private static final UUID SPP_UUID = UUID.fromString("00001101-0000-1000-8000-00805F9B34FB");

    private boolean hasBluetoothConnectPermission() {
        if (Build.VERSION.SDK_INT >= 31) {
            return activity.checkSelfPermission("android.permission.BLUETOOTH_CONNECT") == PackageManager.PERMISSION_GRANTED;
        }
        return true;
    }

    @JavascriptInterface
    public String listBluetoothPrinters() {
        if (!isTrustedOrigin()) return "";
        JSONObject out = new JSONObject();
        try {
            if (!hasBluetoothConnectPermission()) {
                activity.runOnUiThread(() -> {
                    if (Build.VERSION.SDK_INT >= 31) {
                        activity.requestPermissions(new String[]{"android.permission.BLUETOOTH_CONNECT"}, 7834);
                    }
                });
                out.put("ok", false);
                out.put("need_permission", true);
                out.put("error", "يرجى السماح بصلاحية البلوتوث (الأجهزة القريبة) ثم أعد المحاولة");
                return out.toString();
            }
            BluetoothAdapter adapter = BluetoothAdapter.getDefaultAdapter();
            if (adapter == null) {
                out.put("ok", false);
                out.put("error", "الجهاز لا يدعم البلوتوث");
                return out.toString();
            }
            if (!adapter.isEnabled()) {
                out.put("ok", false);
                out.put("error", "البلوتوث مغلق — فعّله أولاً واقترن بالطابعة");
                return out.toString();
            }
            Set<BluetoothDevice> paired = adapter.getBondedDevices();
            org.json.JSONArray arr = new org.json.JSONArray();
            if (paired != null) {
                for (BluetoothDevice d : paired) {
                    JSONObject item = new JSONObject();
                    item.put("name", d.getName() != null ? d.getName() : "طابعة بلوتوث");
                    item.put("address", d.getAddress() != null ? d.getAddress() : "");
                    arr.put(item);
                }
            }
            out.put("ok", true);
            out.put("printers", arr);
            return out.toString();
        } catch (Exception e) {
            try {
                out.put("ok", false);
                out.put("error", "تعذر جلب الطابعات: " + (e.getMessage() != null ? e.getMessage() : "خطأ غير معروف"));
            } catch (Exception ignored) {}
            return out.toString();
        }
    }

    @JavascriptInterface
    public String printEscPosReceipt(String macAddress, String base64Bytes) {
        if (!isTrustedOrigin()) return "";
        JSONObject out = new JSONObject();
        BluetoothSocket socket = null;
        try {
            if (!hasBluetoothConnectPermission()) {
                activity.runOnUiThread(() -> {
                    if (Build.VERSION.SDK_INT >= 31) {
                        activity.requestPermissions(new String[]{"android.permission.BLUETOOTH_CONNECT"}, 7834);
                    }
                });
                out.put("ok", false);
                out.put("error", "يرجى السماح بصلاحية البلوتوث ثم أعد المحاولة");
                return out.toString();
            }
            if (macAddress == null || macAddress.trim().isEmpty()) {
                out.put("ok", false);
                out.put("error", "لم يتم اختيار طابعة بلوتوث");
                return out.toString();
            }
            BluetoothAdapter adapter = BluetoothAdapter.getDefaultAdapter();
            if (adapter == null || !adapter.isEnabled()) {
                out.put("ok", false);
                out.put("error", "البلوتوث مغلق أو غير متاح");
                return out.toString();
            }
            byte[] data = Base64.decode(base64Bytes, Base64.DEFAULT);
            BluetoothDevice device = adapter.getRemoteDevice(macAddress.trim());
            adapter.cancelDiscovery();
            socket = device.createRfcommSocketToServiceRecord(SPP_UUID);
            socket.connect();
            OutputStream os = socket.getOutputStream();
            int chunk = 512;
            for (int off = 0; off < data.length; off += chunk) {
                int len = Math.min(chunk, data.length - off);
                os.write(data, off, len);
                os.flush();
                Thread.sleep(25);
            }
            Thread.sleep(150);
            out.put("ok", true);
            return out.toString();
        } catch (Exception e) {
            try {
                out.put("ok", false);
                out.put("error", "تعذر الاتصال بالطابعة: " + (e.getMessage() != null ? e.getMessage() : "تأكد أن الطابعة تعمل ومقترنة"));
            } catch (Exception ignored) {}
            return out.toString();
        } finally {
            try { if (socket != null) socket.close(); } catch (Exception ignored) {}
        }
    }

    // Public Key ONLY (ECDSA P-256 SPKI) — Private key lives exclusively in Galaxy Keygen
    private static final String GN_LICENSE_PUBKEY_B64 = "MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEno/hiQfDMOyUBVtxl95HFLQikUCB3JsZCj9S+gvULBod3jVpOeb1elsdJgx/Ktc7UrzTziM9s8eXh7FDbj1lmg==";

    @JavascriptInterface
    public boolean verifyEcdsaLicense(String payloadB64Url, String sigB64Url) {
        if (!isTrustedOrigin()) return false;
        try {
            if (payloadB64Url == null || sigB64Url == null) return false;
            byte[] pubBytes = Base64.decode(GN_LICENSE_PUBKEY_B64, Base64.DEFAULT);
            KeyFactory kf = KeyFactory.getInstance("EC");
            PublicKey pubKey = kf.generatePublic(new X509EncodedKeySpec(pubBytes));
            byte[] sigBytes = Base64.decode(sigB64Url, Base64.URL_SAFE | Base64.NO_WRAP | Base64.NO_PADDING);
            Signature sig = Signature.getInstance("SHA256withECDSA");
            sig.initVerify(pubKey);
            sig.update(payloadB64Url.getBytes(StandardCharsets.US_ASCII));
            return sig.verify(sigBytes);
        } catch (Exception e) {
            return false;
        }
    }

    @JavascriptInterface
    public String exportSqliteDbToDownloads(String dbJsonStr, String filename) {
        if (!isTrustedOrigin()) return "";
        File tmpFile = null;
        SQLiteDatabase sq = null;
        try {
            JSONObject root = new JSONObject(dbJsonStr);
            String safeName = (filename == null || filename.trim().isEmpty()) ? "daftar_backup.db" : filename.trim();
            if (!safeName.endsWith(".db")) safeName += ".db";
            tmpFile = new File(activity.getCacheDir(), safeName);
            if (tmpFile.exists()) tmpFile.delete();
            sq = SQLiteDatabase.openOrCreateDatabase(tmpFile, null);
            sq.beginTransaction();
            // Create settings key/value table
            sq.execSQL("CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT)");
            JSONObject st = root.optJSONObject("settings");
            if (st != null) {
                java.util.Iterator<String> keys = st.keys();
                while (keys.hasNext()) {
                    String k = keys.next();
                    if ("license_key".equals(k) || "backup_pin".equals(k) || "app_lock_pin_hash".equals(k)) continue;
                    sq.execSQL("INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)", new Object[]{k, String.valueOf(st.opt(k))});
                }
            }
            // Store each array table cleanly with dynamic TEXT/REAL columns + raw JSON backup row
            String[] tables = new String[]{"currencies","parties","transactions","products","invoices","invoice_items","expenses","installments","network_cards","network_card_logs","quotations","supplier_bills","warehouses","warehouse_transfers","distributors","distributor_ops"};
            for (String tbl : tables) {
                JSONArray arr = root.optJSONArray(tbl);
                sq.execSQL("CREATE TABLE IF NOT EXISTS " + tbl + " (id INTEGER PRIMARY KEY, data_json TEXT)");
                if (arr != null) {
                    for (int i = 0; i < arr.length(); i++) {
                        JSONObject row = arr.optJSONObject(i);
                        if (row == null) continue;
                        int id = row.optInt("id", i + 1);
                        sq.execSQL("INSERT OR REPLACE INTO " + tbl + " (id, data_json) VALUES (?, ?)", new Object[]{id, row.toString()});
                    }
                }
            }
            // Also create flat human-readable views for parties/products/transactions/invoices if needed
            sq.setTransactionSuccessful();
            sq.endTransaction();
            sq.close();
            sq = null;

            byte[] bytes;
            FileInputStream fis = new FileInputStream(tmpFile);
            ByteArrayOutputStream bos = new ByteArrayOutputStream();
            byte[] buf = new byte[4096];
            int n;
            while ((n = fis.read(buf)) != -1) bos.write(buf, 0, n);
            fis.close();
            bytes = bos.toByteArray();

            if (Build.VERSION.SDK_INT >= 29) {
                ContentValues cv = new ContentValues();
                cv.put(MediaStore.Downloads.DISPLAY_NAME, safeName);
                cv.put(MediaStore.Downloads.MIME_TYPE, "application/octet-stream");
                cv.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
                ContentResolver cr = activity.getContentResolver();
                Uri uri = cr.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, cv);
                if (uri != null) {
                    OutputStream os = cr.openOutputStream(uri);
                    if (os != null) { os.write(bytes); os.close(); }
                }
            } else {
                File dl = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
                if (!dl.exists()) dl.mkdirs();
                FileOutputStream fos = new FileOutputStream(new File(dl, safeName));
                fos.write(bytes);
                fos.close();
            }
            return "OK:" + safeName;
        } catch (Exception e) {
            return "ERR:" + (e.getMessage() != null ? e.getMessage() : "تعذر حفظ ملف قاعدة البيانات");
        } finally {
            try { if (sq != null) sq.close(); } catch (Exception ignored) {}
            try { if (tmpFile != null && tmpFile.exists()) tmpFile.delete(); } catch (Exception ignored) {}
        }
    }

    @JavascriptInterface
    public String importSqliteDbFromBase64(String b64) {
        if (!isTrustedOrigin()) return "";
        File tmpFile = null;
        SQLiteDatabase sq = null;
        try {
            byte[] raw = Base64.decode(b64, Base64.DEFAULT);
            tmpFile = new File(activity.getCacheDir(), "import_tmp_" + System.currentTimeMillis() + ".db");
            FileOutputStream fos = new FileOutputStream(tmpFile);
            fos.write(raw);
            fos.close();

            sq = SQLiteDatabase.openDatabase(tmpFile.getAbsolutePath(), null, SQLiteDatabase.OPEN_READONLY);
            JSONObject out = new JSONObject();
            String[] tables = new String[]{"currencies","parties","transactions","products","invoices","invoice_items","expenses","installments","network_cards","network_card_logs","quotations","supplier_bills","warehouses","warehouse_transfers","distributors","distributor_ops"};
            for (String tbl : tables) {
                Cursor chk = sq.rawQuery("SELECT name FROM sqlite_master WHERE type='table' AND name=?", new String[]{tbl});
                boolean exists = chk.moveToFirst();
                chk.close();
                if (!exists) continue;
                Cursor c = sq.rawQuery("SELECT * FROM " + tbl, null);
                JSONArray arr = new JSONArray();
                String[] cols = c.getColumnNames();
                while (c.moveToNext()) {
                    int jsonIdx = c.getColumnIndex("data_json");
                    if (jsonIdx >= 0) {
                        String jStr = c.getString(jsonIdx);
                        if (jStr != null && !jStr.trim().isEmpty()) {
                            arr.put(new JSONObject(jStr));
                            continue;
                        }
                    }
                    // Termux native SQLite table row
                    JSONObject row = new JSONObject();
                    for (int i = 0; i < cols.length; i++) {
                        int type = c.getType(i);
                        if (type == Cursor.FIELD_TYPE_INTEGER) row.put(cols[i], c.getLong(i));
                        else if (type == Cursor.FIELD_TYPE_FLOAT) row.put(cols[i], c.getDouble(i));
                        else if (type == Cursor.FIELD_TYPE_STRING) row.put(cols[i], c.getString(i));
                        else if (type == Cursor.FIELD_TYPE_NULL) row.put(cols[i], JSONObject.NULL);
                    }
                    arr.put(row);
                }
                c.close();
                out.put(tbl, arr);
            }
            // Optional settings table
            Cursor schk = sq.rawQuery("SELECT name FROM sqlite_master WHERE type='table' AND name='settings'", null);
            if (schk.moveToFirst()) {
                Cursor sc = sq.rawQuery("SELECT key, value FROM settings", null);
                JSONObject st = new JSONObject();
                while (sc.moveToNext()) {
                    String k = sc.getString(0);
                    if ("device_id".equals(k) || "license_key".equals(k) || "license_status".equals(k)) continue;
                    st.put(k, sc.getString(1));
                }
                sc.close();
                out.put("settings", st);
            }
            schk.close();
            JSONObject resp = new JSONObject();
            resp.put("ok", true);
            resp.put("data", out);
            return resp.toString();
        } catch (Exception e) {
            return "{\"ok\":false,\"error\":\"" + String.valueOf(e.getMessage()).replace("\"", "'") + "\"}";
        } finally {
            try { if (sq != null) sq.close(); } catch (Exception ignored) {}
            try { if (tmpFile != null && tmpFile.exists()) tmpFile.delete(); } catch (Exception ignored) {}
        }
    }

    @JavascriptInterface
    public void requestCameraPermission() {
        if (!isTrustedOrigin()) return;
        activity.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                try {
                    if (activity instanceof MainActivity) {
                        ((MainActivity) activity).requestCameraIfNeeded();
                    }
                } catch (Exception ignored) {}
            }
        });
    }

    @JavascriptInterface
    public String saveTextFile(String filename, String content) {
        if (!isTrustedOrigin()) return "";
        try {
            String safeName = (filename == null || filename.trim().isEmpty()) ? "daftar_export.txt" : filename.trim();
            byte[] bytes = (content == null ? "" : content).getBytes(StandardCharsets.UTF_8);
            if (Build.VERSION.SDK_INT >= 29) {
                ContentValues cv = new ContentValues();
                cv.put(MediaStore.Downloads.DISPLAY_NAME, safeName);
                cv.put(MediaStore.Downloads.MIME_TYPE, "text/plain");
                cv.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
                ContentResolver cr = activity.getContentResolver();
                Uri uri = cr.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, cv);
                if (uri != null) {
                    OutputStream os = cr.openOutputStream(uri);
                    if (os != null) { os.write(bytes); os.close(); }
                }
            } else {
                File dl = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
                if (!dl.exists()) dl.mkdirs();
                FileOutputStream fos = new FileOutputStream(new File(dl, safeName));
                fos.write(bytes);
                fos.close();
            }
            return "OK:" + safeName;
        } catch (Exception e) {
            return "ERR:" + String.valueOf(e.getMessage());
        }
    }


    @JavascriptInterface
    public void savePdfToCashierFolder(final String html, final String cashierName, final String fileName) {
        if (!isTrustedOrigin()) return;
        final String safeFolder = (cashierName == null || cashierName.trim().isEmpty())
            ? "general"
            : cashierName.trim().replaceAll("[\\/:*?\"<>|]", "_");
        final String rawName = (fileName == null || fileName.trim().isEmpty())
            ? ("shift_" + System.currentTimeMillis() + ".pdf")
            : fileName.trim().replaceAll("[\\/:*?\"<>|]", "_");
        final String safeFile = rawName.endsWith(".pdf") ? rawName : (rawName + ".pdf");

        activity.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                try {
                    final WebView wv = new WebView(activity);
                    wv.getSettings().setJavaScriptEnabled(false);
                    wv.setWebViewClient(new WebViewClient() {
                        @Override
                        public void onPageFinished(final WebView view, String url) {
                            view.postDelayed(new Runnable() {
                                @Override
                                public void run() {
                                    try {
                                        int width = 595; // A4 width in pt
                                        int measureW = android.view.View.MeasureSpec.makeMeasureSpec(width, android.view.View.MeasureSpec.EXACTLY);
                                        int measureH = android.view.View.MeasureSpec.makeMeasureSpec(0, android.view.View.MeasureSpec.UNSPECIFIED);
                                        view.measure(measureW, measureH);
                                        int height = Math.max(842, view.getMeasuredHeight());
                                        view.layout(0, 0, width, height);

                                        android.graphics.pdf.PdfDocument doc = new android.graphics.pdf.PdfDocument();
                                        android.graphics.pdf.PdfDocument.PageInfo info =
                                            new android.graphics.pdf.PdfDocument.PageInfo.Builder(width, height, 1).create();
                                        android.graphics.pdf.PdfDocument.Page page = doc.startPage(info);
                                        view.draw(page.getCanvas());
                                        doc.finishPage(page);

                                        ByteArrayOutputStream bos = new ByteArrayOutputStream();
                                        doc.writeTo(bos);
                                        doc.close();
                                        byte[] pdfBytes = bos.toByteArray();

                                        if (Build.VERSION.SDK_INT >= 29) {
                                            ContentValues cv = new ContentValues();
                                            cv.put(MediaStore.Downloads.DISPLAY_NAME, safeFile);
                                            cv.put(MediaStore.Downloads.MIME_TYPE, "application/pdf");
                                            cv.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/Daftar/" + safeFolder);
                                            ContentResolver cr = activity.getContentResolver();
                                            Uri uri = cr.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, cv);
                                            if (uri != null) {
                                                OutputStream os = cr.openOutputStream(uri);
                                                if (os != null) { os.write(pdfBytes); os.close(); }
                                            }
                                        } else {
                                            File dir = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), "Daftar/" + safeFolder);
                                            if (!dir.exists()) dir.mkdirs();
                                            FileOutputStream fos = new FileOutputStream(new File(dir, safeFile));
                                            fos.write(pdfBytes);
                                            fos.close();
                                        }
                                        android.widget.Toast.makeText(activity, "✅ تم حفظ PDF في Downloads/Daftar/" + safeFolder + "/" + safeFile, android.widget.Toast.LENGTH_LONG).show();
                                    } catch (Exception e) {
                                        android.widget.Toast.makeText(activity, "تعذر حفظ PDF: " + e.getMessage(), android.widget.Toast.LENGTH_LONG).show();
                                    }
                                }
                            }, 350);
                        }
                    });
                    wv.loadDataWithBaseURL(null, html, "text/html", "UTF-8", null);
                } catch (Exception ignored) {}
            }
        });
    }


    @JavascriptInterface
    public void pickPhoneContact() {
        if (!isTrustedOrigin()) return;
        activity.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                try {
                    Intent intent = new Intent(Intent.ACTION_PICK, ContactsContract.CommonDataKinds.Phone.CONTENT_URI);
                    intent.setType(ContactsContract.CommonDataKinds.Phone.CONTENT_TYPE);
                    activity.startActivityForResult(intent, 7855);
                } catch (Exception e) {
                    try {
                        Intent fallback = new Intent(Intent.ACTION_PICK, ContactsContract.Contacts.CONTENT_URI);
                        activity.startActivityForResult(fallback, 7855);
                    } catch (Exception e2) {
                        android.widget.Toast.makeText(activity, "تعذر فتح جهات الاتصال: " + e2.getMessage(), android.widget.Toast.LENGTH_SHORT).show();
                    }
                }
            }
        });
    }


    private static final String GDRIVE_SCOPE = "https://www.googleapis.com/auth/drive.file";
    public static final String GDRIVE_OAUTH_CLIENT_ID = "413928247776-l6kl4f4vibp46cp62q87t3g9gho72heq.apps.googleusercontent.com";
    public static final int REQ_GOOGLE_SIGN_IN = 7866;

    private GoogleSignInClient buildGoogleSignInClient() {
        GoogleSignInOptions gso = new GoogleSignInOptions.Builder(GoogleSignInOptions.DEFAULT_SIGN_IN)
            .requestEmail()
            .requestScopes(new Scope(GDRIVE_SCOPE))
            .build();
        return GoogleSignIn.getClient(activity, gso);
    }

    @JavascriptInterface
    public void startGoogleDriveSignIn() {
        if (!isTrustedOrigin()) return;
        activity.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                try {
                    GoogleSignInAccount existing = GoogleSignIn.getLastSignedInAccount(activity);
                    if (existing != null && existing.getAccount() != null && GoogleSignIn.hasPermissions(existing, new Scope(GDRIVE_SCOPE))) {
                        fetchGdriveTokenAsync(existing.getAccount(), existing.getEmail(), true);
                        return;
                    }
                    GoogleSignInClient client = buildGoogleSignInClient();
                    activity.startActivityForResult(client.getSignInIntent(), REQ_GOOGLE_SIGN_IN);
                } catch (Exception e) {
                    dispatchGdriveAuthResult(false, "", "", "تعذر فتح تسجيل Google: " + e.getMessage(), true);
                }
            }
        });
    }

    @JavascriptInterface
    public void refreshGoogleDriveToken() {
        if (!isTrustedOrigin()) return;
        try {
            GoogleSignInAccount acct = GoogleSignIn.getLastSignedInAccount(activity);
            if (acct == null || acct.getAccount() == null || !GoogleSignIn.hasPermissions(acct, new Scope(GDRIVE_SCOPE))) {
                dispatchGdriveAuthResult(false, "", "", "الحساب غير مربوط — اضغط ربط حساب Google Drive", false);
                return;
            }
            fetchGdriveTokenAsync(acct.getAccount(), acct.getEmail(), false);
        } catch (Exception e) {
            dispatchGdriveAuthResult(false, "", "", "تعذر تجديد التوكن: " + e.getMessage(), false);
        }
    }

    @JavascriptInterface
    public void signOutGoogleDrive() {
        if (!isTrustedOrigin()) return;
        activity.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                try {
                    buildGoogleSignInClient().signOut();
                    android.widget.Toast.makeText(activity, "تم فصل حساب Google Drive", android.widget.Toast.LENGTH_SHORT).show();
                } catch (Exception ignored) {}
            }
        });
    }

    @JavascriptInterface
    public String getGoogleDriveAccountEmail() {
        if (!isTrustedOrigin()) return "";
        try {
            GoogleSignInAccount acct = GoogleSignIn.getLastSignedInAccount(activity);
            if (acct != null && acct.getEmail() != null) return acct.getEmail();
        } catch (Exception ignored) {}
        return "";
    }

    public void fetchGdriveTokenAsync(final Account account, final String email, final boolean interactive) {
        new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    String token = GoogleAuthUtil.getToken(activity, account, "oauth2:" + GDRIVE_SCOPE);
                    dispatchGdriveAuthResult(true, email == null ? "" : email, token == null ? "" : token, "", interactive);
                } catch (com.google.android.gms.auth.UserRecoverableAuthException uae) {
                    if (interactive) {
                        try {
                            activity.startActivityForResult(uae.getIntent(), REQ_GOOGLE_SIGN_IN);
                            return;
                        } catch (Exception ignored) {}
                    }
                    dispatchGdriveAuthResult(false, email == null ? "" : email, "", "يلزم إعادة منح صلاحية Drive", interactive);
                } catch (Exception e) {
                    dispatchGdriveAuthResult(false, email == null ? "" : email, "", "تعذر الحصول على توكن Google: " + e.getMessage(), interactive);
                }
            }
        }).start();
    }

    private void dispatchGdriveAuthResult(final boolean ok, final String email, final String token, final String error, final boolean interactive) {
        activity.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                try {
                    JSONObject obj = new JSONObject();
                    obj.put("ok", ok);
                    obj.put("email", email == null ? "" : email);
                    obj.put("token", token == null ? "" : token);
                    obj.put("error", error == null ? "" : error);
                    obj.put("interactive", interactive);
                    String jsArg = JSONObject.quote(obj.toString());
                    android.webkit.WebView wv = findWebView(activity.getWindow().getDecorView());
                    if (wv != null) {
                        wv.evaluateJavascript("window.onNativeGdriveAuth && window.onNativeGdriveAuth(" + jsArg + ");", null);
                    }
                } catch (Exception ignored) {}
            }
        });
    }


    @JavascriptInterface
    public void openWhatsApp(final String phone, final String text) {
        if (!isTrustedOrigin()) return;
        activity.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                String cleanDigits = (phone == null ? "" : phone).replaceAll("[^0-9]", "");
                String encodedText = "";
                try {
                    encodedText = java.net.URLEncoder.encode(text == null ? "" : text, "UTF-8");
                } catch (Exception ignored) {}
                String url = cleanDigits.isEmpty()
                    ? ("https://api.whatsapp.com/send?text=" + encodedText)
                    : ("https://api.whatsapp.com/send?phone=" + cleanDigits + "&text=" + encodedText);

                String[] pkgs = new String[] { "com.whatsapp", "com.whatsapp.w4b" };
                for (String pkg : pkgs) {
                    try {
                        Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                        intent.setPackage(pkg);
                        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        activity.startActivity(intent);
                        return;
                    } catch (Exception ignored) {}
                }
                // Fallback: generic VIEW (works with WhatsApp clones, dual-apps, or browser -> WhatsApp redirect)
                try {
                    String waMeUrl = cleanDigits.isEmpty()
                        ? ("https://wa.me/?text=" + encodedText)
                        : ("https://wa.me/" + cleanDigits + "?text=" + encodedText);
                    Intent generic = new Intent(Intent.ACTION_VIEW, Uri.parse(waMeUrl));
                    generic.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    activity.startActivity(generic);
                    return;
                } catch (Exception ignored) {}
                // Last fallback: Android Share sheet
                try {
                    Intent sendIntent = new Intent(Intent.ACTION_SEND);
                    sendIntent.setType("text/plain");
                    sendIntent.putExtra(Intent.EXTRA_TEXT, text == null ? "" : text);
                    activity.startActivity(Intent.createChooser(sendIntent, "إرسال عبر واتساب أو تطبيق آخر"));
                } catch (Exception e) {
                    android.widget.Toast.makeText(activity, "تعذر فتح واتساب على هذا الجهاز", android.widget.Toast.LENGTH_SHORT).show();
                }
            }
        });
    }


    @JavascriptInterface
    public String getStorageInfo() {
        if (!isTrustedOrigin()) return "";
        try {
            return sqliteStore != null ? sqliteStore.getStorageInfoJson() : "{\"engine\":\"JSON\"}";
        } catch (Exception e) {
            return "{\"engine\":\"JSON\"}";
        }
    }
}
