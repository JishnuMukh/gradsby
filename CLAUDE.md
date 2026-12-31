# Gradsby for Degree Works

Manifest V3 Chrome extension. It reads a degree audit, plans the remaining semesters, shows which
prerequisites hold the plan up, and compares the cost of each graduation date with 2026–27 federal
aid rules applied. Everything runs in the browser. There is no server.

## Stack

WXT, React 19, strict TypeScript 7, Tailwind 4, Zod 4, `@xyflow/react` 13, `@dagrejs/dagre` 3, Biome,
Vitest with happy-dom, Playwright. npm is the package manager. Do not add another lockfile.

## Commands

| Command | Does |
| --- | --- |
| `npm run dev` | WXT dev build with reload |
| `npm run build` | Production build in `.output/chrome-mv3` |
| `npm run zip` | Store archive |
| `npm run typecheck` | `wxt prepare`, then `tsc --noEmit` |
| `npm run lint` / `npm run format` | Biome check / Biome check with fixes |
| `npm run test` | Vitest, `tests/unit` |
| `npm run test:e2e` | Build, then Playwright, `tests/e2e` |
| `npm run verify` | Typecheck, lint, unit tests, build |
| `npm run data:scorecard` | Rebuild bundled school data in `public/data` |

Run `npm run verify` before saying work is done.

## Layout

```
entrypoints/        background, popup, planner tab, degreeworks.content (audit reader)
src/core/schema/    Zod schemas and term arithmetic; every other module imports types from here
src/core/dag/       prerequisite graph, packer, plan validation
src/core/finance/   tuition, aid, scenario comparison
src/core/parser/    audit adapters
src/core/export/    JSON, CSV and calendar files; import validation
src/core/sample/    invented audit, tuition and aid used by the sample
src/platform/       browser APIs: storage, permissions, messages
src/planner/        planner tab UI: state, map, ledger, panels
assets/theme.css    design tokens and fonts
public/             icons, bundled data
tests/              unit, e2e, fixtures (synthetic only)
docs/               AID_RESEARCH.md, the source for every aid rule
```

`src/core` is pure: no React, no DOM except in `parser`, no `browser.*`, no `Date.now()`. Pass the
date in.

## Invariants

- No Tailwind, React or theme CSS in the content script. It runs inside a campus page.
- No backend, telemetry, remote code, remote fonts or API keys in the bundle. The only network request
  is the course lookup to the audit's own site, after a click.
- No `host_permissions`. Access comes from `activeTab`, or from an optional `*.edu` grant that the
  student makes for one campus.
- Every prerequisite edge records its `source`: `audit`, `user` or `sample`.
- Never guess a prerequisite, a tuition rate or an offering pattern. Leave it empty and ask.
- Loans are debt. They never reduce net cost.
- Every aid figure carries an as-of date and "Confirm with your financial aid office."
- Never save a student name, ID number or GPA.
- Parse stored and imported data with its Zod schema before use.
- Real audits never enter the repo, sanitized or not. See PARSER_GUIDE.md.

## Code style

- Comments say why, never what. Delete a comment that restates the line below it.
- No `any`, no empty catch, no unused exports, no abstraction with a single caller.
- No speculative options, fallback values that hide errors, or TODOs without an owner.
- Interface copy follows the tone section of DESIGN_SYSTEM.md. No filler, no marketing words.
- A changed rule in `src/core/finance` needs a test and a matching line in DOMAIN_RULES.md.

## Where to look

- ARCHITECTURE.md: data flow, storage, solver, map
- DESIGN_SYSTEM.md: tokens, components, copy
- DOMAIN_RULES.md: tuition and aid math, fixtures
- PARSER_GUIDE.md: audit capture and adapters
- PRIVACY.md, ROADMAP.md

Rules in `.claude/rules/` load by path: `ui-no-slop`, `financial-engine`, `mv3-extension`,
`parser-safety`.

Skills: `/add-school-adapter`, `/verify-extension`, `/cws-release-check`.

Review agents, both read-only: `slop-auditor`, `math-verifier`.

Hooks: each edited file is formatted with Biome. The turn cannot end the first time a changed
TypeScript file fails typecheck.
