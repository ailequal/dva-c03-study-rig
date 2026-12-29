import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import { NodeServices } from "@effect/platform-node";
import { assert, describe, it } from "@effect/vitest";
import { Effect, Layer, Option } from "effect";
import { TestClock } from "effect/testing";
import { afterEach, beforeEach, expect } from "vitest";

import { buildCards } from "../src/cards.ts";
import { DEFAULT_SECTIONS, FIXED_SECTIONS, parseCertification } from "../src/certification.ts";
import { checkMarkdownFile, checkTheoryFile } from "../src/checks.ts";
import {
  buildAll,
  buildDocs,
  checkAllCommand,
  checkDocs,
  checkQuestions,
  init,
  newBank,
  newTopic,
} from "../src/commands.ts";
import { Formatter } from "../src/formatter.ts";
import { GENERATED_MARK } from "../src/generate.ts";
import { layout } from "../src/layout.ts";
import { level2Headings, splitFrontmatter } from "../src/markdown.ts";
import { parsePathFile } from "../src/paths.ts";
import { ContentRepository, repositoryRoot } from "../src/repository.ts";
import {
  BANK_TEMPLATE,
  STARTING_FILES,
  TOPIC_TEMPLATE,
  addBank,
  bankText,
  parseTopicKey,
  renderTemplate,
  titleFromSlug,
  topicText,
} from "../src/scaffold.ts";
import { parseTheoryFile } from "../src/theory.ts";
import {
  CERTIFICATION,
  CERTIFICATION_TEXT,
  OUTLINE,
  OUTLINE_TEXT,
  questionText,
} from "./helpers.ts";

const template = (name: string): string =>
  readFileSync(join(repositoryRoot, layout.templates, name), "utf8");

const TOPIC = { title: "Commits", category: "basics", date: "2026-11-25" };
const TOPIC_PATH = `${layout.theory}/basics/commits.md`;

describe("renderTemplate", () => {
  it("fills a placeholder with the value as it is", () => {
    expect(renderTemplate("# {{title}}\n", { title: "Merge: when" })).toBe("# Merge: when\n");
  });

  it("fills a quoted placeholder with a YAML value, quoted only when YAML needs it", () => {
    const text = 'title: "{{title}}"\n';
    expect(renderTemplate(text, { title: "Merge" })).toBe("title: Merge\n");
    expect(renderTemplate(text, { title: "Merge: when" })).toBe('title: "Merge: when"\n');
    expect(renderTemplate(text, { title: "true" })).toBe('title: "true"\n');
  });

  it("leaves a placeholder without a value alone", () => {
    expect(renderTemplate("{{other}}", { title: "Merge" })).toBe("{{other}}");
  });
});

describe("parseTopicKey", () => {
  it("splits a category and a name, with or without the extension", () => {
    expect(parseTopicKey("branching/merge-and-rebase")).toEqual({
      category: "branching",
      name: "merge-and-rebase",
    });
    expect(parseTopicKey("branching/merge.md")).toEqual({ category: "branching", name: "merge" });
  });

  it.each(["merge", "Branching/merge", "branching/merge rebase", "a/b/c", "branching/", "a/-b"])(
    "refuses %s",
    (key) => {
      expect(parseTopicKey(key)).toBeUndefined();
    },
  );
});

describe("titleFromSlug", () => {
  it("makes a title from a file name", () => {
    expect(titleFromSlug("merge-and-rebase")).toBe("Merge and rebase");
    expect(titleFromSlug("extra.md")).toBe("Extra");
  });
});

describe("the theory template", () => {
  it("has the default sections and the fixed ones, in order", () => {
    const { body } = splitFrontmatter(template(TOPIC_TEMPLATE));
    expect(level2Headings(body)).toEqual([...DEFAULT_SECTIONS, ...FIXED_SECTIONS]);
  });

  it("gives a file that passes every check, and no flashcard before it is written", () => {
    const text = topicText(template(TOPIC_TEMPLATE), TOPIC, CERTIFICATION);
    expect(checkMarkdownFile(TOPIC_PATH, text, () => true)).toEqual([]);
    expect(
      checkTheoryFile(
        TOPIC_PATH,
        text,
        { certification: CERTIFICATION, outline: OUTLINE },
        new Set(),
        "2026-11-25",
      ),
    ).toEqual([]);
    const file = parseTheoryFile(TOPIC_PATH, text);
    expect(file?.meta).toMatchObject({ title: "Commits", category: "basics", outline: [] });
    const cards = buildCards(file === undefined ? [] : [file]);
    expect(cards.cards).toEqual([]);
    expect(cards.problems).toEqual([]);
  });

  it("takes the sections of the certification when it names its own", () => {
    const certification = { sections: ["Rules", "Examples", ...FIXED_SECTIONS], versions: [] };
    const text = topicText(template(TOPIC_TEMPLATE), TOPIC, certification);
    expect(level2Headings(splitFrontmatter(text).body)).toEqual(certification.sections);
    expect(text).toContain("# Commits\n");
  });

  it("lists the exam versions when the certification has versions", () => {
    const text = topicText(template(TOPIC_TEMPLATE), TOPIC, {
      sections: CERTIFICATION.sections,
      versions: ["V1", "V2"],
    });
    expect(parseTheoryFile(TOPIC_PATH, text)?.meta.exam_versions).toEqual(["V1", "V2"]);
  });
});

