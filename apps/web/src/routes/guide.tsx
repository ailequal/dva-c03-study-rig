import { Link, createFileRoute } from "@tanstack/react-router";
import type { ReactNode } from "react";

import { PageTitle } from "@/components/page-title";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { lower, pageTitle, useKit, withArticle } from "@/lib/kit";
import type { KitInfo } from "@/lib/kit";

export const Route = createFileRoute("/guide")({
  head: (context) => pageTitle(context, "How to study"),
  component: Guide,
});

type To =
  | "/"
  | "/quiz"
  | "/cards"
  | "/recaps"
  | "/puzzles"
  | "/bugs"
  | "/matching"
  | "/rounds"
  | "/stats"
  | "/tutor";

interface Option {
  readonly goal: string;
  readonly name: string;
  readonly to: To;
  readonly search?: Record<string, string>;
  readonly what: ReactNode;
  readonly time: string;
  /** What the option changes in your progress. */
  readonly counts: string;
}

/**
 * Every option, grouped by what you want to do, in the order of a typical
 * study week. Options that the certification turns off are left out.
 */
const groupsOf = (
  kit: KitInfo,
): ReadonlyArray<{ readonly title: string; readonly options: ReadonlyArray<Option> }> => {
  const groupWord = lower(kit.group.label);
  const groups = [
    {
      title: "Every day",
      options: [
        {
          on: true,
          goal: "Keep what you learned",
          name: "Study now",
          to: "/",
          what: "One session from what is due today: cards first, then questions. Items come back just before you would forget them.",
          time: "About 10 to 20 minutes; the home page shows the estimate",
          counts: "Daily goal, streak, mastery, readiness",
        },
        {
          on: true,
          goal: "Only the cards",
          name: "Cards",
          to: "/cards",
          what: "Exam traps, facts and numbers, and comparisons from the theory files, on a spaced schedule.",
          time: "20 seconds a card",
          counts: "Daily goal",
        },
      ],
    },
    {
      title: "Learn a topic",
      options: [
        {
          on: true,
          goal: "Follow a plan",
          name: "Study path and recaps",
          to: "/recaps",
          what: "A path gives the next topic. Read its theory page, the study notes of that topic, then a recap mixes its cards and five questions.",
          time: "10 to 15 minutes a recap",
          counts: "Mastery, readiness, daily goal",
        },
        {
          on: true,
          goal: "Practice questions",
          name: "Quiz, practice",
          to: "/quiz",
          search: { mode: "practice" },
          what: `Exam-style questions that you choose by ${groupWord} or by filter, with the explanation after each answer.`,
          time: "about 90 seconds a question",
          counts: "Mastery, readiness, daily goal",
        },
        {
          on: true,
          goal: "Think it through",
          name: "Socratic tutor",
          to: "/tutor",
          what: "A tutor in Claude Code that asks one question at a time about a topic and never gives the answer away. The Tutor page shows how to start it.",
          time: "as long as you like",
          counts: "Nothing is stored",
        },
      ],
    },
    {
      title: "Train one kind of exam question",
      options: [
        {
          on: kit.exercises.ordering,
          goal: "Sequences",
          name: "Ordering puzzles",
          to: "/puzzles",
          what: "Put the steps of a process in the right order.",
          time: "about 3 minutes each",
          counts: "Mastery",
        },
        {
          on: kit.exercises.findTheBug,
          goal: "Spotting a fault",
          name: "Find the bug",
          to: "/bugs",
          what: "Each item is a short snippet with one wrong line. Pick that line in two tries.",
          time: "about 2 minutes each",
          counts: "Mastery",
        },
        {
          on: kit.exercises.matching,
          goal: "Details of similar options",
          name: "Matching pairs",
          to: "/matching",
          what: "Connect each item on the left to the one that belongs to it on the right.",
          time: "about 2 minutes each",
          counts: "Mastery",
        },
        {
          on: kit.exercises.quickPick,
          goal: "Telling similar options apart quickly",
          name: kit.quickPickTitle,
          to: "/rounds",
          what: "Rounds of up to 10 one-line requirements, 15 seconds each, with three or four options that are often confused.",
          time: "about 3 minutes a round",
          counts: "Nothing: a speed drill",
        },
      ],
    },
    {
      title: "Check where you stand",
      options: [
        {
          on: true,
          goal: "Fix weak spots",
          name: "Mistakes review and due questions",
          to: "/quiz",
          search: { mode: "mistakes" },
          what: "Questions you got wrong, and questions due on their review schedule. Study now already takes the due ones; use these modes for a longer session.",
          time: "10 to 20 minutes",
          counts: "Mastery, daily goal",
        },
        {
          on: kit.exam.enabled,
          goal: "Rehearse the exam",
          name: "Exam simulation",
          to: "/quiz",
          search: { mode: "exam" },
          what: `${kit.exam.questions} questions in ${kit.exam.minutes} minutes, ${
            kit.weighted ? `split over the ${lower(kit.domain.plural)} by their weights, ` : ""
          }scored against the pass mark. Can take only questions you never answered.`,
          time: `up to ${kit.exam.minutes} minutes`,
          counts: "Mastery, readiness, daily goal",
        },
        {
          on: true,
          goal: "See your progress",
          name: "Stats and the progress map",
          to: "/stats",
          what: `Readiness, accuracy per ${groupWord}, the questions you miss most, and your activity. The home page shows mastery per ${groupWord} on its tiles.`,
          time: "a minute",
          counts: "Nothing: it only reads",
        },
      ],
    },
  ] satisfies ReadonlyArray<{
    readonly title: string;
    readonly options: ReadonlyArray<Option & { readonly on: boolean }>;
  }>;
  return groups
    .map((group) => ({ title: group.title, options: group.options.filter((option) => option.on) }))
    .filter((group) => group.options.length > 0);
};

