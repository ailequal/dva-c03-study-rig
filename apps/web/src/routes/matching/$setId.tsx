import { Link, createFileRoute } from "@tanstack/react-router";
import { Check, X } from "lucide-react";
import { useState } from "react";

import { HtmlContent } from "@/components/html-content";
import { Explanation } from "@/components/quiz/explanation";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { errorMessage } from "@/lib/format";
import { requireId } from "@/lib/ids";
import { cn } from "@/lib/utils";
import {
  checkMatchingSet,
  getMatchingSet,
  listMatchingSets,
  revealMatchingSet,
} from "@/server/functions/matching";
import { pageTitle, useKit } from "@/lib/kit";

type SetData = Awaited<ReturnType<typeof getMatchingSet>>;
type Solution = NonNullable<SetData["solution"]>;

export const Route = createFileRoute("/matching/$setId")({
  loader: async ({ params }) => {
    const setId = requireId("matching", params.setId);
    const [set, all] = await Promise.all([getMatchingSet({ data: { setId } }), listMatchingSets()]);
    const index = all.findIndex((entry) => entry.id === setId);
    return { set, next: all[index + 1]?.id ?? null };
  },
  head: (context) => pageTitle(context, context.params.setId),
  component: MatchingPage,
});

function MatchingPage() {
  const { set, next } = Route.useLoaderData();
  // A new set starts with fresh state: "Next set" keeps this route mounted.
  return <MatchingExercise key={set.id} set={set} next={next} />;
}

type Side = "left" | "right";

/** The text of an HTML snippet, for screen reader announcements. */
const plain = (html: string): string => html.replace(/<[^>]+>/g, "");

