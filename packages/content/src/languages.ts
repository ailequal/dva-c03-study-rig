/** Languages of the code blocks in the content, highlighted by the renderer. Others fall back to plain text. */
export const HIGHLIGHT_LANGUAGES = [
  "bash",
  "console",
  "dockerfile",
  "graphql",
  "http",
  "ini",
  "javascript",
  "json",
  "markdown",
  "python",
  "sql",
  "toml",
  "typescript",
  "yaml",
] as const;

export type HighlightLanguage = (typeof HIGHLIGHT_LANGUAGES)[number];
