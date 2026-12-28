/**
 * Pure helpers for the dependency script: version order, the release age
 * rule, and image references.
 */

/** The numbers in a version or a tag, such as `[26, 14, 0]` for `26.14.0-trixie-slim`. */
export const numericParts = (version: string): ReadonlyArray<number> =>
  (version.match(/\d+/g) ?? []).map(Number);

/** Orders versions by their numbers, part by part. A missing part counts as 0. */
export const compareVersions = (a: string, b: string): number => {
  const left = numericParts(a);
  const right = numericParts(b);
  for (let index = 0; index < Math.max(left.length, right.length); index++) {
    const difference = (left[index] ?? 0) - (right[index] ?? 0);
    if (difference !== 0) return difference;
  }
  return 0;
};

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * The tags that can replace a pinned tag: same text, same first number (the
 * major version), any later numbers. `26.14.0-trixie-slim` accepts
 * `26.15.2-trixie-slim` but not `27.0.0-trixie-slim` or `26.15-trixie-slim`.
 * A tag with one number or none, such as `2023-minimal`, accepts only itself.
 */
export const candidatePattern = (tag: string): RegExp => {
  let seen = 0;
  const source = tag
    .split(/(\d+)/)
    .map((part, index) => {
      if (index % 2 === 0) return escapeRegExp(part);
      seen += 1;
      return seen === 1 ? part : "\\d+";
    })
    .join("");
  return new RegExp(`^${source}$`);
};

/** The tags of the same series that are newer than the pinned one, newest first. */
export const newerTags = (tags: ReadonlyArray<string>, pinned: string): Array<string> => {
  const pattern = candidatePattern(pinned);
  return tags
    .filter((tag) => pattern.test(tag) && compareVersions(tag, pinned) > 0)
    .toSorted((a, b) => compareVersions(b, a));
};

/** The `min-release-age` of an `.npmrc`, in days. 0 when it is not set. */
export const minReleaseAgeDays = (npmrc: string): number => {
  const match = /^\s*min-release-age\s*=\s*(\d+(?:\.\d+)?)\s*$/m.exec(npmrc);
  return match ? Number(match[1]) : 0;
};

/** Whether a release is at least `days` old at `now`. */
export const isOldEnough = (released: Date, now: Date, days: number): boolean =>
  now.getTime() - released.getTime() >= days * 24 * 60 * 60 * 1000;

export interface ImageRef {
  /** The registry host to call, such as `registry-1.docker.io`. */
  readonly host: string;
  /** The repository path, such as `library/node`. */
  readonly repository: string;
  readonly tag: string;
  readonly digest: string | null;
  /** The reference as written, without the digest, such as `node:26.14.0-trixie-slim`. */
  readonly name: string;
}

/** Parses `name:tag@sha256:...` as written in a Dockerfile or a Compose file. */
export const parseImageRef = (text: string): ImageRef => {
  const [name = "", digest] = text.split("@");
  const colon = name.lastIndexOf(":");
  const slash = name.lastIndexOf("/");
  if (colon <= slash) throw new Error(`The image ${text} has no tag.`);
  const path = name.slice(0, colon);
  const tag = name.slice(colon + 1);
  const [first = "", ...rest] = path.split("/");
  const hasRegistry = rest.length > 0 && (first.includes(".") || first.includes(":"));
  const registry = hasRegistry ? first : "docker.io";
  const repositoryPath = hasRegistry ? rest.join("/") : path;
  const repository =
    registry === "docker.io" && !repositoryPath.includes("/")
      ? `library/${repositoryPath}`
      : repositoryPath;
  return {
    host: registry === "docker.io" ? "registry-1.docker.io" : registry,
    repository,
    tag,
    digest: digest ?? null,
    name,
  };
};

/** Every pinned image reference (`name:tag@sha256:...`) in a Dockerfile or a Compose file. */
export const pinnedImages = (text: string): Array<string> =>
  [...text.matchAll(/(?:ARG\s+\w+=|image:\s*)(\S+:\S+@sha256:[0-9a-f]{64})/g)].map(
    (match) => match[1]!,
  );
