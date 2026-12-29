import { rootRouteId, useMatch } from "@tanstack/react-router";

import type { KitInfo } from "@/server/services/app-info";

export type { KitInfo, LevelWords } from "@/server/services/app-info";

/** The title of the application when the content sets none. */
export const DEFAULT_TITLE = "study-rig";

/** Whether a value is the data of the root route, which carries the kit. */
const hasKit = (data: unknown): data is { readonly kit: KitInfo } =>
  typeof data === "object" && data !== null && "kit" in data;

/**
 * The kit and its certification, as the root route loaded them: the names,
 * the words of the outline, the exam simulation, and the parts that are on.
 */
export const useKit = (): KitInfo => {
  const root = useMatch({ from: rootRouteId });
  if (!hasKit(root.loaderData)) {
    throw new Error("The root route has not loaded the kit yet.");
  }
  return root.loaderData.kit;
};

/** The word of an outline level inside a sentence: `Task` becomes `task`. */
export const lower = (word: string): string => word.toLowerCase();

/** `a task` or `an objective`. */
export const withArticle = (word: string): string =>
  `${/^[aeiou]/i.test(word) ? "an" : "a"} ${word.toLowerCase()}`;

/** The kit as the root route loaded it, inside a `head` function. */
export const kitOf = (context: {
  readonly matches: ReadonlyArray<{ readonly loaderData?: unknown }>;
}): KitInfo | undefined => {
  const data = context.matches[0]?.loaderData;
  return hasKit(data) ? data.kit : undefined;
};

/**
 * The head of a page: its title followed by the title of the application, as
 * the root route loaded it. Without a page title, the application title alone.
 */
export const pageTitle = (
  context: { readonly matches: ReadonlyArray<{ readonly loaderData?: unknown }> },
  title?: string | null,
): { meta: Array<{ title: string }> } => {
  const application = kitOf(context)?.title ?? DEFAULT_TITLE;
  return {
    meta: [{ title: title ? `${title} - ${application}` : application }],
  };
};
