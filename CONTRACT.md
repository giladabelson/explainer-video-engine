# Video contract (gravity + astronomy)

Engine: eng/ in this repo (read eng/README.md fully: script.json schema, lib.js API, checks). All commands run from the repo root.
Reference example for NEW videos: videos/smoke/script.json + scene.js (preamble, one stage per beat, camera cuts, arrow,
formulaBuild + dock, derivCard, textStyle, compare, bigText). videos/rocket shows the approved look of a full-length video.
Your video: videos/<name>/script.json + videos/<name>/scene.js.
  python3 eng/tts.py videos/<name> --lint-only     (schema, cue and wording checks, no audio)
  bash eng/make.sh <name> --review                 (tts + scene lint + auto stills + brightness + contact sheet, ONE verdict line, ~30 s)
  bash eng/make.sh <name> --stills t1,t2,...       (extra PNG stills at chosen times)
NEVER run the full render yourself; the session runs it in the background queue.

## Rules (approved by the student, do not break)
- English narration, Kokoro af_heart (engine default). 90-115 s total. <=135 wpm overall (lint error) and no beat over 140 wpm (tts warns per beat).
- NO exam-trap beat (dropped by the student on 24.11.2026) unless the brief explicitly asks for one.
- The point of every video (26.11.2026): explain the math with intuition: what each mathematical operation means and why the formula looks the way it does. Use the beat template below.
- The LAST beat is kind "summary": one punchline sentence that gives the point of the section, with bigText on screen. The summary picture should animate the claim, not only print it. Mandatory.
- Narrator tells the intuitive story; never spells a formula aloud. Result numbers may be said in words, intermediate numbers not. Short sentences, "..." and "?" welcome.
- Call L.textStyle() first in setup (phone-friendly text sizes).
- Visual: no fixed panel. Mix shot types (full object, close-up with labels attached, big formula card). No shot longer than 15 s: use camPath cuts. Camera always moving. A new visual event at least every 6-8 s. One formula on screen at a time. Real, tangible objects. Helper text >=28px and on screen >=3 s, fully opaque (no faint labels). Labels must not touch the subtitle zone (bottom ~150 px).
- Brightness: dark scenes need PNG stills mean 46-52 (post-pass lowers ~9). Use spaceBackground + nebula like rocket. --review prints the table.
- Colors: orange #FB923C = property of the star / upper index, teal #2DD4BF = what we measure on Earth / lower index, purple #C4A8FF = geometry or world line, yellow #FDE68A highlight. Color a symbol in the formula the same as its object in the scene.
- HOMEWORK: never use the numbers of the homework questions (listed in your brief). Teach the tool, not the answer.
- No em/en dashes anywhere (lint fails on them). No emojis.
- deterministic render(t): no Math.random/Date; use L.rng(seed) in setup.
- GLSL: do not name anything "patch".

## Beat template (storyboard and script.json)
1 hook (<=8 s): a real object or event + one question. One picture, no formula.
2 history or real-life example (<=12 s, optional): who needed this and why.
3 picture (<=12 s): the physical situation; every symbol that appears later gets a colored object on screen now.
4 build-up, one short beat per operation in the formula (power, root, ratio, constant factor, sign), 4-7 s each.
  On screen: L.formulaBuild (the formula grows term by term) or L.derivCard (one row per step). Never a finished card out of nowhere:
  - operation: what it is in the formula (e.g. 1/M^2)
  - picture: what changes in the scene when this quantity is doubled
  - because: one plain sentence with the reason, not the rule
  - label: 3 words on screen, same color as the symbol
5 result (3-5 s): the full formula card assembles from the pieces already shown (exact formula from the page), then docks
  (dock option) so the scene comes back. A "what if I double X" shot can use L.compare.
6 check (<=8 s, optional): one number said in words, one picture that shows the scale.
7 twist or common mistake (optional, <=10 s).
8 summary (<=8 s): one sentence with the punchline, bigText max 3 lines.
Checklist per formula: for each symbol and each operation, can I point at something on screen? If not, add a step or drop the term and say so.

## Deliverable
script.json + scene.js where `bash eng/make.sh <name> --review` ends in PASS. Look at build/stills/_sheet.jpg (one image) and fix overlaps, empty frames, clipped labels, unreadable text, brightness. Then report: the verdict line, duration, wpm, beat list with times, anything uncertain. Do NOT render the full video, do NOT publish, do NOT touch project docs or memory.
