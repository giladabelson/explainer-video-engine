# Explainer video engine v2 (10.12.2026)

Run everything from the repo root (the folder that holds eng/ and videos/).
    python3 eng/tts.py videos/<name> --lint-only
    bash eng/make.sh <name> --review          # tts + auto stills + brightness + build/stills/_sheet.jpg + one verdict line
    bash eng/make.sh <name> --stills 2,9,15.5 # PNG stills in videos/<name>/build/stills/
    bash eng/make.sh <name> [poster_s]        # full build -> out/<name>.mp4 .jpg contact.jpg qa.json (resumes after a crash)
Stages: tts.py (lint, kokoro af_heart 0.88, per-sentence cache, timing.json) -> audio.py (pad + sfx + ducking + loudnorm -16)
-> render.js (Chromium swiftshader, 2 workers, MSAA, JPEG frames) -> ffmpeg post (quarter-res glow, vignette, light grain)
-> x264 crf 23 (raised automatically until < 14.5 MB) -> poster -> qa.py.
Measured: about 11 min render + 2.5 min post for a 110 s video on 2 CPU cores, no GPU.

## v2 changes
- Text jitter fix: labels are laid out at 2x and drawn with scale(0.5); fractional positions no longer make glyphs snap one by
  one. Measured on a slowly moving label: path error 0.23 -> 0.04 px rms. Cards and subtitles sit on whole pixels.
- formulaBuild: rows overlay in one grid cell, clean hand-over (old out 0.25 s, new in 0.2-0.6 s), faint previous row, dock.
- Subtitles on a soft dark plate (readable on bright scenes); camera drift smaller and the look point drifts with it.
- Glow lines: halos are drawn into their own layer with MAX blending on black, then added over the frame (page.html).
  Neighbouring segment caps no longer double up, so curves have no beads.
- New: grid, lightCone, fillPoly, eventDot.ping, glowLine.draw(p,p0) and .tip(p), countUp, sfx rise and thud, beat kinds build/check.
- Post-pass glow computed at quarter resolution (same look, much faster), grain 2 (was 5), crf 23 + tune film (sharper text).
- trapCard kept as a legacy helper only, so the older example videos still render.

## script.json
{ "title", "kicker", "padRoot": 55, "holds": [[a,b]], "beats": [ { "id", "kind", "sentences": [ { "say", "sub", "tts", "reveal", "gap" } ],
  "cues": [ { "at": 0 | "1e" | "2+0.4" | "3.5s", "sfx": "whoosh|tick|chime|pulse|rise|thud" } ], "hold", "minDur", "noWhoosh" } ] }
- say: spoken; lint rejects digits, symbols, dashes, "pi", "over", "times". Numbers as words. "..." = 0.35 s pause.
- sub: subtitle (digits, $KaTeX$ allowed, <=110 chars). tts: pronunciation override. reveal: +0.6 s before the sentence.
Pauses: 0.8 s lead-in, 1.0 s between sentences, 1.25 s between beats, 1.0 s tail.

## scene.js
    import * as L from '/eng/lib.js';
    export function setup(ctx) { L.textStyle(); /* build objects, labels, cards once */ }
    export function render(t, ctx) { /* set every object from t only */ }
ctx = { THREE, lib, scene, camera, renderer, timing, W, H }. ctx.timing.beat(id) / .sent(id, i) give {start, end}.
Labels, cards and subtitles update automatically; objects with .update(t) (starfield, compare) must be called in render.
See ../CONTRACT.md for rules and the v2 helper list, and videos/rocket/scene.js for a full example.
