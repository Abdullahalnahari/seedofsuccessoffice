package net.galaxynet.daftar;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.DialogInterface;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.provider.ContactsContract;
import org.json.JSONObject;
import android.accounts.Account;
import com.google.android.gms.auth.GoogleAuthUtil;
import com.google.android.gms.auth.api.signin.GoogleSignIn;
import com.google.android.gms.auth.api.signin.GoogleSignInAccount;
import com.google.android.gms.common.api.ApiException;
import com.google.android.gms.tasks.Task;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.os.Build;
import android.os.Bundle;
import android.webkit.WebView;
import com.getcapacitor.BridgeActivity;
import java.security.MessageDigest;

public class MainActivity extends BridgeActivity {
    private static final String EXPECTED_CERT_SHA256 = "7819fdd749367176b84fe74bf2bbc7d0a2f77f9652c2b3ecf0510aae22aa20b3";

    private boolean isSignatureValid() {
        try {
            PackageManager pm = getPackageManager();
            String pkg = getPackageName();
            Signature[] sigs = null;
            if (Build.VERSION.SDK_INT >= 28) {
                PackageInfo pi = pm.getPackageInfo(pkg, PackageManager.GET_SIGNING_CERTIFICATES);
                if (pi.signingInfo != null) {
                    sigs = pi.signingInfo.hasMultipleSigners()
                        ? pi.signingInfo.getApkContentsSigners()
                        : pi.signingInfo.getSigningCertificateHistory();
                }
            } else {
                @SuppressWarnings("deprecation")
                PackageInfo pi = pm.getPackageInfo(pkg, PackageManager.GET_SIGNATURES);
                sigs = pi.signatures;
            }
            if (sigs == null || sigs.length == 0) {
                return false;
            }
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            for (Signature sig : sigs) {
                byte[] digest = md.digest(sig.toByteArray());
                StringBuilder hex = new StringBuilder();
                for (byte b : digest) {
                    hex.append(String.format("%02x", b & 0xff));
                }
                if (EXPECTED_CERT_SHA256.equalsIgnoreCase(hex.toString())) {
                    return true;
                }
                md.reset();
            }
            return false;
        } catch (Exception e) {
            return false;
        }
    }

    @Override
    public void onCreate(Bundle savedInstanceState) {
        try {
            if (Build.VERSION.SDK_INT >= 19) {
                WebView.setWebContentsDebuggingEnabled(false);
            }
        } catch (Exception ignored) {}

        super.onCreate(savedInstanceState);

        if (!isSignatureValid()) {
            try {
                new AlertDialog.Builder(this)
                    .setTitle("تنبيه أمني")
                    .setMessage("تم اكتشاف تعديل غير مصرح به على هذه النسخة من تطبيق دفتري. يرجى تحميل النسخة الرسمية من جلاكسي تك.")
                    .setCancelable(false)
                    .setPositiveButton("إغلاق", new DialogInterface.OnClickListener() {
                        @Override
                        public void onClick(DialogInterface dialog, int which) {
                            finishAffinity();
                            System.exit(0);
                        }
                    })
                    .show();
            } catch (Exception e) {
                finish();
            }
            return;
        }

        if (this.bridge != null && this.bridge.getWebView() != null) {
            this.bridge.getWebView().addJavascriptInterface(new DaftarNativeBridge(this), "DaftarNativeBridge");
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == 7833) {
            dispatchBiometricResult(resultCode == Activity.RESULT_OK, resultCode == Activity.RESULT_OK ? "" : "تم إلغاء التحقق");
        } else if (requestCode == 7855) {
            if (resultCode == Activity.RESULT_OK && data != null && data.getData() != null) {
                handlePickedContactUri(data.getData());
            } else {
                dispatchContactResult(false, "", "", "تم إلغاء الاختيار");
            }
        } else if (requestCode == 7866) {
            handleGoogleSignInResult(data);
        }
    }

    public void requestCameraIfNeeded() {
        try {
            if (Build.VERSION.SDK_INT >= 23) {
                if (checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
                    requestPermissions(new String[]{Manifest.permission.CAMERA}, 7844);
                }
            }
        } catch (Exception ignored) {}
    }

