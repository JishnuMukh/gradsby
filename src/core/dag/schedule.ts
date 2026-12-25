import { type PlanConstraints, type Term, type TermAllocation, termIndex } from '../schema';
import { incomingLinks, type RemainingGraph, type Unit, type UnitLink } from './graph';
import { type PickStrategy, pick, toUnits } from './select';

/** Below this, federal aid and many scholarships shrink, so a short final term is worth avoiding. */
export const FULL_TIME_CREDITS = 12;

export interface PackContext {
  graph: RemainingGraph;
  /** Schedulable units, most urgent first. */
  queue: Unit[];
  constraints: PlanConstraints;
}

export interface Slot {
  term: Term;
  units: Unit[];
}

export interface Schedule {
  slots: Slot[];
  /** Slot position of each placed unit. */
  position: Map<Unit, number>;
}

export function termLimit(term: Term, cap: number, constraints: PlanConstraints): number {
  return term.season === 'Summer' ? Math.min(cap, constraints.maxSummerCredits) : cap;
}

export function slotCredits(slot: Slot): number {
  return slot.units.reduce((sum, unit) => sum + unit.credits, 0);
}

function isReady(links: UnitLink[], position: Map<Unit, number>, at: number, joining: Set<Unit>) {
  return links.every(({ unit, gap }) => {
    const placedAt = position.get(unit);
    if (placedAt === undefined) return gap === 0 && joining.has(unit);
    return placedAt + gap <= at;
  });
}

/** List scheduling: fill each term in turn from the most urgent courses that are ready. */
export function schedule(
  { graph, queue, constraints }: PackContext,
  terms: Term[],
  cap: number,
  strategy: PickStrategy,
): Schedule {
  const position = new Map<Unit, number>();
  const slots: Slot[] = [];
  const links = new Map(queue.map((unit) => [unit, incomingLinks(graph, unit)]));

  for (const [at, term] of terms.entries()) {
    if (position.size === queue.length) break;
    const slot: Slot = { term, units: [] };
    slots.push(slot);
    let room = toUnits(termLimit(term, cap, constraints));

    // Placing a lecture readies its lab for the same term, so repeat until nothing is added.
    for (let added = true; added; ) {
      const open = queue.filter(
        (unit) => !position.has(unit) && unit.seasons.includes(term.season),
      );
      const bundles: Unit[][] = [];
      const bundled = new Set<Unit>();
      for (const unit of open) {
        if (bundled.has(unit) || !isReady(links.get(unit) ?? [], position, at, new Set())) continue;
        const bundle = new Set([unit]);
        let size = toUnits(unit.credits);
        for (const partner of open) {
          const partnerLinks = links.get(partner) ?? [];
          if (bundled.has(partner) || bundle.has(partner)) continue;
          if (!partnerLinks.some((from) => from.gap === 0 && bundle.has(from.unit))) continue;
          if (!isReady(partnerLinks, position, at, bundle)) continue;
          if (size + toUnits(partner.credits) > room) continue;
          bundle.add(partner);
          size += toUnits(partner.credits);
        }
        for (const member of bundle) bundled.add(member);
        bundles.push([...bundle]);
      }

      const sizes = bundles.map((bundle) =>
        bundle.reduce((sum, unit) => sum + toUnits(unit.credits), 0),
      );
      const chosen = pick(strategy, sizes, room);
      for (const index of chosen) {
        room -= sizes[index] ?? 0;
        for (const unit of bundles[index] ?? []) {
          position.set(unit, at);
          slot.units.push(unit);
        }
      }
      added = chosen.length > 0;
    }
  }

  while (slots.at(-1)?.units.length === 0) slots.pop();
  return { slots, position };
}

function canMoveToEnd(graph: RemainingGraph, unit: Unit, { slots, position }: Schedule): boolean {
  const last = slots.length - 1;
  const from = position.get(unit);
  const lastSlot = slots[last];
  if (from === undefined || !lastSlot || !unit.seasons.includes(lastSlot.term.season)) return false;
  // Keeps a lab in the same term as its lecture.
  const leavesPartner = incomingLinks(graph, unit).some(
    (link) => link.gap === 0 && position.get(link.unit) === from,
  );
  if (leavesPartner) return false;
  return graph.units.every((later) => {
    const at = position.get(later);
    if (at === undefined || later === unit) return true;
    return incomingLinks(graph, later).every((link) => link.unit !== unit || last + link.gap <= at);
  });
}

/** Tops up a short final Fall or Spring term from heavier earlier ones, without adding a term. */
export function balanceFinalTerm(ctx: PackContext, plan: Schedule, cap: number): Schedule {
  const position = new Map(plan.position);
  const slots = plan.slots.map((slot) => ({ ...slot, units: [...slot.units] }));
  const last = slots.at(-1);
  if (!last || last.term.season === 'Summer') return plan;

  const findDonor = (keepFullTime: boolean) => {
    const credits = slotCredits(last);
    for (const donor of slots.slice(0, -1).reverse()) {
      if (donor.term.season === 'Summer') continue;
      for (const unit of [...donor.units].reverse()) {
        const left = slotCredits(donor) - unit.credits;
        const gained = credits + unit.credits;
        const floor = keepFullTime ? FULL_TIME_CREDITS : Math.min(FULL_TIME_CREDITS, gained);
        const improves = left >= floor;
        if (unit.credits > 0 && improves && gained <= cap) {
          if (canMoveToEnd(ctx.graph, unit, { slots, position })) return { donor, unit };
        }
      }
    }
    return null;
  };

  while (slotCredits(last) < FULL_TIME_CREDITS) {
    // A term with credits to spare gives first, so topping up one term does not cut another.
    const move = findDonor(true) ?? findDonor(false);
    if (!move) break;
    move.donor.units = move.donor.units.filter((unit) => unit !== move.unit);
    last.units.push(move.unit);
    position.set(move.unit, slots.length - 1);
  }
  return { slots, position };
}

/** Lower is better, compared left to right: unplaced units, finish, aid-relevant shortfall. */
export function scoreSchedule({ queue }: PackContext, plan: Schedule): number[] {
  const last = plan.slots.at(-1);
  const short = (slot: Slot) =>
    slot.term.season === 'Summer' ? 0 : Math.max(0, FULL_TIME_CREDITS - slotCredits(slot));
  return [
    queue.length - plan.position.size,
    last ? termIndex(last.term) : 0,
    last ? short(last) : 0,
    plan.slots.reduce((sum, slot) => sum + short(slot), 0),
  ];
}

export function toAllocations(plan: Schedule): TermAllocation[] {
  return plan.slots
    .filter((slot) => slot.units.length > 0 || slot.term.season !== 'Summer')
    .map((slot) => ({
      term: slot.term,
      courseIds: slot.units.flatMap((unit) => unit.courses.map((course) => course.id)),
    }));
}
