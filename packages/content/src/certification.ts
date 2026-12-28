/**
 * The certification file, `content/certification.yaml`: the one place that
 * describes the exam of this repository. The toolkit and the application read
 * every exam value from it: names, the levels of the outline, the exam
 * simulation, the question banks, the theory categories, and the exercises.
 */
import { Result, Schema } from "effect";
import { parse as parseYaml } from "yaml";

/** The most levels an exam outline can have. */
export const MAX_OUTLINE_LEVELS = 4;

/** Sections that every theory file has, after the sections of the certification. */
export const FACTS_SECTION = "Facts and numbers";
export const TRAPS_SECTION = "Exam traps and tips";
export const COMPARISON_SECTION = "Compared with";
export const REFERENCES_SECTION = "References";

/** The fixed sections, in the order they close a theory file. */
export const FIXED_SECTIONS = [
  FACTS_SECTION,
  TRAPS_SECTION,
  COMPARISON_SECTION,
  REFERENCES_SECTION,
] as const;

/** The sections before the fixed ones, when the certification names none. */
export const DEFAULT_SECTIONS: ReadonlyArray<string> = ["Core concepts", "Details"];

/** ID prefixes of the exercise files. A question bank cannot use them. */
export const EXERCISE_PREFIXES: ReadonlyArray<string> = ["ORD", "BUG", "MAT", "QP"];

export const DEFAULT_APP_TITLE = "study-rig";
export const DEFAULT_RECHECK_DAYS = 90;
export const DEFAULT_PRIMARY_SOURCE = "the primary source";
export const DEFAULT_QUICK_PICK_TITLE = "Quick pick";

const LevelInput = Schema.Union([
  Schema.String,
  Schema.Struct({ label: Schema.String, plural: Schema.optionalKey(Schema.String) }),
]);

/** The certification file as written. Rules beyond the shape are in `parseCertification`. */
const CertificationInput = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  code: Schema.optionalKey(Schema.String),
  vendor: Schema.optionalKey(Schema.String),
  app_title: Schema.optionalKey(Schema.String),
  content_version: Schema.optionalKey(Schema.String),
  draft: Schema.optionalKey(Schema.Boolean),
  outline: Schema.Struct({
    levels: Schema.Array(LevelInput),
    tile_level: Schema.optionalKey(Schema.Int),
  }),
  exam: Schema.Struct({
    simulation: Schema.optionalKey(Schema.Boolean),
    questions: Schema.Int,
    minutes: Schema.Int,
    pass_percent: Schema.Number,
    distribution: Schema.optionalKey(Schema.Record(Schema.String, Schema.Int)),
  }),
  banks: Schema.Array(
    Schema.Struct({
      prefix: Schema.String,
      file: Schema.String,
      title: Schema.String,
      required: Schema.optionalKey(Schema.Boolean),
    }),
  ),
  theory: Schema.Struct({
    categories: Schema.Array(Schema.Struct({ id: Schema.String, title: Schema.String })),
    sections: Schema.optionalKey(Schema.Array(Schema.String)),
    versions: Schema.optionalKey(Schema.Array(Schema.String)),
    recheck_days: Schema.optionalKey(Schema.Int),
    primary_source: Schema.optionalKey(Schema.String),
  }),
  exercises: Schema.optionalKey(
    Schema.Struct({
      ordering: Schema.optionalKey(Schema.Boolean),
      find_the_bug: Schema.optionalKey(Schema.Boolean),
      matching: Schema.optionalKey(Schema.Boolean),
      quick_pick: Schema.optionalKey(Schema.Boolean),
      quick_pick_title: Schema.optionalKey(Schema.String),
    }),
  ),
  checks: Schema.optionalKey(
    Schema.Struct({
      forbid_dashes: Schema.optionalKey(Schema.Boolean),
      link_rewrites: Schema.optionalKey(
        Schema.Array(Schema.Struct({ from: Schema.String, to: Schema.String })),
      ),
    }),
  ),
});

const decodeInput = Schema.decodeUnknownResult(CertificationInput);

/**
 * The keys the file may hold, by the path of the mapping they are in. A `[]`
 * ends the path of the entries of a list.
 */
