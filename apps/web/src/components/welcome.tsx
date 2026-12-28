import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const STEPS: ReadonlyArray<{
  readonly title: string;
  readonly text: string;
  readonly code: string;
}> = [
  {
    title: "Try the sample first",
    text: "It starts this application with a small sample certification, so you can see every page with content.",
    code: "just demo",
  },
  {
    title: "Create the starting files",
    text: "It writes a certification file, an outline, and an empty question bank to the content folder, all with placeholder values.",
    code: "just init",
  },
  {
    title: "Describe your exam",
    text: "Edit content/certification.yaml and content/exam/outline.md. Then add a theory file, and write questions in content/questions.",
    code: "just new-topic general/my-topic",
  },
  {
    title: "Build, check, then start again",
    text: "The routine after every change: format the files, regenerate the review sheets, check every format rule, and build the application with your content. This page then becomes your home page.",
    code: "just format\njust content-build\njust check-content\njust up",
  },
];

/** Shown on every page while the certification file or the outline breaks a rule. */
function ContentProblems({ problems }: Readonly<{ problems: ReadonlyArray<string> }>) {
  return (
    <section className="space-y-6" data-testid="content-problems">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">The content needs a fix</h1>
        <p className="max-w-prose text-muted-foreground">
          The application cannot use the content of this kit yet. Nothing is lost: your progress is
          untouched. Fix what the list names, then run the routine again.
        </p>
      </div>
      <ul className="space-y-2 rounded-md border bg-muted/40 p-4 text-sm">
        {problems.map((problem) => (
          <li key={problem} className="font-mono break-words">
            {problem}
          </li>
        ))}
      </ul>
      <pre className="overflow-x-auto rounded-md bg-muted px-3 py-2 text-sm">
        <code>{"just format\njust content-build\njust check-content\njust up"}</code>
      </pre>
      <p className="max-w-prose text-sm text-muted-foreground">
        The files <code>docs/certification-file.md</code> and <code>docs/content-formats.md</code>{" "}
        of the kit explain each message.
      </p>
    </section>
  );
}

/** Shown on every page while the content has no usable certification. */
export function Welcome({
  title,
  problems,
}: Readonly<{ title: string; problems: ReadonlyArray<string> }>) {
  if (problems.length > 0) {
    return <ContentProblems problems={problems} />;
  }
  return (
    <section className="space-y-6" data-testid="welcome">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">Welcome to {title}</h1>
        <p className="max-w-prose text-muted-foreground">
          This kit has no certification yet: the file <code>content/certification.yaml</code> does
          not exist. Nothing is broken. Add your exam in four steps, each one command in the folder
          of the kit.
        </p>
      </div>
      <ol className="grid gap-4 sm:grid-cols-2">
        {STEPS.map((step, index) => (
          <li key={step.title}>
            <Card className="h-full">
              <CardHeader>
                <CardTitle>
                  <span className="mr-2 inline-flex size-5 items-center justify-center rounded-full bg-primary text-xs text-primary-foreground tabular-nums">
                    {index + 1}
                  </span>
                  {step.title}
                </CardTitle>
                <CardDescription>{step.text}</CardDescription>
              </CardHeader>
              <CardContent>
                <pre className="overflow-x-auto rounded-md bg-muted px-3 py-2 text-sm">
                  <code>{step.code}</code>
                </pre>
              </CardContent>
            </Card>
          </li>
        ))}
      </ol>
      <p className="max-w-prose text-sm text-muted-foreground">
        The file <code>docs/create-a-certification.md</code> of the kit explains every step, with a
        complete example.
      </p>
    </section>
  );
}
