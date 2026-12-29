/**
 * Small, line-based Markdown helpers.
 *
 * The content formats are strict and documented, so a line scanner is enough
 * and keeps the original text untouched for the generators.
 */

const FRONTMATTER = /^---\n([\s\S]*?)\n---\n/;
const INLINE_CODE = /`[^`\n]*`/g;
const FENCE_OPEN = /^ {0,3}(`{3,}|~{3,})(.*)$/;
const H1 = /^# /gm;
const LINK_TARGET = /\]\(([^)\s]+)\)/g;
const LEVEL_2 = /^## (.+)$/gm;

/** Splits a leading YAML frontmatter block from the body. */
export const splitFrontmatter = (
  text: string,
): { readonly frontmatter: string | null; readonly body: string } => {
  const match = FRONTMATTER.exec(text);
  if (match === null) {
    return { frontmatter: null, body: text };
  }
  return { frontmatter: match[1] ?? "", body: text.slice(match[0].length) };
};

interface Fence {
  /** The line that opens the block. */
  readonly info: string;
  readonly start: number;
  /** The line that closes the block, or undefined when the text ends first. */
  readonly end: number | undefined;
}

/**
 * The fenced code blocks of a text, by line. As in CommonMark, a block opened
 * by three or more backticks or tildes closes only with a line of the same
 * character, at least as long, so a shorter fence inside it is content.
 */
const fencesOf = (lines: ReadonlyArray<string>): ReadonlyArray<Fence> => {
  const fences: Array<Fence> = [];
  let open: { readonly marker: string; readonly info: string; readonly start: number } | null =
    null;
  lines.forEach((line, index) => {
    const match = FENCE_OPEN.exec(line);
    if (match === null) {
      return;
    }
    const marker = match[1] ?? "";
    const rest = match[2] ?? "";
    if (open === null) {
      // A backtick fence cannot have a backtick in its info string.
      if (!(marker.startsWith("`") && rest.includes("`"))) {
        open = { marker, info: rest, start: index };
      }
    } else if (
      marker[0] === open.marker[0] &&
      marker.length >= open.marker.length &&
      rest.trim() === ""
    ) {
      fences.push({ info: open.info, start: open.start, end: index });
      open = null;
    }
  });
  if (open !== null) {
    const unclosed: { readonly info: string; readonly start: number } = open;
    fences.push({ info: unclosed.info, start: unclosed.start, end: undefined });
  }
  return fences;
};

/** Removes fenced code blocks. */
export const removeFencedBlocks = (text: string): string => {
  const lines = text.split("\n");
  const inside = new Set<number>();
  for (const fence of fencesOf(lines)) {
    for (let line = fence.start; line <= (fence.end ?? lines.length - 1); line += 1) {
      inside.add(line);
    }
  }
  return lines.filter((_, index) => !inside.has(index)).join("\n");
};

/** Removes fenced code blocks and inline code, leaving the prose. */
export const stripCode = (text: string): string =>
  removeFencedBlocks(text).replace(INLINE_CODE, "");

/**
 * The info strings of every fence line, openers and closers alike: a closer
 * gives an empty string, and an unclosed block gives only its opener.
 */
export const fenceInfoStrings = (text: string): ReadonlyArray<string> =>
  fencesOf(text.split("\n")).flatMap((fence) =>
    fence.end === undefined ? [fence.info] : [fence.info, ""],
  );

/** Number of level-1 headings outside the frontmatter and fenced code blocks. */
export const countH1 = (text: string): number =>
  removeFencedBlocks(splitFrontmatter(text).body).match(H1)?.length ?? 0;

/** Targets of inline links in the given text. */
export const linkTargets = (text: string): ReadonlyArray<string> =>
  Array.from(text.matchAll(LINK_TARGET), (match) => match[1] ?? "");

/** True for a link target that points outside the repository or inside the same page. */
export const isExternalOrAnchor = (target: string): boolean => /^(https?:|mailto:|#)/.test(target);

/** Level-2 heading texts outside fenced code blocks, in order. */
export const level2Headings = (text: string): ReadonlyArray<string> =>
  Array.from(removeFencedBlocks(text).matchAll(LEVEL_2), (match) => match[1] ?? "");

/**
 * The level-2 sections of a body: heading text to section content, trimmed.
 * Headings inside fenced code blocks do not start a section.
 */
export const level2Sections = (body: string): ReadonlyMap<string, string> => {
  const sections = new Map<string, Array<string>>();
  let current: Array<string> | undefined;
  let inCode = false;
  for (const line of body.split("\n")) {
    if (line.startsWith("```")) {
      inCode = !inCode;
    }
    if (!inCode && line.startsWith("## ")) {
      current = [];
      sections.set(line.slice(3).trim(), current);
      continue;
    }
    current?.push(line);
  }
  return new Map(Array.from(sections, ([name, lines]) => [name, lines.join("\n").trim()]));
};
