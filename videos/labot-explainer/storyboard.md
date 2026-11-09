# Storyboard: Labot explainer v1 (silent, 1920x1080, 30 fps, 89 s)

All on-screen text below is final draft wording. Each line holds at least 0.4 s/word + 1 s (lint-checked).
Screens are real Labot UI from the fictional demo lab "Yb Optical Clock Lab (Example)".

| # | Beat (id) | Time | On-screen text | Visual | Screen | Transition / sound |
|---|---|---|---|---|---|---|
| 1 | Hook (`hook`) | 0.0-6.0 | "Every year, someone leaves your lab." | Line-art lab corner draws in: desk, laptop, a mug, a name plate "Noa P.", a shelf of binders, the edge of an optical table. Slow push-in. | none | Fade from black; music starts |
| 2 | Pain (`pain`) | 6.0-22.0 | 1 "Why the laser is aligned this way." 2 "The fix for the setup that drifts." 3 "Months of vendor emails." 4 "Notes no one else can read." | One Lucide line icon per line (crosshair, wrench, mail, notebook) rises from the desk as a graph node with thin edges; each line fades, its node detaches and drifts off-screen. The desk empties. | none | Soft whoosh; no sting (calm) |
| 3 | Gone (`fresh`) | 22.0-29.0 | "Their university email closes." then "The next student starts from zero." | A mail card dims to grey ("Account deactivated" as a small mono caption). The name plate changes to "Itai L."; an empty notebook opens. | none | Music thins to the pad |
| 4 | Turn (`turn`) | 29.0-35.0 | "What if the lab remembered?" | The four drifted nodes come back from the edges and connect into a small knowledge graph; the graph settles behind a restrained Labot logo reveal (mark first, then wordmark, 600 ms). | none | Chime on the logo |
| 5 | Solution 1 (`library`) | 35.0-46.0 | "Everything your lab writes down, in one place." then "Files, lab logs and shared emails, together." | The graph nodes fly into the library list. Library screenshot in a flat 1px-border frame, slow 3% push toward the folder list (Emails, Equipment, Handover, Issue reports, Meeting notes, SOPs). Teal highlight box draws around the folder list. | (1) Library | Crossfade |
| 6 | Solution 2 (`ask`) | 46.0-64.0 | "Ask a question in plain language." then "It answers from your lab's own files, with the source." then "The file, and the passage it came from." | Chat screen. The question types in: "What did Noa leave unfinished before she left?" The real recorded answer appears. Push-in to the source chip; highlight box draws; the source card opens: `meeting_notes_handover_2026-10-26.md`, page 1, passage. Longest beat; 3 s still hold on the source card (stillOk). | (2) Chat + citation | Chime on the highlight |
| 7 | Solution 3 (`builds`) | 64.0-74.0 | "Knowledge keeps building as you work." | Lab journal screen: a new entry slides into the top of the feed (real entry from the demo journal). Cut to the knowledge graph screen, slow push; teal ring pulses on the graph. | (3) Logs, (4) Graph | Crossfade |
| 8 | Trust (`trust`) | 74.0-81.0 | "Each lab's data is walled off from every other lab." + "Access is set per lab and per role." (to approve at STOP 1) | Two lab cards side by side, each with its own small graph, a thin wall between them; a Lucide shield-check icon. | none | Quiet |
| 9 | Close (`close`) | 81.0-89.0 | "Labot. Your lab's memory." then "See it with your own lab's documents." then `CONTACT_TBD` | Logo centered over the faint graph; CTA in teal outline button style; contact placeholder in mono. | none | Music resolves on the tonic |

On-screen words: 129 (target was 120-150; kept lower on purpose, professors read fast but the
rule is "read twice"). Contact line is a placeholder.

Stills for STOP 1 (one per section): 3.5 s (hook), 10 s (pain), 32.5 s (turn), 57 s (solution: citation),
78 s (trust), 86 s (close).

## Review round 1 (fresh agent as a skeptical physics professor) and what changed
1. Source card did not visibly back the answer -> the answer line "Wavemeter Calibration..." and the card's passage (WS8 wavemeter calibration) are now highlighted as a pair; on-screen text no longer says "page"; zoom 1.85x so the card is readable.
2. "Everything the lab knows" contradicted the tacit-knowledge hook -> "Everything your lab writes down, in one place." + highlight on the upload drop zone (the way in).
3. Never said what it is -> "It answers from your lab's own files, with the source." Trust beat adds "Access is set per lab and per role." (verified: per-lab isolation in TenantScopedRepository, role-based sensitivity filter). Hosting region / no-training claims NOT added: not verifiable (LLM calls go to US providers).
4. Mailbox privacy question -> "shared emails" in the library line.
5. Readability -> log zoom 1.75x on the English entry; logo now full contrast, graph dimmed under it. Mixed Hebrew/English in the log feed kept (real demo data); CONTACT_TBD stays a placeholder.
