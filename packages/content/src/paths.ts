/**
 * Study paths: one Markdown file per path in `content/paths/`, an ordered list
 * of theory files grouped in stages.
 */
import { posix } from "node:path";

import { layout } from "./layout.ts";
import { readFrontmatter } from "./theory.ts";
import { problem } from "./problem.ts";
import type { Problem } from "./problem.ts";

export interface PathTopic {
  /** Theory key, such as `branching/merge`. */
  readonly key: string;
  /** The link text. */
  readonly title: string;
}

export interface PathStage {
  readonly title: string;
  readonly topics: ReadonlyArray<PathTopic>;
}

export interface StudyPath {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly path: string;
  readonly stages: ReadonlyArray<PathStage>;
}

const ITEM = /^\d+\.\s+(.*)$/;
const LINK = /\[([^\]]+)\]\(([^)\s]+)\)/g;
const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** True for a path of the form `<paths>/<file>.md`, other than a README. */
export const isPathFile = (path: string): boolean =>
  path.startsWith(`${layout.paths}/`) &&
  path.endsWith(".md") &&
  !path.slice(layout.paths.length + 1).includes("/") &&
  !path.endsWith("/README.md");

const stringField = (data: Record<string, unknown>, key: string): string =>
  typeof data[key] === "string" ? data[key].trim() : "";

/**
 * Parses a study path and checks it. `theoryKeys` holds the keys of every
 * theory file. Returns the path, or undefined when it cannot be used, and the
 * problems found.
 */
export const parsePathFile = (
  path: string,
  text: string,
  theoryKeys: ReadonlySet<string>,
): { readonly studyPath: StudyPath | undefined; readonly problems: ReadonlyArray<Problem> } => {
  const problems: Array<Problem> = [];
  const frontmatter = readFrontmatter(text);
  if (frontmatter._tag === "Missing") {
    return { studyPath: undefined, problems: [problem(path, "frontmatter missing")] };
  }
  if (frontmatter._tag === "InvalidYaml") {
    return {
      studyPath: undefined,
      problems: [problem(path, `frontmatter: ${frontmatter.message}`)],
    };
  }
  const id = stringField(frontmatter.data, "id");
  const title = stringField(frontmatter.data, "title");
  const description = stringField(frontmatter.data, "description");
  const expectedId = posix.basename(path, ".md");
  if (id !== expectedId) {
    problems.push(problem(path, `frontmatter: id must be "${expectedId}", the file name`));
  } else if (!ID.test(id)) {
    problems.push(
      problem(path, `the file name "${id}" must be lower case letters, digits, and single hyphens`),
    );
  }
  for (const [key, value] of [
    ["title", title],
    ["description", description],
  ] as const) {
    if (value === "") {
      problems.push(problem(path, `frontmatter: ${key} missing`));
    }
  }

  const bodyStart = text.split("\n").length - frontmatter.body.split("\n").length;
  const stages: Array<{ title: string; topics: Array<PathTopic> }> = [];
  const seen = new Map<string, number>();
  let inCode = false;
  frontmatter.body.split("\n").forEach((line, index) => {
    const lineNumber = bodyStart + index + 1;
    if (line.startsWith("```")) {
      inCode = !inCode;
    }
    if (inCode) {
      return;
    }
    if (line.startsWith("## ")) {
      stages.push({ title: line.slice(3).trim(), topics: [] });
      return;
    }
    const item = ITEM.exec(line);
    if (item === null) {
      return;
    }
    const at = { line: lineNumber };
    const stage = stages.at(-1);
    if (stage === undefined) {
      problems.push(problem(path, "list item before the first stage heading", at));
      return;
    }
    const links = [...(item[1] ?? "").matchAll(LINK)];
    const [link] = links;
    if (links.length !== 1 || link === undefined) {
      problems.push(problem(path, "an item must hold exactly one link to a theory file", at));
      return;
    }
    const target = posix.normalize(posix.join(posix.dirname(path), link[2] ?? ""));
    const prefix = `${layout.theory}/`;
    const key = target.startsWith(prefix) ? target.slice(prefix.length).replace(/\.md$/, "") : "";
    if (!theoryKeys.has(key)) {
      problems.push(problem(path, `link to ${link[2] ?? ""} is not a theory file`, at));
      return;
    }
    const first = seen.get(key);
    if (first !== undefined) {
      problems.push(problem(path, `topic ${key} is already on this path, line ${first}`, at));
      return;
    }
    seen.set(key, lineNumber);
    stage.topics.push({ key, title: link[1] ?? key });
  });

  for (const stage of stages) {
    if (stage.topics.length === 0) {
      problems.push(problem(path, `stage "${stage.title}" has no topic`));
    }
  }
  if (seen.size === 0) {
    problems.push(problem(path, "no topic found"));
  }
  return {
    studyPath: problems.length > 0 ? undefined : { id, title, description, path, stages },
    problems,
  };
};

/** Topics of a path in order, over all stages. */
export const pathTopics = (studyPath: StudyPath): ReadonlyArray<PathTopic> =>
  studyPath.stages.flatMap((stage) => stage.topics);
