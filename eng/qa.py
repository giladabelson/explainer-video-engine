#!/usr/bin/env python3
"""QA: contact sheet every 4 s, freezedetect, mean brightness, LUFS, size, duration.
usage: python3 eng/qa.py videos/<name>     -> videos/<name>/out/qa.json + contact.jpg ; exit 1 on fail
Deliberate holds: script.json "holds": [[start_s, end_s], ...] are exempt from the freeze rule,
and so are the per-beat "stillOk" holds that tts.py resolves into timing.json "holds".
A video's theme.json may set "qa": {"brightness": [lo, hi]} (default 35-50, e.g. for a dark UI theme).
"""
import json, os, re, subprocess, sys

def run(cmd):
    return subprocess.run(cmd, capture_output=True, text=True)

def main():
    vdir = os.path.abspath(sys.argv[1]); name = os.path.basename(vdir)
    out = os.path.join(vdir, "out"); mp4 = os.path.join(out, f"{name}.mp4")
    script = json.load(open(os.path.join(vdir, "script.json")))
    holds = script.get("holds", [])
    timing = json.load(open(os.path.join(vdir, "timing.json")))
    holds = holds + timing.get("holds", [])
    tpath = os.path.join(vdir, "theme.json")
    blo, bhi = (json.load(open(tpath)).get("qa", {}).get("brightness", [35, 50])) if os.path.exists(tpath) else (35, 50)
    dur = float(run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", mp4]).stdout)
    size_mb = os.path.getsize(mp4) / 1e6
    n = int(dur // 4) + 1; cols = 4; rows = (n + cols - 1) // cols
    run(["ffmpeg", "-v", "error", "-y", "-i", mp4, "-vf", f"fps=1/4,scale=480:-1,tile={cols}x{rows}:padding=4", "-frames:v", "1",
         os.path.join(out, "contact.jpg")])
    fr = run(["ffmpeg", "-v", "info", "-i", mp4, "-vf", "freezedetect=n=0.0008:d=3", "-map", "0:v", "-f", "null", "-"]).stderr
    starts = [float(x) for x in re.findall(r"freeze_start: ([\d.]+)", fr)]
    ends = [float(x) for x in re.findall(r"freeze_end: ([\d.]+)", fr)] + [dur] * 9
    freezes = []
    for s, e in zip(starts, ends):
        if not any(s >= a - 0.5 and e <= b + 0.5 for a, b in holds):
            freezes.append([round(s, 2), round(e, 2)])
    st = run(["ffmpeg", "-v", "error", "-i", mp4, "-vf", "fps=2,signalstats,metadata=print:key=lavfi.signalstats.YAVG:file=-", "-f", "null", "-"]).stdout
    ys = [float(v) for v in re.findall(r"YAVG=([\d.]+)", st)]
    paper = [(b["start"], b["end"]) for b in timing["beats"] if b["kind"] == "history"]
    inpaper = lambda t: any(a - 0.3 <= t <= b + 0.3 for a, b in paper)
    dark = [y for i, y in enumerate(ys) if not inpaper(i / 2)] or ys
    light = [y for i, y in enumerate(ys) if inpaper(i / 2)]
    ymean = sum(dark) / len(dark)
    ln = run(["ffmpeg", "-v", "info", "-i", mp4, "-af", "ebur128=peak=true", "-f", "null", "-"]).stderr
    lufs = float(re.findall(r"I:\s+(-?[\d.]+) LUFS", ln)[-1])
    # silent tail check: last 1.5 s RMS
    tail = run(["ffmpeg", "-v", "info", "-sseof", "-1.5", "-i", mp4, "-af", "volumedetect", "-f", "null", "-"]).stderr
    tail_db = float((re.findall(r"mean_volume: (-?[\d.]+) dB", tail) or ["-99"])[0])
    res = {"duration": round(dur, 2), "size_mb": round(size_mb, 2), "brightness_mean": round(ymean, 1),
           "brightness_all": round(sum(ys) / len(ys), 1), "brightness_paper": round(sum(light) / len(light), 1) if light else None,
           "brightness_min": round(min(dark), 1), "brightness_max": round(max(dark), 1), "lufs": lufs, "tail_db": tail_db,
           "freezes": freezes, "contact_sheet": os.path.join(out, "contact.jpg")}
    fails = []
    if size_mb >= 15: fails.append("size >= 15 MB")
    if not (blo <= ymean <= bhi): fails.append(f"mean brightness {ymean:.1f} outside {blo}-{bhi}")
    if abs(lufs + 16) > 1.0: fails.append(f"LUFS {lufs} not -16 +-1")
    if freezes: fails.append(f"freezes > 3 s: {freezes}")
    if tail_db < -45: fails.append(f"silent tail ({tail_db} dB)")
    res["pass"] = not fails; res["fails"] = fails
    json.dump(res, open(os.path.join(out, "qa.json"), "w"), indent=1)
    print(json.dumps(res, indent=1))
    sys.exit(0 if not fails else 1)

if __name__ == "__main__":
    main()
