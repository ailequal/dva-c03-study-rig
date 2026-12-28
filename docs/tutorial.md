# Tutorial: Your first kit

In this tutorial you build a small kit from the empty template: an exam, an outline, one theory file, two questions, and the application running with them. It takes about twenty minutes, plus the time of the first build.

The exam of the tutorial is made up: "SI Units Basics", about the units of the metric system. It is small on purpose, and its facts are quick to check. When you know the steps, [Create a certification](create-a-certification.md) explains every choice for a real exam.

## Before you start

You need three tools on your computer:

- [Docker](https://docs.docker.com/get-started/get-docker/), running. Docker Desktop is the usual way on macOS.
- [`just`](https://just.systems/man/en/packages.html), version 1.55 or later. `just --version` prints it.
- [Git](https://git-scm.com/downloads).

Every command of the kit runs in a container, so you need nothing else. The first build downloads and stores several GB.

You type the commands in a terminal: the Terminal application on macOS, or any terminal on Linux.

**If a port is taken.** The application uses port 3000 and the demo port 3001. If another program uses one of them, the command fails with a message that ends in `port is already allocated` or `address already in use`. Choose another port for that command, and use it in the address: `WEB_PORT=3002 just up`, or `DEMO_PORT=3003 just demo`.

## Step 1: Get your copy of the template

Clone the `study-rig` repository into a folder named after the exam, and enter that folder:

```bash
git clone <address of the study-rig repository> si-units-study-rig
cd si-units-study-rig
```

The address is on the page of the repository on GitHub, under the button **Code**.

Run every command of this tutorial in that folder.

For a real kit you would first make your own repository from the template, with the button **Use this template** on GitHub, and clone that one. For this tutorial, a plain clone is enough.

## Step 2: Try the sample

The template ships a sample certification about Git. Start the application with it:

```bash
just demo
```

The first run builds an image, which takes a few minutes. Then it prints:

```console
The demo runs on http://localhost:3001 with the sample certification. Stop it with 'just down'.
```

Open <http://localhost:3001>. You see the home page of a kit with content: a "Study now" button, a menu with Quiz, Cards, and more, and a grid of boxes, one for each part of the sample exam. These boxes are the tiles: each one shows how much of that part you have learned. Click around: the demo keeps its progress in memory, and it is gone when the demo stops.

Stop the demo:

```bash
just down
```

## Step 3: Create the starting files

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
Next:
  1. Describe your exam in content/certification.yaml.
  2. Write its outline in content/exam/outline.md.
  3. Add a theory file with 'just new-topic <category>/<name>'. It goes to content/theory/.
  4. Write questions in content/questions/questions.md.
  5. Run 'just format', 'just content-build', and 'just check-content', then 'just up'.
```

The folder `content/` now holds a kit with placeholder values. The next steps replace them.

## Step 4: Describe the exam

Open `content/certification.yaml` in an editor and replace its content with this:

```yaml
# The certification of this kit. The toolkit and the application read every
# exam value from this file. docs/certification-file.md explains each key.

id: si-units
name: SI Units Basics (tutorial exam)
app_title: SI units study
content_version: 0.1.0

# True while you write the content. Set it to false when the content is complete.
draft: true

outline:
  levels: [Domain, Objective]

exam:
  questions: 10
  minutes: 15
  pass_percent: 70

banks:
  - { prefix: Q, file: questions.md, title: Practice questions }

theory:
  categories:
    - { id: units, title: Units and prefixes }
  primary_source: the SI Brochure of the BIPM
```

What the file says:

- `id` is a short name of the exam, for the record.
- The exam is called "SI Units Basics (tutorial exam)", and the application shows "SI units study" in its header.
- `content_version` is the version of your content. You raise it when you publish a change.
- The outline has two levels, called Domain and Objective.
- The exam has 10 questions in 15 minutes, and 70% of right answers passes.
- There is one question bank, `content/questions/questions.md`. Its question IDs start with `Q`.
- There is one category of theory files, in the folder `content/theory/units/`.
- `primary_source` names what you check the facts against. The application shows it on every theory page: "Checked against the SI Brochure of the BIPM on ...".

## Step 5: Write the outline

Open `content/exam/outline.md` and replace its content with this:

```markdown
# Exam outline

What the SI Units Basics exam tests. It is a made-up exam for the tutorial of this kit.

## Domain 1: Base units (60%)

- **1.1** Name the seven base units and the quantity each one measures.
- **1.2** Write the symbol of each base unit.

## Domain 2: Prefixes (40%)

- **2.1** Convert a value between a unit and its multiples with the SI prefixes.
```

The toolkit reads two kinds of lines here:

- A heading with the name of the level, a number, a colon, a title, and a weight is a domain. The weight is the share of the exam in brackets, such as `(60%)`. The weights of all domains add up to 100.
- A list item that starts with a number in bold is an objective. Its number starts with the number of its domain.

Check what you have so far:

```bash
just check-content
```

```console
0 theory files, 0 study paths, 3 Objectives, 0 problems
Draft: 3 Objectives of 3 without a theory file yet (1.1, 1.2, 2.1). Set draft to false in content/certification.yaml when the content is complete.
0 questions in 1 bank, 0 ordering puzzles, 0 find-the-bug snippets, 0 quick pick items, 0 matching sets, 0 problems
```

The check found the three objectives and no problems. The line that starts with "Draft" is a reminder of what is still to write, not an error.

The check also counts things you do not have yet. A study path is a reading order of theory files: step 8 creates one. Ordering puzzles, find-the-bug snippets, quick pick items, and matching sets are the four kinds of exercises, which are optional.

## Step 6: Write a theory file

Create a theory file in the category `units`:

```bash
just new-topic units/base-units "The seven base units"
```

```console
created content/theory/units/base-units.md
Next:
  1. Write the sections of the file. The comments in it help with the sections every file has.
  2. List the IDs of the outline items it covers in its 'outline' key. They are in content/exam/outline.md.
  3. Run 'just format', 'just content-build', and 'just check-content'.
```

Open `content/theory/units/base-units.md`. It holds the sections of every theory file, each with a comment that says what to write. Replace the content of the file with the block below, with one change: in the line `last_verified`, write the date of today.

```markdown
---
title: The seven base units
category: units
subjects: [second, metre, kilogram, ampere, kelvin, mole, candela]
outline: ["1.1", "1.2"]
priority: high
last_verified: 2026-12-28
---

# The seven base units

The International System of Units (SI) builds every unit from seven base units. Each base unit measures one base quantity and has one symbol.

## Core concepts

- **Base quantity.** One of the seven quantities that the SI takes as its starting point, such as length or time.
- **Base unit.** The unit of a base quantity, such as the metre for length.
- **Symbol.** The short form of a unit, such as `m`. A symbol is not an abbreviation: it takes no period and no plural.

## Details

Since 20 May 2019, every base unit is defined by a fixed value of a constant of nature. No base unit depends on an object any more.

The symbol of a unit named after a person starts with a capital letter, such as `A` for the ampere and `K` for the kelvin. The name of the unit itself is written in lower case.

## Facts and numbers

| Item                             | Value          | Notes                            |
| -------------------------------- | -------------- | -------------------------------- |
| Number of base units             | 7              |                                  |
| Base unit of time                | second, `s`    |                                  |
| Base unit of length              | metre, `m`     |                                  |
| Base unit of mass                | kilogram, `kg` | The only base unit with a prefix |
| Base unit of electric current    | ampere, `A`    |                                  |
| Base unit of temperature         | kelvin, `K`    | Written without a degree sign    |
| Base unit of amount of substance | mole, `mol`    |                                  |
| Base unit of luminous intensity  | candela, `cd`  |                                  |

## Exam traps and tips

- **The base unit of mass.** It is the kilogram, not the gram, although the name carries the prefix kilo.
- **A temperature in kelvin.** Write `300 K`, without a degree sign and without the word "degrees".
- **A plural of a symbol.** There is none: `5 kg`, never `5 kgs`.

## References

- [SI base units](https://www.bipm.org/en/measurement-units/si-base-units)
- [The SI Brochure](https://www.bipm.org/en/publications/si-brochure)
```

What matters in this file:

- **The block between the `---` lines** is the frontmatter:
  - `outline` lists the objectives that the file covers.
  - `last_verified` is the day you checked its facts. The check accepts the date of today in any time zone, and refuses a later date.
  - `subjects` lists what the file is about. The theory index shows it.
  - `priority` is `high`, `medium`, or `low`. The application introduces the flashcards of `high` files first.
- **"Facts and numbers"** is a table. Each row becomes a flashcard: the item is the question, the value is the answer.
- **"Exam traps and tips"** is a list. Each item becomes a flashcard: the bold text is the question, the rest is the answer.
- **"References"** lists the pages the facts come from.

The template of the file also has a section "Compared with". It is optional, and this file leaves it out.

## Step 7: Write two questions

Open `content/questions/questions.md`. Keep what is there, and add this at the end, after an empty line:

```markdown
## Q-001

Which unit is the base unit of mass in the SI?

- A. The gram
- B. The kilogram
- C. The newton
- D. The pound

<details>
<summary>Answer</summary>

- **Answer:** B
- **Explanation:** B is correct because the kilogram is the base unit of mass, although its name carries a prefix. A is wrong because the gram is a thousandth of the base unit. C is wrong because the newton is a unit of force. D is wrong because the pound is not an SI unit.
- **Outline:** 1.1
- **Topic:** [The seven base units](../theory/units/base-units.md)
- **Reference:** [SI base units](https://www.bipm.org/en/measurement-units/si-base-units)

</details>

## Q-002

Which of these are base units of the SI? (Select TWO.)

- A. The candela
- B. The litre
- C. The mole
- D. The degree Celsius

<details>
<summary>Answer</summary>

- **Answer:** A, C
- **Explanation:** A and C are correct because the candela and the mole are two of the seven base units. B is wrong because the litre is not a base unit: it is a name for a cubic decimetre. D is wrong because the base unit of temperature is the kelvin.
- **Outline:** 1.1
- **Topic:** [The seven base units](../theory/units/base-units.md)
- **Reference:** [SI base units](https://www.bipm.org/en/measurement-units/si-base-units)

</details>
```

A question has its ID as a heading, the question, the options, and an answer block that stays closed until the reader opens it. In the answer block:

- `Answer` is the letter of the right option, or several letters for a question that says "(Select TWO.)".
- `Explanation` says why each option is right or wrong.
- `Outline` is the objective the question belongs to.
- `Topic` links to the theory file that explains the answer.
- `Reference` links to the page of the source.

## Step 8: Build and check

The routine after every change to the content has four commands. This step runs the first three, in this order, and step 9 runs the fourth, `just up`:

```bash
just format
just content-build
just check-content
```

`just format` lines up the tables and fixes the spacing of the files. It prints one line with the number of files it read.

`just content-build` writes the files that are generated from your content:

```console
1 theory file processed, 5 files changed
content/questions/coverage.md written, 2 Objectives without a question
```

Look at what appeared or changed in `content/`:

| File                               | Content                                                    |
| ---------------------------------- | ---------------------------------------------------------- |
| `theory/README.md`                 | A table of the theory files, between two markers           |
| `cheatsheets/facts-and-numbers.md` | The "Facts and numbers" tables of every theory file        |
| `cheatsheets/exam-traps.md`        | The "Exam traps and tips" lists of every theory file       |
| `cheatsheets/comparisons.md`       | The "Compared with" tables of every theory file            |
| `paths/outline.md`                 | A study path: the theory files in the order of the outline |
| `questions/coverage.md`            | How the questions cover the outline                        |

Never edit these files by hand: the next build replaces them.

`just check-content` checks everything:

```console
1 theory file, 1 study path, 3 Objectives, 0 problems
Draft: 1 Objective of 3 without a theory file yet (2.1). Set draft to false in content/certification.yaml when the content is complete.
2 questions in 1 bank, 0 ordering puzzles, 0 find-the-bug snippets, 0 quick pick items, 0 matching sets, 0 problems
```

Zero problems. Objective 2.1 has no theory file yet, which a draft allows.

### See the check catch a mistake

In `content/questions/questions.md`, change the answer of Q-001 from `B` to `E`, and run `just check-content` again:

```console
1 theory file, 1 study path, 3 Objectives, 0 problems
Draft: 1 Objective of 3 without a theory file yet (2.1). Set draft to false in content/certification.yaml when the content is complete.
content/questions/questions.md:7 Q-001: answer E names a letter that is not an option
2 questions in 1 bank, 0 ordering puzzles, 0 find-the-bug snippets, 0 quick pick items, 0 matching sets, 1 problem

ERROR
  1 problem found in the content
```

The third line is the problem: it names the file, the line of the question, and the question. After this output, `just` adds one line of its own, which only says that the recipe `check-content` failed.

Change the answer back to `B`.

## Step 9: Start the application

```bash
just up
```

It builds the application with your content and starts it. The first build takes a few minutes. The application is ready when the output ends with a line like this one:

```console
 Container si-units-study-rig-web-1 Healthy
```

The command prints no address. Open <http://localhost:3000>.

You see your kit:

- The header says "SI units study".
- The home page says "SI Units Basics (tutorial exam)" and shows two tiles: "1 Base units (60%)" and "2 Prefixes (40%)", both "Not started".
- The "Today" card counts 11 new cards. They are the 8 rows of the facts table and the 3 traps of your theory file.

Try three things:

1. Press **Study now**. The application shows 5 of your flashcards and your two questions. It introduces a few new cards per session, so that the first days are not a flood.
2. Open **Paths & recaps**. The page lists the study path "Outline order". Choose **Open the path**: it lists your theory file. Open it to read it as a page.
3. Open **Quiz** and start a quiz. After each answer you see your explanation.

Your progress is stored in `data/progress.sqlite`. Git ignores that folder, so progress is never committed.

Stop the application when you are done:

```bash
just down
```

`just up` starts it again, with your progress.

## Step 10: Save your work

Commit the content:

```bash
git add content
git commit -m "Add the first topic and questions"
```

## What you built

```text
content/
  certification.yaml          The exam: name, outline levels, exam numbers, banks, categories
  exam/outline.md             The outline: 2 domains, 3 objectives
  theory/units/base-units.md  One theory file, with 11 flashcards in it
  questions/questions.md      One bank with 2 questions
  theory/README.md, cheatsheets/, paths/, questions/coverage.md   Generated
  README.md, exam/README.md, SOURCES.md, study/resources.md       Pages to fill in
```

## Next steps

- Add a theory file for objective 2.1: `just new-topic units/prefixes "SI prefixes"`.
- Write more questions. After each change to the content, run the routine: `just format`, `just content-build`, `just check-content`, and `just up`. The application reads the content when it is built.
- Add exercises: ordering puzzles, find the bug, matching pairs, and quick pick rounds. [Create a certification](create-a-certification.md#step-7-write-exercises) shows how.
- For a real exam, start again from the template and follow [Create a certification](create-a-certification.md).
- Let an assistant draft theory files and questions: see [Skills](skills.md).
- Keep your progress safe: `just db-backup`. See [Commands](commands.md).
- Something went wrong? See [Troubleshooting](troubleshooting.md).
