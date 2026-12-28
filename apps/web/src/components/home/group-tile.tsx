import { Link } from "@tanstack/react-router";
import { TriangleAlert } from "lucide-react";

import { StartRecapButton } from "@/components/recaps/start-recap-button";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { percent } from "@/lib/format";
import { lower, useKit } from "@/lib/kit";
import { cn } from "@/lib/utils";

export interface TileData {
  readonly groupId: string;
  readonly title: string;
  readonly level: "not-started" | "started" | "halfway" | "strong";
  readonly mastery: number;
  readonly learned: number;
  readonly total: number;
  readonly puzzlesSolved: number;
  readonly puzzlesTotal: number;
  readonly accuracy: number | null;
  readonly warning: boolean;
  readonly objectives: ReadonlyArray<{
    readonly id: string;
    readonly text: string;
    readonly isNew: boolean;
    readonly questions: number;
    readonly learned: number;
    readonly accuracy: number | null;
    readonly fewQuestions: boolean;
  }>;
}

const LEVELS = {
  "not-started": { label: "Not started", className: "border-border" },
  started: { label: "Started", className: "border-l-4 border-l-[var(--chart-learning)]" },
  halfway: { label: "Halfway", className: "border-l-4 border-l-[var(--chart-accuracy)]" },
  strong: { label: "Strong", className: "border-l-4 border-l-[var(--chart-learned)]" },
} as const;

/**
 * One tile of the outline: its level, its learned questions, and the items
 * below it when opened. `weight` is shown when the tile is a weighted item of
 * the first level.
 */
export function GroupTile({
  tile,
  weight,
}: Readonly<{ tile: TileData; weight?: string | undefined }>) {
  const kit = useKit();
  const level = LEVELS[tile.level];
  return (
    <Card className={cn("h-full py-4", level.className)} data-testid={`tile-${tile.groupId}`}>
      <CardContent className="flex h-full flex-col gap-3">
        <div className="flex items-start justify-between gap-2">
          {/* Room for three lines, so the bars line up across a row. The content
              stays at the top: when one tile opens its objectives, the others in
              its row grow at the bottom instead of moving their content down. */}
          <p className="text-sm font-medium md:min-h-15">
            <span className="tabular-nums">{tile.groupId}</span> {tile.title}
            {weight === undefined ? null : (
              <span className="font-normal text-muted-foreground"> ({weight})</span>
            )}
          </p>
          {tile.warning ? (
            <TriangleAlert
              className="size-4 shrink-0 text-amber-500"
              aria-label="Accuracy under 60%"
            />
          ) : null}
        </div>
        <div className="space-y-3">
          <Progress
            value={tile.mastery * 100}
            aria-label={`${kit.group.label} ${tile.groupId} mastery`}
          />
          <p className="flex justify-between text-xs text-muted-foreground">
            <span data-testid="tile-level">{level.label}</span>
            <span>
              {tile.learned} of {tile.total} learned
            </span>
          </p>
          {tile.puzzlesTotal === 0 ? null : (
            <p className="text-xs text-muted-foreground">
              {tile.puzzlesSolved} of {tile.puzzlesTotal}{" "}
              {tile.puzzlesTotal === 1 ? "exercise" : "exercises"} solved
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <StartRecapButton kind="group" target={tile.groupId} />
            <Button asChild size="sm" variant="outline">
              <Link to="/quiz" search={{ mode: "practice", group: tile.groupId }}>
                Quiz
              </Link>
            </Button>
          </div>
          {/* A tile of the last level has nothing below it. */}
          {kit.flat ? null : (
            <details className="text-sm">
              <summary className="cursor-pointer text-xs text-muted-foreground">
                {tile.objectives.length}{" "}
                {lower(tile.objectives.length === 1 ? kit.objective.label : kit.objective.plural)}
              </summary>
              <ul className="mt-2 space-y-2">
                {tile.objectives.map((objective) => (
                  <li key={objective.id} className="space-y-0.5">
                    <p>
                      <span className="font-medium tabular-nums">{objective.id}</span>{" "}
                      {objective.isNew ? (
                        <span className="text-xs text-muted-foreground">(new) </span>
                      ) : null}
                      {objective.text}
                    </p>
                    <p className="flex flex-wrap gap-x-3 text-xs text-muted-foreground">
                      <span>
                        {objective.learned} of {objective.questions} learned
                      </span>
                      <span>
                        {objective.accuracy === null
                          ? "no answers yet"
                          : `accuracy ${percent(objective.accuracy)}`}
                      </span>
                      {objective.fewQuestions ? <span>few questions</span> : null}
                      {objective.questions === 0 ? null : (
                        <Link
                          to="/quiz"
                          search={{ mode: "practice", objective: objective.id }}
                          className="underline underline-offset-4"
                        >
                          Practice
                        </Link>
                      )}
                    </p>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
