# Explainer video engine

Rules live in `../CONTRACT.md`. This file documents how to use the engine.

## Make a video

```
cd <repo root>
mkdir -p videos/<name>            # add script.json + scene.js
python3 eng/tts.py videos/<name> --lint-only      # lint narration
bash eng/make.sh <name> --stills 2,9,15.5         # tts + PNG stills in videos/<name>/build/stills/
bash eng/make.sh <name> --review                  # tts + scene lint + auto stills + brightness + contact sheet build/stills/_sheet.jpg, one PASS/FAIL line
bash eng/make.sh <name> [poster_s]                # full build (28.11.2026: rocket rendered at ~2.5 s per video second, ~9 min for a whole 100 s video)
bash eng/make.sh <name> --budget 600 [poster_s]   # render for at most 600 s; exit 3 = INCOMPLETE, rerun the same command to continue
```

New videos: start from `videos/smoke/` (script.json + scene.js), the reference for the current API.

Render resume: a full render keeps the frames already in `build/frames` when `build/frames.hash` matches
(timing.json hash + scene.js + lib.js/page.html/stage.css + render options); anything else wipes them. Only missing
frames are rendered (each written to a tmp name, then renamed), so a crashed or stopped render continues where it was.
`node eng/render.js <name> --budget <s>` stops cleanly after s seconds with exit code 3 ("INCOMPLETE, rerun to continue");
make.sh then stops before post/mux. Env `BUDGET=<s>` works too.

Output: `videos/<name>/out/<name>.mp4`, `<name>.jpg` (poster), `contact.jpg`, `qa.json`.
`SKIP_RENDER=1 bash eng/make.sh <name>` re-runs audio/post/mux/qa on existing frames.
TTS is cached twice: the whole script (hash in timing.json) and per sentence (`build/tts_cache`, key = spoken text + voice + speed),
so edits to cues, subtitles, gaps or holds re-synthesize nothing. `python3 eng/tts.py videos/<name> --force` to redo all.

Stages: `tts.py` (lint, kokoro af_heart 0.88, timing.json) -> `audio.py` (pad + sfx + ducking + loudnorm -16)
-> `render.js` (Chromium, 2 workers, CDP JPEG, MSAA off and nebula at low res by default: `--aa 1 --neb 0` restore the old slow path)
-> ffmpeg post (glow in gbrp, vignette, grain; two halves in parallel) + mux (x264 veryfast) -> size guard (crf +3 until < MAXMB, default 14.5)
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
- teaching tools (opt-in, used by videos/smoke):
  - `arrow(a, b, color=C.orange, width=6, head=0.45)`: shaft + V tip (V in the plane perpendicular to z); `.set(a2,b2)`, `.setOpacity(o)`, `.setColor(c)`.
  - `formulaBuild([{tex, at, note}], {from, to, pos='top', size=64, notes=[], dock})`: one card that builds the formula
    term by term; each `tex` is the formula so far (new term in `\textcolor{#FB923C}{...}`), crossfade 0.5 s at each `at`,
    optional note under each step; the LAST step is the full exact formula. Card is sized to the widest step.
  - `dock: {at, corner:'tl'|'tr', scale:0.45}` option of `formulaCard` and `formulaBuild`: at `at` the card glides (0.6 s)
    to that top corner at reduced size and stays until `to`, so the scene is visible again (it still counts as the one formula on screen).
  - `derivCard([{tex, why, at, hi}], {from, to, head, css})`: 1500 px card at the top, rows appear one by one at `at`:
    equation left, short plain reason right; `hi: true` = yellow equation. Counts as a formula for the lint.
  - `textStyle({label=36, sub=46, note=34})`: call first in setup: phone-friendly sizes for this video only (labels
    below `label` px are raised, subtitles and formula/derivation notes use `sub`/`note`). Not called = old sizes.
  - `compare({left, right, from, to, labels:[l,r], colors, gap=6, labelY=-2.2, size=36, center})`: puts two THREE groups
    side by side (x = -gap/2, +gap/2) with labels under each, for "what if I double M" shots. Add the returned group
    to the scene and call `.update(t)` in render (fade in/out 0.5 s; it owns the groups' opacity).
- colors `C.orange #FB923C, C.teal #2DD4BF, C.purple #C4A8FF, C.yellow #FDE68A, C.red, C.green`; CSS classes `c-or c-te c-pu c-ye c-re c-gr`.

## Checks before the long render
- `bash eng/make.sh <name> --review` (stills at beat starts, formula landings, history, summary, every 6 s; one contact sheet). Extra: `--stills t1,t2`.
- Profiling a slow scene: `node eng/prof.js <name> <t0> <nframes>` (env HIDE=sprite,points,lines,mesh to find the cost).
- Dark frames: aim for mean brightness 46-52 on PNG stills. The post-pass (glow + vignette) nets about -9
  (test video: stills 44-49 became 36 in the mp4), so stills at 44 end up close to the 35 floor. No near-empty frame at a shot start.
- Helper text 28px+, on screen 3 s+. One formula at a time. No shot longer than 15 s.
- `render.js --lint` (part of --review) also poses the scene every 0.5 s and warns when a fully shown label overlaps the
  subtitle zone (bottom 170 px, x 210-1710) or has opacity < 0.85. Warnings only.

## QA (qa.py)
Contact sheet every 4 s, freezedetect (n=0.0008, > 3 s outside `holds`), mean brightness 35-50 on dark scenes
(history/paper beats are measured separately), integrated LUFS -16 +-1, no silent tail, file < 15 MB.

## Setup (once)
`npm install three@0.170 katex@0.16 playwright-core` in eng/; `pip install kokoro-onnx soundfile --break-system-packages`;
`eng/models/kokoro-v1.0.onnx` + `voices-v1.0.bin` from GitHub release `model-files-v1.0` of thewh1teagle/kokoro-onnx.
Chrome: `/usr/bin/google-chrome` (override with `CHROME=`). GLSL: `patch` is reserved, do not use it as a name.
