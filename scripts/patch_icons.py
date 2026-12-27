import os, sys
from PIL import Image, ImageDraw

SRC = "www/icon-512.png"
RES = "android/app/src/main/res"

if not os.path.exists(SRC) or not os.path.isdir(RES):
    print("Icon source or Android res dir missing; skipping.")
    sys.exit(0)

base = Image.open(SRC).convert("RGBA")

# Standard launcher icon sizes
sizes = {
    "mipmap-mdpi": 48,
    "mipmap-hdpi": 72,
    "mipmap-xhdpi": 96,
    "mipmap-xxhdpi": 144,
    "mipmap-xxxhdpi": 192,
}

# Adaptive foreground sizes (108dp canvas)
fg_sizes = {
    "mipmap-mdpi": 108,
    "mipmap-hdpi": 162,
    "mipmap-xhdpi": 216,
    "mipmap-xxhdpi": 324,
    "mipmap-xxxhdpi": 432,
}

def make_round(im):
    w, h = im.size
    mask = Image.new("L", (w, h), 0)
    d = ImageDraw.Draw(mask)
    d.ellipse((0, 0, w - 1, h - 1), fill=255)
    out = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    out.paste(im, (0, 0), mask)
    return out

for folder, sz in sizes.items():
    out_dir = os.path.join(RES, folder)
    os.makedirs(out_dir, exist_ok=True)
    sq = base.resize((sz, sz), Image.LANCZOS)
    sq.save(os.path.join(out_dir, "ic_launcher.png"), "PNG")
    make_round(sq).save(os.path.join(out_dir, "ic_launcher_round.png"), "PNG")

for folder, fsz in fg_sizes.items():
    out_dir = os.path.join(RES, folder)
    os.makedirs(out_dir, exist_ok=True)
    canvas = Image.new("RGBA", (fsz, fsz), (11, 22, 40, 255))
    inner = int(fsz * 0.72)
    fg = base.resize((inner, inner), Image.LANCZOS)
    offset = (fsz - inner) // 2
    canvas.paste(fg, (offset, offset), fg)
    canvas.save(os.path.join(out_dir, "ic_launcher_foreground.png"), "PNG")

# Solid dark navy adaptive background XML
anydpi = os.path.join(RES, "values")
os.makedirs(anydpi, exist_ok=True)
bg_xml = os.path.join(anydpi, "ic_launcher_background.xml")
with open(bg_xml, "w", encoding="utf-8") as f:
    f.write('<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#0B1628</color>\n</resources>\n')

print("Patched all Android mipmap launcher icons successfully.")
