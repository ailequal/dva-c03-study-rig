/**
 * Flashcards generated from three sections of every theory file:
 * "Exam traps and tips", "Facts and numbers", and "Compared with".
 *
 * Cards are never stored in files. They are generated from the theory files
 * each time, and their IDs stay stable while their front text does not change.
 */
import { createHash } from "node:crypto";

import { COMPARISON_SECTION, FACTS_SECTION, TRAPS_SECTION } from "./certification.ts";
import { problem } from "./problem.ts";
import type { Problem } from "./problem.ts";
import { PRIORITIES } from "./theory.ts";
import type { TheoryFile } from "./theory.ts";

export const CARD_TYPES = ["trap", "fact", "comparison"] as const;
export type CardType = (typeof CARD_TYPES)[number];

/** One line of the back of a card. `label` is null when the line has no label. */
export interface CardLine {
  readonly label: string | null;
  /** Inline Markdown. */
  readonly text: string;
}

export interface Card {
  /** First 12 hex characters of a SHA-256 over topic, type, table number, and normalized front. */
  readonly id: string;
  /** Hash of the front and the back. It changes when the card text is edited. */
  readonly contentHash: string;
  readonly type: CardType;
  /** Theory key, such as `branching/merge`. */
  readonly topic: string;
  readonly topicTitle: string;
  /** Path of the theory file, relative to the repository root. */
  readonly sourcePath: string;
  /** Inline Markdown. */
  readonly front: string;
  /** Plain text under the front, such as "Merge vs Rebase". Null when there is none. */
  readonly frontDetail: string | null;
  readonly back: ReadonlyArray<CardLine>;
  /** Inline Markdown shown smaller under the back. Null when there is none. */
  readonly notes: string | null;
}

export interface SkippedCard {
  readonly path: string;
  readonly type: CardType;
  readonly reason: string;
  readonly text: string;
}

export interface CardSet {
  readonly cards: ReadonlyArray<Card>;
  readonly skipped: ReadonlyArray<SkippedCard>;
  /** Cards whose ID is already taken by another card. */
  readonly problems: ReadonlyArray<Problem>;
}

/** A front shorter than this is skipped. */
const MIN_FRONT_LENGTH = 3;

const sha256 = (text: string): string => createHash("sha256").update(text).digest("hex");

/** Lower case, without Markdown marks and punctuation, with single spaces. */
export const normalizeText = (text: string): string =>
  text
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .toLowerCase()
    .replace(/[*_`~]/g, "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();

export const cardId = (
  topic: string,
  type: CardType,
  tableNumber: number | null,
  front: string,
): string =>
  sha256(
    [topic, type, tableNumber === null ? "" : String(tableNumber), normalizeText(front)].join("\n"),
  ).slice(0, 12);

const contentHashOf = (
  front: string,
  frontDetail: string | null,
  back: ReadonlyArray<CardLine>,
  notes: string | null,
): string =>
  sha256(
    JSON.stringify([front, frontDetail, back.map((line) => [line.label, line.text]), notes]),
  ).slice(0, 16);

/** A Markdown table: its header cells and body rows. */
export interface MarkdownTable {
  readonly header: ReadonlyArray<string>;
  readonly rows: ReadonlyArray<ReadonlyArray<string>>;
}

/** Splits a table row on the pipes that are outside inline code and not escaped. */
export const splitRow = (line: string): ReadonlyArray<string> => {
  const inner = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  const cells: Array<string> = [];
  let current = "";
  let inCode = false;
  for (let index = 0; index < inner.length; index += 1) {
    const char = inner[index];
    if (char === "\\" && inner[index + 1] === "|") {
      current += "|";
      index += 1;
    } else if (char === "`") {
      inCode = !inCode;
      current += char;
    } else if (char === "|" && !inCode) {
      cells.push(current.trim());
      current = "";
    } else {
      current += char;
    }
  }
  cells.push(current.trim());
  return cells;
};

const SEPARATOR = /^\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?$/;

