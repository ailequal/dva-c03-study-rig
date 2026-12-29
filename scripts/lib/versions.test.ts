import { describe, expect, it } from "vitest";

import {
  candidatePattern,
  compareVersions,
  isOldEnough,
  minReleaseAgeDays,
  newerTags,
  parseImageRef,
  pinnedImages,
} from "./versions.ts";

const digest = "a".repeat(64);

describe("versions", () => {
  it("orders versions by number, not as text", () => {
    expect(compareVersions("1.0.1111", "1.0.635")).toBeGreaterThan(0);
    expect(compareVersions("26.9.0-trixie-slim", "26.14.0-trixie-slim")).toBeLessThan(0);
    expect(compareVersions("2.43", "2.43.0")).toBe(0);
  });

  it("keeps the major version and the tag text of a pinned tag", () => {
    const pattern = candidatePattern("26.14.0-trixie-slim");
    expect(pattern.test("26.15.2-trixie-slim")).toBe(true);
    expect(pattern.test("27.0.0-trixie-slim")).toBe(false);
    expect(pattern.test("26.15-trixie-slim")).toBe(false);
    expect(pattern.test("26.15.0-bookworm-slim")).toBe(false);
    expect(candidatePattern("2023-minimal").test("2024-minimal")).toBe(false);
  });

  it("lists newer tags of the same series, newest first", () => {
    const tags = ["2.43.4", "2.43.5", "2.44.0", "2.9.9", "3.0.0", "latest", "2.44.0-rc"];
    expect(newerTags(tags, "2.43.4")).toEqual(["2.44.0", "2.43.5"]);
    expect(newerTags(["v1.65.2-noble", "v1.66.0-noble", "v1.66.0-jammy"], "v1.65.2-noble")).toEqual(
      ["v1.66.0-noble"],
    );
  });

  it("reads min-release-age and applies it", () => {
    expect(minReleaseAgeDays("save-exact=true\nmin-release-age=1\n")).toBe(1);
    expect(minReleaseAgeDays("save-exact=true\n")).toBe(0);
    const now = new Date("2026-12-09T12:00:00Z");
    expect(isOldEnough(new Date("2026-12-08T11:59:59Z"), now, 1)).toBe(true);
    expect(isOldEnough(new Date("2026-12-08T12:00:01Z"), now, 1)).toBe(false);
  });
});

describe("image references", () => {
  it("parses Docker Hub, ECR Public, and MCR references", () => {
    expect(parseImageRef(`node:26.14.0-trixie-slim@sha256:${digest}`)).toEqual({
      host: "registry-1.docker.io",
      repository: "library/node",
      tag: "26.14.0-trixie-slim",
      digest: `sha256:${digest}`,
      name: "node:26.14.0-trixie-slim",
    });
    expect(parseImageRef("public.ecr.aws/docker/library/alpine:3.22.1")).toMatchObject({
      host: "public.ecr.aws",
      repository: "docker/library/alpine",
      tag: "3.22.1",
      digest: null,
    });
    expect(parseImageRef("mcr.microsoft.com/playwright:v1.65.2-noble").repository).toBe(
      "playwright",
    );
    expect(() => parseImageRef("node")).toThrow("has no tag");
  });

  it("finds the pinned images of a Dockerfile and a Compose file", () => {
    const text = [
      `ARG NODE_IMAGE=node:26.14.0-trixie-slim@sha256:${digest}`,
      "FROM ${NODE_IMAGE}",
      `    image: mcr.microsoft.com/playwright:v1.65.2-noble@sha256:${digest}`,
      "    image: study-rig-web:local",
    ].join("\n");
    expect(pinnedImages(text)).toEqual([
      `node:26.14.0-trixie-slim@sha256:${digest}`,
      `mcr.microsoft.com/playwright:v1.65.2-noble@sha256:${digest}`,
    ]);
  });
});
