/**
 * Checks that the reference URLs of the question banks are reachable.
 */
import { Duration, Effect } from "effect";
import { HttpClient } from "effect/http";

import type { LinkRewrite } from "./certification.ts";
import type { Question } from "./questions.ts";

/**
 * The URL that is actually fetched for a reference.
 *
 * Some sites answer a missing page with status 200, so a dead link looks
 * alive. The certification file can then name another address to fetch for
 * those pages, one that answers 404 when the page does not exist. The first
 * rewrite that matches is used.
 */
export const fetchTarget = (url: string, rewrites: ReadonlyArray<LinkRewrite> = []): string => {
  const target = url.split("#")[0] ?? url;
  for (const rewrite of rewrites) {
    const pattern = new RegExp(rewrite.from);
    if (pattern.test(target)) {
      return target.replace(pattern, rewrite.to);
    }
  }
  return target;
};

/** The HTTP status of a URL as text, or the name of the error that prevented an answer. */
export const fetchStatus = Effect.fn("fetchStatus")(function* (
  url: string,
  rewrites: ReadonlyArray<LinkRewrite> = [],
) {
  const client = yield* HttpClient.HttpClient;
  return yield* client
    .get(fetchTarget(url, rewrites), { headers: { "User-Agent": "reference-link-check" } })
    .pipe(
      Effect.map((response) => String(response.status)),
      Effect.timeout(Duration.seconds(30)),
      Effect.catch((error) => Effect.succeed(error._tag)),
    );
});

export interface DeadLink {
  readonly url: string;
  readonly status: string;
  readonly questions: ReadonlyArray<string>;
}

/** Fetches every distinct reference URL, eight at a time, and returns the unreachable ones. */
export const checkReferenceLinks = Effect.fn("checkReferenceLinks")(function* (
  questions: ReadonlyArray<Pick<Question, "id" | "reference">>,
  rewrites: ReadonlyArray<LinkRewrite> = [],
) {
  const used = new Map<string, Array<string>>();
  for (const question of questions) {
    if (question.reference !== null) {
      const ids = used.get(question.reference.url) ?? [];
      ids.push(question.id);
      used.set(question.reference.url, ids);
    }
  }
  const results = yield* Effect.forEach(
    [...used.keys()],
    (url) => Effect.map(fetchStatus(url, rewrites), (status) => ({ url, status })),
    { concurrency: 8 },
  );
  const dead: ReadonlyArray<DeadLink> = results
    .filter((result) => result.status !== "200")
    .map((result) => ({
      url: result.url,
      status: result.status,
      questions: used.get(result.url) ?? [],
    }))
    .toSorted((left, right) => (left.url < right.url ? -1 : left.url > right.url ? 1 : 0));
  return { checked: used.size, dead };
});
