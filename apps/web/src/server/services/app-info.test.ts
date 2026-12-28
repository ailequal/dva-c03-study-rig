import { assert } from "@effect/vitest";
import { Effect } from "effect";

import packageJson from "../../../package.json" with { type: "json" };
import { describeIsolated } from "../testing/layer";
import { AppInfo } from "./app-info";

describeIsolated("AppInfo", (it) => {
  it.effect("reports the kit and the words of its certification", () =>
    Effect.gen(function* () {
      const info = yield* AppInfo.use((service) => service.get);
      assert.isTrue(info.ready);
      assert.strictEqual(info.title, "study-rig");
      assert.strictEqual(info.name, "Git Essentials (sample exam)");
      assert.strictEqual(info.version, packageJson.version);
      assert.match(info.version, /^\d+\.\d+\.\d+$/);
      assert.deepStrictEqual(
        [info.domain.label, info.group.label, info.objective.plural],
        ["Domain", "Task", "Skills"],
      );
      assert.deepStrictEqual(
        [info.depth, info.groupLevel, info.flat, info.weighted],
        [3, 2, false, true],
      );
      assert.deepStrictEqual(info.exam, {
        enabled: true,
        questions: 20,
        minutes: 30,
        passPercent: 70,
      });
      assert.deepStrictEqual(info.banks, [{ prefix: "Q", title: "Sample bank" }]);
      assert.deepStrictEqual(info.exercises, {
        ordering: true,
        findTheBug: true,
        matching: true,
        quickPick: true,
      });
      assert.strictEqual(info.quickPickTitle, "Which command?");
    }),
  );
});
