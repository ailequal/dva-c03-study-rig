/**
 * The study content, loaded once when the server starts.
 *
 * Questions are parsed by the content toolkit and their Markdown is rendered to
 * HTML here, so the pages receive ready HTML. Theory pages are rendered when
 * they are first requested, then kept.
 */
import {
  ContentRepository,
  NO_OBJECTIVE,
  buildCards,
  domainIdOf,
  formatProblem,
  groupIdOf,
  layout,
  loadBanks,
  loadBugs,
  loadCertification,
  loadMatchingSets,
  loadOutline,
  loadPaths,
  loadPuzzles,
  loadQuickPickItems,
  loadTheory,
  newCardOrder,
  parseCertification,
  parseOutline,
  recheckOf,
} from "@study-rig/content";
import type {
  CardType,
  Certification,
  Outline,
  StudyPath,
  TheoryCategory,
} from "@study-rig/content";
import { createRenderer } from "@study-rig/content/render";
import { readFile } from "node:fs/promises";

import { NodeServices } from "@effect/platform-node";
import { Context, Effect, Layer, Schema } from "effect";

import { AppConfig } from "../config";
import { examPlanOf } from "../domain/exam";
import type { ExamPlan } from "../domain/exam";
import { stepId } from "../domain/puzzles";

/** The prefix of a question bank, such as `Q`. */
export type Bank = string;

/** A question bank that the content holds. */
export interface CatalogBank {
  readonly prefix: Bank;
  readonly title: string;
}

export interface CatalogQuestion {
  readonly id: string;
  readonly bank: Bank;
  /** The title of the bank, from the certification file. */
  readonly bankLabel: string;
  readonly stemHtml: string;
  /** The first sentences of the stem as plain text, for lists. */
  readonly stemPreview: string;
  readonly options: ReadonlyArray<{ readonly letter: string; readonly html: string }>;
  readonly answer: ReadonlyArray<string>;
  readonly explanationHtml: string;
  readonly noteHtml: string | null;
  /** The ID of the outline objective, or `none` for a background question. */
  readonly objective: string;
  /** The ID of the domain, or null for background questions. */
  readonly domainId: string | null;
  /** The ID of the group, the tile of the home page, or null for background questions. */
  readonly groupId: string | null;
  readonly status: string;
  readonly background: boolean;
  /** Not legacy and not background. */
  readonly eligible: boolean;
  /** The stem contains a code or configuration block. */
  readonly hasSnippet: boolean;
  readonly topic: { readonly title: string; readonly key: string } | null;
  readonly reference: { readonly title: string; readonly url: string } | null;
}

export const CARD_TYPE_LABELS: Readonly<Record<CardType, string>> = {
  trap: "Exam trap",
  fact: "Fact or number",
  comparison: "Comparison",
};

/** A flashcard with its Markdown rendered to HTML. */
export interface CatalogCard {
  readonly id: string;
  readonly contentHash: string;
  readonly type: CardType;
  readonly topic: string;
  readonly topicTitle: string;
  readonly frontHtml: string;
  readonly frontDetail: string | null;
  readonly back: ReadonlyArray<{ readonly label: string | null; readonly html: string }>;
  readonly notesHtml: string | null;
}

/** An ordering puzzle with its Markdown rendered to HTML. Steps are in the correct order. */
export interface CatalogPuzzle {
  readonly id: string;
  readonly promptHtml: string;
  readonly steps: ReadonlyArray<{ readonly id: string; readonly html: string }>;
  readonly explanationHtml: string;
  readonly objective: string;
  readonly groupId: string;
  readonly topic: { readonly title: string; readonly key: string } | null;
  readonly reference: { readonly title: string; readonly url: string };
}

/**
 * A find-the-bug snippet with its Markdown rendered to HTML. `defect` and
 * `fixHtml` are the answer: they reach the browser only when the snippet is
 * solved or shown.
 */
export interface CatalogBug {
  readonly id: string;
  readonly promptHtml: string;
  /** Highlighted HTML of each code line, in order. */
  readonly lines: ReadonlyArray<string>;
  /** The defective line, counted from 1. */
  readonly defect: number;
  /** The corrected line, highlighted. */
  readonly fixHtml: string;
  readonly explanationHtml: string;
  readonly objective: string;
  readonly groupId: string;
  readonly topic: { readonly title: string; readonly key: string } | null;
  readonly reference: { readonly title: string; readonly url: string };
}

