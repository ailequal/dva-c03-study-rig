import { describe, expect, it } from "vitest";

import { previewOf } from "./catalog";

describe("previewOf", () => {
  it("keeps the text of code spans, underscores included", () => {
    expect(previewOf("One tool, `delete_customer`, deletes items.")).toBe(
      "One tool, delete_customer, deletes items.",
    );
  });

  it("drops emphasis marks and code blocks", () => {
    expect(previewOf("A **bold** and _italic_ word.\n\n```js\nx = 1\n```\n\nThen more.")).toBe(
      "A bold and italic word. Then more.",
    );
  });

  it("unwraps links and shortens long text", () => {
    expect(previewOf("See [the guide](https://example.com).")).toBe("See the guide.");
    const preview = previewOf("word ".repeat(60));
    expect(preview.length).toBeLessThanOrEqual(160);
    expect(preview.endsWith("...")).toBe(true);
  });
});
