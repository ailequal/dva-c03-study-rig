import { Link, createFileRoute } from "@tanstack/react-router";
import { Check } from "lucide-react";

import { PageTitle } from "@/components/page-title";
import { StartRecapButton } from "@/components/recaps/start-recap-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { formatDay, useTimeZone } from "@/lib/dates";
import { getRecapChooser } from "@/server/functions/recaps";
import { lower, pageTitle, useKit } from "@/lib/kit";

const plural = (count: number, word: string): string =>
  `${count} ${count === 1 ? word : `${word}s`}`;

export const Route = createFileRoute("/recaps/")({
  head: (context) => pageTitle(context, "Recaps and study paths"),
  loader: () => getRecapChooser(),
  component: RecapChooser,
});

function RecapChooser() {
  const timeZone = useTimeZone();
  const chooser = Route.useLoaderData();
  const kit = useKit();

  return (
    <section className="space-y-8">
      <PageTitle
        title="Recaps and study paths"
        description={`A recap is a short mix for one topic or one ${lower(kit.group.label)}: 4 exam trap cards, 3 fact cards, and 5 questions. Use one right after reading a theory page, or follow a study path that picks the next topic for you. Its answers count like any other.`}
      />

      <div className="space-y-3">
        <h2 className="text-lg font-semibold tracking-tight">Study paths</h2>
        <div className="grid gap-4 md:grid-cols-2">
          {chooser.paths.map((studyPath) => (
            <Card key={studyPath.id}>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Link
                    to="/paths/$pathId"
                    params={{ pathId: studyPath.id }}
                    className="underline-offset-4 hover:underline"
                  >
                    {studyPath.title}
                  </Link>
                  {studyPath.active ? <Badge>Active</Badge> : null}
                </CardTitle>
                <CardDescription>{studyPath.description}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <Progress
                  value={studyPath.total === 0 ? 0 : (studyPath.done / studyPath.total) * 100}
                  aria-label={`${studyPath.title} progress`}
                />
                <p className="text-sm text-muted-foreground">
                  {studyPath.done} of {studyPath.total} topics done
                  {studyPath.next === null ? "." : `. Next: ${studyPath.next.title}.`}
                </p>
                <Button asChild size="sm" variant={studyPath.active ? "default" : "outline"}>
                  <Link to="/paths/$pathId" params={{ pathId: studyPath.id }}>
                    {studyPath.active ? "Continue the path" : "Open the path"}
                  </Link>
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
        <p className="text-sm text-muted-foreground">
          A topic is done on a path after a recap with at least 3 correct answers, or all of them
          when the topic has fewer questions, or every card known when it has none.
        </p>
      </div>

      <div className="space-y-3">
        <h2 className="text-lg font-semibold tracking-tight">Topics</h2>
        {chooser.categories.map((category) => (
          <Card key={category.id}>
            <CardHeader>
              <CardTitle>{category.title}</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="divide-y">
                {chooser.topics
                  .filter((topic) => topic.category === category.id)
                  .map((topic) => (
                    <li
                      key={topic.key}
                      className="flex items-start gap-3 py-2 text-sm"
                      data-testid={`topic-${topic.key}`}
                    >
                      <span className="w-4 shrink-0 pt-1.5">
                        {topic.done ? (
                          <Check className="size-4 text-green-600" aria-label="Done" />
                        ) : null}
                      </span>

                      <div className="flex flex-1 flex-wrap items-center gap-x-4 gap-y-1">
                        {" "}
                        <Link
                          to="/theory/$category/$topic"
                          params={{
                            category: topic.key.split("/")[0] ?? "",
                            topic: topic.key.split("/")[1] ?? "",
                          }}
                          className="min-w-48 flex-1 font-medium underline underline-offset-4"
                          title="Read the theory page"
                        >
                          {topic.title}
                        </Link>
                        <span className="text-muted-foreground">
                          {plural(topic.questions, "question")}, {plural(topic.cards, "card")}
                        </span>
                        <span className="w-40 text-muted-foreground">
                          Last recap: {formatDay(topic.lastRecappedAt, timeZone)}
                        </span>
                        <StartRecapButton kind="topic" target={topic.key} />
                      </div>
                    </li>
                  ))}
              </ul>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="space-y-3">
        <h2 className="text-lg font-semibold tracking-tight">{kit.group.plural}</h2>
        <Card>
          <CardContent>
            <ul className="divide-y">
              {chooser.groups.map((group) => (
                <li
                  key={group.id}
                  className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2 text-sm"
                >
                  <span className="min-w-48 flex-1">
                    <span className="font-medium">{group.id}</span> {group.title}
                  </span>
                  <span className="text-muted-foreground">
                    {plural(group.questions, "question")}, {plural(group.cards, "card")}
                  </span>
                  <span className="w-40 text-muted-foreground">
                    Last recap: {formatDay(group.lastRecappedAt, timeZone)}
                  </span>
                  <StartRecapButton kind="group" target={group.id} />
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>
    </section>
  );
}
