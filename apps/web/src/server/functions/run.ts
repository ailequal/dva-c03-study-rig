/**
 * Runs an Effect program of a server function through the shared runtime.
 *
 * Typed errors become what the pages expect: a "not found" for a missing
 * session, question, or theory page, and an `Error` with a readable message for
 * everything else. Unexpected failures are logged and reported generically.
 */
import { notFound } from "@tanstack/react-router";
import { Cause, Effect, Exit, Option } from "effect";

import { runtime } from "../runtime";
import type { AppServices } from "../runtime";

const NOT_FOUND: ReadonlySet<string> = new Set([
  "SessionNotFound",
  "QuestionNotFound",
  "TheoryNotFound",
  "CardNotFound",
  "RecapTargetNotFound",
  "PathNotFound",
  "NotARecap",
  "PuzzleNotFound",
  "BugNotFound",
  "RoundNotFound",
  "MatchingSetNotFound",
]);

/** Errors whose own message is meant for the learner. */
const OWN_MESSAGE: ReadonlySet<string> = new Set(["NotEnoughUnseen"]);

const MESSAGES: Readonly<Record<string, string>> = {
  AnswerLocked: "This question is already answered.",
  EmptyAnswer: "Select an option first.",
  SessionFinished: "This session is already finished.",
  SessionOpen: "This session is not finished yet.",
  QuestionNotInSession: "This question is not part of the session.",
  NoMatchingQuestions: "No question matches these settings.",
  NoRecapContent: "This topic has no cards and no questions to recap yet.",
  NothingToStudy: "Nothing is due and nothing new is left for today.",
  CardNotInRecap: "This card is not part of the recap.",
  CardAlreadyReviewed: "This card is already reviewed in this recap.",
  RecapFinished: "This recap is already finished.",
  InvalidOrder: "The order must hold every step of the puzzle once.",
  SolutionLocked: "The solution can be shown after three checks.",
  InvalidLine: "Pick a line of the code first.",
  NothingToDrill: "No item matches: you have no missed items to practice.",
  ItemNotInRound: "This item is not part of the round.",
  ItemAnswered: "This item is already answered.",
  RoundOver: "This round is already over.",
  IncompletePairing: "Connect every item on the left to one item on the right first.",
  PairsLocked: "The solution can be shown after three checks.",
  AnswerHidden: "Try once before you show the answer.",
};

const tagOf = (error: unknown): string | undefined =>
  typeof error === "object" && error !== null && "_tag" in error && typeof error._tag === "string"
    ? error._tag
    : undefined;

export const runServer = async <A, E>(effect: Effect.Effect<A, E, AppServices>): Promise<A> => {
  const exit = await runtime.runPromiseExit(effect);
  if (Exit.isSuccess(exit)) {
    return exit.value;
  }
  const error = Option.getOrUndefined(Cause.findErrorOption(exit.cause));
  const tag = tagOf(error);
  if (tag !== undefined && NOT_FOUND.has(tag)) {
    throw notFound();
  }
  if (tag !== undefined && OWN_MESSAGE.has(tag)) {
    const own =
      typeof error === "object" &&
      error !== null &&
      "reason" in error &&
      typeof error.reason === "string"
        ? error.reason
        : typeof error === "object" &&
            error !== null &&
            "message" in error &&
            typeof error.message === "string"
          ? error.message
          : "The request cannot be completed.";
    throw new Error(own);
  }
  if (tag !== undefined && tag in MESSAGES) {
    throw new Error(MESSAGES[tag]);
  }
  // The log does not go through the runtime: when its services failed to start, it would fail the same way.
  await Effect.runPromise(Effect.logError("Server function failed", Cause.pretty(exit.cause)));
  throw new Error("Something went wrong on the server. See the server log for details.");
};
