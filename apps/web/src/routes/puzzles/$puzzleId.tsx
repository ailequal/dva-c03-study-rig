import { Link, createFileRoute } from "@tanstack/react-router";
import { ArrowDown, ArrowUp, Check, GripVertical, X } from "lucide-react";
import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { DragEvent, KeyboardEvent } from "react";

import { HtmlContent } from "@/components/html-content";
import { Explanation } from "@/components/quiz/explanation";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { errorMessage } from "@/lib/format";
import { requireId } from "@/lib/ids";
import { cn } from "@/lib/utils";
import { checkPuzzle, getPuzzle, listPuzzles, revealPuzzle } from "@/server/functions/puzzles";
import { pageTitle, useKit } from "@/lib/kit";

type PuzzleData = Awaited<ReturnType<typeof getPuzzle>>;
type Solution = NonNullable<PuzzleData["solution"]>;
type Step = PuzzleData["steps"][number];

export const Route = createFileRoute("/puzzles/$puzzleId")({
  loader: async ({ params }) => {
    const puzzleId = requireId("puzzle", params.puzzleId);
    const [puzzle, all] = await Promise.all([getPuzzle({ data: { puzzleId } }), listPuzzles()]);
    const index = all.findIndex((entry) => entry.id === puzzleId);
    return { puzzle, next: all[index + 1]?.id ?? null };
  },
  head: (context) => pageTitle(context, context.params.puzzleId),
  component: PuzzlePage,
});

const move = <A,>(items: ReadonlyArray<A>, from: number, to: number): ReadonlyArray<A> => {
  const next = [...items];
  const [item] = next.splice(from, 1);
  if (item !== undefined) {
    next.splice(to, 0, item);
  }
  return next;
};

function PuzzlePage() {
  const { puzzle, next } = Route.useLoaderData();
  // A new puzzle starts with fresh state: "Next puzzle" keeps this route mounted.
  return <PuzzleExercise key={puzzle.id} puzzle={puzzle} next={next} />;
}

