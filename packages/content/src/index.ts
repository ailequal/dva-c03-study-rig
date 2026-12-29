/**
 * Content toolkit: parsers, checks, and generators for the study content.
 *
 * The web application loads the content through these functions and the
 * `ContentRepository` service. The CLI in `cli.ts` uses the same functions.
 */
export {
  COMPARISON_SECTION,
  DEFAULT_APP_TITLE,
  FACTS_SECTION,
  FIXED_SECTIONS,
  MAX_OUTLINE_LEVELS,
  REFERENCES_SECTION,
  TRAPS_SECTION,
  parseCertification,
  splitByWeight,
} from "./certification.ts";
export type {
  BankDefinition,
  Certification,
  LinkRewrite,
  OutlineLevel,
  TheoryCategory,
} from "./certification.ts";
export { layout, topicLinkPrefix } from "./layout.ts";
export {
  BACKGROUND,
  NO_OBJECTIVE,
  ancestorId,
  domainIdOf,
  groupIdOf,
  indexOutline,
  isWithin,
  levelOfId,
  parseOutline,
  pathOf,
} from "./outline.ts";
export type { Domain, Outline, OutlineIndex, OutlineNode } from "./outline.ts";
export { formatProblem } from "./problem.ts";
export type { Problem } from "./problem.ts";
export { DEFAULT_STATUS, STATUSES, matchesSelector, parseBank, splitBlocks } from "./questions.ts";
export type { Question, QuestionBlock } from "./questions.ts";
export { allQuestions, domainCounts, formatWeight, groupCounts } from "./reports.ts";
export type { LoadedBank } from "./reports.ts";
export { PRIORITIES, compareTheoryFiles, parseTheoryFile, recheckOf } from "./theory.ts";
export type { Recheck, TheoryFile, TheoryMeta } from "./theory.ts";
export {
  ContentReadError,
  ContentRepository,
  ContentWriteError,
  repositoryRoot,
} from "./repository.ts";
export {
  CertificationError,
  CertificationMissing,
  OutlineError,
  loadBanks,
  loadBugs,
  loadCertification,
  loadMatchingSets,
  loadOutline,
  loadPaths,
  loadPuzzles,
  loadQuickPickItems,
  loadTheory,
} from "./load.ts";
export { MAX_STEPS, MIN_STEPS, parsePuzzles } from "./puzzles.ts";
export type { Puzzle } from "./puzzles.ts";
export { BUG_FIELDS, MAX_LINES, MIN_LINES, PLAIN_LANGUAGE, parseBugs } from "./bugs.ts";
export type { Bug, BugLanguage } from "./bugs.ts";
export {
  MAX_OPTION,
  MAX_REQUIREMENT,
  QUICK_PICK_FIELDS,
  parseQuickPickItems,
} from "./quick-pick.ts";
export type { QuickPickItem } from "./quick-pick.ts";
export { MATCHING_FIELDS, MAX_CELL, MAX_PAIRS, MIN_PAIRS, parseMatchingSets } from "./matching.ts";
export type { MatchingSet } from "./matching.ts";
export { HIGHLIGHT_LANGUAGES } from "./languages.ts";
export type { HighlightLanguage } from "./languages.ts";
export { META_FIELDS } from "./exercise.ts";
export type { ExerciseMeta } from "./exercise.ts";
export { isPathFile, parsePathFile, pathTopics } from "./paths.ts";
export type { PathStage, PathTopic, StudyPath } from "./paths.ts";
export {
  CARD_TYPES,
  buildCards,
  cardId,
  cardsOfFile,
  countByType,
  newCardOrder,
  normalizeText,
  parseTables,
} from "./cards.ts";
export type { Card, CardLine, CardSet, CardType, MarkdownTable, SkippedCard } from "./cards.ts";
