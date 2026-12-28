import { Link, createFileRoute } from "@tanstack/react-router";
import { Check, Minus, X } from "lucide-react";

import { PageTitle } from "@/components/page-title";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { useTimeZone } from "@/lib/dates";
import { formatDateTime, percent } from "@/lib/format";
import { requireId } from "@/lib/ids";
import { getResult } from "@/server/functions/quiz";
import { pageTitle, useKit } from "@/lib/kit";

const MODE_LABELS = {
  practice: "Practice",
  exam: "Exam simulation",
  mistakes: "Mistakes review",
  review: "Due questions",
  recap: "Recap",
} as const;

export const Route = createFileRoute("/quiz/$sessionId/result")({
  loader: ({ params }) =>
    getResult({ data: { sessionId: requireId("session", params.sessionId) } }),
  head: (context) =>
    pageTitle(
      context,
      `${context.loaderData === undefined ? "Quiz" : MODE_LABELS[context.loaderData.kind]} result`,
    ),
  component: Result,
});

function Result() {
  const kit = useKit();
  const timeZone = useTimeZone();
  const result = Route.useLoaderData();
  const isExam = result.kind === "exam";
  const passed = result.score >= result.passScore;

  return (
    <section className="space-y-6">
      <PageTitle
        title={`${MODE_LABELS[result.kind]} result`}
        description={`Finished ${formatDateTime(result.finishedAt, timeZone)}.`}
        actions={
          <div className="flex flex-wrap gap-2">
            {/* Wrong answers go to the mistakes review, the natural next step. */}
            {result.items.some((item) => item.answered && !item.correct) ? (
              <Button asChild variant="outline">
                <Link to="/quiz" search={{ mode: "mistakes" }}>
                  Review mistakes
                </Link>
              </Button>
            ) : null}
            <Button asChild>
              <Link to="/quiz" search={{ mode: result.kind === "recap" ? undefined : result.kind }}>
                New session
              </Link>
            </Button>
          </div>
        }
      />

      <div className="grid gap-4 md:grid-cols-[16rem_1fr]">
        <Card>
          <CardHeader>
            <CardTitle>Score</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            <p className="text-4xl font-semibold tabular-nums" data-testid="score">
              {percent(result.score)}
            </p>
            <p className="text-sm text-muted-foreground">
              {result.correct} correct of {isExam ? result.total : result.answered}
              {isExam ? "" : " answered"}
              {!isExam && result.answered < result.total
                ? `, ${result.total - result.answered} skipped`
                : ""}
              .
            </p>
            {isExam ? (
              <Badge variant={passed ? "default" : "destructive"}>
                {passed ? "Pass" : "Below the pass mark"} ({percent(result.passScore)})
              </Badge>
            ) : null}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Per {kit.domain.label.toLowerCase()}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {result.domains
              .filter((domain) => domain.total > 0)
              .map((domain) => (
                <div key={domain.id} className="space-y-1">
                  <div className="flex justify-between gap-4 text-sm">
                    <span>
                      {domain.id}. {domain.title}
                    </span>
                    <span className="text-muted-foreground tabular-nums">
                      {domain.correct} of {domain.total}
                    </span>
                  </div>
                  <Progress
                    value={(domain.correct / domain.total) * 100}
                    aria-label={`${kit.domain.label} ${domain.id}`}
                  />
                </div>
              ))}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Answers</CardTitle>
        </CardHeader>
        <CardContent>
          <ol className="divide-y">
            {result.items.map((item, index) => (
              <li key={item.questionId} className="flex flex-wrap items-center gap-3 py-2 text-sm">
                <span className="w-6 text-right text-muted-foreground tabular-nums">
                  {index + 1}
                </span>
                {item.correct ? (
                  <Check className="size-4 text-green-600" aria-label="Correct" />
                ) : item.answered || isExam ? (
                  <X className="size-4 text-destructive" aria-label="Wrong" />
                ) : (
                  <Minus className="size-4 text-muted-foreground" aria-label="Skipped" />
                )}
                <Link
                  to="/questions/$questionId"
                  params={{ questionId: item.questionId }}
                  className="font-medium underline underline-offset-4"
                >
                  {item.questionId}
                </Link>
                <span className="text-muted-foreground">{item.bankLabel}</span>
                {item.groupId === null ? null : (
                  <span className="text-muted-foreground">
                    {kit.group.label} {item.groupId}
                  </span>
                )}
                <span className="ml-auto text-muted-foreground">
                  {item.answered ? `You: ${item.selected.join(", ")}` : "Not answered"}
                  {item.correct ? "" : `, answer: ${item.answer.join(", ")}`}
                </span>
              </li>
            ))}
          </ol>
        </CardContent>
      </Card>
    </section>
  );
}
