# Architecture

## Data flow

```
 campus audit page                       Gradsby popup
        |                                       |
        |   activeTab + scripting, on click     |
        |<--------------------------------------+
        |   or the on-page button, on a campus the student allowed
        v
 content script
   picks an AuditAdapter
   parse(doc, now) -> ParseResult
   lookUpCourses(codes) -> Catalog, from the same site
   parse(doc, now, catalog) -> ParseResult
        |
        | DegreeAudit, no name, ID or GPA
        v
 storage.local  <---------------------+
        |                             |
        v                             | plan, tuition, aid, theme
 planner tab (React)                  |
   schema.parse -> analyzeGraph       |
                -> packPlan           |
                -> validatePlan       |
                -> computeScenarioCost|
        |                             |
        +-----------------------------+

 background service worker: registers the content script on allowed campuses, opens the planner
```

The only requests Gradsby makes go from the content script to the campus site it runs on, one per
remaining course, after the student chooses to read the audit. They carry a course code. Parsing, planning and cost math are plain functions in `src/core`, so they
run in Vitest without Chrome.

## Contexts

| Context | Does | Does not |
| --- | --- | --- |
| Content script | Reads the audit, looks up its remaining courses on the same site, saves it, shows one button on allowed campuses | Load React or theme CSS, change anything else on the page |
| Popup | Starts a read, opens the planner or sample, asks for campus access | Plan or price anything |
| Planner tab | All planning, editing and export | Touch the campus page |
| Background | Registers the content script, opens or focuses the planner | Hold state between events |

## Why a dedicated tab

- The map needs the full window, and a campus page leaves little room.
- An injected planner would need Shadow DOM. Portals, `rem` units, `@property` rules, focus and
  drag events all need workarounds there, and the campus page's own changes can still break it.
- The planner works when the campus session has expired.
- Student-entered figures stay on an extension page, where campus scripts cannot read them.

The on-page button does use a small shadow root. It is plain DOM with its own short stylesheet.

## Why `activeTab` and optional `*.edu`

- `activeTab` gives access to one tab after a click, with no install warning about reading sites.
- Schools host Degree Works on their own domains, so no fixed list would be complete.
- `https://*.edu/*` is only the outer bound for `permissions.request`. The extension asks for the one
  origin the student is on.
- After a grant, the background worker registers the content script for that origin with
  `scripting.registerContentScripts`. It runs on each page there, looks for an audit, and shows the
  button if it finds one. It saves nothing until the student clicks. Removing the grant unregisters it.
- Schools outside `.edu` still work through `activeTab`.

## Storage

All items use `storage.local`. Nothing uses `sync`.

| Key | Value | Schema |
| --- | --- | --- |
| `local:audit` | Current audit | `DegreeAuditSchema` |
| `local:tuition` | Tuition and housing | `TuitionProfileSchema` |
| `local:aid` | Pell, loans, scholarships, salary | `AidProfileSchema` |
| `local:customScenario` | Edited plan, or null | `PlanScenarioSchema` |
| `local:writer` | Which planner tab saved last | String |
| `local:theme` | `system`, `light` or `dark` | String union |

Items are defined once, in `src/platform/storage.ts`. Read them through `readValid`, which checks the
schema and treats a value that fails as missing. `wipeLocalData` clears the whole local area.

The planner saves its four items in one write with `saveWork`, only after a change made in that tab. Every
open planner listens with `watchWork` and reloads its copy when another tab, the popup or the campus
page saves or deletes. Without this, an idle tab would write its older copy back.

A new read does not erase a student's work. `carryOverEdits` keeps added, corrected and removed courses,
added and removed prerequisites and a chosen start term. `refitPlan` then fits the custom plan to the new audit.
Reader warnings are stored in `audit.notes`, so they show however the planner is opened.

A read that would replace a different plan (pasted courses, another degree or another school) saves
nothing until the student agrees. `replacesOtherWork` decides, for both the popup and the page button.
The page button also ignores clicks made by scripts, because the campus page can reach it.

Preset plans are never stored. They are rebuilt from the audit.

## Messages

Defined in `src/platform/messages.ts`. The audit itself travels through storage, never in a message.

| Message | From, to | Reply |
| --- | --- | --- |
| `read-audit`, with `replace` | Popup to content script | `{ status }`: `saved` with `warnings`, `failed` with `errors`, or `replaces` |
| `open-planner` | Content script to background | `{ opened }` |
| `launcher-status` | Content script to background | `{ enabled }`: is the button allowed on this site |

