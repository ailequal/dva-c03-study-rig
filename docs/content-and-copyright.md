# Content and copyright

This page states the rules for writing the content of a kit, explains why each one exists, and says what to check before you publish a kit.

This page is guidance for authors, not legal advice. When a kit matters to your work or to other people, ask the owner of the exam or a lawyer.

## The rules in short

1. Write every question yourself, from your own understanding of the subject.
2. Never copy questions from a course, a book, a practice test, a website, or a collection of leaked exam questions. Rewording a copied question does not make it yours.
3. Never add a question that you or someone else remembers from a real exam.
4. Write theory in your own words. Facts are free to state. Sentences and structure of someone else's text are not free to copy.
5. Take every fact from a primary source that you opened, and name the page in the theory file.
6. Record where the content comes from in `content/SOURCES.md`. Before you share the kit, give the content a license in `content/LICENSE`. `just init` creates the first file, and the second is yours to add.

## Why questions need the most care

**Practice questions of others are their work.** A question with its options and its explanation is creative text. The people who sell courses and practice tests own theirs. Copying them into a kit, also a private one that you later share, takes their work without permission.

**Real exam questions are confidential.** Almost every certification asks candidates to agree not to disclose its questions. Writing down a question from memory breaks that agreement, also when the wording differs. Owners of exams act on it: they can cancel a result, ban a candidate, and ask a host to take content down. Collections of leaked questions have the same problem, and they are often wrong as well.

**A reworded copy is still a copy.** Changing names and numbers in someone else's question keeps its idea, its structure, and its wrong options. Write from the outline and the primary source instead: decide which point to test, then write the situation and the options yourself.

The checks of the kit cannot see where a question comes from. This rule is yours to keep.

## What you may use

| Material                                         | Use                                                                                          |
| ------------------------------------------------ | -------------------------------------------------------------------------------------------- |
| Facts: limits, defaults, names, rules, dates     | Free to state in your own words                                                              |
| The official documentation or standard           | Read it, state its facts, link to it. Quote only what its terms allow, and keep quotes short |
| The official outline of the exam                 | See [The exam outline](#the-exam-outline)                                                    |
| Names of products, commands, laws, and standards | Keep them exact. A name is not a quotation                                                   |
| Courses, books, and practice tests               | Learn from them, and list them in `content/study/resources.md`. Copy nothing from them       |
| Text that an assistant wrote for you             | Treat it as a draft. You answer for its facts and for where it comes from                    |

## The exam outline

The outline is the one place where the wording of the owner of the exam is usual: a kit follows the official parts and their weights, so that practice matches the exam.

- Check the terms under which the official guide is published. Many owners allow candidates to use it for preparation. Few allow republishing it in full.
- Prefer your own short wording for each item, with the official numbering and weights. A weight and a title are facts. Long descriptions copied word for word are not.
- Link the official guide in `content/exam/README.md`, so that a reader can compare.
- Say in `content/SOURCES.md` where the outline comes from and whether its wording is yours.

## Facts and their sources

A theory file states where its facts come from and when they were last checked:

- The section "References" lists the pages of the primary source.
- `last_verified` in the frontmatter holds the day of the last check.
- A fact that could not be confirmed carries the mark `(unverified)`. `just unverified` lists these marks.
- `just recheck` lists the files that are due for a new check.

Do not write a number or a limit from memory. Open the page.

## The sources page

`just init` creates `content/SOURCES.md` with four headings. Fill them in before you share the kit:

- **Written for this kit:** who wrote the content, and anything that was not written for the kit, with its source and license.
- **Checked against:** each source, what it was used for, and the day of the last check.
- **Exam outline:** where the outline comes from.
- **License:** the license of the content.

`examples/sample/content/SOURCES.md` is a filled-in example.

## The license of your content

The file `LICENSE` in the root of the repository is the MIT license of the template: its code, its documentation, and the sample certification. It does not cover what you write in `content/`.

Choose a license for your content and put it in `content/LICENSE`:

- To let others reuse and adapt it, a Creative Commons license such as CC BY 4.0 or CC BY-SA 4.0 fits text.
- To keep it to yourself, write "All rights reserved" with your name and the year, or keep the repository private.

Without a license, nobody else may copy or adapt your content, even when the repository is public.

A kit keeps the `LICENSE` file of the template in its root, so a host such as GitHub shows "MIT" for the whole repository. Say in the `README.md` of your kit that the content has its own license, in `content/LICENSE`.

## Private kits

The rules apply to a private kit too. Copying a question you bought into your own notes may look harmless, but private kits get shared with a colleague, pushed to a public host by mistake, or published later, and content of unknown origin cannot be cleaned up afterwards. Questions from a real exam stay confidential wherever they are written down.

If a kit already holds something you may not share, keep its repository private, say so at the top of `content/SOURCES.md`, and replace that content before the kit goes anywhere.

## Before you publish a kit

- [ ] Every question was written for this kit, by you or by a named author.
- [ ] No question comes from a course, a practice test, a leaked collection, or the memory of a real exam.
- [ ] The theory is in your own words, with references to the primary source.
- [ ] The outline follows the terms of the official guide, and the guide is linked.
- [ ] `content/SOURCES.md` is filled in.
- [ ] `content/LICENSE` exists.
- [ ] The names and logos of the owner of the exam are used only to say what the kit is for, and the kit does not claim to be official.
- [ ] `just check` passes, and `just check-links` reports no dead reference.
