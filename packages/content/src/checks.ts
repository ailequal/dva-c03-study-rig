/**
 * Structural checks of the Markdown knowledge base.
 *
 * For every Markdown file: exactly one H1, balanced code fences with a language
 * on every opening fence, relative links that resolve, and, unless the
 * certification turns it off, no em or en dash in the prose. For every theory
 * file: the frontmatter keys and values, the category folder, the section
 * order, and the outline IDs.
 */
import { posix } from "node:path";

import { Result } from "effect";

import {
  countH1,
  fenceInfoStrings,
  isExternalOrAnchor,
  level2Headings,
  linkTargets,
  stripCode,
} from "./markdown.ts";
import type { OutlineIndex } from "./outline.ts";
import type { Problem } from "./problem.ts";
import { problem } from "./problem.ts";
import type { Certification } from "./certification.ts";
import {
  OPTIONAL_SECTIONS,
  THEORY_KEYS,
  VERSIONS_KEY,
  isCalendarDate,
  readFrontmatter,
  validateMeta,
} from "./theory.ts";

/**
 * The day after a `YYYY-MM-DD` day. `today` is a day in UTC, and the day of an
 * author east of it is one ahead for some hours. So a date counts as "in the
 * future" only from the day after tomorrow in UTC.
 */
const dayAfter = (day: string): string =>
  new Date(Date.parse(`${day}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);

/** Checks that apply to every Markdown file. */
export const checkMarkdownFile = (
  path: string,
  text: string,
  fileExists: (path: string) => boolean,
  options: { readonly forbidDashes: boolean } = { forbidDashes: true },
): ReadonlyArray<Problem> => {
  const problems: Array<Problem> = [];
  const report = (message: string): void => {
    problems.push(problem(path, message));
  };
  const prose = stripCode(text);
  if (options.forbidDashes) {
    for (const [character, name] of [
      ["\u2014", "em dash"],
      ["\u2013", "en dash"],
    ] as const) {
      const count = prose.split(character).length - 1;
      if (count > 0) {
        report(`${count} ${name}`);
      }
    }
  }
  const fences = fenceInfoStrings(text);
  if (fences.length % 2 !== 0) {
    report("unbalanced code fences");
  } else if (fences.some((info, index) => index % 2 === 0 && info.trim() === "")) {
    report("fenced block without a language");
  }
  const h1 = countH1(text);
  if (h1 !== 1) {
    report(`${h1} H1 headings`);
  }
  for (const target of linkTargets(prose)) {
    if (isExternalOrAnchor(target)) {
      continue;
    }
    const local = target.split("#")[0] ?? "";
    if (local !== "" && !fileExists(posix.normalize(posix.join(posix.dirname(path), local)))) {
      report(`broken link ${target}`);
    }
  }
  return problems;
};

/** Checks of one theory file. Adds the outline objectives it covers to `covered`. */
export const checkTheoryFile = (
  path: string,
  text: string,
  context: {
    readonly certification: Pick<Certification, "categories" | "sections" | "versions">;
    readonly outline: OutlineIndex;
  },
  covered: Set<string>,
  today?: string,
): ReadonlyArray<Problem> => {
  const { certification, outline } = context;
  const problems: Array<Problem> = [];
  const report = (message: string): void => {
    problems.push(problem(path, message));
  };
  const frontmatter = readFrontmatter(text);
  if (frontmatter._tag === "Missing") {
    return [problem(path, "no frontmatter")];
  }
  if (frontmatter._tag === "InvalidYaml") {
    return [problem(path, `frontmatter is not valid YAML: ${frontmatter.message}`)];
  }
  const { data, body } = frontmatter;
  const keys: ReadonlyArray<string> =
    certification.versions.length > 0 ? [...THEORY_KEYS, VERSIONS_KEY] : THEORY_KEYS;
  const missing = keys.filter((key) => !(key in data));
  missing.forEach((key) => {
    report(`missing frontmatter key ${key}`);
  });
  const folder = path.split("/").at(-2) ?? "";
  if (data["category"] !== folder) {
    report(`category '${String(data["category"])}' differs from folder '${folder}'`);
  }
  if (!certification.categories.some((category) => category.id === folder)) {
    report(`folder '${folder}' is not a category of the certification file`);
  }
  if (missing.length === 0) {
    const meta = validateMeta(data);
    if (Result.isFailure(meta)) {
      report(`invalid frontmatter: ${meta.failure}`);
    } else if (!isCalendarDate(meta.success.last_verified)) {
      report(`last_verified ${meta.success.last_verified} is not a calendar date`);
    } else if (today !== undefined && meta.success.last_verified > dayAfter(today)) {
      report(`last_verified ${meta.success.last_verified} is in the future`);
    }
    if (Result.isSuccess(meta)) {
      if (certification.versions.length === 0) {
        if (meta.success.exam_versions !== undefined) {
          report("exam_versions is set, but the certification file lists no versions");
        }
      } else {
        for (const version of meta.success.exam_versions ?? []) {
          if (!certification.versions.includes(version)) {
            report(`exam version '${version}' is not one of ${certification.versions.join(", ")}`);
          }
        }
      }
    }
  }

  const headings = level2Headings(body);
  const expected = certification.sections.filter(
    (section) => headings.includes(section) || !OPTIONAL_SECTIONS.has(section),
  );
  if (headings.length !== expected.length || headings.some((h, i) => h !== expected[i])) {
    const absent = expected.filter((section) => !headings.includes(section));
    const extra = headings.filter((heading) => !certification.sections.includes(heading));
    const order = absent.length === 0 && extra.length === 0 ? "; the order differs" : "";
    report(
      `sections differ from the certification file (missing: ${absent.join(", ") || "none"}; extra: ${extra.join(", ") || "none"}${order})`,
    );
  }

  const ids = Array.isArray(data["outline"]) ? data["outline"] : [];
  const label = outline.outline.levels.at(-1)?.label ?? "item";
  for (const entry of ids) {
    const id = String(entry);
    if (!outline.objectiveById.has(id)) {
      report(`outline id ${id} is not a ${label} of the outline`);
    }
    covered.add(id);
  }
  return problems;
};
