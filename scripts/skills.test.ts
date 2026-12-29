import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

const root = fileURLToPath(new URL("../", import.meta.url));
const skillsDir = join(root, ".claude/skills");

const skills = readdirSync(skillsDir, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => ({
    name: entry.name,
    text: readFileSync(join(skillsDir, entry.name, "SKILL.md"), "utf8"),
  }));

/** The names of the recipes of the justfile: the lines that start a recipe, not a variable. */
const recipes = new Set(
  readFileSync(join(root, "justfile"), "utf8")
    .split("\n")
    .filter((line) => !line.includes(" := "))
    .map((line) => /^([a-z][a-z0-9-]*)\b.*:/.exec(line)?.[1])
    .filter((name) => name !== undefined),
);

/** The recipes a skill tells its reader to run, such as `just check-docs`. */
const recipesNamedIn = (text: string): ReadonlyArray<string> => [
  ...new Set([...text.matchAll(/`just ([a-z][a-z0-9-]*)/g)].map((match) => match[1] ?? "")),
];

describe("the skills of the kit", () => {
  it("are the tutor and the three authoring skills", () => {
    expect(skills.map((skill) => skill.name).toSorted()).toEqual([
      "check-facts",
      "tutor",
      "write-questions",
      "write-topic",
    ]);
  });

  it.each(skills)("$name has the name of its folder and a description", ({ name, text }) => {
    const frontmatter = /^---\n([\s\S]*?)\n---\n/.exec(text)?.[1] ?? "";
    expect(frontmatter).toMatch(new RegExp(`^name: ${name}$`, "m"));
    expect(frontmatter).toMatch(/^description: /m);
  });

  it.each(skills)("$name names only recipes that the justfile has", ({ text }) => {
    expect(recipesNamedIn(text).filter((recipe) => !recipes.has(recipe))).toEqual([]);
  });

  it("the tutor reads and never writes", () => {
    const tutor = skills.find((skill) => skill.name === "tutor")?.text ?? "";
    expect(tutor).toMatch(/^allowed-tools: Read, Grep, Glob$/m);
  });
});