/** A quick pick item with its Markdown rendered to HTML. `answer` and `whyHtml` stay on the server until answered. */
export interface CatalogQuickPickItem {
  readonly id: string;
  readonly requirementHtml: string;
  /** In letter order. */
  readonly options: ReadonlyArray<{ readonly letter: string; readonly html: string }>;
  readonly answer: string;
  readonly whyHtml: string;
  readonly objective: string;
  readonly groupId: string;
  readonly topic: { readonly title: string; readonly key: string } | null;
  readonly reference: { readonly title: string; readonly url: string };
}

/**
 * A matching set with its Markdown rendered to HTML. `right[i]` pairs with
 * `left[i]`; items travel with opaque IDs, so the browser learns the pairs only
 * when the set is solved or its solution is shown.
 */
export interface CatalogMatchingSet {
  readonly id: string;
  readonly promptHtml: string;
  readonly columns: readonly [string, string];
  readonly left: ReadonlyArray<{ readonly id: string; readonly html: string }>;
  readonly right: ReadonlyArray<{ readonly id: string; readonly html: string }>;
  readonly explanationHtml: string;
  readonly objective: string;
  readonly groupId: string;
  readonly topic: { readonly title: string; readonly key: string } | null;
  readonly reference: { readonly title: string; readonly url: string };
}

/** A theory file as a topic of the flashcards. */
export interface CatalogTopic {
  readonly key: string;
  readonly title: string;
  readonly category: string;
  readonly priority: string;
  /** The IDs of the outline objectives that the theory file covers. */
  readonly objectives: ReadonlyArray<string>;
}

export interface TheoryPage {
  readonly key: string;
  readonly title: string;
  readonly category: string;
  readonly html: string;
  /** The second-level headings, for the outline of the page. */
  readonly sections: ReadonlyArray<{ readonly id: string; readonly title: string }>;
  /** The day the facts were last checked against the primary source. */
  readonly checkedOn: string;
  /** The day the page is due for its next check. */
  readonly dueOn: string;
}

/** The `h2` headings of rendered HTML, with their anchors. */
const sectionsOf = (html: string): TheoryPage["sections"] =>
  [...html.matchAll(/<h2 id="([^"]+)">([\s\S]*?)<\/h2>/g)].map((match) => ({
    id: match[1] ?? "",
    title: (match[2] ?? "")
      .replace(/<[^>]+>/g, "")
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&#x27;/g, "'"),
  }));

/** The requested theory page does not exist. */
export class TheoryNotFound extends Schema.TaggedError<TheoryNotFound>()("TheoryNotFound", {
  key: Schema.String,
}) {}

/** The requested question does not exist. */
export class QuestionNotFound extends Schema.TaggedError<QuestionNotFound>()("QuestionNotFound", {
  questionId: Schema.String,
}) {}

/** The content could not be loaded or rendered. */
export class CatalogError extends Schema.TaggedError<CatalogError>()("CatalogError", {
  reason: Schema.String,
}) {}

