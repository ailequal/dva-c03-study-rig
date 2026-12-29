# The certification file

`content/certification.yaml` describes the exam of a kit. The toolkit and the application read every exam value from it: the names, the levels of the outline, the exam simulation, the question banks, the theory categories, and the exercises.

`just init` creates the file with placeholder values. This page explains every key. To build a kit step by step, read [Create a certification](create-a-certification.md).

## A complete file

This is the file of the sample certification, in `examples/sample/content/certification.yaml`, without its comments:

```yaml
id: git-essentials
name: Git Essentials (sample exam)
code: GIT-SAMPLE
vendor: study-rig sample content
content_version: 0.1.0

outline:
  levels: [Domain, Task, Skill]

exam:
  questions: 20
  minutes: 30
  pass_percent: 70

banks:
  - { prefix: Q, file: questions.md, title: Sample bank }

theory:
  categories:
    - { id: basics, title: Basics }
    - { id: branching, title: Branching and merging }
    - { id: collaboration, title: Collaboration and recovery }
  primary_source: the Git documentation

exercises:
  quick_pick_title: Which command?
```

### YAML in five lines

The file is YAML, a plain text format:

- `key: value` sets a value. The space after the colon is needed.
- A key with other keys below it, indented by two spaces, is a group. Indent with spaces, never with tabs.
- A line that starts with `- ` is an entry of a list. `[a, b]` is a list on one line.
- `{ id: basics, title: Basics }` is a group on one line.
- A line that starts with `#` is a comment. Put a value in quotes when it holds a colon or starts with a special character: `title: "Security: the basics"`.

## How the file is checked

`just check-content` reads the file first. A problem in it stops the check, with `ERROR` and the list of problems, each with the name of the file:

```console
ERROR
  content/certification.yaml: unknown key 'outline.tile_levl': check its spelling, or remove it
  content/certification.yaml: exam.pass_percent must be from 1 to 100
```

