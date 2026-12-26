# Design system

The planner should read like a well-set registrar's form: paper, ink, ruled lines and exact figures.
Colour means something or it is not used.

## Colour

Tokens live in `assets/theme.css`. Use the Tailwind names (`bg-paper`, `text-ink-2`, `border-rule`).
Never write a hex value in a component.

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| `paper` | `#f7f6f2` | `#111315` | Page background |
| `sheet` | `#fdfcfa` | `#181b1e` | Controls, course nodes |
| `well` | `#eeece5` | `#202429` | Term columns, hover, selected rows |
| `ink` | `#16191d` | `#ecedef` | Text, primary button, focus ring, selection |
| `ink-2` | `#535a63` | `#a5acb5` | Secondary text |
| `rule` | `#dcdad2` | `#2a2e35` | Dividers that carry no meaning |
| `rule-strong` | `#8a8a82` | `#6c747e` | Control borders, node borders, edges |
| `gain` / `gain-wash` | `#0e6245` / `#e3eee7` | `#5fc59a` / `#14291f` | Costs less, finishes earlier |
| `warn` / `warn-wash` | `#8a4e05` / `#f7ead5` | `#e2a951` / `#2d2313` | Bottleneck, aid notice |
| `stop` / `stop-wash` | `#b42318` / `#f9e4e0` | `#f58a7e` / `#331916` | Blocked course, invalid input |

`gain`, `warn` and `stop` never decorate. There is no brand accent: the primary button is ink on
paper.

Themes switch on `data-theme` on `<html>`. React Flow's stylesheet reads the same attribute.

## Type

| Role | Face | Size |
| --- | --- | --- |
| Page title | Schibsted Grotesk 700 | 20 to 24px |
| Panel title | Schibsted Grotesk 700 | 17px |
| Section, column heading | Schibsted Grotesk 700 | 13 to 14px |
| Interface text | Public Sans 400 and 500 | 13px, line height 1.45 |
| Secondary text | Public Sans 400 | 12px |
| Node notes | Public Sans 400 and 600 | 11px, the smallest size allowed |
| Figures and course codes | Spline Sans Mono, `figure` class | Same size as nearby text |

- Every dollar amount, credit count, percentage and course code uses `figure`, which sets tabular
  numerals.
- Sentence case everywhere. No all-caps labels and no wide letter spacing.
- Fonts are bundled. Do not load one from a URL.

## Space and shape

- Spacing steps in px: 4, 8, 12, 16, 20, 32. Panels use 20 at the sides.
- Radius: 2px (`rounded-sm`) or 3px (`rounded-md`). Nothing rounder.
- Separate things with a 1px rule or white space. No box shadows.
- Do not put a bordered box inside another one. Term columns that hold course nodes are the exception.
- Check layouts at 720 × 800, 1280 × 800 and 1440 × 900. Under 1100px (`wide:`) the cost panel moves
  below the map and the page scrolls.

## Buttons

32px high, 3px radius, 13px medium text. Label with a verb and its object: "Export plan", "Add
prerequisite".

| Variant | Use |
| --- | --- |
| `primary` | The main action. At most one per view |
| `plain` | Default |
| `quiet` | Toolbars and repeated row actions |
| `danger` | Deletes data. Say what will be deleted |

A disabled button needs visible text nearby that says why.

## Tables

- Real `<table>` markup with a caption and scoped headers.
- Text aligns left. Figures align right, with their headers.
- One rule under the header and one above the total. No zebra stripes and no vertical rules.
- Negative amounts use a minus sign (−), not parentheses or red.
- Show the difference from the Standard plan as a signed amount, such as `−$9,000`.
- Put the as-of date and "Confirm with your financial aid office." next to aid figures.

## Course nodes

Each state has text or shape as well as colour.

| State | Colour | Text or shape |
| --- | --- | --- |
| Plain | `rule-strong` border on `sheet` | None |
| Bottleneck | `warn` border on `warn-wash` | "Holds up N courses" |
| Blocked | `stop` border on `stop-wash` | "Too early", "Not offered then" or "Not placed"; edge is dashed and labelled "Out of order" |
| Done, in progress | `rule` border, no fill, `ink-2` text | Small card with its code and "Done" or "In progress", in the "Done or in progress" column |
| Community college | As plain | "Community college" |
| Placeholder | As its other state | Dashed border |
| Selected | 2px `ink` outline | Unrelated courses fade; details open |

When states overlap, blocked wins over bottleneck. The details panel lists every state that applies.

Edges: 1px `rule-strong`. The longest chain is 2px `ink`. A corequisite is dotted. A blocked edge is
2px dashed `stop`.

## Motion

- Motion shows where something went. Nodes take about 260ms to move between layouts, easing out.
- Hover changes are instant or under 120ms.
- No entrance effects, count-up numbers, pulsing, parallax or looping animation.
- With `prefers-reduced-motion`, nodes jump to their new position. JavaScript animation must check it
  too, since the CSS rule only covers CSS.

## Accessibility

- WCAG 2.2 AA. Text needs 4.5:1. Control borders and graph edges need 3:1.
- All text tokens pass on `paper`, `sheet`, `well` and their own wash in both themes. The lowest is
  `stop` on `stop-wash` in light, at 5.39:1.
- `rule-strong` passes 3:1 on `paper` and `sheet`, but is 2.94:1 on `well` in light. Give a control on
  `well` a `sheet` fill, or use `ink-2` for its border.
- `rule` is about 1.3:1. Never use it as the only sign that something is a control.
- Everything works from the keyboard. On the map, Left and Right move a focused course by one term, and
  Enter opens it.
- Announce the result of a move in a live region: the course, its new term, and any problem.
- The focus ring is 2px `ink` with a 2px offset. Do not remove it.
- An error names the field and the accepted range.

## Not allowed

Visual:

- Gradients, glass, blur, glow, noise, stacked shadow cards
- Sparkle, wand, rocket or robot icons, and emoji
- Radii over 3px, pill badges
- All-caps eyebrow labels above headings
- A row of big-number stat cards
- An icon on every label
- Hero sections, testimonials, decorative illustration

Words:

- seamless, effortless, unlock, empower, supercharge, your academic journey
- smart, intelligent, powerful, robust, AI-powered, insights, at a glance
- Exclamation marks, "Oops", "Welcome back", "You're all set"
- "Not just X, but Y"

`unlocksCount` is a field name. In the interface, say "Needed by 4 courses" or "Holds up 4 courses".

## Tone

Plain, specific and calm, like a good registrar. Give the fact, then the consequence, then what to do.
Address the student as "you". Never scold, cheer or sell.

| Write | Not |
| --- | --- |
| Finishes May 2028. Costs $9,000 less than Standard. | Unlock huge savings! |
| CS 301 needs CS 201 first. Move it to Spring 2028 or later. | Oops! Something went wrong. |
| Spring has 6 credits. Pell pays 50% that term. | Heads up: your aid may be impacted. |
| No prerequisites were listed in this audit. Add the ones you know. | We couldn't find any prerequisites :( |
| Estimate for 2026–27. Confirm with your financial aid office. | Results may vary. |
