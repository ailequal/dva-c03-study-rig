import { Link } from "@tanstack/react-router";

import { HtmlContent } from "@/components/html-content";
import { theoryParams } from "@/components/quiz/explanation";
import { Badge } from "@/components/ui/badge";

export interface CardFacesData {
  readonly typeLabel: string;
  readonly topic: string;
  readonly topicTitle: string;
  readonly frontHtml: string;
  readonly frontDetail: string | null;
  readonly back: ReadonlyArray<{ readonly label: string | null; readonly html: string }>;
  readonly notesHtml: string | null;
  readonly edited: boolean;
}

export function CardMeta({ card }: Readonly<{ card: CardFacesData }>) {
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <Badge variant="secondary">{card.typeLabel}</Badge>
      <Link
        to="/theory/$category/$topic"
        params={theoryParams(card.topic)}
        className="text-muted-foreground underline underline-offset-4"
      >
        {card.topicTitle}
      </Link>
      {card.edited ? (
        <Badge variant="outline" title="The text of this card changed since your last review">
          Edited
        </Badge>
      ) : null}
    </div>
  );
}

export function CardFront({ card }: Readonly<{ card: CardFacesData }>) {
  return (
    <div className="space-y-1">
      <HtmlContent inline html={card.frontHtml} className="block text-lg font-medium" />
      {card.frontDetail === null ? null : (
        <p className="text-sm text-muted-foreground">{card.frontDetail}</p>
      )}
    </div>
  );
}

export function CardBack({ card }: Readonly<{ card: CardFacesData }>) {
  return (
    <div className="space-y-2" data-testid="card-back">
      <dl className="space-y-1.5">
        {card.back.map((line) => (
          <div
            key={`${line.label ?? ""}|${line.html}`}
            className={line.label === null ? undefined : "grid gap-x-3 sm:grid-cols-[10rem_1fr]"}
          >
            {line.label === null ? null : (
              <dt className="text-sm font-medium text-muted-foreground">{line.label}</dt>
            )}
            <dd>
              <HtmlContent inline html={line.html} />
            </dd>
          </div>
        ))}
      </dl>
      {card.notesHtml === null ? null : (
        <p className="text-sm text-muted-foreground">
          <HtmlContent inline html={card.notesHtml} />
        </p>
      )}
    </div>
  );
}
