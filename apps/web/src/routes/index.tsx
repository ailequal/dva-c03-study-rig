import { Link, createFileRoute } from "@tanstack/react-router";

import { GroupTile } from "@/components/home/group-tile";
import { StudyNowButton } from "@/components/home/study-now-button";
import { StartRecapButton } from "@/components/recaps/start-recap-button";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { percent } from "@/lib/format";
import { lower, useKit } from "@/lib/kit";
import type { KitInfo } from "@/lib/kit";
import { getHome } from "@/server/functions/home";

export const Route = createFileRoute("/")({
  loader: () => getHome(),
  component: Home,
});

/** What to do first, shown until the first answer or card review. */
function GettingStarted({ kit }: Readonly<{ kit: KitInfo }>) {
  const anyExercise = Object.values(kit.exercises).some(Boolean);
  const steps = [
    {
      title: "Press Study now every day",
      text: "The button is in the Today card above. It mixes the cards and questions that are due, which come back just before you would forget them.",
      links: [],
    },
    {
      title: "Choose a study path (optional)",
      text: "A path picks your next topic: read its theory page, then take its short recap.",
      links: [{ to: "/recaps", label: "Study paths" }],
    },
    {
      title: "Practice questions",
      text: kit.exam.enabled
        ? "Choose what to practice, with an explanation after each answer. Take an exam simulation later."
        : "Choose what to practice, with an explanation after each answer.",
      links: [{ to: "/quiz", label: "Quiz" }],
    },
    ...(anyExercise
      ? [
          {
            title: "Train with exercises",
            text: "Short exercises train one kind of exam question each.",
            links: [{ to: "/exercises", label: "Exercises" }],
          },
        ]
      : []),
  ] as const;
  return (
    <Card data-testid="getting-started">
      <CardHeader>
        <CardTitle>New here? Start like this</CardTitle>
        <CardDescription>
          Everything stays on this machine. The ring and the flame in the header show today&apos;s
          goal and your streak of days. The{" "}
          <Link to="/guide" className="underline underline-offset-4">
            Guide
          </Link>{" "}
          explains every option and suggests a week.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map((step, index) => (
            <li key={step.title} className="space-y-1.5">
              <p className="text-sm font-medium">
                <span className="mr-2 inline-flex size-5 items-center justify-center rounded-full bg-primary text-xs text-primary-foreground tabular-nums">
                  {index + 1}
                </span>
                {step.title}
              </p>
              <p className="text-sm text-muted-foreground">{step.text}</p>
              <p className="flex gap-3 text-sm">
                {step.links.map((link) => (
                  <Link key={link.to} to={link.to} className="underline underline-offset-4">
                    {link.label}
                  </Link>
                ))}
              </p>
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  );
}

type Practice = Awaited<ReturnType<typeof getHome>>["practice"];

/** The exercises, with what is left in each, below today's plan. */
function MorePractice({ practice, kit }: Readonly<{ practice: Practice; kit: KitInfo }>) {
  const rows = [
    {
      on: kit.exercises.ordering,
      to: "/puzzles",
      label: "Ordering puzzles",
      trains: "sequences",
      status: `${practice.puzzles.solved} of ${practice.puzzles.total} solved`,
    },
    {
      on: kit.exercises.findTheBug,
      to: "/bugs",
      label: "Find the bug",
      trains: "spotting the one faulty line",
      status: `${practice.bugs.solved} of ${practice.bugs.total} solved`,
    },
    {
      on: kit.exercises.matching,
      to: "/matching",
      label: "Matching pairs",
      trains: "details of similar options",
      status: `${practice.matching.solved} of ${practice.matching.total} solved`,
    },
    {
      on: kit.exercises.quickPick,
      to: "/rounds",
      label: kit.quickPickTitle,
      trains: "telling similar options apart quickly",
      status: `Practice only, ${
        practice.rounds.missed > 0
          ? `${practice.rounds.missed} missed to retry`
          : `${practice.rounds.seen} of ${practice.rounds.total} answered`
      }`,
    },
  ].filter((row) => row.on);
  if (rows.length === 0) {
    return null;
  }
  return (
    <Card data-testid="more-practice">
      <CardHeader>
        <CardTitle>More ways to practice</CardTitle>
        <CardDescription>
          After today&apos;s study, or on a day with more time. Each one trains a different kind of
          exam question. The Guide compares every option.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2 lg:grid-cols-3">
          {rows.map((row) => (
            <li key={row.label} className="flex flex-col">
              <Link to={row.to} className="font-medium underline underline-offset-4">
                {row.label}
              </Link>
              <span className="text-muted-foreground">
                Trains {row.trains}. {row.status}.
              </span>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

function Home() {
  const kit = useKit();
  const home = Route.useLoaderData();
  const { readiness } = home;
  const missing = readiness.domains.filter((domain) => domain.accuracy === null);

  return (
    <section className="space-y-8">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">{kit.name}</h1>
        <p className="max-w-prose text-muted-foreground">
          Your progress map{kit.code === null ? "" : ` for the ${kit.code} exam`}. Each tile is one{" "}
          {lower(kit.group.label)} of the outline.
          {kit.flat ? "" : ` Open a tile to see its ${lower(kit.objective.plural)}.`}
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Card className="border-primary/40" data-testid="today-card">
          <CardHeader>
            <CardTitle>Today</CardTitle>
            <CardDescription data-testid="home-today">
              {home.cards.due} due {home.cards.due === 1 ? "card" : "cards"}, {home.cards.fresh} new{" "}
              {home.cards.fresh === 1 ? "card" : "cards"}, and {home.review.dueToday} due{" "}
              {home.review.dueToday === 1 ? "question" : "questions"}.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {home.daily.cards + home.daily.questions === 0 ? (
              <p className="text-sm" data-testid="study-done">
                Today&apos;s study is done. Practice more questions in the quiz if you like.
              </p>
            ) : (
              <div className="space-y-1.5">
                <StudyNowButton />
                <p className="text-xs text-muted-foreground" data-testid="study-plan">
                  About {home.daily.minutes} {home.daily.minutes === 1 ? "minute" : "minutes"}:{" "}
                  {home.daily.cards} {home.daily.cards === 1 ? "card" : "cards"} and{" "}
                  {home.daily.questions} {home.daily.questions === 1 ? "question" : "questions"}.
                </p>
                <p className="text-xs text-muted-foreground">
                  Due items come first, then up to 5 new cards and enough new questions to make 5.
                  Cards only takes all of today&apos;s cards.
                </p>
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              <Button asChild size="sm" variant="outline">
                <Link to="/cards">Cards only</Link>
              </Button>
              {home.review.dueToday === 0 ? null : (
                <Button asChild size="sm" variant="outline">
                  <Link to="/quiz" search={{ mode: "review" }}>
                    Review questions
                  </Link>
                </Button>
              )}
              <Button asChild size="sm" variant="outline">
                <Link to="/quiz" search={{}}>
                  Start a quiz
                </Link>
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Readiness</CardTitle>
            <CardDescription>
              Based on the first time you answered each question, weighted like the exam.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {readiness.estimate === null ? (
              <p className="text-sm" data-testid="home-readiness">
                Answer at least 10 new questions in each {lower(kit.domain.label)} to see an
                estimate. {missing.length}{" "}
                {missing.length === 1
                  ? `${lower(kit.domain.label)} needs`
                  : `${lower(kit.domain.plural)} need`}{" "}
                more.
              </p>
            ) : (
              <p className="text-3xl font-semibold tabular-nums" data-testid="home-readiness">
                {percent(readiness.estimate)}
                <span className="ml-2 text-sm font-normal text-muted-foreground">
                  pass mark {percent(readiness.passScore)}
                </span>
              </p>
            )}
            <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm">
              <Link to="/stats" className="underline underline-offset-4">
                Details in Stats
              </Link>
              {kit.exam.enabled ? (
                <Link to="/quiz" search={{ mode: "exam" }} className="underline underline-offset-4">
                  Take an exam simulation
                </Link>
              ) : null}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Study path</CardTitle>
            <CardDescription>
              {home.activePath === null
                ? "Follow a path to see your next topic here."
                : `${home.activePath.title}: ${home.activePath.done} of ${home.activePath.total} topics done.`}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {home.activePath === null ? (
              <Button asChild size="sm" variant="outline">
                <Link to="/recaps">Choose a path</Link>
              </Button>
            ) : (
              <>
                <Progress
                  value={
                    home.activePath.total === 0
                      ? 0
                      : (home.activePath.done / home.activePath.total) * 100
                  }
                  aria-label="Path progress"
                />
                {home.activePath.next === null ? (
                  <p className="text-sm">Every topic is done.</p>
                ) : (
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span data-testid="home-next-topic">Next: {home.activePath.next.title}</span>
                    <StartRecapButton
                      kind="topic"
                      target={home.activePath.next.key}
                      variant="default"
                    >
                      Recap it
                    </StartRecapButton>
                  </div>
                )}
                <Link
                  to="/paths/$pathId"
                  params={{ pathId: home.activePath.id }}
                  className="text-sm underline underline-offset-4"
                >
                  See the whole path
                </Link>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {home.started ? null : <GettingStarted kit={kit} />}

      <MorePractice practice={home.practice} kit={kit} />

      <p className="max-w-prose text-sm text-muted-foreground">
        A tile fills as you master its {lower(kit.group.label)}: a question counts as learned after
        three right answers in a row on at least two days, and solved exercises count too. On a
        tile, <span className="font-medium text-foreground">Recap</span> starts a short mix of cards
        and questions for the {lower(kit.group.label)}, and{" "}
        <span className="font-medium text-foreground">Quiz</span> practices its questions.
      </p>

      {kit.groupLevel === 1 ? (
        // The tiles are the first level of the outline: one grid, no headings above it.
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" data-testid="tiles">
          {home.tiles.map((tile) => (
            <GroupTile
              key={tile.groupId}
              tile={tile}
              weight={
                kit.weighted
                  ? home.domains.find((domain) => domain.id === tile.domainId)?.weight
                  : undefined
              }
            />
          ))}
        </div>
      ) : (
        home.domains.map((domain) => (
          <div key={domain.id} className="space-y-3">
            <h2 className="text-lg font-semibold tracking-tight">
              {kit.domain.label} {domain.id}: {domain.title}
              {kit.weighted ? (
                <span className="text-sm font-normal text-muted-foreground">
                  {" "}
                  ({domain.weight})
                </span>
              ) : null}
            </h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {home.tiles
                .filter((tile) => tile.domainId === domain.id)
                .map((tile) => (
                  <GroupTile key={tile.groupId} tile={tile} />
                ))}
            </div>
          </div>
        ))
      )}

      <p className="text-sm text-muted-foreground">
        Question banks found: {kit.banks.map((bank) => bank.title).join(", ") || "none"}.{" "}
        {kit.title}, version <span data-testid="app-version">{kit.version}</span>
        {kit.contentVersion === null ? "" : `, content version ${kit.contentVersion}`}.
      </p>
    </section>
  );
}
