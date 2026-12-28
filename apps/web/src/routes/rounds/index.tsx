import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";

import { PageTitle } from "@/components/page-title";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useTimeZone } from "@/lib/dates";
import { errorMessage, formatDateTime } from "@/lib/format";
import { getRoundsOverview, startRound } from "@/server/functions/rounds";
import { kitOf, pageTitle, useKit } from "@/lib/kit";

export const Route = createFileRoute("/rounds/")({
  head: (context) => pageTitle(context, kitOf(context)?.quickPickTitle ?? "Quick pick"),
  loader: () => getRoundsOverview(),
  component: RoundsSetup,
});

function RoundsSetup() {
  const kit = useKit();
  const overview = Route.useLoaderData();
  const navigate = useNavigate();
  const timeZone = useTimeZone();
  const [timed, setTimed] = useState(true);
  const [onlyMissed, setOnlyMissed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const start = async () => {
    setBusy(true);
    setError(null);
    try {
      const roundId = await startRound({ data: { timed, onlyMissed } });
      await navigate({ to: "/rounds/$roundId", params: { roundId } });
    } catch (reason) {
      setError(errorMessage(reason));
      setBusy(false);
    }
  };

  const size = onlyMissed ? Math.min(overview.missed, overview.roundSize) : overview.roundSize;

  return (
    <section className="space-y-6">
      <PageTitle
        title={kit.quickPickTitle}
        description="A quick round of requirements, each with three or four similar options. Pick the one that fits. It trains telling similar options apart quickly, as the exam asks. Rounds are practice: they do not change the mastery of a tile."
      />
      {overview.total === 0 ? (
        <p className="text-sm text-muted-foreground">
          This certification has no items for the timed rounds.
        </p>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>New round</CardTitle>
            <CardDescription data-testid="rounds-counts">
              {overview.total} items: {overview.fresh} never answered, {overview.missed} missed last
              time. A round takes {overview.roundSize}, never answered ones first.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Label className="flex items-center gap-3 font-normal">
              <Switch checked={timed} onCheckedChange={setTimed} />
              Timer: {overview.secondsPerItem} seconds per item
            </Label>
            <Label className="flex items-center gap-3 font-normal">
              <Switch
                checked={onlyMissed}
                onCheckedChange={setOnlyMissed}
                disabled={overview.missed === 0}
              />
              Only the items I missed last time
              {overview.missed === 0 ? " (none yet)" : ""}
            </Label>
            <p className="text-sm text-muted-foreground">
              {size} {size === 1 ? "item" : "items"}, about{" "}
              {Math.max(1, Math.round((size * (timed ? overview.secondsPerItem : 20)) / 60))}{" "}
              minutes.{" "}
              <span className="pointer-coarse:hidden">Press 1 to 4 to answer, Enter to go on.</span>
            </p>
            {error === null ? null : (
              <Alert variant="destructive">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}
            <Button onClick={() => void start()} disabled={busy || size === 0}>
              Start
            </Button>
          </CardContent>
        </Card>
      )}
      {overview.recent.length === 0 ? null : (
        <Card>
          <CardHeader>
            <CardTitle>Recent rounds</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="divide-y" data-testid="rounds-recent">
              {overview.recent.map((round) => (
                <li
                  key={round.id}
                  className="relative -mx-2 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-md px-2 py-2 text-sm hover:bg-muted/60"
                >
                  <Link
                    to="/rounds/$roundId"
                    params={{ roundId: round.id }}
                    className="font-medium underline-offset-4 after:absolute after:inset-0 hover:underline"
                  >
                    {formatDateTime(round.startedAt, timeZone)}
                  </Link>
                  <span className="flex-1 text-muted-foreground">
                    {round.timed ? "timed" : "untimed"}
                  </span>
                  <span className="tabular-nums">
                    {round.finished
                      ? `${round.correct} of ${round.answered} right`
                      : `${round.answered} of ${round.size} answered, continue`}
                  </span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
    </section>
  );
}
