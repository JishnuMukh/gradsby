---
paths:
  - "src/core/finance/**"
  - "tests/unit/finance/**"
---

# Financial engine rules

DOMAIN_RULES.md is the specification and docs/AID_RESEARCH.md is its source. Do not change a rule from
memory. Cite the source code, such as [H4], in the change.

- Pure functions. No React, DOM, storage, `Date.now()` or randomness.
- One loan rule per academic year. `final-period` replaces the others and never stacks.
- No 50% cap for reduced-limit borrowers. No exemption for existing borrowers.
- Compare Pell with the $740 minimum before rounding to $5. Intensity uses the school's full-time
  definition, 12 by default.
- Reduce subsidized and unsubsidized limits separately, then round each to whole dollars.
- Multiply before dividing: `Math.round((credits * 100) / 24)`.
- Loans never enter `gross` or `net`.
- Summer credits do not count toward the loan percentage or Pell.
- Award-year amounts are named constants in one place, with the year in the name.
- When a figure cannot be computed, return a notice with `amountLost: null`. Do not guess.
- Keep fixtures A to F passing. A new rule needs a fixture on each side of its boundary.
