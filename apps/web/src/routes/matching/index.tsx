import { Link, createFileRoute } from "@tanstack/react-router";
import { Check, Eye } from "lucide-react";

import { PageTitle } from "@/components/page-title";
import { Card, CardContent } from "@/components/ui/card";
import { listMatchingSets } from "@/server/functions/matching";
import { pageTitle, useKit } from "@/lib/kit";

export const Route = createFileRoute("/matching/")({
  head: (context) => pageTitle(context, "Matching pairs"),
  loader: () => listMatchingSets(),
  component: MatchingList,
});

function MatchingList() {
  const kit = useKit();
  const sets = Route.useLoaderData();
  const solved = sets.filter((set) => set.solved).length;
  const first = sets.find((set) => !set.solved && !set.revealed) ?? sets[0];

  return (
    <section className="space-y-6">
      <PageTitle
        title="Matching pairs"
        description={`Connect each item on the left to its match on the right. It trains the details that sets of similar options turn on. ${solved} of ${sets.length} solved.`}
        actions={
          first === undefined ? undefined : (
            <Link
              to="/matching/$setId"
              params={{ setId: first.id }}
              className="text-sm font-medium underline underline-offset-4"
            >
              Start with {first.id}
            </Link>
          )
        }
      />
      {sets.length === 0 ? (
        <p className="text-sm text-muted-foreground">No matching file found.</p>
      ) : (
        <Card>
          <CardContent>
            <ul className="divide-y">
              {sets.map((set) => (
                <li
                  key={set.id}
                  className="relative -mx-2 flex items-start gap-3 rounded-md px-2 py-2 text-sm hover:bg-muted/60"
                  data-testid={`matching-${set.id}`}
                >
                  <span className="w-4 shrink-0 pt-0.5">
                    {set.solved ? (
                      <Check className="size-4 text-green-600" aria-label="Solved" />
                    ) : set.revealed ? (
                      <Eye className="size-4 text-muted-foreground" aria-label="Solution shown" />
                    ) : null}
                  </span>
                  <div className="flex flex-1 flex-wrap items-center gap-x-4 gap-y-1">
                    <Link
                      to="/matching/$setId"
                      params={{ setId: set.id }}
                      className="font-medium underline-offset-4 after:absolute after:inset-0 hover:underline"
                    >
                      {set.id}
                    </Link>
                    <span className="min-w-64 flex-1">{set.title}</span>
                    <span className="text-muted-foreground">
                      {kit.group.label} {set.groupId}, {set.pairs} pairs
                    </span>
                    <span className="w-32 text-muted-foreground">
                      {set.solved
                        ? "Solved"
                        : set.revealed
                          ? "Solution shown"
                          : set.checks === 0
                            ? "Not tried"
                            : `${set.checks} ${set.checks === 1 ? "check" : "checks"}`}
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
