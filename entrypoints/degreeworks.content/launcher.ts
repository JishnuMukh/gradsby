import { LAUNCHER_CSS } from './style';

export const HOST_ID = 'gradsby-launcher';

export interface Launcher {
  host: HTMLElement;
  showStatus(text: string): void;
  setBusy(busy: boolean): void;
  askToReplace(): void;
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

interface LauncherHandlers {
  onOpen(): void;
  onReplace(): void;
  onDismiss(): void;
}

/** Scripts on the campus page can reach these buttons, so only a press by a person counts. */
function onPress(button: HTMLButtonElement, run: () => void): void {
  button.addEventListener('click', (event) => {
    if (event.isTrusted) run();
  });
}

function labelled(className: string, text: string): HTMLButtonElement {
  const button = element('button', className, text);
  button.type = 'button';
  return button;
}

/** Plain DOM in a shadow root, so campus styles and ours cannot affect each other. */
export function createLauncher(handlers: LauncherHandlers): Launcher {
  const host = document.createElement('div');
  host.id = HOST_ID;
  const root = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = LAUNCHER_CSS;

  const bar = element('div', 'bar');
  bar.setAttribute('role', 'group');
  bar.setAttribute('aria-label', 'Gradsby');
  const open = labelled('open', 'Open in Gradsby');
  const dismiss = labelled('dismiss', 'Hide');
  dismiss.setAttribute('aria-label', 'Hide the Gradsby button on this page');
  const status = element('p', 'status');
  status.setAttribute('role', 'status');

  const replace = labelled('replace', 'Replace it');
  const keep = labelled('keep', 'Keep it');
  const choice = element('div', 'choice');
  choice.append(replace, keep);
  choice.hidden = true;

  function endChoice(): void {
    if (choice.hidden) return;
    choice.hidden = true;
    status.textContent = '';
  }

  onPress(open, () => {
    endChoice();
    handlers.onOpen();
  });
  onPress(replace, () => {
    endChoice();
    handlers.onReplace();
  });
  onPress(keep, () => {
    endChoice();
    open.focus();
  });
  onPress(dismiss, handlers.onDismiss);
  bar.append(open, dismiss, status, choice);
  root.append(style, bar);

  return {
    host,
    showStatus: (text) => {
      status.textContent = text;
    },
    setBusy: (busy) => {
      open.disabled = busy;
    },
    // The plan is not named here, because the campus page can read this text.
    askToReplace: () => {
      status.textContent =
        'This replaces the courses and plan you have saved in Gradsby. Your prices and aid settings stay.';
      choice.hidden = false;
      keep.focus();
    },
  };
}

/** Some schools share the heading's line with print and menu icons, which the button would squeeze. */
function headingRow(heading: Element): Element {
  const parent = heading.parentElement;
  if (!parent || parent.childElementCount < 2) return heading;
  const { display, flexDirection } = getComputedStyle(parent);
  return display.endsWith('flex') && flexDirection.startsWith('row') ? parent : heading;
}

/** Puts the button under the page heading when there is one, otherwise in the corner. */
export function placeLauncher(host: HTMLElement): void {
  const heading = document.querySelector('#main-content h1, main h1, [role="main"] h1');
  // Once placed under a plain heading, the button is a second child and must not change the answer.
  const anchor = heading && (heading.nextElementSibling === host ? heading : headingRow(heading));
  const target = anchor?.parentElement;
  host.toggleAttribute('data-floating', !target);
  if (anchor && target) {
    if (anchor.nextElementSibling !== host) anchor.after(host);
  } else if (host.parentElement !== document.body) {
    document.body.append(host);
  }
}
