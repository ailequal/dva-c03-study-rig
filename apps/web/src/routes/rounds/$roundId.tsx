import { Link, createFileRoute, useNavigate, useRouter } from "@tanstack/react-router";
import { Check, Clock, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { HtmlContent } from "@/components/html-content";
import { Explanation } from "@/components/quiz/explanation";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { errorMessage } from "@/lib/format";
import { requireId } from "@/lib/ids";
import { cn } from "@/lib/utils";
import { answerRoundItem, finishRound, getRound, startRound } from "@/server/functions/rounds";
import { kitOf, pageTitle, useKit } from "@/lib/kit";

type RoundData = Awaited<ReturnType<typeof getRound>>;
type Item = RoundData["items"][number];
type Feedback = NonNullable<Item["feedback"]>;

export const Route = createFileRoute("/rounds/$roundId")({
  loader: ({ params }) => getRound({ data: { roundId: requireId("session", params.roundId) } }),
  head: (context) => pageTitle(context, kitOf(context)?.quickPickTitle ?? "Quick pick"),
  component: RoundPage,
});

function RoundPage() {
  const round = Route.useLoaderData();
  // A new round starts with fresh state: "New round" keeps this route mounted.
  return <RoundRunner key={round.id} round={round} />;
}

type Letter = "A" | "B" | "C" | "D";
const isLetter = (value: string): value is Letter => ["A", "B", "C", "D"].includes(value);

/** The HTML of the option with this letter, or a note when the time ran out. */
const optionText = (item: Item, letter: string | null): string =>
  letter === null
    ? "No answer in time"
    : (item.options.find((option) => option.letter === letter)?.html ?? letter);

function RoundRunner({ round }: Readonly<{ round: RoundData }>) {
  const kit = useKit();
  const router = useRouter();
  const navigate = useNavigate();
  const [feedback, setFeedback] = useState<ReadonlyMap<string, Feedback>>(
    () =>
      new Map(
        round.items.flatMap((item) => (item.feedback === null ? [] : [[item.id, item.feedback]])),
      ),
  );
  const [finished, setFinished] = useState(round.finished);
  const firstOpen = round.items.findIndex((item) => item.feedback === null);
  const [index, setIndex] = useState(firstOpen === -1 ? round.items.length - 1 : firstOpen);
  const [remaining, setRemaining] = useState(round.secondsPerItem);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // When the current item appeared. Set after mount and on each new item.
  const shownAt = useRef(0);
  // The item whose time-out was sent: a failed time-out is not sent again every tick.
  const timedOut = useRef<string | null>(null);
  const nextButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    shownAt.current = performance.now();
  }, []);

  const item = round.items[index];
  const current = item === undefined ? undefined : feedback.get(item.id);
  const allAnswered = feedback.size >= round.items.length;
  const showResult = finished || (allAnswered && current === undefined);

  const answer = useCallback(
    async (choice: Letter | null) => {
      if (item === undefined || current !== undefined || busy) {
        return;
      }
      setBusy(true);
      setError(null);
      try {
        const result = await answerRoundItem({
          data: {
            roundId: round.id,
            itemId: item.id,
            choice,
            elapsedMs: performance.now() - shownAt.current,
          },
        });
        setFeedback((map) => new Map(map).set(item.id, result));
      } catch (reason) {
        setError(errorMessage(reason));
      } finally {
        setBusy(false);
      }
    },
    [busy, current, item, round.id],
  );

  const next = useCallback(() => {
    if (index + 1 < round.items.length) {
      setIndex(index + 1);
      setRemaining(round.secondsPerItem);
      shownAt.current = performance.now();
    } else {
      setFinished(true);
      void router.invalidate();
    }
  }, [index, round.items.length, round.secondsPerItem, router]);

  // The clock runs only while an item waits for an answer.
  useEffect(() => {
    if (!round.timed || showResult || current !== undefined || item === undefined) {
      return undefined;
    }
    const timer = window.setInterval(() => {
      const left = round.secondsPerItem - (performance.now() - shownAt.current) / 1000;
      setRemaining(Math.max(0, Math.ceil(left)));
      if (left <= 0) {
        window.clearInterval(timer);
        if (timedOut.current !== item.id) {
          timedOut.current = item.id;
          void answer(null);
        }
      }
    }, 200);
    return () => window.clearInterval(timer);
  }, [answer, current, item, round.secondsPerItem, round.timed, showResult]);

  // The feedback moves the focus to "Next item", so Enter and Space go on.
  useEffect(() => {
    if (current !== undefined) {
      nextButton.current?.focus();
    }
  }, [current]);

  // Keys 1 to 4 answer by position; Enter moves on after the feedback.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey || item === undefined || showResult) {
        return;
      }
      const position = /^[1-4]$/.test(event.key) ? Number(event.key) - 1 : -1;
      const option = position === -1 ? undefined : item.options[position];
      if (current === undefined && option !== undefined && isLetter(option.letter)) {
        event.preventDefault();
        void answer(option.letter);
      } else if (current !== undefined && event.key === "Enter") {
        // A focused button or link handles Enter itself, so it does not move on twice.
        if (
          event.target instanceof HTMLAnchorElement ||
          event.target instanceof HTMLButtonElement
        ) {
          return;
        }
        event.preventDefault();
        next();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [answer, current, item, next, showResult]);

  const endEarly = async () => {
    setBusy(true);
    try {
      await finishRound({ data: { roundId: round.id } });
      setFinished(true);
      await router.invalidate();
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setBusy(false);
    }
  };

  const again = async (onlyMissed: boolean) => {
    setBusy(true);
    setError(null);
    try {
      const roundId = await startRound({ data: { timed: round.timed, onlyMissed } });
      await navigate({ to: "/rounds/$roundId", params: { roundId } });
    } catch (reason) {
      setError(errorMessage(reason));
      setBusy(false);
    }
  };

  if (showResult) {
    const answered = round.items.filter((entry) => feedback.has(entry.id));
    const right = answered.filter((entry) => feedback.get(entry.id)?.correct === true).length;
    const missed = answered.filter((entry) => feedback.get(entry.id)?.correct !== true);
    return (
      <section className="space-y-6">
        <div className="space-y-1">
          <p className="text-sm text-muted-foreground">
            <Link to="/rounds" className="underline underline-offset-4">
              {kit.quickPickTitle}
            </Link>{" "}
            · {round.timed ? `${round.secondsPerItem} seconds per item` : "untimed"}
          </p>
          <h1 className="text-xl font-semibold tracking-tight" data-testid="round-score">
            {right} of {answered.length} right
          </h1>
        </div>
        {error === null ? null : (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => void again(false)} disabled={busy}>
            New round
          </Button>
          {missed.length === 0 ? null : (
            <Button variant="outline" onClick={() => void again(true)} disabled={busy}>
              Practice the missed items
            </Button>
          )}
          <Button asChild variant="ghost">
            <Link to="/exercises">All exercises</Link>
          </Button>
        </div>
        {missed.length === 0 ? (
          <p className="text-sm">Every answered item was right.</p>
        ) : (
          <div className="space-y-4" data-testid="round-missed">
            <h2 className="text-lg font-semibold tracking-tight">Missed items</h2>
            {missed.map((entry) => {
              const result = feedback.get(entry.id);
              if (result === undefined) {
                return null;
              }
              return (
                <Card key={entry.id}>
                  <CardHeader>
                    <CardTitle className="text-base font-medium">
                      <HtmlContent inline html={entry.requirementHtml} />
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3 text-sm">
                    <p>
                      <span className="text-muted-foreground">Your answer: </span>
                      <HtmlContent inline html={optionText(entry, result.choice)} />
                    </p>
                    <p>
                      <span className="text-muted-foreground">Right answer: </span>
                      <HtmlContent inline html={optionText(entry, result.answer)} />
                    </p>
                    <Explanation
                      data={{
                        explanationHtml: result.whyHtml,
                        noteHtml: null,
                        topic: result.topic,
                        reference: result.reference,
                      }}
                    />
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </section>
    );
  }

  if (item === undefined) {
    return null;
  }

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="text-sm text-muted-foreground">
            <Link to="/rounds" className="underline underline-offset-4">
              {kit.quickPickTitle}
            </Link>
          </p>
          <h1 className="text-xl font-semibold tracking-tight">
            Item {index + 1} of {round.items.length}
          </h1>
        </div>
        {round.timed && current === undefined ? (
          <p
            className={cn(
              "flex items-center gap-1.5 text-lg font-semibold tabular-nums",
              remaining <= 5 && "text-destructive",
            )}
            data-testid="round-timer"
            aria-live="off"
          >
            <Clock className="size-5" aria-hidden="true" />
            {remaining} s
          </p>
        ) : null}
      </div>
      {round.timed && current === undefined ? (
        <Progress
          value={(remaining / round.secondsPerItem) * 100}
          aria-label="Time left for this item"
        />
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="text-lg leading-snug" data-testid="round-requirement">
            <HtmlContent inline html={item.requirementHtml} />
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <ul className="grid gap-2 sm:grid-cols-2" aria-label="Options">
            {item.options.map((option, position) => {
              const isAnswer = current !== undefined && option.letter === current.answer;
              const isChoice = current !== undefined && option.letter === current.choice;
              return (
                <li key={option.letter}>
                  <button
                    type="button"
                    data-testid="round-option"
                    disabled={current !== undefined || busy}
                    onClick={() => {
                      if (isLetter(option.letter)) {
                        void answer(option.letter);
                      }
                    }}
                    className={cn(
                      "flex h-full w-full items-start gap-3 rounded-lg border p-3 text-left text-sm transition-colors",
                      current === undefined && "hover:bg-muted/60",
                      "focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                      isAnswer && "border-green-600 bg-green-600/10",
                      isChoice && !isAnswer && "border-destructive bg-destructive/10",
                    )}
                  >
                    <span className="flex size-5 shrink-0 items-center justify-center rounded border text-xs tabular-nums">
                      {position + 1}
                    </span>
                    <HtmlContent inline html={option.html} className="flex-1" />
                    {isAnswer ? (
                      <Check className="size-4 shrink-0 text-green-600" aria-label="Right answer" />
                    ) : null}
                    {isChoice && !isAnswer ? (
                      <X className="size-4 shrink-0 text-destructive" aria-label="Your answer" />
                    ) : null}
                  </button>
                </li>
              );
            })}
          </ul>
          {current === undefined ? (
            <p className="text-xs text-muted-foreground">
              Pick an option
              <span className="pointer-coarse:hidden">, or press 1 to {item.options.length}</span>.
              {round.timed ? " When the time runs out, the item counts as missed." : ""}
            </p>
          ) : (
            <div className="space-y-3" data-testid="round-feedback">
              <p className="font-medium">
                {current.correct ? "Right." : current.timedOut ? "Time is up." : "Not this one."}
              </p>
              <Explanation
                data={{
                  explanationHtml: current.whyHtml,
                  noteHtml: null,
                  topic: current.topic,
                  reference: current.reference,
                }}
              />
              <Button onClick={next} ref={nextButton}>
                {index + 1 < round.items.length ? "Next item" : "See the result"}
              </Button>
              <p className="text-xs text-muted-foreground pointer-coarse:hidden">
                Press Enter to go on.
              </p>
            </div>
          )}
          {error === null ? null : (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
        </CardContent>
      </Card>
      <Button variant="ghost" size="sm" onClick={() => void endEarly()} disabled={busy}>
        End the round now
      </Button>
    </section>
  );
}
