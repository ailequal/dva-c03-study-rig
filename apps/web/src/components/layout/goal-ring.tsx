import { Link } from "@tanstack/react-router";
import { Flame } from "lucide-react";

import { cn } from "@/lib/utils";

export interface GoalSummary {
  readonly progress: number;
  readonly met: boolean;
  readonly cardsDone: number;
  readonly cardTarget: number;
  readonly questionsDone: number;
  readonly questionTarget: number;
  readonly streak: number;
}

const SIZE = 22;
const STROKE = 3;
const RADIUS = (SIZE - STROKE) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/** The daily goal as a small ring, and the streak next to it. Both link to the stats. */
export function GoalRing({ goal }: Readonly<{ goal: GoalSummary }>) {
  const cards = `${goal.cardsDone} of ${goal.cardTarget} cards`;
  const questions = `${goal.questionsDone} of ${goal.questionTarget} questions`;
  const label = `Daily goal ${goal.met ? "met" : "in progress"}: ${cards}, ${questions}. Streak: ${goal.streak} ${goal.streak === 1 ? "day" : "days"}.`;
  return (
    <Link
      to="/stats"
      hash="streak"
      className="flex items-center gap-2 rounded-md px-2 py-1 text-sm hover:bg-muted"
      title={label}
      data-testid="daily-goal"
    >
      <span className="sr-only">{label}</span>
      <span className="text-xs text-muted-foreground" aria-hidden="true">
        Today
      </span>
      <svg
        width={SIZE}
        height={SIZE}
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        aria-hidden="true"
        className="-rotate-90"
      >
        <circle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={RADIUS}
          fill="none"
          strokeWidth={STROKE}
          className="stroke-muted"
        />
        <circle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={RADIUS}
          fill="none"
          strokeWidth={STROKE}
          strokeLinecap="round"
          strokeDasharray={CIRCUMFERENCE}
          strokeDashoffset={CIRCUMFERENCE * (1 - Math.min(1, Math.max(0, goal.progress)))}
          className={cn(
            goal.met ? "stroke-[var(--chart-learned)]" : "stroke-[var(--chart-accuracy)]",
          )}
        />
      </svg>
      <span className="flex items-center gap-1 text-muted-foreground" aria-hidden="true">
        <Flame className={cn("size-4", goal.streak > 0 && "text-amber-500")} />
        <span className="tabular-nums" data-testid="streak">
          {goal.streak}
        </span>
      </span>
    </Link>
  );
}
