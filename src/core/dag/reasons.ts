import { type PlanConstraints, type Term, termLabel } from '../schema';
import { incomingLinks, linked, type RemainingGraph, type Unit } from './graph';
import { type Schedule, termLimit } from './schedule';

export function joinWords(words: string[], conjunction = 'and'): string {
  if (words.length <= 2) return words.join(` ${conjunction} `);
  return `${words.slice(0, -1).join(', ')}, ${conjunction} ${words.at(-1)}`;
}

export function creditText(credits: number): string {
  return `${credits} ${credits === 1 ? 'credit' : 'credits'}`;
}

/** Shared by the packer and the validator so a loop reads the same in both places. */
export function cycleMessage(codes: string[]): string {
  if (codes.length === 1) return `${codes[0]} lists itself as a prerequisite.`;
  return `${joinWords(codes)} form a prerequisite loop, so none of them can come first.`;
}

interface ReasonInput {
  graph: RemainingGraph;
  constraints: PlanConstraints;
  terms: Term[];
  plan: Schedule;
}

/** States the first thing that kept a course out of the plan, most fundamental cause first. */
export function unplacedReason(unit: Unit, code: string, input: ReasonInput): string {
  const { graph, constraints, terms, plan } = input;
  const codes = unit.courses.map((course) => course.code);
  if (unit.cyclic) return cycleMessage(codes);

  const lastTerm = terms.at(-1);
  if (!lastTerm) return `No terms are open for ${code} by the target term.`;

  const subject = codes.length > 1 ? `${joinWords(codes)} share a term and` : code;
  if (unit.seasons.length === 0) return `${subject} have no season in common.`;

  const offeredTerms = terms.filter((term) => unit.seasons.includes(term.season));
  if (offeredTerms.length === 0) {
    const seasons = joinWords(unit.seasons, 'or');
    const summerOff = !constraints.allowSummer && unit.seasons.every((s) => s === 'Summer');
    return summerOff
      ? `${code} runs only in Summer, and summer terms are off.`
      : `${code} runs only in ${seasons}, and no such term is left by ${termLabel(lastTerm)}.`;
  }

  const limit = Math.max(
    ...offeredTerms.map((term) => termLimit(term, constraints.maxCreditsPerTerm, constraints)),
  );
  if (unit.credits > limit) {
    const verb = codes.length > 1 ? 'total' : 'is';
    return `${subject} ${verb} ${creditText(unit.credits)}, over the limit of ${limit} per term.`;
  }

  const blockers = unit.courses.flatMap((course) =>
    [...linked(graph.prereqs, course.id), ...linked(graph.coreqs, course.id)].flatMap((id) => {
      const blocker = graph.courses.get(id);
      const blockerUnit = graph.unitOf.get(id);
      if (!blocker || !blockerUnit || blockerUnit === unit) return [];
      return [{ course, blocker, at: plan.position.get(blockerUnit) }];
    }),
  );
  const missing = blockers.find((entry) => entry.at === undefined);
  if (missing) {
    return `${missing.course.code} needs ${missing.blocker.code} first, which has no term in this plan.`;
  }

  const earliest = Math.max(
    0,
    ...incomingLinks(graph, unit).map((link) => (plan.position.get(link.unit) ?? 0) + link.gap),
  );
  if (!terms.slice(earliest).some((term) => unit.seasons.includes(term.season))) {
    const latest = blockers.reduce((a, b) => ((b.at ?? 0) > (a.at ?? 0) ? b : a));
    const landsIn = terms[latest.at ?? 0] ?? lastTerm;
    return `${latest.course.code} needs ${latest.blocker.code} first, which lands in ${termLabel(landsIn)}.`;
  }

  const load = creditText(constraints.maxCreditsPerTerm);
  return `No room for ${code} by ${termLabel(lastTerm)} at ${load} per term.`;
}
