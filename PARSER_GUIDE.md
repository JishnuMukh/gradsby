# Parser guide

An adapter turns one school's audit page into a `DegreeAudit`. The parser has been checked
against the layout of one real campus page. Expect another campus to need changes.

## Capture an audit

Use your own audit, or one its owner gave you for this purpose. Never automate the campus login.

1. Sign in yourself and open the audit. Wait until every block has loaded, and expand collapsed ones.
2. In DevTools, right-click `<html>` in the Elements panel, then choose Copy > Copy outerHTML. View
   Source is not enough, because newer Degree Works pages build the audit in the browser.
3. Save it to `tests/fixtures/private/<school>.html`. Git ignores that folder.

## Sanitize it

Do this before you share the file with anyone, including an AI assistant.

1. Delete every `<script>`, `<iframe>`, `<link>`, `<meta>`, comment and hidden input. They can hold
   tokens and student records.
2. Replace the name, ID number, email, birth date, advisor, GPA, holds and notes.
3. Remove query strings and IDs from every `href`, `src` and `data-*` value.
4. Change grades, terms and the order of electives. A full course history can identify someone even
   without a name.
5. Search for your name, ID, email and birth year. Then open the file offline and read all of it.

Sanitized captures still stay in `tests/fixtures/private/`. Before committing, confirm this prints the
path:

```
git check-ignore -v tests/fixtures/private/<school>.html
```

## Build a synthetic fixture

Committed fixtures are written from scratch. Copy the tag structure, class names and attributes from
your private capture, and invent the student, courses, grades and school. Save it in
`tests/fixtures/`, as with `sample-degreeworks.html`, and say in a comment at the top that it is
invented.

## Rules every adapter follows

- Count a course as passed only for a grade known to earn credit. A course with any other grade, or one
  still marked in progress more than a term after its own, goes in `unclear`. The planner asks the student.
- Record the audit's own figures in `creditsRead`. "Credits applied" may or may not include work in
  progress, so earned credit is worked out again once the student has answered every unclear course.
- Do not turn a residency or course-level minimum into courses. Other required courses usually meet it.
- Do not turn the degree's own total ("you still need 83 more credits") into courses. The requirements
  listed below it fill it, and the planner offers electives for any gap.
- Courses without a printed credit value count as 3, with a warning. The planner says when that makes
  the plan longer than the degree.
- Never take the program name from a heading that does not name a degree or major. It could be a name.

## Write the adapter

```ts
interface AuditAdapter {
  id: string;
  label: string;
  canParse(doc: Document): boolean;
  parse(doc: Document, now: Date): ParseResult;
}
```

1. Add the adapter in `src/core/parser/` and list it in `registry.ts`, before the general one.
2. `canParse` looks for two or more structural markers. A page title alone is too weak.
3. `parse` only reads. It does not change the page, click, scroll or fetch.
4. Work from roles, headings and row order, as `walk.ts` does. Avoid class names, which can change
   with each Degree Works release, and `nth-child`.
5. Read text with `textContent`. Never pass page content to `innerHTML`.
6. Map each row to `completed`, `transfer`, `in-progress` or `remaining`.
7. Turn "choose one from" into a course with `placeholder: true`. Do not pick for the student.
8. Return warnings for rows you cannot read. Never drop them silently. If there is no usable audit,
   return `{ ok: false, errors }`.
9. Validate the result with `DegreeAuditSchema`.
10. Leave out the name, ID and GPA. Pass titles through `createRedactor` in `redact.ts` as a second
    check.

Test the normal page, an unrelated page, a page with one block missing, and a page with an odd credit
value such as `3:4` or `0.5`.

## Known limits

- Audits seldom list prerequisites. Only a stated "Prerequisite:" or "Corequisite:" becomes an edge,
  with `source: 'audit'`. The student adds the rest, which get `source: 'user'`. Never infer an edge
  from course numbers.
- An either-or prerequisite cannot be stored as edges, so it needs the student to decide.
- Audits rarely say which terms a course runs. The default is all three, and the student can edit it.
- One course can satisfy two blocks. Count its credits once.
- Credit ranges and wildcards such as `CS 3@` need the student to choose.
- Schools change labels, block order and styles, so one adapter may not cover another campus.
- What-if audits and saved plans use different pages and are not handled.
- An audit inside a cross-origin frame cannot be read from the top page.
