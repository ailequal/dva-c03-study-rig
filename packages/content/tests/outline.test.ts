import { describe, expect, it } from "vitest";

import type { OutlineLevel } from "../src/certification.ts";
import {
  ancestorId,
  domainIdOf,
  groupIdOf,
  indexOutline,
  isWithin,
  levelOfId,
  parseOutline,
  pathOf,
} from "../src/outline.ts";
import { CERTIFICATION, OUTLINE, OUTLINE_TEXT } from "./helpers.ts";

const levels = (...labels: ReadonlyArray<string>): ReadonlyArray<OutlineLevel> =>
  labels.map((label) => ({ label, plural: `${label}s` }));

const read = (lines: ReadonlyArray<string>, labels: ReadonlyArray<string>, tileLevel?: number) =>
  parseOutline(lines.join("\n"), {
    levels: levels(...labels),
    tileLevel: tileLevel ?? Math.max(1, labels.length - 1),
  });

describe("parseOutline", () => {
  it("reads three levels in file order", () => {
    const { outline, problems } = parseOutline(OUTLINE_TEXT, {
      levels: CERTIFICATION.levels,
      tileLevel: CERTIFICATION.tileLevel,
    });
    expect(problems).toEqual([]);
    expect(outline.depth).toBe(3);
    expect(outline.groupLevel).toBe(2);
    expect(outline.weighted).toBe(true);
    expect(outline.domains).toEqual([
      { id: "1", level: 1, title: "Everyday work", isNew: false, weight: 60, weightLabel: "60%" },
      { id: "2", level: 1, title: "Collaboration", isNew: false, weight: 40, weightLabel: "40%" },
    ]);
    expect(outline.groups.map((group) => group.id)).toEqual(["1.1", "2.1"]);
    expect(outline.objectives.map((objective) => [objective.id, objective.isNew])).toEqual([
      ["1.1.1", false],
      ["1.1.2", true],
      ["2.1.1", false],
    ]);
    expect(outline.objectives[1]?.title).toBe("Restore files from the index.");
  });

  it("reads one level, where every item is a domain, a group, and an objective", () => {
    const { outline, problems } = read(["- **1** Commits", "- **2** Branches"], ["Topic"]);
    expect(problems).toEqual([]);
    expect(outline.depth).toBe(1);
    expect(outline.weighted).toBe(false);
    expect(outline.domains.map((domain) => [domain.id, domain.weight, domain.weightLabel])).toEqual(
      [
        ["1", 50, null],
        ["2", 50, null],
      ],
    );
    expect(outline.groups).toEqual(outline.objectives);
  });

  it("reads weights on a one-level outline", () => {
    const { outline, problems } = read(
      ["- **1** Commits (70%)", "- **2** Branches (30%)"],
      ["Topic"],
    );
    expect(problems).toEqual([]);
    expect(outline.domains).toEqual([
      { id: "1", level: 1, title: "Commits", isNew: false, weight: 70, weightLabel: "70%" },
      { id: "2", level: 1, title: "Branches", isNew: false, weight: 30, weightLabel: "30%" },
    ]);
  });

  it("reads weight ranges and approximate weights, and scales their shares to 100", () => {
    const ranges = read(
      ["- **1** Compute (25-30%)", "- **2** Storage (15-20%)", "- **3** Security (5-10%)"],
      ["Area"],
    );
    expect(ranges.problems).toEqual([]);
    expect(ranges.outline.domains.map((domain) => domain.weightLabel)).toEqual([
      "25-30%",
      "15-20%",
      "5-10%",
    ]);
    expect(ranges.outline.domains.map((domain) => domain.weight)).toEqual(
      [52.38, 33.33, 14.29].map((share) => expect.closeTo(share, 2)),
    );
    const approximate = read(["- **1** Plan (~17.5%)", "- **2** Build (~62%)"], ["Section"]);
    expect(approximate.problems).toEqual([]);
    expect(approximate.outline.domains.map((domain) => domain.weightLabel)).toEqual([
      "~17.5%",
      "~62%",
    ]);
    expect(approximate.outline.domains.reduce((sum, domain) => sum + domain.weight, 0)).toBeCloseTo(
      100,
    );
  });

  it("reads two levels, with the tiles on the first one", () => {
    const { outline, problems } = read(
      [
        "## Section 1: Basics",
        "",
        "- **1.1** Commit.",
        "- **1.2** Stage.",
        "## Section 2: Remotes",
        "- **2.1** Push.",
      ],
      ["Section", "Objective"],
    );
    expect(problems).toEqual([]);
    expect(outline.groupLevel).toBe(1);
    expect(outline.groups.map((group) => group.id)).toEqual(["1", "2"]);
    expect(outline.objectives.map((objective) => objective.id)).toEqual(["1.1", "1.2", "2.1"]);
  });

  it("reads four levels, with numbers of several digits", () => {
    const { outline, problems } = read(
      [
        "## Area 1: Core (100%)",
        "### Unit 1.10: Objects",
        "#### Topic 1.10.2: Blobs",
        "- **1.10.2.11** Describe a blob.",
      ],
      ["Area", "Unit", "Topic", "Skill"],
    );
    expect(problems).toEqual([]);
    expect(outline.depth).toBe(4);
    expect(outline.groupLevel).toBe(3);
    expect(outline.groups.map((group) => group.id)).toEqual(["1.10.2"]);
    expect(outline.objectives.map((objective) => objective.id)).toEqual(["1.10.2.11"]);
  });

  it("lets the certification choose the tile level", () => {
    const { outline } = read(
      ["## Area 1: Core", "### Unit 1.1: Objects", "- **1.1.1** Describe a blob."],
      ["Area", "Unit", "Skill"],
      1,
    );
    expect(outline.groups.map((group) => group.id)).toEqual(["1"]);
  });

  it("treats other headings and lines as free text", () => {
    const { outline, problems } = read(
      [
        "# Outline",
        "## What the exam covers",
        "Some text.",
        "## Section 1: Basics",
        "- **1.1** Commit.",
      ],
      ["Section", "Objective"],
    );
    expect(problems).toEqual([]);
    expect(outline.nodes.map((node) => node.id)).toEqual(["1", "1.1"]);
  });

  it("ignores lines inside fenced code blocks", () => {
    const { outline } = read(
      [
        "```markdown",
        "## Section 9: Example",
        "- **9.1** Example.",
        "```",
        "## Section 1: Basics",
        "- **1.1** Commit.",
      ],
      ["Section", "Objective"],
    );
    expect(outline.nodes.map((node) => node.id)).toEqual(["1", "1.1"]);
  });

  const cases: ReadonlyArray<
    readonly [string, ReadonlyArray<string>, ReadonlyArray<string>, string]
  > = [
    ["an empty outline", ["# Nothing"], ["Section", "Objective"], "no Objective found"],
    [
      "an item twice",
      ["## Section 1: Basics", "- **1.1** Commit.", "- **1.1** Stage."],
      ["Section", "Objective"],
      "1.1 appears twice",
    ],
    [
      "an item before its parent",
      ["- **1.1** Commit.", "## Section 1: Basics", "- **1.2** Stage."],
      ["Section", "Objective"],
      "1.1 comes before its Section 1",
    ],
    [
      "a list item with too few numbers",
      ["## Section 1: Basics", "- **1** Commit.", "- **1.1** Stage."],
      ["Section", "Objective"],
      "1 has 1 numbers, a list item takes 2",
    ],
    [
      "a heading at the wrong depth",
      ["### Section 1: Basics", "- **1.1** Commit."],
      ["Section", "Objective"],
      "Section 1 needs a level-2 heading (##)",
    ],
    [
      "a heading with the name of another level",
      ["## Unit 1: Basics", "### Unit 1.1: Commits", "- **1.1.1** Commit."],
      ["Area", "Unit", "Skill"],
      "1 is called 'Unit', level 1 is 'Area'",
    ],
    [
      "a heading in a one-level outline",
      ["## Topic 1: Commits", "- **1** Commit."],
      ["Topic"],
      "an outline with one level has list items only",
    ],
    [
      "a weight on some first-level items only",
      [
        "## Section 1: Basics (60%)",
        "- **1.1** Commit.",
        "## Section 2: Remotes",
        "- **2.1** Push.",
      ],
      ["Section", "Objective"],
      "Section 2 has no weight",
    ],
    [
      "weights that do not add up to 100",
      [
        "## Section 1: Basics (60%)",
        "- **1.1** Commit.",
        "## Section 2: Remotes (30%)",
        "- **2.1** Push.",
      ],
      ["Section", "Objective"],
      "the weights add up to 90%, expected 100%",
    ],
    [
      "a weight range that runs backwards",
      ["- **1** Commits (30-20%)", "- **2** Branches (70-80%)"],
      ["Topic"],
      "the weight range of 1 runs from 30 down to 20",
    ],
    [
      "an item with nothing below it",
      ["## Section 1: Basics", "- **1.1** Commit.", "## Section 2: Remotes"],
      ["Section", "Objective"],
      "Section 2 has nothing below it",
    ],
  ];

  it.each(cases)("reports %s", (_name, lines, labels, expected) => {
    expect(read(lines, labels).problems.some((message) => message.includes(expected))).toBe(true);
  });
});