function PuzzleExercise({ puzzle, next }: Readonly<{ puzzle: PuzzleData; next: string | null }>) {
  const kit = useKit();
  const [steps, setSteps] = useState<ReadonlyArray<Step>>(puzzle.steps);
  const [positions, setPositions] = useState<ReadonlyArray<boolean> | null>(null);
  const [checks, setChecks] = useState(puzzle.checks);
  const [canReveal, setCanReveal] = useState(puzzle.canReveal);
  const [solution, setSolution] = useState<Solution | null>(puzzle.solution);
  const [status, setStatus] = useState<"open" | "solved" | "revealed">(
    puzzle.solved ? "solved" : puzzle.revealed ? "revealed" : "open",
  );
  const [announcement, setAnnouncement] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState<number | null>(null);
  const handleRefs = useRef(new Map<string, HTMLButtonElement>());

  const locked = status !== "open";

  const moveStep = (from: number, to: number, focus = true) => {
    if (locked || to < 0 || to >= steps.length || from === to) {
      return;
    }
    const step = steps[from];
    // The reorder is applied at once, so the moved step keeps the keyboard focus
    // before the next key press arrives.
    flushSync(() => {
      setSteps((current) => move(current, from, to));
      setPositions(null);
      setAnnouncement(`Step moved to position ${to + 1} of ${steps.length}.`);
    });
    if (focus && step !== undefined) {
      handleRefs.current.get(step.id)?.focus();
    }
  };

  const onHandleKey = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (event.altKey && event.key === "ArrowUp") {
      event.preventDefault();
      moveStep(index, index - 1);
    } else if (event.altKey && event.key === "ArrowDown") {
      event.preventDefault();
      moveStep(index, index + 1);
    }
  };

  const onDrop = (event: DragEvent<HTMLLIElement>, index: number) => {
    event.preventDefault();
    if (dragging !== null) {
      moveStep(dragging, index, false);
    }
    setDragging(null);
  };

  const check = async () => {
    setBusy(true);
    setError(null);
    try {
      const result = await checkPuzzle({
        data: { puzzleId: puzzle.id, order: steps.map((step) => step.id) },
      });
      setPositions(result.positions);
      setChecks(result.checks);
      setCanReveal(result.canReveal);
      const inPlace = result.positions.filter(Boolean).length;
      if (result.correct) {
        setSolution(result.solution);
        setStatus(status === "revealed" ? "revealed" : "solved");
        setAnnouncement("Correct order.");
      } else {
        setAnnouncement(`${inPlace} of ${steps.length} steps are in place.`);
      }
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setBusy(false);
    }
  };

  const reveal = async () => {
    setBusy(true);
    setError(null);
    try {
      const shown = await revealPuzzle({ data: { puzzleId: puzzle.id } });
      const byId = new Map(steps.map((step) => [step.id, step]));
      setSteps(shown.order.flatMap((id) => byId.get(id) ?? []));
      setSolution(shown);
      setPositions(null);
      setStatus("revealed");
      setAnnouncement("The solution is shown.");
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setBusy(false);
    }
  };

  const inPlace = positions?.filter(Boolean).length ?? 0;

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="text-sm text-muted-foreground">
            <Link to="/puzzles" className="underline underline-offset-4">
              Ordering puzzles
            </Link>{" "}
            · {kit.group.label} {puzzle.groupId}: {puzzle.groupTitle}
          </p>
          <h1 className="text-xl font-semibold tracking-tight">{puzzle.id}</h1>
        </div>
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <span data-testid="puzzle-checks">
            {checks} {checks === 1 ? "check" : "checks"}
          </span>
          {status === "solved" ? <Badge>Solved</Badge> : null}
          {status === "revealed" ? <Badge variant="outline">Solution shown</Badge> : null}
        </div>
      </div>

      <Card>
        <CardHeader>
          <HtmlContent html={puzzle.promptHtml} />
        </CardHeader>
        <CardContent className="space-y-4">
          {locked ? null : (
            <p className="text-sm text-muted-foreground">
              Drag the steps, or use the arrow buttons.{" "}
              <span className="pointer-coarse:hidden">
                With the keyboard, focus the handle of a step and press Alt and the up or down
                arrow.
              </span>
            </p>
          )}
          <ol className="space-y-2" aria-label="Steps">
            {steps.map((step, index) => {
              const mark = positions?.[index];
              return (
                // Native drag and drop for the mouse. The handle and the arrow buttons
                // give the same moves to the keyboard and to screen readers.
                // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
                <li
                  key={step.id}
                  draggable={!locked}
                  data-testid="puzzle-step"
                  data-state={mark === undefined ? "unchecked" : mark ? "in-place" : "misplaced"}
                  onDragStart={(event) => {
                    event.dataTransfer.effectAllowed = "move";
                    event.dataTransfer.setData("text/plain", step.id);
                    setDragging(index);
                  }}
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={(event) => onDrop(event, index)}
                  onDragEnd={() => setDragging(null)}
                  className={cn(
                    "flex items-center gap-3 rounded-lg border bg-card p-2 text-sm",
                    dragging === index && "opacity-50",
                    mark === true && "border-green-600 bg-green-600/10",
                    mark === false && "border-destructive bg-destructive/10",
                  )}
                >
                  {locked ? (
                    <span className="w-5 text-right text-muted-foreground tabular-nums">
                      {index + 1}
                    </span>
                  ) : (
                    <button
                      type="button"
                      ref={(element) => {
                        if (element === null) {
                          handleRefs.current.delete(step.id);
                        } else {
                          handleRefs.current.set(step.id, element);
                        }
                      }}
                      aria-label={`Step at position ${index + 1}. Press Alt and an arrow key to move it.`}
                      aria-describedby={`step-${step.id}`}
                      onKeyDown={(event) => onHandleKey(event, index)}
                      className="cursor-grab rounded text-muted-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                    >
                      <GripVertical className="size-4" aria-hidden="true" />
                    </button>
                  )}
                  <span id={`step-${step.id}`} className="flex-1" data-testid="step-text">
                    <HtmlContent inline html={step.html} />
                  </span>
                  {mark === true ? (
                    <Check className="size-4 text-green-600" aria-label="In place" />
                  ) : null}
                  {mark === false ? (
                    <X className="size-4 text-destructive" aria-label="Misplaced" />
                  ) : null}
                  {locked ? null : (
                    <span className="flex gap-1">
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Move position ${index + 1} up`}
                        disabled={index === 0}
                        onClick={() => moveStep(index, index - 1, false)}
                      >
                        <ArrowUp className="size-4" aria-hidden="true" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Move position ${index + 1} down`}
                        disabled={index === steps.length - 1}
                        onClick={() => moveStep(index, index + 1)}
                      >
                        <ArrowDown className="size-4" aria-hidden="true" />
                      </Button>
                    </span>
                  )}
                </li>
              );
            })}
          </ol>
          <p className="sr-only" aria-live="polite">
            {announcement}
          </p>
          {positions !== null && inPlace < steps.length ? (
            <p className="text-sm" data-testid="puzzle-feedback">
              {inPlace} of {steps.length} steps are in place. Move the marked steps and check again.
            </p>
          ) : null}
          {error === null ? null : (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          {locked ? null : (
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => void check()} disabled={busy}>
                Check
              </Button>
              {canReveal ? (
                <Button variant="outline" onClick={() => void reveal()} disabled={busy}>
                  Show solution
                </Button>
              ) : null}
            </div>
          )}
        </CardContent>
      </Card>

      {solution === null ? null : (
        <Card>
          <CardContent className="space-y-4">
            <Alert
              className={
                status === "solved"
                  ? "border-green-600 text-green-700 dark:text-green-400"
                  : undefined
              }
            >
              <AlertTitle data-testid="puzzle-result">
                {status === "solved" ? "Solved" : "Solution"}
              </AlertTitle>
              <AlertDescription>
                {status === "solved"
                  ? "Every step is in place. The puzzle counts toward the mastery of its tile."
                  : "The steps above are in the correct order. A puzzle counts as solved only when the order was found before the solution was shown."}
              </AlertDescription>
            </Alert>
            <Explanation
              data={{
                explanationHtml: solution.explanationHtml,
                noteHtml: null,
                topic: solution.topic,
                reference: solution.reference,
              }}
            />
            <div className="flex flex-wrap gap-2">
              {next === null ? null : (
                <Button asChild>
                  <Link to="/puzzles/$puzzleId" params={{ puzzleId: next }}>
                    Next puzzle
                  </Link>
                </Button>
              )}
              <Button asChild variant="outline">
                <Link to="/puzzles">All puzzles</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </section>
  );
}
