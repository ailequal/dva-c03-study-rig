/**
 * Renders the Markdown of the study content to HTML for the web application.
 *
 * Code blocks are highlighted with Shiki, with a light and a dark theme as CSS
 * variables. Relative links to theory files become links to the theory pages
 * of the application. Other relative links are unwrapped to plain text, since
 * the application has no page for them. External links open in a new tab.
 * Raw HTML in the source is dropped.
 */
import { posix } from "node:path";

import rehypeShikiFromHighlighter from "@shikijs/rehype/core";
import rehypeStringify from "rehype-stringify";
import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import remarkRehype from "remark-rehype";
import { createHighlighter } from "shiki";
import { unified } from "unified";

import { HIGHLIGHT_LANGUAGES } from "./languages.ts";
import { layout } from "./layout.ts";

export { HIGHLIGHT_LANGUAGES } from "./languages.ts";

interface HastNode {
  type: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: Array<HastNode>;
}

/** Maps a content-relative link target to an application URL, or `undefined` to unwrap it. */
export const appLinkFor = (sourcePath: string, target: string): string | undefined => {
  if (/^(https?:|mailto:)/.test(target)) {
    return target;
  }
  if (target.startsWith("#")) {
    return target;
  }
  const hash = target.indexOf("#");
  const path = hash === -1 ? target : target.slice(0, hash);
  const anchor = hash === -1 ? "" : target.slice(hash);
  const absolute = posix.normalize(posix.join(posix.dirname(sourcePath), path));
  const prefix = `${layout.theory}/`;
  if (absolute.startsWith(prefix) && absolute.endsWith(".md")) {
    const rest = absolute.slice(prefix.length, -".md".length);
    if (rest.split("/").length === 2) {
      return `/theory/${rest}${anchor}`;
    }
  }
  return undefined;
};

/** A rehype plugin that rewrites or unwraps links, as described above. */
const rehypeAppLinks = (options: { readonly sourcePath: string }) => (tree: HastNode) => {
  const walk = (node: HastNode): void => {
    if (node.children === undefined) {
      return;
    }
    node.children = node.children.flatMap((child) => {
      walk(child);
      if (child.type !== "element" || child.tagName !== "a") {
        return [child];
      }
      const href = typeof child.properties?.["href"] === "string" ? child.properties["href"] : "";
      const mapped = appLinkFor(options.sourcePath, href);
      if (mapped === undefined) {
        return child.children ?? [];
      }
      const properties: Record<string, unknown> = { ...child.properties, href: mapped };
      if (/^https?:/.test(mapped)) {
        properties["target"] = "_blank";
        properties["rel"] = ["noopener", "noreferrer"];
      }
      return [{ ...child, properties }];
    });
  };
  walk(tree);
};

/** The text of a node and its children. */
const textOf = (node: HastNode): string =>
  node.type === "text" ? (node.value ?? "") : (node.children ?? []).map(textOf).join("");

/**
 * A heading text as an anchor, the way GitHub makes them: lower case, spaces
 * as hyphens, punctuation removed. Content links such as `merge.md#fast-forward`
 * then reach the heading in the application too.
 */
export const headingSlug = (text: string): string =>
  text
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, "")
    .replace(/\s/g, "-");

/** A rehype plugin that gives the `h2` to `h4` headings an anchor ID, unique in the page. */
const rehypeHeadingIds = () => (tree: HastNode) => {
  const used = new Map<string, number>();
  const walk = (node: HastNode): void => {
    if (node.type === "element" && /^h[2-4]$/.test(node.tagName ?? "")) {
      const base = headingSlug(textOf(node));
      const count = used.get(base) ?? 0;
      used.set(base, count + 1);
      node.properties = { ...node.properties, id: count === 0 ? base : `${base}-${count}` };
      return;
    }
    for (const child of node.children ?? []) {
      walk(child);
    }
  };
  walk(tree);
};

/** A rehype plugin that removes the paragraph around a single line of text. */
const rehypeUnwrapParagraph = () => (tree: HastNode) => {
  const [first, ...rest] = (tree.children ?? []).filter(
    (child) => !(child.type === "text" && (child.value ?? "").trim() === ""),
  );
  if (first?.type === "element" && first.tagName === "p" && rest.length === 0) {
    tree.children = first.children ?? [];
  }
};

/** Creates a renderer. Loading the highlighter takes a moment, so create it once. */
export const createRenderer = async () => {
  const highlighter = await createHighlighter({
    themes: ["github-light", "github-dark"],
    langs: [...HIGHLIGHT_LANGUAGES],
  });
  const render = async (
    markdown: string,
    options: { readonly sourcePath: string; readonly inline?: boolean },
  ): Promise<string> => {
    const processor = unified()
      .use(remarkParse)
      .use(remarkGfm)
      .use(remarkRehype)
      .use(rehypeShikiFromHighlighter, highlighter, {
        themes: { light: "github-light", dark: "github-dark" },
        defaultColor: false,
        fallbackLanguage: "text",
      })
      .use(rehypeAppLinks, { sourcePath: options.sourcePath })
      .use(rehypeHeadingIds);
    if (options.inline === true) {
      processor.use(rehypeUnwrapParagraph);
    }
    const file = await processor.use(rehypeStringify).process(markdown);
    return String(file);
  };
  /**
   * Highlights a code block and returns the HTML of each line, in order, so
   * that a page can show the lines one by one. Show them inside an element
   * with the class `shiki`, which colors the tokens.
   */
  const highlightLines = (code: ReadonlyArray<string>, language: string): ReadonlyArray<string> => {
    const html = highlighter.codeToHtml(code.join("\n"), {
      lang: language,
      themes: { light: "github-light", dark: "github-dark" },
      defaultColor: false,
    });
    const inner = /<code>([\s\S]*)<\/code>/.exec(html)?.[1] ?? "";
    const lines = inner
      .split("\n")
      .map((line) => /^<span class="line">([\s\S]*)<\/span>$/.exec(line)?.[1] ?? line);
    if (lines.length !== code.length) {
      throw new Error(`Highlighting gave ${lines.length} lines for ${code.length}`);
    }
    return lines;
  };
  return { render, highlightLines };
};

export type Renderer = Awaited<ReturnType<typeof createRenderer>>;
