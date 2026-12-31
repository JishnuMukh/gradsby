---
name: verify-extension
description: Build Gradsby and check that it works in a browser. Use before saying a feature or fix is done, or when the user asks to test, run or screenshot the extension.
---

# Verify the extension

1. Run `npm run verify`. Fix failures before going on.
2. Run `npm run test:e2e`. If the Playwright browser is missing, ask before downloading it.
3. Read `.output/chrome-mv3/manifest.json`. Permissions must match `wxt.config.ts`, with no
   `host_permissions`.
4. Load `.output/chrome-mv3` in an isolated browser profile. Never use the user's own profile or a
   campus site.
5. With the sample audit, check at 1280 × 800 and 1440 × 900, in light and dark:
   - The map draws in both layouts.
   - Dragging a course before its prerequisite marks it blocked, with text.
   - The same move works from the keyboard.
   - A 6-credit last semester after a full Fall shows 50% Pell and a 75% loan limit.
   - Reloading the planner keeps the plan.
6. Confirm the console has no errors and the network log has no requests other than the
   course lookup to the audit's own site.
7. Look at the screenshots for clipped text, overlap and missing states.

Report what ran, what passed and what failed. List anything you did not check.