Listeners check that the sender is this extension and validate the payload with Zod.

## Schema

Defined with Zod in `src/core/schema`. TypeScript types are inferred from the schemas.

- `Term`: year and season. `termIndex` maps terms to integers, three per calendar year.
- `Course`: code, credits, status, seasons offered, block, `placeholder` for an open choice.
- `PrereqEdge`: `from`, `to`, `kind` (`prereq` or `coreq`) and `source` (`audit`, `user` or `sample`).
- `DegreeAudit`: blocks, courses, edges, credit totals and `startTerm`, with a `schemaVersion`.
- `PlanScenario`: constraints, courses by term, unplaced courses with reasons, and community college
  picks.
- `TuitionProfile` and `AidProfile`: what the student enters.
- `Workspace`: audit, tuition, aid and custom plan in one export file.

## Audit adapters

```ts
type ParseResult =
  | { ok: true; audit: DegreeAudit; warnings: string[] }
  | { ok: false; errors: string[] };

interface AuditAdapter {
  id: string;
  label: string;
  canParse(doc: Document): boolean;
  parse(doc: Document, now: Date, catalog?: Catalog): ParseResult;
}
```

`now` is passed in so tests do not depend on the clock. See PARSER_GUIDE.md.

## Solver

In `src/core/dag`. Only remaining courses are scheduled. An edge from a finished or in-progress course
counts as met.

1. **Loop guard.** Tarjan's algorithm groups strongly connected courses. Courses joined only by
   corequisites become one unit that shares a term. A group containing a prerequisite is a loop. It is
   reported and never scheduled.
2. **Order.** Kahn's algorithm sorts the units. Loops are already collapsed, so it always finishes.
3. **Longest path.** One forward pass gives the earliest term position, and one backward pass gives
   chain length and the courses that depend on each unit. A prerequisite adds one term and a corequisite
   adds none. Slack is `longest - depth - chainLength`.
4. **Bottleneck.** Zero slack, with at least two courses depending on it.
5. **Packing.** List scheduling fills each term from the ready courses, longest chain first, within the
   credit cap and the seasons offered. When nothing else decides, lower-numbered courses go first and
   open electives are spread between them. That is a tie-break, never a prerequisite. It tries two ways of filling a term and keeps the better result.
   A short last term is topped up from earlier ones when nothing breaks.
6. **Target term.** With a target, the packer raises one uniform cap from 1 credit and stops at the
   first that places everything by then. That gives the lightest even load. Without a target it packs
   to the maximum cap.
7. **`validatePlan`.** Checks any plan, including one edited by hand: order, seasons, credit limits,
   loops and unplaced courses. A drag is never refused. It is marked with the reason.

The packer is a heuristic. It gives a valid plan and does not prove it is the shortest one.

## Plan map

One React Flow canvas with two layouts of the same nodes, in `src/planner/map`.

- **By term.** One column per semester. Drag a course to another column to move it. Problems show while
  dragging, before the drop.
- **By prerequisite.** Dagre lays the graph out left to right. Unlinked courses sit in rows below.
  Dragging is off.

Switching layouts moves the same nodes, so a selected course stays selected and can be followed by eye.
Columns are nodes too, drawn behind the courses. The plan is the source of truth. Node positions are
always derived from it and never stored.

### React Flow 13

Checked against the installed 13.1.0 types. Much of the material online describes version 11 or 12.

- `onNodesChange` receives a `NodeChangeset`. Apply it with `changes.applyTo(nodes)`.
  `applyNodeChanges` and `applyEdgeChanges` are no longer exported, though some doc comments in the
  package still mention them.
- `useStore` is gone. Use a specific hook such as `useNodesStore` or `useViewportStore`.
- The stylesheet follows `data-theme` on a parent element. `forceColorMode` overrides it, and there is
  no `colorMode` prop.
- `<ReactFlow>` needs a parent with a height, and `useReactFlow` needs a `ReactFlowProvider` above it.
- Define `nodeTypes` outside the component.
- The built-in arrow keys move nodes by pixels. The map turns them off with `disableKeyboardA11y` and
  handles Left and Right as moves of one term.

Dagre 3 returns node centres, and React Flow positions by the top left corner. Subtract half the width
and height.
