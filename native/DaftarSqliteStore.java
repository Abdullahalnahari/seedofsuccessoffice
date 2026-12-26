package net.galaxynet.daftar;

import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteOpenHelper;

import org.json.JSONArray;
import org.json.JSONObject;
import org.json.JSONTokener;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Iterator;

/**
 * جلاكسي تك — محرك التخزين الأصلي SQLite (WAL Mode + ACID Transactions)
 * v2 (v91-PRO):
 *  - مفتاح صف تسلسلي مستقل (tbl, row_idx) لمنع فقدان أي سجل عند تكرار id
 *  - حفظ الترتيب الأصلي للمصفوفات بدقة 100%
 *  - حفظ الأنواع الرقمية والمنطقية داخل kv_store بدون تحويلها لنصوص
 *  - التحقق من عدد السجلات بعد الترحيل قبل اعتماد علامة الترحيل
 */
public class DaftarSqliteStore extends SQLiteOpenHelper {
    private static final String DB_NAME = "daftar_galaxynet_v1.db";
    private static final int DB_VERSION = 2;
    private static final String LEGACY_JSON_FILE = "daftar_db.json";
    private static final String PRE_MIGRATE_BACKUP = "daftar_db_pre_sqlite_backup.json";
    private static final String KV_JSON_PREFIX = "__json__:";

    private final Context context;

    public DaftarSqliteStore(Context context) {
        super(context.getApplicationContext(), DB_NAME, null, DB_VERSION);
        this.context = context.getApplicationContext();
    }

    @Override
    public void onConfigure(SQLiteDatabase db) {
        super.onConfigure(db);
        try {
            db.enableWriteAheadLogging();
        } catch (Exception ignored) {}
    }

    @Override
    public void onCreate(SQLiteDatabase db) {
        db.execSQL(
            "CREATE TABLE IF NOT EXISTS kv_store (" +
            "  k TEXT PRIMARY KEY," +
            "  v TEXT NOT NULL," +
            "  updated_at INTEGER NOT NULL DEFAULT 0" +
            ")"
        );
        db.execSQL(
            "CREATE TABLE IF NOT EXISTS records (" +
            "  tbl TEXT NOT NULL," +
            "  row_idx INTEGER NOT NULL," +
            "  id INTEGER NOT NULL DEFAULT 0," +
            "  payload TEXT NOT NULL," +
            "  updated_at TEXT DEFAULT ''," +
            "  PRIMARY KEY (tbl, row_idx)" +
            ")"
        );
        db.execSQL("CREATE INDEX IF NOT EXISTS idx_records_tbl_id ON records(tbl, id)");
        db.execSQL("CREATE INDEX IF NOT EXISTS idx_records_tbl_updated ON records(tbl, updated_at)");
    }

    @Override
    public void onUpgrade(SQLiteDatabase db, int oldVersion, int newVersion) {
        if (oldVersion < 2) {
            db.beginTransaction();
            Cursor c = null;
            try {
                db.execSQL(
                    "CREATE TABLE IF NOT EXISTS records_v2 (" +
                    "  tbl TEXT NOT NULL," +
                    "  row_idx INTEGER NOT NULL," +
                    "  id INTEGER NOT NULL DEFAULT 0," +
                    "  payload TEXT NOT NULL," +
                    "  updated_at TEXT DEFAULT ''," +
                    "  PRIMARY KEY (tbl, row_idx)" +
                    ")"
                );
                c = db.rawQuery("SELECT tbl, id, payload, updated_at FROM records ORDER BY tbl ASC, rowid ASC", null);
                String lastTbl = null;
                int idx = 0;
                while (c != null && c.moveToNext()) {
                    String tbl = c.getString(0);
                    if (!tbl.equals(lastTbl)) {
                        lastTbl = tbl;
                        idx = 0;
                    }
                    ContentValues rv = new ContentValues();
                    rv.put("tbl", tbl);
                    rv.put("row_idx", idx++);
                    rv.put("id", c.getLong(1));
                    rv.put("payload", c.getString(2));
                    rv.put("updated_at", c.getString(3));
                    db.insertOrThrow("records_v2", null, rv);
                }
                if (c != null) { c.close(); c = null; }
                db.execSQL("DROP TABLE IF EXISTS records");
                db.execSQL("ALTER TABLE records_v2 RENAME TO records");
                db.execSQL("CREATE INDEX IF NOT EXISTS idx_records_tbl_id ON records(tbl, id)");
                db.execSQL("CREATE INDEX IF NOT EXISTS idx_records_tbl_updated ON records(tbl, updated_at)");
                db.setTransactionSuccessful();
            } catch (Exception e) {
                throw new RuntimeException("SQLite migration v" + oldVersion + " -> v" + newVersion + " failed: " + e.getMessage(), e);
            } finally {
                if (c != null) {
                    try { c.close(); } catch (Exception ignored) {}
                }
                if (db.inTransaction()) {
                    try { db.endTransaction(); } catch (Exception ignored) {}
                }
            }
        }
    }

