/** Colours repeat the values in assets/theme.css, which cannot reach a campus page. */
export const LAUNCHER_CSS = `
:host {
  all: initial;
  display: block;
  margin: 12px 0;
  --sheet: #ffffff;
  --well: #e8f2f5;
  --ink: #0a2f4a;
  --ink-2: #456177;
  --rule: #d3e1e7;
  --rule-strong: #7593a4;
  --accent: #ff6f43;
  --accent-ink: #2e0f03;
}
:host([data-floating]) {
  position: fixed;
  right: 16px;
  bottom: 16px;
  margin: 0;
  z-index: 2147483000;
}
.bar {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
  box-sizing: border-box;
  max-width: 360px;
  padding: 4px;
  border: 1px solid var(--rule);
  border-radius: 14px;
  background: var(--sheet);
  color: var(--ink);
  font: 600 14px/20px system-ui, sans-serif;
  box-shadow: 0 8px 20px -10px rgb(3 32 56 / 0.45);
}
button {
  all: unset;
  box-sizing: border-box;
  padding: 8px 14px;
  border-radius: 10px;
  cursor: pointer;
}
button:hover { background: var(--well); }
button:active { background: var(--rule); }
button:focus-visible { outline: 3px solid var(--ink); outline-offset: 2px; }
button:disabled { cursor: progress; }
.open, .choice .replace { background: var(--accent); color: var(--accent-ink); }
.open:hover, .choice .replace:hover { background: #f5673c; }
.open:active, .choice .replace:active { background: #ea5e33; }
.dismiss { color: var(--ink-2); }
.status { flex-basis: 100%; margin: 0; padding: 6px 10px 8px; font-weight: 400; }
.status:empty { display: none; }
.choice { display: flex; flex-basis: 100%; gap: 8px; padding: 0 10px 8px; }
.choice[hidden] { display: none; }
.choice .keep { box-shadow: inset 0 0 0 1px var(--rule-strong); }
`;
