import { Link, createFileRoute, useRouter } from "@tanstack/react-router";
import { Check } from "lucide-react";
import { useState } from "react";

import { PageTitle } from "@/components/page-title";
import { theoryParams } from "@/components/quiz/explanation";
import { StartRecapButton } from "@/components/recaps/start-recap-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { formatDay, useTimeZone } from "@/lib/dates";
import { requireId } from "@/lib/ids";
import { cn } from "@/lib/utils";
import { getPath, setActivePath } from "@/server/functions/recaps";
import { pageTitle } from "@/lib/kit";

export const Route = createFileRoute("/paths/$pathId")({
  loader: ({ params }) => getPath({ data: { pathId: requireId("path", params.pathId) } }),
  head: (context) => pageTitle(context, context.loaderData?.title ?? "Path"),
  component: PathPage,
});

function PathPage() {
  const timeZone = useTimeZone();
  const studyPath = Route.useLoaderData();
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  const toggleActive = async () => {
    setBusy(true);
    try {
      await setActivePath({ data: { pathId: studyPath.active ? null : studyPath.id } });
      await router.invalidate();
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="space-y-6">
      <PageTitle
        title={studyPath.title}
        description={studyPath.description}
        actions={
          <Button
            variant={studyPath.active ? "outline" : "default"}
            onClick={() => void toggleActive()}
            disabled={busy}
          >
            {studyPath.active ? "Stop following this path" : "Follow this path on the home page"}
          </Button>
        }
      />

      <Card>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm" data-testid="path-progress">
              {studyPath.done} of {studyPath.total} topics done
            </p>
            {studyPath.active ? <Badge>Active path</Badge> : null}
          </div>
          <Progress
            value={studyPath.total === 0 ? 0 : (studyPath.done / studyPath.total) * 100}
            aria-label="Path progress"
          />
          {studyPath.next === null ? (
            <p className="text-sm">Every topic of this path is done.</p>
          ) : (
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <span data-testid="path-next">Next: {studyPath.next.title}</span>
              <StartRecapButton kind="topic" target={studyPath.next.key} variant="default">
                Recap the next topic
              </StartRecapButton>
            </div>
          )}
        </CardContent>
      </Card>

      {studyPath.stages.map((stage) => (
        <Card key={stage.title}>
          <CardHeader>
            <CardTitle>{stage.title}</CardTitle>
          </CardHeader>
          <CardContent>
            <ol className="divide-y">
              {stage.topics.map((topic) => (
                <li
                  key={topic.key}
                  className={cn(
                    "flex flex-wrap items-center gap-x-4 gap-y-1 py-2 text-sm",
                    studyPath.next?.key === topic.key && "font-medium",
                  )}
                >
                  <span className="w-4">
                    {topic.done ? (
                      <Check className="size-4 text-green-600" aria-label="Done" />
                    ) : null}
                  </span>
                  <Link
                    to="/theory/$category/$topic"
                    params={theoryParams(topic.key)}
                    className="min-w-48 flex-1 underline-offset-4 hover:underline"
                  >
                    {topic.title}
                  </Link>
                  <span className="w-40 text-muted-foreground">
                    Last recap: {formatDay(topic.lastRecappedAt, timeZone)}
                  </span>
                  <StartRecapButton kind="topic" target={topic.key} />
                </li>
              ))}
            </ol>
          </CardContent>
        </Card>
      ))}
    </section>
  );
}
