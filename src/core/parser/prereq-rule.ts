/** What a course needs, as the school's catalog states it. */
export type PrereqRule =
  | { kind: 'course'; code: string; sameTerm: boolean }
  /** A placement test or a milestone, which the catalog gives only as a code. */
  | { kind: 'condition'; name: string }
  | { kind: 'all' | 'any'; rules: PrereqRule[] };

export interface RuleRow {
  connector: string;
  open: string;
  rule: PrereqRule;
  close: string;
}

/**
 * Reads rows such as `( A`, `or B )`, `and C`. "And" binds tighter than "or" where brackets are
 * missing. Null when the rows do not form a rule.
 */
export function buildRule(rows: readonly RuleRow[]): PrereqRule | null {
  type Token = '(' | ')' | 'and' | 'or' | PrereqRule;
  const tokens: Token[] = [];
  for (const [index, row] of rows.entries()) {
    const joiner = { A: 'and', O: 'or' }[row.connector.charAt(0).toUpperCase()] as
      | 'and'
      | 'or'
      | undefined;
    if (index > 0) {
      if (!joiner) return null;
      tokens.push(joiner);
    }
    for (const bracket of row.open.replace(/[^(]/g, '')) tokens.push(bracket as '(');
    tokens.push(row.rule);
    for (const bracket of row.close.replace(/[^)]/g, '')) tokens.push(bracket as ')');
  }

  let at = 0;
  const group = (
    kind: 'all' | 'any',
    word: 'and' | 'or',
    part: () => PrereqRule | null,
  ): PrereqRule | null => {
    const rules: PrereqRule[] = [];
    do {
      const rule = part();
      if (!rule) return null;
      rules.push(rule);
    } while (tokens[at] === word && ++at);
    return rules.length === 1 ? (rules[0] ?? null) : { kind, rules };
  };
  const either = (): PrereqRule | null => group('any', 'or', () => group('all', 'and', single));
  const single = (): PrereqRule | null => {
    const token = tokens[at++];
    if (typeof token === 'object') return token;
    if (token !== '(') return null;
    const inside = either();
    return tokens[at++] === ')' ? inside : null;
  };
  const rule = either();
  return at === tokens.length ? rule : null;
}

/** Where a course named by a rule stands in the student's audit. */
export type Standing = 'taken' | 'planned' | 'unsure' | 'absent';

type Link = Extract<PrereqRule, { kind: 'course' }>;

interface RuleOutcome {
  met: boolean;
  /** Planned courses that have to come first. */
  links: Link[];
  /** Parts that nothing on the audit meets. */
  missing: PrereqRule[];
  /** Parts that more than one planned course would meet, with the courses each way needs. */
  choices: { rule: PrereqRule; ways: Link[][] }[];
  conditions: string[];
  unsure: boolean;
}

const NOTHING: RuleOutcome = {
  met: false,
  links: [],
  missing: [],
  choices: [],
  conditions: [],
  unsure: false,
};

/**
 * Compares a rule with the audit. A choice settles itself when one option is taken, or when exactly
 * one is in the plan. Otherwise it is reported, because only the student can decide.
 */
export function settleRule(rule: PrereqRule, standing: (code: string) => Standing): RuleOutcome {
  if (rule.kind === 'condition') return { ...NOTHING, conditions: [rule.name] };
  if (rule.kind === 'course') {
    const place = standing(rule.code);
    if (place === 'taken') return { ...NOTHING, met: true };
    if (place === 'planned') return { ...NOTHING, links: [rule] };
    return place === 'unsure' ? { ...NOTHING, unsure: true } : { ...NOTHING, missing: [rule] };
  }

  const parts = rule.rules.map((part) => settleRule(part, standing));
  if (rule.kind === 'all') {
    const links = parts.flatMap((part) => part.links);
    const linked = new Set(links.map((link) => link.code));
    return {
      met: parts.every((part) => part.met),
      links,
      missing: parts.flatMap((part) => part.missing),
      choices: parts
        .flatMap((part) => part.choices)
        .filter(({ ways }) => !ways.some((way) => way.every((link) => linked.has(link.code)))),
      conditions: parts.flatMap((part) => part.conditions),
      unsure: parts.some((part) => part.unsure),
    };
  }

  if (parts.some((part) => part.met)) return { ...NOTHING, met: true };
  const ways = parts
    .filter(
      (part) =>
        !part.unsure &&
        part.missing.length + part.choices.length + part.conditions.length === 0 &&
        part.links.length > 0,
    )
    .map((part) => part.links);
  if (ways.length === 1) return { ...NOTHING, links: ways[0] ?? [] };
  if (ways.length > 1) return { ...NOTHING, choices: [{ rule, ways }] };
  if (parts.some((part) => part.unsure)) return { ...NOTHING, unsure: true };
  const conditions = parts.flatMap((part) => part.conditions);
  if (conditions.length > 0) return { ...NOTHING, conditions };
  return { ...NOTHING, missing: [rule] };
}

const MOST_NAMED = 6;

export function describeRule(rule: PrereqRule): string {
  if (rule.kind === 'course') return rule.code;
  if (rule.kind === 'condition') return rule.name;
  const names = rule.rules.map((part) =>
    part.kind === 'all' || part.kind === 'any' ? `(${describeRule(part)})` : describeRule(part),
  );
  const shown = names.length > MOST_NAMED ? names.slice(0, MOST_NAMED - 1) : names;
  const rest = names.length - shown.length;
  const last = rest > 0 ? `${rest} others` : shown.pop();
  return `${shown.join(', ')} ${rule.kind === 'all' ? 'and' : 'or'} ${last}`;
}
