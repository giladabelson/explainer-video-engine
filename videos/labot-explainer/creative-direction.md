# Labot explainer for professors: creative direction (WO #25.0 rev 2)

## Audience
University professors and PIs. Trained skeptics, short on time, allergic to marketing.
They will judge the video the way they judge a talk: is every claim true, is it shown, is it precise.

## One sentence
When a student leaves, the lab's knowledge leaves with them; Labot keeps it, and answers with its source.

## Tone
Calm, precise, confident. A well-made scientific talk, not an ad.
- No hype words (revolutionary, game-changing, magic, seamless, supercharge, "AI-powered" as a headline).
- No numbers or statistics. No testimonials, logos or customer names.
- Frame: preserving the lab's knowledge. Not "lab management", not "protocols".
- No emojis, no em dashes, no AI-brain imagery.

## Visual language
- Dark-first: background #0f1117, cards #161b24 / #1c222c with a 1px border rgba(255,255,255,0.08), radius 14px. Flat, no shadows-as-decoration.
- ONE accent: Labot teal #2EA9B0 (the app's own teal). Everything else is neutral: text #E8EDF2, muted #7A94A8.
- Type: Manrope (headings, 600-700, tight tracking), Inter (body), JetBrains Mono only for file names and citations. All loaded locally by the engine.
- Icons: Lucide line icons, stroke 1.75, drawn inline as SVG (no icon font).
- Motif: the knowledge graph. Small nodes and thin edges. Pain = edges break and nodes drift away. Turn = they gather back. Close = the same graph behind the logo.
- Line art for the lab scene (desk, name plate, laptop, optical table hint), thin teal-on-grey strokes, drawn in with stroke-dash.
- Real product only: screenshots of the Labot UI from the fictional demo lab "Yb Optical Clock Lab (Example)". Animated with slow push-ins (2-4% scale over a shot), soft reveals, highlight boxes that draw in. Never slide a screenshot in flat.
- Privacy: crop or blur anything real (the lab's Gmail address, real members' avatars). Only the six fictional demo people may appear.

## Motion (numbers taken from the motion-design reference, adapted)
- Entrances: ease-out cubic, 450-600 ms, 16-24 px rise. Exits: ease-in, 300-400 ms, no rise.
- Stagger: 120-180 ms between items of one group.
- Reading hold: every on-screen line stays at least 0.4 s per word + 1 s (engine lint enforces it), so it can be read twice.
- One idea per screen. Screenshot shots 8-16 s with continuous slow push (camera never fully still, except deliberate holds marked "stillOk").
- Transitions: soft crossfade (400 ms) or a shared element (the graph). No whip pans, no 3D flips.

## Sound
No voiceover in v1. "Soft" engine bed (slow I-vi-IV-V chords + felt-piano arpeggio, no drums), -16 LUFS.
SFX are subtle: a soft whoosh on section changes, a chime on the citation highlight and on the logo.
Every line of on-screen text keeps its spoken "say" in script.json, so a voiceover is a flag, not a rebuild.

## What the video must NOT imply
- That answers are always cited (citations are shown when the answer has them; see the features table).
- Anything about on-prem, local hosting, certifications, or "your data never leaves".
- Contradiction detection or personal-email privacy (not shown in v1, see the table).
