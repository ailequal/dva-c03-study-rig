#!/usr/bin/env node
/**
 * Command line entry point of the content toolkit.
 *
 * Run from the repository root: `npm run content -- <command>`, or through the
 * `just` recipes. Node.js runs this TypeScript file directly.
 *
 * The commands read the content of the repository root. Set `CONTENT_ROOT` to
 * another folder that holds a `content/` folder, such as `examples/sample`, to
 * read that one. A relative path counts from the repository root.
 */
import { resolve } from "node:path";

import { NodeRuntime, NodeServices } from "@effect/platform-node";
import { Effect, Layer } from "effect";
import { Argument, Command } from "effect/cli";
import { FetchHttpClient } from "effect/http";

import packageJson from "../package.json" with { type: "json" };
import {
  buildAll,
  buildCoverageFile,
  buildDocs,
  cards,
  categories,
  checkAllCommand,
  checkDocsCommand,
  checkQuestionsCommand,
  exportJson,
  ids,
  init,
  links,
  newBank,
  newTopic,
  recheck,
  show,
  stats,
} from "./commands.ts";
import { Formatter } from "./formatter.ts";
import { ContentRepository, repositoryRoot } from "./repository.ts";

const setFailureExitCode = () =>
  Effect.sync(() => {
    process.exitCode = 1;
  });

const content = Command.make("content").pipe(
  Command.withDescription("Check, generate, and report on the study content."),
  Command.withSubcommands([
    Command.make("check", {}, () => checkAllCommand).pipe(
      Command.withDescription("Run the docs check and the question bank check."),
    ),
    Command.make("check-docs", {}, () => checkDocsCommand).pipe(
      Command.withDescription(
        "Check structure, links, theory frontmatter, and outline coverage of the docs.",
      ),
    ),
    Command.make("check-questions", {}, () => checkQuestionsCommand).pipe(
      Command.withDescription(
        "Check the question banks and the exercises against the documented formats.",
      ),
    ),
    Command.make("build", {}, () => buildAll).pipe(
      Command.withDescription(
        "Regenerate the cheatsheets, the theory index, the path in outline order, and the coverage report.",
      ),
    ),
    Command.make("build-docs", {}, () => buildDocs).pipe(
      Command.withDescription(
        "Regenerate the cheatsheets, the theory index, and the path in outline order.",
      ),
    ),
    Command.make("coverage", {}, () => buildCoverageFile).pipe(
      Command.withDescription("Regenerate the coverage report of the question banks."),
    ),
    Command.make("stats", {}, () => stats).pipe(
      Command.withDescription("Print question counts per bank: type, status, and share per area."),
    ),
    Command.make("categories", {}, () => categories).pipe(
      Command.withDescription("Print the outline with question counts per bank."),
    ),
    Command.make(
      "ids",
      {
        selectors: Argument.String("selector").pipe(
          Argument.withDescription("The ID of an outline item at any level (1, 1.2), or none"),
          Argument.variadic({ min: 1 }),
        ),
      },
      ({ selectors }) => ids(selectors),
    ).pipe(Command.withDescription("Print the IDs of the questions under an outline item.")),
    Command.make("export", {}, () => exportJson).pipe(
      Command.withDescription("Print every question bank as JSON."),
    ),
    Command.make(
      "show",
      {
        id: Argument.String("id").pipe(Argument.withDescription("A question ID, such as Q-014")),
      },
      ({ id }) => show(id),
    ).pipe(Command.withDescription("Print one question with its answer.")),
    Command.make("cards", {}, () => cards).pipe(
      Command.withDescription("Print the flashcard counts and every skipped table row or item."),
    ),
    Command.make("recheck", {}, () => recheck).pipe(
      Command.withDescription(
        "List the theory files by the date they are due for a recheck against the primary source.",
      ),
    ),
    Command.make("init", {}, () => init).pipe(
      Command.withDescription(
        "Create the starting files of a kit that are missing. Existing files stay as they are.",
      ),
    ),
    Command.make(
      "new-topic",
      {
        key: Argument.String("topic").pipe(
          Argument.withDescription("<category>/<name>, such as branching/merge"),
        ),
        title: Argument.String("title").pipe(
          Argument.withDescription("The title of the topic. Made from the name when left out"),
          Argument.optional,
        ),
      },
      ({ key, title }) => newTopic(key, title),
    ).pipe(Command.withDescription("Create a theory file from the template.")),
    Command.make(
      "new-bank",
      {
        prefix: Argument.String("prefix").pipe(
          Argument.withDescription("The prefix of the question IDs, such as X for X-001"),
        ),
        file: Argument.String("file").pipe(
          Argument.withDescription("The file name in content/questions, such as extra.md"),
        ),
        title: Argument.String("title").pipe(
          Argument.withDescription("The title of the bank. Made from the file name when left out"),
          Argument.optional,
        ),
      },
      ({ prefix, file, title }) => newBank(prefix, file, title),
    ).pipe(Command.withDescription("Create a question bank and add it to the certification file.")),
    Command.make("links", {}, () => links).pipe(
      Command.withDescription(
        "Fetch every reference URL of the question banks and the exercises, and report dead links.",
      ),
    ),
  ]),
);

const contentRoot = resolve(repositoryRoot, process.env["CONTENT_ROOT"] ?? ".");
const repository = ContentRepository.layerAt(contentRoot).pipe(Layer.provide(NodeServices.layer));

const services = Layer.mergeAll(
  repository,
  Formatter.layer.pipe(Layer.provide(NodeServices.layer)),
  NodeServices.layer,
  FetchHttpClient.layer,
);

content.pipe(
  Command.run({ version: packageJson.version }),
  // Errors of the commands carry a user message that the CLI already printed.
  // They only set the exit code. Anything else is reported by the runtime.
  Effect.catchTags({
    ProblemsFound: setFailureExitCode,
    QuestionNotFound: setFailureExitCode,
    ContentReadError: setFailureExitCode,
    ContentWriteError: setFailureExitCode,
    CertificationMissing: setFailureExitCode,
    CertificationError: setFailureExitCode,
    OutlineError: setFailureExitCode,
    FormatError: setFailureExitCode,
    ScaffoldError: setFailureExitCode,
  }),
  Effect.provide(services),
  NodeRuntime.runMain,
);
