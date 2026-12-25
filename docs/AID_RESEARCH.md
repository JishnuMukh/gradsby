# Federal aid rules for 2026–27: research notes

Checked 25 December 2026 against Department of Education primary sources. `DOMAIN_RULES.md` is the
implementable version. Where this file and the original project brief disagree, this file wins.

Handbook base URL: https://fsapartners.ed.gov/knowledge-center/fsa-handbook/2026-2027

- H1 /vol8/ch1-student-and-parent-eligibility-direct-loans
- H4 /vol8/ch4-annual-aggregate-and-lifetime-loan-limits
- H5 /vol8/ch5-standard-loan-proration
- H6 /vol8/ch6-monitoring-annual-loan-limit-progression
- P2 /vol7/ch2-calculating-pell-grants
- P3 /vol7/ch3-pell-grant-enrollment-intensity-and-cost-attendance
- P4 /vol7/ch4-calculating-annual-awards-using-pell-grant-formulas
- V3 /vol3/ch3-packaging-aid
- DCL https://fsapartners.ed.gov/knowledge-center/library/dear-colleague-letters/2026-01-30/2026-27-federal-pell-grant-maximum-and-minimum-award-amounts
- FAQ https://fsapartners.ed.gov/sites/default/files/2026-08/FAQReducingAnnualLoanLimitsLessthanFullTimeEnrollment.pdf
- FR https://www.govinfo.gov/content/pkg/FR-2026-05-01/html/2026-08556.htm (34 CFR 685.203(m))

## Pell

1. Maximum $7,395, minimum $740 [DCL].
2. Ineligible when SAI >= 14,790, except under the Special Rule [DCL]. Ineligible when non-federal grants
   cover the full cost of attendance [V3]; not modeled because the app does not collect COA.
3. intensity = min(100, round(termCredits / 12 * 100)) with 12 as full-time [P3].
   scheduledAward = min(COA, round to nearest 5 of (7395 - SAI)) [P2]. Negative SAI still yields the maximum.
   termPell = scheduledAward * intensity / 2, computed per Fall/Spring term [P4]. Available below half-time.
   A calculated award under $740 is payable only to students who meet the Minimum Pell criteria [P2]:
   the app counts it as $0 and raises a notice.
   Summer Pell can raise the year to 150% of the scheduled award [DCL]: not modeled, stated as an assumption.

## Direct Loans

4. Less than full-time [H4, FAQ]: pct = min(100, round(yearCredits / fullTimeYearCredits * 100)), half rounds up.
   Apply to subsidized and unsubsidized separately, round each to whole dollars.
   Federal example: 21/24 = 88%, so $3,500 -> $3,080 and $2,000 -> $1,760.
   fullTimeYearCredits is 24 for a two-semester undergraduate year; schools define it, so it is configurable.
   Optional summer trailers: the sources do not settle how they count. The app counts Fall and Spring only and says so.
   One term attended, not graduating: (annualLimit / 2) * round(credits / 12) percent.
5. The original brief asked for a 50% single-term cap. That is WRONG for reduced-limit borrowers: 685.303(d)(5) waives
   the "no installment over one-half" rule for them [FR]. Schools split equally or in proportion to credits, so
   the app shows the annual figure and does not state a per-term loan figure.
6. No Direct Loan payment in a term below half-time (6 of 12) [H1].
7. The original brief suggested legacy borrowers might be exempt. They are NOT exempt from this reduction [FAQ Q1-2, FR].
   The interim exception only preserves Grad PLUS access and older loan limits [H1, H4].
8. Parent PLUS is not reduced. New caps are $20,000 a year and $65,000 in total per dependent student, with an
   interim exception for some existing borrowers [H1, H4].
9. Annual limits [H4 tables 1A and 1B], as subsidized maximum / dependent total / independent total:
   year 1: 3,500 / 5,500 / 9,500; year 2: 4,500 / 6,500 / 10,500; year 3+: 5,500 / 7,500 / 12,500.
10. Final period of study shorter than an academic year [H5, FAQ Q14]: limit * credits / 24, applied to each limit.
    This REPLACES the less-than-full-time reduction; the two never stack.
    Final 6-credit semester, year 3+ dependent: $1,875 total, at most $1,375 subsidized.
    Graduating after a full Fall and Spring is not a shortened final period, so rule 4 applies:
    12 + 6 = 18 credits gives 75%: $4,125 subsidized + $1,500 unsubsidized.

The Department says its FAQ will be updated. Every aid figure in the app carries an "as of" date and
"Confirm with your financial aid office."
