import { createServerFn } from "@tanstack/react-start";
import { Effect, Schema } from "effect";

import { CARD_STATES, Cards } from "../services/cards";
import { CARD_TYPE_LABELS, Catalog } from "../services/catalog";
import { runServer } from "./run";

const CardId = Schema.String.pipe(Schema.check(Schema.isPattern(/^[0-9a-f]{12}$/)));
const CARD_TYPES = ["trap", "fact", "comparison"] as const;

/** Today's queue: due cards first, then new cards. */
export const getTodayCards = createServerFn({ method: "GET" }).handler(() =>
  runServer(Cards.use((cards) => cards.today)),
);

export const reviewCard = createServerFn({ method: "POST" })
  .validator(Schema.toStandardSchemaV1(Schema.Struct({ cardId: CardId, knew: Schema.Boolean })))
  .handler(({ data }) => runServer(Cards.use((cards) => cards.review(data))));

/** The deck browser: one page of cards, and the topics and types to filter by. */
export const browseCards = createServerFn({ method: "GET" })
  .validator(
    Schema.toStandardSchemaV1(
      Schema.Struct({
        topic: Schema.NullOr(
          Schema.String.pipe(Schema.check(Schema.isPattern(/^[a-z0-9-]+\/[a-z0-9-]+$/))),
        ),
        type: Schema.NullOr(Schema.Literals(CARD_TYPES)),
        state: Schema.NullOr(Schema.Literals(CARD_STATES)),
        page: Schema.Int.pipe(Schema.check(Schema.isBetween({ minimum: 1, maximum: 1000 }))),
      }),
    ),
  )
  .handler(({ data }) =>
    runServer(
      Effect.gen(function* () {
        const catalog = yield* Catalog;
        const result = yield* Cards.use((cards) => cards.browse(data));
        return {
          ...result,
          topics: catalog.topics.map((topic) => ({ key: topic.key, title: topic.title })),
          types: CARD_TYPES.map((type) => ({ id: type, label: CARD_TYPE_LABELS[type] })),
        };
      }),
    ),
  );
