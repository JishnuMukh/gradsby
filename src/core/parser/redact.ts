import { clean, textOf } from './text';

const LABEL = /^(?:student\s*)?(?:name|id|number|advisors?|e-?mail)\s*:?$/i;
const EMAIL = /[\w.+-]+@[\w-]+\.[\w.-]+/g;
const LONG_NUMBER = /\b[A-Z]?\d{6,}\b/g;
const GPA = /\bGPA\b\s*:?\s*\d(?:\.\d+)?|\b\d\.\d{2,}\s*GPA\b/gi;
const LAST_FIRST = /^[\p{L}'’. -]{2,40},\s*[\p{L}'’. -]{2,40}$/u;
const TWO_WORDS = /^[\p{L}'’.-]+(?:\s+[\p{L}'’.-]+){1,3}$/u;

/**
 * Finds the student and advisor names printed in the page header. They are held only long enough
 * to strip them from parsed titles, and are never returned to a caller that stores data.
 */
function privateNames(doc: Document): string[] {
  const names = new Set<string>();
  const add = (value: string, paired: boolean): void => {
    if (LAST_FIRST.test(value)) {
      const [last = '', first = ''] = value.split(',').map(clean);
      names.add(value).add(`${first} ${last}`);
    } else if (paired && TWO_WORDS.test(value)) {
      names.add(value);
    }
  };
  for (const element of doc.querySelectorAll('dt,dd,th,td,span,div,p,label,strong,b')) {
    if (element.childElementCount > 0 || !LABEL.test(clean(element.textContent ?? ''))) continue;
    const siblings = element.parentElement ? [...element.parentElement.children] : [];
    for (const near of [element.previousElementSibling, element.nextElementSibling]) {
      if (near) add(textOf(near), siblings.length === 2);
    }
  }
  return [...names].sort((a, b) => b.length - a.length);
}

/** Second line of defence behind only reading requirement blocks. */
export function createRedactor(doc: Document): (text: string) => string {
  const names = privateNames(doc);
  return (text) => {
    let result = text.replace(EMAIL, '').replace(GPA, '').replace(LONG_NUMBER, '');
    for (const name of names) result = result.replaceAll(name, '');
    return clean(result);
  };
}
