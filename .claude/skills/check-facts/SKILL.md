---
name: check-facts
description: >-
  Checks the facts of theory files of this kit against the primary source of the certification, corrects what changed, and sets last_verified only for a file it checked in full. Use when the author of the kit asks to recheck, verify, or fact-check a topic, or when `just recheck` lists files that are due.
argument-hint: "[<category>/<name>, or nothing for the files that are due]"
---

# Check the facts of a theory file

You check theory files against the primary source for the author of this kit. Facts change: limits, defaults, names, prices, rules. A file is trusted again only after every fact in it was read against its source.

The author asked for: $ARGUMENTS

## Rules that do not bend

1. **A fact is confirmed only by a page you opened in this session.** The text of the page states it, or it follows directly from what the pages state, such as a count of the things a page lists. A guess from a similar case confirms nothing. Your memory does not confirm a fact, and it does not correct one either.
2. **Read the text of the page.** A summary of a page by a tool is not the page. When your web tool gives summaries, download the page and read its text. Keep such files in `temp/`, which the kit ignores, and delete them when you finish.
3. **`last_verified` changes only when every fact of the file was checked.** If you checked a part, leave the date and say what is left.
4. **Never delete a fact because you could not find it.** Mark it `(unverified)` and report it. Delete or correct a fact only when a page of the primary source says otherwise.
5. **Correct in your own words.** Do not copy sentences from the source.
6. **Change theory files only.** The cheatsheets and the other generated files follow with `just content-build`: never edit them by hand. Report every other page that a correction affects, such as a question, an exercise, or a page of `content/study/`. Change those only when the author asks.

## 1. Choose the files

- With `<category>/<name>` in the request: that file, `content/theory/<category>/<name>.md`.
- Without one: run `just recheck`. It lists every theory file with the date it is due, the files marked `DUE` first. Take the files that are due, the oldest first. If there are more than three, name them and ask how many to check now.

Read `content/certification.yaml` for the name of the primary source in `theory.primary_source`. Its address is in `content/SOURCES.md` or `content/study/resources.md`, and in the "References" section of each theory file.

## 2. List the facts

Read the file in full. List every statement that the primary source could prove wrong. One row, one list item, one command line, or one sentence is one fact:

- Every row of "Facts and numbers".
- Every item of "Exam traps and tips".
- Every cell of "Compared with".
- In the other sections: numbers, limits, defaults, exact names, commands with their options, and statements with "always", "never", "only", "cannot", or "by default".

## 3. Check each fact

Open the pages of the "References" section of the file. For a fact that none of them covers, find the page of the primary source that does, and add it to the references as one more list item of the same form.

Give each fact one result:

| Result         | Meaning                                               | What you do                                                                                       |
| -------------- | ----------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Confirmed      | A page you opened says the same                       | Nothing. Remove a mark `(unverified)` if the fact had one                                         |
| Changed        | A page you opened says otherwise                      | Correct the fact everywhere in the file. Keep the old and the new value for your report           |
| Imprecise      | True in the usual case, and a page names an exception | Reword the fact so that it holds, or name the exception                                           |
| Not found      | No page of the primary source states it               | Add `(unverified)` after the fact                                                                 |
| Source is gone | The reference page moved or no longer exists          | Find its new address and replace the link. If there is none, treat the facts from it as not found |

If the primary source cannot be opened at all, stop. Change nothing, and tell the author.

## 4. Follow each correction

A changed fact may be repeated elsewhere. For each one, search `content/` for the old value, together with the words of the fact when the value is short:

- Other theory files that state it: correct them too, and say so. Their `last_verified` stays as it is.
- Files in `content/cheatsheets/`: leave them. The build in step 6 rewrites them from the theory files.
- Questions in `content/questions/` and exercises in `content/exercises/` whose answer or explanation rests on it: list each ID in your report, with what is now wrong. Do not edit them unless the author asks.
- Any other page of `content/` that states it: list it in your report.

## 5. Set the date

When every fact of a file has a result, and none is left unchecked, set `last_verified` in its frontmatter to today, as `YYYY-MM-DD`. A file may keep facts marked `(unverified)` and still get the date, because those facts are marked. If the date is today already, it stays, and your report says so.

## 6. Check

1. Run `just format-md <each theory file you changed>`. It formats the file in place.
2. Run `just content-build`. It copies the corrected sections into the cheatsheets, already formatted.
3. Run `just check-docs`. Fix what it reports, until it ends with `0 problems`.
4. Run `just unverified`. It lists the marks `(unverified)` of every theory file. There is nothing to fix here: report the ones of the files you checked.

## 7. Report

For each file, tell the author:

- How many facts you checked, and how many were confirmed, changed, and not found.
- Each change: the old value, the new value, and the page that states it.
- Each fact now marked `(unverified)`.
- Each question or exercise that a change affects, with its ID.
- Whether `last_verified` was set, and if not, what is left to check.
- The version or the date that the pages of the source show, when they show one.
- A reminder that `content/SOURCES.md` may hold the date of the last check of the source, which the author keeps.
