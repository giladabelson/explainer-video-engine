# Video contract v2 (rules for whoever writes a video), 10.12.2026

Engine: eng/ in this repo (read eng/README.md: script.json schema and lib.js API). All commands run from the repo root.
Reference videos (read their scene.js before writing yours): videos/rocket is the best full example (camera cuts, labels
attached to moving objects, formula card, paper history scene, summary picture). The other folders in videos/ are more examples.
Your video: videos/<name>/script.json + videos/<name>/scene.js. Your storyboard: briefs/<name>.md.

  python3 eng/tts.py videos/<name> --lint-only     (schema, cue and wording checks, no audio)
  bash eng/make.sh <name> --review                 (tts + auto stills + brightness + contact sheet, ONE verdict line, ~1 min)
  bash eng/make.sh <name> --stills t1,t2,...       (extra PNG stills at chosen times, in videos/<name>/build/stills/)
Sub-agents that write videos never run the full render (no `bash eng/make.sh <name>` without --review/--stills); the main session renders.

## Rules (these are the house rules; change them to taste)
- English narration, Kokoro af_heart (engine default). 90-115 s total. <=135 wpm overall (lint error), no beat over 140 wpm.
- NO exam-trap beat in new videos (the old trapCard is kept only so older examples still render).
- The point of every video: explain the math with intuition: what each mathematical operation means and why the formula
  looks the way it does. Where the brief has a derivation, SHOW it step by step (derivCard or formulaBuild), and for each
  meaningful step say in a few words WHY it works (not "we substitute", but what it buys us).
- The LAST beat is kind "summary": one punchline sentence that gives the point, bigText on screen (max 3 lines), and the
  picture animates the claim. Mandatory.
- Narrator tells the intuitive story; never spells a formula aloud ("squared", "equals", "over" are flagged). Result numbers
  may be said in words. Short sentences, "..." and "?" welcome.
- Call L.textStyle() first in setup.
- Visual: no fixed panel. Mix shot types (full object, close-up with labels attached, big formula card). No shot longer than
  15 s: use camPath cuts (ease:'cut') or big moves. Camera always moving (applyCam adds a slow drift). A new visual event at
  least every 6 s. One formula card on screen at a time. Helper text >=30 px, on screen >=3 s, fully opaque.
  Labels are kept out of the subtitle band automatically, but do not place objects there either (bottom 170 px).
- Brightness: dark scenes need stills mean 46-56. Use spaceBackground + nebula + starfield like videos/rocket. --review prints it.
- Colors (example palette used for gravity): purple #C4A8FF = world lines / the physical object, yellow #FDE68A = light rays,
  teal #2DD4BF = horizon / what an outside observer measures, orange #FB923C = mass, red #F87171 = forbidden.
  Color a symbol in the formula the same as its object in the scene: `\\textcolor{#2DD4BF}{r_+}` inside tex.
- HOMEWORK: never use the numbers of the homework (list them in the brief). Teach the tool, not the answer.
- No em/en dashes anywhere (lint fails). No emojis. In JS strings every KaTeX backslash is doubled ("\\frac"), including "\\;".
  Never fix backslashes with sed; use python str.replace.
- deterministic render(t): no Math.random/Date; use L.rng(seed) in setup. GLSL: do not name anything "patch".

## lib.js additions in v2 (see eng/lib.js for signatures)
- L.formulaBuild(rows[{tex,at,note}], {from,to,pos,size,dock:{at,corner,scale}}): one card, the formula grows row by row,
  the previous row shown faint above. dock moves it to a corner so the scene comes back.
- L.derivCard(rows[{tex,why,at,hi}], {from,to,head}): derivation, one row per step with a short "why".
- L.compare({left,right,from,to,gap,center,labelY,labels,colors,size}) -> Group with .update(t) (call it in render).
- L.grid({x0,x1,y0,y1,step,color,opacity}) flat grid for spacetime diagrams; L.lightCone(p,{len,left,right,color}) with
  .set(p,leftAngle,rightAngle,len); L.fillPoly(pts,{color,opacity}) shaded region (.setPts); L.eventDot(color,size) with
  .ping(t,at) ring; glowLine.draw(p, p0) draws the part between p0 and p, glowLine.tip(p) gives the head position.
- L.countUp({from,to,t0,t1,a,b,fmt,pre,post,css,size,color}) number that counts.
- sfx cues: whoosh | tick | chime | pulse | rise (swell that ENDS on the cue, use before a reveal) | thud (soft impact).
- Beat kinds: hook | picture | why | build | result | check | twist | history | mistake | summary.

## Beat template
1 hook (<=8 s): a real object or event + one question. No formula.
2 history or real-life example (<=12 s, optional): who needed this and why (paperCard on light paper).
3 picture (<=12 s): the physical situation; every symbol that appears later gets a colored object on screen now.
4 build, one short beat per operation or step of the derivation, 5-10 s each: what the step is, what changes in the
  picture, why (one plain sentence), a 3-word label in the symbol's color.
5 result (3-6 s): the exact formula from the brief assembles, then docks so the scene comes back.
6 check (<=8 s, optional): a limit or a number said in words, one picture that shows the scale.
7 twist (optional, <=10 s).
8 summary (<=8 s): one punchline sentence.

## Deliverable (for a sub-agent writing one video)
script.json + scene.js where `bash eng/make.sh <name> --review` ends in REVIEW PASS. Then LOOK at
videos/<name>/build/stills/_sheet.jpg (one image) and fix overlaps, empty frames, clipped or tiny labels, unreadable text,
cards covering the action. Repeat until it is clean. Then report in <=15 lines: the verdict line, duration, wpm, beat list
with times, and anything you are unsure about in the physics. Do NOT render the full video, do NOT touch anything outside
videos/<name>/ (never edit eng/ or other videos).
