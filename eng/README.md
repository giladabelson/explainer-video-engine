# Explainer video engine

Rules live in `../CONTRACT.md`. This file documents how to use the engine.

## Make a video

```
cd /home/claude/video
mkdir -p videos/<name>            # add script.json + scene.js
python3 eng/tts.py videos/<name> --lint-only      # lint narration
bash eng/make.sh <name> --stills 2,9,15.5         # tts + PNG stills in videos/<name>/build/stills/
bash eng/make.sh <name> [poster_s]                # full build (render once: test video took 24 s of render per video second on 2 shared CPUs)
```

Output: `videos/<name>/out/<name>.mp4`, `<name>.jpg` (poster), `contact.jpg`, `qa.json`.
`SKIP_RENDER=1 bash eng/make.sh <name>` re-runs audio/post/mux/qa on existing frames.
TTS is cached by a hash of script.json; `python3 eng/tts.py videos/<name> --force` to redo.

Stages: `tts.py` (lint, kokoro af_heart 0.88, timing.json) -> `audio.py` (pad + sfx + ducking + loudnorm -16)
-> `render.js` (Chromium, 2 workers, CDP JPEG) -> ffmpeg post (glow in gbrp, vignette, grain) + mux (x264 veryfast)
-> poster -> `qa.py`.

## script.json

```json
{
  "title": "Why moving clocks run slow",        // shown by titleBlock()
  "kicker": "Gravity · Lecture 2 · Part B",
  "padRoot": 55,                                 // ambient pad root Hz (optional)
  "holds": [[40.0, 44.5]],                       // deliberate still frames, exempt from freeze QA
  "beats": [
    {
      "id": "hook",                              // unique, used by scene.js: ctx.timing.beat("hook")
      "kind": "hook",                            // hook|picture|why|result|trap|history|twist|mistake|summary
      "sentences": [
        { "say": "This clock ticks once a second... but what if it moves?" },
        { "say": "Einstein saw this in nineteen oh five.", "sub": "Einstein saw this in 1905." },
        { "say": "So it is slower.", "tts": "So it is slow-er.", "reveal": true }
      ],
      "cues": [ { "at": 0, "sfx": "tick" }, { "at": "1e", "sfx": "chime" }, { "at": "2.5s", "sfx": "pulse" } ],
      "hold": 1.2,                               // extra silence after the last sentence (s)
      "minDur": 6.0,                             // pad the beat so it lasts at least this long
      "noWhoosh": false                          // suppress the automatic whoosh at this beat's start
    }
  ]
}
```

Sentence fields:
- `say`: what is spoken. Lint rejects digits, symbols, em/en dashes, and the words "pi", "over", "times".
  Write numbers as words. Use "..." for a short pause (0.35 s) and "?" for questions.
- `sub`: subtitle text (defaults to `say`). Digits, symbols and `$...$` KaTeX allowed. Max ~110 chars (2 lines).
- `tts`: pronunciation override sent to the voice instead of `say` (lint applies to it).
- `reveal`: `true` adds 0.6 s silence before the sentence (or a number in s, 0.5-0.8).
- `gap`: override the silence before this sentence (s).

Pauses: 0.8 s lead-in, 1.0 s between sentences, 1.25 s between beats, 1.0 s tail. Lint fails above 135 wpm (overall).

Cue `at` forms: `2` = start of sentence 2; `"2+0.4"` / `"2-0.3"` = offset from that start; `"2e"` = end of
sentence 2 (`"2e+0.2"`); `"3.5s"` = seconds after the beat start. `sfx`: `whoosh | tick | chime | sting | pulse`.
Automatic: whoosh at every beat change, sting at the start of a `trap` beat (unless the beat cues its own).

## timing.json (written by tts.py)

`duration`, `wpm`, `beats[] {id, kind, start, end, dur, sentences[] {i, say, sub, start, end}, cues[] {t, sfx}}`,
flat `sentences[]` and `cues[]`. Beat boundaries sit in the middle of the gap before the beat's first sentence.

