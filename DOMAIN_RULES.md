# Domain rules

The rules `src/core/finance` implements, for award year 2026–27. Checked 25 December 2026.
Source codes such as [H4] are defined in [docs/AID_RESEARCH.md](docs/AID_RESEARCH.md). If the two
files disagree, the research file wins.

The app estimates. It never replaces an award letter. Every aid figure shows its as-of date and
"Confirm with your financial aid office."

## Terms and years

- An academic year is Fall, Spring, then Summer. Summer trails the Fall and Spring before it.
- Aid is computed per academic year. Pell is computed per Fall or Spring term inside that year.
- Percentages are whole numbers and halves round up. Multiply before dividing so 87.5 stays exact.

## Tuition

Inputs come from `TuitionProfile`. The student enters or confirms them.

For home credits `c` in a Fall or Spring term:

| Load | Tuition | Overload |
| --- | --- | --- |
| `c = 0` | 0 | 0 |
| `c < bandMin` | `c * belowBandPerCredit` | 0 |
| `bandMin <= c <= bandMax` | `flatRatePerTerm` | 0 |
| `c > bandMax` | `flatRatePerTerm` | `(c - bandMax) * overloadPerCredit` |

- Summer: `c * summerPerCredit`. There is no band.
- Community college: `credits * communityCollegePerCredit`, in summer only. These credits do not count
  toward the home band.
- A term with no home credits has no fees, housing or books. Summer has no books charge.
- Term gross is tuition, overload, community college, fees, housing and books.
- Inflation is a whole percent applied once per academic year after the audit's start year:
  `amount * (1 + pct / 100) ^ yearsAfterStart`. Aid is never inflated.
- Money is kept to the cent. A total is the sum of the lines shown.
- Pell, then scholarships, are each capped at what is left of the term's gross. Refunds are not modeled.
- Net is gross minus scholarships and Pell. Loans are never subtracted.

## Pell Grant

Maximum $7,395. Minimum $740 [DCL].

```
difference     = min(7395, 7395 - SAI)
scheduledAward = difference < 740 ? 0 : roundToNearest5(difference)
intensity      = min(100, round(termCredits / fullTimeCreditsPerTerm * 100))
termPell       = scheduledAward * intensity / 100 / 2
```

- The denominator is the school's own full-time definition, which must be at least 12 credits for
  undergraduates [P3]. The default is 12.
- Compare with the minimum before rounding [P2]. An SAI of 6,656 leaves $739, which does not become
  $740.
- An SAI below zero still gives the maximum, never more [P2].
- Pell is payable below half-time, at the reduced intensity [P4].
- Schools may pay cents or whole dollars [P4]. The app keeps cents.

| SAI | Scheduled award in the app | Reason |
| --- | --- | --- |
| -1,500 to 0 | $7,395 | Capped at the maximum |
| 1,000 | $6,395 | 7,395 - 1,000 |
| 6,655 | $740 | Last SAI with a calculated award |
| 6,656 | $0, with a notice | $739 is under the minimum |
| 14,789 | $0, with a notice | Minimum Pell is still possible |
| 14,790 and up | $0, ineligible | Twice the maximum [DCL] |

From 6,656 to 14,789 a student may still get a Minimum Pell Grant, which depends on income, family
size and state. The app does not collect those, so it counts $0 and says why.

## Direct Loans

Annual limits [H4]:

| Year | Subsidized maximum | Dependent total | Independent total |
| --- | --- | --- | --- |
| 1 | $3,500 | $5,500 | $9,500 |
| 2 | $4,500 | $6,500 | $10,500 |
| 3 and up | $5,500 | $7,500 | $12,500 |

The app picks the year from credits earned before each academic year starts: under 30 is year 1, under
60 is year 2, and 60 or more is year 3 and up. The aid rules leave the cut-offs to each school, so 30
and 60 are an assumption and the aid panel says so. Work in progress counts from the next academic year.
Dependent is assumed until the student says otherwise, and the planner shows that. A student can also
enter fixed amounts, which then apply to every year.

When a plan starts in Spring, the Fall before it counts toward that year, whether those courses are still
in progress or already graded. If none are listed the app says so. Each academic year
uses exactly one of these rules. Apply it to the subsidized and unsubsidized
limits separately, then round each to whole dollars.

1. **Final period.** The student graduates after one term of the academic year [H5, FAQ Q14].
   `limit * credits / 24`. This replaces the rules below.
2. **Single term.** One term attended, not graduating.
   `(limit / 2) * round(credits / 12 * 100) / 100` [H4, FAQ].
