# Video contract (astronomy units 2-3)

Engine: /home/claude/explainer-video-engine/eng (read eng/README.md fully: script.json schema, lib.js API, checks).
Reference example: videos/rocket/script.json + scene.js (approved style; copy its structure).
Your video: videos/<name>/script.json + videos/<name>/scene.js. Run from /home/claude/explainer-video-engine:
  python3 eng/tts.py videos/<name> --lint-only
  bash eng/make.sh <name> --stills t1,t2,...      (tts + PNG stills; NEVER run the full render)

## Rules (approved by the student, do not break)
- English narration, Kokoro af_heart (engine default). 90-115 s total. <=135 wpm (lint checks).
- Beat template: hook -> picture(s) -> why -> result (+ exact formula card ~3 s+) -> optional (max 2 of: history on paper card, twist, mistake) -> trap (if given) -> summary.
- The LAST beat is kind "summary": one punchline sentence that gives the point of the section, with bigText on screen. Mandatory.
- Narrator tells the intuitive story; never spells a formula aloud. Result numbers may be said in words, intermediate numbers not. Short sentences, "..." and "?" welcome.
- Trap beat (kind "trap", <=20 s): trapCard with banner >=3 s, then right (green) and wrong (red) panels side by side, and one plain "why" sentence.
- Visual: no fixed panel. Mix shot types (full object, close-up with labels attached, big formula card). No shot longer than 15 s: use camPath cuts. Camera always moving. One formula on screen at a time. Real, tangible objects. Helper text >=28px and on screen >=3 s.
- Brightness: dark scenes need PNG stills mean 46-52 (post-pass lowers ~9). Use spaceBackground + nebula like rocket. Check with: python3 -c "from PIL import Image,ImageStat;import sys;[print(f,round(ImageStat.Stat(Image.open(f).convert('L')).mean[0],1)) for f in sys.argv[1:]]" videos/<name>/build/stills/*.png
- Colors: orange #FB923C = property of the star (M, L, T, r), teal #2DD4BF = what we measure on Earth, purple #C4A8FF = geometry (angles, distances), yellow #FDE68A highlight.
- HOMEWORK: never use the numbers of the homework questions (listed in your brief). Teach the tool and the trap, not the answer.
- No em/en dashes anywhere (lint fails on them). No emojis.
- deterministic render(t): no Math.random/Date; use L.rng(seed) in setup.
- GLSL: do not name anything "patch".

## Deliverable
script.json + scene.js that lint ok and produce clean stills at: every beat start+1.5 s, every formula card, trap panels, summary. Look at your stills (Read the PNGs) and fix overlaps, empty frames, clipped labels, unreadable text, brightness. Then report: duration, wpm, beat list with times, still brightness values, anything uncertain. Do NOT render the full video, do NOT publish, do NOT touch project docs or memory.