## scene.js

```js
import * as L from '/eng/lib.js';
export function setup(ctx) { /* build objects, labels, cards once */ }
export function render(t, ctx) { /* set every object from t only: deterministic, no Date/Math.random */ }
```
`ctx = { THREE, lib, scene, camera, renderer, tj, timing, W, H }`. `ctx.timing.beat(id)` / `.sent(id, i)` give
`{start, end}`. Subtitles, labels and cards update automatically. 3D objects with `.update()` (starfield, clock)
are not: call them in render (videos/rocket/scene.js shows the pattern).

lib.js:
- timing/easing: `fade(t,a,b,f)`, `prog`, `easeInOut`, `easeOut`, `backOut`, `smooth`, `bounce(t,period)`, `rng(seed)`
- camera: `camPath([{t,pos,look,fov,ease:'inout'|'out'|'linear'|'cut'}])`, `applyCam(camera, state, t, drift)`
  (always adds a slow drift, so the camera never stops). `ease:'cut'` = hard cut to a new shot.
- background: `starfield(n, r, seed)` (call `.update(t)`), `nebula(seed, n, spread)`, `spaceBackground()` (page default)
- lines: `glowLine(pts, {color,width,halo,dashed})` with `.draw(p)`, `.setPoints()`, `.setOpacity()`; `arcPoints`;
  `ribbon(A, B, {color, opacity})`; `glow(color, size, opacity)` sprite; `fadeGroup(group, o)`
- objects: `clock({r, rim, hand})` + `.update(seconds)` (ticking snap each second); `lightPulse({color,size})` + `.set(pos)`;
  `mirrors({w, h})`
- HTML overlay (camera locked: re-projected each frame with the same camera): `label(text, Vector3 | t=>Vector3, {from,to,color,size,anchor})`,
  `titleBlock(kicker, title, {from,to})`, `formulaCard(tex, {from,to,notes,pos,size})`,
  `trapCard({from, panelsAt, to, right:{label,tex,note}, wrong:{...}, why})` (banner >= 3 s before `panelsAt`, green right panel on the right),
  `paperCard({from,to,kicker,title,subtitle,lines:[{html,at}],svg})` (light paper history scene, subtitles turn dark),
  `bigText([{html,at}], {from,css,size})` for the summary punchline. `$...$` in any text = KaTeX.
- colors `C.orange #FB923C, C.teal #2DD4BF, C.purple #C4A8FF, C.yellow #FDE68A, C.red, C.green`; CSS classes `c-or c-te c-pu c-ye c-re c-gr`.

## Checks before the long render
- `bash eng/make.sh <name> --stills ...` at beat starts, formula landings, trap panels, history, summary.
- Dark frames: aim for mean brightness 46-52 on PNG stills. The post-pass (glow + vignette) nets about -9
  (test video: stills 44-49 became 36 in the mp4), so stills at 44 end up close to the 35 floor. No near-empty frame at a shot start.
- Helper text 28px+, on screen 3 s+. One formula at a time. No shot longer than 15 s.

## QA (qa.py)
Contact sheet every 4 s, freezedetect (n=0.0008, > 3 s outside `holds`), mean brightness 35-50 on dark scenes
(history/paper beats are measured separately), integrated LUFS -16 +-1, no silent tail, file < 15 MB.

## Setup (once)
`npm install three@0.170 katex@0.16 playwright-core` in eng/; `pip install kokoro-onnx soundfile --break-system-packages`;
`eng/models/kokoro-v1.0.onnx` + `voices-v1.0.bin` from GitHub release `model-files-v1.0` of thewh1teagle/kokoro-onnx.
Chrome: `/usr/bin/google-chrome` (override with `CHROME=`). GLSL: `patch` is reserved, do not use it as a name.

## Silent mode (no voiceover) and per-video theme

