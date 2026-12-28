# Architecture

This page describes how the `study-rig` template is built, for a developer who wants to change it. To use a kit, start from the [README](../README.md) and the [tutorial](tutorial.md). To propose a change, read [CONTRIBUTING.md](../CONTRIBUTING.md) as well.

## The parts and the data flow

A kit has four parts: content files, a toolkit that reads them, an application that shows them, and a database with the study progress.

```text
content/  or  examples/sample/content/
  certification.yaml, Markdown files
        |
        |  read through the ContentRepository service
        v
packages/content  (the toolkit)
  parsers, checks, generators
        |                         |
        |  CLI (just recipes)     |  imported as @study-rig/content
        v                         v
  problems on the terminal,     apps/web  (the application)
  generated files written       Catalog: content parsed and rendered once
  back to content/                |
                                  |  server functions, Effect services
                                  v
                                data/progress.sqlite
                                what the learner did, by content ID
```

| Part                      | What it holds                                                                      |
| ------------------------- | ---------------------------------------------------------------------------------- |
| `content/`                | The certification of the kit. In the template the folder holds only `.gitkeep`     |
| `examples/sample/content` | A sample certification about Git, used by the demo and the tests                   |
| `templates/`              | The files that `just init`, `just new-topic`, and `just new-bank` copy             |
| `packages/content/`       | The content toolkit: parsers, checks, generators, and a CLI                        |
| `apps/web/`               | The study application                                                              |
| `docker/web/Dockerfile`   | The image of the application, with a development stage and a runtime stage         |
| `compose.yaml`            | The containers: application, development server, tools, demo, and end-to-end tests |
| `justfile`                | Every command. [commands.md](commands.md) lists them                               |
| `scripts/`                | Maintenance scripts, such as the dependency check, and the test of the skills      |
| `.claude/skills/`         | The Claude Code skills. [skills.md](skills.md) describes them                      |
| `data/`                   | The study progress of this machine, ignored by Git                                 |

The content is plain text: one YAML file that describes the exam, and Markdown files for the outline, the theory, the question banks, and the exercises. [content-formats.md](content-formats.md) and [certification-file.md](certification-file.md) specify the formats.

The toolkit is the only code that parses content. Its CLI checks the files and writes the generated ones (cheatsheets, theory index, study path in outline order, coverage report) back to the content folder. The application imports the same parsers.

The application reads the content once, renders its Markdown to HTML, and keeps the result in memory. The database holds only what the learner did. Its rows refer to content by ID (a question ID, a card ID, a topic key), and no content is copied into it.

