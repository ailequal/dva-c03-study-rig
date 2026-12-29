import { Context, Effect, Layer } from "effect";

import packageJson from "../../../package.json" with { type: "json" };
import { Catalog } from "./catalog";

/** One level of the outline, as the certification names it. */
export interface LevelWords {
  /** For example `Task`. */
  readonly label: string;
  /** For example `Tasks`. */
  readonly plural: string;
}

/**
 * What every page knows about the kit and its certification: the names, the
 * words of the outline, the exam simulation, and the parts that are turned on.
 */
export interface KitInfo {
  /** False when the content has no usable certification yet. The pages then show what to do. */
  readonly ready: boolean;
  /** The problems of the certification file or the outline that stop the content from being used. */
  readonly problems: ReadonlyArray<string>;
  /** The title in the header and in the browser tab. */
  readonly title: string;
  /** The name of the certification. */
  readonly name: string;
  readonly code: string | null;
  readonly vendor: string | null;
  /** The version of the application. */
  readonly version: string;
  /** The version of the content, when the certification file states one. */
  readonly contentVersion: string | null;
  /** Every level of the outline, the first one first. */
  readonly levels: ReadonlyArray<LevelWords>;
  /** The first level, which carries the weights. */
  readonly domain: LevelWords;
  /** The level of the tiles on the home page. */
  readonly group: LevelWords;
  /** The last level, which questions and exercises refer to. */
  readonly objective: LevelWords;
  /** The number of levels of the outline. */
  readonly depth: number;
  /** The level of the tiles, counted from 1. */
  readonly groupLevel: number;
  /** True when the tiles are the items of the last level, so a tile has nothing below it. */
  readonly flat: boolean;
  /** True when the outline gives weights. */
  readonly weighted: boolean;
  readonly exam: {
    readonly enabled: boolean;
    readonly questions: number;
    readonly minutes: number;
    readonly passPercent: number;
  };
  readonly banks: ReadonlyArray<{ readonly prefix: string; readonly title: string }>;
  readonly exercises: {
    readonly ordering: boolean;
    readonly findTheBug: boolean;
    readonly matching: boolean;
    readonly quickPick: boolean;
  };
  readonly quickPickTitle: string;
  /** What the facts are checked against, such as `the Git documentation`. */
  readonly primarySource: string;
}

const FALLBACK: LevelWords = { label: "Topic", plural: "Topics" };

/** Provides the kit information that the pages show. */
export class AppInfo extends Context.Service<
  AppInfo,
  {
    readonly get: Effect.Effect<KitInfo>;
  }
>()("web/server/services/AppInfo") {
  static readonly layer = Layer.effect(
    AppInfo,
    Effect.gen(function* () {
      const catalog = yield* Catalog;
      const { certification, outline } = catalog;
      const level = (number: number): LevelWords => outline.levels[number - 1] ?? FALLBACK;
      const info: KitInfo = {
        ready: catalog.ready,
        problems: catalog.contentProblems,
        title: certification.appTitle,
        name: certification.name,
        code: certification.code,
        vendor: certification.vendor,
        version: packageJson.version,
        contentVersion: certification.contentVersion,
        levels: outline.levels,
        domain: level(1),
        group: level(outline.groupLevel),
        objective: level(outline.depth),
        depth: outline.depth,
        groupLevel: outline.groupLevel,
        flat: outline.groupLevel === outline.depth,
        weighted: outline.weighted,
        exam: {
          enabled: catalog.exam.enabled,
          questions: catalog.exam.questions,
          minutes: catalog.exam.minutes,
          passPercent: certification.exam.passPercent,
        },
        banks: catalog.banks,
        // An exercise is on when the certification keeps it and the content has some.
        exercises: {
          ordering: certification.exercises.ordering && catalog.puzzles.length > 0,
          findTheBug: certification.exercises.findTheBug && catalog.bugs.length > 0,
          matching: certification.exercises.matching && catalog.matchingSets.length > 0,
          quickPick: certification.exercises.quickPick && catalog.quickPickItems.length > 0,
        },
        quickPickTitle: certification.quickPickTitle,
        primarySource: certification.primarySource,
      };
      return AppInfo.of({ get: Effect.succeed(info) });
    }),
  );
}
