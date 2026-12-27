import os
import re

pub = "android/app/src/main/assets/public"
if not os.path.isdir(pub):
    print("WARN: public assets dir not found:", pub)
    raise SystemExit(0)

# Minify CSS comments & redundant spaces
css_path = os.path.join(pub, "styles.css")
if os.path.exists(css_path):
    with open(css_path, "r", encoding="utf-8") as f:
        css = f.read()
    orig = len(css)
    css = re.sub(r"/\*[\s\S]*?\*/", "", css)
    css = re.sub(r"\s+", " ", css)
    css = re.sub(r"\s*([{}:;,>~])\s*", r"\1", css)
    with open(css_path, "w", encoding="utf-8") as f:
        f.write(css.strip())
    print(f"Minified styles.css: {orig} -> {len(css)} bytes")

# Strip HTML comments safely (keeps inline <script> intact)
html_path = os.path.join(pub, "index.html")
if os.path.exists(html_path):
    with open(html_path, "r", encoding="utf-8") as f:
        html = f.read()
    orig = len(html)
    html = re.sub(r"<!--[\s\S]*?-->", "", html)
    with open(html_path, "w", encoding="utf-8") as f:
        f.write(html)
    print(f"Cleaned index.html comments: {orig} -> {len(html)} bytes")
