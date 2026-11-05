# Explainer video engine

Motion-graphics explainer videos (three.js + KaTeX in headless Chromium, Kokoro TTS narration, ffmpeg).
Used for Gilad's physics course pages (Gravity, General Astronomy 1).

## Start in a new session
```
git clone https://github.com/giladabelson/explainer-video-engine
cd explainer-video-engine && bash setup.sh
bash eng/make.sh <name> --stills 2,9      # quick check
bash eng/make.sh <name>                   # full render (~24 s per video second on 2 CPUs)
```
Long renders: list names in queue.txt and run `./queue.sh` in the background.

- Rules for every video: `CONTRACT.md`
- Engine API: `eng/README.md`
- Videos: `videos/<name>/script.json` + `scene.js` (rocket = approved reference)
- Storyboards: `briefs/`
