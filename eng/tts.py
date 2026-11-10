#!/usr/bin/env python3
"""Narration: lint script.json, synthesize per sentence with kokoro-onnx, assemble with
pause rules, write narration.wav (24 kHz mono) + timing.json.

usage: python3 eng/tts.py videos/<name> [--force] [--lint-only] [--no-vo]

Silent mode (no voiceover): script.json "voice": "none", or --no-vo / env NO_VO=1.
Beat timing then comes from each beat's "duration" (s); no narration is synthesized.
Each sentence keeps its "say" (for a later voiceover) and may carry "show" (on-screen
text, defaults to say), "at"/"end" (s from beat start). Lint checks reading pace.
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


# ---------- silent mode (no voiceover) ----------
READ_PER_WORD, READ_BASE = 0.4, 1.0   # on-screen text must stay >= 0.4 s/word + 1 s
EMOJI = re.compile("[\U0001F300-\U0001FAFF\u2600-\u27BF\uFE0F]")


def silent(script):
    if os.environ.get("NO_VO") == "1" or "--no-vo" in sys.argv:
        return True
    return str(script.get("voice", "")).lower() == "none"


def shown(s):
    return s.get("show", s["say"])


def silent_layout(script):
    """Beat/sentence times from explicit durations. Sentences without "at" are spread evenly."""
    cur, beats_out = 0.0, []
    for b in script["beats"]:
        if "duration" not in b:
            raise SystemExit(f"lint ERROR: silent mode needs \"duration\" on beat {b['id']}")
        d = float(b["duration"]); n = len(b["sentences"]); sents = []
        for j, s in enumerate(b["sentences"]):
            a = float(s["at"]) if "at" in s else d * j / max(n, 1) + (0.6 if j == 0 else 0)
            e = float(s["end"]) if "end" in s else (float(b["sentences"][j + 1]["at"]) if j + 1 < n and "at" in b["sentences"][j + 1] else d * (j + 1) / n)
            sents.append({"i": j, "say": s["say"], "sub": s.get("sub", s["say"]), "show": shown(s),
                          "start": round(cur + a, 3), "end": round(cur + min(e, d), 3)})
        beats_out.append({"id": b["id"], "kind": b["kind"], "sentences": sents, "start": round(cur, 3),
                          "end": round(cur + d, 3), "dur": round(d, 3), "speech_end": round(cur + d, 3)})
        cur += d
    return beats_out, round(cur, 3)


def lint_silent(script):
    """On-screen reading pace, banned characters, total word budget."""
    errs, warns = [], []
    try:
        beats_out, dur = silent_layout(script)
    except SystemExit as e:
        return [str(e).replace("lint ERROR: ", "")], warns, 0, 0.0
    words = 0
    for b, bo in zip(script["beats"], beats_out):
        for s, so in zip(b["sentences"], bo["sentences"]):
            where = f"{b['id']}[{so['i']}]"
            txt = re.sub(r"<[^>]+>", " ", shown(s))
            if not txt.strip():
                continue
            n = len(txt.split()); words += n
            need = READ_PER_WORD * n + READ_BASE
            have = so["end"] - so["start"]
            if have + 1e-6 < need:
                errs.append(f"{where}: on screen {have:.1f}s < {need:.1f}s needed for {n} words: {txt.strip()!r}")
            if re.search(r"[\u2014\u2013]", txt):
                errs.append(f"{where}: em/en dash in on-screen text")
            if EMOJI.search(txt):
                errs.append(f"{where}: emoji in on-screen text")
    lo, hi = script.get("wordBudget", [0, 10 ** 6])
    if not lo <= words <= hi:
        warns.append(f"on-screen words {words} outside budget {lo}-{hi}")
    return errs, warns, words, dur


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
    if silent(script):
        return main_silent(vdir, script)
    if script.get("beats") and any("duration" in b and "minDur" not in b for b in script["beats"]):
        # a silent script with the voice switched on: explicit durations become minimum beat lengths
        for b in script["beats"]:
            if "duration" in b and "minDur" not in b:
                b["minDur"] = float(b["duration"])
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


def main_silent(vdir, script):
    r = lint_silent(script)
    errs, warns = r[0], r[1]
    for w in warns:
        print("lint warn:", w)
    if errs:
        for e in errs:
            print("lint ERROR:", e)
        sys.exit(1)
    words, dur = r[2], r[3]
    print(f"lint ok (silent: {words} on-screen words, {dur:.1f}s)")
    if "--lint-only" in sys.argv:
        return
    os.makedirs(os.path.join(vdir, "build"), exist_ok=True)
    beats_out, duration = silent_layout(script)
    all_sents, all_cues, holds = [], [], []
    for i, (b, bo) in enumerate(zip(script["beats"], beats_out)):
        cues = []
        if i > 0 and not b.get("noWhoosh"):
            cues.append({"t": round(bo["start"] - 0.1, 3), "sfx": "whoosh", "auto": True})
        for c in b.get("cues", []):
            cues.append({"t": round(resolve_cue(c["at"], bo, bo["sentences"]), 3), "sfx": c["sfx"], **({"name": c["name"]} if "name" in c else {})})
        bo["cues"] = cues
        # intentional holds (exempt from the frozen-frame check): true = whole beat, or [[a,b]] from beat start
        st = b.get("stillOk")
        if st is True:
            holds.append([bo["start"], bo["end"]])
        elif st:
            holds += [[round(bo["start"] + a, 3), round(bo["start"] + e, 3)] for a, e in st]
        all_cues += [dict(c, beat=bo["id"]) for c in cues]
        all_sents += [dict(s, beat=bo["id"]) for s in bo["sentences"]]
    timing = {"voice": "none", "subtitles": False, "duration": duration, "fps": script.get("fps", 30), "words": words,
              "title": script.get("title", ""), "kicker": script.get("kicker", ""), "holds": holds,
              "beats": beats_out, "sentences": all_sents, "cues": sorted(all_cues, key=lambda c: c["t"])}
    if "sceneParams" in script:   # free-form knobs for the scene (only written when present, so other videos are unchanged)
        timing["sceneParams"] = script["sceneParams"]
    json.dump(timing, open(os.path.join(vdir, "timing.json"), "w"), indent=1)
    print(f"timing (silent): {duration:.2f}s, {words} on-screen words")
    for bo in beats_out:
        print(f"  beat {bo['id']:<10} {bo['kind']:<8} {bo['start']:6.2f} - {bo['end']:6.2f}  ({bo['dur']:.2f}s)")


if __name__ == "__main__":
    main()
