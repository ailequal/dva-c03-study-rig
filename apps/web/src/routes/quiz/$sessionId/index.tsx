import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { Flag } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { HtmlContent } from "@/components/html-content";
import { ExamNavigator } from "@/components/quiz/exam-navigator";
import { Explanation } from "@/components/quiz/explanation";
import { OptionList } from "@/components/quiz/option-list";
import { BookmarkButton, NoteEditor } from "@/components/quiz/question-tools";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { clock, errorMessage } from "@/lib/format";
import { requireId } from "@/lib/ids";
import { useRefreshShell } from "@/lib/shell";
import { setBookmark } from "@/server/functions/questions";
import { finishSession, getSession, setMarked, submitAnswer } from "@/server/functions/quiz";
import { pageTitle, useKit } from "@/lib/kit";

type SessionData = Awaited<ReturnType<typeof getSession>>;
type Feedback = SessionData["feedback"][string];

const MODE_LABELS = {
  practice: "Practice",
  exam: "Exam simulation",
  mistakes: "Mistakes review",
  review: "Due questions",
  recap: "Recap",
} as const;
const LETTERS = ["A", "B", "C", "D", "E", "F"] as const;
type Letter = (typeof LETTERS)[number];
const isLetter = (value: string): value is Letter =>
  (LETTERS as ReadonlyArray<string>).includes(value);

export const Route = createFileRoute("/quiz/$sessionId/")({
  loader: async ({ params }) => {
    const session = await getSession({
      data: { sessionId: requireId("session", params.sessionId) },
    });
    // A recap is run and finished on its own page, which records the recap.
    if (session.kind === "recap") {
      throw redirect({ to: "/recaps/$sessionId", params });
    }
    if (session.finishedAt !== null) {
      throw redirect({ to: "/quiz/$sessionId/result", params });
    }
    return session;
  },
  head: (context) =>
    pageTitle(
      context,
      context.loaderData === undefined ? "Quiz" : MODE_LABELS[context.loaderData.kind],
    ),
  component: RunnerPage,
});

/** Keys typed in a text field are text, not shortcuts. */
const isTyping = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement &&
  (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));

/** A session starts with fresh state, also when the route stays mounted for another session. */
function RunnerPage() {
  const { sessionId } = Route.useParams();
  return <Runner key={sessionId} />;
}