/** The names of the exercises that are on, as a phrase: "ordering puzzles, Find the bug, or ...". */
const exerciseNames = (kit: KitInfo): ReadonlyArray<string> => [
  ...(kit.exercises.ordering ? ["ordering puzzles"] : []),
  ...(kit.exercises.findTheBug ? ["Find the bug"] : []),
  ...(kit.exercises.matching ? ["matching pairs"] : []),
  ...(kit.exercises.quickPick ? [kit.quickPickTitle] : []),
];

const weekOf = (kit: KitInfo): ReadonlyArray<readonly [string, string]> => {
  const exercises = exerciseNames(kit);
  return [
    ["Every day", "Study now. It is enough on a busy day."],
    ["Three days a week", "The next topic of your path: its theory page, then its recap."],
    ...(exercises.length === 0
      ? []
      : ([["Two days a week", `Ten minutes of exercises: ${exercises.join(", ")}.`]] as const)),
    ...(kit.exam.enabled
      ? ([
          ["Every two weeks", "An exam simulation, then a mistakes review of what it found."],
          [
            "Last two weeks",
            "Exam simulations of questions you never answered, mistakes review, and Study now.",
          ],
        ] as const)
      : ([["Last two weeks", "Mistakes review, due questions, and Study now."]] as const)),
  ];
};

const wordsOf = (kit: KitInfo): ReadonlyArray<readonly [string, string]> => {
  const exercises = exerciseNames(kit);
  const levels = kit.levels.map((level) => level.label);
  return [
    [
      levels.join(", "),
      kit.depth === 1
        ? `The outline of the exam is a list of ${lower(kit.objective.plural)}. Most questions and every exercise are tagged with one.`
        : `The levels of the exam outline, from the widest to the narrowest. Most questions and every exercise are tagged with ${withArticle(kit.objective.label)}.`,
    ],
    [
      "Tile",
      `One ${lower(kit.group.label)} on the home page. It fills as you master the ${lower(kit.group.label)}.`,
    ],
    [
      "Topic, theory page",
      "The study notes of one subject of the exam. Questions and exercises link to their topic.",
    ],
    ["Study path", "An ordered list of topics. It tells you which topic comes next."],
    ["Recap", `A short mix of cards and questions for one topic or one ${lower(kit.group.label)}.`],
    [
      "Card",
      "One fact to recall: an exam trap, a fact or a number, or a difference between similar things. All cards together are the deck.",
    ],
    ["Due", "A card or a question whose review day has come. Study now takes the due ones first."],
    ["Learned", "A question answered right three times in a row, on at least two days."],
    ...(exercises.length === 0
      ? []
      : ([
          [
            "Exercise",
            `A short task that trains one kind of exam question: ${exercises.join(", ")}.`,
          ],
        ] as const)),
  ];
};

function Guide() {
  const kit = useKit();
  return (
    <section className="space-y-8">
      <PageTitle
        title="How to study"
        description="Every option of this app trains something different. Find what you want to do, then open the option. Everything stays on this machine."
      />

      {groupsOf(kit).map((group) => (
        <div key={group.title} className="space-y-3">
          <h2 className="text-lg font-semibold tracking-tight">{group.title}</h2>
          <div className="grid gap-3 md:grid-cols-2">
            {group.options.map((option) => (
              <Card key={option.name} data-testid="guide-option">
                <CardHeader>
                  <CardDescription>{option.goal}</CardDescription>
                  <CardTitle>
                    <Link
                      to={option.to}
                      search={option.search}
                      className="underline underline-offset-4"
                    >
                      {option.name}
                    </Link>
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2 text-sm">
                  <p>{option.what}</p>
                  <p className="text-muted-foreground">
                    {option.time}. Counts toward: {option.counts}.
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      ))}

      <Card>
        <CardHeader>
          <CardTitle>A suggested week</CardTitle>
          <CardDescription>
            About 20 to 40 minutes on most days.
            {kit.exam.enabled ? ` An exam simulation takes up to ${kit.exam.minutes}.` : ""} Adjust
            it to your exam date.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[auto_1fr]">
            {weekOf(kit).map(([when, what]) => (
              <div key={when} className="contents">
                <dt className="font-medium">{when}</dt>
                <dd className="text-muted-foreground">{what}</dd>
              </div>
            ))}
          </dl>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Words used in the app</CardTitle>
        </CardHeader>
        <CardContent>
          <dl
            className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[auto_1fr]"
            data-testid="guide-words"
          >
            {wordsOf(kit).map(([word, meaning]) => (
              <div key={word} className="contents">
                <dt className="font-medium">{word}</dt>
                <dd className="text-muted-foreground">{meaning}</dd>
              </div>
            ))}
          </dl>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>What the measures mean</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[auto_1fr]">
            <dt className="font-medium">Mastery</dt>
            <dd className="text-muted-foreground">
              On each home tile: learned questions (three right answers in a row, on at least two
              days) plus solved exercises, out of all of them.
            </dd>
            <dt className="font-medium">Readiness</dt>
            <dd className="text-muted-foreground">
              Based on the first time you answered each question, weighted like the exam. Compare it
              with the pass mark of {kit.exam.passPercent} percent.
            </dd>
            <dt className="font-medium">Daily goal and streak</dt>
            <dd className="text-muted-foreground">
              The ring in the header: the cards due today (counted at your first visit of the day)
              and 10 questions, a number you can change in the settings. One Study now session may
              not fill it; press Study more, or answer more questions in a quiz or a recap. The
              flame counts the days in a row with the goal met.
            </dd>
          </dl>
        </CardContent>
      </Card>
    </section>
  );
}
