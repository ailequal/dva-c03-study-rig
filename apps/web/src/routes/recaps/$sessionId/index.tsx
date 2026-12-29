import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";

import { CardBack, CardFront, CardMeta } from "@/components/cards/card-faces";
import { HtmlContent } from "@/components/html-content";
import { Explanation } from "@/components/quiz/explanation";
import { OptionList } from "@/components/quiz/option-list";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { errorMessage } from "@/lib/format";
import { requireId } from "@/lib/ids";
import { useRefreshShell } from "@/lib/shell";
import { submitAnswer } from "@/server/functions/quiz";
import { finishRecap, getRecap, reviewRecapCard } from "@/server/functions/recaps";
import { pageTitle } from "@/lib/kit";

type Recap = Awaited<ReturnType<typeof getRecap>>;
type Feedback = Recap["session"]["feedback"][string];

const LETTERS = ["A", "B", "C", "D", "E", "F"] as const;
type Letter = (typeof LETTERS)[number];
const isLetter = (value: string): value is Letter =>
  (LETTERS as ReadonlyArray<string>).includes(value);

export const Route = createFileRoute("/recaps/$sessionId/")({
  loader: async ({ params }) => {
    const recap = await getRecap({ data: { sessionId: requireId("session", params.sessionId) } });
    if (recap.finishedAt !== null) {
      throw redirect({ to: "/recaps/$sessionId/result", params });
    }
    return recap;
  },
  head: (context) =>
    pageTitle(
      context,
      context.loaderData?.target.kind === "daily"
        ? "Study now"
        : `Recap: ${context.loaderData?.target.title ?? ""}`,
    ),
  component: RecapPage,
});

const isTyping = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement &&
  (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));

/** A recap starts with fresh state, also when the route stays mounted for another recap. */
function RecapPage() {
  const { sessionId } = Route.useParams();
  return <RecapRunner key={sessionId} />;
}

