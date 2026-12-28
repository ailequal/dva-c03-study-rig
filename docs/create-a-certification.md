# Create a certification

This page takes you from the empty template to a complete kit for your exam, and explains every choice on the way. For a first try with a small worked example, follow [the tutorial](tutorial.md) first: it takes about twenty minutes.

A kit holds one certification. Its content is in the folder `content/`, and nothing else in the repository needs a change.

## What you need before you start

- **The official description of the exam.** Most owners of an exam publish a guide with the outline: the parts of the exam, their weights, and what a candidate must know or be able to do.
- **The format of the exam.** The number of questions, the time, and the pass mark.
- **A primary source.** The documentation, standard, law, or book that the facts come from, and that you can check them against. Every theory file names the pages it was checked against.
- **The tools.** Docker, `just` 1.55 or later, Git, and a copy of the template. [The README](../README.md#requirements) has the details.

Read [Content and copyright](content-and-copyright.md) before you write. In short: write every question yourself, and never copy questions from a course, a practice test, or an exam.

## The steps

| Step | What you do                                       | Command                                                              |
| ---- | ------------------------------------------------- | -------------------------------------------------------------------- |
| 1    | Create the starting files                         | `just init`                                                          |
| 2    | Describe the exam                                 | Edit `content/certification.yaml`                                    |
| 3    | Write the outline                                 | Edit `content/exam/outline.md`                                       |
| 4    | Choose the theory categories                      | Edit `content/certification.yaml`                                    |
| 5    | Write theory files                                | `just new-topic <category>/<name>`                                   |
| 6    | Write questions                                   | Edit `content/questions/<file>.md`                                   |
| 7    | Write exercises, if you want them                 | Edit `content/exercises/<file>.md`                                   |
| 8    | Fill in the pages about the exam and your sources | Edit the pages of `content/`                                         |
| 9    | Format, build, check, and start                   | `just format`, `just content-build`, `just check-content`, `just up` |
| 10   | Finish                                            | Set `draft: false`                                                   |

Steps 5 to 7 repeat for a long time. The kit works from the first theory file and the first question, so you can study while you write.

## Step 1: Create the starting files

```bash
just init
```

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
...
```

The files hold placeholder values, and together they pass the checks. `just init` never changes a file that exists, so it is safe to run again.

## Step 2: Describe the exam

Open `content/certification.yaml` and replace the placeholder values. These are the keys to set now:

```yaml
id: my-exam
name: My exam
content_version: 0.1.0
draft: true

exam:
  questions: 60
  minutes: 90
  pass_percent: 70
```

- `id` is a short name in lower case with hyphens.
- `name` is the full name of the exam.
- `exam` holds the numbers of the real exam. The exam simulation of the application uses them. For an exam with a scaled score, or one that adapts its length, see [the notes on `exam`](certification-file.md#exam).
- `draft: true` lets the checks pass while content is missing. Keep it until step 10.

[The certification file](certification-file.md) explains every key, also the optional ones: the code of the exam, the title of the application, a fixed number of questions per part, and more.

## Step 3: Write the outline

The outline is the backbone of a kit. Every theory file, question, and exercise names the outline items it belongs to. The application builds its home page, its stats, and its exam simulation from the outline.

### Choose the shape of the outline

An outline has one to four levels. Count the levels of the official outline, and name them in the certification file as the owner of the exam names them:

```yaml
outline:
  levels: [Domain, Task, Skill]
```

Then write the outline in `content/exam/outline.md`, with two kinds of lines:

- **An item of the last level** is a list item that starts with its ID in bold: `- **2.1.3** Text of the item.`
- **An item of a level above** is a heading: the name of the level, the ID, a colon, and the title. The first level is a level-2 heading (`##`), the second a level-3 heading (`###`), and the third a level-4 heading (`####`).

Every other line is free text, so you can add an introduction or notes.

#### One level

A flat list of topics. The items are list items, and there are no headings.

```yaml
outline:
  levels: [Topic]
```

```markdown
# Exam outline

- **1** Road signs (30%)
- **2** Right of way (40%)
- **3** Vehicle safety (30%)
```

#### Two levels

```yaml
outline:
  levels: [Domain, Objective]
```

```markdown
# Exam outline

## Domain 1: Base units (60%)

- **1.1** Name the seven base units and the quantity each one measures.
- **1.2** Write the symbol of each base unit.

## Domain 2: Prefixes (40%)

- **2.1** Convert a value between a unit and its multiples with the SI prefixes.
```

#### Three levels

The sample certification has this shape. This is a shortened form of it: the full outline is in `examples/sample/content/exam/outline.md`.

```yaml
outline:
  levels: [Domain, Task, Skill]
```

```markdown
# Exam outline

## Domain 1: Recording changes (40%)

### Task 1.1: Work with the three areas

- **1.1.1** Describe the working tree, the index, and the repository.
- **1.1.2** Stage and unstage changes.

## Domain 2: Branching and merging (60%)

### Task 2.1: Manage branches

- **2.1.1** Create, switch, rename, and delete branches.
```

#### Four levels

```yaml
outline:
  levels: [Part, Chapter, Section, Outcome]
```

```markdown
# Exam outline

## Part 1: Anatomy (50%)

### Chapter 1.1: The skeleton

#### Section 1.1.1: The skull

- **1.1.1.1** Name the bones of the skull.
- **1.1.1.2** Locate each bone on a diagram.

## Part 2: Physiology (50%)

### Chapter 2.1: The heart

#### Section 2.1.1: The cardiac cycle

- **2.1.1.1** Put the phases of the cardiac cycle in order.
```

An official outline with more than four levels does not fit as it is. Merge its lowest levels: write the items of the fifth level into the text of their fourth-level item.

### Outlines that do not fit neatly

- **A name whose plural is irregular, or a name of several words.** Give the plural in the certification file. A heading uses the name, not the plural:

  ```yaml
  outline:
    levels:
      - { label: Knowledge area, plural: Knowledge areas }
      - { label: Competency, plural: Competencies }
      - { label: Activity, plural: Activities }
  ```

  ```markdown
  ## Knowledge area 1: Planning (26-38%)

  ### Competency 1.1: Scheduling

  - **1.1.1** Build a schedule from a list of tasks.
  ```

- **A part without a level in between.** Every branch has the same depth. Give such a part one item at the missing level, with the title of the part.
- **Weights below the first level.** The kit has weights on the first level only. Write a lower weight into the title of its item as plain text. The application does not use it.

### Number every item

An ID is the numbers from the first level down to the item, joined by dots: `2`, `2.1`, `2.1.3`. The number of parts is the level of the item.

- Many official outlines number their parts and leave the items below without numbers. Give those items numbers yourself, in the order of the official outline.
- An item must come after the item above it: `2.1.3` after `2.1`, and `2.1` after `2`.
- Every item above the last level needs at least one item below it.
- No ID appears twice.

Keep the IDs stable once you have content. Theory files, questions, and exercises refer to them, and the check reports every reference to an ID that no longer exists.

### Give the weights

A first-level item may end with its share of the exam. Three forms work:

| Form        | Example                       | When to use it                               |
| ----------- | ----------------------------- | -------------------------------------------- |
| Exact       | `## Domain 1: Title (30%)`    | The owner of the exam publishes exact shares |
| Approximate | `## Domain 1: Title (~17.5%)` | The shares are published as rounded values   |
| Range       | `## Domain 1: Title (25-30%)` | The shares are published as ranges           |

- Exact weights must add up to 100.
- Approximate weights and ranges need not add up. The application takes the middle of each range and scales the shares to 100.
- Give every first-level item a weight, or none. Without weights, every item counts the same.

The exam simulation splits its questions by these weights, and the stats compare your questions and your results with them.

### Mark new items

When a new version of the exam adds items, mark them, and the application shows them as new:

```markdown
- **3.2.3** **(new)** Recover commits with the reflog.
```

### Choose the level of the tiles

The home page of the application shows one tile per outline item of one level, with your mastery of it. By default that level is the one before the last: the tasks in an outline of domains, tasks, and skills. With one level, or two, the tiles are the first level.

A tile works best with 5 to 30 questions behind it. If the default gives too many small tiles or too few large ones, choose the level:

```yaml
outline:
  levels: [Domain, Task, Skill]
  tile_level: 1
```

### Check the outline

```bash
just check-content
```

A problem of the outline stops the check, with `ERROR` and the list of problems. Each one names the file and, where it can, the line:

```console
ERROR
  content/exam/outline.md: line 12: 2.1 comes before its Domain 2
  content/exam/outline.md: the weights add up to 90%, expected 100%
```

`just categories` prints the outline as the toolkit reads it, down to the level of the tiles, with the number of questions per item.

## Step 4: Choose the theory categories

Theory files are grouped in categories: one folder per category in `content/theory/`. A category is a subject area, not a part of the outline. A topic often serves several parts of the outline, so do not copy the first level of the outline unless it fits.

```yaml
theory:
  categories:
    - { id: basics, title: Basics }
    - { id: branching, title: Branching and merging }
  primary_source: the Git documentation
```

- Three to ten categories suit most exams. Start with a few: adding one later is one line.
- The order of this list is the reading order in the application and in the generated files.
- `primary_source` names what you check the facts against. Write it as it reads in "Checked against ... on 1 May 2027".

## Step 5: Write theory files

One theory file covers one topic that a learner can read in one sitting.

```bash
just new-topic branching/merge-and-rebase "Merge and rebase"
```

```console
created content/theory/branching/merge-and-rebase.md
...
```

The new file has the sections of every theory file. The sections that every kit has hold a comment that says what to write. Three things in the file need care:

- **`outline` in the frontmatter** lists the IDs of the last-level items the file covers, such as `["2.2.1", "2.2.2"]`. This list connects the file to the outline.
- **Three sections become flashcards**: every row of "Facts and numbers", every item of "Exam traps and tips", and every row of "Compared with". Write them as questions with one clear answer.
- **"References"** lists the pages of the primary source you checked the facts against, and `last_verified` holds the day of that check.

[Content formats](content-formats.md) has the full format, with an example and the message of every check.

After writing or changing theory files, run the four commands of [step 9](#step-9-build-check-and-start). The second one, `just content-build`, regenerates the files that are built from the theory files. It writes the theory index in `content/theory/README.md`, the three cheatsheets in `content/cheatsheets/`, the coverage report of the questions, and the study path `content/paths/outline.md`, which lists the theory files in the order of the outline.

Without this command, those files stay as they were, and `just check-content` reports each one that is out of date.

### Plan the coverage

Every last-level item of the outline needs a theory file that covers it. One file can cover several items, and an item can be covered by several files. While `draft` is `true`, the check lists the items that are still open:

```console
Draft: 1 Objective of 3 without a theory file yet (2.1). Set draft to false in content/certification.yaml when the content is complete.
```

Start with the parts of the outline that weigh most.

## Step 6: Write questions

Questions go into a bank: a Markdown file in `content/questions/`. `just init` created one, `questions.md`, with the prefix `Q`. A question looks like this:

```markdown
## Q-001

A developer edits `report.md` and runs `git add report.md`. Where is the new content of the file at this point?

- A. In the working tree only
- B. In the working tree and in the index
- C. In a new commit
- D. In the stash

<details>
<summary>Answer</summary>

- **Answer:** B
- **Explanation:** B is correct because `git add` copies the content from the working tree into the index, and the file stays in the working tree. A is wrong because that was the state before `git add`. C is wrong because only `git commit` creates a commit. D is wrong because only `git stash` writes to the stash.
- **Outline:** 1.1.1
- **Topic:** [The three areas](../theory/basics/three-areas.md)
- **Reference:** [git-add](https://git-scm.com/docs/git-add)

</details>
```

- The IDs of a bank run in ascending order: `Q-001`, `Q-002`, and so on.
- `Outline` is the ID of one last-level item. A question that no item covers has `Outline: none`. The application calls it a background question, and it never enters the exam simulation.
- `Topic` links to the theory file that explains the answer.
- A question with several right answers holds the marker `(Select TWO.)` or `(Select THREE.)`, usually at its end.

[Content formats](content-formats.md) has every rule.

### How many questions

- **For a full exam simulation**, each first-level item needs at least as many questions as the simulation takes from it. `just stats` prints the questions per first-level item next to its weight.
- **For every item**, aim for at least two or three questions. `content/questions/coverage.md`, which `just content-build` writes, lists the items without a question. An item without a question is never a problem for the checks.
- **For repeated practice**, three to five times the size of the exam gives simulations that differ from each other.

A simulation with too few questions still runs. It is shorter, and it says so.

### A second bank

One bank is enough for most kits. Add another to keep a set of questions apart, such as the questions of another author. The application calls a bank a "question set", and lets the learner practice all sets or one.

The exam simulation draws from every bank. To keep a question out of it, such as one about an older version of the exam, give the question `Status: legacy` and a `Note`. [Content formats](content-formats.md) describes the statuses.

To add a bank:

```bash
just new-bank X extra.md "Extra questions"
```

It adds the bank to the certification file and creates `content/questions/extra.md`. The IDs of that bank are `X-001`, `X-002`, and so on.

## Step 7: Write exercises

Exercises are optional. Each kind has one file in `content/exercises/`, and the application shows a kind as soon as its file has an item.

| Kind             | File              | What the learner does                                   | Fits                                               |
| ---------------- | ----------------- | ------------------------------------------------------- | -------------------------------------------------- |
| Ordering puzzles | `ordering.md`     | Puts shuffled steps back in order                       | Procedures and sequences                           |
| Find the bug     | `find-the-bug.md` | Picks the one wrong line of a snippet                   | Code, configuration, formulas, any text with lines |
| Matching pairs   | `matching.md`     | Matches each item on the left to one on the right       | Terms and definitions, causes and effects          |
| Quick pick       | `quick-pick.md`   | Picks the right option for a short requirement, on time | Things that learners mix up                        |

`just init` creates none of these files. Copy the file of the sample from `examples/sample/content/exercises/` as a start, and replace its items. [Content formats](content-formats.md) has the format of each kind.

The name of the quick pick rounds is yours, with `exercises.quick_pick_title` in the certification file. The sample calls them "Which command?".

## Step 8: Fill in the pages about the exam and your sources

`just init` created four pages to fill in:

| Page                         | What to write                                                              |
| ---------------------------- | -------------------------------------------------------------------------- |
| `content/exam/README.md`     | The exam in your own words: who offers it, the format, how the score works |
| `content/SOURCES.md`         | Where the content comes from, what it was checked against, and its license |
| `content/study/resources.md` | What to study from next to this kit: the official guide, courses, books    |
| `content/README.md`          | A map of the folder. Adjust it to your kit                                 |

`just init` does not create a license for your content. Before you share the kit, add a file `content/LICENSE`. The license in the root of the repository covers the template, not your content. [Content and copyright](content-and-copyright.md) explains the choice.

## Step 9: Build, check, and start

```bash
just format
just content-build
just check-content
just up
```

- `just format` formats every file, so tables line up. The format check of `just check` needs it.
- `just content-build` regenerates the generated files.
- `just check-content` checks every content file. Fix what it reports and run it again. [Content formats](content-formats.md) explains the messages about content, and [The certification file](certification-file.md#messages-of-the-certification-file) the ones about that file.
- `just up` builds the application with your content and starts it on <http://localhost:3000>.

These four commands are the routine after every change to the content. The application reads the content when it is built, so a change appears only after `just up`.

`just check` runs the same content checks, the checks of the sample, and the checks of the code of the template: lint, format check, types, and unit tests. Run it before you share a kit, and after an update of the template.

## Step 10: Finish

When every outline item has theory and the bank has its questions:

1. Set `draft: false` in the certification file, or remove the line. From now on the check fails when an outline item has no theory file or a bank is empty.
2. Run `just check-links`. It fetches the reference address of every question and exercise, and lists the ones that do not answer.
3. Raise `content_version` when you publish a change to the content.
4. Commit the folder `content/`. Your study progress is in `data/`, which Git ignores.
5. Before you share the kit, go through the list in [Before you publish a kit](content-and-copyright.md#before-you-publish-a-kit).

## Keep the content correct

Facts change. Each theory file carries the day of its last check in `last_verified`, and is due for a new check after the days of `theory.recheck_days`, 90 by default.

```bash
just recheck
```

```console
due 2027-03-28 content/theory/basics/commits.md (checked 2026-12-28, every 90 days)
...
6 theory files, none due for a recheck.
```

To recheck a file, read each fact against the pages in its "References" section, correct what changed, and set `last_verified` to the day of the check. Then run the four commands of [step 9](#step-9-build-check-and-start).

## Let an assistant help

The kit ships four skills for Claude Code: a tutor for the learner, and three for the author. They write a theory file from the primary source, write questions from the theory files, and check the facts of a theory file. [Skills](skills.md) explains how to use them and what to review afterwards.

## Where to go next

- [Content formats](content-formats.md): every format, with the messages of its checks.
- [The certification file](certification-file.md): every key.
- [Commands](commands.md): every command, backup and restore, and two kits on one machine.
- [The study model](study-model.md): how the application uses your content.
- [Updating](updating.md): how to take a newer version of the template.