describe("the bank template", () => {
  it("gives a bank with its title and the form of its IDs", () => {
    const text = bankText(template(BANK_TEMPLATE), { title: "Extra questions", prefix: "X" });
    expect(text).toContain("# Extra questions\n");
    expect(text).toContain("X-001, X-002");
    expect(checkMarkdownFile(`${layout.questions}/extra.md`, text, () => true)).toEqual([]);
  });
});

describe("addBank", () => {
  const text = [
    "# The certification.",
    "id: sample-exam",
    "banks:",
    "  # One file per bank.",
    "  - { prefix: Q, file: questions.md, title: Main bank }",
    "",
    "theory:",
    "  categories: []",
    "",
  ].join("\n");

  it("adds the bank after the others and keeps the comments", () => {
    expect(addBank(text, { prefix: "X", file: "extra.md", title: "Extra: more" })).toBe(
      text.replace(
        "title: Main bank }\n",
        'title: Main bank }\n  - { prefix: X, file: extra.md, title: "Extra: more" }\n',
      ),
    );
  });

  it("returns nothing for a file without a list of banks", () => {
    expect(addBank("id: sample-exam\n", { prefix: "X", file: "x.md", title: "X" })).toBeUndefined();
  });

  it("gives a certification that still parses", () => {
    const added = addBank(CERTIFICATION_TEXT, { prefix: "X", file: "extra.md", title: "Extra" });
    const parsed = parseCertification(added ?? "", { questionsDir: layout.questions });
    expect(parsed.problems).toEqual([]);
    expect(parsed.certification?.banks.map((bank) => bank.prefix)).toEqual(["Q", "X"]);
  });
});

let root = "";

const write = (path: string, text: string): void => {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), text);
};

const read = (path: string): string => readFileSync(join(root, path), "utf8");

/** The commands on the temporary content root, with the formatter of the repository. */
const run = <A, E>(
  effect: Effect.Effect<A, E, ContentRepository | Formatter | NodeServices.NodeServices>,
) =>
  effect.pipe(
    Effect.provide(
      Layer.mergeAll(
        ContentRepository.layerAt(root).pipe(Layer.provide(NodeServices.layer)),
        Formatter.layer.pipe(Layer.provide(NodeServices.layer)),
        NodeServices.layer,
      ),
    ),
  );

const today = TestClock.setTime(Date.parse("2026-12-01T12:00:00Z"));

const BANK_FILE = `${layout.questions}/questions.md`;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "scaffold-test-"));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe("init", () => {
  it.effect("creates the starting files and the bank of the certification, all formatted", () =>
    Effect.gen(function* () {
      yield* init;
      const formatter = yield* Formatter;
      for (const path of [...STARTING_FILES, BANK_FILE]) {
        const text = read(path);
        assert.strictEqual(yield* formatter.format(path, text), text, path);
      }
    }).pipe(run),
  );

  it.effect("gives a kit that passes the content checks before anything is written", () =>
    Effect.gen(function* () {
      yield* today;
      yield* init;
      // The checks get a new layer, as a second command has: this one listed the files before.
      assert.strictEqual(yield* checkDocs().pipe(run), 0);
      assert.strictEqual(yield* checkQuestions().pipe(run), 0);
    }).pipe(run),
  );

  it.effect("never changes a file that exists", () =>
    Effect.gen(function* () {
      write(layout.outline, "# My outline\n");
      write(BANK_FILE, "# My questions\n");
      yield* init;
      assert.strictEqual(read(layout.outline), "# My outline\n");
      assert.strictEqual(read(BANK_FILE), "# My questions\n");
      assert.include(read(layout.certification), "id: my-exam");
    }).pipe(run),
  );

  it.effect("creates the file of a bank that was added to the certification by hand", () =>
    Effect.gen(function* () {
      write(
        layout.certification,
        CERTIFICATION_TEXT.replace(
          "title: Main bank }",
          "title: Main bank }\n  - { prefix: X, file: extra.md, title: Extra }\n  - { prefix: OLD, file: old.md, title: Old, required: false }",
        ),
      );
      yield* init;
      assert.include(read(`${layout.questions}/extra.md`), "# Extra\n");
      assert.include(read(`${layout.questions}/extra.md`), "X-001");
      // An optional bank may be absent, so its file is not created.
      assert.throws(() => read(`${layout.questions}/old.md`));
    }).pipe(run),
  );

  it.effect("reports a certification file with problems and creates no bank for it", () =>
    Effect.gen(function* () {
      write(layout.certification, CERTIFICATION_TEXT.replace("prefix: Q", "prefix: q"));
      const error = yield* Effect.flip(init);
      assert.strictEqual(error._tag, "CertificationError");
      assert.throws(() => read(BANK_FILE));
    }).pipe(run),
  );
});

