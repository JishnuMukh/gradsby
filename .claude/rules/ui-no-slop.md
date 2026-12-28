---
paths:
  - "entrypoints/planner/**"
  - "entrypoints/popup/**"
  - "src/planner/**"
  - "assets/*.css"
  - "public/scene/**"
---

# Interface rules

DESIGN_SYSTEM.md is the reference. These are the ones most often broken.

- Colours come from theme tokens. No hex values, no default Tailwind palette.
- `gain`, `warn` and `stop` carry meaning. Pair each with text or a shape.
- The coast picture is the background. Work sits on it in solid panels (`panel`), and text straight on
  it uses `on-scene` with `deck` behind it. Dark mode is golden hour, never black.
- Radius is 6, 10 or 16px. Shadows are `shadow-float` and `shadow-panel` only.
- No glow, blur, decorative gradients, pill badges, emoji, sparkle icons or nautical props and words.
- Sentence case. No all-caps eyebrow labels. No exclamation marks.
- Figures that line up use the `figure` class. Large prices do not.
- Reuse `src/planner/ui` before writing a new control.
- Big numbers belong to plan choices only. Other comparisons go in a table.
- Copy gives the fact, the consequence, then the action. Check it against the banned words list.
- Write the empty, error and long-text states along with the main one.
- Every drag has a keyboard equivalent. Focus stays visible.
- JavaScript animation checks `prefers-reduced-motion`.
- Aid figures show the as-of date and "Confirm with your financial aid office."
