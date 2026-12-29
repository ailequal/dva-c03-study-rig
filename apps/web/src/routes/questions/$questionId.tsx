import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useState } from "react";

import { HtmlContent } from "@/components/html-content";
import { Explanation } from "@/components/quiz/explanation";
import { OptionList } from "@/components/quiz/option-list";
import { BookmarkButton, NoteEditor } from "@/components/quiz/question-tools";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatStudyDay, useTimeZone } from "@/lib/dates";
import { formatDateTime } from "@/lib/format";
import { requireId } from "@/lib/ids";
import { getQuestion, setBookmark } from "@/server/functions/questions";
import { pageTitle, useKit } from "@/lib/kit";

const STATE_LABELS = { new: "New", learning: "Learning", learned: "Learned" } as const;
const KIND_LABELS = {
  practice: "Practice",
  exam: "Exam",
  mistakes: "Mistakes review",
  review: "Due questions",
  recap: "Recap",
} as const;

export const Route = createFileRoute("/questions/$questionId")({
  loader: ({ params }) =>
    getQuestion({ data: { questionId: requireId("question", params.questionId) } }),
  head: (context) => pageTitle(context, context.params.questionId),
  component: KeyedQuestionPage,
});

/** Days between the last answer and the next review, such as "3 days". */
const reviewInterval = (review: { readonly lastDay: string; readonly dueOn: string }): string => {
  const days = Math.round((Date.parse(review.dueOn) - Date.parse(review.lastDay)) / 86_400_000);
  return `${days} ${days === 1 ? "day" : "days"}`;
};

/** The bookmark state belongs to one question, also when the route stays mounted for another one. */
function KeyedQuestionPage() {
  const { questionId } = Route.useParams();
  return <QuestionPage key={questionId} />;
}

function QuestionPage() {
  const kit = useKit();
  const timeZone = useTimeZone();
  const question = Route.useLoaderData();
  const router = useRouter();
  const [bookmarked, setBookmarked] = useState(question.mark.bookmarked);

  const toggleBookmark = async () => {
    const value = !bookmarked;
    setBookmarked(value);
    try {
      await setBookmark({ data: { questionId: question.id, bookmarked: value } });
      await router.invalidate();
    } catch {
      // Not saved: the button shows the stored state again.
      setBookmarked(!value);
    }
  };

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="mr-2 text-2xl font-semibold tracking-tight">{question.id}</h1>
        <Badge variant="secondary">{question.bankLabel}</Badge>
        <Badge variant="outline">{STATE_LABELS[question.progress.state]}</Badge>
        {question.status === "legacy" ? <Badge variant="destructive">Legacy</Badge> : null}
        <span className="ml-auto" />
        <BookmarkButton bookmarked={bookmarked} onToggle={() => void toggleBookmark()} />
      </div>
      <p className="text-sm text-muted-foreground">
        {question.group === null
          ? "Background knowledge: this question belongs to no item of the outline."
          : `${kit.group.label} ${question.group.id}: ${question.group.title}`}
      </p>

      <Card>
        <CardContent className="space-y-6">
          <HtmlContent html={question.stemHtml} />
          <OptionList
            options={question.options}
            selected={[]}
            onToggle={() => undefined}
            answer={question.answer}
            disabled
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Explanation</CardTitle>
        </CardHeader>
        <CardContent>
          <Explanation data={question} />
        </CardContent>
      </Card>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Your history</CardTitle>
          </CardHeader>
          <CardContent>
            {question.history.length === 0 ? (
              <p className="text-sm text-muted-foreground">Not answered yet.</p>
            ) : (
              <ol className="space-y-1 text-sm" data-testid="history">
                {question.history.map((entry) => (
                  <li key={`${entry.sessionId}-${entry.answeredAt}`} className="flex gap-3">
                    <span className={entry.correct ? "text-green-600" : "text-destructive"}>
                      {entry.correct ? "Correct" : "Wrong"}
                    </span>
                    <span>
                      {entry.selected.length === 0 ? "no answer" : entry.selected.join(", ")}
                    </span>
                    <span className="text-muted-foreground">{KIND_LABELS[entry.kind]}</span>
                    <span className="ml-auto text-muted-foreground">
                      {formatDateTime(entry.answeredAt, timeZone)}
                    </span>
                  </li>
                ))}
              </ol>
            )}
            {question.review === null ? null : (
              <p className="mt-3 text-sm text-muted-foreground" data-testid="next-review">
                Next review: {formatStudyDay(question.review.dueOn)},{" "}
                {reviewInterval(question.review)} after the last answer. A correct answer on that
                day moves it further out.
              </p>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardContent>
            <NoteEditor
              questionId={question.id}
              initial={question.mark.note}
              onSaved={() => void router.invalidate()}
            />
          </CardContent>
        </Card>
      </div>
    </section>
  );
}