function Runner() {
  const kit = useKit();
  const session = Route.useLoaderData();
  const navigate = useNavigate();
  const isExam = session.kind === "exam";
  const questions = session.questions;

  const [index, setIndex] = useState(() => {
    if (isExam) {
      return 0;
    }
    const next = questions.findIndex((question) => session.feedback[question.id] === undefined);
    return next === -1 ? questions.length - 1 : next;
  });
  const [answers, setAnswers] = useState<Record<string, ReadonlyArray<string>>>(session.answers);
  const [feedback, setFeedback] = useState<Record<string, Feedback>>(session.feedback);
  const [marked, setMarkedIds] = useState<ReadonlyArray<string>>(session.marked);
  const [marks, setMarks] = useState(session.marks);
  const [draft, setDraft] = useState<ReadonlyArray<string>>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmFinish, setConfirmFinish] = useState(false);
  const [now, setNow] = useState<number | null>(null);
  const shownAt = useRef(0);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const finishing = useRef(false);
  // A ref, not state: two quick presses of Enter must not both submit an answer.
  const submitting = useRef(false);
  const refreshShell = useRefreshShell();

  const question = questions[index];
  const questionFeedback = question === undefined ? undefined : feedback[question.id];
  const selected =
    question === undefined
      ? []
      : isExam || questionFeedback !== undefined
        ? (answers[question.id] ?? [])
        : draft;
  const answeredIds = useMemo(
    () => new Set(Object.keys(answers).filter((id) => (answers[id]?.length ?? 0) > 0)),
    [answers],
  );
  const markedIds = useMemo(() => new Set(marked), [marked]);

  useEffect(() => {
    shownAt.current = Date.now();
  }, []);

  /** Shows another question and starts measuring the time spent on it. */
  const goTo = useCallback((target: number) => {
    setIndex(target);
    setDraft([]);
    setError(null);
    setConfirmFinish(false);
    shownAt.current = Date.now();
  }, []);

  const finish = useCallback(async () => {
    if (finishing.current) {
      return;
    }
    finishing.current = true;
    setBusy(true);
    try {
      await queue.current;
      await finishSession({ data: { sessionId: session.id } });
      await navigate({ to: "/quiz/$sessionId/result", params: { sessionId: session.id } });
    } catch (reason) {
      finishing.current = false;
      setBusy(false);
      setError(errorMessage(reason));
    }
  }, [navigate, session.id]);

  // The exam timer. The deadline is stored on the server, so leaving the page does not stop it.
  const deadline = session.deadlineAt === null ? null : Date.parse(session.deadlineAt);
  const remaining = deadline === null || now === null ? null : deadline - now;
  useEffect(() => {
    if (deadline === null) {
      return undefined;
    }
    const tick = () => {
      const current = Date.now();
      setNow(current);
      if (current >= deadline) {
        void finish();
      }
    };
    const first = window.setTimeout(tick, 0);
    const timer = window.setInterval(tick, 1000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
    };
  }, [deadline, finish]);

  const toggle = useCallback(
    (letter: string) => {
      if (question === undefined || questionFeedback !== undefined || busy) {
        return;
      }
      const current = isExam ? (answers[question.id] ?? []) : draft;
      const next =
        question.selections === 1
          ? current.includes(letter)
            ? []
            : [letter]
          : current.includes(letter)
            ? current.filter((entry) => entry !== letter)
            : [...current, letter].toSorted();
      if (!isExam) {
        setDraft(next);
        return;
      }
      const saved = answers[question.id] ?? [];
      setAnswers((previous) => ({ ...previous, [question.id]: next }));
      const durationMs = Math.max(0, Date.now() - shownAt.current);
      queue.current = queue.current
        .then(() =>
          submitAnswer({
            data: {
              sessionId: session.id,
              questionId: question.id,
              selected: next.filter(isLetter),
              durationMs,
            },
          }),
        )
        .catch((reason: unknown) => {
          // The answer was not saved, so the question shows what the server holds,
          // unless a later selection has replaced it already.
          setAnswers((previous) =>
            previous[question.id] === next ? { ...previous, [question.id]: saved } : previous,
          );
          setError(errorMessage(reason));
        });
    },
    [answers, busy, draft, isExam, question, questionFeedback, session.id],
  );

  const confirm = useCallback(async () => {
    if (question === undefined || questionFeedback !== undefined || submitting.current) {
      return;
    }
    if (draft.length === 0) {
      setError("Select an option first.");
      return;
    }
    // A slip of the Enter key must not cost a multiple response question.
    if (question.selections > 1 && draft.length !== question.selections) {
      setError(`Choose ${question.selections} options, then confirm.`);
      return;
    }
    submitting.current = true;
    setBusy(true);
    setError(null);
    try {
      const result = await submitAnswer({
        data: {
          sessionId: session.id,
          questionId: question.id,
          selected: draft.filter(isLetter),
          durationMs: Math.max(0, Date.now() - shownAt.current),
        },
      });
      setAnswers((previous) => ({ ...previous, [question.id]: draft }));
      if (result.feedback !== null) {
        const value = result.feedback;
        setFeedback((previous) => ({ ...previous, [question.id]: value }));
      }
      refreshShell();
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }, [draft, question, questionFeedback, refreshShell, session.id]);

  const next = useCallback(() => {
    if (index < questions.length - 1) {
      goTo(index + 1);
    } else if (isExam) {
      setConfirmFinish(true);
    } else {
      void finish();
    }
  }, [finish, goTo, index, isExam, questions.length]);

  const toggleBookmark = useCallback(async () => {
    if (question === undefined) {
      return;
    }
    const current = marks[question.id] ?? { bookmarked: false, note: "" };
    const bookmarked = !current.bookmarked;
    setMarks((previous) => ({ ...previous, [question.id]: { ...current, bookmarked } }));
    try {
      await setBookmark({ data: { questionId: question.id, bookmarked } });
    } catch (reason) {
      setError(errorMessage(reason));
    }
  }, [marks, question]);

  const toggleMarked = useCallback(async () => {
    if (question === undefined || !isExam) {
      return;
    }
    const value = !markedIds.has(question.id);
    try {
      setMarkedIds(
        await setMarked({
          data: { sessionId: session.id, questionId: question.id, marked: value },
        }),
      );
    } catch (reason) {
      setError(errorMessage(reason));
    }
  }, [isExam, markedIds, question, session.id]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey || isTyping(event.target)) {
        return;
      }
      const key = event.key.toUpperCase();
      // Number keys select by position on the screen: the options may be shuffled.
      const byNumber = /^[1-6]$/.test(key) ? question?.options[Number(key) - 1]?.letter : undefined;
      const letter = byNumber ?? (isLetter(key) ? key : null);
      // B is also an option letter, so the bookmark shortcut is Shift+B.
      if (event.shiftKey && key === "B") {
        event.preventDefault();
        void toggleBookmark();
      } else if (
        // Shift is allowed for digits: some layouts, such as AZERTY, need it for them.
        (!event.shiftKey || byNumber !== undefined) &&
        letter !== null &&
        question?.options.some((option) => option.letter === letter)
      ) {
        event.preventDefault();
        toggle(letter);
      } else if (event.key === "Enter") {
        // Enter on a focused button or link activates it, except on an option:
        // there it confirms, as everywhere else, instead of toggling the option again.
        if (
          (event.target instanceof HTMLButtonElement &&
            event.target.dataset.option === undefined) ||
          event.target instanceof HTMLAnchorElement
        ) {
          return;
        }
        event.preventDefault();
        if (!isExam && questionFeedback === undefined) {
          void confirm();
        } else {
          next();
        }
      } else if (key === "M") {
        void toggleMarked();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [confirm, isExam, next, question, questionFeedback, toggle, toggleBookmark, toggleMarked]);

  if (question === undefined) {
    return null;
  }

  const mark = marks[question.id] ?? { bookmarked: false, note: "" };
  // The group can give the answer away, and the real exam shows none: it appears
  // only with the feedback, so never during an exam simulation.
  const showGroup = questionFeedback !== undefined;
  const groupTitle = question.groupId === null ? null : session.groupTitles[question.groupId];
  const done = Object.keys(feedback).length;

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="text-sm text-muted-foreground">{MODE_LABELS[session.kind]}</p>
          <h1 className="text-xl font-semibold tracking-tight">
            Question {index + 1} of {questions.length}
          </h1>
        </div>
        {deadline === null ? (
          <div className="w-48 space-y-1">
            <Progress value={(done / questions.length) * 100} aria-label="Answered" />
            <p className="text-right text-xs text-muted-foreground">
              {done} of {questions.length} answered
            </p>
          </div>
        ) : (
          <p
            className="font-mono text-2xl tabular-nums"
            role="timer"
            aria-label="Time left"
            data-testid="timer"
          >
            {remaining === null ? "--:--" : clock(remaining)}
          </p>
        )}
      </div>

      {isExam && questions.length < kit.exam.questions ? (
        <Alert>
          <AlertDescription>
            This exam has {questions.length} questions instead of {kit.exam.questions}, because the
            question bank does not have enough questions for every part of the outline.
          </AlertDescription>
        </Alert>
      ) : null}

      <div className={isExam ? "grid gap-6 lg:grid-cols-[1fr_14rem]" : undefined}>
        <div className="space-y-6">
          <Card>
            <CardHeader className="flex flex-row flex-wrap items-center gap-2 text-sm">
              <Badge variant="outline" data-testid="question-id">
                {question.id}
              </Badge>
              <Badge variant="secondary">{question.bankLabel}</Badge>
              {showGroup && groupTitle !== null && groupTitle !== undefined ? (
                <span className="text-muted-foreground">
                  {kit.group.label} {question.groupId}: {groupTitle}
                </span>
              ) : null}
            </CardHeader>
            <CardContent className="space-y-6">
              <HtmlContent html={question.stemHtml} />
              {question.selections > 1 ? (
                <p className="text-sm font-medium">Choose {question.selections}.</p>
              ) : null}
              <OptionList
                options={question.options}
                selected={selected}
                onToggle={toggle}
                answer={questionFeedback?.answer ?? null}
                disabled={questionFeedback !== undefined || busy}
              />
              {error === null ? null : (
                <Alert variant="destructive">
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              )}
              <div className="flex flex-wrap items-center gap-2">
                {isExam ? (
                  <>
                    <Button
                      variant="outline"
                      onClick={() => goTo(index - 1)}
                      disabled={index === 0}
                    >
                      Previous
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() => void toggleMarked()}
                      aria-pressed={markedIds.has(question.id)}
                      title="Mark for review (M)"
                    >
                      <Flag className="size-4" aria-hidden="true" />
                      {markedIds.has(question.id) ? "Marked for review" : "Mark for review"}
                    </Button>
                    <Button onClick={next} disabled={index === questions.length - 1}>
                      Next
                    </Button>
                  </>
                ) : questionFeedback === undefined ? (
                  <Button onClick={() => void confirm()} disabled={busy}>
                    Confirm
                  </Button>
                ) : (
                  <Button onClick={next} disabled={busy}>
                    {index < questions.length - 1 ? "Next" : "Finish"}
                  </Button>
                )}
                <span className="ml-auto" />
                <BookmarkButton
                  bookmarked={mark.bookmarked}
                  onToggle={() => void toggleBookmark()}
                />
              </div>
            </CardContent>
          </Card>

          {questionFeedback === undefined ? null : (
            <Card>
              <CardContent className="space-y-4">
                <Alert
                  className={
                    questionFeedback.correct
                      ? "border-green-600 text-green-700 dark:text-green-400"
                      : "border-destructive text-destructive"
                  }
                >
                  <AlertTitle data-testid="verdict">
                    {questionFeedback.correct ? "Correct" : "Wrong"}
                  </AlertTitle>
                  <AlertDescription>
                    The answer is {questionFeedback.answer.join(", ")}.
                  </AlertDescription>
                </Alert>
                <Explanation data={questionFeedback} />
              </CardContent>
            </Card>
          )}

          <Card>
            <CardContent>
              <NoteEditor
                key={question.id}
                questionId={question.id}
                initial={mark.note}
                onSaved={(note) =>
                  setMarks((previous) => ({ ...previous, [question.id]: { ...mark, note } }))
                }
              />
            </CardContent>
          </Card>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <p
              className="text-xs text-muted-foreground pointer-coarse:invisible"
              data-testid="keyboard-hint"
            >
              Keys: A to F or 1 to 6 select,{" "}
              {isExam
                ? "Enter goes to the next question, M marks for review"
                : "Enter confirms and goes on"}
              , Shift+B bookmarks.
            </p>
            {isExam ? null : (
              <Button variant="ghost" onClick={() => void finish()} disabled={busy}>
                End session now
              </Button>
            )}
          </div>
        </div>

        {isExam ? (
          <aside className="space-y-4 lg:sticky lg:top-4 lg:self-start">
            <ExamNavigator
              questionIds={questions.map((entry) => entry.id)}
              current={index}
              answered={answeredIds}
              marked={markedIds}
              onSelect={goTo}
            />
            {confirmFinish ? (
              <Alert>
                <AlertTitle>Submit the exam?</AlertTitle>
                <AlertDescription className="space-y-3">
                  <p>
                    {questions.length - answeredIds.size === 0
                      ? "Every question is answered."
                      : questions.length - answeredIds.size === 1
                        ? "1 question is unanswered and counts as wrong."
                        : `${questions.length - answeredIds.size} questions are unanswered and count as wrong.`}
                  </p>
                  <div className="flex gap-2">
                    <Button size="sm" onClick={() => void finish()} disabled={busy}>
                      Submit
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => setConfirmFinish(false)}>
                      Keep going
                    </Button>
                  </div>
                </AlertDescription>
              </Alert>
            ) : (
              <Button className="w-full" onClick={() => setConfirmFinish(true)} disabled={busy}>
                Finish exam
              </Button>
            )}
          </aside>
        ) : null}
      </div>
    </section>
  );
}
