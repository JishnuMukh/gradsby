/** Colours repeat the values in assets/theme.css, which cannot reach a campus page. */
export const LAUNCHER_CSS = `
:host {
  all: initial;
  display: block;
  margin: 12px 0;
  --paper: #fdfcfa;
  --ink: #16191d;
  --ink-2: #535a63;
  --rule: #8a8a82;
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
  align-items: stretch;
  max-width: 360px;
  border: 1px solid var(--rule);
  border-radius: 3px;
  background: var(--paper);
  color: var(--ink);
  font: 500 14px/20px system-ui, sans-serif;
}
button {
  all: unset;
  box-sizing: border-box;
  padding: 7px 12px;
  cursor: pointer;
}
button:hover { text-decoration: underline; }
button:active { opacity: 0.7; }
button:focus-visible { outline: 2px solid var(--ink); outline-offset: 2px; }
button:disabled { cursor: progress; opacity: 0.6; }
.dismiss { border-left: 1px solid var(--rule); color: var(--ink-2); }
.status {
  flex-basis: 100%;
  margin: 0;
  padding: 8px 12px;
  border-top: 1px solid var(--rule);
  font-weight: 400;
}
.status:empty { display: none; }
.choice { display: flex; flex-basis: 100%; gap: 8px; padding: 0 12px 12px; }
.choice[hidden] { display: none; }
.choice button { padding: 5px 12px; border: 1px solid var(--rule); border-radius: 3px; }
.choice .replace { border-color: var(--ink); background: var(--ink); color: var(--paper); }
`;