    private String readFileUtf8(File f) {
        try {
            if (!f.exists()) return "";
            FileInputStream fis = new FileInputStream(f);
            ByteArrayOutputStream bos = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int n;
            while ((n = fis.read(buf)) != -1) bos.write(buf, 0, n);
            fis.close();
            return new String(bos.toByteArray(), StandardCharsets.UTF_8);
        } catch (Exception e) {
            return "";
        }
    }

    private void copyFileSafe(File src, File dst) {
        try {
            if (!src.exists() || dst.exists()) return;
            FileInputStream fis = new FileInputStream(src);
            FileOutputStream fos = new FileOutputStream(dst, false);
            byte[] buf = new byte[8192];
            int n;
            while ((n = fis.read(buf)) != -1) fos.write(buf, 0, n);
            fos.flush();
            fos.getFD().sync();
            fos.close();
            fis.close();
        } catch (Exception ignored) {}
    }

    public synchronized boolean isEmpty() {
        Cursor c = null;
        try {
            SQLiteDatabase db = getReadableDatabase();
            c = db.rawQuery("SELECT COUNT(*) FROM kv_store", null);
            int kv = (c != null && c.moveToFirst()) ? c.getInt(0) : 0;
            if (c != null) { c.close(); c = null; }
            if (kv > 0) return false;
            c = db.rawQuery("SELECT COUNT(*) FROM records", null);
            int rc = (c != null && c.moveToFirst()) ? c.getInt(0) : 0;
            return rc == 0;
        } catch (Exception e) {
            return true;
        } finally {
            if (c != null) try { c.close(); } catch (Exception ignored) {}
        }
    }

    /**
     * One-time safe migration from legacy JSON file to SQLite with row-count verification.
     */
    public synchronized void migrateFromLegacyIfNeeded() {
        if (!isEmpty()) return;
        File legacy = new File(context.getFilesDir(), LEGACY_JSON_FILE);
        if (!legacy.exists() || legacy.length() < 2) return;
        String raw = readFileUtf8(legacy);
        if (raw == null || raw.trim().isEmpty()) return;
        copyFileSafe(legacy, new File(context.getFilesDir(), PRE_MIGRATE_BACKUP));
        try {
            JSONObject root = new JSONObject(raw);
            int expectedRows = 0;
            Iterator<String> it = root.keys();
            while (it.hasNext()) {
                Object v = root.opt(it.next());
                if (v instanceof JSONArray) expectedRows += ((JSONArray) v).length();
            }
            if (saveFullJson(raw)) {
                SQLiteDatabase db = getWritableDatabase();
                Cursor c = db.rawQuery("SELECT COUNT(*) FROM records", null);
                int actualRows = (c != null && c.moveToFirst()) ? c.getInt(0) : 0;
                if (c != null) c.close();
                if (actualRows == expectedRows) {
                    ContentValues cv = new ContentValues();
                    cv.put("k", "__migrated_from_json__");
                    cv.put("v", String.valueOf(System.currentTimeMillis()));
                    cv.put("updated_at", System.currentTimeMillis());
                    db.insertWithOnConflict("kv_store", null, cv, SQLiteDatabase.CONFLICT_REPLACE);
                } else {
                    // Roll back partial migration cleanly so next boot can retry
                    db.beginTransaction();
                    try {
                        db.delete("records", null, null);
                        db.delete("kv_store", null, null);
                        db.setTransactionSuccessful();
                    } finally {
                        if (db.inTransaction()) db.endTransaction();
                    }
                }
            }
        } catch (Exception ignored) {}
    }