const KNOWN_KEYS: Readonly<Record<string, ReadonlyArray<string>>> = {
  "": [
    "id",
    "name",
    "code",
    "vendor",
    "app_title",
    "content_version",
    "draft",
    "outline",
    "exam",
    "banks",
    "theory",
    "exercises",
    "checks",
  ],
  outline: ["levels", "tile_level"],
  "outline.levels[]": ["label", "plural"],
  exam: ["simulation", "questions", "minutes", "pass_percent", "distribution"],
  "banks[]": ["prefix", "file", "title", "required"],
  theory: ["categories", "sections", "versions", "recheck_days", "primary_source"],
  "theory.categories[]": ["id", "title"],
  exercises: ["ordering", "find_the_bug", "matching", "quick_pick", "quick_pick_title"],
  checks: ["forbid_dashes", "link_rewrites"],
  "checks.link_rewrites[]": ["from", "to"],
};

/** One level of the exam outline, as the certification calls it. */
export interface OutlineLevel {
  /** For example `Domain`. */
  readonly label: string;
  /** For example `Domains`. */
  readonly plural: string;
}

/** A question bank file and the prefix of its question IDs. */
export interface BankDefinition {
  /** For example `Q`: the IDs of the bank are `Q-001`, `Q-002`, and so on. */
  readonly prefix: string;
  /** Path relative to the repository root. */
  readonly file: string;
  readonly title: string;
  /** An optional bank may be absent. The tools and the application then work without it. */
  readonly required: boolean;
}

export interface TheoryCategory {
  /** The name of the folder in `content/theory`. */
  readonly id: string;
  readonly title: string;
}

/** A reference URL is fetched at another address when it matches `from`. */
export interface LinkRewrite {
  /** A regular expression. */
  readonly from: string;
  /** The replacement, which may use `$1` and so on. */
  readonly to: string;
}

/** The certification file with every default filled in. */
export interface Certification {
  /** Lower case with hyphens, for example `git-fundamentals`. */
  readonly id: string;
  readonly name: string;
  readonly code: string | null;
  readonly vendor: string | null;
  /** The title in the header and the browser tab. */
  readonly appTitle: string;
  readonly contentVersion: string | null;
  /**
   * True while the content is being written. The checks then report an outline
   * item without a theory file, and a question bank without questions, as
   * reminders and not as problems.
   */
  readonly draft: boolean;
  /** One to four levels, the first one first. */
  readonly levels: ReadonlyArray<OutlineLevel>;
  /** The level whose items are the tiles of the home page, counted from 1. */
  readonly tileLevel: number;
  readonly exam: {
    readonly simulation: boolean;
    readonly questions: number;
    readonly minutes: number;
    /** From 1 to 100. */
    readonly passPercent: number;
    /** Questions per item of the first level, or null for a split by weight. */
    readonly distribution: Readonly<Record<string, number>> | null;
  };
  readonly banks: ReadonlyArray<BankDefinition>;
  readonly categories: ReadonlyArray<TheoryCategory>;
  /** Every level-2 section of a theory file, in order. */
  readonly sections: ReadonlyArray<string>;
  /** The values that `exam_versions` of a theory file may hold. Empty means the key is not used. */
  readonly versions: ReadonlyArray<string>;
  readonly recheckDays: number;
  /** What the facts are checked against, for example `the Git documentation`. */
  readonly primarySource: string;
  readonly exercises: {
    readonly ordering: boolean;
    readonly findTheBug: boolean;
    readonly matching: boolean;
    readonly quickPick: boolean;
  };
  readonly quickPickTitle: string;
  readonly forbidDashes: boolean;
  readonly linkRewrites: ReadonlyArray<LinkRewrite>;
}

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const LABEL = /^[A-Za-z][A-Za-z ]*[A-Za-z]$|^[A-Za-z]$/;
const PREFIX = /^[A-Z][A-Z0-9]{0,7}$/;
const BANK_FILE = /^[a-z0-9][a-z0-9-]*\.md$/;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

/**
 * The keys of the file that the toolkit does not know, as paths such as
 * `outline.tile_levl`. A key with a typing error would otherwise be ignored
 * without a word.
 */
const unknownKeys = (value: unknown, path = ""): ReadonlyArray<string> => {
  if (Array.isArray(value)) {
    return value.flatMap((entry) => unknownKeys(entry, `${path}[]`));
  }
  const known = KNOWN_KEYS[path];
  if (!isRecord(value) || known === undefined) {
    return [];
  }
  return Object.entries(value).flatMap(([key, entry]) => {
    const child = path === "" ? key : `${path.replace(/\[\]$/, "")}.${key}`;
    return known.includes(key) ? unknownKeys(entry, path === "" ? key : `${path}.${key}`) : [child];
  });
};

