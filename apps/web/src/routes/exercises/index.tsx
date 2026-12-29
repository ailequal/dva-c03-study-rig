import { Link, createFileRoute } from "@tanstack/react-router";
import { Bug, Link2, ListOrdered, Timer } from "lucide-react";
import type { ReactNode } from "react";

import { PageTitle } from "@/components/page-title";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { listBugs } from "@/server/functions/bugs";
import { listMatchingSets } from "@/server/functions/matching";
import { listPuzzles } from "@/server/functions/puzzles";
import { getRoundsOverview } from "@/server/functions/rounds";
import { pageTitle, useKit } from "@/lib/kit";

export const Route = createFileRoute("/exercises/")({
  head: (context) => pageTitle(context, "Exercises"),
  loader: async () => {
    const [puzzles, bugs, matching, rounds] = await Promise.all([
      listPuzzles(),
      listBugs(),
      listMatchingSets(),
      getRoundsOverview(),
    ]);
    return {
      puzzles: { solved: puzzles.filter((entry) => entry.solved).length, total: puzzles.length },
      bugs: { solved: bugs.filter((entry) => entry.solved).length, total: bugs.length },
      matching: {
        solved: matching.filter((entry) => entry.solved).length,
        total: matching.length,
      },
      rounds: { seen: rounds.total - rounds.fresh, missed: rounds.missed, total: rounds.total },
    };
  },
  component: Exercises,
});

interface ExerciseCard {
  readonly id: string;
  readonly title: string;
  readonly icon: ReactNode;
  readonly trains: string;
  readonly how: string;
  readonly minutes: string;
  readonly to: "/puzzles" | "/bugs" | "/matching" | "/rounds";
  /** The text of the button. */
  readonly action: string;
  /** What the progress bar shows, and how many exercises there are. */
  readonly progress: { readonly done: number; readonly total: number; readonly label: string };
}

function Exercises() {
  const { puzzles, bugs, matching, rounds } = Route.useLoaderData();
  const kit = useKit();
  const all: ReadonlyArray<ExerciseCard & { readonly on: boolean }> = [
    {
      on: kit.exercises.ordering,
      id: "puzzles",
      title: "Ordering puzzles",
      icon: <ListOrdered className="size-5" aria-hidden="true" />,
      trains: "Sequences: the steps of a process, in the order in which they happen.",
      how: "Drag the steps into order, or move them with the keyboard. Check as often as you like; the solution opens after three checks.",
      minutes: "about 3 minutes each",
      to: "/puzzles",
      action: "Open Ordering puzzles",
      progress: { done: puzzles.solved, total: puzzles.total, label: "solved" },
    },
    {
      on: kit.exercises.findTheBug,
      id: "bugs",
      title: "Find the bug",
      icon: <Bug className="size-5" aria-hidden="true" />,
      trains: "Reading closely: a short snippet in which one line is wrong.",
      how: "Exactly one line is wrong. Pick it in two tries, then read the corrected line and why.",
      minutes: "about 2 minutes each",
      to: "/bugs",
      action: "Open Find the bug",
      progress: { done: bugs.solved, total: bugs.total, label: "solved" },
    },
    {
      on: kit.exercises.matching,
      id: "matching",
      title: "Matching pairs",
      icon: <Link2 className="size-5" aria-hidden="true" />,
      trains:
        "The details that separate similar options: each item and the one thing that belongs to it.",
      how: "Pick an item in one list, then its match in the other. Check marks the wrong pairs; the solution opens after three checks.",
      minutes: "about 2 minutes each",
      to: "/matching",
      action: "Open Matching pairs",
      progress: { done: matching.solved, total: matching.total, label: "solved" },
    },
    {
      on: kit.exercises.quickPick,
      id: "rounds",
      title: kit.quickPickTitle,
      icon: <Timer className="size-5" aria-hidden="true" />,
      trains:
        "Telling similar options apart quickly: a one-line requirement and three or four options that are often confused.",
      how: `Rounds of up to 10 items, 15 seconds each, or untimed. The next round starts with the items you never answered, then the ones you missed. Practice only: rounds do not change mastery.${rounds.missed === 0 ? "" : ` ${rounds.missed} missed last time.`}`,
      minutes: "about 3 minutes a round",
      to: "/rounds",
      action: "Start a round",
      progress: { done: rounds.seen, total: rounds.total, label: "answered" },
    },
  ];
  const cards = all.filter((card) => card.on);

  return (
    <section className="space-y-6">
      <PageTitle
        title="Exercises"
        description="Short exercises that each train one kind of exam question. A solved ordering puzzle, Find the bug snippet, or matching set counts toward the mastery of its tile on the home page, next to the learned questions."
      />
      <div className="grid gap-4 md:grid-cols-2">
        {cards.map((card) => (
          <Card key={card.id} data-testid={`exercise-${card.id}`} className="flex flex-col">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                {card.icon}
                {card.title}
              </CardTitle>
              <CardDescription>{card.trains}</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-1 flex-col gap-3">
              <p className="text-sm">{card.how}</p>
              <p className="text-xs text-muted-foreground">
                {card.progress.total} {card.progress.total === 1 ? "item" : "items"}, {card.minutes}
                . {card.progress.done} of {card.progress.total} {card.progress.label}.
              </p>
              <Progress
                value={
                  card.progress.total === 0 ? 0 : (card.progress.done / card.progress.total) * 100
                }
                aria-label={`${card.title} solved`}
              />
              <Button asChild size="sm" className="mt-auto self-start">
                <Link to={card.to}>{card.action}</Link>
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>
    </section>
  );
}
