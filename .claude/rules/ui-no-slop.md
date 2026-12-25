---
paths:
  - "entrypoints/planner/**"
  - "entrypoints/popup/**"
  - "src/planner/**"
  - "assets/theme.css"
---

# Interface rules

DESIGN_SYSTEM.md is the reference. These are the ones most often broken.

- Colours come from theme tokens. No hex values, no default Tailwind palette.
- `gain`, `warn` and `stop` carry meaning. Pair each with text or a shape.
- Radius is 2 or 3px. No gradients, shadows, blur, pill badges, emoji or sparkle icons.
- Sentence case. No all-caps eyebrow labels. No exclamation marks.
- Money, credits, percentages and course codes use the `figure` class.
- Reuse `src/planner/ui` before writing a new control.
- No big-number stat cards. Comparisons go in a table.
- Copy gives the fact, the consequence, then the action. Check it against the banned words list.
- Write the empty, error and long-text states along with the main one.
- Every drag has a keyboard equivalent. Focus stays visible.
- JavaScript animation checks `prefers-reduced-motion`.
- Aid figures show the as-of date and "Confirm with your financial aid office."
