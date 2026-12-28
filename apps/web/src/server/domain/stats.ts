/**
 * Progress statistics..
 */
import { daysEndingWith } from "./day";
import type { AttemptRecord, QuestionProgress } from "./mastery";
import { NEW_QUESTION } from "./mastery";

export interface StatsQuestion {
  readonly id: string;
  readonly domain: string;
  readonly group: string;
  /** Not legacy and not background. */
  readonly eligible: boolean;
  readonly background: boolean;
}

export interface WeightedDomain {
  readonly id: string;
  readonly weight: number;
}

/** A domain needs this many attempted questions before it has an accuracy. */
export const MIN_ATTEMPTED_FOR_ACCURACY = 10;

/**
 * Readiness counts the first answer to each question, from the most recent
 * this many first answers of a domain, so it follows the learner's progress.
 */
export const READINESS_WINDOW = 40;

export interface Accuracy {
  readonly attempted: number;
  readonly correct: number;
  /** Share of correct last attempts, or null when too few questions were attempted. */
  readonly accuracy: number | null;
}

const lastAttemptAccuracy = (
  questions: ReadonlyArray<StatsQuestion>,
  progress: ReadonlyMap<string, QuestionProgress>,
  minimum: number,
): Accuracy => {
  let attempted = 0;
  let correct = 0;
  for (const question of questions) {
    const entry = progress.get(question.id);
    if (entry !== undefined && entry.lastCorrect !== null) {
      attempted += 1;
      correct += entry.lastCorrect ? 1 : 0;
    }
  }
  return {
    attempted,
    correct,
    accuracy: attempted >= minimum && attempted > 0 ? correct / attempted : null,
  };
};

/**
 * Share of correct first answers among the most recent `window` first answers.
 * A first answer comes before the learner saw the question, as on the exam.
 */
const firstAnswerAccuracy = (
  questions: ReadonlyArray<StatsQuestion>,
  progress: ReadonlyMap<string, QuestionProgress>,
  minimum: number,
  window: number,
): Accuracy => {
  const recent = questions
    .flatMap((question) => {
      const entry = progress.get(question.id);
      return entry === undefined || entry.firstCorrect === null || entry.firstAnsweredAt === null
        ? []
        : [{ correct: entry.firstCorrect, at: entry.firstAnsweredAt }];
    })
    .toSorted((left, right) => (left.at < right.at ? 1 : left.at > right.at ? -1 : 0))
    .slice(0, window);
  const correct = recent.filter((entry) => entry.correct).length;
  return {
    attempted: recent.length,
    correct,
    accuracy: recent.length >= minimum && recent.length > 0 ? correct / recent.length : null,
  };
};

const weighted = (
  domains: ReadonlyArray<{ readonly weight: number; readonly accuracy: number | null }>,
): number | null => {
  const totalWeight = domains.reduce((sum, domain) => sum + domain.weight, 0);
  return domains.every((domain) => domain.accuracy !== null) && totalWeight > 0
    ? domains.reduce((sum, domain) => sum + (domain.accuracy ?? 0) * domain.weight, 0) / totalWeight
    : null;
};

/**
 * The readiness estimate: per domain, the accuracy of the recent first answers,
 * weighted like the exam. Repeated answers to known questions do not raise it.
 * `lastAnswers` is the same weighting over the last answer to each question,
 * which shows how well the learner remembers the questions already seen.
 */
export const readiness = (
  questions: ReadonlyArray<StatsQuestion>,
  progress: ReadonlyMap<string, QuestionProgress>,
  domains: ReadonlyArray<WeightedDomain>,
): {
  readonly domains: ReadonlyArray<
    Accuracy & { readonly id: string; readonly weight: number; readonly unseen: number }
  >;
  readonly estimate: number | null;
  readonly lastAnswers: number | null;
} => {
  const perDomain = domains.map((domain) => {
    const inDomain = questions.filter(
      (question) => question.eligible && question.domain === domain.id,
    );
    return {
      id: domain.id,
      weight: domain.weight,
      unseen: inDomain.filter((question) => !progress.has(question.id)).length,
      ...firstAnswerAccuracy(inDomain, progress, MIN_ATTEMPTED_FOR_ACCURACY, READINESS_WINDOW),
      last: lastAttemptAccuracy(inDomain, progress, MIN_ATTEMPTED_FOR_ACCURACY).accuracy,
    };
  });
  return {
    domains: perDomain.map(({ last: _last, ...domain }) => domain),
    estimate: weighted(perDomain),
    lastAnswers: weighted(perDomain.map((domain) => ({ ...domain, accuracy: domain.last }))),
  };
};