    private String encodeKvValue(Object val) {
        if (val == null || val == JSONObject.NULL) return KV_JSON_PREFIX + "null";
        if (val instanceof JSONObject || val instanceof JSONArray || val instanceof Number || val instanceof Boolean) {
            return KV_JSON_PREFIX + val.toString();
        }
        return KV_JSON_PREFIX + JSONObject.quote(val.toString());
    }

    private Object decodeKvValue(String v) {
        if (v == null) return JSONObject.NULL;
        if (v.startsWith(KV_JSON_PREFIX)) {
            String raw = v.substring(KV_JSON_PREFIX.length());
            try {
                if ("null".equals(raw)) return JSONObject.NULL;
                return new JSONTokener(raw).nextValue();
            } catch (Exception e) {
                return raw;
            }
        }
        // Backwards-compatibility with v1 entries
        if (v.startsWith("{") || v.startsWith("[")) {
            try {
                return v.startsWith("{") ? new JSONObject(v) : new JSONArray(v);
            } catch (Exception e) {
                return v;
            }
        }
        if ("true".equals(v) || "false".equals(v)) return Boolean.parseBoolean(v);
        if ("null".equals(v)) return JSONObject.NULL;
        return v;
    }

    /**
     * Atomic ACID write of the full DB JSON into SQLite preserving exact order, types, and duplicate IDs.
     */
    public synchronized boolean saveFullJson(String json) {
        if (json == null || json.trim().isEmpty()) return false;
        SQLiteDatabase db = null;
        try {
            JSONObject root = new JSONObject(json);
            db = getWritableDatabase();
            long now = System.currentTimeMillis();
            db.beginTransaction();

            db.delete("records", null, null);
            db.delete("kv_store", "k != '__migrated_from_json__'", null);

            Iterator<String> it = root.keys();
            while (it.hasNext()) {
                String key = it.next();
                Object val = root.opt(key);
                if (val instanceof JSONArray) {
                    JSONArray arr = (JSONArray) val;
                    ContentValues meta = new ContentValues();
                    meta.put("k", "__array_tbl__" + key);
                    meta.put("v", String.valueOf(arr.length()));
                    meta.put("updated_at", now);
                    db.insertWithOnConflict("kv_store", null, meta, SQLiteDatabase.CONFLICT_REPLACE);

                    for (int i = 0; i < arr.length(); i++) {
                        Object item = arr.opt(i);
                        long rid = i + 1;
                        String updatedAt = "";
                        String payload;
                        if (item == null || item == JSONObject.NULL) {
                            payload = KV_JSON_PREFIX + "null";
                        } else if (item instanceof JSONObject) {
                            JSONObject jo = (JSONObject) item;
                            if (jo.has("id")) {
                                long parsedId = jo.optLong("id", -1);
                                if (parsedId >= 0) rid = parsedId;
                            }
                            updatedAt = jo.optString("updated_at", jo.optString("created_at", jo.optString("date", "")));
                            payload = item.toString();
                        } else if (item instanceof JSONArray || item instanceof Number || item instanceof Boolean) {
                            payload = KV_JSON_PREFIX + item.toString();
                        } else {
                            payload = KV_JSON_PREFIX + JSONObject.quote(item.toString());
                        }
                        ContentValues rv = new ContentValues();
                        rv.put("tbl", key);
                        rv.put("row_idx", i);
                        rv.put("id", rid);
                        rv.put("payload", payload);
                        rv.put("updated_at", updatedAt);
                        db.insertOrThrow("records", null, rv);
                    }
                } else {
                    ContentValues cv = new ContentValues();
                    cv.put("k", key);
                    cv.put("v", encodeKvValue(val));
                    cv.put("updated_at", now);
                    db.insertWithOnConflict("kv_store", null, cv, SQLiteDatabase.CONFLICT_REPLACE);
                }
            }

            db.setTransactionSuccessful();
            return true;
        } catch (Exception e) {
            return false;
        } finally {
            if (db != null && db.inTransaction()) {
                try { db.endTransaction(); } catch (Exception ignored) {}
            }
        }
    }

