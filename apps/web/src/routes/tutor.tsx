import { Link, createFileRoute } from "@tanstack/react-router";

import { PageTitle } from "@/components/page-title";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { lower, pageTitle, useKit, withArticle } from "@/lib/kit";
import { getTutorExamples } from "@/server/functions/app";

export const Route = createFileRoute("/tutor")({
  loader: () => getTutorExamples(),
  head: (context) => pageTitle(context, "Tutor"),
  component: TutorPage,
});

function Command({ children }: Readonly<{ children: string }>) {
  return (
    <pre className="overflow-x-auto rounded-lg bg-muted px-3 py-2 text-sm">
      <code>{children}</code>
    </pre>
  );
}

function TutorPage() {
  const kit = useKit();
  const examples = Route.useLoaderData();
  const groupWord = lower(kit.group.label);
  const topic = examples.topic ?? "a topic";
  const group = examples.group ?? "1";
  return (
    <section className="space-y-6">
      <PageTitle
        title="Socratic tutor"
        description="A tutor that teaches by asking questions, in Claude Code. It is not part of this app: it runs in your terminal, next to the study notes."
      />

      <Card>
        <CardHeader>
          <CardTitle>What it is</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <p>
            The repository ships a Claude Code skill named <code>tutor</code>. You name a topic,
            such as {topic}, or {withArticle(kit.group.label)} of the outline, such as {group}. The
            tutor then asks you one question at a time, starting from the basics, and moves to
            harder questions as you answer.
          </p>
          <p>
            It does not tell you the answer. When you are wrong, it asks a narrower question or
            gives you a scenario to think through, and after a few tries a small hint. Its questions
            come from the theory files and the outline of this repository, and it cites the theory
            file it used, so you can read more afterwards.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>What it needs</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <ul className="list-disc space-y-1 pl-5">
            <li>
              <a
                href="https://code.claude.com/docs/en/overview"
                target="_blank"
                rel="noreferrer"
                className="underline underline-offset-4"
              >
                Claude Code
              </a>{" "}
              installed on your machine.
            </li>
            <li>
              A Claude subscription or an Anthropic API key for Claude Code. The tutor uses your own
              Claude account. This app sends nothing to it.
            </li>
            <li>A copy of this repository, because the tutor reads its study notes.</li>
          </ul>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>How to start it</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <p>Open a terminal in the folder of this repository and start Claude Code:</p>
          <Command>claude</Command>
          <p>
            Then start the tutor with a topic, {withArticle(kit.group.label)}, or nothing to be
            asked:
          </p>
          <Command>{`/tutor ${topic}\n/tutor ${group}\n/tutor`}</Command>
          <p>
            Say <q>stop</q> to end. The tutor then sums up what you showed you understand and what
            to read again. The{" "}
            <Link to="/recaps" className="underline underline-offset-4">
              recap page
            </Link>{" "}
            lists every topic and {groupWord}.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>No tracking</CardTitle>
        </CardHeader>
        <CardContent className="text-sm">
          <p>
            Tutor sessions are not stored. They do not count toward your stats, your daily goal,
            your cards, or the tiles of the home page. To record your progress on a topic after a
            tutor session, run a recap of it in this app.
          </p>
        </CardContent>
      </Card>
    </section>
  );
}