/** The tables of a Markdown text, in order. Lines outside tables are ignored. */
export const parseTables = (text: string): ReadonlyArray<MarkdownTable> => {
  const tables: Array<MarkdownTable> = [];
  const lines = text.split("\n");
  let index = 0;
  while (index < lines.length) {
    const line = lines[index]?.trim() ?? "";
    const next = lines[index + 1]?.trim() ?? "";
    if (line.startsWith("|") && SEPARATOR.test(next)) {
      const header = splitRow(line);
      const rows: Array<ReadonlyArray<string>> = [];
      index += 2;
      while (index < lines.length && (lines[index]?.trim() ?? "").startsWith("|")) {
        rows.push(splitRow(lines[index] ?? ""));
        index += 1;
      }
      tables.push({ header, rows });
    } else {
      index += 1;
    }
  }
  return tables;
};

const TRAP_ITEM = /^- \*\*(.+?)\*\*\s*(.*)$/;

interface Draft {
  readonly type: CardType;
  readonly tableNumber: number | null;
  readonly front: string;
  readonly frontDetail: string | null;
  readonly back: ReadonlyArray<CardLine>;
  readonly notes: string | null;
}

/** Card drafts and skipped items of one theory file, before IDs are assigned. */
const draftsOf = (
  file: TheoryFile,
): { readonly drafts: ReadonlyArray<Draft>; readonly skipped: ReadonlyArray<SkippedCard> } => {
  const drafts: Array<Draft> = [];
  const skipped: Array<SkippedCard> = [];
  const skip = (type: CardType, reason: string, text: string) =>
    skipped.push({ path: file.path, type, reason, text });

  for (const line of (file.sections.get(TRAPS_SECTION) ?? "").split("\n")) {
    if (!line.startsWith("- ")) {
      continue;
    }
    const match = TRAP_ITEM.exec(line);
    if (match === null) {
      skip("trap", "no bold lead", line);
      continue;
    }
    const front = (match[1] ?? "").trim();
    const back = (match[2] ?? "").trim();
    if (back === "") {
      skip("trap", "empty back", line);
    } else if (normalizeText(front).length < MIN_FRONT_LENGTH) {
      skip("trap", "front too short", line);
    } else {
      drafts.push({
        type: "trap",
        tableNumber: null,
        front,
        frontDetail: null,
        back: [{ label: null, text: back }],
        notes: null,
      });
    }
  }

  for (const table of parseTables(file.sections.get(FACTS_SECTION) ?? "")) {
    for (const row of table.rows) {
      const [item = "", value = "", notes = ""] = row;
      const text = `| ${row.join(" | ")} |`;
      if (value === "") {
        skip("fact", "empty value", text);
      } else if (normalizeText(item).length < MIN_FRONT_LENGTH) {
        skip("fact", "front too short", text);
      } else {
        drafts.push({
          type: "fact",
          tableNumber: null,
          front: `${file.meta.title}: ${item}`,
          frontDetail: null,
          back: [{ label: null, text: value }],
          notes: notes === "" ? null : notes,
        });
      }
    }
  }

  parseTables(file.sections.get(COMPARISON_SECTION) ?? "").forEach((table, tableIndex) => {
    const columns = table.header.slice(1);
    for (const row of table.rows) {
      const [first = "", ...values] = row;
      const text = `| ${row.join(" | ")} |`;
      if (values.length === 0 || values.some((value) => value === "")) {
        skip("comparison", "empty value", text);
      } else if (values.length > 1 && new Set(values.map(normalizeText)).size === 1) {
        skip("comparison", "all values equal", text);
      } else if (normalizeText(first).length < MIN_FRONT_LENGTH) {
        skip("comparison", "front too short", text);
      } else {
        drafts.push({
          type: "comparison",
          tableNumber: tableIndex + 1,
          front: first,
          // Several columns: "Merge vs Rebase" under the front. Two columns: the header of the first.
          frontDetail: columns.length > 1 ? columns.join(" vs ") : (table.header[0] ?? null),
          back: values.map((value, index) => ({ label: columns[index] ?? null, text: value })),
          notes: null,
        });
      }
    }
  });
  return { drafts, skipped };
};