[Messages of the certification file](#messages-of-the-certification-file) explains each message.

A key that the toolkit does not know is a problem, so a typing error in the name of a key is never ignored.

The application reads the same file when it starts. With a problem in the file, every page shows the list of problems in place of your content. Without the file, it shows a welcome page.

## Keys at the top

| Key               | Required | Default     | Meaning                                                                                            |
| ----------------- | -------- | ----------- | -------------------------------------------------------------------------------------------------- |
| `id`              | Yes      |             | A short name of the exam: lower case letters, digits, and single hyphens, such as `git-essentials` |
| `name`            | Yes      |             | The full name of the exam. The home page shows it                                                  |
| `code`            | No       | None        | The code of the exam, such as `GIT-SAMPLE`. The home page shows it                                 |
| `vendor`          | No       | None        | The organization that offers the exam. It is for the record: the application does not show it      |
| `app_title`       | No       | `study-rig` | The title in the header of the application and in the browser tab                                  |
| `content_version` | No       | None        | The version of your content, such as `0.1.0`. The footer of the home page shows it                 |
| `draft`           | No       | `false`     | `true` while you write the content. See [Draft](#draft)                                            |
| `outline`         | Yes      |             | See [outline](#outline)                                                                            |
| `exam`            | Yes      |             | See [exam](#exam)                                                                                  |
| `banks`           | Yes      |             | See [banks](#banks)                                                                                |
| `theory`          | Yes      |             | See [theory](#theory)                                                                              |
| `exercises`       | No       | All on      | See [exercises](#exercises)                                                                        |
| `checks`          | No       |             | See [checks](#checks)                                                                              |

### Draft

A kit that is being written has gaps: outline items without a theory file, and a question bank without questions. With `draft: true`, the checks report these gaps as a reminder and still pass:

```console
1 theory file, 1 study path, 3 Objectives, 0 problems
Draft: 1 Objective of 3 without a theory file yet (2.1). Set draft to false in content/certification.yaml when the content is complete.
```

With `draft: false`, or without the key, each gap is a problem and the check fails. `just init` sets `draft: true` in the file it creates. Set it to `false` when the content is complete, so that a later change cannot leave a gap unnoticed.

Format errors are problems in both cases.

## outline

The names of the levels of the exam outline. The outline itself is in `content/exam/outline.md`.

| Key          | Required | Default                         | Meaning                                                              |
| ------------ | -------- | ------------------------------- | -------------------------------------------------------------------- |
| `levels`     | Yes      |                                 | One to four names, the first level first                             |
| `tile_level` | No       | The level before the last, or 1 | The level whose items are the tiles of the home page, counted from 1 |

A level is a name, or a name with its plural:

```yaml
outline:
  levels:
    - Domain
    - { label: Knowledge area, plural: Knowledge areas }
    - { label: Competency, plural: Competencies }
```

- Without `plural`, the plural is the name with an `s`.
- A name holds letters and spaces only, and no two levels have the same name.
- The names appear in the application, in the reports, and in the messages of the checks.
- The headings of `content/exam/outline.md` must use the same names.

The application gives three of the levels a role:

| Role                | Level           | What the application does with it                          |
| ------------------- | --------------- | ---------------------------------------------------------- |
| Weighted part       | The first level | It carries the weights of the exam, and the stats per part |
| Tile                | `tile_level`    | One tile of the home page, with its mastery                |
| Item with questions | The last level  | Questions, exercises, and theory files name these items    |

With one level, the same items have all three roles. [Create a certification](create-a-certification.md#choose-the-shape-of-the-outline) shows an outline of each depth.

## exam

The exam simulation of the application.

| Key            | Required | Default         | Meaning                                                  |
| -------------- | -------- | --------------- | -------------------------------------------------------- |
| `questions`    | Yes      |                 | The number of questions of the exam, at least 1          |
| `minutes`      | Yes      |                 | The time of the exam in minutes, at least 1              |
| `pass_percent` | Yes      |                 | The share of right answers that passes, from 1 to 100    |
| `simulation`   | No       | `true`          | `false` removes the exam simulation from the application |
| `distribution` | No       | Split by weight | The number of questions per item of the first level      |

Without `distribution`, the simulation splits its questions over the items of the first level by their weights in the outline. Each item gets the whole part of its share, and the questions left go to the largest fractions. With 20 questions and weights of 40%, 35%, and 25%, the split is 8, 7, and 5.

Set `distribution` when the real exam publishes exact numbers:

```yaml
exam:
  questions: 20
  minutes: 30
  pass_percent: 70
  distribution: { "1": 9, "2": 6, "3": 5 }
```

The keys are the IDs of the first-level items, in quotes. The numbers must add up to `questions`.

Some exams report a scaled score and do not publish the share of right answers that passes. The application counts right answers only. Set `pass_percent` to the closest share that the owner of the exam publishes, or to your own target, and say so in `content/exam/README.md`.

Some exams adapt their length to the candidate. The simulation has a fixed size: set `questions` and `minutes` to typical values, and say so on the same page.

When the banks hold fewer questions than the exam needs, the simulation still starts. It is shorter, and it says so.

## banks

The question banks: one Markdown file per bank in `content/questions/`.

```yaml
banks:
  - { prefix: Q, file: questions.md, title: Practice questions }
  - { prefix: X, file: extra.md, title: Extra questions, required: false }
```

| Key        | Required | Default | Meaning                                                                                         |
| ---------- | -------- | ------- | ----------------------------------------------------------------------------------------------- |
| `prefix`   | Yes      |         | The start of the question IDs of the bank: `Q` gives `Q-001`, `Q-002`, and so on                |
| `file`     | Yes      |         | The name of the file in `content/questions/`: lower case, with `.md`, without a folder          |
| `title`    | Yes      |         | The name of the bank in the application and in the reports                                      |
| `required` | No       | `true`  | `false` for a bank whose file may be absent. The tools and the application then work without it |

- A prefix is one to eight capital letters or digits, and starts with a letter.
- `ORD`, `BUG`, `MAT`, and `QP` are taken: the exercise files use them.
- No two banks share a prefix or a file.
- At least one bank is required.

One bank is enough for most kits. A second bank keeps a set of questions apart, such as the questions of another author. The application calls a bank a "question set". With several banks, the learner practices all sets or one, by a choice on the quiz page and a setting.

The exam simulation draws from every bank. A question with `Status: legacy` stays out of it. [Content formats](content-formats.md) describes the statuses.

`just new-bank` adds a bank to this list and creates its file. See [Commands](commands.md).

## theory

The theory files: one Markdown file per topic in `content/theory/<category>/`.

| Key              | Required | Default                    | Meaning                                                                  |
| ---------------- | -------- | -------------------------- | ------------------------------------------------------------------------ |
| `categories`     | Yes      |                            | The folders of `content/theory/`, in reading order. At least one         |
| `sections`       | No       | `[Core concepts, Details]` | The sections of a theory file that come before the fixed ones            |
| `versions`       | No       | None                       | The versions of the exam that a theory file may apply to                 |
| `recheck_days`   | No       | `90`                       | The days after which a theory file is due for a new check, from 7 to 365 |
| `primary_source` | No       | `the primary source`       | What the facts are checked against, as it reads in a sentence            |

A category is a folder name and a title:

```yaml
theory:
  categories:
    - { id: basics, title: Basics }
    - { id: branching, title: Branching and merging }
```

The `id` is in lower case letters, digits, and single hyphens. The theory index, the cheatsheets, and the application list the categories in the order of this file.

### sections

Every theory file has the same level-2 sections, in the same order. The first ones are yours. Four fixed sections follow, because the toolkit builds flashcards and cheatsheets from them:

1. The sections of `theory.sections`. Without the key: `Core concepts`, then `Details`.
2. `Facts and numbers`
3. `Exam traps and tips`
4. `Compared with`, which a file may leave out
5. `References`

```yaml
theory:
  sections: [Rules, Procedure, Examples]
```

Do not list a fixed section: the check reports it. [Content formats](content-formats.md) describes each section.

What your own sections hold is yours to decide. They give no flashcards, so their form is free: lists, sub-headings, tables, examples. Keep the same idea for a section in every file, so that a learner knows where to look.

`just new-topic` creates a theory file with the sections of this key. After a change to the key, edit the headings of the theory files that exist by hand: the check names each file whose sections differ.

The names of the four fixed sections stay in English, also in a kit in another language, because the toolkit looks for them.

### versions

Leave this key out unless your kit covers two versions of an exam. With it, every theory file needs the key `exam_versions` in its frontmatter, with one or more of these values, and the theory index shows them:

```yaml
theory:
  versions: [V1, V2]
```

### recheck_days and primary_source

Each theory file carries the day of its last check in `last_verified`. After `recheck_days`, `just recheck` lists the file as due, and the application says so on the page of the topic. A file can set its own `recheck_days` in its frontmatter.

`primary_source` completes the sentence "Checked against ... on ...", so write it as it reads there: `the Git documentation`, `the SI Brochure of the BIPM`. It is a name, not an address. Put the address in `content/SOURCES.md`.

## exercises

The four kinds of exercises. Each kind has one file in `content/exercises/`, and each file is optional.

| Key                | Default      | Meaning                                              |
| ------------------ | ------------ | ---------------------------------------------------- |
| `ordering`         | `true`       | Ordering puzzles, in `ordering.md`                   |
| `find_the_bug`     | `true`       | Find the bug, in `find-the-bug.md`                   |
| `matching`         | `true`       | Matching pairs, in `matching.md`                     |
| `quick_pick`       | `true`       | The timed quick pick rounds, in `quick-pick.md`      |
| `quick_pick_title` | `Quick pick` | The name of the quick pick rounds in the application |

The application shows a kind of exercise only when it is on and its file has items. So there is nothing to turn off for a kind you do not write.

Set a kind to `false` to hide it although its file exists. The checks then skip that file too.

Find the bug shows a snippet with one wrong line. It fits code, configuration, and any other text with lines, such as a formula sheet or a checklist.

## checks

| Key             | Default | Meaning                                                                           |
| --------------- | ------- | --------------------------------------------------------------------------------- |
| `forbid_dashes` | `true`  | The check refuses the em dash and the en dash in the prose of every Markdown file |
| `link_rewrites` | None    | Other addresses for `just check-links` to fetch                                   |

Set `forbid_dashes: false` when your content needs these characters, for example in a language that uses them.

`just check-links` fetches every reference address of the questions and the exercises, and reports the ones that do not answer. Some sites answer with a page for every address, also for one that does not exist. If such a site has another address that fails properly, name it here:

```yaml
checks:
  link_rewrites:
    - { from: "^https://docs\\.example\\.com/(.*)$", to: "https://raw.example.com/$1.md" }
```

`from` is a regular expression, and `to` is the replacement, which may use `$1` and so on. The first entry that matches an address is used. The content keeps the original address.

## Messages of the certification file

Each message is printed after `content/certification.yaml:`.

| Message                                                                                        | What it means                                                                                 | How to fix                                                                     |
| ---------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `not valid YAML: ...`                                                                          | The file cannot be read as YAML. The rest of the message names the place.                     | Check the indentation, the colons, and the quotes near that place.             |
| `the file is not a mapping of keys to values`                                                  | The file is empty, or holds a list or one value.                                              | Start again from the file that `just init` creates.                            |
| A message that names a key and what was expected, such as `Missing key at ["exam"]["minutes"]` | A required key is absent, or a value has the wrong type, such as text where a number belongs. | Add the key, or correct the value. The tables above give the type of each key. |
| `unknown key 'outline.tile_levl': check its spelling, or remove it`                            | The toolkit knows no key of that name at that place.                                          | Correct the spelling, or remove the key.                                       |
| `id 'My Exam' must be lower case letters, digits, and single hyphens`                          | `id` has capitals, spaces, or other characters.                                               | Write it like `my-exam`.                                                       |
| `name is empty`                                                                                | `name` has no text.                                                                           | Give the name of the exam.                                                     |
| `outline.levels has 5 levels, expected 1 to 4`                                                 | The list has no name, or more than four.                                                      | Name one to four levels.                                                       |
| `outline level 'Level 2' must be letters and spaces`                                           | A name or a plural holds a digit or another character.                                        | Use letters and spaces only.                                                   |
| `outline level 'Task' is named twice`                                                          | Two levels share a name.                                                                      | Give every level its own name.                                                 |
| `outline.tile_level is 4, expected 1 to 3`                                                     | `tile_level` is not the number of a level.                                                    | Use a number from 1 to the number of levels.                                   |
| `exam.questions must be at least 1`                                                            | `exam.questions` is 0 or less. The same message exists for `exam.minutes`.                    | Give a positive number.                                                        |
| `exam.pass_percent must be from 1 to 100`                                                      | The pass mark is not a share in percent.                                                      | Give a number from 1 to 100.                                                   |
| `banks needs at least one question bank`                                                       | The list of banks is empty.                                                                   | Add a bank.                                                                    |
| `bank prefix 'q' must be 1 to 8 capital letters or digits, starting with a letter`             | The prefix has another form.                                                                  | Write it like `Q` or `EXTRA1`.                                                 |
| `bank prefix 'QP' is used by an exercise file`                                                 | The prefix is `ORD`, `BUG`, `MAT`, or `QP`.                                                   | Choose another prefix.                                                         |
| `bank file 'Questions.md' must be a Markdown file name in lower case, without a folder`        | The file name has capitals, a folder, or no `.md`.                                            | Write it like `questions.md`.                                                  |
| `bank Q has an empty title`                                                                    | The title of a bank has no text.                                                              | Give a title.                                                                  |
| `bank prefix 'Q' is used twice`, `bank file 'questions.md' is used twice`                      | Two banks share a prefix or a file.                                                           | Give every bank its own prefix and file.                                       |
| `at least one bank must be required`                                                           | Every bank has `required: false`.                                                             | Remove `required: false` from one bank.                                        |
| `theory.categories needs at least one category`                                                | The list of categories is empty.                                                              | Add a category.                                                                |
| `category id 'My Notes' must be lower case letters, digits, and single hyphens`                | The `id` of a category has another form.                                                      | Write it like `my-notes`.                                                      |
| `category basics has an empty title`, `category 'basics' is listed twice`                      | A category has no title, or appears twice.                                                    | Give a title, or remove the second entry.                                      |
| `theory section ' Rules' is empty or has spaces around it`                                     | A name in `theory.sections` is empty or starts or ends with a space.                          | Correct the name.                                                              |
| `theory section 'References' is added to every file already, leave it out`                     | `theory.sections` lists a fixed section.                                                      | Remove it from the list.                                                       |
| `theory section 'Rules' is listed twice`, `theory version 'V1' is listed twice`                | An entry appears twice.                                                                       | Remove the second entry.                                                       |
| `theory.recheck_days must be from 7 to 365`                                                    | The number of days is outside that range.                                                     | Give a number from 7 to 365.                                                   |
| `checks.link_rewrites: '(' is not a regular expression`                                        | The `from` of a rewrite cannot be read as a regular expression.                               | Correct the expression.                                                        |

Two messages about this file are printed after `content/exam/outline.md:`, because they compare the file with the outline:

| Message                                                           | What it means                                                          | How to fix                                 |
| ----------------------------------------------------------------- | ---------------------------------------------------------------------- | ------------------------------------------ |
| `exam.distribution names 4, which is not a Domain of the outline` | A key of `exam.distribution` is not the ID of a first-level item.      | Use the IDs of the first level, in quotes. |
| `exam.distribution adds up to 18 questions, exam.questions is 20` | The numbers of the distribution do not add up to the size of the exam. | Correct the numbers, or `exam.questions`.  |

## After a change

Run the routine, as after every change to the content:

```bash
just format
just content-build
just check-content
just up
```

- `just content-build` matters here, because the generated files use the categories, the sections, the versions, and the levels.
- `just check-content` reads the file again and checks the content against it.
- `just up` starts the application with the new values. It reads the content when its image is built.

After a new bank in the list, `just init` creates its file. It changes no file that exists.

Changing `id` has no effect on your progress. Changing the `prefix` of a bank changes the IDs of its questions, so the application sees them as new questions. [The study model](study-model.md) explains what progress is tied to.
