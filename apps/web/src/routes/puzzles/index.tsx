import { Link, createFileRoute } from "@tanstack/react-router";
import { Check, Eye } from "lucide-react";

import { PageTitle } from "@/components/page-title";
import { Card, CardContent } from "@/components/ui/card";
import { listPuzzles } from "@/server/functions/puzzles";
import { pageTitle, useKit } from "@/lib/kit";

export const Route = createFileRoute("/puzzles/")({
  head: (context) => pageTitle(context, "Ordering puzzles"),
  loader: () => listPuzzles(),
  component: PuzzleList,
});

function PuzzleList() {
  const kit = useKit();
  const puzzles = Route.useLoaderData();
  const solved = puzzles.filter((puzzle) => puzzle.solved).length;
  const first = puzzles.find((puzzle) => !puzzle.solved && !puzzle.revealed) ?? puzzles[0];

  return (
    <section className="space-y-6">
      <PageTitle
        title="Ordering puzzles"
        description={`Put the steps of a process in the right order. ${solved} of ${puzzles.length} solved. A solved puzzle counts toward the mastery of its tile on the home page.`}
        actions={
          first === undefined ? undefined : (
            <Link
              to="/puzzles/$puzzleId"
              params={{ puzzleId: first.id }}
              className="text-sm font-medium underline underline-offset-4"
            >
              Start with {first.id}
            </Link>
          )
        }
      />
      {puzzles.length === 0 ? (
        <p className="text-sm text-muted-foreground">No puzzle file found.</p>
      ) : (
        <Card>
          <CardContent>
            <ul className="divide-y">
              {puzzles.map((puzzle) => (
                <li
                  key={puzzle.id}
                  className="relative -mx-2 flex items-start gap-3 rounded-md px-2 py-2 text-sm hover:bg-muted/60"
                  data-testid={`puzzle-${puzzle.id}`}
                >
                  <span className="w-4 shrink-0 pt-0.5">
                    {puzzle.solved ? (
                      <Check className="size-4 text-green-600" aria-label="Solved" />
                    ) : puzzle.revealed ? (
                      <Eye className="size-4 text-muted-foreground" aria-label="Solution shown" />
                    ) : null}
                  </span>
                  <div className="flex flex-1 flex-wrap items-center gap-x-4 gap-y-1">
                    <Link
                      to="/puzzles/$puzzleId"
                      params={{ puzzleId: puzzle.id }}
                      className="font-medium underline-offset-4 after:absolute after:inset-0 hover:underline"
                    >
                      {puzzle.id}
                    </Link>
                    <span className="min-w-64 flex-1">{puzzle.title}</span>
                    <span className="text-muted-foreground">
                      {kit.group.label} {puzzle.groupId}, {puzzle.steps} steps
                    </span>
                    <span className="w-32 text-muted-foreground">
                      {puzzle.solved
                        ? "Solved"
                        : puzzle.revealed
                          ? "Solution shown"
                          : puzzle.checks === 0
                            ? "Not tried"
                            : `${puzzle.checks} ${puzzle.checks === 1 ? "check" : "checks"}`}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
    </section>
  );
}