    public void dispatchBiometricResult(final boolean ok, final String msg) {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                try {
                    if (bridge != null && bridge.getWebView() != null) {
                        WebView wv = bridge.getWebView();
                        String safeMsg = (msg == null ? "" : msg).replace("'", "");
                        wv.evaluateJavascript("window.onBiometricUnlockResult && window.onBiometricUnlockResult(" + ok + ", " + org.json.JSONObject.quote(msg == null ? "" : msg) + ");", null);
                    }
                } catch (Exception ignored) {}
            }
        });
    }

    private void handlePickedContactUri(Uri uri) {
        Cursor c = null;
        try {
            String[] proj = new String[] {
                ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME,
                ContactsContract.CommonDataKinds.Phone.NUMBER
            };
            c = getContentResolver().query(uri, proj, null, null, null);
            if (c != null && c.moveToFirst()) {
                int nameIdx = c.getColumnIndex(ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME);
                int numIdx = c.getColumnIndex(ContactsContract.CommonDataKinds.Phone.NUMBER);
                String name = nameIdx >= 0 ? c.getString(nameIdx) : "";
                String num = numIdx >= 0 ? c.getString(numIdx) : "";
                dispatchContactResult(true, name == null ? "" : name.trim(), num == null ? "" : num.trim(), "");
            } else {
                dispatchContactResult(false, "", "", "لم يتم العثور على رقم لهذا الاسم");
            }
        } catch (Exception e) {
            dispatchContactResult(false, "", "", "تعذر قراءة جهة الاتصال: " + e.getMessage());
        } finally {
            if (c != null) {
                try { c.close(); } catch (Exception ignored) {}
            }
        }
    }

    private void dispatchContactResult(final boolean ok, final String name, final String phone, final String error) {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                try {
                    if (bridge != null && bridge.getWebView() != null) {
                        JSONObject obj = new JSONObject();
                        obj.put("ok", ok);
                        obj.put("name", name == null ? "" : name);
                        obj.put("phone", phone == null ? "" : phone);
                        obj.put("error", error == null ? "" : error);
                        String jsArg = JSONObject.quote(obj.toString());
                        bridge.getWebView().evaluateJavascript(
                            "window.onNativeContactPicked && window.onNativeContactPicked(" + jsArg + ");",
                            null
                        );
                    }
                } catch (Exception ignored) {}
            }
        });
    }


    private void handleGoogleSignInResult(Intent data) {
        try {
            Task<GoogleSignInAccount> task = GoogleSignIn.getSignedInAccountFromIntent(data);
            GoogleSignInAccount acct = task.getResult(ApiException.class);
            if (acct != null && acct.getAccount() != null) {
                final Account account = acct.getAccount();
                final String email = acct.getEmail() == null ? "" : acct.getEmail();
                new Thread(new Runnable() {
                    @Override
                    public void run() {
                        try {
                            String token = GoogleAuthUtil.getToken(MainActivity.this, account, "oauth2:https://www.googleapis.com/auth/drive.file");
                            dispatchGdriveResultToJs(true, email, token == null ? "" : token, "", true);
                        } catch (com.google.android.gms.auth.UserRecoverableAuthException uae) {
                            try { startActivityForResult(uae.getIntent(), 7866); } catch (Exception ex) {
                                dispatchGdriveResultToJs(false, email, "", "يلزم إعادة منح الصلاحية", true);
                            }
                        } catch (Exception e) {
                            dispatchGdriveResultToJs(false, email, "", "تعذر استخراج توكن Google: " + e.getMessage(), true);
                        }
                    }
                }).start();
                return;
            }
            dispatchGdriveResultToJs(false, "", "", "لم يتم اختيار حساب Google", true);
        } catch (ApiException e) {
            dispatchGdriveResultToJs(false, "", "", "تعذر تسجيل الدخول بـ Google (كود: " + e.getStatusCode() + ")", true);
        } catch (Exception e) {
            dispatchGdriveResultToJs(false, "", "", "خطأ في تسجيل Google: " + e.getMessage(), true);
        }
    }

    private void dispatchGdriveResultToJs(final boolean ok, final String email, final String token, final String error, final boolean interactive) {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                try {
                    if (bridge != null && bridge.getWebView() != null) {
                        JSONObject obj = new JSONObject();
                        obj.put("ok", ok);
                        obj.put("email", email == null ? "" : email);
                        obj.put("token", token == null ? "" : token);
                        obj.put("error", error == null ? "" : error);
                        obj.put("interactive", interactive);
                        String jsArg = JSONObject.quote(obj.toString());
                        bridge.getWebView().evaluateJavascript(
                            "window.onNativeGdriveAuth && window.onNativeGdriveAuth(" + jsArg + ");",
                            null
                        );
                    }
                } catch (Exception ignored) {}
            }
        });
    }


    public String getCurrentWebViewUrl() {
        final String[] holder = new String[] { "" };
        final java.util.concurrent.CountDownLatch latch = new java.util.concurrent.CountDownLatch(1);
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                try {
                    if (bridge != null && bridge.getWebView() != null) {
                        String u = bridge.getWebView().getUrl();
                        holder[0] = u == null ? "" : u;
                    }
                } catch (Exception ignored) {}
                latch.countDown();
            }
        });
        try { latch.await(400, java.util.concurrent.TimeUnit.MILLISECONDS); } catch (Exception ignored) {}
        return holder[0];
    }
}
