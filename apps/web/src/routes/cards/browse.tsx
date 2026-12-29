import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";

import { CardBack, CardFront, CardMeta } from "@/components/cards/card-faces";
import { PageTitle } from "@/components/page-title";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { browseCards } from "@/server/functions/cards";
import { pageTitle } from "@/lib/kit";

const TYPES = ["trap", "fact", "comparison"] as const;
const STATES = ["new", "learning", "learned"] as const;
type CardTypeId = (typeof TYPES)[number];
type StateId = (typeof STATES)[number];

const STATE_LABELS: Record<StateId, string> = {
  new: "New",
  learning: "Learning",
  learned: "Learned",
};

interface BrowseSearch {
  readonly topic?: string | undefined;
  readonly type?: CardTypeId | undefined;
  readonly state?: StateId | undefined;
  readonly page?: number | undefined;
}

const pick = <T extends string>(choices: ReadonlyArray<T>, value: unknown): T | undefined =>
  choices.find((choice) => choice === value);

export const Route = createFileRoute("/cards/browse")({
  // Every key is returned, also when it is undefined: the router merges the
  // result over the raw search, so an omitted key would keep an invalid value.
  validateSearch: (search: Record<string, unknown>): BrowseSearch => {
    const page = Number(search.page);
    return {
      topic:
        typeof search.topic === "string" && /^[a-z0-9-]+\/[a-z0-9-]+$/.test(search.topic)
          ? search.topic
          : undefined,
      type: pick(TYPES, search.type),
      state: pick(STATES, search.state),
      page: Number.isInteger(page) && page > 1 ? page : undefined,
    };
  },
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) =>
    browseCards({
      data: {
        topic: deps.topic ?? null,
        type: deps.type ?? null,
        state: deps.state ?? null,
        page: deps.page ?? 1,
      },
    }),
  // After the loader: the types of the search and the loader are inferred in this order.
  head: (context) => pageTitle(context, "Deck"),
  component: BrowsePage,
});

const selectClass =
  "h-9 max-w-full rounded-md border border-input bg-background px-2 text-sm focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none";

function BrowsePage() {
  const result = Route.useLoaderData();
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/cards/browse" });
  const update = (change: Partial<BrowseSearch>) =>
    void navigate({ search: (previous) => ({ ...previous, page: undefined, ...change }) });
  const pages = Math.max(1, Math.ceil(result.total / result.pageSize));
  const all = result.counts.new + result.counts.learning + result.counts.learned;

  return (
    <section className="space-y-6">
      <PageTitle
        title="Deck"
        description="Every flashcard, generated from the theory files. Open a card to see its answer."
        actions={
          <Button asChild variant="outline">
            <Link to="/cards">Today's cards</Link>
          </Button>
        }
      />

      <div className="flex flex-wrap items-end gap-4">
        <div className="max-w-full min-w-0 space-y-1.5">
          <Label htmlFor="topic">Topic</Label>
          <select
            id="topic"
            className={selectClass}
            value={search.topic ?? ""}
            onChange={(event) => update({ topic: event.target.value || undefined })}
          >
            <option value="">All topics</option>
            {result.topics.map((topic) => (
              <option key={topic.key} value={topic.key}>
                {topic.title}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="type">Card type</Label>
          <select
            id="type"
            className={selectClass}
            value={search.type ?? ""}
            onChange={(event) => update({ type: pick(TYPES, event.target.value) })}
          >
            <option value="">All types</option>
            {result.types.map((type) => (
              <option key={type.id} value={type.id}>
                {type.label}
              </option>
            ))}
          </select>
        </div>
        <nav aria-label="State" className="flex flex-wrap gap-1">
          {([undefined, ...STATES] as const).map((state) => {
            const count = state === undefined ? all : result.counts[state];
            const active = search.state === state;
            return (
              <Button
                key={state ?? "all"}
                size="sm"
                variant={active ? "default" : "outline"}
                aria-pressed={active}
                onClick={() => update({ state })}
              >
                {state === undefined ? "All" : STATE_LABELS[state]} ({count})
              </Button>
            );
          })}
        </nav>
      </div>

      <p className="text-sm text-muted-foreground" data-testid="browse-total">
        {result.total} {result.total === 1 ? "card" : "cards"}
        {pages > 1 ? `, page ${result.page} of ${pages}` : ""}
      </p>

      <ul className="space-y-3">
        {result.cards.map((card) => (
          <li key={card.id}>
            <Card className="py-4">
              <CardContent>
                <details className="group space-y-3">
                  <summary className="flex cursor-pointer list-none flex-col gap-2 [&::-webkit-details-marker]:hidden">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <CardMeta card={card} />
                      <span className="flex items-center gap-2 text-xs text-muted-foreground">
                        <Badge
                          variant="outline"
                          className={cn(
                            card.state === "learned" &&
                              "border-green-600 text-green-700 dark:text-green-400",
                          )}
                        >
                          {STATE_LABELS[card.state]}
                        </Badge>
                        {card.dueOn === null ? null : `due ${card.dueOn}`}
                      </span>
                    </div>
                    <CardFront card={card} />
                    <span className="text-xs text-muted-foreground group-open:hidden">
                      Show the answer
                    </span>
                  </summary>
                  <hr />
                  <CardBack card={card} />
                </details>
              </CardContent>
            </Card>
          </li>
        ))}
      </ul>

      {pages > 1 ? (
        <div className="flex items-center justify-between">
          <Button
            variant="outline"
            disabled={result.page <= 1}
            onClick={() =>
              void navigate({ search: (previous) => ({ ...previous, page: result.page - 1 }) })
            }
          >
            Previous
          </Button>
          <span className="text-sm text-muted-foreground">
            Page {result.page} of {pages}
          </span>
          <Button
            variant="outline"
            disabled={result.page >= pages}
            onClick={() =>
              void navigate({ search: (previous) => ({ ...previous, page: result.page + 1 }) })
            }
          >
            Next
          </Button>
        </div>
      ) : null}
    </section>
  );
}
