# Commands

Every task of a `study-rig` kit is a `just` recipe. This page describes each recipe: what it does, what it prints, and what it changes on disk.

The page follows the work of an author: start the application, create content, run the author loop, read the reports, and keep the progress safe. The task sections after that give the exact steps for backups, two kits on one machine, and cleaning up. The last section holds the recipes that only a person who changes the template needs.

For a guided first run, read the [tutorial](tutorial.md). For a recipe that fails, read [Troubleshooting](troubleshooting.md).

## Before you start

The recipes need Docker, running, and `just` version 1.55 or later. Every recipe does its work in a container, so they need nothing else. You also need Git to get the kit and to save your content.

The first recipe that needs the toolkit creates three empty folders named `node_modules` in the kit: in its root, in `apps/web/`, and in `packages/content/`. Docker keeps the packages in its own storage and mounts them there. Git ignores these folders.

Run the recipes in the folder of the kit, or in any folder below it. `just` alone lists them by group:

```bash
just
```

```console
Available recipes:
    [app]
    build                         # Build the production image of the application
    clean                         # Remove every container, volume, and image of the project, to free disk space or uninstall. Your progress in data/ stays
    demo                          # Start the application with the sample certification on http://localhost:3001, to try it. Its progress is not kept
    ...
```

### The recipes an author uses

| Recipe                             | Use                                                         |
| ---------------------------------- | ----------------------------------------------------------- |
| `just demo`                        | Try the application with the sample certification           |
| `just init`                        | Create the starting files of your certification             |
| `just new-topic <category>/<name>` | Create a theory file                                        |
| `just format`                      | Format your files. The first command of the author loop     |
| `just content-build`               | Regenerate the generated files. The second command          |
| `just check-content`               | Check your content. The third command                       |
| `just up`                          | Start the application with your content. The fourth command |
| `just down`                        | Stop everything                                             |
| `just db-backup`                   | Save a copy of your study progress                          |

