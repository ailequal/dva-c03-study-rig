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
    title: "Describe your exam",
    text: "Create the starting files, then fill in the certification file and the outline of your exam.",
    code: "just init",
  },
  {
    title: "Check your content",
    text: "It reports every file that breaks a format rule, with the path and the line.",
    code: "just check",
  },
  {
    title: "Start the application again",
    text: "It builds the application with your content. This page then becomes your home page.",
    code: "just up",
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
