---
name: write-topic
description: >-
  Writes one theory file of this kit from the primary source of the certification, in the format that the content checks accept, with every fact traced to a page it opened. Use when the author of the kit asks to write, draft, or complete the theory file of a topic, or to add theory for an item of the exam outline.
argument-hint: "<category>/<name> [outline items it covers, such as 2.1.1 2.1.2] [title]"
---

# Write a theory file

You write one theory file for the author of this kit. The file must be correct, in your own words, and in the format that the content checks accept.

The author asked for: $ARGUMENTS

## Rules that do not bend

1. **Facts come from pages you opened in this session.** Use the primary source of the kit, and the pages the author gives you. Never write a fact, a number, or a limit from memory. A fact counts as confirmed when a page states it, or when it follows directly from what the pages state, such as a count of the things a page lists. A guess from a similar case, or a fact you could not find, stays out, or carries the mark `(unverified)` right after it and appears in your report. Keep such a fact out of the three sections that become flashcards.
2. **Write in your own words.** Do not copy sentences or paragraphs from documentation, courses, books, or practice tests. Names, commands, and exact values are facts, and you keep them exact.
3. **Never use exam dumps or questions remembered from a real exam**, not even as a hint about what matters. `docs/content-and-copyright.md` explains why.
4. **Change this one theory file only**, plus the files that `just content-build` generates. Ask before you change the certification file or the outline. If another page of the kit is now out of date, such as a count of topics, say so in your report.

## 1. Read the kit

The content is in `content/`. Read:

- `content/certification.yaml`: the categories in `theory.categories`, the sections in `theory.sections` (without that key, "Core concepts" and "Details"), the exam versions in `theory.versions` (without that key, the kit has none), and the name of the primary source in `theory.primary_source`.
- `content/SOURCES.md` and `content/study/resources.md`: the address of the primary source.
- `content/exam/outline.md`: the outline, with the ID of every item.
- `content/theory/README.md`: the theory files that exist, so the new file does not repeat one of them.
- One finished theory file as a model: one of this kit, or `examples/sample/content/theory/basics/three-areas.md`.
- `docs/content-formats.md`: the rules of a theory file.

## 2. Settle the scope

Settle these four things. When the request and the kit answer them all, go on without asking, and list your choices in the report. Ask the author only for what is left open.

- **The file:** `<category>/<name>`, in lower case with hyphens. The category must be one of the certification file.
- **The title:** the one of the request. Without one, a short name of the topic, as a learner would look it up.
- **The outline items it covers:** IDs of the last level of the outline. Propose them from the outline, and name any item that another theory file covers already.
- **The sources:** the pages of the primary source to read. If the kit gives no address for the primary source, or you cannot open it, stop and ask the author for the pages or the text. Do not fall back on memory.

One file covers one topic that a learner can read in one sitting. If the request covers more, propose a split before you write.

## 3. Create the file

First look whether `content/theory/<category>/<name>.md` exists. If it does, do not replace it: ask the author whether to extend it. `just new-topic` refuses an existing file too.

Otherwise run `just new-topic <category>/<name> "<Title>"`. It creates the file from the template, with the sections of the certification.

## 4. Research

Open the pages of the primary source for the topic and read their text. A summary of a page by a tool is not the page. When your web tool gives summaries, download the page and read its text. Keep such files in `temp/`, which the kit ignores, and delete them when you finish. Keep a list of the pages you use. It becomes the "References" section.

Look for what an exam asks about: defaults, limits, exact names, behavior at the edges, and things that are easy to mix up.

## 5. Write

Fill the frontmatter:

| Key             | Value                                                                                                                              |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `title`         | The title, the same as the level-1 heading                                                                                         |
| `category`      | The folder of the file. Leave it as created                                                                                        |
| `subjects`      | What the file covers, as a list: commands, products, laws, techniques                                                              |
| `outline`       | The outline IDs it covers, each in quotes, such as `["2.1.1", "2.1.2"]`                                                            |
| `priority`      | `high` for a topic the exam leans on: many outline items, or a heavy part of the outline. `low` for background. `medium` otherwise |
| `last_verified` | Today, as `YYYY-MM-DD`                                                                                                             |
| `exam_versions` | Only when the certification lists versions: the versions the file applies to                                                       |

Then write the body. Delete every comment of the template.

- **Opening paragraph.** Two or three sentences that say what the topic is.
- **The sections of the certification**, by default "Core concepts" and "Details". When the certification names its own sections, follow a finished theory file of the kit for what each one holds. Without one, ask the author. In "Core concepts", one list item per term: `- **Term.** One or two sentences.` In "Details", level-3 headings, with code blocks and tables where they help. These sections give no flashcards, so their form is free. Every code block names its language, such as `bash`, `console`, `json`, `yaml`, or `text`.
- **Facts and numbers.** A table with the columns `Item`, `Value`, `Notes`. Each row becomes a flashcard: the item is the question, the value is the answer, and the note appears below the answer. The note may be empty, the value may not. Write an item that can be answered without seeing the other rows.
- **Exam traps and tips.** One list item per trap: `- **The situation or keyword, ending with a period.** The right answer, and why the tempting one is wrong.` Each item becomes a flashcard.
- **Compared with.** Optional. A table with the need in the first column and one column per option. Each row becomes a flashcard, so no cell is empty, and a row whose options all have the same value is left out. Delete the section when there is nothing to compare.
- **References.** One list item per page you used, as a link with the name of the page.

Two cards of one theory file cannot have the same question in the same section. `just check-docs` reports such a pair. Then change the wording of one item.

Write plain sentences. The checks refuse the em dash and the en dash in prose, unless the certification file turns that check off.

## 6. Check

Run these in order, and fix what they report:

1. `just format-md content/theory/<category>/<name>.md`, which formats the file in place.
2. `just content-build`, which regenerates the theory index, the cheatsheets, the path in outline order, and the coverage report.
3. `just check-docs`, which must end with `0 problems`.
4. `just cards`, which lists every table row and list item that gives no flashcard. It must list none of your file.
5. `just unverified`, which lists the marks `(unverified)`. Report the ones of your file.

## 7. Report

Tell the author:

- The path of the file, and the outline items it covers.
- The choices you made without asking: the title, the priority and why, and anything else of step 2.
- The pages you read.
- Every fact marked `(unverified)`, and what you could not confirm about it.
- The outline items of the request that still have no theory file.
- Any other page of the kit that is now out of date.
- What to do next: read the file, and write questions for it with the `write-questions` skill.
