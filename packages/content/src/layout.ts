/**
 * Where the study content lives, relative to the content root.
 *
 * Every path the toolkit reads or writes is defined here, so moving a folder
 * means changing one constant. The content root is the folder that holds
 * `content/`: the repository root, or the folder of the sample certification.
 */
import { posix } from "node:path";

const theory = "content/theory";
const questions = "content/questions";
const exercises = "content/exercises";

export const layout = {
  /** The description of the certification. */
  certification: "content/certification.yaml",
  /** The exam outline: the levels that the certification file names. */
  outline: "content/exam/outline.md",
  /** One Markdown file per topic, in one folder per category. */
  theory,
  /** The theory index, with a generated table between markers. */
  theoryIndex: `${theory}/README.md`,
  /** Study paths: ordered lists of theory files. */
  paths: "content/paths",
  /** The generated study path that follows the outline. */
  outlinePath: "content/paths/outline.md",
  /** Ordering puzzles. The file is optional. */
  puzzles: `${exercises}/ordering.md`,
  /** Find-the-bug snippets. The file is optional. */
  bugs: `${exercises}/find-the-bug.md`,
  /** Quick pick items. The file is optional. */
  quickPick: `${exercises}/quick-pick.md`,
  /** Matching sets. The file is optional. */
  matching: `${exercises}/matching.md`,
  /** Generated review sheets. */
  cheatsheets: "content/cheatsheets",
  /** The question banks. */
  questions,
  /** Generated coverage report of the question banks. */
  coverage: `${questions}/coverage.md`,
  /** Folders and files whose Markdown the checks read. */
  markdownRoots: ["README.md", "CHANGELOG.md", "CONTRIBUTING.md", "docs", "content"],
  /**
   * The starting files that the scaffolding commands copy. This folder is in
   * the repository root, also when the content root is another folder.
   */
  templates: "templates",
} as const;

/** True for a path of the form `<theory>/<category>/<file>.md`, other than a template. */
export const isTheoryFile = (path: string): boolean => {
  if (!path.startsWith(`${theory}/`) || !path.endsWith(".md")) {
    return false;
  }
  const parts = path.slice(theory.length + 1).split("/");
  return parts.length === 2 && !(parts[1] ?? "").startsWith("_");
};

/** The prefix that a Topic link in a question bank must start with. */
export const topicLinkPrefix = `${posix.relative(layout.questions, layout.theory)}/`;

/** Name of the generator, written into the header of every generated file. */
export const generatorCommand = "just content-build";
