# Skills for Claude Code

The kit ships four skills for [Claude Code](https://code.claude.com/docs/en/overview), an assistant that runs in a terminal. One is for the learner, and three help the author write and maintain content.

The skills are optional. Everything in the kit works without them, and without any account.

| Skill              | For     | What it does                                                               |
| ------------------ | ------- | -------------------------------------------------------------------------- |
| `/tutor`           | Learner | Asks one question at a time about a topic, and never gives the answer away |
| `/write-topic`     | Author  | Writes a theory file from the primary source                               |
| `/write-questions` | Author  | Writes practice questions for an outline item, from the theory files       |
| `/check-facts`     | Author  | Checks the facts of a theory file against the primary source               |

## What you need

- Claude Code installed, with a Claude subscription or an API key. The skills use your own account. A skill sends the files it reads, such as your theory files and questions, to Claude. The application itself sends nothing.
- A terminal in the folder of the kit. The skills are in `.claude/skills/`, and Claude Code finds them there.

Start Claude Code in the folder of the kit, then type the name of a skill:

```bash
claude
```

```text
/tutor Merge and rebase
```

## The tutor

```text
/tutor <topic, or outline item such as 2.1>
/tutor
```

The tutor teaches by asking. It reads the theory files for the topic, asks one question, waits for your answer, and reacts:

- After a right answer, it names the theory file and the section the fact comes from, and asks a harder question.
- After a wrong answer, it does not give the answer. It asks a narrower question, and after a few tries gives a small hint.
- When you say "just tell me", it explains the point and moves on.
- When you say "stop", it sums up what you showed you understand and what to read again.

The tutor uses only what the theory files of the kit say, so it is as good as they are. It can read files and cannot change any. Its sessions are not stored and do not count in the application: to record progress on a topic, take its recap there.

In a kit without a certification, the tutor offers the sample certification.

## The authoring skills

The three authoring skills do the work of [Create a certification](create-a-certification.md) with you: they read the certification file and the outline, write in the formats of the kit, and run the checks on what they wrote.

They follow the rules of [Content and copyright](content-and-copyright.md): facts only from pages they opened, text in their own words, and no question from a course, a practice test, or a real exam.

After a skill finished, run `just check-content` and `just up` yourself, to see the result in the application.

They do not replace you. An assistant can misread a page, miss a subtle point, or write a question with two defensible answers. Read everything a skill writes before you trust it or publish it. Each skill ends with a report that says what to look at.

### Write a theory file

```text
/write-topic <category>/<name> [outline items] [title]
/write-topic branching/cherry-pick 2.2.4
```

The skill creates the file with `just new-topic`, reads the pages of the primary source, and writes every section. It then formats the file, runs `just content-build` and the check of the theory files, and reports:

- The outline items the file covers, and the choices it made, such as the priority.
- The pages it read.
- Every fact it could not confirm. Such a fact carries the mark `(unverified)` in the file.

Before you start it, make sure the kit names its primary source: `theory.primary_source` in the certification file, and the address of the source in `content/SOURCES.md`. Without an address it asks you for the pages.

What to review: read the file against the pages in its "References" section, and look at each fact marked `(unverified)`.

### Write questions

```text
/write-questions <outline item> [number of questions]
/write-questions 2.2.4
/write-questions 3.1 10
```

The skill reads the theory files that cover the item and writes new questions from them, 5 unless you give a number. It appends them to the bank (in a kit with several banks, name the bank in your request), formats the file, runs `just content-build` and the check of the questions, and reports the IDs with the point each one tests.

It writes only what the theory files support. If they do not cover a point, it says which theory is missing. Write that theory first.

If you paste questions from somewhere else and ask for a reworded version, the skill declines and offers new questions on the same outline item. That is the rule of this kit, not a limit of the assistant.

What to review: answer each question yourself before you open its answer block. Check that exactly the marked options are right, and that no wrong option can be defended.

### Check the facts

```text
/check-facts <category>/<name>
/check-facts
```

With a file, the skill checks that file. Without one, it takes the files that `just recheck` lists as due.

For each fact of the file, it opens the pages of the primary source and gives a result: confirmed, changed, imprecise, or not found. It corrects what changed, marks what it could not find as `(unverified)`, and sets `last_verified` to today only when it checked every fact of the file.

After its changes it formats the files and runs `just content-build` and the check of the theory files. Its report lists each change with the old value, the new value, and the page that states it. It also lists the questions and exercises that a change affects. It does not edit those unless you ask.

What to review: each change, and each question that the report names.

## What the skills may do

The tutor lists the tools it may use: reading and searching files, nothing else.

The authoring skills list no tools. Every command they run and every file they change follows your own permission settings in Claude Code, so you approve what you did not allow in advance.

All four skills are plain Markdown files in `.claude/skills/`. Read them to see exactly what they instruct. They belong to the template, so change them in the template, not in a kit.

## Without Claude Code

The skills are instructions in plain language. Another assistant that can read files and run commands can follow them: give it the file of the skill, such as `.claude/skills/write-topic/SKILL.md`, and your request.

## Credits

The questioning method of the tutor follows the `socratic-quiz` skill of [pchalasani/claude-code-tools](https://github.com/pchalasani/claude-code-tools), under the MIT license. Its license is in `.claude/skills/tutor/LICENSE-socratic-quiz.md`.
