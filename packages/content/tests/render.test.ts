import { beforeAll, describe, expect, it } from "vitest";

import { layout } from "../src/layout.ts";
import { appLinkFor, createRenderer } from "../src/render.ts";
import type { Renderer } from "../src/render.ts";

const bankPath = `${layout.questions}/questions.md`;
let renderer: Renderer;

beforeAll(async () => {
  renderer = await createRenderer();
});

describe("appLinkFor", () => {
  it("maps a link to a theory file to its application page", () => {
    expect(appLinkFor(bankPath, "../theory/basics/commits.md#facts")).toBe(
      "/theory/basics/commits#facts",
    );
  });

  it("keeps external links and anchors", () => {
    expect(appLinkFor(bankPath, "https://git-scm.com/docs/git")).toBe(
      "https://git-scm.com/docs/git",
    );
    expect(appLinkFor(bankPath, "#top")).toBe("#top");
  });

  it("returns undefined for other relative links", () => {
    expect(appLinkFor(bankPath, "../exam/outline.md")).toBeUndefined();
    expect(appLinkFor(bankPath, "README.md")).toBeUndefined();
  });
});

describe("render", () => {
  it("renders Markdown with tables and highlighted code", async () => {
    const html = await renderer.render(
      'Text with `code`.\n\n```json\n{"a": 1}\n```\n\n| A | B |\n| - | - |\n| 1 | 2 |\n',
      {
        sourcePath: bankPath,
      },
    );
    expect(html).toContain("<code>code</code>");
    expect(html).toContain('class="shiki shiki-themes github-light github-dark"');
    expect(html).toContain("<table>");
  });

  it("falls back to plain text for an unknown language", async () => {
    const html = await renderer.render("```velocity\n#set($a = 1)\n```\n", {
      sourcePath: bankPath,
    });
    expect(html).toContain("shiki");
    expect(html).toContain("#set($a = 1)");
  });

  it("rewrites, unwraps, and opens links as needed", async () => {
    const html = await renderer.render(
      "[Commits](../theory/basics/commits.md), [outline](../exam/outline.md), [docs](https://git-scm.com/docs)",
      { sourcePath: bankPath },
    );
    expect(html).toContain('<a href="/theory/basics/commits">Commits</a>');
    expect(html).toContain("outline");
    expect(html).not.toContain("exam/outline.md");
    expect(html).toContain(
      '<a href="https://git-scm.com/docs" target="_blank" rel="noopener noreferrer">docs</a>',
    );
  });

  it("drops raw HTML", async () => {
    const html = await renderer.render("Before <script>alert(1)</script> after.", {
      sourcePath: bankPath,
    });
    expect(html).not.toContain("<script>");
  });

  it("gives headings GitHub-style anchors, unique in the page", async () => {
    const html = await renderer.render("## Merge vs rebase commits\n\n### Facts\n\n### Facts\n", {
      sourcePath: bankPath,
    });
    expect(html).toContain('<h2 id="merge-vs-rebase-commits">');
    expect(html).toContain('<h3 id="facts">');
    expect(html).toContain('<h3 id="facts-1">');
  });

  it("renders a single line without a paragraph in inline mode", async () => {
    expect(await renderer.render("Use `git log`.", { sourcePath: bankPath, inline: true })).toBe(
      "Use <code>git log</code>.",
    );
  });
});

describe("highlightLines", () => {
  it("returns one highlighted HTML string per line, blank lines included", () => {
    const code = ["{", '  "name": "sample",', "", '  "private": true', "}"];
    const lines = renderer.highlightLines(code, "json");
    expect(lines).toHaveLength(5);
    expect(lines[1]).toContain("--shiki-light");
    expect(lines[1]?.replace(/<[^>]+>/g, "")).toBe('  "name": "sample",');
    expect(lines[2]).toBe("");
  });

  it("escapes HTML in the code", () => {
    const [line] = renderer.highlightLines(["<script>alert(1)</script>"], "bash");
    expect(line).not.toContain("<script>");
  });
});
