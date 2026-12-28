/**
 * A read-only client for container registries that speak the OCI distribution
 * API: Docker Hub, Amazon ECR Public, and Microsoft Artifact Registry. It asks
 * for an anonymous pull token when a registry answers 401, as the API
 * describes: https://distribution.github.io/distribution/spec/auth/token/
 */
/* oxlint-disable no-await-in-loop -- pages and manifests are read one after the other */
import { createHash } from "node:crypto";

import { Schema } from "effect";

import type { ImageRef } from "./versions.ts";

const MANIFEST_TYPES = [
  "application/vnd.oci.image.index.v1+json",
  "application/vnd.docker.distribution.manifest.list.v2+json",
  "application/vnd.oci.image.manifest.v1+json",
  "application/vnd.docker.distribution.manifest.v2+json",
].join(", ");

const TokenResponse = Schema.Struct({
  token: Schema.optionalKey(Schema.String),
  access_token: Schema.optionalKey(Schema.String),
});
const TagList = Schema.Struct({
  tags: Schema.optionalKey(Schema.NullOr(Schema.Array(Schema.String))),
});
const Manifest = Schema.Struct({
  manifests: Schema.optionalKey(
    Schema.Array(
      Schema.Struct({
        digest: Schema.String,
        platform: Schema.optionalKey(
          Schema.Struct({ os: Schema.String, architecture: Schema.String }),
        ),
      }),
    ),
  ),
  config: Schema.optionalKey(Schema.Struct({ digest: Schema.String })),
});
const ImageConfig = Schema.Struct({ created: Schema.optionalKey(Schema.String) });

const tokens = new Map<string, string>();

/** How long to wait before each new try after a 429 answer. */
const RETRY_DELAYS_MS = [2000, 5000, 10_000, 20_000, 30_000];
const MAX_RETRY_DELAY_MS = 60_000;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * The wait before a new try: the seconds of the `Retry-After` header when the
 * registry sent a usable one, otherwise the fallback. Never above one minute.
 */
export const retryDelayMs = (retryAfter: string | null, fallbackMs: number): number => {
  const seconds = Number(retryAfter);
  const wanted =
    retryAfter !== null && retryAfter.trim() !== "" && Number.isFinite(seconds) && seconds >= 0
      ? seconds * 1000
      : fallbackMs;
  return Math.min(wanted, MAX_RETRY_DELAY_MS);
};

const challengeOf = (header: string | null) => {
  const fields = new Map(
    [...(header ?? "").matchAll(/(\w+)="([^"]*)"/g)].map((match) => [match[1]!, match[2]!]),
  );
  return { realm: fields.get("realm"), service: fields.get("service") };
};

const request = async (ref: ImageRef, path: string, accept?: string): Promise<Response> => {
  const url = new URL(path, `https://${ref.host}`);
  const key = `${ref.host}/${ref.repository}`;
  const sendOnce = () =>
    fetch(url, {
      headers: {
        ...(accept ? { Accept: accept } : {}),
        ...(tokens.has(key) ? { Authorization: `Bearer ${tokens.get(key)}` } : {}),
      },
    });
  // A registry that limits anonymous requests answers 429: wait, then ask again.
  const send = async () => {
    let response = await sendOnce();
    for (
      let attempt = 0;
      response.status === 429 && attempt < RETRY_DELAYS_MS.length;
      attempt += 1
    ) {
      await sleep(retryDelayMs(response.headers.get("retry-after"), RETRY_DELAYS_MS[attempt]!));
      response = await sendOnce();
    }
    return response;
  };
  let response = await send();
  if (response.status === 401) {
    const { realm, service } = challengeOf(response.headers.get("www-authenticate"));
    if (!realm) throw new Error(`${ref.host} refused ${path} without a token challenge.`);
    const tokenUrl = new URL(realm);
    if (service) tokenUrl.searchParams.set("service", service);
    tokenUrl.searchParams.set("scope", `repository:${ref.repository}:pull`);
    const body = Schema.decodeUnknownSync(TokenResponse)(await (await fetch(tokenUrl)).json());
    const token = body.token ?? body.access_token;
    if (!token) throw new Error(`${ref.host} gave no pull token for ${ref.repository}.`);
    tokens.set(key, token);
    response = await send();
  }
  if (!response.ok) {
    throw new Error(`${ref.host}${path} answered ${response.status} ${response.statusText}.`);
  }
  return response;
};

/** Every tag of the repository, following the pages that the registry links. */
export const listTags = async (ref: ImageRef): Promise<Array<string>> => {
  const tags: Array<string> = [];
  let path: string | null = `/v2/${ref.repository}/tags/list?n=1000`;
  while (path) {
    const response = await request(ref, path);
    const body = Schema.decodeUnknownSync(TagList)(await response.json());
    tags.push(...(body.tags ?? []));
    const next = /<([^>]+)>;\s*rel="next"/.exec(response.headers.get("link") ?? "");
    path = next ? next[1]! : null;
  }
  return tags;
};

export interface ImageInfo {
  /** The digest of the tag's manifest list or manifest, to pin with `@`. */
  readonly digest: string;
  /** The platforms of the image, such as `linux/amd64`. */
  readonly platforms: ReadonlyArray<string>;
  /** When the linux/amd64 image was built. */
  readonly created: Date;
}

/** The digest, platforms, and build date of one tag. */
export const inspectTag = async (ref: ImageRef, tag: string): Promise<ImageInfo> => {
  const response = await request(ref, `/v2/${ref.repository}/manifests/${tag}`, MANIFEST_TYPES);
  const text = await response.text();
  const digest =
    response.headers.get("docker-content-digest") ??
    `sha256:${createHash("sha256").update(text).digest("hex")}`;
  const manifest = Schema.decodeUnknownSync(Manifest)(JSON.parse(text));
  const entries = (manifest.manifests ?? []).filter(
    (entry) => entry.platform && entry.platform.os !== "unknown",
  );
  const platforms = entries.map((entry) => `${entry.platform!.os}/${entry.platform!.architecture}`);
  let image = manifest;
  const amd64 = entries.find((entry) => entry.platform?.architecture === "amd64") ?? entries[0];
  if (amd64) {
    const child = await request(
      ref,
      `/v2/${ref.repository}/manifests/${amd64.digest}`,
      MANIFEST_TYPES,
    );
    image = Schema.decodeUnknownSync(Manifest)(await child.json());
  }
  if (!image.config) throw new Error(`${ref.name.split(":")[0]}:${tag} has no image config.`);
  const config = await request(ref, `/v2/${ref.repository}/blobs/${image.config.digest}`);
  const { created } = Schema.decodeUnknownSync(ImageConfig)(await config.json());
  if (!created) throw new Error(`${ref.name.split(":")[0]}:${tag} has no build date.`);
  return { digest, platforms, created: new Date(created) };
};
