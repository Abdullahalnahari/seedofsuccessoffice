# Daftar Pro R8/ProGuard Rules — GALAXY NET
-keepattributes *Annotation*,Signature,InnerClasses,EnclosingMethod,JavascriptInterface

# Keep MainActivity & DaftarNativeBridge JS interface intact
-keep public class net.galaxynet.daftar.MainActivity { *; }
-keep public class net.galaxynet.daftar.DaftarNativeBridge {
    @android.webkit.JavascriptInterface <methods>;
    public <init>(...);
}
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}

# Keep Capacitor bridge & plugins
-keep public class com.getcapacitor.** { *; }
-keep @com.getcapacitor.annotation.CapacitorPlugin class * { *; }
-keepclassmembers class * {
    @com.getcapacitor.PluginMethod <methods>;
}

# Keep Android WebView & JSON reflection safe
-keepclassmembers class org.json.** { *; }
-dontwarn org.apache.http.**
-dontwarn android.net.http.**
-dontwarn com.google.errorprone.annotations.**
-dontwarn javax.annotation.**

# Keep Google Play Services Auth / Drive Sign-In (v64-PRO)
-keep class com.google.android.gms.auth.** { *; }
-keep class com.google.android.gms.common.** { *; }
-dontwarn com.google.android.gms.**
