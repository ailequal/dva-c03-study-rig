/**
 * Theory files: one Markdown file per topic, with YAML frontmatter and the
 * level-2 sections that the certification file sets.
 */
import { Result, Schema } from "effect";
import { parse as parseYaml } from "yaml";

import { COMPARISON_SECTION } from "./certification.ts";
import type { TheoryCategory } from "./certification.ts";
import { level2Sections, splitFrontmatter } from "./markdown.ts";

/** Frontmatter keys every theory file must have. */
export const THEORY_KEYS = [
  "title",
  "category",
  "subjects",
  "outline",
  "priority",
  "last_verified",
] as const;

/** The key that is required as well when the certification lists exam versions. */
export const VERSIONS_KEY = "exam_versions";

/** Sections that a theory file may leave out. */
export const OPTIONAL_SECTIONS: ReadonlySet<string> = new Set([COMPARISON_SECTION]);

export const PRIORITIES = ["high", "medium", "low"] as const;

const OutlineId = Schema.String.pipe(Schema.check(Schema.isPattern(/^\d+(\.\d+)*$/)));

/** A calendar date such as `2026-12-09`. */
const IsoDate = Schema.String.pipe(Schema.check(Schema.isPattern(/^\d{4}-\d{2}-\d{2}$/)));

/** The frontmatter of a theory file, as written in the file. */
export const TheoryMeta = Schema.Struct({
  title: Schema.NonEmptyString,
  category: Schema.String,
  /** What the file is about, such as the commands or products it covers. May be empty. */
  subjects: Schema.Array(Schema.String),
  /** The exam versions the file applies to. Used only when the certification lists versions. */
  exam_versions: Schema.optionalKey(Schema.Array(Schema.String)),
  /** The IDs of the outline objectives that the file covers. */
  outline: Schema.Array(OutlineId),
  priority: Schema.Literals(PRIORITIES),
  last_verified: IsoDate,
  /** Days between rechecks, for a file about something that changes faster or slower than usual. */
  recheck_days: Schema.optionalKey(
    Schema.Int.pipe(Schema.check(Schema.isBetween({ minimum: 7, maximum: 365 }))),
  ),
});
export type TheoryMeta = typeof TheoryMeta.Type;

const decodeMeta = Schema.decodeUnknownResult(TheoryMeta);

/** A theory file after parsing. */
export interface TheoryFile {
  /** Path relative to the content root. */
  readonly path: string;
  /** Category folder and file name without extension, for example `branching/merge`. */
  readonly key: string;
  readonly category: string;
  /** File name, for example `merge.md`. */
  readonly name: string;
  readonly meta: TheoryMeta;
  /** Level-2 sections: heading to trimmed content. */
  readonly sections: ReadonlyMap<string, string>;
}

/** The outcome of reading the frontmatter of a theory file. */
export type FrontmatterResult =
  | { readonly _tag: "Missing" }
  | { readonly _tag: "InvalidYaml"; readonly message: string }
  | { readonly _tag: "Parsed"; readonly data: Record<string, unknown>; readonly body: string };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

/** Parses the frontmatter block as YAML, without validating its fields. */
export const readFrontmatter = (text: string): FrontmatterResult => {
  const { frontmatter, body } = splitFrontmatter(text);
  if (frontmatter === null) {
    return { _tag: "Missing" };
  }
  try {
    const data: unknown = parseYaml(frontmatter);
    if (!isRecord(data)) {
      return { _tag: "InvalidYaml", message: "frontmatter is not a mapping" };
    }
    return { _tag: "Parsed", data, body };
  } catch (error) {
    return {
      _tag: "InvalidYaml",
      message: error instanceof Error ? (error.message.split("\n")[0] ?? "") : String(error),
    };
  }
};

/** Validates parsed frontmatter against the schema. Returns an error message on failure. */
export const validateMeta = (data: Record<string, unknown>): Result.Result<TheoryMeta, string> =>
  Result.mapError(decodeMeta(data), (error) => error.message.replace(/\s+/g, " "));

/**
 * Parses a theory file. Returns `undefined` when its frontmatter is missing or
 * invalid: the checks report those cases.
 */
export const parseTheoryFile = (path: string, text: string): TheoryFile | undefined => {
  const parts = path.split("/");
  const name = parts.at(-1) ?? "";
  const category = parts.at(-2) ?? "";
  const frontmatter = readFrontmatter(text);
  if (frontmatter._tag !== "Parsed") {
    return undefined;
  }
  const meta = validateMeta(frontmatter.data);
  if (Result.isFailure(meta)) {
    return undefined;
  }
  return {
    path,
    key: `${category}/${name.replace(/\.md$/, "")}`,
    category,
    name,
    meta: meta.success,
    sections: level2Sections(frontmatter.body),
  };
};

/** Sort order of the theory index and the cheatsheets: category, priority, then title. */
export const compareTheoryFiles = (categories: ReadonlyArray<TheoryCategory>) => {
  const categoryIndex = (category: string): number => {
    const index = categories.findIndex((entry) => entry.id === category);
    return index === -1 ? categories.length : index;
  };
  return (left: TheoryFile, right: TheoryFile): number => {
    const byCategory = categoryIndex(left.category) - categoryIndex(right.category);
    if (byCategory !== 0) {
      return byCategory;
    }
    const byPriority =
      PRIORITIES.indexOf(left.meta.priority) - PRIORITIES.indexOf(right.meta.priority);
    if (byPriority !== 0) {
      return byPriority;
    }
    const leftTitle = left.meta.title.toLowerCase();
    const rightTitle = right.meta.title.toLowerCase();
    return leftTitle < rightTitle ? -1 : leftTitle > rightTitle ? 1 : 0;
  };
};

/** Whether a string is a real calendar date in the `YYYY-MM-DD` form. */
export const isCalendarDate = (day: string): boolean => {
  const time = Date.parse(`${day}T00:00:00Z`);
  return !Number.isNaN(time) && new Date(time).toISOString().slice(0, 10) === day;
};

const addDays = (day: string, days: number): string =>
  new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

/** When a theory file was checked against the primary source, and when it is due again. */
export interface Recheck {
  readonly checkedOn: string;
  readonly every: number;
  readonly dueOn: string;
  /** True from `dueOn` on. */
  readonly due: boolean;
}

/** The recheck schedule of a theory file on `today` (`YYYY-MM-DD`). */
export const recheckOf = (meta: TheoryMeta, today: string, defaultDays: number): Recheck => {
  const every = meta.recheck_days ?? defaultDays;
  const dueOn = addDays(meta.last_verified, every);
  return { checkedOn: meta.last_verified, every, dueOn, due: today >= dueOn };
};
