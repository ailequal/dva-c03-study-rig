import { Link, createFileRoute } from "@tanstack/react-router";
import { Check, X } from "lucide-react";
import { useRef, useState } from "react";
import type { KeyboardEvent } from "react";

import { HtmlContent } from "@/components/html-content";
import { Explanation } from "@/components/quiz/explanation";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { errorMessage } from "@/lib/format";
import { requireId } from "@/lib/ids";
import { cn } from "@/lib/utils";
import { checkBug, getBug, listBugs, revealBug } from "@/server/functions/bugs";
import { pageTitle, useKit } from "@/lib/kit";

type BugData = Awaited<ReturnType<typeof getBug>>;
type Solution = NonNullable<BugData["solution"]>;

export const Route = createFileRoute("/bugs/$bugId")({
  loader: async ({ params }) => {
    const bugId = requireId("bug", params.bugId);
    const [bug, all] = await Promise.all([getBug({ data: { bugId } }), listBugs()]);
    const index = all.findIndex((entry) => entry.id === bugId);
    return { bug, next: all[index + 1]?.id ?? null };
  },
  head: (context) => pageTitle(context, context.params.bugId),
  component: BugPage,
});

/** A line without text: it cannot be the defect, so it cannot be picked. */
const isBlank = (html: string): boolean => html.replace(/<[^>]+>/g, "").trim() === "";

function BugPage() {
  const { bug, next } = Route.useLoaderData();
  // A new snippet starts with fresh state: "Next snippet" keeps this route mounted.
  return <BugExercise key={bug.id} bug={bug} next={next} />;
}

