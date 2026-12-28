import { describe, expect, it } from "vitest";

import {
  buildCards,
  cardId,
  cardsOfFile,
  newCardOrder,
  normalizeText,
  parseTables,
  splitRow,
} from "../src/cards.ts";
import type { TheoryFile } from "../src/theory.ts";

const file = (
  key: string,
  sections: Record<string, string>,
  priority: "high" | "medium" | "low" = "high",
): TheoryFile => ({
  path: `content/theory/${key}.md`,
  key,
  category: key.split("/")[0] ?? "",
  name: `${key.split("/")[1] ?? ""}.md`,
  meta: {
    title: key === "basics/commits" ? "Commits" : key,
    category: key.split("/")[0] ?? "",
    subjects: [],
    outline: [],
    priority,
    last_verified: "2026-11-25",
  },
  sections: new Map(Object.entries(sections)),
});

const FACTS = [
  "| Item | Value | Notes |",
  "| ---- | ----- | ----- |",
  "| Short hash | 7 characters | Longer when it is not unique |",
  "| Parents of a merge commit | 2 | |",
  "| Message length | | Missing value |",
  "| `x` | 1 | Front too short |",
].join("\n");

const TRAPS = [
  "- **Change the last commit.** Amend it before it is pushed.",
  "- A plain item without a bold lead.",
  "- **Undo a pushed commit.** Revert it with a new commit.",
].join("\n");

const COMPARISON = [
  "Some text before the table.",
  "",
  "| Need | Merge | Rebase |",
  "| ---- | --- | --- |",
  "| Linear history | No | Yes (rewrites commits) |",
  "| Same | Yes | Yes |",
  "| Pull with `a|b` | Keeps | Replays |",
  "",
  "| Pair | Difference |",
  "| ---- | ---------- |",
  "| Fetch vs pull | Download only, or download and integrate |",
].join("\n");

const commits = file("basics/commits", {
  "Exam traps and tips": TRAPS,
  "Facts and numbers": FACTS,
  "Compared with": COMPARISON,
});

describe("splitRow and parseTables", () => {
  it("keeps pipes inside inline code and escaped pipes", () => {
    expect(splitRow("| a `x|y` | b \\| c | d |")).toEqual(["a `x|y`", "b | c", "d"]);
  });

  it("finds every table of a section with its header and rows", () => {
    const tables = parseTables(COMPARISON);
    expect(tables).toHaveLength(2);
    expect(tables[0]?.header).toEqual(["Need", "Merge", "Rebase"]);
    expect(tables[0]?.rows).toHaveLength(3);
    expect(tables[1]?.rows[0]).toEqual([
      "Fetch vs pull",
      "Download only, or download and integrate",
    ]);
  });
});

describe("normalizeText", () => {
  it("drops Markdown marks, link targets, punctuation, and extra spaces", () => {
    expect(normalizeText("**Change** the `last` commit, [now](https://x.y)!  ")).toBe(
      "change the last commit now",
    );
  });
});

describe("cardsOfFile", () => {
  const { cards, skipped } = cardsOfFile(commits);
  const byType = (type: string) => cards.filter((card) => card.type === type);

  it("makes a trap card from each item with a bold lead", () => {
    expect(byType("trap").map((card) => [card.front, card.back[0]?.text])).toEqual([
      ["Change the last commit.", "Amend it before it is pushed."],
      ["Undo a pushed commit.", "Revert it with a new commit."],
    ]);
  });

  it("makes a fact card with the file title on the front and the notes apart", () => {
    const [hash, parents] = byType("fact");
    expect(hash?.front).toBe("Commits: Short hash");
    expect(hash?.back).toEqual([{ label: null, text: "7 characters" }]);
    expect(hash?.notes).toBe("Longer when it is not unique");
    expect(parents?.notes).toBeNull();
  });

  it("makes a comparison card per row, with the columns on the front and one back line each", () => {
    const [linear, pull, pair] = byType("comparison");
    expect(linear?.front).toBe("Linear history");
    expect(linear?.frontDetail).toBe("Merge vs Rebase");
    expect(linear?.back).toEqual([
      { label: "Merge", text: "No" },
      { label: "Rebase", text: "Yes (rewrites commits)" },
    ]);
    expect(pull?.front).toBe("Pull with `a|b`");
    expect(pair?.frontDetail).toBe("Pair");
    expect(pair?.back).toEqual([
      { label: "Difference", text: "Download only, or download and integrate" },
    ]);
  });

  it("reports every skipped row with its reason", () => {
    expect(skipped.map((entry) => [entry.type, entry.reason])).toEqual([
      ["trap", "no bold lead"],
      ["fact", "empty value"],
      ["fact", "front too short"],
      ["comparison", "all values equal"],
    ]);
  });

  it("tags each card with its topic and source file", () => {
    for (const card of cards) {
      expect(card.topic).toBe("basics/commits");
      expect(card.topicTitle).toBe("Commits");
      expect(card.sourcePath).toBe("content/theory/basics/commits.md");
    }
  });
});

