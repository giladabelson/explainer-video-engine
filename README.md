# Explainer Video Engine

A scripted pipeline that turns a JSON narration script plus a small three.js scene file into a finished motion-graphics explainer video, with synthetic narration, sound effects, subtitles and automated QA. Built for short physics and astronomy explainers (90 to 115 seconds each).

## Features

- Declarative `script.json`: beats (hook, picture, why, result, summary; trap only on request), sentences, cues, subtitles
- Offline text-to-speech (Kokoro) with a narration linter (words per minute, banned characters)
- Deterministic 3D scenes in three.js with KaTeX formula cards, labels, camera paths
- Headless Chromium frame capture, ffmpeg post-processing (glow, vignette, grain) and muxing
- Audio mix with pad, sound effects, ducking and loudness normalization
- QA pass: freeze-frame detection, brightness checks, contact sheet and poster frame
- Render queue for long batches

## How it works

```mermaid
flowchart LR
  A[script.json + scene.js] --> B[tts.py: lint + Kokoro narration + timing.json]
  B --> C[audio.py: pad, sfx, ducking, loudnorm]
  B --> D[render.js: Chromium frame capture]
  D --> E[ffmpeg post: glow, vignette, grain]
  C --> F[ffmpeg mux]
  E --> F
  F --> G[mp4 + poster]
  G --> H[qa.py: checks + contact sheet]
```

## Stack

Node.js, three.js, KaTeX, Playwright (Chromium), Python, kokoro-onnx, ffmpeg.

## Run

```
git clone https://github.com/giladabelson/explainer-video-engine
cd explainer-video-engine
# optional: export CHROME=/path/to/chrome   (see .env.example)
bash setup.sh             # installs npm and pip deps, downloads TTS model files
bash eng/make.sh rocket --stills 2,9      # quick stills check
bash eng/make.sh rocket                   # full render
```

Needs ffmpeg and Google Chrome or Chromium on the machine. For long batches, list video names in `queue.txt` and run `./queue.sh`.

Layout: `eng/` engine, `videos/<name>/` script and scene per video, `briefs/` storyboards, `CONTRACT.md` style rules, `eng/README.md` engine API, `STUDY-UNITS.md` how the study-unit pages that embed these videos are built.

Version: v2 (10.12.2026). See `eng/README.md` for what changed. Quick check after setup: `bash eng/make.sh rocket --review` should end in `REVIEW PASS`.

## Note

Built by directing AI coding agents (Claude Code); I own the spec, architecture, testing and deployment.
