import { describe, expect, it } from "vitest";

import { formatOptions } from "../src/formatter.ts";

describe("formatOptions", () => {
  it("keeps the format options and drops the keys of the command line", () => {
    const config = JSON.stringify({
      $schema: "./node_modules/oxfmt/configuration_schema.json",
      printWidth: 100,
      ignorePatterns: ["temp/**"],
    });
    expect(formatOptions(config)).toEqual({ printWidth: 100 });
  });

  it("returns no options for a configuration that is not an object", () => {
    expect(formatOptions("[]")).toEqual({});
  });
});
