#!/usr/bin/env python3
"""review: brightness per still, one contact sheet (build/stills/_sheet.jpg), one verdict line."""
import glob, json, os, sys
from PIL import Image, ImageStat, ImageDraw
vd = sys.argv[1]; st = os.path.join(vd, "build", "stills")
fs = sorted(f for f in glob.glob(st + "/s_*.png"))
t = json.load(open(os.path.join(vd, "timing.json")))
paper = [(b["start"], b["end"]) for b in t["beats"] if b["kind"] == "history"]
rows, fails = [], []
thumbs = []
for f in fs:
    tt = float(os.path.basename(f)[2:-4]); im = Image.open(f).convert("L")
    y = ImageStat.Stat(im).mean[0]; ispaper = any(a <= tt <= b for a, b in paper)
    beat = next((b["id"] for b in t["beats"] if b["start"] <= tt < b["end"]), "?")
    flag = ""
    if not ispaper and y < 40: flag = "DARK"
    if not ispaper and y > 62: flag = "BRIGHT"
    if flag: fails.append(f"{tt:.1f}s {beat} {flag} {y:.0f}")
    rows.append(f"  {tt:7.2f}  {beat:<12} {y:5.1f} {'paper' if ispaper else ''} {flag}")
    th = Image.open(f).convert("RGB").resize((480, 270)); d = ImageDraw.Draw(th); d.rectangle([0, 0, 150, 24], fill=(0, 0, 0)); d.text((4, 5), f"{tt:.1f}s {beat}", fill=(255, 255, 0)); thumbs.append(th)
cols = 4; R = (len(thumbs) + cols - 1) // cols
sheet = Image.new("RGB", (cols * 484, R * 274), (20, 20, 20))
for i, th in enumerate(thumbs): sheet.paste(th, ((i % cols) * 484, (i // cols) * 274))
sheet.save(os.path.join(st, "_sheet.jpg"), quality=82)
print("\n".join(rows))
dark = [ImageStat.Stat(Image.open(f).convert("L")).mean[0] for f in fs]
print(f"REVIEW {'PASS' if not fails else 'FAIL'}: {t['duration']:.1f}s, {t['wpm']} wpm, {len(fs)} stills, mean {sum(dark)/len(dark):.1f}" + ("" if not fails else " | " + "; ".join(fails)))
sys.exit(0 if not fails else 1)