export interface Coverage {
  readonly new: number;
  readonly learning: number;
  readonly learned: number;
}

const emptyCoverage = (): { new: number; learning: number; learned: number } => ({
  new: 0,
  learning: 0,
  learned: 0,
});

/** New, learning, and learned questions per domain, and for background questions. */
export const coverage = (
  questions: ReadonlyArray<StatsQuestion>,
  progress: ReadonlyMap<string, QuestionProgress>,
  domainIds: ReadonlyArray<string>,
): {
  readonly domains: ReadonlyArray<Coverage & { readonly id: string }>;
  readonly total: Coverage;
  readonly background: Coverage;
} => {
  const domains = new Map(domainIds.map((id) => [id, emptyCoverage()]));
  const total = emptyCoverage();
  const background = emptyCoverage();
  for (const question of questions) {
    const state = (progress.get(question.id) ?? NEW_QUESTION).state;
    if (question.background) {
      background[state] += 1;
      continue;
    }
    if (!question.eligible) {
      continue;
    }
    total[state] += 1;
    const domain = domains.get(question.domain);
    if (domain !== undefined) {
      domain[state] += 1;
    }
  }
  return { domains: [...domains].map(([id, counts]) => ({ id, ...counts })), total, background };
};

/** Last-attempt accuracy per group, weakest first. Groups without attempts come last. */
export const groupAccuracy = (
  questions: ReadonlyArray<StatsQuestion>,
  progress: ReadonlyMap<string, QuestionProgress>,
  groupIds: ReadonlyArray<string>,
): ReadonlyArray<Accuracy & { readonly id: string; readonly questions: number }> =>
  groupIds
    .map((id) => {
      const inGroup = questions.filter((question) => question.eligible && question.group === id);
      return { id, questions: inGroup.length, ...lastAttemptAccuracy(inGroup, progress, 1) };
    })
    .toSorted((left, right) => {
      if (left.accuracy === null || right.accuracy === null) {
        return left.accuracy === null ? (right.accuracy === null ? 0 : 1) : -1;
      }
      return left.accuracy - right.accuracy;
    });

/** Answers per study day over the `days` days that end with `today`. */
export const activity = (
  attempts: ReadonlyArray<Pick<AttemptRecord, "day">>,
  today: string,
  days: number,
): ReadonlyArray<{ readonly day: string; readonly answers: number }> => {
  const counts = new Map(daysEndingWith(today, days).map((day) => [day, 0]));
  for (const attempt of attempts) {
    const current = counts.get(attempt.day);
    if (current !== undefined) {
      counts.set(attempt.day, current + 1);
    }
  }
  return [...counts].map(([day, answers]) => ({ day, answers }));
};

/** Questions answered wrong most often, most recent first on a tie. */
export const mostMissed = (
  progress: ReadonlyMap<string, QuestionProgress>,
  limit: number,
): ReadonlyArray<{ readonly id: string; readonly wrong: number; readonly attempts: number }> =>
  [...progress]
    .filter(([, entry]) => entry.wrong > 0)
    .toSorted(([, left], [, right]) =>
      right.wrong !== left.wrong
        ? right.wrong - left.wrong
        : (right.lastAnsweredAt ?? "").localeCompare(left.lastAnsweredAt ?? ""),
    )
    .slice(0, limit)
    .map(([id, entry]) => ({ id, wrong: entry.wrong, attempts: entry.attempts }));