describe("card IDs and content hashes", () => {
  const original = cardsOfFile(commits).cards;

  it("are 12 hex characters, stable, and unique", () => {
    expect(original.every((card) => /^[0-9a-f]{12}$/.test(card.id))).toBe(true);
    expect(cardsOfFile(commits).cards.map((card) => card.id)).toEqual(
      original.map((card) => card.id),
    );
    expect(new Set(original.map((card) => card.id)).size).toBe(original.length);
  });

  it("keep the ID when the back changes, and change the content hash", () => {
    const edited = cardsOfFile(
      file("basics/commits", {
        "Exam traps and tips": TRAPS.replace("before it is pushed", "while it is local"),
      }),
    ).cards[0];
    expect(edited?.id).toBe(original[0]?.id);
    expect(edited?.contentHash).not.toBe(original[0]?.contentHash);
  });

  it("change the ID when the front changes beyond formatting", () => {
    expect(cardId("basics/commits", "trap", null, "Change the **last** commit!")).toBe(
      cardId("basics/commits", "trap", null, "change the last commit"),
    );
    expect(cardId("basics/commits", "trap", null, "Change the first commit")).not.toBe(
      cardId("basics/commits", "trap", null, "Change the last commit"),
    );
  });

  it("depend on the table number of comparison cards", () => {
    expect(cardId("x/y", "comparison", 1, "Replay")).not.toBe(
      cardId("x/y", "comparison", 2, "Replay"),
    );
  });
});

describe("buildCards", () => {
  it("reports two cards with the same ID as a problem and keeps the first", () => {
    const twice = file("basics/commits", {
      "Exam traps and tips": "- **Same front.** One.\n- **Same front!** Two.",
    });
    const set = buildCards([twice]);
    expect(set.cards).toHaveLength(1);
    expect(set.problems).toHaveLength(1);
    expect(set.problems[0]?.message).toContain("same ID");
  });
});

const traps = (count: number) =>
  Array.from({ length: count }, (_, index) => `- **Trap ${index + 1} here.** Back.`).join("\n");

describe("newCardOrder", () => {
  it("takes files by priority and one card from each file in turn", () => {
    const high1 = file("a/one", { "Exam traps and tips": traps(2) }, "high");
    const high2 = file("a/two", { "Exam traps and tips": traps(1) }, "high");
    const low = file("a/three", { "Exam traps and tips": traps(1) }, "low");
    const set = buildCards([low, high1, high2]);
    const priority = new Map<string, "high" | "medium" | "low">([
      ["a/one", "high"],
      ["a/two", "high"],
      ["a/three", "low"],
    ]);
    const order = newCardOrder(set.cards, (topic) => priority.get(topic) ?? "low");
    expect(order.map((card) => `${card.topic} ${card.front}`)).toEqual([
      "a/one Trap 1 here.",
      "a/two Trap 1 here.",
      "a/one Trap 2 here.",
      "a/three Trap 1 here.",
    ]);
  });

  it("starts each file with another card type", () => {
    const sections = {
      "Exam traps and tips": "- **A trap here.** Back.",
      "Facts and numbers": "| Item | Value | Notes |\n| --- | --- | --- |\n| A fact | 5 | |",
      "Compared with": "| Need | A | B |\n| --- | --- | --- |\n| A row | x | y |",
    };
    const set = buildCards(["a/one", "a/two", "a/three"].map((key) => file(key, sections)));
    const order = newCardOrder(set.cards, () => "high");
    expect(
      order
        .slice(0, 3)
        .map((card) => card.type)
        .toSorted(),
    ).toEqual(["comparison", "fact", "trap"]);
  });

  it("alternates card types inside a file", () => {
    const order = newCardOrder(cardsOfFile(commits).cards, () => "high");
    expect(order.slice(0, 3).map((card) => card.type)).toEqual(["trap", "fact", "comparison"]);
  });
});