/** The cards of one theory file, in file order: traps, then facts, then comparisons. */
export const cardsOfFile = (
  file: TheoryFile,
): { readonly cards: ReadonlyArray<Card>; readonly skipped: ReadonlyArray<SkippedCard> } => {
  const { drafts, skipped } = draftsOf(file);
  return {
    cards: drafts.map((draft) => ({
      id: cardId(file.key, draft.type, draft.tableNumber, draft.front),
      contentHash: contentHashOf(draft.front, draft.frontDetail, draft.back, draft.notes),
      type: draft.type,
      topic: file.key,
      topicTitle: file.meta.title,
      sourcePath: file.path,
      front: draft.front,
      frontDetail: draft.frontDetail,
      back: draft.back,
      notes: draft.notes,
    })),
    skipped,
  };
};

/** The cards of every theory file, in the order of the files: pass them as `loadTheory` returns them. */
export const buildCards = (files: ReadonlyArray<TheoryFile>): CardSet => {
  const cards: Array<Card> = [];
  const skipped: Array<SkippedCard> = [];
  const problems: Array<Problem> = [];
  const seen = new Map<string, Card>();
  for (const file of files) {
    const result = cardsOfFile(file);
    skipped.push(...result.skipped);
    for (const card of result.cards) {
      const other = seen.get(card.id);
      if (other === undefined) {
        seen.set(card.id, card);
        cards.push(card);
      } else {
        problems.push(
          problem(
            card.sourcePath,
            `card "${card.front}" has the same ID ${card.id} as a card of ${other.sourcePath}. Change one front text`,
            { subject: `${card.type} card` },
          ),
        );
      }
    }
  }
  return { cards, skipped, problems };
};

/**
 * The order in which new cards are introduced: theory files by priority, high
 * first, taking one card from each file in turn. Inside a file, the card types
 * alternate, and each file starts with another type than the file before. So
 * the first days cover neither one topic only nor one card type only.
 */
export const newCardOrder = (
  cards: ReadonlyArray<Card>,
  priorityOf: (topic: string) => (typeof PRIORITIES)[number],
): ReadonlyArray<Card> => {
  const byTopic = new Map<string, Array<Card>>();
  for (const card of cards) {
    const list = byTopic.get(card.topic) ?? [];
    list.push(card);
    byTopic.set(card.topic, list);
  }
  const interleaveTypes = (list: ReadonlyArray<Card>, offset: number): Array<Card> => {
    const types = CARD_TYPES.map((_, index) => CARD_TYPES[(index + offset) % CARD_TYPES.length]);
    return roundRobin(types.map((type) => list.filter((card) => card.type === type)));
  };
  const ordered: Array<Card> = [];
  for (const priority of PRIORITIES) {
    const queues = [...byTopic]
      .filter(([topic]) => priorityOf(topic) === priority)
      .map(([, list], index) => interleaveTypes(list, index));
    ordered.push(...roundRobin(queues));
  }
  return ordered;
};

/** Takes one item from each list in turn until every list is empty. */
const roundRobin = <A>(lists: ReadonlyArray<ReadonlyArray<A>>): Array<A> => {
  const result: Array<A> = [];
  const longest = Math.max(0, ...lists.map((list) => list.length));
  for (let index = 0; index < longest; index += 1) {
    for (const list of lists) {
      const item = list[index];
      if (item !== undefined) {
        result.push(item);
      }
    }
  }
  return result;
};

/** Cards per type, for reports. */
export const countByType = (cards: ReadonlyArray<Card>): Readonly<Record<CardType, number>> => ({
  trap: cards.filter((card) => card.type === "trap").length,
  fact: cards.filter((card) => card.type === "fact").length,
  comparison: cards.filter((card) => card.type === "comparison").length,
});
