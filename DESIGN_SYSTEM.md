# Design system

Gradsby is a coast seen from above. Today is out on the water, each graduation date is a landing on
the shore, and every plan is the route between them. The scenery is real enough to want to be there,
and the work sits on it in solid, exact panels.

Take the light, the colour and the routes from that idea. Leave the words alone: no "voyage", "sail"
or "port" in the interface.

## The picture

- `public/scene` holds each scene by day and at golden hour. Dark mode is golden hour, never black.
- The pictures are original renders made for Gradsby, so they carry no photo licence. They ship with
  the extension. Never load one from a URL.
- Keep each under 300 KB, and the popup crops under 60 KB.
- Text straight on a picture sits on open water, or on `deck` or `deck-strong`. Measure its contrast
  against the pixels behind it, not against the token.
- Use the `on-scene` utility for a part of the page that sits on the picture and `panel` for a solid
  surface over it. They switch the text and focus ring colours together.

## Colour

Tokens live in `assets/theme.css`. Use the Tailwind names (`bg-sheet`, `text-ink-2`, `bg-deck`).
Never write a hex value in a component. The page button is the exception, because the theme cannot
reach a campus page.

| Token | Day | Golden hour | Use |
| --- | --- | --- | --- |
| `sheet` | `#ffffff` | `#286180` | Panels, controls, course cards |
| `well` | `#e8f2f5` | `#316b88` | Hover, selected rows, quiet notes |
| `ink` | `#0a2f4a` | `#ffffff` | Text on a panel, checked controls |
| `ink-2` | `#456177` | `#e0eef4` | Secondary text on a panel |
| `rule` | `#d3e1e7` | `#4a83a0` | Dividers that carry no meaning |
| `rule-strong` | `#7593a4` | `#a5c8d8` | Control borders |
| `accent` | `#ff6f43` | `#ff9365` | The main action, the selected plan or course, and where a route lands |
| `accent-ink` | `#2e0f03` | `#2e0f03` | Text on `accent` |
| `gain` | `#066a50` | `#a8f5d5` | Costs less, finishes earlier |
| `warn` | `#855000` | `#ffe0a3` | Bottleneck, aid notice |
| `stop` | `#b0202c` | `#ffd2ca` | Blocked course, invalid input |
| `foam` | `#ffffff` | `#ffffff` | Text and routes straight on the picture |
| `foam-2` | `#dcecf4` | `#dcecf4` | Secondary text on the picture |
| `deck` | `rgb(5 54 92 / 0.64)` | `rgb(8 56 82 / 0.6)` | Term columns: clear water, tinted enough to read on |
| `deck-strong` | `rgb(5 56 95 / 0.8)` | `rgb(9 58 86 / 0.84)` | Tiles and bars that hold text over the picture |
| `sea` | `#0d5785` | `#1c5b7a` | Behind the picture, and the start page below it |

`gain`, `warn` and `stop` never decorate. Each has a `-wash` for its background, and a `foam-` version
for use on the picture. `accent` marks one thing at a time: what to press, or what is chosen.

Themes switch on `data-theme` on `<html>`. React Flow's stylesheet reads the same attribute.

## Type

| Role | Face | Size |
| --- | --- | --- |
| Start page headline | Schibsted Grotesk 700, tight | 44 to 92px with the window |
| Prices | Schibsted Grotesk 700 | 22 to 28px |
| Panel title | Schibsted Grotesk 700 | 19 to 22px |
| Section, column, card heading | Schibsted Grotesk 700 | 13 to 15px |
| Interface text | Public Sans 400 to 600 | 13px, line height 1.45 |
| Secondary text | Public Sans 400 | 12px, the smallest size allowed |

- Figures that line up in a table or a column use `figure`, which sets tabular numerals. Large prices
  do not, because tabular commas leave gaps at that size.
- Sentence case everywhere. No all-caps labels and no wide letter spacing.
- Fonts are bundled. Do not load one from a URL.

## Space and shape

- Spacing steps in px: 4, 8, 12, 16, 20, 32. Panels use 20 at the sides.
- Radius: 6px (`rounded-sm`), 10px (`rounded-md`) for controls and cards, 16px (`rounded-lg`) for
  panels and columns.
