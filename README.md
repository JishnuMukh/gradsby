# Gradsby for Degree Works

A Chrome extension that plans your remaining college semesters from a degree audit. It shows which
prerequisites hold up graduation and what each graduation date would cost.

It runs in your browser. There is no account and no server.

## Status

Version 0.1.0, not in the Chrome Web Store. The parser has been checked against the layout of
one real audit page, so it may not read your school's page correctly. If it doesn't, you can paste a
course list into the planner instead.

## Install from source

You need Git, Node.js, and Chrome or another Chromium browser such as Brave or Edge.

```
git clone https://github.com/JishnuMukh/gradsby.git
cd gradsby
npm install
npm run build
```

1. Open `chrome://extensions` in the browser where you sign in to your school, and turn on Developer
   mode.
2. Choose Load unpacked and select `.output/chrome-mv3`. The folder is hidden on a Mac. Press
   Cmd+Shift+. in the file window to see it.

## Try it without a login

Click the Gradsby icon and choose Try sample audit. It uses an invented student and school.

## How it works

1. Open your degree audit, click the Gradsby icon, and choose Read this audit. Nothing is saved
   until you do.
2. The planner opens in its own tab with your remaining courses.
3. Read the notes at the top. Gradsby asks your school's Degree Works site for the credits and
   prerequisites of each course you still need. It tells you when a course needs something your audit
   does not show. It never guesses, so add any prerequisite the site leaves out.
4. Enter your school's tuition, housing and aid.
5. Check the list of what is missing. If your degree needs credits the audit does not name, one click
   adds elective placeholders so the cost is not too low.
6. Compare plans: standard, early with heavier terms, early with summers, extended, or your own.

The plan map has two layouts. "By term" puts each semester in a column, and you drag courses between
them. "By prerequisite" shows what depends on what.

The cost table compares each plan with the standard one. It applies 2026–27 federal rules to show how a
light semester changes a Pell Grant or Direct Loan limit. Loans are listed apart and never lower the
cost of a plan.

## Limits

- Cost and aid figures are estimates. Confirm them with your financial aid office.
- A plan is not a promise that a course will run, have a seat, or count toward your degree. Check with
  your advisor.
- Summer Pell, Parent PLUS, aggregate loan limits and most state aid are not modeled.
- Tuition is only as accurate as the numbers you enter.

[DOMAIN_RULES.md](DOMAIN_RULES.md) lists the rules and assumptions, with sources.

## Privacy

Gradsby saves your audit and plan on your device and sends them nowhere. After you choose to read an
audit, it sends the codes of your remaining courses to your own school's Degree Works site, to look up
their details. It does not save your name, student ID or GPA. See [PRIVACY.md](PRIVACY.md).

## Development

```
npm run dev       # build with reload
npm run verify    # typecheck, lint, unit tests, build
npm run test:e2e  # Playwright against the built extension
```

`test:e2e` uses Playwright's Chromium (`npx playwright install chromium`). To use one you already have,
set `CHROMIUM_PATH` to its executable. Branded Chrome does not load unpacked extensions this way.

Start with [ARCHITECTURE.md](ARCHITECTURE.md). To support another campus, read
[PARSER_GUIDE.md](PARSER_GUIDE.md) first. Never commit a real audit, even a sanitized one.

## License

MIT. See [LICENSE](LICENSE).

Not affiliated with Ellucian or any university. Degree Works is a trademark of Ellucian.
