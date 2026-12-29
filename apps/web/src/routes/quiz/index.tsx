import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";

import { PageTitle } from "@/components/page-title";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Switch } from "@/components/ui/switch";
import { formatStudyDay, useTimeZone } from "@/lib/dates";
import { errorMessage, formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { countQuestions, createSession, getQuizSetup } from "@/server/functions/quiz";
import { lower, pageTitle, useKit, withArticle } from "@/lib/kit";
import type { KitInfo } from "@/lib/kit";

const MODES = ["practice", "review", "mistakes", "exam"] as const;
type Mode = (typeof MODES)[number];
/** `all`, or the prefix of one question bank. */
type Bank = string;
const ALL_BANKS = "all";
type Filter = "all" | "new" | "wrong" | "bookmarked";

const MODE_LABELS: Record<Mode, string> = {
  practice: "Practice",
  exam: "Exam simulation",
  mistakes: "Mistakes review",
  review: "Due questions",
};

/** One line per mode, shown on the setup form. */
const modeHint = (mode: Mode, exam: KitInfo["exam"]): string =>
  ({
    practice: "Questions you choose, with the answer and an explanation after each one.",
    exam: `${exam.questions} questions in ${exam.minutes} minutes, like the real exam. The results come at the end.`,
    mistakes: "The questions you got wrong last time, until you get them right.",
    review: "Questions you answered before that are due again today, so they stay in memory.",
  })[mode];
const FILTER_LABELS: Record<Filter, string> = {
  all: "All questions",
  new: "Never seen",
  wrong: "Wrong before",
  bookmarked: "Bookmarked",
};

const FILTERS = ["all", "new", "wrong", "bookmarked"] as const;

/** The ID of an outline item at any level, as it appears in a link. */
const OUTLINE_ID = /^\d+(\.\d+)*$/;

/** Narrows a value to one of a list of string literals. */
const pick = <T extends string>(choices: ReadonlyArray<T>, value: unknown): T | undefined =>
  choices.find((choice) => choice === value);

/** A whole number of questions from 1 to 200, as typed in the field. */
const isCount = (text: string): boolean =>
  /^\d+$/.test(text.trim()) && Number(text) >= 1 && Number(text) <= 200;

/** The number of questions, with a message in place of the range while the value is not valid. */
function CountField({
  id,
  text,
  valid,
  onChange,
}: Readonly<{ id: string; text: string; valid: boolean; onChange: (text: string) => void }>) {
  return (
    <>
      <Input
        id={id}
        type="number"
        inputMode="numeric"
        min={1}
        max={200}
        step={1}
        value={text}
        aria-invalid={!valid}
        aria-describedby={`${id}-hint`}
        onChange={(event) => onChange(event.target.value)}
        className="w-24"
      />
      <span
        id={`${id}-hint`}
        className={cn("text-sm", valid ? "text-muted-foreground" : "text-destructive")}
      >
        {valid ? "1 to 200" : "Enter a whole number from 1 to 200."}
      </span>
    </>
  );
}

export const Route = createFileRoute("/quiz/")({
  head: (context) => pageTitle(context, "New quiz"),
  validateSearch: (
    search: Record<string, unknown>,
  ): { mode?: Mode | undefined; group?: string | undefined; objective?: string | undefined } => ({
    // Every key is returned, also when it is undefined: the router merges the
    // result over the raw search, so an omitted key would keep an invalid value.
    mode: pick(MODES, search.mode),
    // A hand-typed `group=1.2` arrives as a number, a link of the app as a string.
    group: [search.group, typeof search.group === "number" ? String(search.group) : undefined].find(
      (value): value is string => typeof value === "string" && OUTLINE_ID.test(value),
    ),
    objective:
      typeof search.objective === "string" && OUTLINE_ID.test(search.objective)
        ? search.objective
        : undefined,
  }),
  loader: () => getQuizSetup(),
  component: QuizSetup,
});

function QuizSetup() {
  const kit = useKit();
  const setup = Route.useLoaderData();
  // Without an exam simulation, a link to it falls back to practice.
  const modes = MODES.filter((entry) => entry !== "exam" || kit.exam.enabled);
  const timeZone = useTimeZone();
  const search = Route.useSearch();
  const navigate = useNavigate();
  const mode: Mode =
    search.mode === undefined || (search.mode === "exam" && !kit.exam.enabled)
      ? "practice"
      : search.mode;
  const setMode = (value: Mode) =>
    void navigate({
      to: "/quiz",
      search: (previous) => ({ ...previous, mode: value }),
      replace: true,
    });
  const objective = search.objective;
  const clearObjective = () =>
    void navigate({
      to: "/quiz",
      search: (previous) => ({ ...previous, objective: undefined }),
      replace: true,
    });
  const [bank, setBank] = useState<Bank>(
    setup.banks.some((entry) => entry.prefix === setup.defaultBank) ? setup.defaultBank : ALL_BANKS,
  );
  const [groups, setGroups] = useState<ReadonlyArray<string>>(() => {
    // The group of an objective is the start of its ID, down to the level of the tiles.
    const preset = search.group ?? search.objective?.split(".").slice(0, kit.groupLevel).join(".");
    const known = setup.domains.some((domain) =>
      domain.groups.some((group) => group.id === preset),
    );
    return preset === undefined || !known ? [] : [preset];
  });
  const [filter, setFilter] = useState<Filter>("all");
  const [snippetOnly, setSnippetOnly] = useState(false);
  const [unseenOnly, setUnseenOnly] = useState(false);
  // The field keeps what the learner types; the session uses the last valid number.
  const [countText, setCountText] = useState("10");
  const [count, setCount] = useState(10);
  const countValid = isCount(countText);
  const changeCount = (text: string) => {
    setCountText(text);
    if (isCount(text)) {
      setCount(Number(text));
    }
  };
  const [counted, setCounted] = useState<{ key: string; value: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [countError, setCountError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);

  const config = useMemo(
    () => ({
      mode,
      bank: mode === "exam" || mode === "review" ? ALL_BANKS : bank,
      groups: mode === "exam" || mode === "review" ? [] : [...groups],
      objectives:
        mode === "exam" || mode === "review" || objective === undefined ? [] : [objective],
      filter:
        mode === "practice"
          ? filter
          : mode === "exam" && unseenOnly
            ? ("new" as const)
            : ("all" as const),
      snippetOnly: mode === "exam" || mode === "review" ? false : snippetOnly,
      count,
    }),
    [mode, bank, groups, objective, filter, snippetOnly, unseenOnly, count],
  );

  // The count of matching questions follows every change of the form.
  const configKey = JSON.stringify(config);
  const matching = counted?.key === configKey ? counted.value : null;
  useEffect(() => {
    let current = true;
    const load = async () => {
      try {
        const value = await countQuestions({ data: config });
        if (current) {
          setCounted({ key: JSON.stringify(config), value });
          setCountError(null);
        }
      } catch (reason) {
        if (current) {
          setCountError(errorMessage(reason));
        }
      }
    };
    void load();
    return () => {
      current = false;
    };
  }, [config]);

  const toggleGroup = (groupId: string, checked: boolean) =>
    setGroups((previous) =>
      checked ? [...previous, groupId] : previous.filter((entry) => entry !== groupId),
    );

  const start = async () => {
    setStarting(true);
    setError(null);
    try {
      const sessionId = await createSession({ data: config });
      await navigate({ to: "/quiz/$sessionId", params: { sessionId } });
    } catch (reason) {
      setError(errorMessage(reason));
      setStarting(false);
    }
  };

  const size = mode === "exam" ? matching : matching === null ? null : Math.min(matching, count);

  return (
    <section>
      <PageTitle
        title="New quiz"
        description={`Exam-style questions. Practice ${withArticle(kit.group.label)} with an explanation after each answer, review what is due or what you missed${kit.exam.enabled ? ", or rehearse the whole exam" : ""}.`}
      />
      {setup.openExam === null ? null : (
        <Alert className="mb-6" data-testid="open-exam">
          <AlertDescription className="flex flex-wrap items-center gap-3">
            <span>
              An exam simulation is still running. Its time ends at{" "}
              {formatDateTime(setup.openExam.deadlineAt, timeZone)}.
            </span>
            <Button asChild variant="outline" size="sm">
              <Link to="/quiz/$sessionId" params={{ sessionId: setup.openExam.id }}>
                Continue the exam
              </Link>
            </Button>
          </AlertDescription>
        </Alert>
      )}
      <div className="grid gap-6 lg:grid-cols-[1fr_18rem]">
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Mode</CardTitle>
            </CardHeader>
            <CardContent>
              <RadioGroup
                value={mode}
                onValueChange={(value) => {
                  const next = pick(MODES, value);
                  if (next !== undefined) {
                    setMode(next);
                  }
                }}
                className="grid gap-3 sm:grid-cols-2"
              >
                {modes.map((entry) => (
                  <Label
                    key={entry}
                    className={cn(
                      "flex cursor-pointer items-start gap-2 rounded-lg border p-3 font-normal",
                      mode === entry && "border-primary bg-muted/50",
                    )}
                  >
                    <RadioGroupItem value={entry} className="mt-0.5" />
                    <span className="space-y-1">
                      <span className="block font-medium">{MODE_LABELS[entry]}</span>
                      <span className="block text-xs leading-snug text-muted-foreground">
                        {modeHint(entry, kit.exam)}
                      </span>
                    </span>
                  </Label>
                ))}
              </RadioGroup>
              {mode === "exam" ? (
                <p className="mt-4 text-sm text-muted-foreground">
                  {kit.exam.questions} questions from every question set
                  {setup.examSplit.length > 1
                    ? `: ${setup.examSplit
                        .map(
                          (entry) =>
                            `${entry.count} from ${lower(kit.domain.label)} ${entry.domain}`,
                        )
                        .join(", ")}`
                    : ""}
                  . {kit.exam.minutes} minutes. The session is submitted when the time is up, and an
                  unanswered question counts as wrong. Passing score: {kit.exam.passPercent}%.
                </p>
              ) : null}
              {mode === "exam" ? (
                <div className="mt-4 space-y-1">
                  <Label className="flex items-center gap-3 font-normal">
                    <Switch checked={unseenOnly} onCheckedChange={setUnseenOnly} />
                    Only questions I have never answered
                  </Label>
                  <p className="text-sm text-muted-foreground">
                    The real exam asks questions you have not seen. Questions you have answered
                    before are easier to get right, so this gives the most honest score.
                  </p>
                </div>
              ) : null}
              {mode === "mistakes" ? (
                <p className="mt-4 text-sm text-muted-foreground">
                  Every question whose last answer was wrong, now. A question leaves this list once
                  you answer it correctly. Due questions follow a schedule instead.
                </p>
              ) : null}
              {mode === "review" ? (
                <p className="mt-4 text-sm text-muted-foreground" data-testid="review-rule">
                  Every question you answer comes back on a schedule: after 3, 7, 16, 35, and then
                  75 days, one step for each day you answer it correctly. A wrong answer brings it
                  back the next day. The most overdue questions come first.
                </p>
              ) : null}
            </CardContent>
          </Card>

          {mode === "review" ? (
            <Card>
              <CardHeader>
                <CardTitle>Session</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex items-center gap-3">
                  <Label htmlFor="review-count">Number of questions</Label>
                  <CountField
                    id="review-count"
                    text={countText}
                    valid={countValid}
                    onChange={changeCount}
                  />
                </div>
              </CardContent>
            </Card>
          ) : null}

          {mode === "exam" || mode === "review" ? null : (
            <>
              {/* One bank leaves nothing to choose. */}
              {setup.banks.length < 2 ? null : (
                <Card>
                  <CardHeader>
                    <CardTitle>Question set</CardTitle>
                    <CardDescription>
                      The content has {setup.banks.length} question sets. Practice one, or all of
                      them together.
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <RadioGroup
                      value={bank}
                      onValueChange={setBank}
                      className="grid gap-3 sm:grid-cols-3"
                    >
                      {[{ prefix: ALL_BANKS, title: "All sets" }, ...setup.banks].map((entry) => (
                        <Label key={entry.prefix} className="flex items-center gap-2 font-normal">
                          <RadioGroupItem value={entry.prefix} />
                          {entry.title}
                        </Label>
                      ))}
                    </RadioGroup>
                  </CardContent>
                </Card>
              )}

              <Card>
                <CardHeader className="flex flex-row items-center justify-between gap-4">
                  <CardTitle>{kit.group.plural}</CardTitle>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setGroups([])}
                    disabled={groups.length === 0}
                  >
                    Clear
                  </Button>
                </CardHeader>
                <CardContent className="space-y-5">
                  <p className="text-sm text-muted-foreground">
                    No {lower(kit.group.label)} selected means every {lower(kit.group.label)}.
                  </p>
                  {objective === undefined ? null : (
                    <Alert>
                      <AlertDescription className="flex flex-wrap items-center gap-3">
                        <span data-testid="objective-filter">
                          Only questions of {lower(kit.objective.label)} {objective}.
                        </span>
                        <Button variant="outline" size="sm" onClick={clearObjective}>
                          Every {lower(kit.objective.label)}
                        </Button>
                      </AlertDescription>
                    </Alert>
                  )}
                  {setup.domains.map((domain) => (
                    <fieldset key={domain.id} className="space-y-2">
                      {/* When the tiles are the first level, a heading would repeat the only item. */}
                      {kit.groupLevel === 1 ? null : (
                        <legend className="mb-2 text-sm font-medium">
                          {kit.domain.label} {domain.id}: {domain.title}
                          {kit.weighted ? ` (${domain.weight})` : ""}
                        </legend>
                      )}
                      {domain.groups.map((group) => (
                        <Label key={group.id} className="flex items-start gap-2 font-normal">
                          <Checkbox
                            className="mt-0.5"
                            checked={groups.includes(group.id)}
                            onCheckedChange={(checked) => toggleGroup(group.id, checked === true)}
                          />
                          <span>
                            {group.id} {group.title}{" "}
                            <span className="text-muted-foreground">
                              (
                              {bank === ALL_BANKS
                                ? Object.values(group.questions).reduce(
                                    (sum, inBank) => sum + inBank,
                                    0,
                                  )
                                : (group.questions[bank] ?? 0)}
                              )
                            </span>
                          </span>
                        </Label>
                      ))}
                    </fieldset>
                  ))}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Options</CardTitle>
                </CardHeader>
                <CardContent className="space-y-5">
                  {mode === "practice" ? (
                    <RadioGroup
                      value={filter}
                      onValueChange={(value) => setFilter(pick(FILTERS, value) ?? "all")}
                      className="grid gap-3 sm:grid-cols-4"
                      aria-label="Filter"
                    >
                      {FILTERS.map((entry) => (
                        <Label key={entry} className="flex items-center gap-2 font-normal">
                          <RadioGroupItem value={entry} />
                          {FILTER_LABELS[entry]}
                        </Label>
                      ))}
                    </RadioGroup>
                  ) : null}
                  {setup.hasSnippets ? (
                    <Label className="flex items-center gap-3 font-normal">
                      <Switch checked={snippetOnly} onCheckedChange={setSnippetOnly} />
                      Only questions with a block of code or text to read
                    </Label>
                  ) : null}
                  <div className="flex items-center gap-3">
                    <Label htmlFor="count">Number of questions</Label>
                    <CountField
                      id="count"
                      text={countText}
                      valid={countValid}
                      onChange={changeCount}
                    />
                  </div>
                  {setup.includeBackground ? null : (
                    <p className="text-sm text-muted-foreground">
                      Background questions, which belong to no {lower(kit.objective.label)} of the
                      outline, are left out. Change this in the settings.
                    </p>
                  )}
                </CardContent>
              </Card>
            </>
          )}
        </div>

        {/* On a phone the summary with Start stays at the bottom of the screen, so
            Start is always in reach; from lg up it sits beside the form. */}
        <aside className="sticky bottom-0 z-10 pb-2 shadow-lg lg:top-4 lg:bottom-auto lg:self-start lg:pb-0 lg:shadow-none">
          <Card>
            <CardHeader>
              <CardTitle>{MODE_LABELS[mode]}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-sm" data-testid="matching">
                {matching === null
                  ? "Counting questions..."
                  : mode === "exam"
                    ? matching >= kit.exam.questions
                      ? `${matching} questions`
                      : unseenOnly
                        ? `Only ${matching} of the ${kit.exam.questions} questions in the exam split are left that you have never answered. Turn off the option to take a regular exam.`
                        : `${matching} questions: the question sets are too small for the full ${kit.exam.questions}, so this exam is shorter.`
                    : mode === "review"
                      ? `${matching} due today, ${size ?? 0} in this session`
                      : `${matching} matching ${matching === 1 ? "question" : "questions"}, ${size ?? 0} in this session`}
              </p>
              {mode === "review" && matching === 0 ? (
                <p className="text-sm text-muted-foreground" data-testid="review-empty">
                  {setup.review.scheduled === 0
                    ? "Nothing to review yet. Every question you answer in practice comes back here on its review day."
                    : setup.review.nextDueOn === null
                      ? "Nothing is due today."
                      : `Nothing is due today. The next questions are due on ${formatStudyDay(setup.review.nextDueOn)}.`}
                </p>
              ) : null}
              {[error, countError].map((message) =>
                message === null ? null : (
                  <Alert key={message} variant="destructive">
                    <AlertDescription>{message}</AlertDescription>
                  </Alert>
                ),
              )}
              <Button
                className="w-full"
                onClick={() => void start()}
                disabled={
                  starting ||
                  matching === null ||
                  matching === 0 ||
                  (mode === "exam" && unseenOnly && matching < kit.exam.questions) ||
                  (mode !== "exam" && !countValid)
                }
              >
                {starting ? "Starting..." : "Start"}
              </Button>
            </CardContent>
          </Card>
        </aside>
      </div>
    </section>
  );
}
