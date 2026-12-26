import type { AidProfile, DegreeAudit, PlanScenario, Term, TuitionProfile } from '../schema';
import { academicYearStart, termKey } from '../schema';
import { chargeTerm, type TermLoad } from './charges';
import { annualLoanLimits, computeLoanYear } from './loans';
import { sumCredits, sumMoney, toCents } from './money';
import { loanNotices, pellEligibilityNotice, pellReducedNotice } from './notices';
import { scheduledPell, termPell } from './pell';
import { applyScholarships } from './scholarships';
import type { AidNotice, LoanYear, ScenarioCost, TermCost, YearCost } from './types';

/**
 * Prices a plan term by term. Policies the aid rules leave open:
 * - Amounts are kept to the cent, and every total is the sum of the lines shown.
 * - Prices are read as those of the audit's start year and inflate once per later academic year,
 *   so scenarios that begin at different times stay comparable. Aid is never inflated.
 * - Aid is capped at each term's gross, Pell first. Refunds of excess aid are not modeled.
 * - Pell is paid in Fall and Spring only. Year-round (summer) Pell is not modeled.
 */
export function computeScenarioCost(
  audit: DegreeAudit,
  scenario: PlanScenario,
  tuition: TuitionProfile,
  aid: AidProfile,
): ScenarioCost {
  const loads = termLoads(audit, scenario);
  const regular = loads.filter(isAttendedRegularTerm);
  const fullTime = aid.fullTimeCreditsPerTerm;
  const priceYear = academicYearStart(audit.startTerm);
  const scheduledAward = aid.pell.enabled ? scheduledPell(aid.pell.studentAidIndex) : 0;
  const scholarships = applyScholarships(aid.scholarships, regular, fullTime);

  const terms = loads.map((load): TermCost => {
    const yearsAhead = Math.max(0, academicYearStart(load.term) - priceYear);
    const charges = chargeTerm(load, tuition, (1 + tuition.annualInflationPct / 100) ** yearsAhead);
    const award = isAttendedRegularTerm(load)
      ? termPell(scheduledAward, load.credits, fullTime)
      : 0;
    const pell = Math.min(award, charges.gross);
    const unpaid = toCents(charges.gross - pell);
    const scholarship = Math.min(scholarships.paid.get(termKey(load.term)) ?? 0, unpaid);
    return { ...charges, scholarships: scholarship, pell, net: toCents(unpaid - scholarship) };
  });

  const lastTerm = scenario.terms.findLast((entry) => entry.courseIds.length > 0)?.term ?? null;
  const complete = scenario.unplaced.length === 0;
  // With courses still unplaced, the last planned term is not the one the student graduates in.
  const graduationTerm = complete ? lastTerm : null;
  const years = yearCosts(terms, (academicYear) =>
    aid.loans.enabled ? loanYear(academicYear, audit, loads, graduationTerm, aid) : null,
  );

  const notices: AidNotice[] = [...scholarships.notices];
  const firstRegular = regular[0];
  if (aid.pell.enabled && firstRegular) {
    const notice = pellEligibilityNotice(aid.pell.studentAidIndex, firstRegular.term);
    if (notice) notices.push(notice);
  }
  for (const { term, credits } of regular) {
    const notice = pellReducedNotice(term, credits, scheduledAward, fullTime);
    if (notice) notices.push(notice);
  }
  for (const { loans, academicYear } of years) {
    if (loans) notices.push(...loanNotices(loans, termsOfYear(regular, academicYear)));
  }

  return {
    terms,
    years,
    ...moneyTotals(terms),
    notices: notices.sort((a, b) => a.academicYear - b.academicYear),
    lastTerm,
    complete,
  };
}

function isAttendedRegularTerm(load: TermLoad): boolean {
  return load.term.season !== 'Summer' && load.credits > 0;
}

