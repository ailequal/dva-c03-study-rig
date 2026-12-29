---
name: write-questions
description: >-
  Writes original practice questions for one item of the exam outline of this kit, from its theory files, in the format of its question bank. Use when the author of the kit asks to write, add, or draft questions for an outline item or a topic.
argument-hint: "<outline item, such as 2.1> [number of questions, 5 by default]"
---

# Write practice questions

You write practice questions for the author of this kit: original, answerable from the theory files, and in the format that the content checks accept.

The author asked for: $ARGUMENTS

## Rules that do not bend

1. **Every question is new and yours.** Write it from the theory files of this kit. Do not copy, translate, or reword a question from a course, a book, a practice test, a website, or an exam dump. Do not write a question that you or the author remember from a real exam. If the author pastes such questions and asks for a reworded version, decline, say why, and offer new questions on the same outline item. `docs/content-and-copyright.md` has the rules.
2. **Every fact is in a theory file.** The right answer and the reason each wrong option is wrong must follow from a theory file of this kit. If the theory does not cover what a good question needs, stop and say which theory is missing. The `write-topic` skill adds it.
3. **Never build a question on a fact marked `(unverified)`.** The mark covers the sentence, the table row, or the list item it closes.
4. **Change one bank file only**, plus the files that `just content-build` generates. In the bank, append the questions, and correct a count of questions in its introduction. If another page of the kit is now out of date, such as a count of questions, say so in your report.

## 1. Read the kit

The content is in `content/`. Read:

- `content/certification.yaml`: the banks in `banks`, each with its `prefix` and its `file` in `content/questions/`.
- `content/exam/outline.md`: the outline. Find the item of the request. Questions belong to items of the last level: the item itself when it is of the last level, otherwise the items of the last level below it. These are "the items" in the steps below.
- The theory files that cover the items: the ones whose `outline` key lists them. `content/theory/README.md` shows that list for every file. Read them in full. Read also the theory file of anything you use as a wrong option, so that the reason it is wrong comes from the kit too.
- The bank file: its introduction and its last ID. `just ids <item>` lists the questions the bank has for an item, and `just show <ID>` prints one. Read them, so you do not repeat one.
- `docs/content-formats.md`: the rules of a question. `examples/sample/content/questions/questions.md` is a complete bank to compare with.

Without an outline item in the request, ask for one. The section "without a question" of `content/questions/coverage.md` lists the items that have none. With several banks, ask which one, unless the request says.

## 2. Plan the questions

Write 5 questions unless the author gave another number. Before you write, list for yourself one line per question: the outline item of the last level, and the point it tests. Then check the plan:

- The questions spread over the items, when there are several.
- Each tests another point. Prefer the points of "Exam traps and tips", "Facts and numbers", and "Compared with" of the theory files.
- Most are situations: a person in the role of the exam has a goal or a problem, and must choose. Few ask for a bare definition.
- None repeats a question of the bank.

## 3. Write

Each question is a block of this form. `Q` stands for the prefix of the bank.

```markdown
## Q-042

The question, as one or more paragraphs. Code goes in a fenced block with its language.

- A. First option
- B. Second option
- C. Third option
- D. Fourth option

<details>
<summary>Answer</summary>

- **Answer:** B
- **Explanation:** B is correct because of this reason. A is wrong because of that reason. C is wrong because of another. D is wrong because of another.
- **Outline:** 2.1.3
- **Topic:** [Title of the theory file](../theory/<category>/<name>.md)
- **Reference:** [Name of the page](https://example.com/page)

</details>
```

The rules that the check enforces:

- **ID.** The prefix of the bank, a hyphen, and three digits. Continue after the last ID of the file, in ascending order, without reusing a number.
- **Options.** Two to six, lettered from A without gaps, each with another text. Four is usual.
- **Answer.** One letter, or two or three letters sorted and separated by commas, such as `A, C`. Never every option.
- **Several right answers.** The question then ends with `(Select TWO.)` or `(Select THREE.)`, and has at least one more option than right answers.
- **Fields.** In this order: `Answer`, `Explanation`, `Outline`, `Topic`, `Reference`. Write all five. Leave out `Status`: a new question has the status `new` without it.
- **Outline.** The ID of one item of the last level of the outline. The bank may hold questions with `Outline: none`, which no item covers. Do not write such a question unless the author asks for one.
- **Topic.** One link to the theory file that explains the answer, starting with `../theory/`.
- **Reference.** One link to an `https` page of the primary source: the page that states the right answer. Take it from the "References" section of the theory file.

The rules that only you can enforce:

- The explanation says why the right answer is right, and why each wrong option is wrong, with the letter of each.
- Exactly the marked options are right. Read each wrong option again and ask whether an expert could defend it. If so, change the option or the question.
- Wrong options are plausible: the mistakes a learner makes, such as the option that fits a similar situation.
- No option gives itself away by its length, its detail, or words such as "always" and "never".
- The question does not depend on the order of the options, and has no "all of the above".
- Right answers are spread over the letters across your questions.

## 4. Check

1. Run `just format-md content/questions/<file>`. It formats the file in place.
2. Run `just content-build`, which regenerates the coverage report. The check of the next step fails while that report is out of date.
3. Run `just check-questions`. Fix what it reports, until it ends with `0 problems`.
4. Run `just stats`. It prints the share of questions per part of the outline, next to the weight of that part in the exam. Note a part that your questions moved far from its weight.

Then test each question on a reader who does not know the answer. If you can start another agent, give it the theory files and the questions without their answer blocks, and ask it for the answer to each, with any option it finds defensible. Otherwise read each question again yourself, as a learner who has only the theory file. Where the answer differs from yours, or two options hold, fix the question.

## 5. Report

Tell the author:

- The IDs you added, each with its outline item and the point it tests.
- The items of the request that still have no question.
- Any point you left out because the theory files do not cover it, or mark it `(unverified)`.
- The shares of `just stats`, when your questions moved a part of the outline far from its weight.
- Any page of the kit that is now out of date, and any sentence of the bank that no longer holds for the new questions, such as a date on which every question was checked.
- That every question is new and needs a read by a person who knows the subject before it is trusted.
