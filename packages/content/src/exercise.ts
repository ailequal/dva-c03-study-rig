/**
 * The parts that every exercise file shares with the ordering puzzles: one
 * block per ID, and an answer block in `<details>` that ends with the fields
 * Outline, Topic, and Reference.
 */
import { posix } from "node:path";

import { isTheoryFile, layout } from "./layout.ts";
import type { OutlineIndex } from "./outline.ts";

/** The fields that close every answer block, in this order. */
export const META_FIELDS = ["Outline", "Topic", "Reference"] as const;

const FIELD = /^- \*\*([A-Za-z]+):\*\* (.*)$/;
const LINK = /^\[([^\]]+)\]\(([^)\s]+)\)$/;

export interface ExerciseContext {
  readonly path: string;
  readonly outline: OutlineIndex;
  readonly fileExists: (path: string) => boolean;
}

/** Where an exercise belongs in the outline, and where to read more. */
export interface ExerciseMeta {
  /** The ID of an objective of the outline. */
  readonly objective: string;
  readonly topic: { readonly title: string; readonly path: string };
  readonly reference: { readonly title: string; readonly url: string };
}

/**
 * Splits the lines of a block at its answer block. Returns the lines before
 * it and the fields inside it, or `undefined` when there is no answer block.
 * The fields must be exactly `fields`, in this order.
 */
export const readAnswer = (
  lines: ReadonlyArray<string>,
  fields: ReadonlyArray<string>,
  report: (message: string) => void,
):
  | { readonly head: ReadonlyArray<string>; readonly values: ReadonlyMap<string, string> }
  | undefined => {
  const openAt = lines.indexOf("<details>");
  const closeAt = lines.indexOf("</details>");
  if (openAt === -1 || closeAt === -1) {
    report("no <details> block");
    return undefined;
  }
  if (lines[openAt + 1] !== "<summary>Answer</summary>") {
    report("the line after <details> is not <summary>Answer</summary>");
  }
  if (lines.slice(closeAt + 1).some((line) => line.trim() !== "")) {
    report("text after </details>");
  }
  const values = new Map<string, string>();
  const order: Array<string> = [];
  for (const line of lines.slice(openAt + 2, closeAt)) {
    if (line.trim() === "") {
      continue;
    }
    const field = FIELD.exec(line);
    if (field === null) {
      report(`unexpected line in the answer block: ${line.slice(0, 60)}`);
      continue;
    }
    values.set(field[1] ?? "", (field[2] ?? "").trim());
    order.push(field[1] ?? "");
  }
  if (order.join(",") !== fields.join(",")) {
    report(`fields must be ${fields.join(", ")}, in this order`);
  }
  return { head: lines.slice(0, openAt), values };
};

/**
 * Checks the Outline, Topic, and Reference fields. Returns them, or
 * `undefined` when one cannot be used.
 */
export const readMeta = (
  values: ReadonlyMap<string, string>,
  context: ExerciseContext,
  report: (message: string) => void,
): ExerciseMeta | undefined => {
  const theoryPrefix = `${posix.relative(posix.dirname(context.path), layout.theory)}/`;
  const objective = values.get("Outline") ?? "";
  const known = context.outline.objectiveById.has(objective);
  if (!known) {
    const label = context.outline.outline.levels.at(-1)?.label ?? "item";
    report(`Outline '${objective}' is not the ID of a ${label} of the outline`);
  }

  const topicLink = LINK.exec(values.get("Topic") ?? "");
  const topicPath =
    topicLink === null
      ? ""
      : posix.normalize(posix.join(posix.dirname(context.path), topicLink[2] ?? ""));
  if (
    topicLink === null ||
    !(topicLink[2] ?? "").startsWith(theoryPrefix) ||
    !isTheoryFile(topicPath) ||
    !context.fileExists(topicPath)
  ) {
    report("Topic is not one link to a theory file");
  }
  const referenceLink = LINK.exec(values.get("Reference") ?? "");
  if (referenceLink === null || !(referenceLink[2] ?? "").startsWith("https://")) {
    report("Reference is not one Markdown link to an https URL");
  }
  if (topicLink === null || referenceLink === null || !known) {
    return undefined;
  }
  return {
    objective,
    topic: { title: topicLink[1] ?? "", path: topicPath },
    reference: { title: referenceLink[1] ?? "", url: referenceLink[2] ?? "" },
  };
};

/**
 * Checks an exercise ID against its pattern, uniqueness, and ascending order.
 * Returns false when the ID does not match the pattern.
 */
export const idChecker = (pattern: RegExp, label: string) => {
  const seen = new Set<string>();
  let previous = 0;
  return (id: string, report: (message: string) => void): boolean => {
    const match = pattern.exec(id);
    if (match === null) {
      report(`ID does not match ${label}`);
      return false;
    }
    if (seen.has(id)) {
      report("duplicate ID");
    }
    if (Number(match[1]) <= previous) {
      report("IDs are not in ascending order");
    }
    seen.add(id);
    previous = Number(match[1]);
    return true;
  };
};
