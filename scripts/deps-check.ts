/**
 * Lists the updates that the project may take: npm packages and pinned
 * container images. It follows the `min-release-age` of `.npmrc` for both, so
 * it never proposes a release younger than that.
 * It changes nothing.
 *
 * Usage: node scripts/deps-check.ts   (just deps-check)
 */
/* oxlint-disable no-await-in-loop -- candidates are checked newest first, and the first one that is old enough wins */
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { Schema } from "effect";

import { inspectTag, listTags } from "./lib/registry.ts";
import {
  compareVersions,
  isOldEnough,
  minReleaseAgeDays,
  newerTags,
  parseImageRef,
  pinnedImages,
} from "./lib/versions.ts";

const OutdatedEntry = Schema.Struct({
  current: Schema.optionalKey(Schema.String),
  latest: Schema.String,
});
const Outdated = Schema.Record(
  Schema.String,
  Schema.Union([OutdatedEntry, Schema.Array(OutdatedEntry)]),
);
const WebManifest = Schema.Struct({
  devDependencies: Schema.Record(Schema.String, Schema.String),
});
const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

const root = join(import.meta.dirname, "..");
const read = (path: string) => readFileSync(join(root, path), "utf8");
const now = new Date();
const days = minReleaseAgeDays(read(".npmrc"));
const day = (date: Date) => date.toISOString().slice(0, 10);
let updates = 0;
let unchecked = 0;

console.log(`Releases must be at least ${days} day(s) old (min-release-age in .npmrc).\n`);

// npm applies min-release-age itself, so "latest" is the newest allowed version.
console.log("npm packages");
const outdated = spawnSync(
  "npm",
  ["outdated", "--json", "--workspaces", "--include-workspace-root"],
  { cwd: root, encoding: "utf8" },
);
const packages = Schema.decodeUnknownSync(Outdated)(JSON.parse(outdated.stdout || "{}"));
const rows = new Map<string, string>();
for (const [name, entry] of Object.entries(packages)) {
  for (const item of Array.isArray(entry) ? entry : [entry]) {
    if (item.current && compareVersions(item.latest, item.current) > 0) {
      rows.set(name, `  ${name.padEnd(36)} ${item.current} -> ${item.latest}`);
    }
  }
}
if (rows.size === 0) console.log("  Up to date.");
for (const row of [...rows.values()].toSorted()) console.log(row);
updates += rows.size;
if (rows.size > 0) {
  console.log(
    "  Set the versions in the package.json files, run npm install in just shell to update the lockfile, then run just check.",
  );
}

console.log("\nContainer images");
const playwrightVersion = Schema.decodeUnknownSync(WebManifest)(
  JSON.parse(read("apps/web/package.json")),
).devDependencies["@playwright/test"];
for (const file of ["docker/web/Dockerfile", "compose.yaml"]) {
  for (const text of pinnedImages(read(file))) {
    const ref = parseImageRef(text);
    const label = `  ${ref.name.padEnd(58)}`;
    try {
      // The Playwright image must match the @playwright/test package.
      const isPlaywright = ref.repository === "playwright";
      const candidates = isPlaywright
        ? [ref.tag.replace(/^v[\d.]+/, `v${playwrightVersion}`)].filter((tag) => tag !== ref.tag)
        : newerTags(await listTags(ref), ref.tag);
      let chosen: { tag: string; digest: string; created: Date } | null = null;
      const tooNew: Array<string> = [];
      for (const tag of candidates) {
        const info = await inspectTag(ref, tag);
        if (isOldEnough(info.created, now, days)) {
          chosen = { tag, ...info };
          break;
        }
        tooNew.push(`${tag} (${day(info.created)})`);
      }
      if (!chosen && candidates.length === 0) {
        // Same tag: a rebuilt image moves the tag to a new digest.
        const info = await inspectTag(ref, ref.tag);
        if (info.digest !== ref.digest && isOldEnough(info.created, now, days)) {
          chosen = { tag: ref.tag, ...info };
        }
      }
      if (chosen) {
        updates += 1;
        const what = chosen.tag === ref.tag ? "rebuilt" : `-> ${chosen.tag}`;
        console.log(`${label} ${what} (built ${day(chosen.created)})`);
        console.log(`    pin: ${ref.name.replace(/:[^:]+$/, `:${chosen.tag}`)}@${chosen.digest}`);
      } else {
        console.log(`${label} up to date`);
      }
      if (tooNew.length > 0) console.log(`    too new for now: ${tooNew.join(", ")}`);
    } catch (error) {
      unchecked += 1;
      console.log(`${label} could not be checked: ${messageOf(error)}`);
    }
  }
}

console.log(
  updates === 0
    ? unchecked === 0
      ? "\nEverything is up to date."
      : "\nNo update found."
    : `\n${updates} update(s) available. After an update, run just check and just test-e2e.`,
);
if (unchecked > 0) {
  console.log(`${unchecked} item(s) could not be checked. Run just deps-check again later.`);
}
