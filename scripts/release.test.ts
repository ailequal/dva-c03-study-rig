import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

const root = fileURLToPath(new URL("../", import.meta.url));
const read = (path: string): string => readFileSync(`${root}${path}`, "utf8");

const versionOf = (path: string): string => {
  const manifest: unknown = JSON.parse(read(path));
  return typeof manifest === "object" &&
    manifest !== null &&
    "version" in manifest &&
    typeof manifest.version === "string"
    ? manifest.version
    : "";
};

const version = versionOf("package.json");

describe("the version of the template", () => {
  it("is a semantic version", () => {
    expect(version).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it("is the same in every package", () => {
    expect(versionOf("apps/web/package.json")).toBe(version);
    expect(versionOf("packages/content/package.json")).toBe(version);
  });

  it("is the default version of the images in the Compose file", () => {
    const defaults = [...read("compose.yaml").matchAll(/APP_VERSION: \$\{APP_VERSION:-([^}]+)\}/g)];
    expect(defaults.length).toBeGreaterThan(0);
    expect([...new Set(defaults.map((match) => match[1]))]).toEqual([version]);
  });

  it("has its section in the changelog, below the unreleased changes", () => {
    const headings = [...read("CHANGELOG.md").matchAll(/^## \[([^\]]+)\]/gm)].map(
      (match) => match[1],
    );
    expect(headings.slice(0, 2)).toEqual(["Unreleased", version]);
  });
});
