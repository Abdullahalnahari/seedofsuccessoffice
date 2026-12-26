import os
import re
import sys

MANIFEST = "android/app/src/main/AndroidManifest.xml"
if not os.path.exists(MANIFEST):
    print(f"Manifest not found: {MANIFEST}")
    sys.exit(0)

with open(MANIFEST, "r", encoding="utf-8") as f:
    text = f.read()

# Force allowBackup=false and fullBackupContent=false
if 'android:allowBackup="true"' in text:
    text = text.replace('android:allowBackup="true"', 'android:allowBackup="false"')
if 'android:allowBackup=' not in text:
    text = re.sub(r'<application(\s)', r'<application android:allowBackup="false" android:fullBackupContent="false"\1', text, count=1)

# Permissions to ensure
perms = [
    '<uses-permission android:name="android.permission.INTERNET" />',
    '<uses-permission android:name="android.permission.BLUETOOTH" android:maxSdkVersion="30" />',
    '<uses-permission android:name="android.permission.BLUETOOTH_ADMIN" android:maxSdkVersion="30" />',
    '<uses-permission android:name="android.permission.BLUETOOTH_CONNECT" />',
    '<uses-permission android:name="android.permission.CAMERA" />',
    '<uses-feature android:name="android.hardware.camera" android:required="false" />',
]

to_add = []
for p in perms:
    m = re.search(r'android:name="([^"]+)"', p)
    name = m.group(1) if m else ""
    if name and name not in text:
        to_add.append("    " + p)

if to_add:
    block = "\n".join(to_add) + "\n    <application"
    text = re.sub(r'\s*<application', "\n" + block, text, count=1)


# Ensure Android 11+ (API 30+) package visibility for WhatsApp & WhatsApp Business (v65-PRO)
if "<queries>" not in text:
    queries_block = """    <queries>
        <package android:name="com.whatsapp" />
        <package android:name="com.whatsapp.w4b" />
        <intent>
            <action android:name="android.intent.action.VIEW" />
            <data android:scheme="https" />
        </intent>
        <intent>
            <action android:name="android.intent.action.VIEW" />
            <data android:scheme="whatsapp" />
        </intent>
        <intent>
            <action android:name="android.intent.action.SEND" />
            <data android:mimeType="text/plain" />
        </intent>
    </queries>
    <application"""
    text = re.sub(r'\s*<application', "\n" + queries_block, text, count=1)

with open(MANIFEST, "w", encoding="utf-8") as f:
    f.write(text)

print("AndroidManifest.xml patched successfully with security & Bluetooth permissions.")