describe("outline helpers", () => {
  it("names the ancestors of an item", () => {
    expect(ancestorId("2.10.3", 1)).toBe("2");
    expect(ancestorId("2.10.3", 2)).toBe("2.10");
    expect(levelOfId("2.10.3")).toBe(3);
    expect(domainIdOf("2.10.3")).toBe("2");
    expect(groupIdOf(OUTLINE.outline, "1.1.2")).toBe("1.1");
  });

  it("gives the path from the first level down to an item", () => {
    expect(pathOf(OUTLINE, "1.1.2").map((node) => node.title)).toEqual([
      "Everyday work",
      "Record changes",
      "Restore files from the index.",
    ]);
    expect(pathOf(OUTLINE, "9.9.9")).toEqual([]);
  });

  it("matches an item with itself and the items above it", () => {
    expect(isWithin("1.1.1", "1")).toBe(true);
    expect(isWithin("1.1.1", "1.1")).toBe(true);
    expect(isWithin("1.1.1", "1.1.1")).toBe(true);
    expect(isWithin("1.1.10", "1.1.1")).toBe(false);
    expect(isWithin("11.1", "1")).toBe(false);
  });

  it("indexes the items by role", () => {
    const index = indexOutline(OUTLINE.outline);
    expect(index.domainById.get("2")?.weight).toBe(40);
    expect(index.groupById.has("2.1")).toBe(true);
    expect(index.objectiveById.has("2.1.1")).toBe(true);
    expect(index.objectiveById.has("2.1")).toBe(false);
  });
});