describe("init, run again", () => {
  it.effect("changes nothing", () =>
    Effect.gen(function* () {
      yield* init;
      write(layout.outline, `${read(layout.outline)}\nA note of the author.\n`);
      const before = [...STARTING_FILES, BANK_FILE].map(read);
      // A new layer, as a second run of the command has: the first one cached the file list.
      yield* init.pipe(run);
      assert.deepStrictEqual([...STARTING_FILES, BANK_FILE].map(read), before);
    }).pipe(run),
  );
});

describe("newTopic", () => {
  beforeEach(() => {
    write(layout.certification, CERTIFICATION_TEXT);
  });

  it.effect("creates a theory file with the title, the category, and the day", () =>
    Effect.gen(function* () {
      yield* today;
      yield* newTopic("branching/merge-and-rebase", Option.none());
      const path = `${layout.theory}/branching/merge-and-rebase.md`;
      assert.deepInclude(parseTheoryFile(path, read(path))?.meta, {
        title: "Merge and rebase",
        category: "branching",
        last_verified: "2026-12-01",
      });
    }).pipe(run),
  );

  it.effect("takes the title when one is given", () =>
    Effect.gen(function* () {
      yield* newTopic("basics/commits", Option.some("Commits: the basics"));
      const text = read(TOPIC_PATH);
      assert.strictEqual(parseTheoryFile(TOPIC_PATH, text)?.meta.title, "Commits: the basics");
      assert.include(text, "# Commits: the basics\n");
    }).pipe(run),
  );

  it.effect("refuses a category that the certification does not list", () =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(newTopic("remotes/push", Option.none()));
      assert.strictEqual(error._tag, "ScaffoldError");
      assert.include(error._tag === "ScaffoldError" ? error.reason : "", "basics, branching");
    }).pipe(run),
  );

  it.effect("refuses a key that is not a category and a name", () =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(newTopic("Commits", Option.none()));
      assert.strictEqual(error._tag, "ScaffoldError");
    }).pipe(run),
  );

  it.effect("never replaces a theory file", () =>
    Effect.gen(function* () {
      write(TOPIC_PATH, "# Mine\n");
      const error = yield* Effect.flip(newTopic("basics/commits", Option.none()));
      assert.strictEqual(error._tag, "ScaffoldError");
      assert.strictEqual(read(TOPIC_PATH), "# Mine\n");
    }).pipe(run),
  );
});

describe("newBank", () => {
  beforeEach(() => {
    write(layout.certification, CERTIFICATION_TEXT);
  });

  it.effect("adds the bank to the certification file and creates its file", () =>
    Effect.gen(function* () {
      yield* newBank("X", "extra", Option.some("Extra questions"));
      assert.include(
        read(layout.certification),
        "  - { prefix: X, file: extra.md, title: Extra questions }\n",
      );
      assert.include(read(`${layout.questions}/extra.md`), "# Extra questions\n");
    }).pipe(run),
  );

  it.effect("refuses a prefix that is taken, and leaves the certification file alone", () =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(newBank("Q", "extra.md", Option.none()));
      assert.strictEqual(error._tag, "ScaffoldError");
      assert.strictEqual(read(layout.certification), CERTIFICATION_TEXT);
      assert.throws(() => read(`${layout.questions}/extra.md`));
    }).pipe(run),
  );

  it.effect("never replaces a bank file", () =>
    Effect.gen(function* () {
      write(`${layout.questions}/extra.md`, "# Mine\n");
      const error = yield* Effect.flip(newBank("X", "extra.md", Option.none()));
      assert.strictEqual(error._tag, "ScaffoldError");
      assert.strictEqual(read(layout.certification), CERTIFICATION_TEXT);
    }).pipe(run),
  );
});

