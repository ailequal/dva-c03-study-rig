import { assert, describe } from "@effect/vitest";
import { eq } from "drizzle-orm";
import { Effect } from "effect";
import { TestClock } from "effect/testing";

import { Database } from "../db/database";
import { cardState, sessions } from "../db/schema";
import { describeIsolated } from "../testing/layer";
import { Cards } from "./cards";
import { Catalog } from "./catalog";
import { SettingsStore } from "./settings";

/** Noon UTC of a day. The default study day starts at 04:00 in UTC. */
const on = (day: string) => TestClock.setTime(Date.parse(`${day}T12:00:00Z`));

describeIsolated("cards service", (it) => {
  describe("catalog", () => {
    it.effect("generates and renders every card from the theory files", () =>
      Effect.gen(function* () {
        const catalog = yield* Catalog;
        assert.isAbove(catalog.cards.length, 100);
        assert.strictEqual(catalog.newCardOrder.length, catalog.cards.length);
        assert.strictEqual(new Set(catalog.newCardOrder).size, catalog.cards.length);
        for (const card of catalog.cards) {
          assert.isAbove(card.frontHtml.length, 0, card.id);
          assert.isAbove(card.back.length, 0, card.id);
        }
        const first = catalog.cardById.get(catalog.newCardOrder[0] ?? "");
        const topic = catalog.topics.find((entry) => entry.key === first?.topic);
        assert.strictEqual(topic?.priority, "high");
        const fact = catalog.cards.find((card) =>
          card.frontHtml.includes("Length of a full SHA-1 object name"),
        );
        assert.strictEqual(fact?.type, "fact");
        assert.include(fact?.notesHtml ?? "", "unique prefix");
      }),
    );
  });

  describe("daily review", () => {
    it.effect("schedules, limits, and repeats cards across days", () =>
      Effect.gen(function* () {
        const cards = yield* Cards;
        yield* on("2026-12-01");
        const first = yield* cards.today;
        assert.strictEqual(first.day, "2026-12-01");
        assert.strictEqual(first.dueCount, 0);
        assert.strictEqual(first.newCount, 15);
        const [known, forgotten] = first.queue;
        assert.isDefined(known);
        assert.isDefined(forgotten);

        const reviewed = yield* cards.review({ cardId: known?.id ?? "", knew: true });
        assert.strictEqual(reviewed.step, 1);
        assert.strictEqual(reviewed.dueOn, "2026-12-02");
        assert.strictEqual(reviewed.state, "learning");
        yield* cards.review({ cardId: forgotten?.id ?? "", knew: false });

        const later = yield* cards.today;
        assert.strictEqual(later.newCount, 13, "new cards seen today count against the limit");
        assert.strictEqual(later.reviewedToday, 2);
        assert.notInclude(
          later.queue.map((card) => card.id),
          known?.id,
        );

        yield* on("2026-12-02");
        const next = yield* cards.today;
        assert.strictEqual(next.dueCount, 2);
        assert.deepStrictEqual(
          next.queue.slice(0, 2).map((card) => card.id),
          [known?.id, forgotten?.id],
        );
        assert.strictEqual(next.newCount, 15, "a new day has a new limit");

        const climbed = yield* cards.review({ cardId: known?.id ?? "", knew: true });
        assert.strictEqual(climbed.step, 2);
        assert.strictEqual(climbed.dueOn, "2026-12-05");
        const lapsed = yield* cards.review({ cardId: forgotten?.id ?? "", knew: false });
        assert.strictEqual(lapsed.step, 1);
        assert.strictEqual(lapsed.dueOn, "2026-12-03");
      }),
    );

    it.effect("keeps the schedule of an edited card and marks it as edited", () =>
      Effect.gen(function* () {
        const cards = yield* Cards;
        const database = yield* Database;
        yield* on("2026-12-10");
        const card = (yield* cards.today).queue.find((entry) => entry.state === "new");
        const id = card?.id ?? "";
        yield* cards.review({ cardId: id, knew: true });
        yield* database.run("simulate an edit", (db) =>
          db
            .update(cardState)
            .set({ contentHash: "older-text" })
            .where(eq(cardState.cardId, id))
            .run(),
        );

        yield* on("2026-12-11");
        const due = (yield* cards.today).queue.find((entry) => entry.id === id);
        assert.strictEqual(due?.edited, true);
        assert.strictEqual(due?.step, 1);
        const after = yield* cards.review({ cardId: id, knew: true });
        assert.strictEqual(after.step, 2, "the schedule continues");
        assert.strictEqual(after.edited, false);
      }),
    );

    it.effect("ignores the state of a card that no longer exists", () =>
      Effect.gen(function* () {
        const cards = yield* Cards;
        const database = yield* Database;
        yield* on("2026-12-20");
        const before = yield* cards.today;
        yield* database.run("insert a removed card", (db) =>
          db
            .insert(cardState)
            .values({ cardId: "000000000000", contentHash: "x", step: 2, dueOn: "2026-12-01" })
            .run(),
        );
        const after = yield* cards.today;
        assert.strictEqual(after.dueTotal, before.dueTotal);
        assert.notInclude(
          after.queue.map((card) => card.id),
          "000000000000",
        );
        const missing = yield* Effect.flip(cards.review({ cardId: "000000000000", knew: true }));
        assert.strictEqual(missing._tag, "CardNotFound");
      }),
    );

    it.effect("caps the due cards and applies the new card setting", () =>
      Effect.gen(function* () {
        const cards = yield* Cards;
        const catalog = yield* Catalog;
        const database = yield* Database;
        const settings = yield* SettingsStore;
        yield* on("2027-01-10");
        const ids = catalog.newCardOrder.slice(60, 85);
        yield* database.run("make 25 cards due", (db) =>
          db
            .insert(cardState)
            .values(
              ids.map((cardId) => ({ cardId, contentHash: "x", step: 3, dueOn: "2027-01-09" })),
            )
            .run(),
        );
        yield* settings.update({ maxDueCards: 10, newCardsPerDay: 0 });
        const today = yield* cards.today;
        assert.strictEqual(today.dueCount, 10);
        assert.isAtLeast(today.dueTotal, 25);
        assert.strictEqual(today.newCount, 0);
        assert.strictEqual(today.queue.length, 10);
        yield* settings.update({ maxDueCards: 60, newCardsPerDay: 15 });
      }),
    );
    it.effect("cards of a topic recap do not use up the daily limits", () =>
      Effect.gen(function* () {
        const cards = yield* Cards;
        const database = yield* Database;
        yield* on("2027-03-01");
        const before = yield* cards.today;
        // The first new card: due cards from earlier tests come first in the queue.
        const card = before.queue[before.dueCount];
        assert.isDefined(card);
        yield* database.run("insert a topic recap", (db) =>
          db
            .insert(sessions)
            .values({
              id: "recap-topic-limits",
              kind: "recap",
              config: { targetKind: "topic", target: "basics/commits", thin: false },
              questionIds: [],
              startedAt: "2027-03-01T12:00:00.000Z",
            })
            .run(),
        );
        yield* cards.review({
          cardId: card?.id ?? "",
          knew: true,
          sessionId: "recap-topic-limits",
        });

        const after = yield* cards.today;
        assert.strictEqual(after.reviewedToday, 1);
        assert.strictEqual(after.newCount, before.newCount, "the new card limit is untouched");
        assert.notInclude(
          after.queue.map((entry) => entry.id),
          card?.id,
        );

        yield* cards.review({ cardId: after.queue[after.dueCount]?.id ?? "", knew: true });
        const daily = yield* cards.today;
        assert.strictEqual(daily.newCount, before.newCount - 1, "the daily review counts");
      }),
    );
  });

  describe("browse", () => {
    it.effect("filters by topic, type, and state, and pages the result", () =>
      Effect.gen(function* () {
        const cards = yield* Cards;
        yield* TestClock.setTime(Date.parse("2026-12-01T10:00:00Z"));
        const [first] = (yield* cards.today).queue;
        yield* cards.review({ cardId: first!.id, knew: true });
        const all = yield* cards.browse({ topic: null, type: null, state: null, page: 1 });
        assert.strictEqual(all.cards.length, 50);
        assert.isAbove(all.total, 100);
        assert.strictEqual(all.counts.new + all.counts.learning + all.counts.learned, all.total);

        const commits = yield* cards.browse({
          topic: "basics/commits",
          type: "fact",
          state: null,
          page: 1,
        });
        assert.isAbove(commits.total, 5);
        for (const card of commits.cards) {
          assert.strictEqual(card.topic, "basics/commits");
          assert.strictEqual(card.type, "fact");
        }

        const learning = yield* cards.browse({
          topic: null,
          type: null,
          state: "learning",
          page: 1,
        });
        assert.isAbove(learning.total, 0);
        assert.isTrue(learning.cards.every((card) => card.state === "learning"));

        const last = yield* cards.browse({ topic: null, type: null, state: null, page: 999 });
        assert.strictEqual(last.page, Math.ceil(all.total / 50));
      }),
    );
  });
});