/** Plain text of the start of a stem: no code blocks, no Markdown marks, at most 160 characters. */
export const previewOf = (stem: string): string => {
  const text = stem
    .replace(/```[\s\S]*?```/g, " ")
    // Code spans keep their text, such as `delete_customer`. Emphasis marks go,
    // but an underscore inside a word stays.
    .replace(/`([^`]*)`|\*+|(?<!\w)_+|_+(?!\w)/g, (_mark, code?: string) => code ?? "")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
  return text.length <= 160 ? text : `${text.slice(0, 157).trimEnd()}...`;
};

/** The theory key of a theory file path, such as `branching/merge`. */
const theoryKeyOf = (path: string): string =>
  path.split("/").slice(-2).join("/").replace(/\.md$/, "");

/** The message of a content error, with every problem of a file on its own line. */
const reasonOf = (error: { readonly _tag: string; readonly message: string }): string =>
  "problems" in error && Array.isArray(error.problems) && "path" in error
    ? error.problems.map((problem) => `${String(error.path)}: ${String(problem)}`).join("\n")
    : error.message || error._tag;

/** The certification of a content root that has none yet: a name and one empty level. */
const PLACEHOLDER = [
  "id: no-certification",
  "name: No certification yet",
  "outline: { levels: [Topic] }",
  "exam: { simulation: false, questions: 1, minutes: 1, pass_percent: 70 }",
  "banks: [{ prefix: Q, file: questions.md, title: Questions }]",
  "theory: { categories: [{ id: notes, title: Notes }] }",
].join("\n");

/** The items that no problem names: an item that breaks a rule is left out of the application. */
const withoutBroken = <A extends { readonly id: string }>(
  items: ReadonlyArray<A>,
  problems: ReadonlyArray<{ readonly subject?: string | undefined }>,
): ReadonlyArray<A> => {
  const broken = new Set(problems.map((entry) => entry.subject));
  return items.filter((item) => !broken.has(item.id));
};

/**
 * The content of a root without a certification file, or with one that cannot
 * be used: nothing to study yet. `problems` holds what must be fixed first.
 */
const emptyContent = (problems: ReadonlyArray<string> = []) => {
  const { certification } = parseCertification(PLACEHOLDER, { questionsDir: layout.questions });
  if (certification === undefined) {
    throw new Error("The placeholder certification is not valid.");
  }
  return {
    ready: false as const,
    problems,
    certification,
    outline: parseOutline("", { levels: certification.levels, tileLevel: 1 }).outline,
    banks: { banks: [], problems: [] },
    theory: [],
    studyPaths: { paths: [], problems: [] },
    puzzles: { puzzles: [], problems: [] },
    bugs: { bugs: [], problems: [] },
    quickPickItems: { items: [], problems: [] },
    matchingSets: { sets: [], problems: [] },
  };
};

export class Catalog extends Context.Service<
  Catalog,
  {
    readonly questions: ReadonlyArray<CatalogQuestion>;
    readonly byId: ReadonlyMap<string, CatalogQuestion>;
    /**
     * False when the content root has no certification file yet, or one that
     * cannot be used. The catalog is then empty.
     */
    readonly ready: boolean;
    /** What stops the content from being used, as `file: message`. Empty when there is no file yet. */
    readonly contentProblems: ReadonlyArray<string>;
    readonly certification: Certification;
    readonly outline: Outline;
    /** The exam simulation of the certification: questions, minutes, pass mark, and the split per domain. */
    readonly exam: ExamPlan;
    /** The banks found in the content, in the order of the certification file. */
    readonly banks: ReadonlyArray<CatalogBank>;
    readonly bankTitle: (prefix: Bank) => string;
    /** The theory categories of the certification, in reading order. */
    readonly categories: ReadonlyArray<TheoryCategory>;
    readonly theory: (key: string) => Effect.Effect<TheoryPage, TheoryNotFound | CatalogError>;
    readonly cards: ReadonlyArray<CatalogCard>;
    readonly cardById: ReadonlyMap<string, CatalogCard>;
    /** Every card ID in the order in which new cards are introduced. */
    readonly newCardOrder: ReadonlyArray<string>;
    /** Theory files in index order. */
    readonly topics: ReadonlyArray<CatalogTopic>;
    readonly topicByKey: ReadonlyMap<string, CatalogTopic>;
    /** Study paths of `content/paths/`, sorted by file name. */
    readonly paths: ReadonlyArray<StudyPath>;
    /** Ordering puzzles, in ID order. Empty when the puzzle file is absent. */
    readonly puzzles: ReadonlyArray<CatalogPuzzle>;
    readonly puzzleById: ReadonlyMap<string, CatalogPuzzle>;
    /** Find-the-bug snippets, in ID order. Empty when the file is absent. */
    readonly bugs: ReadonlyArray<CatalogBug>;
    readonly bugById: ReadonlyMap<string, CatalogBug>;
    /** Quick pick items, in ID order. Empty when the file is absent. */
    readonly quickPickItems: ReadonlyArray<CatalogQuickPickItem>;
    readonly quickPickItemById: ReadonlyMap<string, CatalogQuickPickItem>;
    /** Matching sets, in ID order. Empty when the file is absent. */
    readonly matchingSets: ReadonlyArray<CatalogMatchingSet>;
    readonly matchingSetById: ReadonlyMap<string, CatalogMatchingSet>;
  }
>()("web/Catalog") {
  static readonly layer = Layer.effect(
    Catalog,
    Effect.gen(function* () {
      const config = yield* AppConfig;
      const renderer = yield* Effect.tryPromise({
        try: () => createRenderer(),
        catch: (error) => new CatalogError({ reason: `renderer: ${String(error)}` }),
      });
      const render = (markdown: string, sourcePath: string, inline = false) =>
        Effect.tryPromise({
          try: () => renderer.render(markdown, { sourcePath, inline }),
          catch: (error) => new CatalogError({ reason: `render ${sourcePath}: ${String(error)}` }),
        });

      const loaded = yield* Effect.gen(function* () {
        const certification = yield* loadCertification();
        const outline = yield* loadOutline(certification);
        const banks = yield* loadBanks(certification, outline);
        const theory = yield* loadTheory(certification);
        const studyPaths = yield* loadPaths(theory);
        const puzzles = yield* loadPuzzles(certification, outline);
        const bugs = yield* loadBugs(certification, outline);
        const quickPickItems = yield* loadQuickPickItems(certification, outline);
        const matchingSets = yield* loadMatchingSets(certification, outline);
        const none: ReadonlyArray<string> = [];
        return {
          ready: true as const,
          problems: none,
          certification,
          outline: outline.outline,
          banks: {
            problems: banks.problems,
            banks: banks.banks.map((entry) => ({
              ...entry,
              questions: withoutBroken(entry.questions, banks.problems),
            })),
          },
          theory,
          studyPaths,
          puzzles: { ...puzzles, puzzles: withoutBroken(puzzles.puzzles, puzzles.problems) },
          bugs: { ...bugs, bugs: withoutBroken(bugs.bugs, bugs.problems) },
          quickPickItems: {
            ...quickPickItems,
            items: withoutBroken(quickPickItems.items, quickPickItems.problems),
          },
          matchingSets: {
            ...matchingSets,
            sets: withoutBroken(matchingSets.sets, matchingSets.problems),
          },
        };
      }).pipe(
        Effect.provide(
          ContentRepository.layerAt(config.contentRoot).pipe(Layer.provide(NodeServices.layer)),
        ),
        // Without a certification file the application still starts, with an empty catalog.
        // A certification file or an outline that breaks a rule gives the same empty catalog
        // with the problems, so every page can say what to fix.
        Effect.catchTags({
          CertificationMissing: () => Effect.succeed(emptyContent()),
          CertificationError: (error) =>
            Effect.succeed(emptyContent(error.problems.map((entry) => `${error.path}: ${entry}`))),
          OutlineError: (error) =>
            Effect.succeed(emptyContent(error.problems.map((entry) => `${error.path}: ${entry}`))),
        }),
        Effect.mapError((error) => new CatalogError({ reason: reasonOf(error) })),
      );
      if (loaded.problems.length > 0) {
        yield* Effect.logError(
          `The content cannot be used: ${loaded.problems.length} problems. Run just check-content.`,
          loaded.problems,
        );
      }
      if (loaded.banks.problems.length > 0) {
        yield* Effect.logWarning(
          `The question banks have ${loaded.banks.problems.length} problems. The questions they name are left out. Run just check-questions.`,
          loaded.banks.problems.slice(0, 5).map(formatProblem),
        );
      }

      const theoryByKey = new Map(loaded.theory.map((file) => [file.key, file]));
      const { certification, outline } = loaded;
      const questions: Array<CatalogQuestion> = [];
      for (const { bank, questions: inBank } of loaded.banks.banks) {
        for (const question of inBank) {
          const background = question.objective === NO_OBJECTIVE;
          const options = yield* Effect.forEach(
            Object.entries(question.options),
            ([letter, text]) =>
              Effect.map(render(text, bank.file, true), (html) => ({ letter, html })),
          );
          questions.push({
            id: question.id,
            bank: question.bank,
            bankLabel: bank.title,
            stemHtml: yield* render(question.stem, bank.file),
            stemPreview: previewOf(question.stem),
            options,
            answer: question.answer,
            explanationHtml: yield* render(question.explanation, bank.file),
            noteHtml:
              question.note === null || question.note === ""
                ? null
                : yield* render(question.note, bank.file),
            objective: question.objective,
            domainId: background ? null : domainIdOf(question.objective),
            groupId: background ? null : groupIdOf(outline, question.objective),
            status: question.status,
            background,
            eligible: !background && question.status !== "legacy",
            hasSnippet: /^```/m.test(question.stem),
            topic:
              question.topic === null || !theoryByKey.has(theoryKeyOf(question.topic.path))
                ? null
                : { title: question.topic.title, key: theoryKeyOf(question.topic.path) },
            reference: question.reference,
          });
        }
      }

      if (loaded.studyPaths.problems.length > 0) {
        yield* Effect.logWarning(
          `The study paths have ${loaded.studyPaths.problems.length} problems. Run just check-docs.`,
          loaded.studyPaths.problems.slice(0, 5).map(formatProblem),
        );
      }
      if (loaded.puzzles.problems.length > 0) {
        yield* Effect.logWarning(
          `The ordering puzzles have ${loaded.puzzles.problems.length} problems. Run just check-questions.`,
          loaded.puzzles.problems.slice(0, 5).map(formatProblem),
        );
      }
      const puzzles = yield* Effect.forEach(loaded.puzzles.puzzles, (puzzle) =>
        Effect.gen(function* () {
          const topicKey = theoryKeyOf(puzzle.topic.path);
          const result: CatalogPuzzle = {
            id: puzzle.id,
            promptHtml: yield* render(puzzle.prompt, layout.puzzles),
            steps: yield* Effect.forEach(puzzle.steps, (step) =>
              Effect.map(render(step, layout.puzzles, true), (html) => ({
                id: stepId(puzzle.id, step),
                html,
              })),
            ),
            explanationHtml: yield* render(puzzle.explanation, layout.puzzles),
            objective: puzzle.objective,
            groupId: groupIdOf(outline, puzzle.objective),
            topic: theoryByKey.has(topicKey) ? { title: puzzle.topic.title, key: topicKey } : null,
            reference: puzzle.reference,
          };
          return result;
        }),
      );
      if (loaded.bugs.problems.length > 0) {
        yield* Effect.logWarning(
          `The find-the-bug snippets have ${loaded.bugs.problems.length} problems. Run just check-questions.`,
          loaded.bugs.problems.slice(0, 5).map(formatProblem),
        );
      }
      const bugs = yield* Effect.forEach(loaded.bugs.bugs, (bug) =>
        Effect.gen(function* () {
          const topicKey = theoryKeyOf(bug.topic.path);
          const highlight = (code: ReadonlyArray<string>) =>
            Effect.try({
              try: () => renderer.highlightLines(code, bug.language),
              catch: (error) =>
                new CatalogError({ reason: `highlight ${bug.id}: ${String(error)}` }),
            });
          const result: CatalogBug = {
            id: bug.id,
            promptHtml: yield* render(bug.prompt, layout.bugs),
            lines: yield* highlight(bug.code),
            defect: bug.defect,
            fixHtml: (yield* highlight([bug.fix]))[0] ?? "",
            explanationHtml: yield* render(bug.explanation, layout.bugs),
            objective: bug.objective,
            groupId: groupIdOf(outline, bug.objective),
            topic: theoryByKey.has(topicKey) ? { title: bug.topic.title, key: topicKey } : null,
            reference: bug.reference,
          };
          return result;
        }),
      );
      if (loaded.quickPickItems.problems.length > 0) {
        yield* Effect.logWarning(
          `The quick pick items have ${loaded.quickPickItems.problems.length} problems. Run just check-questions.`,
          loaded.quickPickItems.problems.slice(0, 5).map(formatProblem),
        );
      }
      const quickPickItems = yield* Effect.forEach(loaded.quickPickItems.items, (item) =>
        Effect.gen(function* () {
          const topicKey = theoryKeyOf(item.topic.path);
          const result: CatalogQuickPickItem = {
            id: item.id,
            requirementHtml: yield* render(item.requirement, layout.quickPick, true),
            options: yield* Effect.forEach(item.options, (option) =>
              Effect.map(render(option.text, layout.quickPick, true), (html) => ({
                letter: option.letter,
                html,
              })),
            ),
            answer: item.answer,
            whyHtml: yield* render(item.why, layout.quickPick),
            objective: item.objective,
            groupId: groupIdOf(outline, item.objective),
            topic: theoryByKey.has(topicKey) ? { title: item.topic.title, key: topicKey } : null,
            reference: item.reference,
          };
          return result;
        }),
      );
      if (loaded.matchingSets.problems.length > 0) {
        yield* Effect.logWarning(
          `The matching sets have ${loaded.matchingSets.problems.length} problems. Run just check-questions.`,
          loaded.matchingSets.problems.slice(0, 5).map(formatProblem),
        );
      }
      const matchingSets = yield* Effect.forEach(loaded.matchingSets.sets, (set) =>
        Effect.gen(function* () {
          const topicKey = theoryKeyOf(set.topic.path);
          const cell = (side: "L" | "R", text: string) =>
            Effect.map(render(text, layout.matching, true), (html) => ({
              id: stepId(set.id, `${side}:${text}`),
              html,
            }));
          const result: CatalogMatchingSet = {
            id: set.id,
            promptHtml: yield* render(set.prompt, layout.matching),
            columns: [
              yield* render(set.columns[0], layout.matching, true),
              yield* render(set.columns[1], layout.matching, true),
            ],
            left: yield* Effect.forEach(set.pairs, (pair) => cell("L", pair.left)),
            right: yield* Effect.forEach(set.pairs, (pair) => cell("R", pair.right)),
            explanationHtml: yield* render(set.explanation, layout.matching),
            objective: set.objective,
            groupId: groupIdOf(outline, set.objective),
            topic: theoryByKey.has(topicKey) ? { title: set.topic.title, key: topicKey } : null,
            reference: set.reference,
          };
          return result;
        }),
      );
      const cardSet = buildCards(loaded.theory);
      if (cardSet.problems.length > 0) {
        yield* Effect.logWarning(
          `The flashcards have ${cardSet.problems.length} problems. Run just check-docs.`,
          cardSet.problems.slice(0, 5).map(formatProblem),
        );
      }
      const cards = yield* Effect.forEach(
        cardSet.cards,
        (card) =>
          Effect.gen(function* () {
            const catalogCard: CatalogCard = {
              id: card.id,
              contentHash: card.contentHash,
              type: card.type,
              topic: card.topic,
              topicTitle: card.topicTitle,
              frontHtml: yield* render(card.front, card.sourcePath, true),
              frontDetail: card.frontDetail,
              back: yield* Effect.forEach(card.back, (line) =>
                Effect.map(render(line.text, card.sourcePath, true), (html) => ({
                  label: line.label,
                  html,
                })),
              ),
              notesHtml:
                card.notes === null ? null : yield* render(card.notes, card.sourcePath, true),
            };
            return catalogCard;
          }),
        { concurrency: 16 },
      );
      const priorityOf = new Map(loaded.theory.map((file) => [file.key, file.meta.priority]));
      // The theory files arrive sorted for the index: category, priority, then title.
      const topics: ReadonlyArray<CatalogTopic> = loaded.theory.map((file) => ({
        key: file.key,
        title: file.meta.title,
        category: file.category,
        priority: file.meta.priority,
        objectives: file.meta.outline,
      }));

      const theoryCache = new Map<string, TheoryPage>();
      const theory = (key: string) =>
        Effect.gen(function* () {
          const cached = theoryCache.get(key);
          if (cached !== undefined) {
            return cached;
          }
          const file = theoryByKey.get(key);
          if (file === undefined) {
            return yield* new TheoryNotFound({ key });
          }
          const text = yield* Effect.tryPromise({
            try: () => readFile(`${config.contentRoot}/${file.path}`, "utf8"),
            catch: (error) => new CatalogError({ reason: `read ${file.path}: ${String(error)}` }),
          });
          const body = text.replace(/^---\n[\s\S]*?\n---\n/, "");
          const html = yield* render(body, file.path);
          const page: TheoryPage = {
            key,
            title: file.meta.title,
            category: file.category,
            html,
            sections: sectionsOf(html),
            // The schedule does not depend on the day it is read on.
            checkedOn: file.meta.last_verified,
            dueOn: recheckOf(file.meta, file.meta.last_verified, certification.recheckDays).dueOn,
          };
          theoryCache.set(key, page);
          return page;
        });

      yield* Effect.logInfo(
        `Catalog loaded: ${questions.length} questions, ${loaded.theory.length} theory files, ${cards.length} cards`,
      );
      const banks = loaded.banks.banks.map(({ bank }) => ({
        prefix: bank.prefix,
        title: bank.title,
      }));
      const bankTitles = new Map(banks.map((bank) => [bank.prefix, bank.title]));
      return Catalog.of({
        ready: loaded.ready,
        contentProblems: loaded.problems,
        certification,
        questions,
        byId: new Map(questions.map((question) => [question.id, question])),
        outline,
        exam: examPlanOf(certification, outline),
        banks,
        bankTitle: (prefix) => bankTitles.get(prefix) ?? prefix,
        categories: certification.categories,
        theory,
        cards,
        cardById: new Map(cards.map((card) => [card.id, card])),
        newCardOrder: newCardOrder(cardSet.cards, (topic) => priorityOf.get(topic) ?? "low").map(
          (card) => card.id,
        ),
        topics,
        topicByKey: new Map(topics.map((topic) => [topic.key, topic])),
        paths: loaded.studyPaths.paths,
        puzzles,
        puzzleById: new Map(puzzles.map((puzzle) => [puzzle.id, puzzle])),
        bugs,
        bugById: new Map(bugs.map((bug) => [bug.id, bug])),
        quickPickItems,
        quickPickItemById: new Map(quickPickItems.map((item) => [item.id, item])),
        matchingSets,
        matchingSetById: new Map(matchingSets.map((set) => [set.id, set])),
      });
    }),
  );
}
