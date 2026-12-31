---
paths:
  - "entrypoints/**"
  - "wxt.config.ts"
---

# Extension rules

- Permissions stay at `activeTab`, `scripting`, `storage` and optional `https://*.edu/*`. A new one
  needs the user's approval and a justification in ROADMAP.md.
- Never add `host_permissions`. Request one campus origin at a time, from a click.
- Call `permissions.request` before any `await` in the click handler, or the user gesture is lost.
- No remote code, `eval` or remote fonts. `connect-src` stays `'self'`.
- One kind of network request is allowed: `lookup.ts` in the content script asks the campus site it runs
  on about remaining courses, after a click. It sends a course code and nothing else, and never follows
  a redirect. Any other request needs the user's approval and a change to PRIVACY.md first.
- Content script: no React, Tailwind or theme CSS. It adds one plain DOM button in a shadow root on
  allowed sites and changes nothing else. It saves an audit only after a click.
- The service worker can stop at any time. Keep state in storage and register listeners at the top
  level, synchronously.
- Validate messages and stored values with Zod. Page content is untrusted.
- Declare storage items once with their `local:` keys. Do not use `sync`.
- Handle a tab where scripts cannot run, such as `chrome://` or the Web Store, with a plain message.
- After changing `wxt.config.ts`, build and read `.output/chrome-mv3/manifest.json`.
