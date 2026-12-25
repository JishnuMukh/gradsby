---
name: add-school-adapter
description: Add or fix a degree audit parser for one school. Use when an audit page is not recognized, parses incorrectly, or the user has a saved audit from a new campus.
---

# Add a school adapter

1. Ask which school and which page. Ask the user to capture and sanitize their own audit, following
   PARSER_GUIDE.md, into `tests/fixtures/private/`. Do not open a campus login yourself.
2. Run `git check-ignore -v` on the file. Stop if it is not ignored.
3. Ask whether it has been sanitized. Search it for emails, long digit runs, `<script>` and hidden
   inputs, and print only counts. If anything turns up, stop and tell the user what kind.
4. Try the existing adapters first. Extend one if the structure matches. Add a new one only if it
   differs.
5. Write a synthetic fixture in `tests/fixtures/` with the same structure and invented content.
6. Write failing tests: recognized page, unrelated page, missing block, odd credit value.
7. Write the adapter in `src/core/parser/` and register it. Make `canParse` strict enough that it does
   not claim another adapter's fixture.
8. Run `npm run test`, then `npm run verify`.
9. Run `git status --short` if this is a Git checkout, and confirm nothing from `private/` appears.

Report the courses and blocks found, the warnings, and what the user must enter by hand. Say whether
the adapter has been tried on a real page or only on the synthetic one.
