---
name: cws-release-check
description: Audit a LedgerPath build against the Chrome Web Store checklist. Use before a release or store submission, or when the user asks whether the extension is ready to publish.
---

# Chrome Web Store release check

This skill checks. It does not upload, submit or pay. The user does those.

1. Run the `verify-extension` skill.
2. Run `npm run zip` and list the archive in `.output/`. Look for fixtures, `.env` files, source maps
   and private paths.
3. Search the built files for `http://` and `https://`. Explain each match. Namespaces and links the
   user clicks are fine. Remote scripts, fonts and requests are not.
4. Search for `eval(`, `new Function` and API keys.
5. Compare the built manifest with the permission reasons in ROADMAP.md.
6. Count characters: name 75 or fewer, summary 132 or fewer.
7. Check image sizes: 128px icon, 1280 × 800 screenshots, 440 × 280 tile. Screenshots use sample data.
8. Compare PRIVACY.md with the code: what is read, each stored item, any network call. Confirm the
   contact TODO is gone.
9. Compare the README and listing with what the build does.
10. Check the current Chrome Web Store documentation for changed limits or policies.

Report blockers first, then warnings. Check a box in ROADMAP.md only for something you verified in this
run. Leave account, fee and disclosure items to the user.
