import { Link, createFileRoute } from "@tanstack/react-router";

import { HtmlContent } from "@/components/html-content";
import { StartRecapButton } from "@/components/recaps/start-recap-button";
import { Button } from "@/components/ui/button";
import { formatStudyDay } from "@/lib/dates";
import { requireId } from "@/lib/ids";
import { getTheory } from "@/server/functions/theory";
import { pageTitle, useKit } from "@/lib/kit";

export const Route = createFileRoute("/theory/$category/$topic")({
  loader: ({ params }) =>
    getTheory({
      data: {
        category: requireId("slug", params.category),
        topic: requireId("slug", params.topic),
      },
    }),
  head: (context) => pageTitle(context, context.loaderData?.title ?? "Theory"),
  component: TheoryPage,
});

/** Links to the sections of the page. */
function Outline({
  sections,
}: Readonly<{ sections: ReadonlyArray<{ readonly id: string; readonly title: string }> }>) {
  return (
    <ul className="space-y-1.5 text-sm">
      {sections.map((section) => (
        <li key={section.id}>
          <a
            href={`#${section.id}`}
            className="text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
          >
            {section.title}
          </a>
        </li>
      ))}
    </ul>
  );
}

function TheoryPage() {
  const kit = useKit();
  const page = Route.useLoaderData();
  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_13rem]">
      <article className="min-w-0 space-y-6">
        {/* Study actions for this topic, next to the notes they come from. */}
        <div className="flex flex-wrap items-center gap-2 border-b pb-3 text-sm">
          <span className="mr-auto text-muted-foreground">Theory notes</span>
          <StartRecapButton kind="topic" target={page.key}>
            Recap it
          </StartRecapButton>
          <Button asChild size="sm" variant="outline">
            <Link to="/cards/browse" search={{ topic: page.key }}>
              Its flashcards
            </Link>
          </Button>
        </div>
        <p className="text-sm text-muted-foreground" data-testid="theory-checked">
          {page.recheckDue
            ? `Checked against ${kit.primarySource} on ${formatStudyDay(page.checkedOn)}, and due for a new check since ${formatStudyDay(page.dueOn)}. Something may have changed since: confirm a surprising fact on the linked pages.`
            : `Checked against ${kit.primarySource} on ${formatStudyDay(page.checkedOn)}.`}
        </p>
        {page.sections.length === 0 ? null : (
          <details className="rounded-lg border p-3 lg:hidden">
            <summary className="cursor-pointer text-sm font-medium">On this page</summary>
            <div className="mt-3">
              <Outline sections={page.sections} />
            </div>
          </details>
        )}
        <HtmlContent html={page.html} />
      </article>
      {page.sections.length === 0 ? null : (
        <aside className="hidden lg:block">
          <nav aria-label="On this page" className="sticky top-4 space-y-3">
            <p className="text-sm font-medium">On this page</p>
            <Outline sections={page.sections} />
          </nav>
        </aside>
      )}
    </div>
  );
}
