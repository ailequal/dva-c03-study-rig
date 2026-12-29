/**
 * The exam outline: a tree of one to four levels, read from `outline.md`.
 *
 * The certification file names the levels. Whatever they are called, the code
 * knows three roles:
 *
 * - a **domain** is an item of the first level, which may carry a weight;
 * - an **objective** is an item of the last level, which questions, exercises,
 *   and theory files refer to;
 * - a **group** is an item of the tile level, which the home page shows as a
 *   tile.
 *
 * With one level, an item is a domain, a group, and an objective at once.
 */
import type { OutlineLevel } from "./certification.ts";

export interface OutlineNode {
  /** The numbers down to this item, joined by dots: `2`, `2.1`, `2.1.3`. */
  readonly id: string;
  /** 1 for the first level. */
  readonly level: number;
  readonly title: string;
  /** True for an item that the current exam version added. */
  readonly isNew: boolean;
}

export interface Domain extends OutlineNode {
  /**
   * Share of the exam in percent. The shares of all domains add up to 100:
   * equal shares when the outline has no weights, and the middle of each range
   * scaled to 100 when it gives ranges.
   */
  readonly weight: number;
  /** The weight as the outline writes it, such as `30%` or `25-30%`. Null without weights. */
  readonly weightLabel: string | null;
}

export interface Outline {
  readonly levels: ReadonlyArray<OutlineLevel>;
  /** The number of levels. */
  readonly depth: number;
  /** The level of the home page tiles, counted from 1. */
  readonly groupLevel: number;
  /** True when the first level carries weights in the file. */
  readonly weighted: boolean;
  /** Every item, in file order. */
  readonly nodes: ReadonlyArray<OutlineNode>;
  readonly domains: ReadonlyArray<Domain>;
  readonly groups: ReadonlyArray<OutlineNode>;
  readonly objectives: ReadonlyArray<OutlineNode>;
}

/** The value of the Outline field for a question that no objective covers. */
export const NO_OBJECTIVE = "none";

/** Name used for questions that no objective covers. */
export const BACKGROUND = "Background knowledge";

const ID = String.raw`\d+(?:\.\d+)*`;
const HEADING = new RegExp(String.raw`^(#{2,6}) (.+?) (${ID}): (.+)$`);
const ITEM = new RegExp(String.raw`^- \*\*(${ID})\*\* (\*\*\(new\)\*\* )?(.+)$`);
const NUMBER = String.raw`\d+(?:\.\d+)?`;
/** A weight at the end of a title: `(30%)`, `(~17.5%)`, or a range such as `(25-30%)`. */
const WEIGHT = new RegExp(String.raw` \((~?)(${NUMBER})(?:\s*[-\u2013]\s*(${NUMBER}))?%\)$`);

/** The ID of the ancestor of an item at a level, or the item itself at its own level. */
export const ancestorId = (id: string, level: number): string =>
  id.split(".").slice(0, level).join(".");

/** The number of levels an ID names: 3 for `2.1.3`. */
export const levelOfId = (id: string): number => id.split(".").length;

/**
 * Reads the outline. An item of the last level is a list item that starts
 * with its bold ID. An item of a level above is a heading: the name of the
 * level, the ID, a colon, and the title. A first-level item may end with its
 * weight: `(30%)`, an approximate `(~17.5%)`, or a range `(25-30%)`. Every
 * other line is free text.
 */
