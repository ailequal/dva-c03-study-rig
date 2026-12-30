# DVA-C03 study-rig

A study kit for the AWS Certified Developer - Associate (DVA-C03) exam. It holds study notes, practice questions, flashcards, and exercises, with an application that runs on your computer.

The kit is built with [`study-rig`](https://github.com/ailequal/study-rig), a template for study kits. The content is plain Markdown, so you can also read it here on GitHub, without the application.

**This kit is not affiliated with Amazon Web Services (AWS), and AWS does not sponsor or endorse it.** It is the work of one person, shared as it is.

> **AI usage disclosure**: This codebase was written with LLM-based tools. It is reviewed and tested, but bugs and odd patterns are possible. Review before relying on it in production.

## What is in the kit

| Part                                          | Size                                                                         |
| --------------------------------------------- | ---------------------------------------------------------------------------- |
| [Theory](content/theory/README.md)            | 54 files in 12 categories, one per AWS service or concept                    |
| [Practice questions](content/questions/)      | 308 scenario questions, each with an explanation for every option            |
| Flashcards                                    | 1,520 cards, built from the theory files                                     |
| [Exercises](content/exercises/)               | 20 ordering puzzles, 20 find the bug, 20 matching sets, 120 quick pick items |
| Exam simulation                               | 65 questions in 130 minutes, split by the weights of the domains             |
| [Cheatsheets](content/cheatsheets/)           | Exam traps, facts and numbers, and comparisons, built from the theory        |
| [The exam](content/exam/README.md)            | Format, scoring, the official outline, and the services in scope             |
| [Study pages](content/study/exam-strategy.md) | Exam strategy with a study plan, and a list of resources                     |

Every skill of the official exam guide has a theory file and at least one question.

## Accuracy

The content was written from the AWS documentation and checked against it. Each theory file carries the date of its last check and the pages it was checked against, and each question names the official documentation page that decides its answer.

AWS changes its services, limits, and exam details often, and this kit can lag behind. **The AWS documentation and the official page of the exam are the authority.** When the kit and an official page differ, the official page is right. If you find such a difference, please [report it](#report-an-error).

A study score in this kit shows what you know. It is not a forecast of your exam score.

## How the content was written

The theory files, the questions, and the exercises were written for this kit by Elia Pari, with an AI assistant, from the AWS documentation. No question comes from a real exam, a course, a practice test, or another question bank.

The titles of the outline and the service lists are the wording of the official exam guide. [Sources](content/SOURCES.md) says what comes from where, and what was checked when.

## Requirements

| Tool                                                      | Version                                                                  |
| --------------------------------------------------------- | ------------------------------------------------------------------------ |
| [Docker](https://docs.docker.com/get-started/get-docker/) | A current version, with Compose. Several GB of disk space for the images |
| [`just`](https://just.systems/man/en/packages.html)       | 1.55 or later                                                            |
| [Git](https://git-scm.com/downloads)                      | Any current version                                                      |

The kit is built for Linux (x64) and macOS (Apple silicon), and tested on macOS. Other systems that run Docker may work, and are not tested. No Node.js is needed on your computer: every command runs in a container.

On Linux with Docker Engine, the containers write to the folder of the kit as the user with ID 1000, the usual ID of the first user of a computer. With another ID, see [Troubleshooting](docs/troubleshooting.md#permission-denied-on-linux).

## Start the application

```bash
git clone https://github.com/ailequal/dva-c03-study-rig.git
cd dva-c03-study-rig
just up
```

The first run builds an image, which takes a few minutes. Then open <http://localhost:3000>.

Stop the application with `just down`. Your progress stays on your computer, in the folder `data/`, which Git ignores. The application has no accounts and sends nothing anywhere. `just db-backup` saves a copy of your progress.

Run `just` to list every command. [Commands](docs/commands.md) explains them.

## How to study with it

1. Read [the exam page](content/exam/README.md), to know the format and the rules.
2. Read [the exam strategy](content/study/exam-strategy.md). It has a study plan in five phases.
3. In the application, follow the study path "Outline order": one theory file, then its recap.
4. Do "Study now" every day. It brings back the cards and the questions that are due.
5. When the tiles of the home page are strong, take exam simulations.

[The study model](docs/study-model.md) explains how the application schedules reviews and computes mastery and readiness.

If you studied for the older DVA-C02, start with [Changes from DVA-C02](content/exam/changes-from-dva-c02.md).

## Report an error

A wrong fact, a wrong answer, a dead link, or an unclear explanation: please open an issue in the [issue tracker](https://github.com/ailequal/dva-c03-study-rig/issues). Name the file or the question ID, and link the AWS page that shows the right fact.

Do not post questions from a real exam, in an issue or anywhere else. The AWS Certification Program Agreement forbids it, and this kit does not accept them.

## What is in the repository

```text
content/            The certification: theory, questions, exercises, exam pages
apps/web/           The study application
packages/content/   The toolkit: parsers, checks, and generators of the content
docs/               The documentation of the template
examples/sample/    The sample certification of the template, used by its tests
templates/          The starting files of the template
.claude/skills/     Optional skills for Claude Code, such as a Socratic tutor
data/               Your study progress. Git ignores it
justfile            Every command
```

Everything outside `content/` and this `README.md` belongs to the `study-rig` template. [Updating](docs/updating.md) says how the kit takes a newer version of it.

## License

- **The content**, which is the folder `content/` and this `README.md`, is under the [Creative Commons Attribution-ShareAlike 4.0 International license](content/LICENSE) (CC BY-SA 4.0). You may copy and adapt it, also commercially, when you give credit and share your version under the same license. [Sources](content/SOURCES.md) says how to give credit.
- **Everything else**, which is the `study-rig` template, is under the [MIT license](LICENSE). Two of its parts come from other projects, both under the MIT license: the components in `apps/web/src/components/ui/` are adapted from [shadcn/ui](https://ui.shadcn.com/), and the questioning method of the tutor skill follows the `socratic-quiz` skill of [pchalasani/claude-code-tools](https://github.com/pchalasani/claude-code-tools), whose license is in `.claude/skills/tutor/LICENSE-socratic-quiz.md`.

AWS, Amazon Web Services, and the names of the AWS services are trademarks of Amazon.com, Inc. or its affiliates. This kit uses them only to say what it is about.
