#!/usr/bin/env python3
"""Narration: lint script.json, synthesize per sentence with kokoro-onnx, assemble with
pause rules, write narration.wav (24 kHz mono) + timing.json.

usage: python3 eng/tts.py videos/<name> [--force] [--lint-only]
"""
import hashlib, json, re, sys, os
import numpy as np

ENG = os.path.dirname(os.path.abspath(__file__))
SR = 24000
VOICE, SPEED, LANG = "af_heart", 0.88, "en-us"

# pause rules (PIPELINE.md)
LEAD = 0.8          # silence before first sentence
GAP_SENT = 1.0      # between sentences
GAP_BEAT = 1.25     # between beats
REVEAL = 0.6        # extra before a reveal sentence (0.5-0.8)
ELLIPSIS = 0.35     # inside a sentence at "..."
TAIL = 1.0          # after last sentence
MAX_WPM = 135
KINDS = {"hook", "picture", "why", "result", "trap", "history", "twist", "mistake", "summary"}

BAD_SPOKEN = [
    (r"\bpi\b", "spoken 'pi'"), (r"\bover\b", "spoken 'over'"), (r"\btimes\b", "spoken 'times'"),
    (r"\d", "digit"), (r"[=+*/^_\\<>%$&#@{}\[\]|~]", "symbol"), (r"(?<![A-Za-z])-|-(?![A-Za-z])", "symbol '-'"),
    (r"[—–]", "em/en dash"),
]
WARN_SPOKEN = [(r"\bsquared\b", "'squared' (formula spelled aloud?)"), (r"\bequals\b", "'equals' (formula spelled aloud?)"),
               (r"\bsub\b|\bsuperscript\b|\bmu nu\b", "index spelled aloud")]


def spoken(s):
    return s.get("tts") or s["say"]


def lint(script):
    errs, warns = [], []
    beats = script["beats"]
    kinds = [b["kind"] for b in beats]
    for k in kinds:
        if k not in KINDS:
            errs.append(f"unknown beat kind '{k}'")
    for need in ("hook", "summary"):
        if need not in kinds:
            warns.append(f"template: no '{need}' beat")
    if kinds and kinds[-1] != "summary":
        warns.append("last beat should be 'summary'")
    ids = [b["id"] for b in beats]
    if len(set(ids)) != len(ids):
        errs.append("duplicate beat ids")
    for b in beats:
        for j, s in enumerate(b["sentences"]):
            where = f"{b['id']}[{j}]"
            sp = spoken(s)
            for rx, msg in BAD_SPOKEN:
                if re.search(rx, sp, re.I if rx.startswith(r"\b") else 0):
                    errs.append(f"{where}: {msg} in spoken text: {sp!r}")
            for rx, msg in WARN_SPOKEN:
                if re.search(rx, sp, re.I):
                    warns.append(f"{where}: {msg}")
            sub = s.get("sub", s["say"])
            if re.search(r"[—–]", sub):
                errs.append(f"{where}: em/en dash in subtitle")
            if len(sub) > 110:
                warns.append(f"{where}: subtitle {len(sub)} chars (max 2 lines ~110)")
            if len(sp.split()) > 16:
                warns.append(f"{where}: long sentence ({len(sp.split())} words)")
    return errs, warns


def synth(k, text):
    """Synthesize one sentence; '...' becomes a fixed short pause."""
    parts = [p.strip() for p in re.split(r"\.\.\.|…", text) if p.strip()]
    out = []
    for i, p in enumerate(parts):
        if i < len(parts) - 1 and not p.endswith(("?", "!", ".", ",")):
            p = p + ","
        a, sr = k.create(p, voice=VOICE, speed=SPEED, lang=LANG)
        assert sr == SR
        a = trim(a)
        out.append(a)
        if i < len(parts) - 1:
            out.append(np.zeros(int(ELLIPSIS * SR), np.float32))
    return np.concatenate(out)


def trim(a, thr=0.004):
    idx = np.where(np.abs(a) > thr)[0]
    if len(idx) == 0:
        return a
    s, e = max(0, idx[0] - int(0.02 * SR)), min(len(a), idx[-1] + int(0.06 * SR))
    return a[s:e]


