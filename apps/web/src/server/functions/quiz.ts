import { formatWeight, isWithin } from "@study-rig/content";
import { createServerFn } from "@tanstack/react-start";
import { Effect, Schema } from "effect";

import { ID_PATTERNS } from "../../lib/ids";
import { Catalog } from "../services/catalog";
import { NO_MARK, ProgressStore } from "../services/progress";
import type { QuestionMark } from "../services/progress";
import { Quiz, QuizConfig } from "../services/quiz";
import { SettingsStore } from "../services/settings";
import { runServer } from "./run";

const SessionId = Schema.String.pipe(Schema.check(Schema.isPattern(ID_PATTERNS.session)));
const QuestionId = Schema.String.pipe(Schema.check(Schema.isPattern(ID_PATTERNS.question)));

/** Domains, groups with their question counts, the due questions, and the defaults of the setup form. */
export const getQuizSetup = createServerFn({ method: "GET" }).handler(() =>
  runServer(
    Effect.gen(function* () {
      const catalog = yield* Catalog;
      const settings = yield* (yield* SettingsStore).get;
      const eligible = catalog.questions.filter((question) => question.eligible);
      const review = yield* Quiz.use((quiz) => quiz.reviewSummary);
      const openExam = yield* Quiz.use((quiz) => quiz.openExam);
      return {
        review,
        openExam,
        banks: catalog.banks,
        defaultBank: settings.defaultBank,
        /** Questions of the exam simulation per domain, in outline order. */
        examSplit: catalog.exam.distribution.map(([domain, count]) => ({ domain, count })),
        includeBackground: settings.includeBackground,
        /** True when a question shows a block of code or other set text. The form then offers a filter for them. */
        hasSnippets: catalog.questions.some((question) => question.hasSnippet),
        domains: catalog.outline.domains.map((domain) => ({
          id: domain.id,
          title: domain.title,
          weight: formatWeight(domain),
          groups: catalog.outline.groups
            .filter((group) => isWithin(group.id, domain.id))
            .map((group) => ({
              id: group.id,
              title: group.title,
              /** Eligible questions per bank, so the form can show the count of the chosen set. */
              questions: Object.fromEntries(
                catalog.banks.map((bank) => [
                  bank.prefix,
                  eligible.filter(
                    (question) => question.groupId === group.id && question.bank === bank.prefix,
                  ).length,
                ]),
              ),
            })),
        })),
      };
    }),
  ),
);

export const countQuestions = createServerFn({ method: "POST" })
  .validator(Schema.toStandardSchemaV1(QuizConfig))
  .handler(({ data }) => runServer(Quiz.use((quiz) => quiz.count(data))));

export const createSession = createServerFn({ method: "POST" })
  .validator(Schema.toStandardSchemaV1(QuizConfig))
  .handler(({ data }) => runServer(Quiz.use((quiz) => quiz.create(data))));

/** A session with, for each of its questions, the group name, the bookmark, and the note. */
export const getSession = createServerFn({ method: "GET" })
  .validator(Schema.toStandardSchemaV1(Schema.Struct({ sessionId: SessionId })))
  .handler(({ data }) =>
    runServer(
      Effect.gen(function* () {
        const session = yield* Quiz.use((quiz) => quiz.get(data.sessionId));
        const catalog = yield* Catalog;
        const marks = yield* ProgressStore.use((store) => store.marks);
        const groupTitles: Record<string, string> = {};
        for (const group of catalog.outline.groups) {
          groupTitles[group.id] = group.title;
        }
        const questionMarks: Record<string, QuestionMark> = {};
        for (const question of session.questions) {
          questionMarks[question.id] = marks.get(question.id) ?? NO_MARK;
        }
        return { ...session, groupTitles, marks: questionMarks };
      }),
    ),
  );

export const submitAnswer = createServerFn({ method: "POST" })
  .validator(
    Schema.toStandardSchemaV1(
      Schema.Struct({
        sessionId: SessionId,
        questionId: QuestionId,
        selected: Schema.Array(Schema.Literals(["A", "B", "C", "D", "E", "F"])).pipe(
          Schema.check(Schema.isMaxLength(6)),
        ),
        durationMs: Schema.Int.pipe(Schema.check(Schema.isGreaterThanOrEqualTo(0))),
      }),
    ),
  )
  .handler(({ data }) => runServer(Quiz.use((quiz) => quiz.answer(data))));

export const setMarked = createServerFn({ method: "POST" })
  .validator(
    Schema.toStandardSchemaV1(
      Schema.Struct({ sessionId: SessionId, questionId: QuestionId, marked: Schema.Boolean }),
    ),
  )
  .handler(({ data }) => runServer(Quiz.use((quiz) => quiz.setMarked(data))));

export const finishSession = createServerFn({ method: "POST" })
  .validator(Schema.toStandardSchemaV1(Schema.Struct({ sessionId: SessionId })))
  .handler(({ data }) => runServer(Quiz.use((quiz) => quiz.finish(data.sessionId))));

export const getResult = createServerFn({ method: "GET" })
  .validator(Schema.toStandardSchemaV1(Schema.Struct({ sessionId: SessionId })))
  .handler(({ data }) => runServer(Quiz.use((quiz) => quiz.result(data.sessionId))));