/** A community college choice only takes effect in Summer. Elsewhere the course bills at home. */
function termLoads(audit: DegreeAudit, scenario: PlanScenario): TermLoad[] {
  const creditsById = new Map(audit.courses.map((course) => [course.id, course.credits]));
  const transferred = new Set(scenario.communityCollegeIds);
  const total = (ids: readonly string[]): number =>
    sumCredits(ids.map((id) => creditsById.get(id) ?? 0));

  return scenario.terms.map(({ term, courseIds }) => {
    const isAway = (id: string): boolean => term.season === 'Summer' && transferred.has(id);
    return {
      term,
      credits: total(courseIds.filter((id) => !isAway(id))),
      communityCollegeCredits: total(courseIds.filter(isAway)),
    };
  });
}

function termsOfYear(loads: readonly TermLoad[], academicYear: number): Term[] {
  return loads.map((load) => load.term).filter((term) => academicYearStart(term) === academicYear);
}

/**
 * Credits from the Fall just before a Spring start, which belongs to the same academic year. Those
 * courses may still be in progress or already graded. Zero when the plan starts in another season.
 */
export function priorFallCredits(audit: DegreeAudit): number {
  if (audit.startTerm.season !== 'Spring') return 0;
  const fall = termKey({ year: audit.startTerm.year - 1, season: 'Fall' });
  const listed = audit.courses.filter(
    (course) =>
      (course.status === 'completed' || course.status === 'in-progress') &&
      course.termTaken !== undefined &&
      termKey(course.termTaken) === fall,
  );
  return Math.max(audit.creditsInProgress, sumCredits(listed.map((course) => course.credits)));
}

function loanYear(
  academicYear: number,
  audit: DegreeAudit,
  loads: readonly TermLoad[],
  graduationTerm: Term | null,
  aid: AidProfile,
): LoanYear | null {
  const before = loads.filter((load) => academicYearStart(load.term) < academicYear);
  // Work still under way counts once its own academic year is over.
  const finished =
    academicYearStart(audit.startTerm) === academicYear && audit.startTerm.season === 'Spring'
      ? 0
      : audit.creditsInProgress;
  const limits = annualLoanLimits(
    aid.loans,
    audit.creditsEarned +
      finished +
      sumCredits(before.map((load) => load.credits + load.communityCollegeCredits)),
  );
  return computeLoanYear({
    academicYear,
    terms: loads.filter(
      (load) => isAttendedRegularTerm(load) && academicYearStart(load.term) === academicYear,
    ),
    priorFallCredits:
      academicYearStart(audit.startTerm) === academicYear ? priorFallCredits(audit) : 0,
    isFinalYear: graduationTerm !== null && academicYearStart(graduationTerm) === academicYear,
    fullTimeCreditsPerTerm: aid.fullTimeCreditsPerTerm,
    subsidizedAnnual: limits.subsidizedAnnual,
    unsubsidizedAnnual: limits.unsubsidizedAnnual,
  });
}

function yearCosts(
  terms: readonly TermCost[],
  loansFor: (academicYear: number) => LoanYear | null,
): YearCost[] {
  const academicYears = [...new Set(terms.map((cost) => academicYearStart(cost.term)))];
  return academicYears.map((academicYear) => {
    const inYear = terms.filter((cost) => academicYearStart(cost.term) === academicYear);
    return {
      academicYear,
      credits: sumCredits(inYear.map((cost) => cost.credits)),
      ...moneyTotals(inYear),
      loans: loansFor(academicYear),
    };
  });
}

function moneyTotals(
  terms: readonly TermCost[],
): Pick<ScenarioCost, 'gross' | 'scholarships' | 'pell' | 'net'> {
  const total = (key: 'gross' | 'scholarships' | 'pell' | 'net'): number =>
    sumMoney(terms.map((cost) => cost[key]));
  return {
    gross: total('gross'),
    scholarships: total('scholarships'),
    pell: total('pell'),
    net: total('net'),
  };
}
