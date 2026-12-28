# Troubleshooting

This page lists the problems that a first run of a `study-rig` kit meets most often. Each entry says what you see, why, and what to do. [Commands](commands.md) describes every recipe named here.

## Look here first

Two recipes answer most questions:

- `just ps` shows which containers of the kit run, and on which port.
- `just logs` shows what the application reported when it started. Press Ctrl+C to leave it.

A failed recipe ends with a line that starts with ``error: recipe `up` failed``, with the name of the recipe. The reason is in the lines above that one.

Many entries end with the author loop. It is these four commands, in this order:

```bash
just format
just content-build
just check-content
just up
```

[The author loop](commands.md#the-author-loop) says what each one does.

## Install and start

### `just` reports an unknown setting

**What you see:** every recipe stops at once with an error about a setting of the `justfile`, such as:

```console
error: Unknown setting `minimum-version`
```

**Why:** your `just` is older than the kit needs. The `justfile` asks for version 1.55 or later. An error about another setting in the first lines of the `justfile` has the same cause.

**What to do:** update `just`, then check with `just --version`.

### Docker is not running

**What you see:** the recipe stops at once, with a message that starts with `failed to connect to the docker API` and that asks you to `check if the path is correct and if the daemon is running`.

**Why:** every recipe runs in a container, and Docker is not started.

**What to do:** start Docker and wait until it is ready. `docker info` answers without an error when it is. Then run the recipe again.

### The port is already in use

**What you see:** `just up` or `just demo` fails, and a line that starts with `Error response from daemon` ends with one of these:

- `Bind for 127.0.0.1:3003 failed: port is already allocated`
- `listen tcp4 127.0.0.1:3002: bind: address already in use`

The number after `127.0.0.1:` is the port.

**Why:** something else uses the port. The first message means another container, often another kit. The second means another program on the computer.

**What to do:** start the application on a free port, with `WEB_PORT=3002 just up`. For the demo, use `DEMO_PORT=3003 just demo`. To keep the port, write it in a `.env` file, as [Run two kits on one machine](commands.md#run-two-kits-on-one-machine) shows.

### The build prints a warning about a WebAssembly module

**What you see:** a line in the output of `just up` or `just demo` that contains this text:

```console
[plugin unwasm] Failed to load the WebAssembly module; falling back to module mode: Cannot resolve module "env" (from: /workspace/node_modules/shiki/dist/onig.wasm)
```

**Why:** the build of the application reports that it loads one module in another way.

**What to do:** nothing. The build goes on, and the application starts.

### A recipe cannot find a package

**What you see:** a recipe of the toolkit, such as `just stats` or `just format`, fails with an error about a package or a module that is missing.

**Why:** the packages live in Docker volumes of the kit. The volumes can fall behind, for example after an update of the template that changed the packages. Some recipes repair this on their own (`just check`, `just check-content`, `just content-build`, `just init`, and others). The rest do not.

**What to do:** run `just install`, then run the recipe again.

## Content

### The welcome page appears instead of my content

**What you see:** the application shows "Welcome to study-rig" and four steps, on every page. The log says `Catalog loaded: 0 questions, 0 theory files, 0 cards`.

**Why:** the application was built without a certification. One of these is true:

- `content/certification.yaml` does not exist yet.
- You created it after the last `just up`. The application holds a copy of `content/` from the moment it was built.
- You look at the wrong port. `just up` uses 3000, and `just demo` uses 3001.

**What to do:** run `just init` if the file is missing, and describe your exam in the new files. Then run the author loop. The [tutorial](tutorial.md) and [Create a certification](create-a-certification.md) give the full steps.

### My change does not appear in the application

**What you see:** you edited a file in `content/`, and the application still shows the old text.

**Why:** the application reads a copy of `content/` that `just up` made.

**What to do:** run the author loop, then reload the page. `just up` is its last command, and it makes a new copy.

### The check says that a file is out of date

**What you see:** `just check-content` fails with lines such as:

```console
content/cheatsheets/exam-traps.md: out of date, run just content-build
content/paths/outline.md: out of date, run just content-build
```

You may also notice that a cheatsheet shows old text, or that a new theory file is missing from the study path in outline order.

**Why:** these are generated files. They change only when `just content-build` runs, and the check compares them with what the content gives now.

**What to do:** run `just content-build`, then `just check-content` again. In the author loop, `just content-build` comes before the check for this reason.

### `content/certification.yaml not found`

**What you see:** a recipe such as `just stats` fails with:

```console
ERROR
  content/certification.yaml not found. Run 'just init' to create it, then describe your exam in it. See docs/create-a-certification.md.
```

The line that names the failed recipe follows.

**Why:** the recipe reads your certification, and the kit has none yet.

**What to do:** run `just init`, then describe your exam as [Create a certification](create-a-certification.md) explains. To look at the sample in the meantime, use `just demo`.

### Every page says "The content needs a fix"

**What you see:** the application starts, and every page shows "The content needs a fix" with a list such as:

```text
content/certification.yaml: unknown key 'outline.tile_levl': check its spelling, or remove it
content/certification.yaml: exam.pass_percent must be from 1 to 100
```

`just logs` shows the same list after `The content cannot be used`, and `just check-content` prints it too.

**Why:** the application cannot use the content while the certification file or the outline breaks a rule. Three things cause it:

- `content/certification.yaml` has a problem.
- `content/exam/outline.md` is missing (`content/exam/outline.md: file not found`) or has a problem.
- The key `exam.distribution` of the certification file does not match the outline.

Your progress is untouched.

**What to do:** fix what the list names. [The certification file](certification-file.md) explains the messages of the certification file, and [Content formats](content-formats.md) the messages of the outline. Then run the author loop.

### The application starts, but the log shows content problems

**What you see:** the application works, and `just logs` shows a warning:

```console
[22:15:53.969] WARN (#4): The question banks have 2 problems. The questions they name are left out. Run just check-content. [
  'content/questions/questions.md:7 Q-001: missing field Answer',
  "content/questions/questions.md:26 Q-002: Outline '9.9.9' is not the ID of a Skill of the outline, or 'none'"
]
[22:15:54.063] INFO (#4): Catalog loaded: 39 questions, 6 theory files, 105 cards
```

`just logs` puts the name of the container, `web-1`, in front of each line.

**Why:** problems in these files do not stop the application: question banks (even a bank whose file is missing), ordering puzzles, find-the-bug snippets, quick pick items, matching sets, study paths, and flashcards. It logs a warning for each kind, which names `just check-content`, and goes on.

Each warning shows the number of problems and the first five. The application does not repair the content: a question or an exercise that a problem names is left out, so it never appears with a missing answer. In the example, the application runs without Q-001 and Q-002.

**What to do:** run `just check-content`, which runs both checks, and fix every problem. Then run the author loop. Its check comes before `just up`, so a problem never reaches the application unseen.

### Permission denied on Linux

**What you see:** on Linux with Docker Engine, a recipe that writes a file fails with `EACCES` or `permission denied`: `just init`, `just format`, `just content-build`, or `just up` when it creates `data/progress.sqlite`.

**Why:** the containers run as the user with ID 1000, and they write into the folder of the kit. The first user of a Linux computer has that ID. A user with another ID owns files that the containers cannot change. `id -u` prints your ID. Docker Desktop, on macOS and on Linux, maps the users by itself and does not have this limit.

**What to do:** let other users write to the folders that the recipes change:

```bash
chmod -R a+rwX content data
```

`just format` writes to every file it formats, so for that recipe give the same access to the whole folder of the kit: `chmod -R a+rwX .`

This case is not tested on a Linux desktop. The checks of the template run on Linux with this same step.

## Checks

### `just check` fails on formatting

**What you see:** the step `format-check` of `just check` prints `Checking formatting...`, lists one or more files, and prints a line that starts with `Format issues found`. Then `just check` stops.

**Why:** the listed files are not formatted as the kit expects, for example a table that is not aligned. This check reads the Markdown files of your content too.

**What to do:** run `just format`, then `just check` again. `just format` is the first command of the author loop, so a kit that follows the loop passes this step. To format a few files only, run `just format-md <file> <file>`.

### I do not understand a check message

**What you see:** a line such as `content/questions/questions.md:7 Q-001: missing field Answer`.

**Why:** the line names the file, the line number where there is one, the ID of the question or exercise, and the rule that the content breaks.

**What to do:** look the message up. Two pages explain the messages:

- [Content formats](content-formats.md) explains the messages of the content: the outline, the theory files, the question banks, the exercises, and the study paths.
- [The certification file](certification-file.md) explains the messages of the certification file. They start with `content/certification.yaml:`.

`just show Q-001` prints the question as it is written in its bank.

### The check says that `last_verified` is in the future

**What you see:**

```console
content/theory/general/my-topic.md: last_verified 2026-12-30 is in the future
```

**Why:** the date in `last_verified` of that theory file is more than one day ahead. The check accepts a date up to one day after the current day in UTC, so the date of today passes in every time zone. This example ran on 2026-12-28.

**What to do:** set `last_verified` to the day you checked the facts of the file. A typing error in the year or the month gives this message.

### `just check` stops at a check of the sample or of the code

**What you see:** your own content passes, and a later step of `just check` fails: `check-sample`, `lint`, `format-check`, `typecheck`, or `test`.

**Why:** `just check` adds the checks of the sample and of the code to the checks of your content. It stops at the first step that fails.

**What to do:** day to day, `just check-content` is enough. Run `just check` before you share a kit and after an update of the template. If one of its later steps fails then, read [Updating](updating.md), and [CONTRIBUTING.md](../CONTRIBUTING.md) if you changed the code.

### The check prints a line that starts with `Draft:`

**What you see:**

```console
0 theory files, 0 study paths, 3 Objectives, 0 problems
Draft: 3 Objectives of 3 without a theory file yet (1.1, 1.2, 2.1). Set draft to false in content/certification.yaml when the content is complete.
0 questions in 1 bank, 0 ordering puzzles, 0 find-the-bug snippets, 0 quick pick items, 0 matching sets, 0 problems
```

**Why:** the certification file has `draft: true`. The checks then accept an item of the outline without a theory file, and a question bank without questions. The line tells you how much is left. This example is a kit right after `just init`.

**What to do:** nothing while you write. When the content is complete, set `draft: false`. The checks then report every gap as a problem.

### A theory file is "due for a recheck"

**What you see:** the check passes, and its first part ends with a reminder:

```console
Reminder: 1 theory file due for a recheck against the primary source. Run just recheck.
```

**Why:** each theory file records the day its facts were last checked, in `last_verified`. After `recheck_days` (90 unless you set another value), the file is due. This is a reminder, not a problem.

**What to do:** run `just recheck` to see which files are due. Check the facts of each file against your primary source, then set `last_verified` to the day of the check. [Content formats](content-formats.md) describes both keys.

## Studying

The application calls a question bank a "question set". The texts quoted in this section use that name.

### The exam simulation is shorter than the exam

**What you see:** with the mode "Exam simulation", the quiz page shows a count below the size of the exam, and says "the question sets are too small for the full" number, "so this exam is shorter."

**Why:** the simulation takes a fixed number of questions from each first-level item of the outline, by its weight or as `exam.distribution` of the certification file sets it. When an item has fewer questions than its share, the exam gets fewer. Questions outside the outline and questions with the status `legacy` do not count.

**What to do:** write more questions for the items that are short. `just stats` shows the count per item next to its weight, and `just categories` shows the count per item of the outline. [Study model](study-model.md) explains how the simulation draws its questions.

With the option "Only questions I have never answered", the page says how many questions of the exam split "are left that you have never answered." Turn the option off to take a regular exam.

### A question does not show up

**What you see:** a question that you wrote is missing from a practice session, from the exam simulation, or from the whole application.

**Why and what to do:** check these causes in order.

1. **The application is older than the question.** Run the author loop.
2. **The toolkit does not see the question.** Run `just show <ID>`. If it prints `No question with ID`, the heading of the question or the list `banks` of the certification file is wrong. Run `just check-content`.
3. **The question has the status `legacy`.** The application never asks a legacy question.
4. **The question is outside the outline** (`Outline: none`). Practice leaves these background questions out unless you turn on "Include background questions in practice" in the settings. The exam simulation never uses them.
5. **The choices of the practice session leave it out.** On the quiz page, these are the question set, the items of the outline that you ticked, the filter ("Never seen", "Wrong before", or "Bookmarked"), and the option "Only questions with a block of code or text to read". The filter "All questions" leaves nothing out.

[Content formats](content-formats.md) describes the fields of a question.

## Progress and data

### The progress is gone after a restore

**What you see:** after `just db-restore`, the application shows the progress of the backup, and the progress from before is missing.

**Why:** a restore replaces the whole progress. It does not merge.

**What to do:** the restore saved the progress from before. Look in `data/backups/` for the newest file with `before-restore` in its name, and restore that one: `just db-restore data/backups/<file name>`.

### The progress is gone after a reset

**What you see:** after `just db-reset` and `just up`, the application starts with empty progress.

**Why:** a reset deletes the progress and makes no copy.

**What to do:** if you ran `just db-backup` before, restore the newest file of `data/backups/`. Without a backup, the progress cannot be brought back.

### The progress is missing, and I did not restore or reset

**What you see:** the application starts empty, or with older progress than you expect.

**Why:** you probably look at another application. The demo has its own progress, and every kit has its own `data/` folder. A kit on another computer has its own progress too, until you move a backup there.

**What to do:** run `just ps` and compare the port with the address in the browser. Check that you are in the folder of the right kit. For two computers, read [Back up, restore, and move your progress](commands.md#back-up-restore-and-move-your-progress).

### The demo keeps no progress

**What you see:** you study in the demo, stop it, and start it again. Your answers are gone.

**Why:** this is intended. The demo keeps its progress in memory, so it never mixes with yours. The progress is gone when the demo stops.

**What to do:** to keep progress, study your own certification with `just up`. Its progress is in `data/progress.sqlite`.

### A backup or a restore is refused

**What you see:** `just db-backup` says `No progress database at data/progress.sqlite. Nothing to back up.`, or `just db-restore` says `No file at ...` or names another reason.

**Why:** a backup needs progress to copy: the application must have started once with `just up`. A restore accepts only a backup that sits inside the folder of the kit and that this version of the kit can read.

**What to do:** [Back up, restore, and move your progress](commands.md#back-up-restore-and-move-your-progress) lists every message and its cause.

## Docker and disk

### Docker uses a lot of disk space

**What you see:** Docker reports a lot of space in use. `docker image ls` lists images that start with the name of the folder of the kit.

**Why:** each kit has its own images and volumes. The application, the demo, the test application, and the development server have one image each, and the development image is the largest.

**What to do:** run `just clean` in the folder of the kit and type `y`. It removes the containers, volumes, and images of that kit, and keeps your progress in `data/`. The next recipe builds what it needs again. [Stop, clean up, and uninstall](commands.md#stop-clean-up-and-uninstall) says what stays in Docker after that.

### Two kits collide

**What you see:** one of these:

- The second kit fails to start with `port is already allocated`.
- `just up` in one kit replaces the application of the other, or `just down` in one kit stops both.

**Why:** the first is a port that both kits want. The second happens when the two folders have the same name: Docker names everything after the folder, so it treats the two kits as one.

**What to do:** give the second kit its own port, and, for folders with the same name, its own `COMPOSE_PROJECT_NAME`. Both go in a `.env` file in the folder of that kit. [Run two kits on one machine](commands.md#run-two-kits-on-one-machine) gives the steps.

## Still stuck

Read the last lines of `just logs` and of the failed recipe once more. The messages of the kit name the file and the next step. Then try these pages:

- [Tutorial](tutorial.md), to repeat a first run step by step.
- [Content formats](content-formats.md), for the rules of every content file.
- [Glossary](glossary.md), for the words of the kit.