def resolve_cue(at, beat, sents):
    """at: int -> sentence start; 'Ne' -> sentence N end; 'N+x' -> sentence N start + x;
    'x s' / 'xs' -> seconds after beat start; float -> seconds after beat start."""
    if isinstance(at, bool):
        raise ValueError(at)
    if isinstance(at, int):
        return sents[at]["start"]
    if isinstance(at, float):
        return beat["start"] + at
    a = str(at).strip()
    m = re.fullmatch(r"(-?[\d.]+)\s*s", a)
    if m:
        return beat["start"] + float(m.group(1))
    m = re.fullmatch(r"(\d+)e([+-][\d.]+)?", a)
    if m:
        return sents[int(m.group(1))]["end"] + float(m.group(2) or 0)
    m = re.fullmatch(r"(\d+)([+-][\d.]+)?", a)
    if m:
        return sents[int(m.group(1))]["start"] + float(m.group(2) or 0)
    raise ValueError(f"bad cue time {at!r}")


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    vdir = os.path.abspath(args[0])
    script = json.load(open(os.path.join(vdir, "script.json")))
    errs, warns = lint(script)
    for w in warns:
        print("lint warn:", w)
    if errs:
        for e in errs:
            print("lint ERROR:", e)
        sys.exit(1)
    print("lint ok")
    if "--lint-only" in sys.argv:
        return
    os.makedirs(os.path.join(vdir, "build"), exist_ok=True)
    wav = os.path.join(vdir, "build", "narration.wav")
    tpath = os.path.join(vdir, "timing.json")
    h = hashlib.sha1(json.dumps(script, sort_keys=True).encode() + f"{VOICE}{SPEED}{LEAD}{GAP_SENT}{GAP_BEAT}{REVEAL}{ELLIPSIS}{TAIL}".encode()).hexdigest()
    if "--force" not in sys.argv and os.path.exists(wav) and os.path.exists(tpath):
        if json.load(open(tpath)).get("hash") == h:
            print("tts: cached (script unchanged)")
            return

    import soundfile as sf
    from kokoro_onnx import Kokoro
    k = Kokoro(os.path.join(ENG, "models", "kokoro-v1.0.onnx"), os.path.join(ENG, "models", "voices-v1.0.bin"))

    chunks, cur = [], 0.0
    beats_out, all_sents, all_cues = [], [], []
    words = 0
    speech = 0.0
    nb = len(script["beats"])
    for bi, b in enumerate(script["beats"]):
        sents = []
        for j, s in enumerate(b["sentences"]):
            gap = (LEAD if bi == 0 else GAP_BEAT) if j == 0 else GAP_SENT
            if s.get("gap") is not None:
                gap = float(s["gap"])
            rv = s.get("reveal")
            if rv:
                gap += REVEAL if rv is True else float(rv)
            chunks.append(np.zeros(int(round(gap * SR)), np.float32))
            cur += gap
            text = spoken(s)
            a = synth(k, text)
            print(f"  {b['id']}[{j}] {len(a)/SR:5.2f}s  {text}")
            st = cur
            chunks.append(a)
            cur += len(a) / SR
            words += len(text.split())
            speech += len(a) / SR
            sents.append({"i": j, "say": s["say"], "sub": s.get("sub", s["say"]), "start": round(st, 3), "end": round(cur, 3)})
        hold = float(b.get("hold", 0))
        if b.get("minDur"):
            # make the beat (first speech to end) at least minDur long
            hold = max(hold, float(b["minDur"]) - (cur - sents[0]["start"]) - GAP_BEAT / 2)
        if hold > 0:
            chunks.append(np.zeros(int(round(hold * SR)), np.float32))
            cur += hold
        beats_out.append({"id": b["id"], "kind": b["kind"], "sentences": sents, "speech_end": round(cur, 3)})
    chunks.append(np.zeros(int(TAIL * SR), np.float32))
    cur += TAIL
    duration = round(cur, 3)

    # beat boundaries: midpoint of the gap before the first sentence
    for i, bo in enumerate(beats_out):
        if i == 0:
            bo["start"] = 0.0
        else:
            prev_end = beats_out[i - 1]["speech_end"]
            bo["start"] = round(prev_end + (bo["sentences"][0]["start"] - prev_end) * 0.5, 3)
    for i, bo in enumerate(beats_out):
        bo["end"] = beats_out[i + 1]["start"] if i + 1 < nb else duration
        bo["dur"] = round(bo["end"] - bo["start"], 3)
    # cues: auto whoosh on beat change, sting at trap; plus script cues
    for i, (b, bo) in enumerate(zip(script["beats"], beats_out)):
        cues = []
        if i > 0 and not b.get("noWhoosh"):
            cues.append({"t": round(bo["start"] - 0.1, 3), "sfx": "whoosh", "auto": True})
        if b["kind"] == "trap" and not any(c.get("sfx") == "sting" for c in b.get("cues", [])):
            cues.append({"t": round(bo["start"] + 0.25, 3), "sfx": "sting", "auto": True})
        for c in b.get("cues", []):
            cues.append({"t": round(resolve_cue(c["at"], bo, bo["sentences"]), 3), "sfx": c["sfx"], **({"name": c["name"]} if "name" in c else {})})
        bo["cues"] = cues
        all_cues += [dict(c, beat=bo["id"]) for c in cues]
        all_sents += [dict(s, beat=bo["id"]) for s in bo["sentences"]]

    audio = np.concatenate(chunks)
    peak = float(np.max(np.abs(audio))) or 1.0
    audio = (audio / peak * 0.89).astype(np.float32)
    sf.write(wav, audio, SR, subtype="PCM_16")
    wpm = words / (duration / 60)
    timing = {"hash": h, "duration": duration, "fps": script.get("fps", 30), "words": words,
              "wpm": round(wpm, 1), "speech_wpm": round(words / (speech / 60), 1),
              "title": script.get("title", ""), "kicker": script.get("kicker", ""),
              "beats": beats_out, "sentences": all_sents, "cues": sorted(all_cues, key=lambda c: c["t"])}
    json.dump(timing, open(tpath, "w"), indent=1)
    print(f"tts: {duration:.2f}s, {words} words, {wpm:.0f} wpm overall ({timing['speech_wpm']} while speaking)")
    for bo in beats_out:
        print(f"  beat {bo['id']:<10} {bo['kind']:<8} {bo['start']:6.2f} - {bo['end']:6.2f}  ({bo['dur']:.2f}s)")
    if wpm > MAX_WPM:
        print(f"lint ERROR: {wpm:.0f} wpm > {MAX_WPM}")
        sys.exit(1)


if __name__ == "__main__":
    main()
