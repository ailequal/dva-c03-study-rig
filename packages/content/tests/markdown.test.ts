import { describe, expect, it } from "vitest";

import {
  countH1,
  fenceInfoStrings,
  isExternalOrAnchor,
  level2Headings,
  level2Sections,
  linkTargets,
  splitFrontmatter,
  stripCode,
} from "../src/markdown.ts";

describe("splitFrontmatter", () => {
  it("splits a leading YAML block from the body", () => {
    expect(splitFrontmatter("---\ntitle: A\n---\n# Body\n")).toEqual({
      frontmatter: "title: A",
      body: "# Body\n",
    });
  });

  it("returns no frontmatter when the file does not start with one", () => {
    expect(splitFrontmatter("# Body\n---\nx: 1\n---\n").frontmatter).toBeNull();
  });
});

describe("prose helpers", () => {
  const text = [
    "# Title",
    "",
    "See [the guide](guide.md) and `[not a link](x.md)`.",
    "",
    "```markdown",
    "# Not a heading",
    "## Not a section",
    "[also not](y.md)",
    "```",
    "",
    "## Real section",
    "",
    "Text with [a link](https://example.com) and [an anchor](#top).",
  ].join("\n");

  it("removes fenced blocks and inline code", () => {
    const prose = stripCode(text);
    expect(prose).not.toContain("Not a heading");
    expect(prose).not.toContain("not a link");
  });

  it("counts H1 headings outside code", () => {
    expect(countH1(text)).toBe(1);
  });

  it("does not count a comment of the frontmatter as a heading", () => {
    expect(countH1("---\n# A comment in YAML\ntitle: Commits\n---\n\n# Commits\n")).toBe(1);
  });

  it("lists the fence info strings, openers and closers", () => {
    expect(fenceInfoStrings(text)).toEqual(["markdown", ""]);
  });

  it("keeps a shorter fence inside a longer one as content, as CommonMark does", () => {
    const nested = [
      "````markdown",
      "## Inside",
      "```python",
      "x = 1",
      "```",
      "````",
      "",
      "## Outside",
      "~~~",
      "```",
      "~~~",
    ].join("\n");
    expect(fenceInfoStrings(nested)).toEqual(["markdown", "", "", ""]);
    expect(level2Headings(nested)).toEqual(["Outside"]);
    expect(fenceInfoStrings("```bash\necho\n")).toEqual(["bash"]);
  });

  it("finds link targets and classifies external ones", () => {
    const targets = linkTargets(stripCode(text));
    expect(targets).toEqual(["guide.md", "https://example.com", "#top"]);
    expect(targets.map(isExternalOrAnchor)).toEqual([false, true, true]);
  });

  it("lists level-2 headings outside code", () => {
    expect(level2Headings(text)).toEqual(["Real section"]);
  });

  it("splits a body into trimmed level-2 sections", () => {
    const sections = level2Sections(
      "Intro\n\n## One\n\nFirst.\n\n## Two\n\n```text\n## Inside\n```\n",
    );
    expect([...sections.keys()]).toEqual(["One", "Two"]);
    expect(sections.get("One")).toBe("First.");
    expect(sections.get("Two")).toBe("```text\n## Inside\n```");
  });
});
