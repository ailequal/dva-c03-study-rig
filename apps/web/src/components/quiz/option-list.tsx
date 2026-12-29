import { Check, X } from "lucide-react";

import { HtmlContent } from "@/components/html-content";
import { cn } from "@/lib/utils";

export interface OptionItem {
  readonly letter: string;
  readonly html: string;
}

/**
 * The options of a question. Before feedback they toggle; after feedback the
 * correct options are marked green and wrong selections red.
 */
export function OptionList({
  options,
  selected,
  onToggle,
  answer,
  disabled,
}: Readonly<{
  options: ReadonlyArray<OptionItem>;
  selected: ReadonlyArray<string>;
  onToggle: (letter: string) => void;
  /** The correct letters, once the learner may see them. */
  answer: ReadonlyArray<string> | null;
  disabled: boolean;
}>) {
  return (
    <ul className="space-y-2" aria-label="Options">
      {options.map((option, index) => {
        const isSelected = selected.includes(option.letter);
        const isAnswer = answer?.includes(option.letter) === true;
        // After an answer, say which options were chosen: a correct option the
        // learner did not choose must not look like one they chose.
        const showChoice = answer !== null && selected.length > 0;
        const choice = !showChoice
          ? null
          : isSelected
            ? "Your choice"
            : isAnswer
              ? "Not chosen"
              : null;
        return (
          <li key={option.letter}>
            <button
              type="button"
              data-testid={`option-${option.letter}`}
              data-option={option.letter}
              aria-pressed={isSelected}
              disabled={disabled}
              onClick={() => onToggle(option.letter)}
              className={cn(
                "flex w-full items-start gap-3 rounded-lg border p-3 text-left text-sm transition-colors",
                "focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                "disabled:cursor-default",
                answer === null && !isSelected && "hover:bg-muted",
                answer === null && isSelected && "border-primary bg-muted",
                answer !== null && isAnswer && "border-green-600 bg-green-600/10",
                showChoice && isAnswer && !isSelected && "border-dashed",
                answer !== null &&
                  isSelected &&
                  !isAnswer &&
                  "border-destructive bg-destructive/10",
              )}
            >
              <span
                className={cn(
                  "flex size-6 shrink-0 items-center justify-center rounded-md border text-xs font-medium",
                  isSelected && "border-primary bg-primary text-primary-foreground",
                )}
                aria-hidden="true"
              >
                {option.letter}
              </span>
              <span className="sr-only">
                Option {option.letter}
                {answer !== null && isAnswer ? ", correct" : ""}
                {answer !== null && isSelected && !isAnswer ? ", wrong" : ""}:
              </span>
              <HtmlContent inline html={option.html} className="flex-1 pt-0.5" />
              {choice === null ? null : (
                <span className="mt-0.5 shrink-0 text-xs text-muted-foreground">{choice}</span>
              )}
              {/* An icon as well as the color, so the result does not depend on seeing red and green. */}
              {answer !== null && isAnswer ? (
                <Check className="mt-0.5 size-4 shrink-0 text-green-600" aria-hidden="true" />
              ) : null}
              {answer !== null && isSelected && !isAnswer ? (
                <X className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden="true" />
              ) : null}
              {disabled ? null : <span className="sr-only">Key {index + 1}</span>}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
