import { Link, createFileRoute } from "@tanstack/react-router";
import { Check, Eye } from "lucide-react";

import { PageTitle } from "@/components/page-title";
import { Card, CardContent } from "@/components/ui/card";
import { listBugs } from "@/server/functions/bugs";
import { pageTitle, useKit } from "@/lib/kit";

export const Route = createFileRoute("/bugs/")({
  head: (context) => pageTitle(context, "Find the bug"),
  loader: () => listBugs(),
  component: BugList,
});

function BugList() {
  const kit = useKit();
  const bugs = Route.useLoaderData();
  const solved = bugs.filter((bug) => bug.solved).length;
  const first = bugs.find((bug) => !bug.solved && !bug.revealed) ?? bugs[0];

  return (
    <section className="space-y-6">
      <PageTitle
        title="Find the bug"
        description={`A short snippet with exactly one wrong line. Pick the line in two tries, then read the fix. It trains reading closely, as the snippet questions of an exam ask. ${solved} of ${bugs.length} solved.`}
        actions={
          first === undefined ? undefined : (
            <Link
              to="/bugs/$bugId"
              params={{ bugId: first.id }}
              className="text-sm font-medium underline underline-offset-4"
            >
              Start with {first.id}
            </Link>
          )
        }
      />
      {bugs.length === 0 ? (
        <p className="text-sm text-muted-foreground">No find-the-bug file found.</p>
      ) : (
        <Card>
          <CardContent>
            <ul className="divide-y">
              {bugs.map((bug) => (
                <li
                  key={bug.id}
                  className="relative -mx-2 flex items-start gap-3 rounded-md px-2 py-2 text-sm hover:bg-muted/60"
                  data-testid={`bug-${bug.id}`}
                >
                  <span className="w-4 shrink-0 pt-0.5">
                    {bug.solved ? (
                      <Check className="size-4 text-green-600" aria-label="Solved" />
                    ) : bug.revealed ? (
                      <Eye className="size-4 text-muted-foreground" aria-label="Answer shown" />
                    ) : null}
                  </span>
                  <div className="flex flex-1 flex-wrap items-center gap-x-4 gap-y-1">
                    <Link
                      to="/bugs/$bugId"
                      params={{ bugId: bug.id }}
                      className="font-medium underline-offset-4 after:absolute after:inset-0 hover:underline"
                    >
                      {bug.id}
                    </Link>
                    <span className="min-w-64 flex-1">{bug.title}</span>
                    <span className="text-muted-foreground">
                      {kit.group.label} {bug.groupId}, {bug.lines} lines
                    </span>
                    <span className="w-32 text-muted-foreground">
                      {bug.solved
                        ? "Solved"
                        : bug.revealed
                          ? "Answer shown"
                          : bug.checks === 0
                            ? "Not tried"
                            : "1 try left"}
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
