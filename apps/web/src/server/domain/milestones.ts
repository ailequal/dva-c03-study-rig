/**
 * Milestones: one-time markers shown as a plain list.
 */
import { domainIdOf } from "@study-rig/content";

import type { TileLevel } from "./tiles";

/** The words of a certification that the milestone titles use. */
export interface MilestoneWords {
  /** The plural name of the tile level in lower case, such as `tasks`. */
  readonly groups: string;
  /** The singular name of the first level in lower case, such as `domain`. */
  readonly domain: string;
  /** The pass mark of the exam simulation in percent. */
  readonly passPercent: number;
}

export const MILESTONE_KEYS = [
  "first-session",
  "questions-100",
  "questions-learned-100",
  "cards-learned-250",
  "first-exam",
  "exam-passed",
  "streak-7",
  "streak-30",
  "all-groups-started",
  "domain-strong",
] as const;

/** The milestones with their titles, in the words of the certification. */
export const milestonesOf = (
  words: MilestoneWords,
): ReadonlyArray<{ readonly key: MilestoneKey; readonly title: string }> => [
  { key: "first-session", title: "First quiz session finished" },
  { key: "questions-100", title: "100 questions answered" },
  { key: "questions-learned-100", title: "100 questions learned" },
  { key: "cards-learned-250", title: "250 cards learned" },
  { key: "first-exam", title: "First exam simulation finished" },
  { key: "exam-passed", title: `An exam simulation at ${words.passPercent}% or more` },
  { key: "streak-7", title: "A streak of 7 days" },
  { key: "streak-30", title: "A streak of 30 days" },
  { key: "all-groups-started", title: `Every tile started` },
  {
    key: "domain-strong",
    title:
      words.groups === `${words.domain}s`
        ? `One ${words.domain} strong`
        : `Every tile of one ${words.domain} strong`,
  },
];
export type MilestoneKey = (typeof MILESTONE_KEYS)[number];

export interface MilestoneFacts {
  readonly finishedSessions: number;
  readonly finishedExams: number;
  readonly bestExamScore: number | null;
  /** The share of right answers that passes an exam, from 0 to 1. */
  readonly passScore: number;
  readonly answers: number;
  readonly learnedQuestions: number;
  readonly learnedCards: number;
  readonly bestStreak: number;
  readonly tiles: ReadonlyArray<{ readonly groupId: string; readonly level: TileLevel }>;
}

/** The milestones that the facts reach. */
export const reachedMilestones = (facts: MilestoneFacts): ReadonlySet<MilestoneKey> => {
  const domains = new Map<string, Array<TileLevel>>();
  for (const tile of facts.tiles) {
    const domain = domainIdOf(tile.groupId);
    domains.set(domain, [...(domains.get(domain) ?? []), tile.level]);
  }
  const checks: ReadonlyArray<readonly [MilestoneKey, boolean]> = [
    ["first-session", facts.finishedSessions > 0],
    ["questions-100", facts.answers >= 100],
    ["questions-learned-100", facts.learnedQuestions >= 100],
    ["cards-learned-250", facts.learnedCards >= 250],
    ["first-exam", facts.finishedExams > 0],
    ["exam-passed", facts.bestExamScore !== null && facts.bestExamScore >= facts.passScore],
    ["streak-7", facts.bestStreak >= 7],
    ["streak-30", facts.bestStreak >= 30],
    [
      "all-groups-started",
      facts.tiles.length > 0 && facts.tiles.every((tile) => tile.level !== "not-started"),
    ],
    [
      "domain-strong",
      [...domains.values()].some((levels) => levels.every((level) => level === "strong")),
    ],
  ];
  return new Set(checks.filter(([, reached]) => reached).map(([key]) => key));
};
