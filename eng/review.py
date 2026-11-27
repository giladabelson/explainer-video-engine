#!/usr/bin/env python3
"""Review sheet for the stills of one video: brightness table + one contact sheet to Read.
usage: python3 eng/review.py videos/<name>      (after: node eng/render.js <name> --stills auto)
writes videos/<name>/build/stills/_sheet.jpg ; last line = one-line verdict ; exit 1 if lint errors or a frame is out of range.
Stills should be ~44-59 mean luminance (the post-pass lowers it by ~9 -> mp4 35-50); paper (history) frames are skipped.
"""
import glob, json, os, re, sys
from PIL import Image, ImageDraw, ImageFont, ImageStat

vdir = os.path.abspath(sys.argv[1]); name = os.path.basename(vdir)
sd = os.path.join(vdir, "build", "stills")
tj = json.load(open(os.path.join(vdir, "timing.json")))
lint = {"errors": [], "warns": []}
if os.path.exists(os.path.join(vdir, "build", "lint.json")):
    lint = json.load(open(os.path.join(vdir, "build", "lint.json")))
paper = [(b["start"], b["end"]) for b in tj["beats"] if b["kind"] == "history"]
files = sorted(glob.glob(os.path.join(sd, "s_*.png")))
if not files:
    print(f"REVIEW {name}: FAIL no stills in {sd}"); sys.exit(1)
try:
    font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 22)
except Exception:
    font = ImageFont.load_default()
TW, TH, COLS = 480, 270, 5
rows = (len(files) + COLS - 1) // COLS
sheet = Image.new("RGB", (COLS * (TW + 6) + 6, rows * (TH + 6) + 6), (20, 20, 20))
bad, ys = [], []
for i, f in enumerate(files):
    t = float(re.search(r"s_([\d.]+)\.png", f).group(1))
    im = Image.open(f).convert("RGB")
    y = ImageStat.Stat(im.convert("L")).mean[0]
    isp = any(a - 0.3 <= t <= b + 0.3 for a, b in paper)
    beat = next((b["id"] for b in tj["beats"] if b["start"] <= t < b["end"]), tj["beats"][-1]["id"])
    flag = ""
    if not isp:
        ys.append(y)
        if y < 40: flag = "DARK"
        elif y > 62: flag = "BRIGHT"
    if flag: bad.append(f"{t:g}s {flag} {y:.0f}")
    th = im.resize((TW, TH))
    d = ImageDraw.Draw(th)
    d.rectangle([0, 0, 300, 28], fill=(0, 0, 0))
    d.text((6, 2), f"{t:g}s {beat} L={y:.0f}{' PAPER' if isp else ''} {flag}", fill=(255, 120, 120) if flag else (255, 255, 255), font=font)
    sheet.paste(th, (6 + (i % COLS) * (TW + 6), 6 + (i // COLS) * (TH + 6)))
out = os.path.join(sd, "_sheet.jpg")
sheet.save(out, quality=80)
mean = sum(ys) / len(ys) if ys else 0
est = mean - 9
ok = not lint["errors"] and not bad and 35 <= est <= 50
print(f"REVIEW {name}: {'PASS' if ok else 'FAIL'} | {tj['duration']:.0f}s {tj['wpm']:.0f}wpm | {len(files)} stills, mean L {mean:.0f} "
      f"(mp4 est {est:.0f}, need 35-50), min {min(ys or [0]):.0f} max {max(ys or [0]):.0f} | scene lint {len(lint['errors'])} errors {len(lint['warns'])} warns"
      f"{' | frames: ' + ', '.join(bad) if bad else ''} | Read {out}")
sys.exit(0 if ok else 1)