Everything runs in containers through `just` recipes. The host needs Docker, `just`, and Git, and no Node.js. The [README](../README.md#requirements) names the versions.

## The content root

The content root is the folder that holds a `content/` folder. Every path that the toolkit reads or writes is a constant in `packages/content/src/layout.ts`, relative to the content root, such as `content/certification.yaml`.

Two content roots exist in the template: the repository root, and `examples/sample`. The environment variable `CONTENT_ROOT` chooses between them.

The toolkit CLI resolves `CONTENT_ROOT` from the repository root, and uses the repository root when the variable is not set (`cli.ts`). The `templates/` folder and the formatter configuration always come from the repository root.

The application reads its configuration in `apps/web/src/server/config.ts`:

- `CONTENT_ROOT` is the content root. Without it, the server searches from the working directory upward for the first folder with `content/certification.yaml`, then for the first folder with a `content` folder.
- `DATA_DIR` is the folder of `progress.sqlite`. The default is `data` in the content root.
- `MIGRATIONS_DIR` is the folder of the SQL migrations. The default is `drizzle` in the working directory, or `apps/web/drizzle` in the content root.

| Where                                         | Content root                                 | Chosen by                                                    |
| --------------------------------------------- | -------------------------------------------- | ------------------------------------------------------------ |
| Content recipes, such as `just check-content` | The repository root                          | `CONTENT_ROOT` is not set                                    |
| `just check-sample`, `just sample-build`      | `examples/sample`                            | The recipe passes `CONTENT_ROOT=examples/sample`             |
| The `web` container                           | `/opt/study`, with a copy of `content/`      | The image sets `CONTENT_ROOT`, the build copies the folder   |
| The `demo` and `web-test` containers          | `/opt/study`, with a copy of the sample      | The build argument `CONTENT_SOURCE=examples/sample/content`  |
| The `dev` container, with `just dev`          | `/workspace`, the repository as a bind mount | The upward search from `apps/web`                            |
| The `dev` container, with `just dev-sample`   | `/workspace/examples/sample`                 | The recipe passes `CONTENT_ROOT`, and a `DATA_DIR` in `/tmp` |
| Unit tests                                    | `examples/sample`, or a temporary folder     | The test builds the layer on that folder                     |

### A kit with no certification

In the template, `content/` holds only `.gitkeep`, so there is no `content/certification.yaml`. The template must still build, start, and pass its checks. `loadCertification` in `load.ts` fails with the typed error `CertificationMissing` when the file does not exist, and each caller decides what that means:

- `check-content` and `check-docs` run the Markdown checks alone. `check-questions` says that there is no question to check, and reports no problem.
- A toolkit command that needs the certification, such as `stats`, prints a message that names `just init`, and exits with code 1.
- The `Catalog` service of the application builds an empty catalog with `ready: false`. The root route then renders the welcome page (`components/welcome.tsx`) in place of every page.

`just init` creates the starting files in `content/` from `templates/`. The same code runs with the sample: `just demo` builds the runtime image with the sample content, `just dev-sample` starts the development server on it, and the tests read `examples/sample` directly.

A certification file that exists and breaks a rule is another case. See [How the catalog is loaded](#how-the-catalog-is-loaded).

## The toolkit

The toolkit is the package `@study-rig/content` in `packages/content/`. It has no build step. Node.js runs `src/cli.ts` directly (`npm run content -- <command>`), and the application imports the TypeScript source through the `exports` of the package: `src/index.ts`, and `src/render.ts` as `@study-rig/content/render`.

### Modules

| Module                                                  | What it does                                                                              |
| ------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `index.ts`                                              | The public API that the application imports                                               |
| `cli.ts`                                                | The entry point: declares the subcommands, provides the layers, sets the exit code        |
| `commands.ts`                                           | Each command as an Effect program                                                         |
| `layout.ts`                                             | Every path of the content, relative to the content root                                   |
| `repository.ts`                                         | The `ContentRepository` service: reads, writes, and lists files                           |
| `load.ts`                                               | Loads the certification, the outline, the theory, the banks, the paths, and the exercises |
| `certification.ts`                                      | Parses and validates `certification.yaml`                                                 |
| `outline.ts`                                            | Parses the exam outline into a tree of one to four levels                                 |
| `theory.ts`                                             | Parses a theory file: frontmatter, sections, recheck schedule                             |
| `questions.ts`                                          | Parses a question bank and checks every question                                          |
| `exercise.ts`                                           | The parts that the exercise formats share: IDs, the answer block, its closing fields      |
| `puzzles.ts`, `bugs.ts`, `matching.ts`, `quick-pick.ts` | Parse and check the four exercise formats                                                 |
| `paths.ts`                                              | Parses the study paths                                                                    |
| `cards.ts`                                              | Builds the flashcards from three sections of every theory file                            |
| `checks.ts`                                             | The checks of every Markdown file, and of every theory file                               |
| `markdown.ts`                                           | Line-based Markdown helpers: frontmatter, code fences, headings, link targets             |
| `problem.ts`                                            | The `Problem` type and its text form                                                      |
| `generate.ts`                                           | Builds the cheatsheets, the theory index, and the study path in outline order             |
| `reports.ts`                                            | Counts over the question banks: the coverage file, `stats`, `categories`                  |
| `formatter.ts`                                          | The `Formatter` service: formats generated text with Oxfmt                                |
| `scaffold.ts`                                           | Fills the templates of `init`, `new-topic`, and `new-bank`                                |
| `links.ts`                                              | Fetches the reference URLs and reports the ones that do not answer                        |
| `render.ts`                                             | Renders Markdown to HTML for the application, with highlighted code                       |
| `languages.ts`                                          | The languages that the renderer highlights                                                |
| `format.ts`                                             | Number formats of the reports: one decimal, percentages                                   |

The parsers are pure functions. Each one takes the text of a file and returns the parsed values with a list of problems. File and network access goes through Effect services, in `repository.ts`, `load.ts`, `commands.ts`, `formatter.ts`, and `links.ts`.

### The Effect services

`ContentRepository` (`repository.ts`) is the access to the files of one content root. `ContentRepository.layerAt(root)` builds it for a folder.

- `read(path)` reads a file. Paths are relative to the root.
- `write(path, text)` writes a file only when its text changes, and returns whether it wrote.
- `paths` is the set of every file and folder below the root, listed once and cached. It skips folders that never hold content, such as `node_modules` and `data`. Inside `content/` it skips no folder, so a theory category can have any name.
- `markdownFiles` lists the Markdown files that the checks read: `README.md`, `CHANGELOG.md`, `CONTRIBUTING.md`, `docs/`, and `content/`, below the root.

`Formatter` (`formatter.ts`) formats a generated file with Oxfmt before the repository writes it. It reads `.oxfmtrc.json` of the repository root once. A generated file is then identical to the output of `just format`, and a rebuild without content changes writes nothing.

Both services need the platform file system, which `cli.ts` provides with `NodeServices.layer`. The tests build the same layers on `examples/sample` or on a temporary folder.

### How a check reports a problem

A problem is data. The `Problem` type of `problem.ts` has a `file`, an optional `line`, an optional `subject` (such as a question ID), and a `message`. The function `problem(file, message, { line, subject })` creates one.

A check never throws and never stops at the first finding. It returns every problem of the file, and the command collects the problems of all files.

The command prints each problem with `formatProblem`, as `file:line subject: message`, then prints a summary line. When the count is not zero it fails with `ProblemsFound`, and `cli.ts` sets the exit code to 1.

The certification file and the outline are the exception in the toolkit. `loadCertification` and `loadOutline` fail with `CertificationError` or `OutlineError`, which carry the messages, because no other check can run without them. The command prints each message after the path of the file, and stops.

The application reads the content with the same parsers and loaders, and it never stops on a problem. [How the catalog is loaded](#how-the-catalog-is-loaded) says what it does with each kind.

To add a check, return one more `Problem` from the parser or from `checks.ts`, add a test in `packages/content/tests/`, and run `just check-sample`. Add the message to [content-formats.md](content-formats.md).

### How to add a command

1. Write the command in `commands.ts` as an Effect program. Read files through `ContentRepository` and the loaders of `load.ts`. For a failure that the user must read, add a `Schema.TaggedError` class with a `CliError.userMessage` getter.
2. Register it in `cli.ts` with `Command.make`, its arguments, and `Command.withDescription`. Add the tag of a new error to the `Effect.catchTags` call, so the error sets the exit code.
3. Add a recipe to the `justfile` that runs `{{ content }} <command>`, with a comment line and a group. `just` prints the comment in its list.
4. Add tests in `packages/content/tests/`.
5. Add the recipe to [commands.md](commands.md).

A recipe name is part of the interface. The skills and the messages of the toolkit name recipes, and `scripts/skills.test.ts` fails when a skill names a recipe that the `justfile` does not have.

### How to add a key to the certification file

`certification.ts` reports a key that it does not know as a problem: `unknown key '...': check its spelling, or remove it`. So a new key needs these steps:

1. Add the key to the `CertificationInput` schema, as an optional key.
2. Add its name to `KNOWN_KEYS`, under the path of the mapping that holds it. Without this entry, every kit that sets the key fails its check.
3. Add the value to the `Certification` interface, and fill in its default in `parseCertification`. A kit that does not set the key must stay valid.
4. Add tests in `packages/content/tests/certification.test.ts`.
5. Add the key to [certification-file.md](certification-file.md). Add it to `templates/content/certification.yaml` when a new kit should start with it.

## The application

The application is the package `@study-rig/web` in `apps/web/`: TanStack Start on Vite, React, Effect on the server, Drizzle with better-sqlite3, Tailwind, and shadcn/ui components. `apps/web/package.json` names the versions.

| Folder or file          | What it holds                                                                  |
| ----------------------- | ------------------------------------------------------------------------------ |
| `src/routes/`           | The pages, as file-based routes. `src/routeTree.gen.ts` is generated from them |
| `src/components/`       | React components. `ui/` holds the shadcn/ui components                         |
| `src/lib/`              | Helpers of the pages: `kit.ts`, `ids.ts`, dates, formats, theme                |
| `src/server/functions/` | The server functions that the routes call                                      |
| `src/server/services/`  | The Effect services                                                            |
| `src/server/domain/`    | Pure logic: schedules, scoring, statistics                                     |
| `src/server/db/`        | The Drizzle schema and the `Database` service                                  |
| `src/server/config.ts`  | The `AppConfig` service: content root, database file, migrations folder        |
| `src/server/runtime.ts` | The composition of the layers, and the runtime of the server                   |
| `src/server/testing/`   | The application layer for unit tests                                           |
| `drizzle/`              | The SQL migrations                                                             |
| `scripts/`              | The scripts behind `just db-backup` and `just db-restore`                      |
| `tests/e2e/`            | The end-to-end tests                                                           |

### Routes

| Route                                                        | Page                                                   |
| ------------------------------------------------------------ | ------------------------------------------------------ |
| `/`                                                          | Home: the plan of the day and the tiles of the outline |
| `/quiz`, `/quiz/$sessionId`, `/quiz/$sessionId/result`       | Quiz setup, a running session, and its result          |
| `/questions/$questionId`                                     | One question                                           |
| `/cards`, `/cards/browse`                                    | The flashcard review and the deck                      |
| `/recaps`, `/recaps/$sessionId`, `/recaps/$sessionId/result` | Study paths and recaps                                 |
| `/paths/$pathId`                                             | One study path                                         |
| `/theory/$category/$topic`                                   | One theory page                                        |
| `/exercises`                                                 | The list of exercise types                             |
| `/puzzles`, `/bugs`, `/matching`, `/rounds`                  | One exercise type each, with a route per item or round |
| `/stats`, `/settings`, `/guide`, `/tutor`                    | Statistics, settings, the guide, and the tutor page    |
| `/api/health`                                                | The health endpoint of the container, as JSON          |

The root route (`routes/__root.tsx`) loads what every page needs, and renders the header. [study-model.md](study-model.md) explains what the pages do for the learner.

### From a route to the database

A route calls a server function in its `loader`, or from an event handler. A route with an ID in its URL checks it first with `requireId` of `lib/ids.ts`, so a value that cannot be an ID gives a "not found" page.

A server function (`createServerFn`) validates its input with an Effect `Schema`, then passes an Effect program to `runServer` of `functions/run.ts`. The program uses services, and no server function touches the database directly.

`runServer` runs the program on the one `ManagedRuntime` of `runtime.ts` and translates a typed error by its tag:

- A tag of the `NOT_FOUND` set becomes the "not found" page.
- A tag of the `MESSAGES` table becomes an `Error` with a sentence for the learner.
- Any other failure goes to the server log, and the page shows a generic message.

A new typed error needs an entry in one of the two, or the learner sees the generic message.

### Services and layers

Every service is a `Context.Service` class with a static `layer`. `makeAppLayer` in `runtime.ts` composes the layers in dependency order:

1. `AppConfig`.
2. `Database` and `Catalog`.
3. `SettingsStore`, then `ProgressStore`.
4. `AppInfo`, `Bugs`, `Cards`, `Matching`, `Puzzles`, `Quiz`, `Rounds`, and `Stats`.
5. `Goals`.
6. `Milestones` and `Recaps`.

| Service                                 | What it does                                                                      |
| --------------------------------------- | --------------------------------------------------------------------------------- |
| `AppConfig`                             | Finds the content root, the database file, and the migrations folder              |
| `Database`                              | Opens the SQLite file, applies the migrations, runs queries and transactions      |
| `Catalog`                               | Holds the content, parsed and rendered to HTML                                    |
| `SettingsStore`                         | The settings of the learner, one row per setting                                  |
| `ProgressStore`                         | Attempts, bookmarks, and notes per question, and the current study day            |
| `AppInfo`                               | The `KitInfo` value that every page receives                                      |
| `Quiz`                                  | Quiz sessions: practice, due questions, mistakes review, and exam simulation      |
| `Cards`                                 | Flashcard reviews: the queue of the day, one review, the deck                     |
| `Recaps`                                | Recaps of a topic or a tile, the "Study now" session, progress on the study paths |
| `Puzzles`, `Bugs`, `Matching`, `Rounds` | The four exercise types                                                           |
| `Stats`                                 | The figures of the Stats page                                                     |
| `Goals`                                 | The daily goal and the streak                                                     |
| `Milestones`                            | Markers that are reached once                                                     |

`makeAppLayer` takes the configuration layer and, optionally, the catalog layer as arguments. The server passes `AppConfig.layer`, which reads the environment. The tests pass fixed values.

The services keep an answer on the server until the learner may see it. The correct option of a question, the defective line of a snippet, and the order of a puzzle reach the browser only after an answer or a reveal. A new service function must follow the same rule.

### The domain folder

`src/server/domain/` holds the rules as pure functions: the interval ladders of cards and questions, the study day, the draw of an exam simulation, scoring, mastery, the daily goal, the tiles, and the statistics. These files use no service, no database, and no clock.

A service reads rows, calls a domain function, and writes rows. Each domain file has its test next to it, and the tests need no layer.

### How the certification reaches the pages

No page contains a word of a particular exam. The names, the words of the outline levels, the exam simulation, and the parts that are turned on come from the certification file, in three steps:

1. `AppInfo` (`services/app-info.ts`) builds a `KitInfo` value from the catalog: `ready`, the content problems, the title, the name of the certification, the words of the `domain`, `group`, and `objective` levels, the exam simulation, the banks, and the exercises that have content.
2. The root route calls the server function `getShell` in its loader. The answer carries the `KitInfo` as `kit`, with the theme, the time zone, and the daily goal.
3. A component calls `useKit()` of `lib/kit.ts`, which reads the loader data of the root route. `pageTitle` of the same file builds the title of a page.

A page that needs a new fact about the certification gets it as a new field of `KitInfo`.

The code names the three roles of the outline levels `domain`, `group`, and `objective`. A `domain` is a first-level item, a `group` is a tile, and an `objective` is a last-level item. The code calls a question bank a `bank`, and the pages call it a "question set".

### The database schema and the migrations

`src/server/db/schema.ts` defines the tables. Times are UTC text in ISO 8601 form, and a `day` column holds the local study day as `YYYY-MM-DD`.

| Table                           | One row is                                                                 |
| ------------------------------- | -------------------------------------------------------------------------- |
| `sessions`                      | A session of one of the five kinds of `SESSION_KINDS`                      |
| `attempts`                      | An answer to a question in a session                                       |
| `question_state`                | The bookmark and the note of a question                                    |
| `card_state`                    | The schedule of a flashcard                                                |
| `card_reviews`                  | A review of a flashcard                                                    |
| `recaps`                        | A finished recap, with one of the three targets of `RECAP_TARGETS`         |
| `daily_targets`                 | The targets of a study day                                                 |
| `exercise_tries`                | The tries of an ordering puzzle, a find the bug snippet, or a matching set |
| `quick_rounds`, `quick_answers` | A quick pick round, and an answer in it                                    |
| `milestones`                    | A milestone that was reached                                               |
| `settings`                      | A setting as a JSON value                                                  |

The `kind` of a session is one of five values. [study-model.md](study-model.md) names the same five kinds in the words of the pages.

| `kind`     | Session                                                      | Created by |
| ---------- | ------------------------------------------------------------ | ---------- |
| `practice` | Practice                                                     | `Quiz`     |
| `review`   | Due questions                                                | `Quiz`     |
| `mistakes` | Mistakes review                                              | `Quiz`     |
| `exam`     | Exam simulation                                              | `Quiz`     |
| `recap`    | A recap of a topic or of a tile, and the "Study now" session | `Recaps`   |

A row of `recaps` has a `target_kind`: `topic` for a recap of a theory file, `group` for a recap of a tile, and `daily` for a "Study now" session. Quick pick rounds are not sessions: they have their own two tables.

An exam question that the learner left unanswered is stored in `attempts` with an empty selection, for the exam score. The code that counts answers skips these rows: the progress of a question, the daily goal, the milestones, and the stats.

The migrations are SQL files in `apps/web/drizzle/`. Drizzle Kit generates them from the schema: run `npm run db:generate --workspace @study-rig/web` in `just shell`. The first migration is `0000_initial`.

The `Database` layer opens the file, turns on write-ahead logging and foreign keys, and applies the migrations that the file does not have yet. A kit keeps its `data/progress.sqlite` across updates of the template, so a schema change ships as a new migration file next to the existing ones.

### How the catalog is loaded

The `Catalog` layer (`services/catalog.ts`) loads the content once:

1. It builds a `ContentRepository` on the content root and calls the loaders of the toolkit.
2. It renders the Markdown of the questions, the exercises, and the flashcards to HTML with `createRenderer` of `@study-rig/content/render`.
3. It builds the lookup maps by ID and the plan of the exam simulation.

Theory pages are rendered at the first request, then kept.

The runtime builds the layers on first use. In a container, the first use is the health check, which requests `/api/health` while the container starts.

Content that breaks a rule does not fail the layer. The application starts, the health check passes, and the catalog holds what it can use:

| Content                                             | What the catalog does                                                                                                                             |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| No certification file                               | It is empty, with `ready: false` and no problems. Every page shows the welcome page                                                               |
| A certification file or an outline with problems    | It is empty, with `ready: false`, and it carries the problems as `file: message` in `contentProblems`. Every page shows "The content needs a fix" |
| A question or an exercise that a problem names      | It leaves the item out. `withoutBroken` compares the `subject` of each problem with the IDs                                                       |
| A study path with a problem                         | It leaves the path out                                                                                                                            |
| A theory file with a missing or invalid frontmatter | It leaves the file out, with its flashcards and its theory page                                                                                   |
| Two flashcards with the same ID                     | It keeps the first one                                                                                                                            |

For the first two rows, `AppInfo` passes `ready` and the problems to the pages, and the root route (`routes/__root.tsx`) renders `Welcome` of `components/welcome.tsx` in place of the page. With problems, that component shows the list and the four commands of the author loop.

For a certification file or an outline with problems, the layer logs an error that names `just check-content`. For the banks, the exercises, the study paths, and the flashcards, it logs a warning with the first five problems and the recipe to run.

The layer fails only when a file cannot be read or rendered. Then every request fails, the health check included.

The catalog never reloads. The `web` image holds a copy of the content, so `just up` rebuilds the image after a content change.

## The containers

### Services

| Service    | Profile | Image                            | What it is for                                                                                                 |
| ---------- | ------- | -------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `web`      | none    | `runtime` stage, with `content/` | The application for studying. `just up` starts it on port 3000                                                 |
| `dev`      | `dev`   | `dev` stage                      | The development server with live reload. `just dev` starts it, and `just dev-sample` starts it with the sample |
| `tools`    | `tools` | `dev` stage                      | One-off commands: the toolkit CLI, lint, format, type check, tests                                             |
| `demo`     | `demo`  | `runtime` stage, with the sample | The application with the sample. `just demo` starts it on port 3001                                            |
| `web-test` | `e2e`   | `runtime` stage, with the sample | The target of the end-to-end tests. It publishes no port                                                       |
| `e2e`      | `e2e`   | The Playwright image             | Runs the end-to-end tests against `web-test`                                                                   |

Every published port is bound to `127.0.0.1`. `WEB_PORT` and `DEMO_PORT` change the ports. `web` and `dev` use the same port, so `just dev` runs `just down` first.

### Image stages

`docker/web/Dockerfile` has these stages:

- `base` is the Node.js image, pinned by tag and digest.
- `dev` installs the dependencies with `npm ci` as the user `node`. Its command is the development server.
- `build` copies `packages/` and `apps/`, and runs the production build.
- `runtime` starts again from `base`. It copies the build output, the migrations, and the content, and runs `node server/index.mjs` as the user `node`.

The build argument `CONTENT_SOURCE` names the content folder that the `runtime` stage copies to `/opt/study/content`. The default is `content`. The `demo` and `web-test` services set it to `examples/sample/content`.

### Volumes

- `dev`, `tools`, and `e2e` mount the repository at `/workspace`.
- Three named volumes hold `node_modules` of the root and of the two workspaces. The containers then get Linux builds of native modules, and the `node_modules` folders of the host stay unused.
- `web` mounts `./data` at `/data`, the folder that the runtime image keeps writable for the user `node`.
- `demo` and `web-test` mount a tmpfs at `/data`. Their progress is gone when the container stops, and they never touch `./data`.

`just install` runs `npm ci` into the named volumes. The private recipe `ensure-deps` does the same when a dependency is missing, and many recipes depend on it.

`just dev-sample` runs the `dev` service with `CONTENT_ROOT=/workspace/examples/sample` and with `DATA_DIR` in `/tmp` of the container. Its progress is gone when the container stops, and it never touches `./data`.

### Names

`compose.yaml` sets no project name, no image name, and no container name. Docker Compose then derives the project name from the folder of the kit, and names the containers, the built images, the volumes, and the network after it.

Two kits in two folders share nothing: each has its own images, its own `node_modules` volumes, and its own containers. `COMPOSE_PROJECT_NAME` chooses another name. Two kits that run at the same time need different values of `WEB_PORT`.

`just clean` removes the containers, the volumes, and the built images of one kit, and leaves `data/` in place.

### Hardening of the runtime container

`web`, `web-test`, and `demo` share the `x-runtime` block of `compose.yaml`:

- `init: true` runs an init process as PID 1.
- `read_only: true` makes the root file system read-only. `/tmp` is a tmpfs, and `/data` is the only other writable path.
- `cap_drop: ALL` drops every Linux capability.
- `no-new-privileges` blocks privilege escalation.

The image adds its own measures. The process runs as the user `node`, and the application files belong to `root`, so the process cannot change them. The image defines a health check on `/api/health`, and `just up` and `just demo` wait until the container is healthy.

## Tests

### Unit tests

Vitest runs the unit tests from the root `vitest.config.ts`, in the `tools` container. The configuration includes these places:

- `packages/*/tests/**/*.test.ts`, the tests of the toolkit.
- `apps/*/src/**/*.test.{ts,tsx}`, the tests of the application, next to the code.
- `scripts/**/*.test.ts`, the tests of the maintenance scripts and of the skills.

The toolkit tests parse fixture text from `packages/content/tests/helpers.ts`. `sample.test.ts` runs the content checks on `examples/sample`, and asserts that the sample has every kind of content and enough questions in every first-level item for two exam simulations.

`scripts/skills.test.ts` reads the skills in `.claude/skills/`. It asserts which skills exist, that each one has the name of its folder and a description, that a skill names only recipes that the `justfile` has, and that the tutor skill has read-only tools. The tests in `scripts/lib/` cover the helpers of the dependency check.

The service tests of the application use `src/server/testing/layer.ts`:

- `describeIsolated` gives every test the real layers on the sample certification, with an in-memory SQLite database and the real migrations. Each test starts from an empty database. The catalog is loaded once per test file.
- `appLayerAt(contentRoot)` builds the application on another content root. `services/shapes.test.ts` uses it for content that the sample does not cover: a folder with no certification, a certification file that breaks its rules, and an outline with one level, no weights, no exam simulation, and one exercise turned off.

### End-to-end tests

The end-to-end tests are Playwright tests in `apps/web/tests/e2e/`. They run against the production image with the sample content, and they assert on that content.

`just test-e2e` does these things:

1. It builds the image of `web-test`.
2. It removes a `web-test` container of an earlier run.
3. It runs the `e2e` service, which waits until `web-test` is healthy, then runs `npx playwright test` with `E2E_BASE_URL=http://web-test:3000`.
4. It removes the `web-test` container, and exits with the status of the tests.

Every run starts with empty progress. All tests share one progress store, so `playwright.config.ts` sets one worker and no parallel runs. The `chromium` project runs every file except `phone.spec.ts`, and the `phone` project runs that file afterwards on a phone-sized screen.

The version of the Playwright image in `compose.yaml` must match the version of `@playwright/test` in `apps/web/package.json`.

### Which recipe runs what

| Recipe                 | What it runs                                                                                                    |
| ---------------------- | --------------------------------------------------------------------------------------------------------------- |
| `just check-content`   | Both content checks on `content/`: the docs check, then the questions check                                     |
| `just check-docs`      | The first half: the Markdown checks of the documentation and of `content/`, and the theory checks of `content/` |
| `just check-questions` | The second half: the checks of the question banks and the exercises of `content/`                               |
| `just check-sample`    | Both content checks on `examples/sample`                                                                        |
| `just lint`            | Oxlint, with the type-aware rules                                                                               |
| `just format-check`    | Oxfmt in check mode, on code and Markdown                                                                       |
| `just typecheck`       | `tsc --noEmit` in each workspace, then `tsc -p scripts`                                                         |
| `just test`            | The unit tests                                                                                                  |
| `just check`           | `check-docs`, `check-questions`, `check-sample`, `lint`, `format-check`, `typecheck`, and `test`, in this order |
| `just all`             | `content-build`, then `check`                                                                                   |
| `just test-e2e`        | The end-to-end tests. It is not part of `just check`                                                            |

`just check`, `just check-content`, and `just test-e2e` run the private recipe `ensure-deps` first.

Which check when: day to day, an author runs `just check-content`. Before sharing a kit, and after an update of the template, the author runs `just check`, which adds the checks of the sample and of the code. A contributor runs `just check` and `just test-e2e` before a pull request.

In the template, `content/` has no certification, so `check-docs` and `check-questions` check the Markdown of the documentation only. `check-sample` is the recipe that runs every content check on real content.

The `justfile` sets `quiet`, so a recipe prints its result and not the Docker command behind it. It sets `dotenv-load`, so a `.env` file next to it can hold `WEB_PORT` and `DEMO_PORT`.

## Tooling and conventions

### TypeScript

Node.js runs the TypeScript of the toolkit and of the scripts directly, and Vite bundles the application. No step compiles TypeScript to files: `tsconfig.base.json` sets `noEmit`, and `tsc` only checks types.

- `tsconfig.base.json` turns on `strict`, `noUncheckedIndexedAccess`, `noImplicitOverride`, and `isolatedModules`.
- The toolkit and the scripts set `erasableSyntaxOnly`. TypeScript then rejects syntax that Node.js cannot strip, such as enums and parameter properties.
- Imports in the toolkit and the scripts name the file with its `.ts` extension (`allowImportingTsExtensions`, with `NodeNext` module resolution). The toolkit also sets `verbatimModuleSyntax`, so a type is imported with `import type`.
- The application uses `Bundler` resolution, imports without extensions, and the alias `@/` for `apps/web/src/`.
- Every package is an ES module.

### Effect

- An error that a caller handles is a `Schema.TaggedError` class, and the code matches it by tag.
- A service is a `Context.Service` class with a static `layer`.
- Input from outside (the certification file, frontmatter, the input of a server function, a setting) is validated with `Schema`.

### Lint and format

Oxlint reads `.oxlintrc.json`. The `correctness` and `suspicious` categories are errors, and `perf` is a warning. Type-aware rules are on, with `typescript/no-floating-promises`, `typescript/no-misused-promises`, and `import/no-cycle` as errors.

Oxfmt reads `.oxfmtrc.json` and formats code and Markdown. It ignores generated files, such as `routeTree.gen.ts` and `apps/web/drizzle/meta/`, and the folders `data/` and `temp/`. In `find-the-bug.md` it leaves the code blocks as written.

`just format` formats everything, and `just format-md <paths>` formats the given files. `.editorconfig` sets UTF-8, line feeds, and two spaces (four in the `justfile`).

### Dependencies

- `.npmrc` sets `save-exact=true`, so every `package.json` names exact versions. `npm ci` installs from the lockfile.
- `.npmrc` sets `min-release-age`: npm does not install a release that is younger than that number of days.
- `.npmrc` sets `engine-strict=true`, and the root `package.json` names the versions of Node.js and npm that it accepts, under `engines`.
- The root `package.json` lists, under `allowScripts`, the packages whose install scripts may run.
- The container images are pinned by tag and digest: the Node.js image in the `Dockerfile`, and the Playwright image in `compose.yaml`.

`scripts/deps-check.ts` (`just deps-check`) lists the updates that the project may take, and changes nothing. For npm packages it reads `npm outdated`. For each pinned image it asks the registry for a newer tag of the same major version, or for a new digest of the same tag, and proposes only an image that is at least `min-release-age` days old. The Playwright image follows the version of `@playwright/test`.

The script prints the `image:tag@digest` line to copy, after the word `pin:`. Its pure helpers are in `scripts/lib/versions.ts`, and its registry client is in `scripts/lib/registry.ts`. [CONTRIBUTING.md](../CONTRIBUTING.md#dependencies) has the steps of an update.

## What belongs to the template and what belongs to a kit

A kit is a copy of the template with one certification. The author of a kit edits `content/` only, and `data/` holds the progress of one machine. Every other file belongs to the template, so the author can merge a newer version of the template into the kit.

In the template, `content/` holds only `.gitkeep`. `just init` creates the starting files of a kit from `templates/`. One of them is `content/README.md`, a copy of `templates/content/README.md`, so the template itself has no page in `content/` that could conflict with the page of a kit. [updating.md](updating.md) describes that merge, and [create-a-certification.md](create-a-certification.md) describes the work of the author.

| Belongs to the kit | Belongs to the template                                                                   |
| ------------------ | ----------------------------------------------------------------------------------------- |
| `content/`         | `apps/`, `packages/`, `templates/`, `examples/`, `scripts/`, `docker/`, `.claude/skills/` |
| `data/`            | `justfile`, `compose.yaml`, the configuration files, `docs/`, and the root Markdown files |

This split sets rules for a change to the template:

- **No exam in the code.** Names, level words, exam numbers, banks, categories, and exercise switches come from `certification.yaml`. A new option is a new key in `certification.ts`, with an entry in `KNOWN_KEYS`. See [How to add a key to the certification file](#how-to-add-a-key-to-the-certification-file). The optional keys that exist have defaults, such as `exam.simulation` and `theory.recheck_days`, so a kit that does not set them stays valid.
- **The content formats are a contract.** The files of an existing kit must still pass the checks after an update. A check that rejects content that passed before, or a key that becomes required, breaks every kit at its next update.
- **IDs are stable.** The database refers to content by ID. A change to how an ID is made, such as the hash in `cardId` of `cards.ts`, detaches the stored progress from the content.
- **The database moves forward by migrations.** A kit keeps its progress file across updates.
- **Three states must work.** The application and the toolkit run with no certification, with the sample, and with a certification of another shape: one to four outline levels, with or without weights, with or without an exam simulation, with any exercise turned off.
- **`content/` of the template stays empty.** It holds only `.gitkeep`. The starting files of a kit are in `templates/`, and the scaffolding commands copy them. A new starting file goes to `templates/content/` and to `STARTING_FILES` in `scaffold.ts`.
- **The sample shows every format.** It is the demo and the fixture of the tests. A new format or page needs sample content, and a change to the sample can change what the end-to-end tests see. `just sample-build` regenerates its generated files.
- **A kit needs no edit outside `content/`.** A change that asks the author to edit another file creates a merge conflict at every update.

The author of a kit learns about a change from [CHANGELOG.md](../CHANGELOG.md). [troubleshooting.md](troubleshooting.md) and the [glossary](glossary.md) cover the terms and the common failures.
