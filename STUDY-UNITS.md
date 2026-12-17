# Study units: how a unit page is built

A "unit" is one self-contained HTML page per homework/week: it walks through the tutorial and the homework
step by step, links to the right lecture times, and embeds short explainer videos made with this engine.
These are the rules the pages were built with. Adapt them to your course.

## Inputs Claude needs for one unit
- The homework sheet (PDF).
- The tutorial (recitation) whose content matches the homework, even if it was posted later.
- The lecture summary / slides (with page numbers).
- Optional: an index of the recorded lectures (topic -> h:mm:ss), so the page can say what to watch.

## Structure (in this order)
1. Tutorial chapter: go through the tutorial question by question. For each question: what the tutorial says,
   what is asked, then the solution step by step. After each tutorial question comes the matching homework part.
2. Homework parts, in the tutorial's order. Every part opens with:
   - "What they are asking me", in plain words.
   - What is in front of me: the situation and the physics, before any equation.
   - Which tutorial part it matches, which lecture parts to watch (with recording times h:mm:ss),
     and which pages of the lecture summary it uses.
   - The solution, step by step. Show every calculation step and explain every choice (why this sign, why this
     vector, what condition fixes it, where an equation comes from). Never just copy the tutorial's results.
3. Extra explanations of hard concepts, placed where they are first needed.
4. Videos: one short video for each part where a picture helps (see CONTRACT.md).
5. A formula sheet as a fixed side tab, ordered by the questions.

## Look
- Like a LaTeX document: white page, numbered headings, thin rules, no colored background boxes, no equation numbers,
  nothing overflowing its column. Light mode by default.
- Intuition first, then one short sentence, then the equation on its own line. No equations inside sentences.
  Say what every new symbol means.
- Only material from the course's lectures and tutorials. Short and to the point.
- Math in KaTeX / MathJax.
- Small side tab that opens the source page (the PDF page the part comes from); whole page visible, wheel scrolls.
- Video player: arrow keys jump 5 s.
- If the course is in Hebrew: a Hebrew/English switch, Hebrew text right to left.

## Working rules
- When the student asks a question about a unit, the answer is also written into the page itself, visibly.
- If the student does not watch some lectures (for example a whole course), the unit must cover all of that
  lecture material and miss nothing, without padding.
- Videos: build the storyboard (briefs/<name>.md) first, let sub-agents write script.json + scene.js and reach
  REVIEW PASS, look at the contact sheet, then render with queue.sh.