function RecapRunner() {
  const recap = Route.useLoaderData();
  const navigate = useNavigate();
  const cards = recap.cards;
  const questions = recap.session.questions;
  const total = cards.length + questions.length;

  const [cardResults, setCardResults] = useState<Record<string, boolean>>(recap.cardResults);
  const [feedback, setFeedback] = useState<Record<string, Feedback>>(recap.session.feedback);
  const [answers, setAnswers] = useState<Record<string, ReadonlyArray<string>>>(
    recap.session.answers,
  );
  const [step, setStep] = useState(() => {
    const card = cards.findIndex((entry) => recap.cardResults[entry.id] === undefined);
    if (card !== -1) {
      return card;
    }
    const question = questions.findIndex((entry) => recap.session.feedback[entry.id] === undefined);
    return cards.length + (question === -1 ? questions.length : question);
  });
  const [revealed, setRevealed] = useState(false);
  const [draft, setDraft] = useState<ReadonlyArray<string>>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const shownAt = useRef(0);
  // A ref, not state: two quick key presses must not both save a step.
  const saving = useRef(false);
  const refreshShell = useRefreshShell();

  useEffect(() => {
    shownAt.current = Date.now();
  }, []);

  const card = step < cards.length ? cards[step] : undefined;
  const question = step >= cards.length ? questions[step - cards.length] : undefined;
  const questionFeedback = question === undefined ? undefined : feedback[question.id];
  const done = step >= total;

  const advance = useCallback(() => {
    setStep((current) => current + 1);
    setRevealed(false);
    setDraft([]);
    setError(null);
    shownAt.current = Date.now();
  }, []);

  const reviewCard = useCallback(
    async (knew: boolean) => {
      if (card === undefined || !revealed || saving.current) {
        return;
      }
      saving.current = true;
      setBusy(true);
      setError(null);
      try {
        await reviewRecapCard({ data: { sessionId: recap.id, cardId: card.id, knew } });
        setCardResults((previous) => ({ ...previous, [card.id]: knew }));
        advance();
        refreshShell();
      } catch (reason) {
        setError(errorMessage(reason));
      } finally {
        saving.current = false;
        setBusy(false);
      }
    },
    [advance, card, recap.id, refreshShell, revealed],
  );

  const toggle = useCallback(
    (letter: string) => {
      if (question === undefined || questionFeedback !== undefined) {
        return;
      }
      setDraft((current) =>
        question.selections === 1
          ? current.includes(letter)
            ? []
            : [letter]
          : current.includes(letter)
            ? current.filter((entry) => entry !== letter)
            : [...current, letter].toSorted(),
      );
    },
    [question, questionFeedback],
  );

  const confirm = useCallback(async () => {
    if (question === undefined || questionFeedback !== undefined || saving.current) {
      return;
    }
    if (draft.length === 0) {
      setError("Select an option first.");
      return;
    }
    // A slip of the Enter key must not cost a multiple response question.
    if (question.selections > 1 && draft.length !== question.selections) {
      setError(`Choose ${question.selections} options, then confirm.`);
      return;
    }
    saving.current = true;
    setBusy(true);
    setError(null);
    try {
      const result = await submitAnswer({
        data: {
          sessionId: recap.id,
          questionId: question.id,
          selected: draft.filter(isLetter),
          durationMs: Math.max(0, Date.now() - shownAt.current),
        },
      });
      setAnswers((previous) => ({ ...previous, [question.id]: draft }));
      if (result.feedback !== null) {
        const value = result.feedback;
        setFeedback((previous) => ({ ...previous, [question.id]: value }));
      }
      refreshShell();
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }, [draft, question, questionFeedback, recap.id, refreshShell]);

  const finish = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      await finishRecap({ data: { sessionId: recap.id } });
      await navigate({ to: "/recaps/$sessionId/result", params: { sessionId: recap.id } });
    } catch (reason) {
      setError(errorMessage(reason));
      setBusy(false);
    }
  }, [navigate, recap.id]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey || isTyping(event.target)) {
        return;
      }
      // Enter or Space on a focused button or link activates it. On an option,
      // Space toggles it and Enter confirms the answer, as everywhere else.
      if (event.target instanceof HTMLButtonElement || event.target instanceof HTMLAnchorElement) {
        const onOption =
          event.target instanceof HTMLButtonElement && event.target.dataset.option !== undefined;
        if (event.key === " " || (event.key === "Enter" && !onOption)) {
          return;
        }
      }
      if (card !== undefined) {
        if (!revealed && (event.key === " " || event.key === "Enter")) {
          event.preventDefault();
          setRevealed(true);
        } else if (revealed && event.key === "1") {
          void reviewCard(false);
        } else if (revealed && event.key === "2") {
          void reviewCard(true);
        }
        return;
      }
      if (question !== undefined) {
        const key = event.key.toUpperCase();
        // Number keys select by position on the screen: the options may be shuffled.
        const byNumber = /^[1-6]$/.test(key)
          ? question?.options[Number(key) - 1]?.letter
          : undefined;
        const letter = byNumber ?? (isLetter(key) ? key : null);
        if (letter !== null && question.options.some((option) => option.letter === letter)) {
          event.preventDefault();
          toggle(letter);
        } else if (event.key === "Enter") {
          event.preventDefault();
          if (questionFeedback === undefined) {
            void confirm();
          } else {
            advance();
          }
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [advance, card, confirm, question, questionFeedback, revealed, reviewCard, toggle]);

  const selected =
    question === undefined
      ? []
      : questionFeedback === undefined
        ? draft
        : (answers[question.id] ?? []);

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="text-sm text-muted-foreground">
            {recap.target.kind === "daily" ? "Study now" : "Recap"}
          </p>
          <h1 className="text-xl font-semibold tracking-tight">{recap.target.title}</h1>
        </div>
        <div className="w-48 space-y-1">
          <Progress value={(Math.min(step, total) / total) * 100} aria-label="Recap progress" />
          <p className="text-right text-xs text-muted-foreground" data-testid="recap-position">
            {done
              ? "All done"
              : `${step < cards.length ? "Card" : "Question"} ${step + 1} of ${total}`}
          </p>
        </div>
      </div>

      {recap.thin ? (
        <Alert>
          <AlertDescription>
            This topic has little content: the recap has {cards.length} cards and {questions.length}{" "}
            questions instead of 7 and 5.
          </AlertDescription>
        </Alert>
      ) : null}

      {card === undefined ? null : (
        <Card>
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
            <CardMeta card={card} />
          </CardHeader>
          <CardContent className="space-y-6">
            <CardFront card={card} />
            {revealed ? (
              <>
                <hr />
                <CardBack card={card} />
              </>
            ) : null}
            <div className="flex flex-wrap gap-2">
              {revealed ? (
                <>
                  <Button variant="outline" onClick={() => void reviewCard(false)} disabled={busy}>
                    Did not know it
                  </Button>
                  <Button onClick={() => void reviewCard(true)} disabled={busy}>
                    Knew it
                  </Button>
                </>
              ) : (
                <Button onClick={() => setRevealed(true)}>Show answer</Button>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {question === undefined ? null : (
        <>
          <Card>
            <CardHeader className="flex flex-row flex-wrap items-center gap-2 text-sm">
              <Badge variant="outline">{question.id}</Badge>
              <Badge variant="secondary">{question.bankLabel}</Badge>
            </CardHeader>
            <CardContent className="space-y-6">
              <HtmlContent html={question.stemHtml} />
              {question.selections > 1 ? (
                <p className="text-sm font-medium">Choose {question.selections}.</p>
              ) : null}
              <OptionList
                options={question.options}
                selected={selected}
                onToggle={toggle}
                answer={questionFeedback?.answer ?? null}
                disabled={questionFeedback !== undefined || busy}
              />
              <div className="flex gap-2">
                {questionFeedback === undefined ? (
                  <Button onClick={() => void confirm()} disabled={busy}>
                    Confirm
                  </Button>
                ) : (
                  <Button onClick={advance}>Next</Button>
                )}
              </div>
            </CardContent>
          </Card>
          {questionFeedback === undefined ? null : (
            <Card>
              <CardContent className="space-y-4">
                <Alert
                  className={
                    questionFeedback.correct
                      ? "border-green-600 text-green-700 dark:text-green-400"
                      : "border-destructive text-destructive"
                  }
                >
                  <AlertTitle data-testid="verdict">
                    {questionFeedback.correct ? "Correct" : "Wrong"}
                  </AlertTitle>
                  <AlertDescription>
                    The answer is {questionFeedback.answer.join(", ")}.
                  </AlertDescription>
                </Alert>
                <Explanation data={questionFeedback} />
              </CardContent>
            </Card>
          )}
        </>
      )}

      {error === null ? null : (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {done ? (
        <Card>
          <CardContent className="space-y-4">
            <p>
              {Object.keys(cardResults).length === 1
                ? "1 card"
                : `${Object.keys(cardResults).length} cards`}{" "}
              reviewed and{" "}
              {Object.keys(feedback).length === 1
                ? "1 question"
                : `${Object.keys(feedback).length} questions`}{" "}
              answered.
            </p>
            <Button onClick={() => void finish()} disabled={busy}>
              {recap.target.kind === "daily" ? "See the result" : "See the recap result"}
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-muted-foreground pointer-coarse:invisible">
            {card === undefined
              ? "Keys: A to F or 1 to 6 select, Enter confirms and goes on."
              : "Keys: Space or Enter shows the answer, 1 means did not know it, 2 means knew it."}
          </p>
          <Button variant="ghost" onClick={() => void finish()} disabled={busy}>
            {recap.target.kind === "daily" ? "End the session now" : "End the recap now"}
          </Button>
        </div>
      )}
    </section>
  );
}