Turn on with `"voice": "none"` in script.json (or `NO_VO=1 bash eng/make.sh <name>`, or `tts.py --no-vo`).
- Every beat needs `"duration"` (s). Sentences keep `"say"` (the line a later voiceover will speak) and may add
  `"show"` (on-screen text, defaults to `say`), `"at"` / `"end"` (seconds from beat start; default: spread evenly).
- `tts.py` synthesizes nothing; it lints and writes timing.json with `"voice": "none"`, `"subtitles": false`,
  `sentences[].show`. Lint: each on-screen line must stay >= 0.4 s per word + 1 s; no em/en dashes, no emojis;
  optional `"wordBudget": [lo, hi]` warns outside the range.
- No burned subtitles: the text is part of the design in scene.js (read `ctx.tj.sentences[].show`).
- `audio.py` skips ducking (nothing to duck under) and normalizes bed + sfx to -16 LUFS. `"music": "soft"`
  (optional `musicRoot`, `musicBpm`) gives a calm chord + felt-piano bed instead of the space pad.
- Studio music styles (stereo, mid-tempo, minor/dorian): `"music": "felt"` (D dorian, felt-piano motif over a
  muted 8th pulse), `"analog"` (A minor, filtered 16th arpeggio + sub), `"ambient"` (E dorian, glass plucks with
  dotted-8th echo, soft kick from the drop). Optional `musicBpm`, `musicRoot` (tonic Hz), `musicDrop`, `musicEnd`
  (default: start of the last `summary` beat). The tempo is nudged so the drop and `musicEnd` fall on downbeats; the
  2nd and 3rd beats after the drop become a "breath" and a "full" section; the cadence resolves on `musicEnd`.
  `"sfxSet": "soft"` swaps pop/hit/riser for a key-tuned felt tap, a low thud and a reversed-piano swell
  (click and typing unchanged). Existing styles and sfx are bit-identical.
- Intentional holds: beat `"stillOk": true` (whole beat) or `[[a, b], ...]` (s from beat start) are written to
  timing.json `holds` and exempt from the frozen-frame check. All other QA checks are unchanged.
- Voice later: drop `"voice": "none"` and the same script runs through Kokoro af_heart; each beat's `duration`
  becomes its `minDur`, so scene.js timings that use `ctx.timing.beat(id)` keep working.

`videos/<name>/theme.json` (optional; videos without it render exactly as before):
```json
{ "background": "#0f1117", "fonts": ["manrope", "inter", "jetbrains-mono"], "stylesheet": "style.css",
  "css": { "--accent": "#2EA9B0" }, "palette": { "teal": "#2EA9B0" }, "post": "clean", "qa": { "brightness": [15, 50] } }
```
Fonts are loaded from `eng/node_modules/@fontsource/*` (no network) and the render fails if any weight did not load.
`post: "clean"` replaces glow + strong vignette with a light vignette and faint grain (sharp UI text).
`qa.brightness` sets the allowed mean-brightness range for this video (default 35-50).

Tests: `bash tests/compat.sh baseline <dir>` (on the old engine) then `bash tests/compat.sh check <dir>`
(existing videos byte-identical: timing, mix, stills, frames); `bash tests/silent.sh` (silent mode end to end).

### Text shimmer (lesson from the Labot video)
Frames are rendered by several Chromium workers that take turns (frame n -> worker n % WORKERS). Anything that keeps
a compositor layer alive after its animation (`will-change`, a lingering `filter: blur(0px)`, an idle 3D drift)
can end up rasterized slightly differently in each worker, so static text flickers from frame to frame in the mp4.
Rules: no `will-change` in video CSS, set `transform`/`filter` to `none` once an element has settled, no sub-pixel
idle motion behind or on text (slow drifts, moving background blobs), and no temporal grain on UI shots.
Check: consecutive frames inside a hold must be identical (`build/frames`, |diff| > 20 on 0 pixels).
`theme.json` `"encode": {"crf", "maxrate", "bufsize", "preset", "tune", "x264"}` overrides the x264 settings per video.