function BugExercise({ bug, next }: Readonly<{ bug: BugData; next: string | null }>) {
  const kit = useKit();
  const [selected, setSelected] = useState<number | null>(null);
  const [wrong, setWrong] = useState<ReadonlyArray<number>>([]);
  const [triesLeft, setTriesLeft] = useState(bug.triesLeft);
  const [solution, setSolution] = useState<Solution | null>(bug.solution);
  const [status, setStatus] = useState<"open" | "solved" | "revealed">(
    bug.solved ? "solved" : bug.revealed ? "revealed" : "open",
  );
  const [announcement, setAnnouncement] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const lineRefs = useRef(new Map<number, HTMLButtonElement>());

  const open = status === "open";
  // A line marked wrong is disabled, so the arrow keys pass over it.
  const pickable = bug.lines.flatMap((html, index) =>
    isBlank(html) || wrong.includes(index + 1) ? [] : [index + 1],
  );

  // Arrow keys move between the lines that can be picked; Home and End jump to the ends.
  const onLineKey = (event: KeyboardEvent<HTMLButtonElement>, line: number) => {
    const at = pickable.indexOf(line);
    const target =
      event.key === "ArrowDown"
        ? pickable[at + 1]
        : event.key === "ArrowUp"
          ? pickable[at - 1]
          : event.key === "Home"
            ? pickable[0]
            : event.key === "End"
              ? pickable.at(-1)
              : undefined;
    if (target !== undefined) {
      event.preventDefault();
      lineRefs.current.get(target)?.focus();
    }
  };

  const check = async () => {
    if (selected === null) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await checkBug({ data: { bugId: bug.id, line: selected } });
      setTriesLeft(result.triesLeft);
      if (result.correct) {
        setStatus("solved");
        setSolution(result.solution);
        setAnnouncement(`Right: line ${selected} is the defect.`);
      } else {
        setWrong((current) => [...current, selected]);
        setSelected(null);
        if (result.solution === null) {
          setAnnouncement(`Not line ${selected}. One more try.`);
        } else {
          setStatus("revealed");
          setSolution(result.solution);
          setAnnouncement(`Not line ${selected}. The answer is line ${result.solution.defect}.`);
        }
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
      setSolution(await revealBug({ data: { bugId: bug.id } }));
      setStatus("revealed");
      setAnnouncement("The answer is shown.");
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setBusy(false);
    }
  };

  const defect = solution?.defect ?? null;

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="text-sm text-muted-foreground">
            <Link to="/bugs" className="underline underline-offset-4">
              Find the bug
            </Link>{" "}
            · {kit.group.label} {bug.groupId}: {bug.groupTitle}
          </p>
          <h1 className="text-xl font-semibold tracking-tight">{bug.id}</h1>
        </div>
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          {open ? (
            <span data-testid="bug-tries">
              {triesLeft} {triesLeft === 1 ? "try" : "tries"} left
            </span>
          ) : null}
          {status === "solved" ? <Badge>Solved</Badge> : null}
          {status === "revealed" ? <Badge variant="outline">Answer shown</Badge> : null}
        </div>
      </div>

      <Card>
        <CardHeader>
          <HtmlContent html={bug.promptHtml} />
        </CardHeader>
        <CardContent className="space-y-4">
          {open ? (
            <p className="text-sm text-muted-foreground">
              Exactly one line is wrong. Pick it, then press Check. You have two tries.{" "}
              <span className="pointer-coarse:hidden">
                With the keyboard, the arrow keys move between lines, and Enter picks one.
              </span>
            </p>
          ) : null}
          <ol
            className="shiki overflow-x-auto rounded-lg border py-2 font-mono text-sm"
            aria-label="Code lines"
          >
            {bug.lines.map((html, index) => {
              const line = index + 1;
              const blank = isBlank(html);
              const isWrong = wrong.includes(line);
              const isDefect = defect === line;
              const isSelected = selected === line;
              return (
                <li key={line} data-testid="bug-line" data-line={line}>
                  <button
                    type="button"
                    ref={(element) => {
                      if (element === null) {
                        lineRefs.current.delete(line);
                      } else {
                        lineRefs.current.set(line, element);
                      }
                    }}
                    disabled={!open || blank || isWrong}
                    aria-pressed={open ? isSelected : undefined}
                    aria-label={`Line ${line}${isDefect ? ", the defect" : isWrong ? ", not the defect" : ""}`}
                    onClick={() => {
                      setSelected(line);
                      setAnnouncement(`Line ${line} picked.`);
                    }}
                    onKeyDown={(event) => onLineKey(event, line)}
                    className={cn(
                      "flex w-full items-start gap-2 pr-3 pl-1 text-left whitespace-pre-wrap [overflow-wrap:anywhere] disabled:cursor-default",
                      open && !blank && !isWrong && "cursor-pointer hover:bg-muted/60",
                      "focus-visible:bg-muted focus-visible:outline-none",
                      isSelected && "bg-primary/15 ring-1 ring-primary ring-inset",
                      isWrong && "bg-destructive/10",
                      isDefect && "bg-green-600/15 ring-1 ring-green-600 ring-inset",
                    )}
                  >
                    {/* The mark sits before the code, so it stays in view when a long line scrolls. */}
                    <span className="flex w-4 shrink-0 justify-center pt-0.5">
                      {isWrong ? (
                        <X className="size-4 text-destructive" aria-hidden="true" />
                      ) : isDefect ? (
                        <Check className="size-4 text-green-600" aria-hidden="true" />
                      ) : null}
                    </span>
                    <span className="w-6 shrink-0 text-right text-muted-foreground tabular-nums select-none">
                      {line}
                    </span>
                    {/* A wrapped part of a long line is indented, so it does not read as a line of its own. */}
                    <HtmlContent
                      inline
                      html={html === "" ? " " : html}
                      className="flex-1 pl-[4ch] -indent-[4ch]"
                    />
                  </button>
                </li>
              );
            })}
          </ol>
          <p className="sr-only" aria-live="polite">
            {announcement}
          </p>
          {open && wrong.length > 0 ? (
            <p className="text-sm" data-testid="bug-feedback">
              Line {wrong.at(-1)} is not the defect. Read the scenario again: what would break?
            </p>
          ) : null}
          {error === null ? null : (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          {open ? (
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => void check()} disabled={busy || selected === null}>
                {selected === null ? "Check" : `Check line ${selected}`}
              </Button>
              {selected === null ? (
                <span className="self-center text-xs text-muted-foreground">
                  Pick a line first.
                </span>
              ) : null}
              {wrong.length > 0 || bug.checks > 0 ? (
                <Button variant="outline" onClick={() => void reveal()} disabled={busy}>
                  Show the answer
                </Button>
              ) : null}
            </div>
          ) : null}
        </CardContent>
      </Card>

      {solution === null ? null : (
        <Card>
          <CardHeader>
            <CardTitle data-testid="bug-result">
              {status === "solved" ? "Found it" : `The defect is line ${solution.defect}`}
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
                  ? "It counts toward the mastery of its tile."
                  : "A snippet counts as solved only when you find the line in two tries."}
              </AlertDescription>
            </Alert>
            <div className="space-y-1.5">
              <p className="text-sm font-medium">The corrected line</p>
              <div
                className="shiki rounded-lg border px-3 py-2 font-mono text-sm whitespace-pre-wrap [overflow-wrap:anywhere]"
                data-testid="bug-fix"
              >
                <HtmlContent inline html={solution.fixHtml} />
              </div>
            </div>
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
                  <Link to="/bugs/$bugId" params={{ bugId: next }}>
                    Next snippet
                  </Link>
                </Button>
              )}
              <Button asChild variant="outline">
                <Link to="/bugs">All snippets</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </section>
  );
}
