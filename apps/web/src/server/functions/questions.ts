import { createServerFn } from "@tanstack/react-start";
import { Effect, Schema } from "effect";

import { ID_PATTERNS } from "../../lib/ids";
import { NEW_QUESTION } from "../domain/mastery";
import { Catalog, QuestionNotFound } from "../services/catalog";
import { ProgressStore } from "../services/progress";
import { Quiz } from "../services/quiz";
import { runServer } from "./run";

const QuestionId = Schema.String.pipe(Schema.check(Schema.isPattern(ID_PATTERNS.question)));

/** One question with its answer, explanation, history, bookmark, and note. */
export const getQuestion = createServerFn({ method: "GET" })
  .validator(Schema.toStandardSchemaV1(Schema.Struct({ questionId: QuestionId })))
  .handler(({ data }) =>
    runServer(
      Effect.gen(function* () {
        const catalog = yield* Catalog;
        const progressStore = yield* ProgressStore;
        const question = catalog.byId.get(data.questionId);
        if (question === undefined) {
          return yield* new QuestionNotFound({ questionId: data.questionId });
        }
        const group = catalog.outline.groups.find((entry) => entry.id === question.groupId);
        return {
          id: question.id,
          bankLabel: question.bankLabel,
          stemHtml: question.stemHtml,
          options: question.options,
          answer: question.answer,
          explanationHtml: question.explanationHtml,
          noteHtml: question.noteHtml,
          status: question.status,
          group: group === undefined ? null : { id: group.id, title: group.title },
          topic: question.topic,
          reference: question.reference,
          progress: (yield* progressStore.progress).get(question.id) ?? NEW_QUESTION,
          history: yield* progressStore.history(question.id),
          review: (yield* Quiz.use((quiz) => quiz.schedules)).get(question.id) ?? null,
          mark: yield* progressStore.mark(question.id),
        };
      }),
    ),
  );

export const setBookmark = createServerFn({ method: "POST" })
  .validator(
    Schema.toStandardSchemaV1(
      Schema.Struct({ questionId: QuestionId, bookmarked: Schema.Boolean }),
    ),
  )
  .handler(({ data }) =>
    runServer(ProgressStore.use((store) => store.setBookmark(data.questionId, data.bookmarked))),
  );

export const saveNote = createServerFn({ method: "POST" })
  .validator(
    Schema.toStandardSchemaV1(
      Schema.Struct({
        questionId: QuestionId,
        note: Schema.String.pipe(Schema.check(Schema.isMaxLength(4000))),
      }),
    ),
  )
  .handler(({ data }) =>
    runServer(ProgressStore.use((store) => store.saveNote(data.questionId, data.note))),
  );
