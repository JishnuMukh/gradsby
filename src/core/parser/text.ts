export function clean(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

/** Joins text nodes with a space so `<b>CS</b><i>201</i>` does not collapse into `CS201`. */
export function textOf(node: Node): string {
  const parts: string[] = [];
  const visit = (current: Node): void => {
    if (current.nodeType === 3) {
      parts.push(current.textContent ?? '');
      return;
    }
    if (
      current instanceof Element &&
      /^(script|style|svg|template|noscript)$/i.test(current.tagName)
    )
      return;
    for (const child of current.childNodes) visit(child);
  };
  visit(node);
  return clean(parts.join(' ')).replace(/\s+([,;:.)])/g, '$1');
}

const SMALL_WORDS = /^(?:and|or|of|the|in|for|to|with)$/i;

/** `GENERAL ELECTIVES` becomes `General Electives`. Short or vowelless words stay, as in `GER` or `YWCC`. */
export function withoutCapitals(text: string): string {
  if (text !== text.toUpperCase()) return text;
  return text.replace(/\p{L}+/gu, (word) => {
    if (SMALL_WORDS.test(word)) return word.toLowerCase();
    const isWord = word.length >= 4 && /[AEIOU]/.test(word);
    return isWord ? word.charAt(0) + word.slice(1).toLowerCase() : word;
  });
}

/** Cuts at a word, so a quoted sentence never ends in half of one. */
export function shorten(text: string, max: number): string {
  if (text.length <= max) return text.replace(/\.$/, '');
  return `${text.slice(0, max).replace(/[\s,;:.]+\S*$/, '')}…`;
}

export function slug(text: string): string {
  const value = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return value || 'item';
}

/** Returns `base`, or `base-2`, `base-3` and so on when it is already taken. */
export function uniqueId(base: string, taken: { has(id: string): boolean }): string {
  if (!taken.has(base)) return base;
  let n = 2;
  while (taken.has(`${base}-${n}`)) n += 1;
  return `${base}-${n}`;
}

export function plural(count: number, one: string, many = `${one}s`): string {
  return `${count} ${count === 1 ? one : many}`;
}
