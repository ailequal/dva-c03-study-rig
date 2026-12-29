# Content formats

This page is the reference of every file format that a `study-rig` kit reads from `content/`. Use it when you write content by hand, and when `just check-content` prints a message that you want to look up.

Every example comes from the sample certification about Git in `examples/sample/content/`. The parsers in `packages/content/src/` are the source of truth: this page describes what they accept.

| File                                                     | Format                                                        |
| -------------------------------------------------------- | ------------------------------------------------------------- |
| Every `.md` file                                         | [Rules of every Markdown file](#rules-of-every-markdown-file) |
| `content/exam/outline.md`                                | [The outline file](#the-outline-file)                         |
| `content/theory/<category>/<name>.md`                    | [Theory files](#theory-files)                                 |
| `content/questions/<file>.md`                            | [Question banks](#question-banks)                             |
| `content/exercises/ordering.md`                          | [Ordering puzzles](#ordering-puzzles)                         |
| `content/exercises/find-the-bug.md`                      | [Find the bug](#find-the-bug)                                 |
| `content/exercises/matching.md`                          | [Matching pairs](#matching-pairs)                             |
| `content/exercises/quick-pick.md`                        | [Quick pick](#quick-pick)                                     |
| `content/paths/<id>.md`                                  | [Study paths](#study-paths)                                   |
| Cheatsheets, theory index, coverage report, outline path | [Generated files](#generated-files)                           |

This page lists every message of the check about these files. The messages about `content/certification.yaml` are in [Messages of the certification file](certification-file.md#messages-of-the-certification-file), with the keys of that file. For the terms of this page, see [glossary.md](glossary.md).

## The author loop

After a change to the content, run these four commands in this order:

```bash
just format
just content-build
just check-content
just up
```

| Command              | What it does                                               |
| -------------------- | ---------------------------------------------------------- |
| `just format`        | Formats every file, so that the tables line up             |
| `just content-build` | Writes the [generated files](#generated-files) again       |
| `just check-content` | Checks every content file against the formats of this page |
| `just up`            | Builds the application with the content, and starts it     |

[commands.md](commands.md) describes every command.

## What must stay in English

The content of a kit can be in any language. The toolkit reads the texts below, so they stay in English, written exactly so:

- The four fixed section headings of a theory file: `Facts and numbers`, `Exam traps and tips`, `Compared with`, and `References`.
- The field names of the answer blocks, such as `Answer`, `Explanation`, `Outline`, and `Topic`.
- The line `<summary>Answer</summary>` of an answer block.
- The markers `(Select TWO.)` and `(Select THREE.)` in the stem of a question.

The keys and the fixed values that this page shows as code stay as they are too, such as `priority: high`, `none`, and the statuses of a question.

The other section headings of a theory file can be in your language. Set them in `theory.sections` of the certification file. The names of the outline levels come from the certification file as well.

## Read a message of the check

`just check-content` checks the content. It has two halves, and each half is a command of its own.

| Command                | What it checks                                                                                        |
| ---------------------- | ----------------------------------------------------------------------------------------------------- |
| `just check-content`   | Everything below                                                                                      |
| `just check-docs`      | The first half: the Markdown rules, the outline, the theory files, the flashcard IDs, the study paths |
| `just check-questions` | The second half: the question banks and the four exercise files                                       |

Day to day, run `just check-content`. Before you share a kit, and after an update of the template, run `just check`. It runs `check-docs` and `check-questions` on your content, then `check-sample`, which checks the sample, then the checks of the code: `lint`, `format-check`, `typecheck`, and `test`.

### Forms of a message

The check prints one line per problem. Every line starts with the path of the file, counted from the folder that holds `content/`. The text after the path has one of five forms. Each line below comes from a run of the check on a copy of the sample with one rule broken.

```text
content/study/resources.md: broken link ../exam/guide.md
content/paths/fast.md:15: link to ../exam/outline.md is not a theory file
content/questions/questions.md:835 Q-041: status 'draft' is not one of corrected, legacy, new, updated, verified
content/theory/basics/commits.md trap card: card "A commit stores changes." has the same ID 8f991daa802a as a card of content/theory/basics/commits.md. Change one front text
content/exam/outline.md: line 9: Task 1.1 needs a level-3 heading (###)
```

| Form                      | Which problems have it                                                                                    |
| ------------------------- | --------------------------------------------------------------------------------------------------------- |
| `file: message`           | A problem of the whole file, or one that the check does not tie to a line                                 |
| `file:LINE: message`      | A problem of one line of a study path. `LINE` is the number of the line                                   |
| `file:LINE ID: message`   | A problem of one question or one exercise. `LINE` is the line of its heading, and `ID` is its ID          |
| `file card type: message` | Two flashcards with the same ID. The words before the colon are the type of the card, such as `trap card` |
| `file: line N: message`   | A problem of one line of the outline file. Here the line number is part of the message                    |

The tables of this page show the message only, with the values of a real example. To find a message, search this page for its fixed words, such as `is not one of`.

The examples name the levels of the sample outline: `Domain`, `Task`, and `Skill`. Your messages name the levels of your own certification file.

### How the check ends

Each half ends with a line that counts what it read. The line ends with the number of problems, such as `0 problems`.

When the check finds problems, the command ends with these lines:

```text
ERROR
  1 problem found in the content
```

`just check-docs` alone says `in the docs`, and `just check-questions` alone says `in the question banks`. `just` then adds a line of its own about the recipe that failed.

A problem in the certification file or in the outline file stops the check. The command prints it after `ERROR` and checks nothing else until you fix it:

```text
ERROR
  content/exam/outline.md: line 9: Task 1.1 needs a level-3 heading (###)
```

### What is not a problem

The check passes in these cases:

- **A last-level item of the outline without a question.** This is never a problem, and no check counts the questions of an item. The [coverage report](#coverage-report) lists these items.
- **A theory file that is due for a recheck.** The check prints a line that starts with `Reminder:`. See [Recheck dates](#recheck-dates).
- **A table row or a list item that gives no flashcard.** See [Skipped rows](#skipped-rows).

### What `draft: true` changes

With `draft: true` in the certification file, two more cases are not problems:

| Case                                         | Without `draft`                  | With `draft: true`                                             |
| -------------------------------------------- | -------------------------------- | -------------------------------------------------------------- |
| A last-level item that no theory file covers | A problem                        | No problem. A line that starts with `Draft:` lists these items |
| A bank file that holds no question           | The problem `no questions found` | No problem, when the file has no other problem                 |

This is the `Draft:` line of the sample with one item left uncovered:

```text
Draft: 1 Skill of 18 without a theory file yet (1.2.3). Set draft to false in content/certification.yaml when the content is complete.
```

Every other rule of this page applies to a draft as well. Set `draft` to `false`, or remove the key, when the content is complete.

## Rules of every Markdown file

These rules apply to every `.md` file in `content/` and in `docs/`, and to `README.md`, `CHANGELOG.md`, and `CONTRIBUTING.md` in the root of the kit. They apply to the generated files too.

Outside `content/`, the toolkit never reads a folder with one of these names: `.git`, `node_modules`, `.output`, `.nitro`, `.tanstack`, `dist`, `coverage`, `playwright-report`, `test-results`, `data`, `temp`. Inside `content/`, every folder is read, whatever its name.

### Example of a Markdown file

This is the complete file `examples/sample/content/study/resources.md`.

```markdown
# Resources

Where the sample content comes from, and where to read more about Git.

| Resource                                             | Use                                          |
| ---------------------------------------------------- | -------------------------------------------- |
| [Git reference manual](https://git-scm.com/docs)     | The primary source of every fact in this kit |
| [Git glossary](https://git-scm.com/docs/gitglossary) | The exact meaning of each Git term           |
| [Git tutorial](https://git-scm.com/docs/gittutorial) | A first walk through the everyday commands   |

In a real kit, this page lists the official exam guide, courses, and practice material, with a note on what each one covers.
```

### The four rules

- **One H1.** The file has exactly one line that starts with `# `, outside the frontmatter and outside fenced code blocks. A line that starts with `# ` in the frontmatter, such as a YAML comment, does not count.
- **Code fences with a language.** Every fenced code block is closed, and its opening fence names a language, as in ` ```bash `. Any word passes the check. Use `text` for output and for anything that is not code.
- **Relative links resolve.** The target of a relative link counts from the folder of the file, and it must be a file or a folder that exists. The part after `#` is not checked. An image counts as a link.
- **No em dash and no en dash.** The characters U+2014 and U+2013 are not allowed outside code. Set `checks.forbid_dashes: false` in the certification file to allow them.

The check does not read links that start with `http:`, `https:`, `mailto:`, or `#`. It does not read links and dashes inside fenced code blocks and inline code.

Write code fences with three backticks. The Markdown check also accepts `~~~` fences, but the parsers of the theory files, the question banks, the exercises, and the study paths do not treat them as code.

### Code block languages

The application highlights the code blocks of these languages:

`bash`, `console`, `dockerfile`, `graphql`, `http`, `ini`, `javascript`, `json`, `markdown`, `python`, `sql`, `toml`, `typescript`, `yaml`

Every other language passes the check and shows as plain text. Write the names in lower case: `Bash` shows as plain text. The short names `sh`, `js`, `ts`, and `yml` are highlighted too.

The application does not render raw HTML, so write Markdown. It turns a relative link to a theory file into a link to that theory page, and it shows every other relative link as plain text.

### Messages of every Markdown file

| Message of the check              | What it means                                                                                           | How to fix                                                                                                                   |
| --------------------------------- | ------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `1 em dash`                       | The file holds this number of em dashes outside code.                                                   | Replace each one with a comma, a period, a colon, or parentheses. Or set `checks.forbid_dashes: false`.                      |
| `2 en dash`                       | The file holds this number of en dashes outside code.                                                   | Write `to` or a hyphen in a range of numbers. Or set `checks.forbid_dashes: false`.                                          |
| `unbalanced code fences`          | A fenced block is opened and never closed.                                                              | Add the closing fence. A block that opens with four backticks closes only with four or more.                                 |
| `fenced block without a language` | An opening fence names no language. The check reports it once per file.                                 | Add a language to every opening fence, for example `text`.                                                                   |
| `0 H1 headings`                   | The file has no line that starts with `# `, outside the frontmatter and outside code blocks.            | Add one title line at the top, after the frontmatter if there is one.                                                        |
| `2 H1 headings`                   | The file has more than one line that starts with `# `, outside the frontmatter and outside code blocks. | Turn the extra titles into `## ` headings. Put a line that must start with `# `, such as a shell comment, in a fenced block. |
| `broken link ../exam/guide.md`    | The target of a relative link does not exist.                                                           | Correct the path, which counts from the folder of the file, or create the file.                                              |

## The outline file

`content/exam/outline.md` lists what the exam asks, in the levels that `outline.levels` of the certification file names. [create-a-certification.md](create-a-certification.md) shows the outline shapes, from one to four levels.

### Example of an outline

The sample names three levels: `Domain`, `Task`, and `Skill`. This is the start of `examples/sample/content/exam/outline.md`.

```markdown
# Git Essentials outline

The outline of the sample exam: what a candidate must be able to do. The toolkit reads the domains, tasks, and skills from the lines below. Text like this paragraph is free.

Git Essentials is a made-up exam. It exists to show how a kit is built, and no organization offers it.

## Domain 1: Recording changes (40%)

### Task 1.1: Work with the three areas

- **1.1.1** Describe the working tree, the index, and the repository.
- **1.1.2** Stage and unstage changes.
- **1.1.3** Keep files out of the repository with ignore rules.
```

The last task of the same file marks one item as new.

```markdown
### Task 3.2: Undo and recover

- **3.2.1** Undo changes with `git restore`, `git reset`, and `git revert`.
- **3.2.2** Change the last commit with `git commit --amend`.
- **3.2.3** **(new)** Recover commits with the reflog.
```

### Rules of the outline

This page calls an item of the first level a first-level item, and an item of the last level a last-level item. A tile is an item of the level that the home page of the application shows as tiles: by default the level above the last one. In the sample, these are a Domain, a Skill, and a Task.

- **Upper levels are headings.** Write the name of the level, the ID, a colon, and the title: `## Domain 1: Recording changes`. The first level takes `##`, the second `###`, and the third `####`.
- **The last level is a list.** Write `- `, the ID in bold, and the text: `- **1.1.1** Describe the working tree`. Theory files, questions, and exercises refer to the IDs of these last-level items.
- **IDs are numbers joined by dots.** An ID has one number per level: `2`, `2.1`, `2.1.3`. Every ID appears once, and an item comes after the item above it.
- **Every upper item has an item below it.**
- **An outline with one level has list items only**, such as `- **1** Recording changes (40%)`.
- **New items take a marker.** Write `**(new)**` after the bold ID of a list item, with a space on each side. The home page of the application and the coverage report then show the item as new.
- **Everything else is free text**: paragraphs, other headings, and all lines inside fenced code blocks.

A weight goes at the end of the title of a first-level item. Give a weight to every first-level item or to none. Without weights, every item gets an equal share.

| Form        | Example    | Rule                                             |
| ----------- | ---------- | ------------------------------------------------ |
| Exact       | `(40%)`    | When every weight is exact, they add up to 100.  |
| Approximate | `(~17.5%)` | The weights need not add up to 100.              |
| Range       | `(25-30%)` | The toolkit takes the middle of the range, 27.5. |

When one weight is approximate or a range, the toolkit scales all shares so that they add up to 100.

### Messages of the outline file

The command prints these messages after `ERROR` and stops. Each one follows the path `content/exam/outline.md` and a colon.

| Message of the check                                                  | What it means                                                                     | How to fix                                                                                     |
| --------------------------------------------------------------------- | --------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `file not found`                                                      | `content/exam/outline.md` does not exist.                                         | Run `just init`, or create the file.                                                           |
| `line 9: Task 1.1 needs a level-3 heading (###)`                      | The heading has the wrong number of `#`.                                          | Use one `#` more than the level: `##` for the first level.                                     |
| `line 15: 1.2 is called 'Domain', level 2 is 'Task'`                  | The heading uses the name of another level.                                       | Use the name of the level that the ID belongs to.                                              |
| `line 12: 1.1.2 has 3 numbers, a heading takes at most 2`             | A last-level item is written as a heading.                                        | Write it as a list item: `- **1.1.2** text`.                                                   |
| `line 5: an outline with one level has list items only, not headings` | The certification names one level, and the outline has a heading with that name.  | Write every item as a list item: `- **1** text`.                                               |
| `line 12: 1.1 has 2 numbers, a list item takes 3`                     | A list item has an ID of an upper level.                                          | Write the item as a heading, or give it the ID of a last-level item.                           |
| `line 12: 1.1.1 appears twice`                                        | Two items have the same ID.                                                       | Give every item its own ID.                                                                    |
| `line 23: 2.1.1 comes before its Task 2.1`                            | The item above it is missing, or comes later, or its heading has another form.    | Add the heading before the item. Check its form: name, space, ID, colon, space, title.         |
| `Task 2.1 has nothing below it`                                       | An upper item has no item of the next level.                                      | Add an item below it, or remove it.                                                            |
| `no Skill found: write each one as '- **1.1.1** text'`                | The file has no last-level item.                                                  | Write the last-level items as list items with a bold ID.                                       |
| `Domain 3 has no weight, give every one a weight or none`             | Some first-level items have a weight and some have none.                          | Add the missing weights, or remove all of them.                                                |
| `the weights add up to 90%, expected 100%`                            | Every weight is exact, and the sum is not 100.                                    | Correct the weights. If the exam publishes ranges or approximate values, write them as such.   |
| `the weights add up to 0%`                                            | Every weight is zero. When the weights are exact, the line above comes with it.   | Write the real weights, or remove all of them.                                                 |
| `line 21: the weight range of 2 runs from 30 down to 25`              | A range has its larger number first.                                              | Write the smaller number first: `(25-30%)`.                                                    |
| `exam.distribution names 4, which is not a Domain of the outline`     | `exam.distribution` of the certification file names an ID that the outline lacks. | Correct the key in the certification file. See [certification-file.md](certification-file.md). |
| `exam.distribution adds up to 18 questions, exam.questions is 20`     | The numbers of `exam.distribution` do not add up to `exam.questions`.             | Correct the numbers in the certification file.                                                 |

One more message about the outline is an ordinary problem. The first half of the check prints it in its list, and goes on.

| Message of the check                       | What it means                                      | How to fix                                                                                                                                                                                               |
| ------------------------------------------ | -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Skill 1.2.3 is covered by no theory file` | No theory file lists this ID in its `outline` key. | Add the ID to the `outline` key of the theory file that covers it. While you write the content, set `draft: true` in the certification file. See [What `draft: true` changes](#what-draft-true-changes). |

## Theory files

A theory file explains one topic. Its path is `content/theory/<category>/<name>.md`, where `<category>` is the `id` of a category in `theory.categories` of the certification file. `just new-topic <category>/<name>` creates one from the template.

A file whose name starts with `_`, a file directly in `content/theory/`, and a file in a deeper folder are not theory files. Only the rules of every Markdown file apply to them.

### Example of a theory file

This is a shortened copy of `examples/sample/content/theory/basics/commits.md`. It keeps the frontmatter and the first lines of each section. A line `...` marks each cut. Open the file itself for the full example.

````markdown
---
title: Commits and history
category: basics
subjects: [git commit, git log, git show, git diff]
outline: ["1.2.1", "1.2.2", "1.2.3"]
priority: high
last_verified: 2026-12-28
---

# Commits and history

A commit is a snapshot of the whole project with a message, an author, and a link to the commit before it. The history is the chain of these links.

## Core concepts

- **Snapshot.** A commit records the content of every tracked file as it is in the index. It does not store a list of changes. Git computes a diff when you ask for one.
- **Parent.** Each commit names the commit it follows. The first commit of a repository has no parent, and a merge commit has two or more.

...

## Details

### Creating a commit

```bash
git commit -m "Fix the date format in the report"  # commit the index
git commit                                         # write the message in the editor
git commit -a -m "Update the changelog"            # stage tracked files first, then commit
```

`git commit -a` stages the changed and the deleted tracked files. It does not add untracked files.

...

## Facts and numbers

| Item                                 | Value                 | Notes                                                |
| ------------------------------------ | --------------------- | ---------------------------------------------------- |
| Length of a full SHA-1 object name   | 40 hexadecimal digits | Any unique prefix of at least 4 digits also names it |
| Length of a full SHA-256 object name | 64 hexadecimal digits | In a repository created with the SHA-256 format      |

...

## Exam traps and tips

- **`git diff` prints nothing after `git add`.** Plain `git diff` shows unstaged changes only. Use `git diff --staged` to see what is staged.
- **`git commit -a` left a new file out.** The option stages tracked files only. Run `git add` on a new file first.

...

## Compared with

| Command             | Left side   | Right side   | Shows                       |
| ------------------- | ----------- | ------------ | --------------------------- |
| `git diff`          | Index       | Working tree | Changes that are not staged |
| `git diff --staged` | Last commit | Index        | Changes that are staged     |

...

## References

- [git-commit](https://git-scm.com/docs/git-commit)
- [git-log](https://git-scm.com/docs/git-log)

...
````

### Frontmatter of a theory file

The file starts with a YAML block between two `---` lines. The first `---` is the first line of the file.

| Key             | Type          | Required                                        | Rules                                                                                          |
| --------------- | ------------- | ----------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `title`         | Text          | Yes                                             | Not empty.                                                                                     |
| `category`      | Text          | Yes                                             | The name of the folder of the file, which is the `id` of a category of the certification file. |
| `subjects`      | List of texts | Yes                                             | A free list. It may be empty: `[]`.                                                            |
| `outline`       | List of texts | Yes                                             | Each entry is the ID of a last-level item of the outline, in quotes. It may be empty: `[]`.    |
| `priority`      | Text          | Yes                                             | `high`, `medium`, or `low`.                                                                    |
| `last_verified` | Date          | Yes                                             | `YYYY-MM-DD`, a real calendar date, at most one day after the day of the check in UTC.         |
| `recheck_days`  | Whole number  | No                                              | From 7 to 365.                                                                                 |
| `exam_versions` | List of texts | Only when the certification file lists versions | Each entry is one of `theory.versions` of the certification file.                              |

The check accepts other keys and does not read them.

What each key is for:

- **`title`** is the name of the topic in the application, in the theory index, in the cheatsheets, and on the front of the fact flashcards.
- **`subjects`** says what the file covers, such as commands or products. The theory index lists the subjects of every file in its `Subjects` column, so that you and the tutor find the file of a subject.
- **`outline`** ties the file to the outline. Every last-level item of the outline needs at least one theory file that lists it. Write the IDs in quotes: YAML reads an unquoted `1.2` as a number, and the check reports `Expected string`.
- **`priority`** orders the files in the theory index and in the cheatsheets, after the category. The application introduces the flashcards of `high` files first.
- **`last_verified`** is the day you last checked the facts of the file against the primary source. The check takes the current day in UTC and accepts a date up to one day after it. So the date of today passes in every time zone, and a later date is a problem.

### Recheck dates

A theory file is due for a recheck a number of days after `last_verified`. The number is `recheck_days` of the file, or `theory.recheck_days` of the certification file, or 90.

A file that is due is not a problem. The check passes and prints a reminder:

```text
Reminder: 1 theory file due for a recheck against the Git documentation. Run just recheck.
```

`just recheck` lists every theory file with its due date, the earliest first:

```text
due 2027-03-28 content/theory/basics/commits.md (checked 2026-12-28, every 90 days)
```

After you check the facts of a file, set `last_verified` to the day of the check. Set `recheck_days` in a file whose topic changes faster or slower than the rest.

### Exam versions

Use `exam_versions` when one kit covers several versions of an exam.

- When `theory.versions` of the certification file lists versions, every theory file needs the key. Each entry must be one of those versions. The theory index then shows them in a column.
- When the certification file lists no versions, leave the key out.

### Sections of a theory file

A theory file has these level-2 headings, in this order, and no other level-2 heading. The check compares the heading text exactly.

| Section                                     | Required | Gives flashcards | Form                                       |
| ------------------------------------------- | -------- | ---------------- | ------------------------------------------ |
| The sections of `theory.sections`, in order | Yes      | No               | Free                                       |
| `Facts and numbers`                         | Yes      | Yes              | [A table of facts](#facts-and-numbers)     |
| `Exam traps and tips`                       | Yes      | Yes              | [A list of traps](#exam-traps-and-tips)    |
| `Compared with`                             | No       | Yes              | [Comparison tables](#compared-with)        |
| `References`                                | Yes      | No               | Free. The sample writes one link per line. |

When the certification file does not set `theory.sections`, the first sections are `Core concepts` and `Details`.

`just new-topic` creates a file with the sections of `theory.sections` at that moment. A later change of `theory.sections` does not change the files that exist: edit their headings by hand, until the check passes.

The last four headings are fixed, and they stay in English. See [What must stay in English](#what-must-stay-in-english).

`Core concepts`, `Details`, and any section that the certification file names give no flashcards. Their form is free: paragraphs, lists, tables, code blocks, and headings of level 3 and below.

The check reads the headings only, so an empty section passes. The text between the H1 and the first section is free.

The three flashcard sections are also copied to the cheatsheets. See [Generated files](#generated-files).

### Facts and numbers

Every row of every table of the section gives one flashcard. The front of the card is the title of the file, a colon, and the first cell.

| Column | Name in the sample | On the card                 | May be empty |
| ------ | ------------------ | --------------------------- | ------------ |
| 1      | `Item`             | The front, after the title  | No           |
| 2      | `Value`            | The back                    | No           |
| 3      | `Notes`            | Smaller text under the back | Yes          |

- The toolkit reads the columns by position. It does not read the header names, and it ignores a fourth column.
- A table needs a header row and a separator row. Every row starts with `|`.
- The section may hold several tables. Text outside the tables gives no card.
- A pipe ends a cell. To write a pipe inside a cell, see [A pipe inside a table cell](#a-pipe-inside-a-table-cell).

A row is skipped, and gives no card, in two cases:

- The `Value` cell is empty.
- The `Item` cell has fewer than 3 characters, after the toolkit removes Markdown marks and punctuation.

### Exam traps and tips

Every list item of the section gives one flashcard. The front is the bold text at the start, and the back is the rest of the line.

```markdown
- **Undo a commit that is already pushed.** `git revert`. A reset or an amend would rewrite a history that others have.
```

- An item starts with `- ` at the start of the line, and stays on one line. Text on a following line is not on the card.
- The toolkit ignores every other line: paragraphs, numbered items, indented items, and items that start with `*`.

An item is skipped, and gives no card, in three cases:

- It does not start with bold text.
- Nothing follows the bold text.
- The bold text has fewer than 3 characters, after the toolkit removes Markdown marks and punctuation.

### Compared with

Every row of every table of the section gives one flashcard. The front is the first cell. The back has one line for each other cell, with its column heading as a label.

Under the front, the card shows the column headings after the first, joined by "vs". For a table of two columns, it shows the heading of the first column.

A row is skipped, and gives no card, in three cases:

- A cell after the first is empty, or the row has no cell after the first.
- The row has several cells after the first, and they all say the same. The toolkit compares them without capitals, Markdown marks, and punctuation, so `Yes` and `yes.` are the same.
- The first cell has fewer than 3 characters, after the toolkit removes Markdown marks and punctuation.

Leave the section out when a topic has nothing to compare.

### Skipped rows

A skipped row is not a problem, and the check passes. `just cards` prints every skipped row with its reason, then one line with the number of cards of each type. These are the skipped rows of the sample:

```text
content/theory/branching/branches.md: comparison skipped (all values equal): | Applies the saved changes | Yes | Yes |
content/theory/collaboration/remotes.md: comparison skipped (all values equal): | Downloads new commits | Yes | Yes |
content/theory/collaboration/remotes.md: comparison skipped (all values equal): | Updates the remote-tracking branches | Yes | Yes |
content/theory/collaboration/undoing-changes.md: comparison skipped (all values equal): | Moves the branch | Yes | Yes | Yes |
```

| Reason in `just cards` | Card type              | What it means                                                          |
| ---------------------- | ---------------------- | ---------------------------------------------------------------------- |
| `no bold lead`         | trap                   | The item does not start with bold text.                                |
| `empty back`           | trap                   | Nothing follows the bold text on the line.                             |
| `empty value`          | fact, comparison       | The `Value` cell, or a cell after the first of a comparison, is empty. |
| `all values equal`     | comparison             | Every cell after the first says the same.                              |
| `front too short`      | trap, fact, comparison | The front has fewer than 3 characters without marks and punctuation.   |

### Card IDs

Flashcards are not stored in files. The toolkit builds them from the theory files each time, and gives each card an ID made from four parts:

1. The category and the file name of the theory file, such as `basics/commits`.
2. The card type: trap, fact, or comparison.
3. For a comparison card, the number of its table in the `Compared with` section, counted from 1. Trap cards and fact cards have no such part.
4. The front text.

What follows from these parts:

- The ID ignores capitals, Markdown marks, and punctuation in the front text. `A commit stores changes.` and `A commit stores changes!` give the same ID.
- A card keeps its ID when you change its back. The application stores the review schedule of a card under its ID.
- A card gets a new ID when you change the words of its front text, rename its file, or move its file to another category. The application then treats it as a new card.
- A comparison card gets a new ID when you add or remove a comparison table before its own table.
- The front of a fact card starts with the title of the file. A new `title` gives a new ID to every fact card of the file.

Two cards must not have the same ID. This can happen inside one file only:

- Two traps with the same bold text.
- Two fact rows with the same first cell, even in different tables.
- Two rows of one comparison table with the same first cell.

### Unverified marks

Write `(unverified)` right after a fact that you could not confirm in the primary source. The mark is a convention: no check reads it.

`just unverified` lists every line of the theory files that holds the word `unverified`, with its file and line number. It prints `No unverified markers.` when there is none.

A mark in one of the three flashcard sections is part of the card text, so a learner would see it. Keep an unverified fact out of those sections.

### Messages of a theory file

| Message of the check                                                                                                                   | What it means                                                                                           | How to fix                                                                                                    |
| -------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `no frontmatter`                                                                                                                       | The file does not start with a `---` block.                                                             | Put `---` on the first line, then the keys, then `---`.                                                       |
| `frontmatter is not valid YAML: Flow sequence in block collection must be sufficiently indented and end with a ] at line 4, column 1:` | The YAML parser cannot read the block. The text after the colon comes from the parser.                  | Correct the YAML at the line and column of the message. Put a value that holds a colon in quotes.             |
| `frontmatter is not valid YAML: frontmatter is not a mapping`                                                                          | The block is a list or one value, not `key: value` lines.                                               | Write one `key: value` line for each key.                                                                     |
| `missing frontmatter key priority`                                                                                                     | A required key is absent. While a key is missing, the check does not test the values of the other keys. | Add the key. For `exam_versions`, see [Exam versions](#exam-versions).                                        |
| `category 'branching' differs from folder 'basics'`                                                                                    | `category` is not the name of the folder of the file. A missing key shows as `'undefined'`.             | Set `category` to the folder name, or move the file.                                                          |
| `folder 'misc' is not a category of the certification file`                                                                            | The folder is not an `id` in `theory.categories`.                                                       | Add the category to the certification file, or move the file to a folder that is one.                         |
| `invalid frontmatter: Expected a value with a length of at least 1 at ["title"]`                                                       | `title` is empty.                                                                                       | Write a title.                                                                                                |
| `invalid frontmatter: Expected "high" \| "medium" \| "low" at ["priority"]`                                                            | `priority` has another value.                                                                           | Use `high`, `medium`, or `low`.                                                                               |
| `invalid frontmatter: Expected array at ["subjects"]`                                                                                  | The key holds one value, not a list. The same message names `outline` or `exam_versions`.               | Write a list: `[git add, git commit]`, or `[]`.                                                               |
| `invalid frontmatter: Expected string at ["outline"][0]`                                                                               | An entry of the list is a number. The number in brackets is its position, from 0.                       | Put every ID in quotes: `["1.2", "1.3"]`.                                                                     |
| `invalid frontmatter: Expected a string matching the RegExp ^\d+(\.\d+)*$ at ["outline"][0]`                                           | An entry of `outline` is not numbers joined by dots.                                                    | Write the ID as the outline writes it, such as `"1.2.3"`.                                                     |
| `invalid frontmatter: Expected a string matching the RegExp ^\d{4}-\d{2}-\d{2}$ at ["last_verified"]`                                  | The date has another form.                                                                              | Write it as `YYYY-MM-DD`.                                                                                     |
| `invalid frontmatter: Expected a value between 7 and 365 at ["recheck_days"]`                                                          | `recheck_days` is out of range.                                                                         | Use a number from 7 to 365.                                                                                   |
| `invalid frontmatter: Expected an integer at ["recheck_days"]`                                                                         | `recheck_days` is not a whole number.                                                                   | Use a whole number.                                                                                           |
| `last_verified 2026-02-30 is not a calendar date`                                                                                      | The date has the right form and does not exist.                                                         | Write a real date.                                                                                            |
| `last_verified 2026-12-30 is in the future`                                                                                            | The date is more than one day after the day of the check in UTC. This check ran on 2026-12-28.          | Write the day of your last check.                                                                             |
| `exam_versions is set, but the certification file lists no versions`                                                                   | The file has the key, and `theory.versions` is empty or absent. The check reports it once per file.     | Remove the key, or add the versions to the certification file.                                                |
| `exam version 'v3' is not one of v1, v2`                                                                                               | An entry is not in `theory.versions`.                                                                   | Use one of the listed versions, or add the version to the certification file.                                 |
| `sections differ from the certification file (missing: Details; extra: none)`                                                          | A required level-2 heading is absent.                                                                   | Add the heading, with the exact text. After a change of `theory.sections`, edit the headings by hand.         |
| `sections differ from the certification file (missing: none; extra: History)`                                                          | The file has a level-2 heading that is not a section.                                                   | Make it a level-3 heading inside a section, or add it to `theory.sections`.                                   |
| `sections differ from the certification file (missing: none; extra: none; the order differs)`                                          | The headings are right and in another order.                                                            | Put them in the order of [Sections](#sections-of-a-theory-file).                                              |
| `outline id 9.9.9 is not a Skill of the outline`                                                                                       | An entry of `outline` is not a last-level item. `Skill` is the name of that level.                      | Use the ID of a list item of `content/exam/outline.md`, not of a heading.                                     |
| `card "A commit stores changes." has the same ID 8f991daa802a as a card of content/theory/basics/commits.md. Change one front text`    | Two cards have the same ID. The line names the card type before the message, such as `trap card`.       | Change the front of one card: the bold text of a trap, or the first cell of a row. See [Card IDs](#card-ids). |

## Question banks

A question bank is one Markdown file in `content/questions/`. This page calls it a bank. The application calls a bank a "question set".

The `banks` key of the certification file names each bank: its file and the prefix of its question IDs. `just new-bank` creates one and adds it to the certification file.

### Example of a question

This is the start of `examples/sample/content/questions/questions.md`: the title, the introduction, and the first question. The bank has the prefix `Q`.

```markdown
# Sample bank

41 practice questions for the Git Essentials sample exam. Every question was written for this kit and checked against the Git documentation on 2026-12-28.

The answer of each question sits in a collapsed block, so you can test yourself in a Markdown viewer. [Coverage](coverage.md) shows how the questions spread over the outline.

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

### Structure of a bank

- **The file.** A bank that the certification file marks `required: false` may be absent. Every other bank must exist and hold at least one question. With `draft: true` in the certification file, a bank without questions passes.
- **The introduction.** The text before the first question is free. The file needs its one H1.
- **The heading.** A question starts with `## ` and its ID, with nothing after it. Use level-2 headings for questions only.
- **The ID.** The prefix of the bank, a hyphen, and three digits: `Q-001`. The IDs go up through the file. Gaps are allowed, and no ID appears twice.
- **The stem.** Everything between the heading and the options. It is Markdown, it may hold code blocks, and it is not empty.
- **The options.** The last list before the answer block. Each option is one line of the form `- A. text`. A bank question has 2 to 6 options, lettered from `A` without gaps, with no blank line between them and no two with the same text.
- **The answer block.** A line `<details>`, then a line `<summary>Answer</summary>`, then the fields, then a line `</details>`. Write the three lines exactly so, with nothing else on them. The word `Answer` stays in English. Only blank lines follow `</details>` before the next heading.

### Fields of a question

Each field is one line of the form `- **Name:** value`. The fields come in the order of this table. The names stay in English.

| Field         | Required | Rules                                                                                                                                                    |
| ------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Answer`      | Yes      | The letter of the correct option, or several letters. See [Several correct answers](#several-correct-answers).                                           |
| `Explanation` | Yes      | Free text on one line.                                                                                                                                   |
| `Outline`     | Yes      | The ID of a last-level item of the outline, or `none`.                                                                                                   |
| `Topic`       | Yes      | `none`, or one Markdown link to a theory file: `../theory/<category>/<name>.md`, without a `#` part.                                                     |
| `Reference`   | No       | One Markdown link to an `https://` URL. The address may end with a `#` part that names a section of the page. `just check-links` fetches each page once. |
| `Status`      | No       | One of the five statuses below. A question without the field has the status `new`.                                                                       |
| `Note`        | No       | Free text on one line. Required for three statuses.                                                                                                      |

`Reference` is optional for the check. Without it, the application shows the explanation with no link to a source, and `just check-links` has nothing to fetch for the question. With it, the application shows the link under the explanation, and `just check-links` fetches its URL and reports a dead link.

A `Topic` link must lead to a theory file that exists: a file `content/theory/<category>/<name>.md` whose name does not start with `_`. A link to another file, such as `../theory/README.md` or `../exam/outline.md`, is a problem. The application shows the link under the explanation as a link to the theory page.

A field name starts with a capital letter. The value stays on the line of the field: a second line is a problem.

### Questions outside the outline

Write `- **Outline:** none` for a question that no last-level item of the outline covers, such as background knowledge. `- **Topic:** none` is allowed on any question that no theory file covers. This is the answer block of `Q-041` of the sample:

```markdown
<details>
<summary>Answer</summary>

- **Answer:** B
- **Explanation:** B is correct because Git tracks versions and every clone is a full repository. A is wrong because hosting services store Git repositories but are separate products. C and D are wrong because Git neither builds nor edits code.
- **Outline:** none
- **Topic:** none
- **Reference:** [git](https://git-scm.com/docs/git)
- **Note:** A background question: it belongs to no skill of the outline.

</details>
```

The coverage report counts these questions apart. The application never draws them for the exam simulation, and it asks them in practice only when the learner turns background questions on. See [study-model.md](study-model.md).

### Statuses

The `Status` field says where a question stands. Only `legacy` changes what the application does.

| Status      | Needs a `Note` | What the application does with the question                                                                                    |
| ----------- | -------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `new`       | No             | Nothing special: it asks the question like any other. A question without a `Status` field has this status.                     |
| `verified`  | No             | The same as `new`.                                                                                                             |
| `corrected` | Yes            | The same as `new`.                                                                                                             |
| `updated`   | Yes            | The same as `new`.                                                                                                             |
| `legacy`    | Yes            | It keeps the question out of practice, the due reviews, the mistakes review, the recaps, "Study now", and the exam simulation. |

`new`, `verified`, `corrected`, and `updated` are labels for the authors of the bank. The application treats them alike and does not show them.

Use `legacy` for a question about an older version of the exam. A legacy question also leaves the tiles, the readiness, and the coverage of the application. Its own page still shows it, with a "Legacy" badge, and its history stays. [study-model.md](study-model.md) has the details.

The coverage report counts the questions of each status. The application shows the `Note` of a question with its explanation, whatever the status.

### Several correct answers

A question may have two or three correct options. Write the letters in alphabetical order, separated by commas, and put the select marker in the stem.

| Correct options | `Answer`  | Marker in the stem |
| --------------- | --------- | ------------------ |
| 1               | `B`       | None               |
| 2               | `A, C`    | `(Select TWO.)`    |
| 3               | `A, B, D` | `(Select THREE.)`  |

- The stem holds its marker once, written exactly so, in English. A question with one answer holds no marker.
- A question has more options than correct answers, and at most three correct answers.

This is `Q-006` of the sample:

```markdown
## Q-006

A developer runs `git add app.py`, edits `app.py` again, and runs `git commit -m "Update the parser"`. Which statements are correct? (Select TWO.)

- A. The commit holds `app.py` as it was when `git add` ran
- B. The commit holds the latest edit of `app.py`
- C. After the commit, `git status` shows `app.py` as modified
- D. Git refuses the commit because the file changed after `git add`
- E. The commit is empty

<details>
<summary>Answer</summary>

- **Answer:** A, C
- **Explanation:** A is correct because a commit records the index, which holds the version of the last `git add`. C is correct because the later edit is still in the working tree only. B is wrong because that edit was never staged. D is wrong because Git accepts a file that differs between the index and the working tree. E is wrong because the first change was staged.
- **Outline:** 1.1.2
- **Topic:** [The three areas](../theory/basics/three-areas.md)
- **Reference:** [git-commit](https://git-scm.com/docs/git-commit)

</details>
```

### Messages of a question bank

| Message of the check                                                                          | What it means                                                                                                | How to fix                                                                                                  |
| --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------- |
| `file not found`                                                                              | A required bank of the certification file has no file.                                                       | Run `just init`, or create the file, or set `required: false` for the bank.                                 |
| `no questions found`                                                                          | The bank holds no question that the check could read.                                                        | Write a question, or set `draft: true` in the certification file while you write.                           |
| `ID does not match Q-NNN`                                                                     | A level-2 heading is not the prefix, a hyphen, and three digits. `Q` is the prefix of the bank.              | Write the ID as `Q-081`. Turn a heading that is not a question into text or a level-3 heading.              |
| `duplicate ID`                                                                                | Two questions have the same ID.                                                                              | Give one of them a new ID.                                                                                  |
| `IDs are not in ascending order`                                                              | The number of the ID is not higher than the one before.                                                      | Reorder the questions, or renumber them.                                                                    |
| `no <details> block`                                                                          | The question lacks a line `<details>` or a line `</details>`.                                                | Add the answer block. Both lines start at the left edge and hold nothing else.                              |
| `the line after <details> is not <summary>Answer</summary>`                                   | The second line of the answer block has another text.                                                        | Write `<summary>Answer</summary>` on the line right after `<details>`.                                      |
| `text after </details>`                                                                       | Text follows the answer block, before the next question.                                                     | Move the text into the stem or a field, or remove it.                                                       |
| `empty stem`                                                                                  | No text stands between the heading and the options.                                                          | Write the question.                                                                                         |
| `fewer than two options`                                                                      | The check found one option or none. An option with the letter `G`, or with another form, is not read.        | Write 2 to 6 options as `- A. text`, directly above `<details>`, with no blank line between them.           |
| `option letters are A, C, expected A onward without gaps`                                     | The letters skip one, repeat one, or are out of order. A blank line inside the list also gives this message. | Letter the options `A`, `B`, `C`, in order.                                                                 |
| `two options have the same text`                                                              | Two options are identical.                                                                                   | Change one.                                                                                                 |
| `unexpected line in the answer block:   A continuation line of the explanation that is long.` | A line of the answer block is not a field. The message shows the first 60 characters of the line.            | Keep every field on one line. Check the form `- **Name:** value`, with a space after the colon and a value. |
| `field Answer appears twice`                                                                  | A field is written twice.                                                                                    | Remove one.                                                                                                 |
| `missing field Explanation`                                                                   | A required field is absent or empty.                                                                         | Add `Answer`, `Explanation`, `Outline`, and `Topic` to every question.                                      |
| `unknown field Source`                                                                        | The field is not one of the seven. Names are case sensitive.                                                 | Use a name of the [Fields](#fields-of-a-question) table.                                                    |
| `fields are out of order: Answer, Outline, Explanation, Topic`                                | The fields come in another order. The message lists them as written.                                         | Use the order of the [Fields](#fields-of-a-question) table.                                                 |
| `answer E names a letter that is not an option`                                               | `Answer` holds a letter that no option has.                                                                  | Correct the letter, or add the option.                                                                      |
| `answer letters C, A are not sorted and unique`                                               | The letters of `Answer` are not in alphabetical order, or one repeats.                                       | Write them in order: `A, C`.                                                                                |
| `every option is marked correct`                                                              | `Answer` names as many letters as there are options.                                                         | Add a wrong option, or correct the answer.                                                                  |
| `more than three correct answers`                                                             | `Answer` names four letters or more.                                                                         | Reduce the question to at most three correct options.                                                       |
| `stem has none select marker, the answer needs (Select TWO.)`                                 | The answer has two letters, and the stem lacks the marker.                                                   | Add `(Select TWO.)` to the stem, or `(Select THREE.)` for three letters.                                    |
| `stem has (Select TWO.) select marker, the answer needs none`                                 | The stem has a marker that does not fit the number of letters of `Answer`.                                   | Remove the marker, or correct it, or correct the answer.                                                    |
| `Outline '2.2' is not the ID of a Skill of the outline, or 'none'`                            | `Outline` is not a last-level item. `Skill` is the name of that level.                                       | Use the ID of a list item of the outline, or `none`.                                                        |
| `status 'draft' is not one of corrected, legacy, new, updated, verified`                      | `Status` has another value.                                                                                  | Use one of the five, or remove the field.                                                                   |
| `status corrected needs a Note`                                                               | The status is `corrected`, `updated`, or `legacy`, and the question has no `Note`.                           | Add a `Note` field after `Status`.                                                                          |
| `Topic is not 'none' or one Markdown link`                                                    | `Topic` is plain text, or holds more than one link.                                                          | Write `none`, or one link: `[Title](../theory/<category>/<name>.md)`.                                       |
| `Topic link does not point to a theory file: ../exam/outline.md`                              | The link does not lead to a file `../theory/<category>/<name>.md` that exists, or it has a `#` part.         | Link to a theory file. `../theory/README.md` is not one.                                                    |
| `Reference is not one Markdown link to an https URL`                                          | `Reference` is a bare URL, plain text, or a link to `http://`.                                               | Write `[Title](https://...)`, or remove the field.                                                          |

## Exercise files

The four exercise files are optional. A kit without one of them has no exercise of that kind. The `exercises` key of the certification file can turn a kind off: the toolkit then does not read its file.

### Shared rules of the exercises

The exercise files follow the question banks in these points:

- The text before the first exercise is free, and the file needs its one H1.
- An exercise starts with `## ` and its ID: a fixed prefix, a hyphen, and three digits. The IDs go up through the file, and no ID appears twice.
- The answer block has the same three lines: `<details>`, `<summary>Answer</summary>`, and `</details>`.
- Each field is one line of the form `- **Name:** value`. The names stay in English.

They differ in these points:

- Every field of the kind is required, in the given order, and no other field is allowed.
- `Outline` is the ID of a last-level item of the outline. `none` is not accepted.
- `Topic` is one Markdown link to a theory file that exists: `../theory/<category>/<name>.md`. `none` is not accepted.
- `Reference` is one Markdown link to an `https://` URL. It is required.

An exercise with a problem is left out of the application until you fix it.

#### Messages of every exercise file

| Message of the check                                                   | What it means                                                                         | How to fix                                                                                   |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `ID does not match ORD-NNN`                                            | A level-2 heading is not the prefix, a hyphen, and three digits.                      | Write the ID as `ORD-018`. The prefixes are `ORD`, `BUG`, `MAT`, and `QP`.                   |
| `duplicate ID`                                                         | Two exercises have the same ID.                                                       | Give one of them a new ID.                                                                   |
| `IDs are not in ascending order`                                       | The number of the ID is not higher than the one before.                               | Reorder the exercises, or renumber them.                                                     |
| `no <details> block`                                                   | The exercise lacks a line `<details>` or a line `</details>`.                         | Add the answer block.                                                                        |
| `the line after <details> is not <summary>Answer</summary>`            | The second line of the answer block has another text.                                 | Write `<summary>Answer</summary>` on the line right after `<details>`.                       |
| `text after </details>`                                                | Text follows the answer block, before the next exercise.                              | Move the text above the answer block, or remove it.                                          |
| `unexpected line in the answer block: - **Explanation:**`              | A line of the answer block is not a field, or a field has no value.                   | Keep every field on one line, with a value.                                                  |
| `fields must be Explanation, Outline, Topic, Reference, in this order` | A field is missing, extra, or out of order. The message lists the fields of the kind. | Write exactly these fields, in this order.                                                   |
| `missing field Explanation`                                            | The field is absent or empty. For a quick pick item, the field is `Why`.              | Write the text of the field.                                                                 |
| `Outline 'none' is not the ID of a Skill of the outline`               | `Outline` is not a last-level item. An absent field shows as `''`.                    | Use the ID of a list item of the outline.                                                    |
| `Topic is not one link to a theory file`                               | `Topic` is not one link to a file `../theory/<category>/<name>.md` that exists.       | Write `[Title](../theory/<category>/<name>.md)`. `../theory/README.md` is not a theory file. |
| `Reference is not one Markdown link to an https URL`                   | `Reference` is absent, a bare URL, plain text, or a link to `http://`.                | Write `[Title](https://...)`.                                                                |

### Ordering puzzles

The file is `content/exercises/ordering.md`, and the IDs have the form `ORD-NNN`. A puzzle is a prompt and a numbered list of steps in the correct order.

This is `ORD-001` of `examples/sample/content/exercises/ordering.md`.

```markdown
## ORD-001

A merge stops on a conflict. Put the steps that resolve it in order.

1. `git merge feature` stops and reports a conflict
2. `git status` shows which files to edit
3. Edit each file and delete the conflict markers
4. `git add` each resolved file
5. `git commit` records the merge

<details>
<summary>Answer</summary>

- **Explanation:** Git stops first, and the status says which files need work. A file counts as resolved only after `git add`, and the commit ends the merge.
- **Outline:** 2.2.2
- **Topic:** [Merge and rebase](../theory/branching/merge-and-rebase.md)
- **Reference:** [git-merge](https://git-scm.com/docs/git-merge)

</details>
```

| Part   | Limits and rules                                                                                           |
| ------ | ---------------------------------------------------------------------------------------------------------- |
| Prompt | Not empty. It ends at the first line that starts with a number and a period, so it holds no numbered list. |
| Steps  | 4 to 8. Each is one line, numbered `1.`, `2.`, and so on without gaps. No two steps have the same text.    |
| Fields | `Explanation`, `Outline`, `Topic`, `Reference`.                                                            |

#### Messages of the ordering puzzles

| Message of the check                                                    | What it means                                                                         | How to fix                                                       |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| `empty prompt`                                                          | No text stands before the first step.                                                 | Write the prompt above the steps.                                |
| `3 steps, expected 4 to 8`                                              | The puzzle has too few or too many steps. A bulleted list gives `0 steps`.            | Write 4 to 8 steps as a numbered list.                           |
| `step 4 is out of sequence, expected 3`                                 | The numbers of the steps skip one or repeat one.                                      | Number the steps from 1 without gaps.                            |
| `two steps have the same text`                                          | Two steps are identical.                                                              | Change one, or merge them.                                       |
| `unexpected line after the steps: A closing paragraph after the steps.` | A line after the first step is not a step. The message shows its first 60 characters. | Keep each step on one line, and move other text into the prompt. |

### Find the bug

The file is `content/exercises/find-the-bug.md`, and the IDs have the form `BUG-NNN`. A snippet is a scenario and one code block with exactly one defective line.

This is `BUG-002` of `examples/sample/content/exercises/find-the-bug.md`.

````markdown
## BUG-002

This script must publish a fix on its own new branch and link the branch to its upstream. After it runs, the remote has no branch `fix/typo`.

```bash
#!/usr/bin/env bash
set -euo pipefail

git switch -c fix/typo
git add README.md
git commit -m "Fix a typo in the README"
git push origin main
```

<details>
<summary>Answer</summary>

- **Line:** 7
- **Fix:** `git push -u origin fix/typo`
- **Explanation:** The last line pushes the local `main`, which has no new commit, so the new branch never reaches the remote. The fix pushes the new branch, and `-u` links it to its upstream. The `git switch -c` line is correct: it creates the branch before the commit.
- **Outline:** 3.1.2
- **Topic:** [Remotes](../theory/collaboration/remotes.md)
- **Reference:** [git-push](https://git-scm.com/docs/git-push)

</details>
````

| Part       | Limits and rules                                                                                                                                                           |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Scenario   | Not empty. It holds no code block of its own.                                                                                                                              |
| Code block | Exactly one, with 5 to 25 lines. Blank lines count. Nothing stands between the block and `<details>`.                                                                      |
| Language   | `text`, or one of the [highlighted languages](#code-block-languages), in lower case and with its full name. `sh` is not accepted. Use `text` for a block that is not code. |
| `Line`     | The number of the defective line, counted from 1 inside the block. The line is not blank.                                                                                  |
| `Fix`      | The corrected line as one inline code span, with nothing around it. It differs from the defective line.                                                                    |
| Fields     | `Line`, `Fix`, `Explanation`, `Outline`, `Topic`, `Reference`.                                                                                                             |

#### Messages of find the bug

| Message of the check                                                      | What it means                                                                                        | How to fix                                                             |
| ------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `2 code blocks, expected exactly one`                                     | The snippet has no code block, or several. An opening fence without a closing one counts as a block. | Keep one fenced block. Show other code of the scenario as inline code. |
| `code block language 'ruby' is not 'text' or one the renderer highlights` | The language is not accepted. A fence without a language, or with capitals, shows as `''`.           | Use a language of the list, or `text`.                                 |
| `empty scenario`                                                          | No text stands before the code block.                                                                | Describe what the code must do and what goes wrong.                    |
| `text after the code block`                                               | Text stands between the code block and `<details>`.                                                  | Move it above the code block.                                          |
| `4 code lines, expected 5 to 25`                                          | The code block is too short or too long.                                                             | Add context lines, or cut the block.                                   |
| `Line must be a number from 1 to 5`                                       | `Line` is not a number, or it is past the last line. The last number is the length of the block.     | Count the defective line from 1 inside the block.                      |
| `Line 3 is blank`                                                         | `Line` points to an empty line.                                                                      | Count again: blank lines have a number too.                            |
| `Fix is not one inline code span`                                         | `Fix` is plain text, or has text around the code span.                                               | Write the corrected line between two backticks, and nothing else.      |
| `Fix is the same as the defective line`                                   | The fix changes nothing, apart from spaces at the ends.                                              | Correct the fix, or the line number.                                   |

### Matching pairs

The file is `content/exercises/matching.md`, and the IDs have the form `MAT-NNN`. A set is a prompt and a table of two columns, where each row is a correct pair.

This is `MAT-001` of `examples/sample/content/exercises/matching.md`.

```markdown
## MAT-001

Match each command to what it compares.

| Command                 | Compares                              |
| ----------------------- | ------------------------------------- |
| `git diff`              | The working tree with the index       |
| `git diff --staged`     | The index with the last commit        |
| `git diff HEAD`         | The working tree with the last commit |
| `git diff main feature` | The newest commits of two branches    |

<details>
<summary>Answer</summary>

- **Explanation:** Without arguments, `git diff` stops at the index, so it shows unstaged changes only. `--staged` shows the opposite half. The pair most often mixed up is plain `git diff` and `git diff HEAD`.
- **Outline:** 1.2.3
- **Topic:** [Commits and history](../theory/basics/commits.md)
- **Reference:** [git-diff](https://git-scm.com/docs/git-diff)

</details>
```

| Part   | Limits and rules                                                                                      |
| ------ | ----------------------------------------------------------------------------------------------------- |
| Prompt | Not empty.                                                                                            |
| Table  | Two columns, with a header row and a separator row. Nothing stands between the table and `<details>`. |
| Pairs  | 4 to 6 rows. No cell is empty. No two left cells are the same, and no two right cells are the same.   |
| Cells  | At most 90 characters each, Markdown marks included.                                                  |
| Fields | `Explanation`, `Outline`, `Topic`, `Reference`.                                                       |

#### A pipe inside a table cell

A pipe ends a cell. The toolkit keeps a pipe inside its cell in two cases: when the pipe is in inline code, and when you write it as a backslash and a pipe. This applies to the tables of a matching set, and to the tables of the `Facts and numbers` and `Compared with` sections of a theory file.

```text
| `git log | wc -l`  | A pipe in inline code            |
| `git log \| wc -l` | A pipe as a backslash and a pipe |
```

Write the second form, even in inline code. `just format` reads a pipe without a backslash as the end of a cell, so it splits the first row into three cells. The check then reports `a table row does not have two cells`. The application shows a backslash and a pipe as one pipe.

#### Messages of the matching pairs

| Message of the check                                                            | What it means                                                                                             | How to fix                                                                                  |
| ------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `empty prompt`                                                                  | No text stands before the table.                                                                          | Write the prompt above the table.                                                           |
| `no two-column table with a heading row`                                        | The exercise has no table, or its first row has another number of cells, or the separator row is missing. | Write a header row of two cells and a separator row below it.                               |
| `text after the table`                                                          | Text stands between the table and `<details>`. The check reports it once for each exercise.               | Move the text into the prompt.                                                              |
| `a table row does not have two cells:`, then the first 60 characters of the row | A row has more or fewer than two cells.                                                                   | Keep two cells in every row. See [A pipe inside a table cell](#a-pipe-inside-a-table-cell). |
| `a table row has an empty cell`                                                 | One cell of a pair is empty.                                                                              | Fill the cell, or remove the row.                                                           |
| `a cell has 91 characters, at most 90`                                          | A cell is too long.                                                                                       | Shorten it.                                                                                 |
| `3 pairs, expected 4 to 6`                                                      | The table has too few or too many rows. A row without two cells does not count.                           | Write 4 to 6 pairs.                                                                         |
| `two left cells have the same text`                                             | Two rows have the same first cell.                                                                        | Change one, so that every pair has one answer.                                              |
| `two right cells have the same text`                                            | Two rows have the same second cell.                                                                       | Change one.                                                                                 |

This is the whole line of a row with three cells, from a run of the check:

```text
content/exercises/matching.md:5 MAT-001: a table row does not have two cells: | `git diff HEAD`         | The working tree | the last comm
```

### Quick pick

The file is `content/exercises/quick-pick.md`, and the IDs have the form `QP-NNN`. An item is a short requirement and 3 or 4 options, for the timed rounds. The key `exercises.quick_pick_title` of the certification file names the rounds in the application.

This is `QP-001` of `examples/sample/content/exercises/quick-pick.md`.

```markdown
## QP-001

Undo a commit that is already pushed, without rewriting the history.

- A. `git revert`
- B. `git reset --hard`
- C. `git commit --amend`

<details>
<summary>Answer</summary>

- **Answer:** A
- **Why:** A revert adds a commit that undoes the change. A reset and an amend both replace commits that others already have.
- **Outline:** 3.2.1
- **Topic:** [Undoing changes](../theory/collaboration/undoing-changes.md)
- **Reference:** [git-revert](https://git-scm.com/docs/git-revert)

</details>
```

| Part        | Limits and rules                                                                                                        |
| ----------- | ----------------------------------------------------------------------------------------------------------------------- |
| Requirement | Not empty, at most 160 characters. The toolkit joins its lines into one.                                                |
| Options     | 3 or 4, each one line of the form `- A. text`, lettered `A` to `D` in order. At most 80 characters each, all different. |
| `Answer`    | One letter of an option.                                                                                                |
| `Why`       | Not empty.                                                                                                              |
| Fields      | `Answer`, `Why`, `Outline`, `Topic`, `Reference`.                                                                       |

#### Messages of quick pick

| Message of the check                               | What it means                                                                      | How to fix                                                     |
| -------------------------------------------------- | ---------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| `empty requirement`                                | No text stands before the first option.                                            | Write the requirement above the options.                       |
| `requirement has 161 characters, at most 160`      | The requirement is too long.                                                       | Shorten it to one sentence.                                    |
| `2 options, expected 3 or 4`                       | The item has too few options. An item without a list gives `0 options`.            | Write 3 or 4 options.                                          |
| `unexpected line after the options: - E. Option 4` | A line after the first option is not an option. A fifth option gives this message. | Keep 3 or 4 options, each on one line, and no text after them. |
| `option C is out of order, expected B`             | The letters skip one, repeat one, or are out of order.                             | Letter the options `A`, `B`, `C`, `D`, in order.               |
| `option A has 81 characters, at most 80`           | An option is too long.                                                             | Shorten it.                                                    |
| `two options have the same text`                   | Two options are identical.                                                         | Change one.                                                    |
| `Answer 'D' is not one of the option letters`      | `Answer` is not the letter of an option, or it holds several letters.              | Write the one letter of the correct option.                    |
| `missing field Why`                                | `Why` is absent or empty.                                                          | Say in one or two sentences why the answer is right.           |

## Study paths

A study path is an ordered list of theory files, grouped in stages. Each path is one file `content/paths/<id>.md`. The toolkit does not read `content/paths/README.md` as a path, and it does not read files in deeper folders.

### Example of a study path

This is the complete file `examples/sample/content/paths/outline.md`. This one is generated, see [Generated files](#generated-files). A path that you write has the same form, without the comment line and the paragraph that starts with `This file is generated`.

```markdown
---
id: outline
title: Outline order
description: The theory files in the order of the exam outline.
---

# Outline order

<!-- Generated by just content-build from content/theory and content/exam/outline.md. Do not edit by hand. -->

The theory files in the order of [the outline](../exam/outline.md). A file that covers several items is listed once, at the first of them.

This file is generated. Change the `outline` key of a theory file, then run `just content-build`. To study in another order, write another file in this folder.

## Domain 1: Recording changes

1. [The three areas](../theory/basics/three-areas.md)
2. [Commits and history](../theory/basics/commits.md)

## Domain 2: Branching and merging

1. [Branches, HEAD, and the stash](../theory/branching/branches.md)
2. [Merge and rebase](../theory/branching/merge-and-rebase.md)

## Domain 3: Collaboration and recovery

1. [Remotes](../theory/collaboration/remotes.md)
2. [Undoing changes](../theory/collaboration/undoing-changes.md)
```

### Rules of a study path

| Frontmatter key | Required | Rules                                                                                                 |
| --------------- | -------- | ----------------------------------------------------------------------------------------------------- |
| `id`            | Yes      | The file name without `.md`, in lower case letters, digits, and single hyphens, such as `fast-track`. |
| `title`         | Yes      | Not empty.                                                                                            |
| `description`   | Yes      | Not empty.                                                                                            |

- **A stage is a level-2 heading.** Every `## ` heading starts a stage, and every stage holds at least one topic.
- **A topic is a numbered list item** with exactly one link to a theory file, such as `1. [Remotes](../theory/collaboration/remotes.md)`. The link has no `#` part. Text around the link is allowed.
- **A topic appears once in a path.** A path holds at least one topic.
- **Everything else is free text**: paragraphs, bulleted lists, and lines inside fenced code blocks. The file needs its one H1.

A path with a problem does not appear in the application until you fix it.

### Messages of a study path

| Message of the check                                                                                                 | What it means                                                             | How to fix                                                                                            |
| -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `frontmatter missing`                                                                                                | The file does not start with a `---` block.                               | Add the block with `id`, `title`, and `description`.                                                  |
| `frontmatter: Flow sequence in block collection must be sufficiently indented and end with a ] at line 2, column 1:` | The YAML parser cannot read the block. The text comes from the parser.    | Correct the YAML at the line and column of the message.                                               |
| `frontmatter: id must be "fast", the file name`                                                                      | `id` differs from the file name.                                          | Set `id` to the file name without `.md`.                                                              |
| `the file name "Fast" must be lower case letters, digits, and single hyphens`                                        | The file name has capitals, underscores, or spaces, and `id` repeats it.  | Rename the file, here to `fast.md`, and set `id` to the new name.                                     |
| `frontmatter: description missing`                                                                                   | `title` or `description` is absent or empty.                              | Add the key.                                                                                          |
| `list item before the first stage heading`                                                                           | A numbered item comes before the first `## ` heading.                     | Add a stage heading above it.                                                                         |
| `an item must hold exactly one link to a theory file`                                                                | A numbered item has no link, or several.                                  | Keep one link in every item. Write other lists with `- `.                                             |
| `link to ../exam/outline.md is not a theory file`                                                                    | The link does not lead to a theory file that the check could read.        | Link to `../theory/<category>/<name>.md`. If the path is right, fix the problems of that theory file. |
| `topic basics/three-areas is already on this path, line 12`                                                          | The same theory file is listed twice. The line is that of its first item. | Remove one of the two items.                                                                          |
| `stage "Empty stage" has no topic`                                                                                   | A `## ` heading has no numbered item below it.                            | Add a topic, or remove the heading, or make it a level-3 heading.                                     |
| `no topic found`                                                                                                     | The file has no topic at all.                                             | Add a stage with at least one topic.                                                                  |

## Generated files

The toolkit writes these files from your content. `just content-build` writes all of them. Do not edit them by hand: the next run overwrites your change.

| File                                                                                | Built from                                             |
| ----------------------------------------------------------------------------------- | ------------------------------------------------------ |
| `content/cheatsheets/facts-and-numbers.md`                                          | The `Facts and numbers` sections of the theory files   |
| `content/cheatsheets/exam-traps.md`                                                 | The `Exam traps and tips` sections                     |
| `content/cheatsheets/comparisons.md`                                                | The `Compared with` sections                           |
| `content/theory/README.md`, between `<!-- index:start -->` and `<!-- index:end -->` | The frontmatter of the theory files                    |
| `content/paths/outline.md`                                                          | The outline and the `outline` keys of the theory files |
| `content/questions/coverage.md`                                                     | The question banks and the outline                     |

`just check-content` does not write these files. It compares them with what the content gives now, and reports each one that differs:

```console
content/cheatsheets/exam-traps.md: out of date, run just content-build
```

So run `just content-build` after you change a theory file or a question, as in [the author loop](#the-author-loop). In a kit without a theory file, nothing is reported for files that were never built.

`just content-build` writes the files in the order of the table, and it leaves a file alone when its text would not change. It prints two lines. The first says how many files changed. The second says whether the coverage report changed, and how many last-level items have no question.

The cheatsheets, the outline path, and the coverage report hold a comment that starts with `<!-- Generated by just content-build`. Their text names `just content-build` as the command to run. The rules of every Markdown file apply to the generated files too.

### Cheatsheets

Each cheatsheet copies one section from every theory file that has text in it, grouped by category. To change a cheatsheet, edit the section in the theory file, then run `just content-build`.

### Theory index

In `content/theory/README.md`, the toolkit owns only the tables between the two marker comments. The text before `<!-- index:start -->` and after `<!-- index:end -->` is yours.

The index has one table for each category, with one row for each theory file. This is the first table of the sample:

```markdown
| Topic                                    | Subjects                                            | Priority | Skills              |
| ---------------------------------------- | --------------------------------------------------- | -------- | ------------------- |
| [Commits and history](basics/commits.md) | git commit, git log, git show, git diff             | high     | 1.2.1, 1.2.2, 1.2.3 |
| [The three areas](basics/three-areas.md) | git status, git add, git restore, git rm, gitignore | high     | 1.1.1, 1.1.2, 1.1.3 |
```

| Column          | Comes from                                                                                     |
| --------------- | ---------------------------------------------------------------------------------------------- |
| `Topic`         | The `title` key, as a link to the file                                                         |
| `Subjects`      | The `subjects` key                                                                             |
| `Priority`      | The `priority` key                                                                             |
| `Exam versions` | The `exam_versions` key. The column exists only when the certification file lists versions     |
| `Skills`        | The `outline` key, or `none`. The heading is the plural name of the last level of your outline |

The file needs both markers. `just init` creates the file with them.

### Outline path

`content/paths/outline.md` is the study path in the order of the outline. It has one stage for each first-level item that a theory file covers, and it lists every theory file once, at the first of the last-level items that the file covers. A theory file that covers no item of the outline goes to a last stage, `Other topics`.

The toolkit writes this file only while the file is its own. If `content/paths/outline.md` exists and does not hold the text `<!-- Generated by `, the toolkit treats it as written by you and leaves it alone. To get the generated path back, delete the file and run `just content-build`.

To study in another order and keep the generated path, write a second file in `content/paths/`.

### Coverage report

`content/questions/coverage.md` shows how the banks cover the outline:

- The questions of each first-level item, with its weight, and the questions outside the outline.
- The questions of each tile, when the tiles are not the last level.
- The question IDs of each last-level item.
- The last-level items without a question, under a heading such as `Skills without a question`.
- The questions of each status.

A last-level item without a question is not a problem. This list is where you find such items.

`just content-build` writes the report only when the banks have no problem. The other generated files are written first, and they do not need the banks.

### Messages of the generators

| Message of the command                                                        | What it means                                                                                          | How to fix                                                                       |
| ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------- |
| `content/theory/README.md: index markers not found, index skipped`            | `content/theory/README.md` lacks one of the two marker comments. The index is not rebuilt.             | Add `<!-- index:start -->` and `<!-- index:end -->` where the tables belong.     |
| `Cannot read content/theory/README.md`                                        | The file does not exist. The message goes on with the reason. The command stops and writes no file.    | Run `just init`, which creates it.                                               |
| `3 problems found in the question banks. Run the questions check for details` | The banks have problems, so the coverage report is not written. The other generated files are written. | Run `just check-content`, fix the problems, then run `just content-build` again. |

For a problem that is not a message of the check, see [troubleshooting.md](troubleshooting.md).
