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
    title: "Check, then start again",
    text: "The check reports every file that breaks a format rule. The second command builds the application with your content, and this page becomes your home page.",
    code: "just check && just up",
  },
];

/** Shown on every page while the content has no certification file. */
export function Welcome({ title }: Readonly<{ title: string }>) {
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