    /**
     * Reconstruct the exact JSON object from SQLite (preserving order, types, empty arrays, and duplicate IDs).
     */
    public synchronized String loadFullJson() {
        migrateFromLegacyIfNeeded();
        if (isEmpty()) return "";
        Cursor c = null;
        try {
            SQLiteDatabase db = getReadableDatabase();
            JSONObject root = new JSONObject();

            c = db.rawQuery("SELECT k, v FROM kv_store", null);
            while (c != null && c.moveToNext()) {
                String k = c.getString(0);
                String v = c.getString(1);
                if ("__migrated_from_json__".equals(k)) continue;
                if (k.startsWith("__array_tbl__")) {
                    String tbl = k.substring("__array_tbl__".length());
                    root.put(tbl, new JSONArray());
                } else {
                    root.put(k, decodeKvValue(v));
                }
            }
            if (c != null) { c.close(); c = null; }

            c = db.rawQuery("SELECT tbl, payload FROM records ORDER BY tbl ASC, row_idx ASC", null);
            while (c != null && c.moveToNext()) {
                String tbl = c.getString(0);
                String payload = c.getString(1);
                JSONArray arr = root.optJSONArray(tbl);
                if (arr == null) {
                    arr = new JSONArray();
                    root.put(tbl, arr);
                }
                if (payload != null && payload.startsWith(KV_JSON_PREFIX)) {
                    arr.put(decodeKvValue(payload));
                } else if (payload != null && payload.startsWith("{")) {
                    try { arr.put(new JSONObject(payload)); } catch (Exception e) { arr.put(payload); }
                } else {
                    arr.put(payload);
                }
            }
            return root.toString();
        } catch (Exception e) {
            return "";
        } finally {
            if (c != null) try { c.close(); } catch (Exception ignored) {}
        }
    }

    public synchronized String getStorageInfoJson() {
        Cursor c = null;
        try {
            JSONObject info = new JSONObject();
            info.put("engine", "SQLite WAL v2");
            info.put("db_file", DB_NAME);
            info.put("db_version", DB_VERSION);
            File f = context.getDatabasePath(DB_NAME);
            info.put("db_bytes", f != null && f.exists() ? f.length() : 0);
            SQLiteDatabase db = getReadableDatabase();
            c = db.rawQuery("SELECT COUNT(*) FROM records", null);
            info.put("rows", (c != null && c.moveToFirst()) ? c.getInt(0) : 0);
            if (c != null) { c.close(); c = null; }
            c = db.rawQuery("SELECT COUNT(DISTINCT tbl) FROM records", null);
            info.put("tables", (c != null && c.moveToFirst()) ? c.getInt(0) : 0);
            info.put("pre_migrate_backup", new File(context.getFilesDir(), PRE_MIGRATE_BACKUP).exists());
            return info.toString();
        } catch (Exception e) {
            return "{\"engine\":\"SQLite WAL v2\",\"error\":\"unavailable\"}";
        } finally {
            if (c != null) try { c.close(); } catch (Exception ignored) {}
        }
    }
}