- Two shadows, both the colour of deep water: `shadow-float` for cards and buttons, `shadow-panel`
  for panels. Nothing inside a panel has a shadow.
- Let the picture show. A panel ends where its content ends.
- Check layouts at 720 × 800, 1280 × 800, 1440 × 900 and 1920 × 1080. Under 1100px (`wide:`) the cost
  panel moves below the map and the page scrolls.
- The start page draws its routes only when the window is close to the picture's shape (`chart:`).
  Otherwise the four plans become a plain list.
- The popup is 360px wide and never over 600px high, which is where Chrome cuts it off.

## Buttons

36px high, 10px radius, 13px semibold text. Label with a verb and its object: "Export plan", "Add
prerequisite".

| Variant | Use |
| --- | --- |
| `primary` | The main action, in `accent`. At most one per view |
| `plain` | Default inside a panel |
| `float` | On the picture |
| `quiet` | Repeated row actions |
| `danger` | Deletes data. Say what will be deleted |

A disabled button needs visible text nearby that says why.

## Tables

- Real `<table>` markup with a caption and scoped headers.
- Text aligns left. Figures align right, with their headers.
- One rule under the header and one above the total. No zebra stripes and no vertical rules.
- Negative amounts use a minus sign (−), not parentheses or red.
- Show the difference from the Standard plan as a signed amount, such as `−$9,000`.
- Put the as-of date and "Confirm with your financial aid office." next to aid figures.

## Course cards

Each state has text or shape as well as colour.

| State | Look | Text or shape |
| --- | --- | --- |
| Plain | `sheet` | None |
| Bottleneck | `warn-wash` | "Holds up N courses" |
| Blocked | `stop` border on `stop-wash` | "Too early", "Not offered then" or "Not placed"; edge is dashed and labelled "Out of order" |
| Done, in progress | Outline only, `foam` text | Small card with its code and "Done" or "In progress", in the "Done or in progress" column |
| Community college | As plain | "Community college" |
| Placeholder | As its other state | Dashed border |
| Selected | 3px `accent` outline | Unrelated courses fade; details open |

When states overlap, blocked wins over bottleneck. The details panel lists every state that applies.

Edges are `foam-2`, 1.25px. The longest chain is `foam`, 3.5px. A corequisite is dotted. A blocked edge
is dashed `foam-stop`, with its label above the cards.

## Plan routes

A route line has one stop per term, on a time scale every plan shares, so a longer line always means a
later graduation. Bigger stops carry more credits, and summer stops are hollow. The last stop is
`accent`. The finish date and the price are always written next to it.

## Motion

- Motion shows where something went. Cards take about 260ms to move between layouts, easing out.
- The start page draws its four routes once, in under 1.2 seconds. Nothing else plays on load.
- Hover changes are colour only, 150ms or less.
- No count-up numbers, pulsing, parallax or looping animation.
- With `prefers-reduced-motion`, everything jumps to its end state. JavaScript animation must check it
  too, since the CSS rule only covers CSS.

## Accessibility

- WCAG 2.2 AA. Text needs 4.5:1, or 3:1 at 24px and above. Control borders and graph edges need 3:1.
- Measured against the pictures at 760, 1280, 1440 and 1920px in both themes, the lowest contrast
  for small text is 4.76:1.
- `rule` is about 1.3:1. Never use it as the only sign that something is a control.
- Everything works from the keyboard. On the map, Left and Right move a focused course by one term, and
  Enter opens it.
- Announce the result of a move in a live region: the course, its new term, and any problem.
- The focus ring is 3px with a 2px offset: `ink` on a panel, `foam` on the picture. Do not remove it.
- An error names the field and the accepted range.

## Not allowed

Visual:

- Black or near-black surfaces, flat cream or grey pages
- Neon, glow, glass blur, abstract blobs, decorative gradients
- Sparkle, wand, rocket or robot icons, and emoji
- Pill badges, and all-caps eyebrow labels above headings
- An icon on every label
- Anchors, compasses, boats or other nautical props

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
