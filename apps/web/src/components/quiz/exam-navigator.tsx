import { Flag } from "lucide-react";

import { cn } from "@/lib/utils";

/** Every question of an exam as unanswered, answered, or marked for review. */
export function ExamNavigator({
  questionIds,
  current,
  answered,
  marked,
  onSelect,
}: Readonly<{
  questionIds: ReadonlyArray<string>;
  current: number;
  answered: ReadonlySet<string>;
  marked: ReadonlySet<string>;
  onSelect: (index: number) => void;
}>) {
  return (
    <nav aria-label="Questions" className="space-y-3">
      <ol className="grid grid-cols-8 gap-1.5 lg:grid-cols-5">
        {questionIds.map((id, index) => {
          const isAnswered = answered.has(id);
          const isMarked = marked.has(id);
          const state = [
            isAnswered ? "answered" : "unanswered",
            isMarked ? "marked for review" : null,
          ]
            .filter(Boolean)
            .join(", ");
          return (
            <li key={id}>
              <button
                type="button"
                onClick={() => onSelect(index)}
                aria-current={index === current ? "step" : undefined}
                aria-label={`Question ${index + 1}, ${state}`}
                title={state}
                className={cn(
                  "relative flex h-8 w-full items-center justify-center rounded-md border text-xs",
                  isAnswered ? "bg-primary text-primary-foreground" : "hover:bg-muted",
                  index === current && "ring-2 ring-ring",
                )}
              >
                {index + 1}
                {isMarked ? (
                  <Flag
                    className="absolute -top-1 -right-1 size-3 fill-amber-500 text-amber-500"
                    aria-hidden="true"
                  />
                ) : null}
              </button>
            </li>
          );
        })}
      </ol>
      <p className="text-xs text-muted-foreground">
        {answered.size} answered, {questionIds.length - answered.size} unanswered, {marked.size}{" "}
        marked for review.
      </p>
    </nav>
  );
}
