import { clean, textOf } from './text';

export type AuditEvent =
  | { kind: 'heading'; text: string }
  | { kind: 'text'; text: string }
  /** `element` lets the caller walk inside a row that turned out not to be a course. */
  | { kind: 'row'; cells: string[]; element: Element }
  | { kind: 'break' };

const ROW = 'tr,[role="row"]';
const CELL = 'td,th,[role="cell"],[role="gridcell"],[role="columnheader"],[role="rowheader"]';
const HEADING = 'h1,h2,h3,h4,h5,h6,[role="heading"]';
/** Page furniture, plus the header card that holds the student's name, ID and GPA. */
const SKIP =
  'script,style,template,noscript,svg,nav,input,select,textarea,[role="banner"],[role="dialog"],[role="navigation"],#student-details';
const NON_INLINE =
  ':not(a,span,b,strong,em,i,small,sup,sub,button,abbr,u,mark,br,svg,svg *,script,style)';

function rowCells(row: Element): string[] {
  const isNested = (cell: Element): boolean => {
    const outer = cell.parentElement?.closest(CELL);
    return outer != null && row.contains(outer);
  };
  return [...row.querySelectorAll(CELL)].filter((cell) => !isNested(cell)).map(textOf);
}

/**
 * Flattens the page into headings, table rows and text runs in reading order. Working from roles
 * and order avoids the hashed class names, which change with each Degree Works release.
 */
export function* walkAudit(root: Element): Generator<AuditEvent> {
  if (root.matches(SKIP)) return;
  if (root.matches(HEADING)) {
    yield { kind: 'heading', text: textOf(root) };
    return;
  }
  if (root.matches(ROW)) {
    yield { kind: 'break' };
    // A requirement row can wrap a nested course table, so only leaf rows are read as cells.
    if (!root.querySelector(ROW)) yield { kind: 'row', cells: rowCells(root), element: root };
    else yield* walkChildren(root);
    yield { kind: 'break' };
    return;
  }
  if (root.querySelector(NON_INLINE) === null) {
    const text = textOf(root);
    if (text) yield { kind: 'text', text };
    return;
  }
  yield* walkChildren(root);
}

export function* walkChildren(root: Element): Generator<AuditEvent> {
  for (const child of root.childNodes) {
    if (child instanceof Element) yield* walkAudit(child);
    else if (child.nodeType === 3) {
      const text = clean(child.textContent ?? '');
      if (text) yield { kind: 'text', text };
    }
  }
}
