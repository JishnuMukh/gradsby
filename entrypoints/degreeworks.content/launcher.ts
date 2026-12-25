import { LAUNCHER_CSS } from './style';

export const HOST_ID = 'ledgerpath-launcher';

export interface Launcher {
  host: HTMLElement;
  showStatus(text: string): void;
  setBusy(busy: boolean): void;
}

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text = '',
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

/** Plain DOM in a shadow root, so campus styles and ours cannot affect each other. */
export function createLauncher(handlers: { onOpen(): void; onDismiss(): void }): Launcher {
  const host = document.createElement('div');
  host.id = HOST_ID;
  const root = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = LAUNCHER_CSS;

  const bar = element('div', 'bar');
  bar.setAttribute('role', 'group');
  bar.setAttribute('aria-label', 'LedgerPath');
  const open = element('button', 'open', 'Open in LedgerPath');
  open.type = 'button';
  const dismiss = element('button', 'dismiss', 'Hide');
  dismiss.type = 'button';
  dismiss.setAttribute('aria-label', 'Hide the LedgerPath button on this page');
  const status = element('p', 'status');
  status.setAttribute('role', 'status');

  open.addEventListener('click', () => handlers.onOpen());
  dismiss.addEventListener('click', () => handlers.onDismiss());
  bar.append(open, dismiss, status);
  root.append(style, bar);

  return {
    host,
    showStatus: (text) => {
      status.textContent = text;
    },
    setBusy: (busy) => {
      open.disabled = busy;
    },
  };
}

/** Puts the button under the page heading when there is one, otherwise in the corner. */
export function placeLauncher(host: HTMLElement): void {
  const anchor = document.querySelector('#main-content h1, main h1, [role="main"] h1');
  const target = anchor?.parentElement;
  host.toggleAttribute('data-floating', !target);
  if (anchor && target) {
    if (anchor.nextElementSibling !== host) anchor.after(host);
  } else if (host.parentElement !== document.body) {
    document.body.append(host);
  }
}
