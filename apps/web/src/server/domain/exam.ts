/**
 * The exam simulation: its size and time from the certification file, and the
 * draw of its questions.
 */
import { splitByWeight } from "@study-rig/content";
import type { Certification, Outline } from "@study-rig/content";

export interface ExamCandidate {
  readonly id: string;
  /** The ID of the domain of the question. */
  readonly domain: string;
}

/** Questions per domain, in outline order. */
export type ExamDistribution = ReadonlyArray<readonly [domain: string, count: number]>;

export interface ExamPlan {
  /** False when the certification turns the simulation off. */
  readonly enabled: boolean;
  readonly questions: number;
  readonly minutes: number;
  /** The share of right answers that passes, from 0 to 1. */
  readonly passScore: number;
  readonly distribution: ExamDistribution;
}

/**
 * The exam simulation of a certification. The questions are split over the
 * domains by weight, unless the certification file sets the split.
 */
export const examPlanOf = (
  certification: Pick<Certification, "exam">,
  outline: Pick<Outline, "domains">,
): ExamPlan => {
  const { exam } = certification;
  const fixed = exam.distribution;
  return {
    enabled: exam.simulation,
    questions: exam.questions,
    minutes: exam.minutes,
    passScore: exam.passPercent / 100,
    distribution:
      fixed === null
        ? splitByWeight(outline.domains, exam.questions)
        : outline.domains.map((domain) => [domain.id, fixed[domain.id] ?? 0] as const),
  };
};

/**
 * A random source in [0, 1) from a seed, so that a draw can take its seed from
 * the Effect `Random` service and still be a plain function.
 */
export const seededRandom = (seed: number): (() => number) => {
  let state = Math.floor(seed * 4_294_967_296) % 4_294_967_296;
  return () => {
    state = (state * 1_664_525 + 1_013_904_223) % 4_294_967_296;
    return state / 4_294_967_296;
  };
};

/** Fisher-Yates shuffle with an injected random source in [0, 1). */
export const shuffle = <A>(items: ReadonlyArray<A>, random: () => number): Array<A> => {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const other = Math.floor(random() * (index + 1));
    [result[index], result[other]] = [result[other]!, result[index]!];
  }
  return result;
};

/**
 * Draws an exam from the eligible questions. Questions of the previous exam are
 * used only when a domain has too few others. A domain that still has too few
 * questions makes the exam shorter; `missing` says by how many per domain.
 */
/** How many questions an exam gets from a pool: the split per domain, as far as the pool allows. */
export const examSize = (
  distribution: ExamDistribution,
  pool: ReadonlyArray<Pick<ExamCandidate, "domain">>,
): number =>
  distribution.reduce(
    (sum, [domain, wanted]) =>
      sum + Math.min(wanted, pool.filter((entry) => entry.domain === domain).length),
    0,
  );

export const drawExam = (
  distribution: ExamDistribution,
  candidates: ReadonlyArray<ExamCandidate>,
  previous: ReadonlySet<string>,
  random: () => number,
): {
  readonly ids: ReadonlyArray<string>;
  readonly missing: ReadonlyArray<readonly [string, number]>;
} => {
  const chosen: Array<string> = [];
  const missing: Array<readonly [string, number]> = [];
  for (const [domain, count] of distribution) {
    const inDomain = candidates.filter((candidate) => candidate.domain === domain);
    const fresh = shuffle(
      inDomain.filter((candidate) => !previous.has(candidate.id)),
      random,
    );
    const repeated = shuffle(
      inDomain.filter((candidate) => previous.has(candidate.id)),
      random,
    );
    const picked = [...fresh, ...repeated].slice(0, count).map((candidate) => candidate.id);
    if (picked.length < count) {
      missing.push([domain, count - picked.length]);
    }
    chosen.push(...picked);
  }
  return { ids: shuffle(chosen, random), missing };
};