export const parseOutline = (
  text: string,
  options: { readonly levels: ReadonlyArray<OutlineLevel>; readonly tileLevel: number },
): { readonly outline: Outline; readonly problems: ReadonlyArray<string> } => {
  const { levels } = options;
  const depth = levels.length;
  const problems: Array<string> = [];
  const nodes: Array<OutlineNode> = [];
  const weights = new Map<string, { readonly value: number; readonly label: string }>();
  let exact = true;
  let inFence = false;

  const add = (id: string, rawTitle: string, isNew: boolean, line: number): void => {
    const level = levelOfId(id);
    let title = rawTitle.trim();
    const weight = level === 1 ? WEIGHT.exec(title) : null;
    if (weight !== null) {
      const low = Number(weight[2]);
      const high = weight[3] === undefined ? low : Number(weight[3]);
      if (weight[1] !== "" || weight[3] !== undefined) {
        exact = false;
      }
      if (high < low) {
        problems.push(`line ${line}: the weight range of ${id} runs from ${low} down to ${high}`);
      }
      weights.set(id, {
        value: (low + high) / 2,
        label: `${weight[1]}${weight[2]}${weight[3] === undefined ? "" : `-${weight[3]}`}%`,
      });
      title = title.slice(0, weight.index).trim();
    }
    if (nodes.some((node) => node.id === id)) {
      problems.push(`line ${line}: ${id} appears twice`);
      return;
    }
    if (level > 1 && !nodes.some((node) => node.id === ancestorId(id, level - 1))) {
      const parentLabel = levels[level - 2]?.label ?? "item";
      problems.push(
        `line ${line}: ${id} comes before its ${parentLabel} ${ancestorId(id, level - 1)}`,
      );
    }
    nodes.push({ id, level, title, isNew });
  };

  text.split("\n").forEach((line, index) => {
    const number = index + 1;
    if (line.startsWith("```")) {
      inFence = !inFence;
    }
    if (inFence) {
      return;
    }
    const heading = HEADING.exec(line);
    if (heading !== null) {
      const hashes = (heading[1] ?? "").length;
      const label = heading[2] ?? "";
      const id = heading[3] ?? "";
      const level = levelOfId(id);
      const expected = levels[level - 1];
      // A heading that names no level of the outline is free text.
      if (!levels.some((entry) => entry.label === label)) {
        return;
      }
      if (level >= depth) {
        problems.push(
          depth === 1
            ? `line ${number}: an outline with one level has list items only, not headings`
            : `line ${number}: ${id} has ${level} numbers, a heading takes at most ${depth - 1}`,
        );
        return;
      }
      if (expected === undefined || expected.label !== label) {
        problems.push(
          `line ${number}: ${id} is called '${label}', level ${level} is '${expected?.label ?? ""}'`,
        );
        return;
      }
      if (hashes !== level + 1) {
        problems.push(
          `line ${number}: ${label} ${id} needs a level-${level + 1} heading (${"#".repeat(level + 1)})`,
        );
      }
      add(id, heading[4] ?? "", false, number);
      return;
    }
    const item = ITEM.exec(line);
    if (item !== null) {
      const id = item[1] ?? "";
      if (levelOfId(id) !== depth) {
        problems.push(
          `line ${number}: ${id} has ${levelOfId(id)} numbers, a list item takes ${depth}`,
        );
        return;
      }
      add(id, item[3] ?? "", item[2] !== undefined, number);
    }
  });

  const first = nodes.filter((node) => node.level === 1);
  const weighted = weights.size > 0;
  if (weighted && weights.size !== first.length) {
    const without = first.filter((node) => !weights.has(node.id)).map((node) => node.id);
    problems.push(
      `${levels[0]?.label ?? "item"} ${without.join(", ")} has no weight, give every one a weight or none`,
    );
  }
  const total = [...weights.values()].reduce((sum, weight) => sum + weight.value, 0);
  // Ranges and approximate weights need not add up: their shares are scaled to 100.
  if (weighted && exact && weights.size === first.length && Math.abs(total - 100) > 0.001) {
    problems.push(`the weights add up to ${total}%, expected 100%`);
  }
  // Ranges and approximate weights are scaled, which needs a sum above zero.
  if (weighted && !exact && total <= 0) {
    problems.push("the weights add up to 0%");
  }
  for (const node of nodes) {
    if (node.level < depth && !nodes.some((other) => other.id.startsWith(`${node.id}.`))) {
      problems.push(`${levels[node.level - 1]?.label ?? "item"} ${node.id} has nothing below it`);
    }
  }
  const objectives = nodes.filter((node) => node.level === depth);
  if (objectives.length === 0) {
    const example = Array.from({ length: depth }, () => "1").join(".");
    problems.push(
      `no ${levels[depth - 1]?.label ?? "item"} found: write each one as '- **${example}** text'`,
    );
  }

  const groupLevel = Math.min(Math.max(1, options.tileLevel), Math.max(1, depth));
  const outline: Outline = {
    levels,
    depth,
    groupLevel,
    weighted,
    nodes,
    domains: first.map((node) => {
      const weight = weights.get(node.id);
      return {
        ...node,
        weight:
          weighted && total > 0
            ? ((weight?.value ?? 0) * 100) / total
            : first.length === 0
              ? 0
              : 100 / first.length,
        weightLabel: weighted ? (weight?.label ?? null) : null,
      };
    }),
    groups: nodes.filter((node) => node.level === groupLevel),
    objectives,
  };
  return { outline, problems };
};

/** Lookups built once from an outline. */
export interface OutlineIndex {
  readonly outline: Outline;
  readonly byId: ReadonlyMap<string, OutlineNode>;
  readonly domainById: ReadonlyMap<string, Domain>;
  readonly groupById: ReadonlyMap<string, OutlineNode>;
  readonly objectiveById: ReadonlyMap<string, OutlineNode>;
}

export const indexOutline = (outline: Outline): OutlineIndex => ({
  outline,
  byId: new Map(outline.nodes.map((node) => [node.id, node])),
  domainById: new Map(outline.domains.map((domain) => [domain.id, domain])),
  groupById: new Map(outline.groups.map((group) => [group.id, group])),
  objectiveById: new Map(outline.objectives.map((objective) => [objective.id, objective])),
});

/** The ID of the domain of an item. */
export const domainIdOf = (id: string): string => ancestorId(id, 1);

/** The ID of the group of an objective. */
export const groupIdOf = (outline: Outline, id: string): string =>
  ancestorId(id, outline.groupLevel);

/** The item and the items above it, the first level first. Unknown IDs give an empty list. */
export const pathOf = (index: OutlineIndex, id: string): ReadonlyArray<OutlineNode> => {
  const path: Array<OutlineNode> = [];
  for (let level = 1; level <= levelOfId(id); level += 1) {
    const node = index.byId.get(ancestorId(id, level));
    if (node === undefined) {
      return [];
    }
    path.push(node);
  }
  return path;
};

/** True when an item is `selector` or below it: `1.2.3` matches `1`, `1.2`, and `1.2.3`. */
export const isWithin = (id: string, selector: string): boolean =>
  id === selector || id.startsWith(`${selector}.`);