function MatchingExercise({ set, next }: Readonly<{ set: SetData; next: string | null }>) {
  const kit = useKit();
  const solvedPairs =
    set.solution === null
      ? null
      : new Map(set.solution.pairs.map((pair) => [pair.left, pair.right]));
  /** Left item ID to right item ID. */
  const [pairs, setPairs] = useState<ReadonlyMap<string, string>>(solvedPairs ?? new Map());
  const [selected, setSelected] = useState<{ side: Side; id: string } | null>(null);
  const [wrong, setWrong] = useState<ReadonlySet<string> | null>(null);
  const [checks, setChecks] = useState(set.checks);
  const [canReveal, setCanReveal] = useState(set.canReveal);
  const [solution, setSolution] = useState<Solution | null>(set.solution);
  const [status, setStatus] = useState<"open" | "solved" | "revealed">(
    set.solved ? "solved" : set.revealed ? "revealed" : "open",
  );
  const [announcement, setAnnouncement] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const locked = status !== "open";
  const leftOf = new Map([...pairs].map(([left, right]) => [right, left]));
  const number = (leftId: string) => set.left.findIndex((item) => item.id === leftId) + 1;

  const connect = (left: string, right: string) => {
    setPairs((current) => {
      const nextPairs = new Map(current);
      // A right item belongs to one left item at a time.
      for (const [key, value] of nextPairs) {
        if (value === right) {
          nextPairs.delete(key);
        }
      }
      nextPairs.set(left, right);
      return nextPairs;
    });
    setWrong(null);
    setSelected(null);
    const leftItem = set.left.find((item) => item.id === left);
    const rightItem = set.right.find((item) => item.id === right);
    setAnnouncement(`${plain(leftItem?.html ?? "")} paired with ${plain(rightItem?.html ?? "")}.`);
  };

  const pick = (side: Side, id: string) => {
    if (locked) {
      return;
    }
    // Picking a paired item undoes its pair, and picks it again.
    const pairedWith = side === "left" ? pairs.get(id) : leftOf.get(id);
    if (selected === null && pairedWith !== undefined) {
      setPairs((current) => {
        const nextPairs = new Map(current);
        nextPairs.delete(side === "left" ? id : pairedWith);
        return nextPairs;
      });
      setWrong(null);
    }
    if (selected === null || selected.side === side) {
      setSelected(selected?.id === id ? null : { side, id });
      return;
    }
    if (side === "right") {
      connect(selected.id, id);
    } else {
      connect(id, selected.id);
    }
  };

  const check = async () => {
    setBusy(true);
    setError(null);
    try {
      const result = await checkMatchingSet({
        data: { setId: set.id, pairs: [...pairs].map(([left, right]) => ({ left, right })) },
      });
      setChecks(result.checks);
      setCanReveal(result.canReveal);
      setWrong(new Set(result.wrong));
      if (result.correct) {
        setSolution(result.solution);
        setStatus(status === "revealed" ? "revealed" : "solved");
        setAnnouncement("Every pair is right.");
      } else {
        setAnnouncement(
          `${set.left.length - result.wrong.length} of ${set.left.length} pairs are right.`,
        );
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
      const shown = await revealMatchingSet({ data: { setId: set.id } });
      setPairs(new Map(shown.pairs.map((pair) => [pair.left, pair.right])));
      setSolution(shown);
      setWrong(null);
      setStatus("revealed");
      setAnnouncement("The solution is shown.");
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setBusy(false);
    }
  };

  const itemClass = (isSelected: boolean, mark: "right" | "wrong" | null) =>
    cn(
      "flex w-full items-start gap-3 rounded-lg border p-3 text-left text-sm transition-colors",
      !locked && "hover:bg-muted/60",
      "focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
      isSelected && "border-primary bg-primary/10 ring-1 ring-primary",
      mark === "right" && "border-green-600 bg-green-600/10",
      mark === "wrong" && "border-destructive bg-destructive/10",
    );

  const complete = pairs.size === set.left.length;
  const rightCount = wrong === null ? 0 : set.left.length - wrong.size;

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="text-sm text-muted-foreground">
            <Link to="/matching" className="underline underline-offset-4">
              Matching pairs
            </Link>{" "}
            · {kit.group.label} {set.groupId}: {set.groupTitle}
          </p>
          <h1 className="text-xl font-semibold tracking-tight">{set.id}</h1>
        </div>
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <span data-testid="matching-checks">
            {checks} {checks === 1 ? "check" : "checks"}
          </span>
          {status === "solved" ? <Badge>Solved</Badge> : null}
          {status === "revealed" ? <Badge variant="outline">Solution shown</Badge> : null}
        </div>
      </div>

      <Card>
        <CardHeader>
          <HtmlContent html={set.promptHtml} />
        </CardHeader>
        <CardContent className="space-y-4">
          {locked ? null : (
            <p className="text-sm text-muted-foreground">
              Pick an item on one side, then its match on the other. Pick a paired item to undo its
              pair.{" "}
              <span className="pointer-coarse:hidden">
                With the keyboard, Tab moves between items and Enter picks one.
              </span>
            </p>
          )}
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <h2 className="text-sm font-medium">
                <HtmlContent inline html={set.columns[0]} />
              </h2>
              <ol className="space-y-2" aria-label="Left column">
                {set.left.map((item, index) => {
                  const right = pairs.get(item.id);
                  const rightItem = set.right.find((entry) => entry.id === right);
                  const mark =
                    wrong === null || right === undefined
                      ? null
                      : wrong.has(item.id)
                        ? "wrong"
                        : "right";
                  return (
                    <li key={item.id} data-testid="matching-left">
                      <button
                        type="button"
                        disabled={locked}
                        aria-pressed={selected?.side === "left" && selected.id === item.id}
                        onClick={() => pick("left", item.id)}
                        className={itemClass(
                          selected?.side === "left" && selected.id === item.id,
                          mark,
                        )}
                      >
                        <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-muted text-xs tabular-nums">
                          {index + 1}
                        </span>
                        <span className="flex-1 space-y-1">
                          <HtmlContent inline html={item.html} className="block" />
                          {rightItem === undefined ? null : (
                            <span className="block text-xs text-muted-foreground">
                              Matched: <HtmlContent inline html={rightItem.html} />
                            </span>
                          )}
                        </span>
                        {mark === "right" ? (
                          <Check
                            className="size-4 shrink-0 text-green-600"
                            aria-label="Right pair"
                          />
                        ) : null}
                        {mark === "wrong" ? (
                          <X className="size-4 shrink-0 text-destructive" aria-label="Wrong pair" />
                        ) : null}
                      </button>
                    </li>
                  );
                })}
              </ol>
            </div>
            <div className="space-y-2">
              <h2 className="text-sm font-medium">
                <HtmlContent inline html={set.columns[1]} />
              </h2>
              <ul className="space-y-2" aria-label="Right column">
                {set.right.map((item) => {
                  const left = leftOf.get(item.id);
                  return (
                    <li key={item.id} data-testid="matching-right">
                      <button
                        type="button"
                        disabled={locked}
                        aria-pressed={selected?.side === "right" && selected.id === item.id}
                        onClick={() => pick("right", item.id)}
                        className={itemClass(
                          selected?.side === "right" && selected.id === item.id,
                          null,
                        )}
                      >
                        <span
                          className={cn(
                            "flex size-5 shrink-0 items-center justify-center rounded-full text-xs tabular-nums",
                            left === undefined ? "border border-dashed" : "bg-muted",
                          )}
                          aria-label={
                            left === undefined ? "Not paired" : `Paired with ${number(left)}`
                          }
                        >
                          {left === undefined ? "" : number(left)}
                        </span>
                        <HtmlContent inline html={item.html} className="flex-1" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
          <p className="sr-only" aria-live="polite">
            {announcement}
          </p>
          {wrong !== null && wrong.size > 0 ? (
            <p className="text-sm" data-testid="matching-feedback">
              {rightCount} of {set.left.length} pairs are right. Change the marked ones and check
              again.
            </p>
          ) : null}
          {error === null ? null : (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          {locked ? null : (
            <div className="flex flex-wrap items-center gap-2">
              <Button onClick={() => void check()} disabled={busy || !complete}>
                Check
              </Button>
              {canReveal ? (
                <Button variant="outline" onClick={() => void reveal()} disabled={busy}>
                  Show solution
                </Button>
              ) : null}
              {complete ? null : (
                <span className="text-xs text-muted-foreground">
                  {pairs.size} of {set.left.length} paired
                </span>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {solution === null ? null : (
        <Card>
          <CardHeader>
            <CardTitle data-testid="matching-result">
              {status === "solved" ? "Solved" : "Solution"}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <Alert
              className={
                status === "solved"
                  ? "border-green-600 text-green-700 dark:text-green-400"
                  : undefined
              }
            >
              <AlertDescription>
                {status === "solved"
                  ? "Every pair is right. The set counts toward the mastery of its tile."
                  : "The pairs above are right. A set counts as solved only when you find them before the solution is shown."}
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
                  <Link to="/matching/$setId" params={{ setId: next }}>
                    Next set
                  </Link>
                </Button>
              )}
              <Button asChild variant="outline">
                <Link to="/matching">All sets</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </section>
  );
}
