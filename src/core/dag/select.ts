/** Credits as whole hundredths, so 1.5-credit labs never hit floating point drift. */
export function toUnits(credits: number): number {
  return Math.round(credits * 100);
}

/**
 * `priority` takes candidates in order and skips what does not fit.
 * `fill` picks the fullest possible term, preferring earlier candidates among equal totals.
 */
export type PickStrategy = 'priority' | 'fill';

export const PICK_STRATEGIES: readonly PickStrategy[] = ['priority', 'fill'];

function pickByPriority(sizes: number[], room: number): number[] {
  let left = room;
  return sizes.flatMap((size, index) => {
    if (size > left) return [];
    left -= size;
    return [index];
  });
}

function pickFullest(sizes: number[], room: number): number[] {
  const reachable: Set<number>[] = [new Set([0])];
  for (const size of [...sizes].reverse()) {
    const after = reachable[0] ?? new Set([0]);
    const sums = new Set(after);
    for (const sum of after) if (sum + size <= room) sums.add(sum + size);
    reachable.unshift(sums);
  }
  let goal = Math.max(0, ...(reachable[0] ?? []));
  return sizes.flatMap((size, index) => {
    if (!reachable[index + 1]?.has(goal - size)) return [];
    goal -= size;
    return [index];
  });
}

/** Indexes of the chosen candidates. `sizes` and `room` are in hundredths of a credit. */
export function pick(strategy: PickStrategy, sizes: number[], room: number): number[] {
  return strategy === 'fill' ? pickFullest(sizes, room) : pickByPriority(sizes, room);
}
