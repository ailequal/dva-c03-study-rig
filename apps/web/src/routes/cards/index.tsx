import { Link, createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";

import { CardBack, CardFront, CardMeta } from "@/components/cards/card-faces";
import { PageTitle } from "@/components/page-title";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { errorMessage } from "@/lib/format";
import { useRefreshShell } from "@/lib/shell";
import { getTodayCards, reviewCard } from "@/server/functions/cards";
import { pageTitle } from "@/lib/kit";

type Today = Awaited<ReturnType<typeof getTodayCards>>;
type QueueCard = Today["queue"][number];

export const Route = createFileRoute("/cards/")({
  head: (context) => pageTitle(context, "Today's cards"),
  loader: () => getTodayCards(),
  component: CardsPage,
});

/** A queue entry. A repeat is a card shown once more at the end because it was not known. */
interface Entry {
  readonly card: QueueCard;
  readonly repeat: boolean;
}

const isTyping = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement &&
  (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));

const plural = (count: number, word: string): string =>
  `${count} ${count === 1 ? word : `${word}s`}`;

function CardsPage() {
  const today = Route.useLoaderData();
  const [entries, setEntries] = useState<ReadonlyArray<Entry>>(() =>
    today.queue.map((card) => ({ card, repeat: false })),
  );
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [reviewed, setReviewed] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // A ref, not state: two quick key presses must not both save a review.
  const saving = useRef(false);
  const refreshShell = useRefreshShell();

  const entry = entries[index];

  const answer = useCallback(
    async (knew: boolean) => {
      if (entry === undefined || !revealed || saving.current) {
        return;
      }
      saving.current = true;
      setBusy(true);
      setError(null);
      try {
        // A repeat is practice only: the review of today is already saved.
        if (!entry.repeat) {
          await reviewCard({ data: { cardId: entry.card.id, knew } });
          setReviewed((count) => count + 1);
          refreshShell();
        }
        if (!knew && !entry.repeat) {
          setEntries((previous) => [...previous, { card: entry.card, repeat: true }]);
        }
        setIndex((current) => current + 1);
        setRevealed(false);
      } catch (reason) {
        setError(errorMessage(reason));
      } finally {
        saving.current = false;
        setBusy(false);
      }
    },
    [entry, refreshShell, revealed],
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey || isTyping(event.target)) {
        return;
      }
      if (!revealed && (event.key === " " || event.key === "Enter")) {
        if (
          event.target instanceof HTMLButtonElement ||
          event.target instanceof HTMLAnchorElement
        ) {
          return;
        }
        event.preventDefault();
        setRevealed(true);
      } else if (revealed && event.key === "1") {
        void answer(false);
      } else if (revealed && event.key === "2") {
        void answer(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [answer, revealed]);

  const waiting = today.dueTotal - today.dueCount;

  return (
    <section className="space-y-6">
      <PageTitle
        title="Today's cards"
        description={`${plural(today.dueCount, "due card")} and ${plural(today.newCount, "new card")} today. Cards come from the exam traps, the facts and numbers, and the comparison tables of the theory files. Review them every day, here or through Study now on the home page.`}
        actions={
          <Button asChild variant="outline">
            <Link to="/cards/browse" search={{}}>
              Browse all cards
            </Link>
          </Button>
        }
      />

      {waiting > 0 ? (
        <Alert>
          <AlertDescription>
            {plural(waiting, "more due card")} {waiting === 1 ? "is" : "are"} beyond today's limit
            (a setting) and stay due for the next days.
          </AlertDescription>
        </Alert>
      ) : null}

      {entry === undefined ? (
        <Card>
          <CardContent className="space-y-4" data-testid="cards-done">
            <p className="text-lg font-medium">
              {today.reviewedToday + reviewed === 0 ? "No cards for today." : "Done for today."}
            </p>
            <p className="text-sm text-muted-foreground">
              {today.reviewedToday + reviewed === 0
                ? `${plural(today.unseen, "card")} not seen yet. The new card limit is in the settings.`
                : `You reviewed ${plural(today.reviewedToday + reviewed, "card")} today. Come back tomorrow for the next ones.`}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button asChild variant="outline">
                <Link to="/quiz" search={{}}>
                  Start a quiz
                </Link>
              </Button>
              <Button asChild variant="ghost">
                <Link to="/settings">Settings</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="space-y-1">
            <Progress value={(index / entries.length) * 100} aria-label="Cards done" />
            <p className="text-right text-xs text-muted-foreground" data-testid="card-position">
              Card {index + 1} of {entries.length}
            </p>
          </div>
          <Card>
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
              <CardMeta card={entry.card} />
              <div className="flex gap-2">
                {entry.repeat ? <Badge variant="outline">Once more</Badge> : null}
                {entry.card.state === "new" && !entry.repeat ? <Badge>New</Badge> : null}
              </div>
            </CardHeader>
            <CardContent className="space-y-6">
              <CardFront card={entry.card} />
              {revealed ? (
                <>
                  <hr />
                  <CardBack card={entry.card} />
                </>
              ) : null}
              {error === null ? null : (
                <Alert variant="destructive">
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              )}
              <div className="flex flex-wrap gap-2">
                {revealed ? (
                  <>
                    <Button
                      variant="outline"
                      onClick={() => void answer(false)}
                      disabled={busy}
                      title="Key 1"
                    >
                      Did not know it
                    </Button>
                    <Button onClick={() => void answer(true)} disabled={busy} title="Key 2">
                      Knew it
                    </Button>
                  </>
                ) : (
                  <Button onClick={() => setRevealed(true)} title="Space or Enter">
                    Show answer
                  </Button>
                )}
              </div>
              <p className="text-xs text-muted-foreground pointer-coarse:hidden">
                Keys: Space or Enter shows the answer, 1 means did not know it, 2 means knew it.
              </p>
            </CardContent>
          </Card>
        </>
      )}
    </section>
  );
}