[The author loop](#the-author-loop) explains the four commands in the middle of the table.

### What every recipe has in common

- **The first run is slow.** A recipe builds the Docker image it needs the first time. Later runs reuse it.
- **Some recipes install packages first.** They check that the packages of the toolkit are installed, and install them when one is missing. Such a run takes longer and prints the lines of the installation.
- **Three recipes ask before they act:** `clean`, `db-restore`, and `db-reset`. Type `y` and Enter to continue. Any other answer stops the recipe with ``error: recipe `db-reset` was not confirmed``. `just --yes db-reset` skips the question.
- **Most content and report recipes need a certification.** Without one, they stop with a message that starts with `content/certification.yaml not found`. Create the certification with `just init`. The check recipes run without one.
- **A failed recipe names itself.** The last line starts with ``error: recipe `stats` failed``. The reason is in the lines above it.
- **The ports are yours to choose.** The application uses the port in `WEB_PORT` (default 3000) and the demo the port in `DEMO_PORT` (default 3001). Both are open on this computer only, not on the network. See [Run two kits on one machine](#run-two-kits-on-one-machine).

Docker names the containers, images, and volumes after the folder of the kit. The examples on this page come from a folder named `study-rig`.

## The application

The recipes of this section change nothing in the folder of the kit, unless their entry says so. What they change in Docker is in each entry.

### `just demo`

Builds the application with the sample certification of `examples/sample/content/`, starts it, and waits until it answers. It runs next to your own application, on its own port.

```console
 Image study-rig-demo Building
...
 Image study-rig-demo Built
 Container study-rig-demo-1 Creating
 Container study-rig-demo-1 Created
 Container study-rig-demo-1 Starting
 Container study-rig-demo-1 Started
 Container study-rig-demo-1 Waiting
 Container study-rig-demo-1 Healthy
The demo runs on http://localhost:3001 with the sample certification. Stop it with 'just down'.
```

Docker prints the steps of the build in the middle. Their form depends on the terminal.

The demo keeps its progress in memory. The progress is gone when the demo stops.

**Changes in Docker:** the image `study-rig-demo` and one container.

### `just up`

Builds the application with the content of `content/`, starts it on <http://localhost:3000>, and waits until it answers. It is the last command of [the author loop](#the-author-loop).

```console
 Image study-rig-web Building
...
 Image study-rig-web Built
 Container study-rig-web-1 Creating
 Container study-rig-web-1 Created
 Container study-rig-web-1 Starting
 Container study-rig-web-1 Started
 Container study-rig-web-1 Waiting
 Container study-rig-web-1 Healthy
```

The image holds a copy of `content/`. Run `just up` again after every change to the content, or the application keeps showing the old copy.

Without a certification in `content/`, the application shows a welcome page with the first steps. Once started, the application starts again each time Docker starts, until you run `just down`.

**Changes on disk:** the first start creates `data/progress.sqlite`, the database with your study progress. While the application runs, two more files sit next to it, `progress.sqlite-wal` and `progress.sqlite-shm`.

**Changes in Docker:** the image `study-rig-web` and one container.

### `just down`

Stops and removes every container of the kit: the application, the demo, the development server, and any container left by another recipe.

```console
 Container study-rig-web-1 Stopping
 Container study-rig-web-1 Stopped
 Container study-rig-web-1 Removing
 Container study-rig-web-1 Removed
 Network study-rig_default Removing
 Network study-rig_default Removed
```

When nothing runs, it prints nothing. Your progress in `data/`, the images, and the volumes stay, so the next `just up` is fast.

### `just ps`

Shows the containers of the kit and their state. This example ran with `WEB_PORT=3002` and `DEMO_PORT=3003`:

```console
NAME               IMAGE            COMMAND                  SERVICE   CREATED         STATUS                   PORTS
study-rig-demo-1   study-rig-demo   "docker-entrypoint.s…"   demo      4 seconds ago   Up 4 seconds (healthy)   127.0.0.1:3003->3000/tcp
study-rig-web-1    study-rig-web    "docker-entrypoint.s…"   web       1 second ago    Up 1 second (healthy)    127.0.0.1:3002->3000/tcp
```

The `PORTS` column shows the port on your computer first. A table with the heading line only means that nothing of this kit runs.

### `just logs`

Follows the log of the application until you press Ctrl+C. The application keeps running.

```console
web-1  | ➜ Listening on: http://localhost:3000/ (all interfaces)
web-1  | [22:08:37.480] INFO (#4): Catalog loaded: 0 questions, 0 theory files, 0 cards
```

The address in the first line is the one inside the container. It says 3000 even when you chose another port. The `Catalog loaded` line counts the content that the application read. This example comes from a kit without a certification.

### `just build`

Builds the image of the application with the content of `content/`, without starting it. `just up` does the same and then starts it, so you rarely need this recipe.

**Changes in Docker:** the image `study-rig-web`.

### `just clean`

Removes every container, volume, and image that Docker made for this kit. It asks first:

```console
Remove the containers, volumes, and images of this project? Your progress in data/ stays. Type y to continue
```

Use it to free disk space or before you delete the kit. See [Stop, clean up, and uninstall](#stop-clean-up-and-uninstall).

**Changes in Docker:** the containers, the three dependency volumes, and the images of the kit are gone. The next recipe builds them again.

## Create content

These recipes create the files of your certification in `content/`. They never replace a file that exists. Each entry names the files that its recipe creates or changes.

[Create a certification](create-a-certification.md) explains the whole work, and [Content formats](content-formats.md) explains every file format.

### `just init`

Creates the starting files of your certification, with placeholder values. It never changes a file that exists, so you can run it again at any time.

```console
created content/certification.yaml
created content/exam/outline.md
created content/exam/README.md
created content/theory/README.md
created content/study/resources.md
created content/SOURCES.md
created content/README.md
created content/questions/questions.md
8 files created, 0 existing files kept.
Next:
  1. Describe your exam in content/certification.yaml.
  2. Write its outline in content/exam/outline.md.
  3. Add a theory file with 'just new-topic <category>/<name>'. It goes to content/theory/.
  4. Write questions in content/questions/questions.md.
  5. Run 'just format', 'just content-build', and 'just check-content', then 'just up'.
```

A second run prints one line that starts with `Nothing to create`, and changes no file.

When you add a question bank to `content/certification.yaml` by hand, `just init` creates its file. When the certification file has a problem, it reports the problem and creates no bank file.

**Changes on disk:** the files in the list above, only those that are missing.

### `just new-topic <category>/<name> [title]`

Creates a theory file from the template `templates/topic.md`. The category must be one of `theory.categories` in the certification file. Without a title, the recipe makes one from the name: `my-topic` becomes "My topic".

```bash
just new-topic general/my-topic
just new-topic general/dns "DNS records"
```

```console
created content/theory/general/my-topic.md
Next:
  1. Write the sections of the file. The comments in it help with the sections every file has.
  2. List the IDs of the outline items it covers in its 'outline' key. They are in content/exam/outline.md.
  3. Run 'just format', 'just content-build', and 'just check-content'.
```

It refuses in three cases, and changes nothing then:

| Case                            | Message                                                                                                                         |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| The file exists                 | `content/theory/general/my-topic.md exists already. It was not changed.`                                                        |
| The category is not in the file | `'networking' is not a category of content/certification.yaml. The categories are: general. Add it to theory.categories first.` |
| The argument has another form   | `'Commits' is not <category>/<name>, in lower case letters, digits, and hyphens. For example: general/my-topic`                 |

**Changes on disk:** one new file, `content/theory/<category>/<name>.md`.

### `just new-bank <prefix> <file> [title]`

Creates a question bank and adds it to the list `banks` of the certification file. A bank is one file of practice questions. The application calls a bank a "question set".

The prefix is the start of the question IDs of the bank. The recipe adds `.md` to the file name when you leave it out.

```bash
just new-bank X extra.md "Extra questions"
```

```console
added bank X to content/certification.yaml
created content/questions/extra.md
Next: write questions in content/questions/extra.md, with the IDs X-001, X-002, and so on. Then run 'just format', 'just content-build', and 'just check-content'.
```

It refuses when the file exists (`content/questions/extra.md exists already. It was not changed.`) and when the certification file would break a rule (`The bank was not added: bank prefix 'Q' is used twice.`). It changes nothing then.

**Changes on disk:** one new line in `content/certification.yaml`, and one new file in `content/questions/`.

## The author loop

After every change to your content, run these four commands in this order:

```bash
just format
just content-build
just check-content
just up
```

| Command              | What it does                                    | Without it                                                                                                                                                                              |
| -------------------- | ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `just format`        | Formats your files, so that tables stay aligned | The format check of `just check` fails                                                                                                                                                  |
| `just content-build` | Regenerates the generated files                 | The cheatsheets, the theory index, the coverage report, and the study path in outline order stay as they were. The application reads that study path, so a new topic is missing from it |
| `just check-content` | Checks your content                             | A problem shows up only in the application, or not at all                                                                                                                               |
| `just up`            | Builds the application with your content        | The application keeps showing the old copy of the content                                                                                                                               |

[The application](#the-application) describes `just up`. The other three commands, and the smaller recipes behind them, follow here. The check recipes of this section change nothing on disk. The format and build recipes change files, and their entries name them.

### `just format`

Formats the code and every Markdown file of the kit, your content included. It prints one line with the number of files it read.

**Changes on disk:** every file whose formatting was off.

### `just format-md <path> [path ...]`

Formats only the files you name.

```bash
just format-md content/theory/general/my-topic.md
```

**Changes on disk:** the named files, when their formatting was off.

### `just content-build`

Regenerates every generated file from the theory files and the question banks.

```console
1 theory file processed, 5 files changed
content/questions/coverage.md written, 3 Objectives without a question
```

This example comes from a new kit with one theory file. A second run without a change in between reports `0 files changed` and `content/questions/coverage.md unchanged`.

**Changes on disk:** it writes these files, each one only when its content changes.

| File                                       | Content                                                                |
| ------------------------------------------ | ---------------------------------------------------------------------- |
| `content/cheatsheets/exam-traps.md`        | Review sheet, from the theory files                                    |
| `content/cheatsheets/facts-and-numbers.md` | Review sheet, from the theory files                                    |
| `content/cheatsheets/comparisons.md`       | Review sheet, from the theory files                                    |
| `content/theory/README.md`                 | The theory index: the table of theory files, between its markers       |
| `content/paths/outline.md`                 | The study path in outline order. Left alone when you wrote it yourself |
| `content/questions/coverage.md`            | The coverage report: question counts per item of the outline           |

A generated file says so in a comment that starts with `Generated by just content-build`. Do not edit such a file by hand, because the next build replaces your edit. Edit the theory file or the question bank, then run `just content-build`.

`just check-content` reports a generated file that is out of date, and fails until `just content-build` ran:

```console
content/cheatsheets/exam-traps.md: out of date, run just content-build
```

### `just build-docs` and `just coverage`

The two halves of `just content-build`. `just build-docs` reads the theory files and writes the first five files of the table above. `just coverage` reads the question banks and writes `content/questions/coverage.md`.

`just coverage` fails when a bank has a problem. Its message ends with `problems found in the question banks. Run the questions check for details`.

### `just check-content`

Checks your content: first the docs check, then the questions check.

```console
6 theory files, 1 study path, 18 Skills, 0 problems
41 questions in 1 bank, 3 ordering puzzles, 3 find-the-bug snippets, 12 quick pick items, 3 matching sets, 0 problems
```

Each problem is one line with the file, the line number where there is one, and the ID of the question. The recipe then fails:

```console
6 theory files, 1 study path, 18 Skills, 0 problems
content/questions/questions.md:7 Q-001: missing field Answer
content/questions/questions.md:26 Q-002: Outline '9.9.9' is not the ID of a Skill of the outline, or 'none'
41 questions in 1 bank, 3 ordering puzzles, 3 find-the-bug snippets, 12 quick pick items, 3 matching sets, 2 problems

ERROR
  2 problems found in the content
```

The first example is the sample certification. The second is a copy of it with two errors added. [Content formats](content-formats.md) explains the messages of the content, and [The certification file](certification-file.md) the messages of the certification file.

Without a certification, the recipe checks the Markdown files of the kit only. It prints one line that starts with `No certification yet: content/certification.yaml not found.` and succeeds.

### `just check-docs` and `just check-questions`

The two halves of `just check-content`.

`just check-docs` checks every Markdown file in `content/` and `docs/`, and `README.md`, `CHANGELOG.md`, and `CONTRIBUTING.md`. It checks the structure, the links, the frontmatter of the theory files, the study paths, the flashcards, and whether a theory file covers every item of the outline.

`just check-questions` checks the question banks and the four exercise files in `content/exercises/`. Without a certification it prints `No certification yet: content/certification.yaml not found. No question to check.` and succeeds.

### Which check when

| When                                                        | Recipe               |
| ----------------------------------------------------------- | -------------------- |
| Day to day, after every change to your content              | `just check-content` |
| Before you share a kit, and after an update of the template | `just check`         |

`just check` adds the checks of the sample and of the code: the linter, the format check, the types, and the unit tests. It takes longer. [Updating](updating.md) describes an update of the template.

### `just check`

Makes sure that the packages of the toolkit are installed. Then it runs these recipes in this order, and stops at the first one that fails:

1. `just check-docs`
2. `just check-questions`
3. `just check-sample`
4. `just lint`
5. `just format-check`
6. `just typecheck`
7. `just test`

The first two are `just check-content` in two steps. [For work on the template](#for-work-on-the-template) describes the other five.

When all seven pass, the last line is `Every check passed.` Otherwise the run ends at the recipe that failed, with its messages.

### `just all`

Runs `just content-build`, then `just check`.

**Changes on disk:** the generated files of `just content-build`.

## Reports about the questions

These recipes report on the question banks of `content/`. They change nothing on disk. They print the result only, so you can send it to a file.

All but `just show` stop when a bank has a problem. The message ends with `problems found in the question banks. Run the questions check for details`. The examples come from the sample certification.

### `just stats`

Prints the number of questions per bank, by type, by status, and by first level of the outline, next to the weight of that level in the exam.

```console
Sample bank (Q): 41 questions
  type:   multiple-choice 38, multiple-response 3
  status: new 41
  domain 1: 16 (40.0% of mapped, weight 40%)
  domain 2: 14 (35.0% of mapped, weight 35%)
  domain 3: 10 (25.0% of mapped, weight 25%)
  outside the outline: 1
```

### `just categories`

Prints the outline down to the level of the tiles, with the number of questions per item, one column per bank.

```console
ID             Q  Name
1             16  Domain 1: Recording changes (40%)
  1.1          8  Work with the three areas
  1.2          8  Create and inspect commits
2             14  Domain 2: Branching and merging (35%)
  2.1          7  Manage branches
  2.2          7  Integrate changes
3             10  Domain 3: Collaboration and recovery (25%)
  3.1          5  Work with remotes
  3.2          5  Undo and recover
none           1  Background knowledge
```

### `just ids <selector> [selector ...]`

Prints the IDs of the questions under an item of the outline, at any level. `none` selects the questions outside the outline. A selector that matches nothing prints `No question under 9. 'just categories' lists the IDs of the outline.`

```bash
just ids 1.2
just ids 1.2 3.1
just ids none
```

```console
Q-009
Q-010
Q-011
...
```

### `just show <id>`

Prints one question as it is written in its bank, with the answer block.

```bash
just show Q-001
```

```console
## Q-001

A developer edits `report.md` and runs `git add report.md`. Where is the new content of the file at this point?

- A. In the working tree only
- B. In the working tree and in the index
- C. In a new commit
- D. In the stash

<details>
<summary>Answer</summary>

- **Answer:** B
...
</details>
```

An unknown ID gives `No question with ID Q-999`.

### `just export`

Prints every question of every bank as one JSON list.

```bash
just export > data/questions.json
```

```console
[
  {
    "id": "Q-001",
    "line": 7,
    "stem": "A developer edits `report.md` and runs `git add report.md`. Where is the new content of the file at this point?",
    "options": {
      "A": "In the working tree only",
      ...
    },
    "answer": [
      "B"
    ],
    "type": "multiple-choice",
    ...
    "bank": "Q"
  },
  ...
```

The only file that changes is the one you send the output to.

### `just check-links`

Fetches every Reference URL of the question banks and the exercises, and reports each one that does not answer, with its status and the IDs that use it. It needs a network connection, and it fails when a URL is not reachable.

```console
23 reference URLs checked, 0 not reachable
```

## Reports about the theory files

These recipes report on the theory files of `content/theory/`. They change nothing on disk.

### `just cards`

Prints how many flashcards the theory files give, per type, and every table row or list item that gives no card, with the reason. This example comes from the sample certification.

```console
content/theory/branching/branches.md: comparison skipped (all values equal): | Applies the saved changes | Yes | Yes |
...
105 cards: 42 trap, 41 fact, 22 comparison. 4 rows skipped
```

### `just recheck`

Lists the theory files by the day they are due for a new check of their facts, the earliest first. A file is due when the days since its `last_verified` reach `recheck_days` (90 unless the file or the certification says otherwise).

```console
DUE            content/theory/general/my-topic.md (checked 2026-08-01, every 90 days)
due 2027-03-28 content/theory/general/dns.md (checked 2026-12-28, every 90 days)
2 theory files, 1 due for a recheck. Check each fact against the primary source, then set last_verified to the day of the check.
```

A file that is due starts with `DUE`. A file that is not due starts with its day. When no file is due, the last line ends with `none due for a recheck.`

### `just unverified`

Lists every line of the theory files that contains the word `unverified`, with its file and line number. Without one, it prints `No unverified markers.`

## Your progress

Your study progress is one file, `data/progress.sqlite`. Git ignores the whole `data/` folder, so the progress is never part of a commit. Each recipe of this section changes files in `data/`, and its entry names them. [Back up, restore, and move your progress](#back-up-restore-and-move-your-progress) gives the steps.

### `just db-backup`

Writes a copy of the progress to `data/backups/`. It works while the application runs.

```console
Backup written to data/backups/progress-2026-12-28T22-08-49Z-v0.1.0.sqlite
To continue on another computer, copy it into data/backups/ of the same or a newer version of this repository there, and run: just db-restore data/backups/<file name>
```

Without a progress database, the recipe fails with `No progress database at data/progress.sqlite. Nothing to back up.`

**Changes on disk:** one new file in `data/backups/`.

### `just db-restore <file>`

Replaces the progress with a backup. It asks first: `Replace the study progress in data/ with this backup? The current progress is saved to data/backups/ first. Type y to continue`. Then it saves the current progress, replaces it, and starts the application again.

```bash
just db-restore data/backups/progress-2026-12-28T22-08-49Z-v0.1.0.sqlite
```

```console
 Container study-rig-web-1 Stopping
 Container study-rig-web-1 Stopped
Current progress saved to data/backups/progress-2026-12-28T22-08-59Z-before-restore.sqlite
Progress restored from data/backups/progress-2026-12-28T22-08-49Z-v0.1.0.sqlite.
 Image study-rig-web Building
...
 Image study-rig-web Built
 Container study-rig-web-1 Starting
 Container study-rig-web-1 Started
 Container study-rig-web-1 Waiting
 Container study-rig-web-1 Healthy
```

**Changes on disk:** `data/progress.sqlite` is replaced, and one new file in `data/backups/` holds the progress from before.

### `just db-reset`

Deletes all study progress. It asks first: `Delete all study progress in data/progress.sqlite? This cannot be undone. Type y to continue`. It stops the application and leaves it stopped. It makes no copy, so run `just db-backup` first when you may want the progress back.

```console
 Container study-rig-web-1 Stopping
 Container study-rig-web-1 Stopped
Progress deleted. Run 'just up' to start the application with empty progress.
```

**Changes on disk:** `data/progress.sqlite` and its two side files are deleted. The files in `data/backups/` stay.

## Back up, restore, and move your progress

### Make a backup

1. Run `just db-backup`. The application may keep running.
2. Find the new file in `data/backups/`.

The name of a backup tells when it was made and by which version of the application:

| File in `data/backups/`                               | Made by                                                        |
| ----------------------------------------------------- | -------------------------------------------------------------- |
| `progress-2026-12-28T22-08-49Z-v0.1.0.sqlite`         | `just db-backup`. Date and time in UTC, then the version       |
| `progress-2026-12-28T22-08-59Z-before-restore.sqlite` | `just db-restore`. The progress that the restore replaced      |
| `progress-<time>-before-restore-damaged.sqlite`       | `just db-restore`, when the current database could not be read |

A backup is a complete copy. Keep one outside the folder of the kit, so that the progress survives the loss of the folder.

### Restore a backup

1. Put the backup file inside the folder of the kit, for example in `data/backups/`. The recipe cannot read a file outside the folder.
2. Run `just db-restore data/backups/<file name>`. The path counts from the folder where you run the command.
3. Type `y` and Enter.

The recipe then does this, in order:

1. It stops the application, and the development server if it runs.
2. It checks the backup, without changing it.
3. It saves the current progress to `data/backups/`, with `before-restore` in the name.
4. It replaces `data/progress.sqlite` with the backup.
5. It builds and starts the application again.

The application starts again even after a refused restore, with the progress it had. Reload the page in the browser afterwards.

The restore refuses these files, and leaves your progress as it was:

| Case                                        | Message                                                                                                                                                             |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| No file at that path, or outside the folder | `No file at <path>. Put the backup inside this repository, for example in data/backups/.`                                                                           |
| Not a database                              | `<path> is not an SQLite database. Use a file made by just db-backup.`                                                                                              |
| A damaged database                          | `<path> is damaged: <detail>`                                                                                                                                       |
| A database of something else                | `<path> is not a progress database of this application.`                                                                                                            |
| A backup of a newer version of the kit      | `<path> was made by a newer version of the application (2 database migrations, this version knows 1). Update this repository to the same or a newer version first.` |

A backup of an older version is accepted. The application brings it up to date when it starts.

### Move your progress to another computer

1. On the first computer, run `just db-backup`.
2. Copy the new file from `data/backups/` to the other computer, into `data/backups/` of the kit there. Create the folder if it is missing.
3. On the other computer, run `just db-restore data/backups/<file name>` in the folder of the kit, and confirm with `y`.
4. Open the application. It started again at the end of the restore.

The backup holds your progress, not your content. The content gets to the other computer with Git: push on the first computer and pull on the other. A copy of the folder of the kit works too.

The kit on the other computer must hold the same certification, in the same or a newer version of the kit. The progress refers to the questions and cards by their IDs.

A restore replaces the progress of the other computer. It does not merge the two. If you study on two computers, make a backup on the computer you leave and restore it on the computer you go to, at every switch.

### Start over

`just db-reset` deletes the progress. Make a backup first if you may want it back, then run `just up`.

## Run two kits on one machine

One copy of the template holds one certification. For a second exam, make a second copy in its own folder. Docker names everything after the folder, so two folders with different names share nothing: each has its own containers, images, volumes, and `data/`.

Only the ports can collide. Both kits want port 3000.

1. Keep the first kit as it is, on port 3000.
2. Give the second kit another port. In the folder of the second kit, create a file named `.env` next to `compose.yaml`:

   ```text
   WEB_PORT=3002
   DEMO_PORT=3003
   ```

3. Run `just up` in the second folder. Its application is on <http://localhost:3002>.

Git ignores `.env`, so the setting stays on this computer.

For one run, you can set the port on the command line: `WEB_PORT=3002 just up`. The file is safer. Every recipe that starts the application reads the port again, even `just db-restore`, and without the file it goes back to 3000.

The recipes read `.env` too, so the address that `just demo` prints has the port of the file.

### Each folder is its own kit

`just ps`, `just logs`, `just down`, `just clean`, and the progress recipes act on the kit of the folder you are in, and on no other. `just down` in the first folder leaves the second kit running. To see everything that runs, run `just ps` in each folder.

### Two folders with the same name

Two folders with the same name, such as `~/work/study-rig` and `~/home/study-rig`, get the same names in Docker. `just up` in one would replace the application of the other.

Give one of them its own name, in its `.env` file, before the first recipe you run there:

```text
COMPOSE_PROJECT_NAME=network-exam
WEB_PORT=3002
```

Use lower case letters, digits, and hyphens.

## Stop, clean up, and uninstall

| Recipe       | Removes                                                                        | Keeps                                                     |
| ------------ | ------------------------------------------------------------------------------ | --------------------------------------------------------- |
| `just down`  | The containers of the kit                                                      | Images, volumes, `data/`, your content                    |
| `just clean` | The containers, the three dependency volumes, and the images built for the kit | `data/`, your content, and every other file of the folder |

### Stop

Run `just down`. The application and the demo stop. Your progress in `data/` stays, and `just up` starts the application again with it. The progress of the demo is gone.

### Free disk space

Run `just clean` and type `y`. The images of a kit take the most space, and the development image is the largest. `docker image ls` shows the size of each one.

`just clean` leaves two things in Docker, because they do not belong to one kit:

- The build cache, which every project on the computer shares. `docker builder prune` empties it, for every project.
- The browser image that `just test-e2e` downloads. `docker image ls` lists it, and `docker image rm <name>` removes it.

After `just clean`, the next recipe builds what it needs again.

### Uninstall

1. If you want to keep your progress, run `just db-backup` and copy the file from `data/backups/` out of the folder.
2. Run `just clean` and type `y`.
3. Delete the folder of the kit.

Your content and your progress live in the folder only. Deleting it removes them for good, unless you pushed the content to a Git remote or kept a backup.

## For work on the template

An author of content needs none of these recipes. They are for a person who changes the application, the toolkit, or the sample. [CONTRIBUTING.md](../CONTRIBUTING.md) describes that work. The recipes change nothing in the folder of the kit, unless their entry says so.

### `just lint`, `just typecheck`, and `just test`

Three of the code checks of `just check`. `just lint` checks the code with the linter. `just typecheck` checks the types of the application, the toolkit, and the scripts. `just test` runs the unit tests.

### `just format-check`

Checks the formatting of the code and of every Markdown file, your content included, and changes no file. When a file needs formatting, it lists each one, ends with a line that starts with `Format issues found`, and fails. `just format` fixes the files.

### `just test-e2e`

Runs the end-to-end tests. It builds the application with the sample certification, starts it with empty progress in memory, and drives it with a browser in a container. It never touches your progress in `data/`.

**Changes on disk:** the test reports in `apps/web/playwright-report/` and `apps/web/test-results/`, which Git ignores.

### `just dev` and `just dev-sample`

`just dev` stops every container of the kit, then starts the development server in the foreground, with live reload, on the port of the application. It reads `content/` and `data/` from the folder, so it shares your progress.

`just dev-sample` does the same with the sample certification. Its progress lives in the container and is gone when the server stops.

### `just shell`

Opens a shell in the development container, in the folder of the kit. Type `exit` to leave. It changes only what you change in the shell.

### `just install`

Installs the packages of the toolkit and the application again, from the lockfile, into the three dependency volumes of the kit. Run it when a recipe reports a missing package, for example after an update of the template.

### `just deps-check`

Lists the updates that the kit may take: packages, and the container images that the files pin. It needs a network connection, and it changes nothing. [Dependencies](../CONTRIBUTING.md#dependencies) in `CONTRIBUTING.md` says what to do with the list.

### `just check-sample` and `just sample-build`

The sample certification in `examples/sample/content/` is a made-up exam about Git. `just check-sample` runs the content checks on it, and its output has the form of `just check-content`. `just sample-build` runs the content build on it.

**Changes on disk:** `just sample-build` writes the generated files of `examples/sample/content/`, only when the sample changed.

### Another recipe on the sample

The report recipes read `content/` only. To run one of them on the sample, call the toolkit with the folder of the sample:

```bash
docker compose --progress quiet --profile tools run --rm -T -e CONTENT_ROOT=examples/sample tools npm run --silent content -- stats
```

Replace `stats` with `categories`, `ids 1.2`, `show Q-001`, `cards`, `recheck`, `links`, or `export`.