describe("a certification in draft", () => {
  const draft = `draft: true\n${CERTIFICATION_TEXT}`;

  beforeEach(() => {
    write(layout.outline, OUTLINE_TEXT);
  });

  it.effect("accepts outline items without theory and a bank without questions", () =>
    Effect.gen(function* () {
      yield* today;
      write(layout.certification, draft);
      yield* init;
      // The checks get a new layer, as a second command has: this one listed the files before.
      assert.strictEqual(yield* checkDocs().pipe(run), 0);
      assert.strictEqual(yield* checkQuestions().pipe(run), 0);
    }).pipe(run),
  );

  it.effect("still reports a question that breaks the format", () =>
    Effect.gen(function* () {
      write(layout.certification, draft);
      yield* init;
      write(BANK_FILE, `# Questions\n\n${questionText({ fields: ["- **Answer:** B"] })}`);
      const problems = yield* checkQuestions().pipe(run);
      assert.isAbove(problems, 0);
    }).pipe(run),
  );

  it.effect("is off unless the certification file says so", () =>
    Effect.gen(function* () {
      yield* today;
      write(layout.certification, CERTIFICATION_TEXT);
      yield* init;
      // The three skills of the outline have no theory file, and the bank is empty.
      assert.strictEqual(yield* checkDocs().pipe(run), 3);
      assert.strictEqual(yield* checkQuestions().pipe(run), 1);
    }).pipe(run),
  );
});

describe("the path in outline order", () => {
  beforeEach(() => {
    write(layout.certification, `draft: true\n${CERTIFICATION_TEXT}`);
    write(layout.outline, OUTLINE_TEXT);
  });

  it.effect("is written by the build once there is a theory file", () =>
    Effect.gen(function* () {
      yield* init;
      yield* newTopic("basics/commits", Option.none());
      yield* buildDocs.pipe(run);
      const text = read(layout.outlinePath);
      assert.include(text, GENERATED_MARK);
      const parsed = parsePathFile(layout.outlinePath, text, new Set(["basics/commits"]));
      assert.deepStrictEqual(parsed.problems, []);
      assert.strictEqual(parsed.studyPath?.stages[0]?.topics[0]?.key, "basics/commits");
    }).pipe(run),
  );

  it.effect("is not written without a theory file, because a path needs a topic", () =>
    Effect.gen(function* () {
      yield* init;
      yield* buildDocs.pipe(run);
      assert.throws(() => read(layout.outlinePath));
    }).pipe(run),
  );

  it.effect("is left alone when the author wrote that file", () =>
    Effect.gen(function* () {
      yield* init;
      yield* newTopic("basics/commits", Option.none());
      write(layout.outlinePath, "# My own order\n");
      yield* buildDocs.pipe(run);
      assert.strictEqual(read(layout.outlinePath), "# My own order\n");
    }).pipe(run),
  );
});

describe("the check of the generated files", () => {
  beforeEach(() => {
    write(layout.certification, `draft: true\n${CERTIFICATION_TEXT}`);
    write(layout.outline, OUTLINE_TEXT);
  });

  it.effect("passes on a new kit, where nothing was built yet", () =>
    Effect.gen(function* () {
      yield* today;
      yield* init;
      yield* checkAllCommand.pipe(run);
    }).pipe(run),
  );

  it.effect("fails until the build ran, and again after a theory file changed", () =>
    Effect.gen(function* () {
      yield* today;
      yield* init;
      yield* newTopic("basics/commits", Option.none());
      // Three cheatsheets, the theory index, and the path in outline order.
      const unbuilt = yield* Effect.flip(checkAllCommand.pipe(run));
      assert.deepInclude(unbuilt, { _tag: "ProblemsFound", count: 5 });
      yield* buildAll.pipe(run);
      yield* checkAllCommand.pipe(run);

      write(TOPIC_PATH, read(TOPIC_PATH).replace("title: Commits", "title: Commit basics"));
      const changed = yield* Effect.flip(checkAllCommand.pipe(run));
      // The title is in every generated file: the three sheets, the index, and the path.
      assert.deepInclude(changed, { _tag: "ProblemsFound", count: 5 });
    }).pipe(run),
  );
});
