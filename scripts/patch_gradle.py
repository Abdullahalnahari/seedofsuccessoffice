import os
import re
import shutil
import sys

gf = "android/app/build.gradle"
if not os.path.exists(gf):
    print("build.gradle not found:", gf)
    sys.exit(1)

ks_path = os.environ.get("DAFTAR_KEYSTORE_PATH", "").strip()
ks_pass = os.environ.get("DAFTAR_KEYSTORE_PASSWORD", "").strip()
key_alias = os.environ.get("DAFTAR_KEY_ALIAS", "").strip()
key_pass = os.environ.get("DAFTAR_KEY_PASSWORD", "").strip()

if not (ks_path and ks_pass and key_alias and key_pass):
    print("ERROR: Missing required signing secrets (DAFTAR_KEYSTORE_PATH, DAFTAR_KEYSTORE_PASSWORD, DAFTAR_KEY_ALIAS, DAFTAR_KEY_PASSWORD)")
    sys.exit(1)
if not os.path.exists(ks_path):
    print("ERROR: Keystore file not found at:", ks_path)
    sys.exit(1)

pr_src = os.path.abspath("scripts/proguard-rules.pro")
pr_dst = os.path.abspath("android/app/proguard-rules.pro")
if os.path.exists(pr_src):
    shutil.copy2(pr_src, pr_dst)
    print("Copied proguard-rules.pro ->", pr_dst)

with open(gf, "r", encoding="utf-8") as f:
    text = f.read()

ks_norm = os.path.abspath(ks_path).replace("\\", "/")
sig_block = f"""
    signingConfigs {{
        daftarRelease {{
            storeFile file("{ks_norm}")
            storePassword System.getenv("DAFTAR_KEYSTORE_PASSWORD")
            keyAlias System.getenv("DAFTAR_KEY_ALIAS")
            keyPassword System.getenv("DAFTAR_KEY_PASSWORD")
            v1SigningEnabled true
            v2SigningEnabled true
        }}
    }}
"""

if "signingConfigs {" not in text:
    text = re.sub(r"(android\s*\{)", r"\1\n" + sig_block, text, count=1)

new_build_types = """    buildTypes {
        debug {
            signingConfig signingConfigs.daftarRelease
        }
        release {
            signingConfig signingConfigs.daftarRelease
            minifyEnabled true
            shrinkResources true
            debuggable false
            proguardFiles getDefaultProguardFile('proguard-android-optimize.txt'), 'proguard-rules.pro'
        }
    }"""

bt_idx = text.find("buildTypes {")
if bt_idx != -1:
    start = text.find("{", bt_idx)
    depth = 0
    end = -1
    for i in range(start, len(text)):
        if text[i] == "{":
            depth += 1
        elif text[i] == "}":
            depth -= 1
            if depth == 0:
                end = i + 1
                break
    if end != -1:
        line_start = text.rfind("\n", 0, bt_idx) + 1
        text = text[:line_start] + new_build_types + text[end:]

if "play-services-auth" not in text:
    dep_line = '    implementation "com.google.android.gms:play-services-auth:21.2.0"\n'
    text = re.sub(r"(dependencies\s*\{)", r"\1\n" + dep_line, text, count=1)
    print("Injected play-services-auth:21.2.0")

ver_name = os.environ.get("DAFTAR_VERSION_NAME", "").strip()
ver_code = os.environ.get("DAFTAR_VERSION_CODE", "").strip()
if ver_code.isdigit():
    text = re.sub(r"versionCode\s+\d+", f"versionCode {ver_code}", text, count=1)
if ver_name:
    text = re.sub(r'versionName\s+"[^"]*"', f'versionName "{ver_name}"', text, count=1)

with open(gf, "w", encoding="utf-8") as f:
    f.write(text)

print("build.gradle patched OK (strict secret-based Release signing, no debug fallback)")
