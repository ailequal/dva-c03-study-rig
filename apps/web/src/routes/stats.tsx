import { Link, createFileRoute, rootRouteId, useLoaderData } from "@tanstack/react-router";

import { PageTitle } from "@/components/page-title";
import {
  ActivityChart,
  CoverageChart,
  DomainAccuracyChart,
  GroupAccuracyChart,
} from "@/components/stats/charts";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useTimeZone } from "@/lib/dates";
import { formatDateTime, percent } from "@/lib/format";
import { getStats } from "@/server/functions/stats";
import { lower, pageTitle, useKit } from "@/lib/kit";

export const Route = createFileRoute("/stats")({
  head: (context) => pageTitle(context, "Stats"),
  loader: () => getStats(),
  component: StatsPage,
});

const MIN_ATTEMPTED = 10;

const plural = (count: number, word: string): string =>
  `${count} ${count === 1 ? word : `${word}s`}`;

function StatsPage() {
  const shell = useLoaderData({ from: rootRouteId });
  const kit = useKit();
  const domainWord = lower(kit.domain.label);
  const timeZone = useTimeZone();
  const stats = Route.useLoaderData();
  const { readiness, coverage } = stats;
  const missing = readiness.domains.filter((domain) => domain.accuracy === null);

  return (
    <section className="space-y-6">
      <PageTitle
        title="Stats"
        description={`${plural(stats.totals.answers, "answer")} so far, to ${stats.totals.answered} of the ${stats.totals.questions} questions. Use the weakest ${lower(kit.group.plural)} and the questions you miss most to choose what to study next.`}
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Readiness</CardTitle>
            <CardDescription>
              An estimate from your first answer to each question, before you had seen it, as on the
              exam. Each {domainWord} counts its {readiness.window} most recent first answers. It is
              not a prediction of the exam result.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {readiness.estimate === null ? (
              <p className="text-sm" data-testid="readiness">
                Not enough answers yet. Each {domainWord} needs first answers to at least{" "}
                {MIN_ATTEMPTED} questions. Missing:{" "}
                {missing
                  .map(
                    (domain) =>
                      `${domainWord} ${domain.id} (${MIN_ATTEMPTED - domain.attempted} more)`,
                  )
                  .join(", ")}
                .
              </p>
            ) : (
              <p className="flex items-baseline gap-3" data-testid="readiness">
                <span className="text-4xl font-semibold tabular-nums">
                  {percent(readiness.estimate)}
                </span>
                <span className="text-sm text-muted-foreground">
                  {kit.weighted ? "weighted like the exam, " : ""}pass mark{" "}
                  {percent(readiness.passScore)}
                </span>
              </p>
            )}
            <DomainAccuracyChart
              data={readiness.domains.map((domain) => ({
                label: kit.weighted ? `${domain.id} (${domain.weightLabel})` : domain.id,
                accuracy: domain.accuracy,
              }))}
              passScore={readiness.passScore}
            />
            <p className="text-sm text-muted-foreground" data-testid="last-answers">
              {readiness.lastAnswers === null
                ? "Your last answers have no estimate yet."
                : `With your last answer to each question instead: ${percent(readiness.lastAnswers)}. This shows how well you remember the questions you have seen, and is usually higher.`}
            </p>
            <p className="text-sm text-muted-foreground" data-testid="unseen">
              Never answered:{" "}
              {readiness.domains
                .map((domain) => `${domain.unseen} in ${domainWord} ${domain.id}`)
                .join(", ")}
              .
              {kit.exam.enabled
                ? " An exam simulation of these questions only gives the most honest score."
                : ""}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Coverage</CardTitle>
            <CardDescription>
              Questions by state. Learned means the last three answers were correct, on at least two
              different days.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            <CoverageChart
              data={[
                ...coverage.domains.map((domain) => ({
                  label: `${kit.domain.label} ${domain.id}`,
                  ...domain,
                })),
                { label: "All", ...coverage.total },
              ]}
            />
            <p className="text-sm text-muted-foreground">
              Background questions (outside the outline): {coverage.background.learned} learned,{" "}
              {coverage.background.learning} learning, {coverage.background.new} new.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Accuracy per {lower(kit.group.label)}</CardTitle>
            <CardDescription>
              Last answer to each question, per {lower(kit.group.label)} of the outline.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {stats.groups.every((group) => group.accuracy === null) ? (
              <p className="text-sm text-muted-foreground" data-testid="accuracy-empty">
                Answer a few questions in a quiz or Study now to see your accuracy per{" "}
                {lower(kit.group.label)}.
              </p>
            ) : (
              <GroupAccuracyChart data={stats.groups} />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Activity</CardTitle>
            <CardDescription>Answers per study day, last 30 days.</CardDescription>
          </CardHeader>
          <CardContent>
            <ActivityChart data={stats.activity} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Exam simulations</CardTitle>
          </CardHeader>
          <CardContent>
            {stats.exams.length === 0 ? (
              <p className="text-sm text-muted-foreground">No exam simulation finished yet.</p>
            ) : (
              <ol className="divide-y text-sm">
                {stats.exams.toReversed().map((exam) => (
                  <li key={exam.id} className="flex items-center gap-3 py-2">
                    <Link
                      to="/quiz/$sessionId/result"
                      params={{ sessionId: exam.id }}
                      className="underline underline-offset-4"
                    >
                      {formatDateTime(exam.finishedAt, timeZone)}
                    </Link>
                    <span className="ml-auto tabular-nums">{percent(exam.score)}</span>
                    <Badge variant={exam.score >= readiness.passScore ? "default" : "destructive"}>
                      {exam.score >= readiness.passScore ? "Pass" : "Below"}
                    </Badge>
                  </li>
                ))}
              </ol>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Most missed</CardTitle>
          </CardHeader>
          <CardContent>
            {stats.mostMissed.length === 0 ? (
              <p className="text-sm text-muted-foreground">No wrong answers yet.</p>
            ) : (
              <ol className="divide-y text-sm">
                {stats.mostMissed.map((entry) => (
                  <li key={entry.id} className="space-y-0.5 py-2">
                    <div className="flex items-center gap-3">
                      <Link
                        to="/questions/$questionId"
                        params={{ questionId: entry.id }}
                        className="font-medium underline underline-offset-4"
                      >
                        {entry.id}
                      </Link>
                      <span className="text-muted-foreground">{entry.bankLabel}</span>
                      <span className="ml-auto tabular-nums text-muted-foreground">
                        {entry.wrong} wrong of {entry.attempts}
                      </span>
                    </div>
                    <p className="line-clamp-1 text-muted-foreground">{entry.preview}</p>
                  </li>
                ))}
              </ol>
            )}
          </CardContent>
        </Card>

        <Card id="streak" className="scroll-mt-20">
          <CardHeader>
            <CardTitle>Daily goal and streak</CardTitle>
            <CardDescription>
              Days in a row with the daily goal met: the day's cards and the daily questions. The
              ring in the header fills as you go.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-1">
            {shell.goal === undefined ? null : (
              <p className="text-sm">
                Today: {shell.goal.cardsDone} of {shell.goal.cardTarget} cards and{" "}
                {shell.goal.questionsDone} of {shell.goal.questionTarget} questions
                {shell.goal.met ? ", goal met." : "."}
              </p>
            )}
            <p className="text-sm" data-testid="streaks">
              Current streak: {plural(stats.streak.current, "day")}. Best streak:{" "}
              {plural(stats.streak.best, "day")}.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Milestones</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-1 text-sm" data-testid="milestones">
              {stats.milestones.map((milestone) => (
                <li
                  key={milestone.key}
                  className={milestone.reachedAt === null ? "text-muted-foreground" : undefined}
                >
                  {milestone.title}
                  {milestone.reachedAt === null
                    ? ""
                    : `, ${formatDateTime(milestone.reachedAt, timeZone)}`}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>
    </section>
  );
}
