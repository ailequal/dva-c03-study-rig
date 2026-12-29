import { Link, createFileRoute } from "@tanstack/react-router";
import { BookOpen, CheckCircle2 } from "lucide-react";

import { HtmlContent } from "@/components/html-content";
import { PageTitle } from "@/components/page-title";
import { theoryParams } from "@/components/quiz/explanation";
import { StudyNowButton } from "@/components/home/study-now-button";
import { StartRecapButton } from "@/components/recaps/start-recap-button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useTimeZone } from "@/lib/dates";
import { formatDateTime, percent } from "@/lib/format";
import { requireId } from "@/lib/ids";
import { getRecapResult } from "@/server/functions/recaps";
import { pageTitle } from "@/lib/kit";

export const Route = createFileRoute("/recaps/$sessionId/result")({
  loader: ({ params }) =>
    getRecapResult({ data: { sessionId: requireId("session", params.sessionId) } }),
  head: (context) =>
    pageTitle(
      context,
      context.loaderData?.target.kind === "daily"
        ? "Study result"
        : `Recap result: ${context.loaderData?.target.title ?? ""}`,
    ),
  component: RecapResultPage,
});

function RecapResultPage() {
  const timeZone = useTimeZone();
  const result = Route.useLoaderData();
  const score = result.answered === 0 ? null : result.correct / result.answered;
  const questionsLeft = result.questions - result.answered;
  const cardsLeft = result.cardsTotal - result.cardsReviewed;
  const notReached = [
    cardsLeft > 0 ? `${cardsLeft} ${cardsLeft === 1 ? "card" : "cards"}` : null,
    questionsLeft > 0 ? `${questionsLeft} ${questionsLeft === 1 ? "question" : "questions"}` : null,
  ].filter((part) => part !== null);

  return (
    <section className="space-y-6">
      <PageTitle
        title={
          result.target.kind === "daily" ? "Study result" : `Recap result: ${result.target.title}`
        }
        description={`Finished ${formatDateTime(result.finishedAt, timeZone)}.`}
        actions={
          result.target.kind === "daily" ? (
            // The next session takes what is still due, so it is a new plan, not a repeat.
            <div className="flex gap-2">
              <StudyNowButton size="sm">Study more</StudyNowButton>
              <Button asChild size="sm" variant="ghost">
                <Link to="/">Home</Link>
              </Button>
            </div>
          ) : (
            <div className="flex gap-2">
              <StartRecapButton kind={result.target.kind} target={result.target.key}>
                Recap again
              </StartRecapButton>
              <Button asChild size="sm" variant="ghost">
                <Link to="/recaps">All recaps</Link>
              </Button>
            </div>
          )
        }
      />

      {result.completesTopic === true ? (
        <Alert className="border-green-600">
          <CheckCircle2 className="size-4 text-green-600" />
          <AlertDescription data-testid="topic-done">
            This topic now counts as done on the study paths.
          </AlertDescription>
        </Alert>
      ) : null}
      {result.completesTopic === false ? (
        <Alert>
          <AlertDescription>
            A topic counts as done on the study paths after a recap with at least 3 correct answers,
            or all of them when it has fewer questions, or every card known when it has none.
          </AlertDescription>
        </Alert>
      ) : null}
      {notReached.length > 0 ? (
        <Alert>
          <AlertDescription data-testid="not-reached">
            You ended the session before {notReached.join(" and ")}. They do not count as mistakes
            and keep their schedule.
          </AlertDescription>
        </Alert>
      ) : null}

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Questions</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-semibold tabular-nums" data-testid="recap-score">
              {score === null ? "No questions" : percent(score)}
            </p>
            <p className="text-sm text-muted-foreground">
              {result.questions === 0
                ? "This recap had no questions."
                : result.answered === 0
                  ? "No question answered."
                  : `${result.correct} correct of ${result.answered} answered.`}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Cards</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-semibold tabular-nums" data-testid="recap-cards">
              {result.cardsTotal === 0
                ? "No cards"
                : `${result.cardsKnown} of ${result.cardsReviewed}`}
            </p>
            <p className="text-sm text-muted-foreground">
              {result.cardsTotal === 0
                ? "This recap had no cards."
                : result.cardsReviewed === 0
                  ? "No card reviewed."
                  : "known."}
            </p>
          </CardContent>
        </Card>
      </div>

      {result.missedCards.length + result.missedQuestions.length === 0 ? null : (
        <Card>
          <CardHeader>
            <CardTitle>To review</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="divide-y text-sm">
              {result.missedCards.map((card) => (
                <li key={card.id} className="flex flex-wrap items-center gap-3 py-2">
                  <span className="text-muted-foreground">Card</span>
                  <HtmlContent inline html={card.frontHtml} className="flex-1" />
                  <Link
                    to="/theory/$category/$topic"
                    params={theoryParams(card.topic)}
                    className="inline-flex items-center gap-1 underline underline-offset-4"
                  >
                    <BookOpen className="size-4" aria-hidden="true" />
                    {card.topicTitle}
                  </Link>
                </li>
              ))}
              {result.missedQuestions.map((question) => (
                <li key={question.id} className="flex flex-wrap items-center gap-3 py-2">
                  <Link
                    to="/questions/$questionId"
                    params={{ questionId: question.id }}
                    className="font-medium underline underline-offset-4"
                  >
                    {question.id}
                  </Link>
                  <span className="line-clamp-1 flex-1 text-muted-foreground">
                    {question.preview}
                  </span>
                  {question.topic === null ? null : (
                    <Link
                      to="/theory/$category/$topic"
                      params={theoryParams(question.topic.key)}
                      className="inline-flex items-center gap-1 underline underline-offset-4"
                    >
                      <BookOpen className="size-4" aria-hidden="true" />
                      {question.topic.title}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
    </section>
  );
}