3. **Less than full-time.** `limit * min(100, round(yearCredits / fullTimeYearCredits * 100)) / 100`
   [H4, FAQ].
4. **Full-time.** The full limit. This is rule 3 at 100%.

The 24 in rule 1 is the credit length of an undergraduate academic year and does not change with the
school's full-time load. A plan with unplaced courses has no final year, so rule 1 is not used for it.
A Spring followed only by a final Summer is treated as rule 1; the sources do not address that case.

`fullTimeYearCredits` is twice `fullTimeCreditsPerTerm`: 24 at the usual 12. Schools define it.

No Direct Loan money can be paid in a term below half-time, which is 6 of 12 credits [H1]. The app
lists those terms. It shows the annual limit and no per-term loan figure, because schools may split it
equally or in proportion to credits.

## Common misreadings

- **"A reduced borrower can take at most 50% in one term."** Wrong. The rule that no installment may
  exceed one half is waived for reduced-limit borrowers [FR].
- **"Existing borrowers are exempt from the reduction."** Wrong. The interim exception preserves Grad
  PLUS access and older loan limits only [FAQ Q1–2, FR, H1, H4].
- **"Final-period proration stacks with the part-time reduction."** Wrong. It replaces it [H5].
- **"A light last semester always triggers final-period proration."** Wrong. After a full Fall, a
  Fall and Spring year is a full academic year, so rule 3 applies.
- **"Loans lower the cost of a plan."** Wrong. They delay it.

## Comparing plans

- `delta = plan net - standard net`, taken from the whole-dollar totals so it matches them on screen. It is shown only when both plans place every course.
- `earnings = monthsEarlier * salary / 12 * (1 - tax)`, off by default. It assumes a job starts at
  graduation.
- Graduate aid follows other rules and is not modeled.

## Scholarships

- Each pays `amountPerTerm` in Fall and Spring for `termsRemaining` terms from the first planned term.
- If `requiresFullTime` is set and the term is below `fullTimeCreditsPerTerm`, the app counts $0 for
  that term and raises a notice. The term still uses up one term of eligibility. Some schools make an
  exception for a final semester, so the student should ask.
- A Fall or Spring with no home credits uses no eligibility.

## Assumptions

- Summer Pell, which can raise a year to 150% of the scheduled award [DCL], is not modeled.
- The sources do not settle how optional summer terms count toward the loan percentage. The app counts
  Fall and Spring only.
- Cost of attendance is not collected, so its caps on Pell and loans are not applied.
- Aggregate loan limits and lifetime Pell limits are not tracked.
- Parent PLUS is not modeled. It is not reduced for part-time enrollment. New caps are $20,000 a year
  and $65,000 in total per dependent student, with an interim exception for some existing borrowers
  [H1, H4].
- 2026–27 amounts are used for later years too.
- State and institutional aid appear only if the student enters them as scholarships.

## Fixtures

Use these in unit tests. The arithmetic was checked by hand and by script.

**A. Part-time Fall, full-time Spring.** Limits $3,500 and $2,000. 9 + 12 = 21 credits. 21 / 24 =
87.5%, which rounds to 88%. $3,080 subsidized, $1,760 unsubsidized. This is the federal example.

**B. Full-time year.** 12 + 12 = 24 credits. 100%, no reduction.

**C. Overload and summer against standard.** 60 credits left. $6,000 flat for 12–18 credits, $500 per
credit for summer and overload, $6,000 housing per Fall or Spring term. Fees, books, summer housing
and inflation are zero.

| Plan | Tuition | Housing | Total |
| --- | --- | --- | --- |
| 15 × 4 | 4 × $6,000 = $24,000 | 4 × $6,000 = $24,000 | $48,000 |
| 18 × 3 + 6 in summer | 3 × $6,000 + 6 × $500 = $21,000 | 3 × $6,000 = $18,000 | $39,000 |

The second plan costs $9,000 less.

**D. Light last semester after a full Fall.** Limits $5,500 and $2,000. 12 + 6 = 18 credits. 18 / 24 =
75%: $4,125 and $1,500. Spring Pell intensity is 6 / 12 = 50%, so a student at the maximum gets
$1,848.75 instead of $3,697.50. A scholarship that requires full-time counts $0 in Spring and raises a notice.

**E. Final year of one 6-credit semester.** Limits $5,500 and $2,000. 6 / 24 of each: $1,375 and $500,
$1,875 in total. The final-period rule applies alone.

**F. SAI boundaries.** The table under Pell Grant.