const duplicates = (values: ReadonlyArray<string>): ReadonlyArray<string> => [
  ...new Set(values.filter((value, index) => values.indexOf(value) !== index)),
];

const isRegExp = (source: string): boolean => {
  try {
    return new RegExp(source) instanceof RegExp;
  } catch {
    return false;
  }
};

/**
 * Parses the certification file. Returns the certification when the file has
 * the right shape, and every rule it breaks as a message.
 */
export const parseCertification = (
  text: string,
  options: { readonly questionsDir: string },
): {
  readonly certification: Certification | undefined;
  readonly problems: ReadonlyArray<string>;
} => {
  let data: unknown;
  try {
    data = parseYaml(text);
  } catch (error) {
    const message = error instanceof Error ? (error.message.split("\n")[0] ?? "") : String(error);
    return { certification: undefined, problems: [`not valid YAML: ${message}`] };
  }
  if (!isRecord(data)) {
    return { certification: undefined, problems: ["the file is not a mapping of keys to values"] };
  }
  const decoded = decodeInput(data);
  if (Result.isFailure(decoded)) {
    return {
      certification: undefined,
      problems: [decoded.failure.message.replace(/\s+/g, " ")],
    };
  }
  const input = decoded.success;
  const problems: Array<string> = [];

  for (const key of unknownKeys(data)) {
    problems.push(`unknown key '${key}': check its spelling, or remove it`);
  }

  if (!SLUG.test(input.id)) {
    problems.push(`id '${input.id}' must be lower case letters, digits, and single hyphens`);
  }
  if (input.name.trim() === "") {
    problems.push("name is empty");
  }

  const levels = input.outline.levels.map((level) =>
    typeof level === "string"
      ? { label: level, plural: `${level}s` }
      : { label: level.label, plural: level.plural ?? `${level.label}s` },
  );
  if (levels.length < 1 || levels.length > MAX_OUTLINE_LEVELS) {
    problems.push(
      `outline.levels has ${levels.length} levels, expected 1 to ${MAX_OUTLINE_LEVELS}`,
    );
  }
  for (const level of levels) {
    if (!LABEL.test(level.label) || !LABEL.test(level.plural)) {
      problems.push(`outline level '${level.label}' must be letters and spaces`);
    }
  }
  for (const label of duplicates(levels.map((level) => level.label))) {
    problems.push(`outline level '${label}' is named twice`);
  }
  const defaultTileLevel = Math.max(1, levels.length - 1);
  const tileLevel = input.outline.tile_level ?? defaultTileLevel;
  if (tileLevel < 1 || tileLevel > Math.max(1, levels.length)) {
    problems.push(`outline.tile_level is ${tileLevel}, expected 1 to ${levels.length}`);
  }

  if (input.exam.questions < 1) {
    problems.push("exam.questions must be at least 1");
  }
  if (input.exam.minutes < 1) {
    problems.push("exam.minutes must be at least 1");
  }
  if (input.exam.pass_percent < 1 || input.exam.pass_percent > 100) {
    problems.push("exam.pass_percent must be from 1 to 100");
  }

  if (input.banks.length === 0) {
    problems.push("banks needs at least one question bank");
  }
  for (const bank of input.banks) {
    if (!PREFIX.test(bank.prefix)) {
      problems.push(
        `bank prefix '${bank.prefix}' must be 1 to 8 capital letters or digits, starting with a letter`,
      );
    }
    if (EXERCISE_PREFIXES.includes(bank.prefix)) {
      problems.push(`bank prefix '${bank.prefix}' is used by an exercise file`);
    }
    if (!BANK_FILE.test(bank.file)) {
      problems.push(
        `bank file '${bank.file}' must be a Markdown file name in lower case, without a folder`,
      );
    }
    if (bank.title.trim() === "") {
      problems.push(`bank ${bank.prefix} has an empty title`);
    }
  }
  for (const prefix of duplicates(input.banks.map((bank) => bank.prefix))) {
    problems.push(`bank prefix '${prefix}' is used twice`);
  }
  for (const file of duplicates(input.banks.map((bank) => bank.file))) {
    problems.push(`bank file '${file}' is used twice`);
  }
  if (input.banks.length > 0 && input.banks.every((bank) => bank.required === false)) {
    problems.push("at least one bank must be required");
  }

  if (input.theory.categories.length === 0) {
    problems.push("theory.categories needs at least one category");
  }
  for (const category of input.theory.categories) {
    if (!SLUG.test(category.id)) {
      problems.push(
        `category id '${category.id}' must be lower case letters, digits, and single hyphens`,
      );
    }
    if (category.title.trim() === "") {
      problems.push(`category ${category.id} has an empty title`);
    }
  }
  for (const id of duplicates(input.theory.categories.map((category) => category.id))) {
    problems.push(`category '${id}' is listed twice`);
  }
  const free = input.theory.sections ?? DEFAULT_SECTIONS;
  for (const section of free) {
    if (section.trim() === "" || section !== section.trim()) {
      problems.push(`theory section '${section}' is empty or has spaces around it`);
    }
    if ((FIXED_SECTIONS as ReadonlyArray<string>).includes(section)) {
      problems.push(`theory section '${section}' is added to every file already, leave it out`);
    }
  }
  for (const section of duplicates(free)) {
    problems.push(`theory section '${section}' is listed twice`);
  }
  const recheckDays = input.theory.recheck_days ?? DEFAULT_RECHECK_DAYS;
  if (recheckDays < 7 || recheckDays > 365) {
    problems.push("theory.recheck_days must be from 7 to 365");
  }
  for (const version of duplicates(input.theory.versions ?? [])) {
    problems.push(`theory version '${version}' is listed twice`);
  }

  const linkRewrites = input.checks?.link_rewrites ?? [];
  for (const rewrite of linkRewrites) {
    if (!isRegExp(rewrite.from)) {
      problems.push(`checks.link_rewrites: '${rewrite.from}' is not a regular expression`);
    }
  }

  const certification: Certification = {
    id: input.id,
    name: input.name,
    code: input.code ?? null,
    vendor: input.vendor ?? null,
    appTitle: input.app_title ?? DEFAULT_APP_TITLE,
    contentVersion: input.content_version ?? null,
    draft: input.draft ?? false,
    levels,
    tileLevel,
    exam: {
      simulation: input.exam.simulation ?? true,
      questions: input.exam.questions,
      minutes: input.exam.minutes,
      passPercent: input.exam.pass_percent,
      distribution: input.exam.distribution ?? null,
    },
    banks: input.banks.map((bank) => ({
      prefix: bank.prefix,
      file: `${options.questionsDir}/${bank.file}`,
      title: bank.title,
      required: bank.required ?? true,
    })),
    categories: input.theory.categories,
    sections: [...free, ...FIXED_SECTIONS],
    versions: input.theory.versions ?? [],
    recheckDays,
    primarySource: input.theory.primary_source ?? DEFAULT_PRIMARY_SOURCE,
    exercises: {
      ordering: input.exercises?.ordering ?? true,
      findTheBug: input.exercises?.find_the_bug ?? true,
      matching: input.exercises?.matching ?? true,
      quickPick: input.exercises?.quick_pick ?? true,
    },
    quickPickTitle: input.exercises?.quick_pick_title ?? DEFAULT_QUICK_PICK_TITLE,
    forbidDashes: input.checks?.forbid_dashes ?? true,
    linkRewrites,
  };
  return { certification, problems };
};

/**
 * Splits `total` questions over weighted items with the largest remainder
 * method: every item gets the whole part of its share, and the questions left
 * go to the largest fractions, earlier items first on a tie.
 */
export const splitByWeight = (
  items: ReadonlyArray<{ readonly id: string; readonly weight: number }>,
  total: number,
): ReadonlyArray<readonly [id: string, count: number]> => {
  const weightSum = items.reduce((sum, item) => sum + item.weight, 0);
  if (items.length === 0 || weightSum <= 0) {
    return [];
  }
  const shares = items.map((item, index) => {
    const exact = (total * item.weight) / weightSum;
    return { id: item.id, index, whole: Math.floor(exact), fraction: exact - Math.floor(exact) };
  });
  let left = total - shares.reduce((sum, share) => sum + share.whole, 0);
  const byFraction = shares.toSorted((a, b) => b.fraction - a.fraction || a.index - b.index);
  const extra = new Set<string>();
  for (const share of byFraction) {
    if (left <= 0) {
      break;
    }
    extra.add(share.id);
    left -= 1;
  }
  return shares.map((share) => [share.id, share.whole + (extra.has(share.id) ? 1 : 0)] as const);
};
