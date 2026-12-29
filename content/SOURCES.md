# Sources

Where the content of this folder comes from, what it was checked against, and under which license it is shared.

## Written for this kit

The theory files, the questions, the exercises, the cheatsheets, and the study pages were written for this kit by Elia Pari, with an AI assistant, from the AWS documentation.

- No question and no exercise comes from a real exam, a course, a practice test, or another question bank.
- The cheatsheets, the theory index, the coverage report, and the study path are generated from the theory files and the questions.

Two parts were not written for this kit: the titles of the exam outline and the lists of services. [Exam outline](#exam-outline) says where they come from.

## Checked against

| Source                                                                                                                                   | Used for                                                                         | Last check                                                   |
| ---------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| [AWS documentation](https://docs.aws.amazon.com/)                                                                                        | The theory files. Each one lists its pages under "References"                    | 2026-12-24, the date in the `last_verified` key of each file |
| [AWS documentation](https://docs.aws.amazon.com/)                                                                                        | The questions and the exercises. Each one names the page that decides its answer | When each was written, from 2026-11-26 to 2026-12-26         |
| The reference addresses of the questions and the exercises                                                                               | That every address still answers                                                 | 2026-12-29                                                   |
| [DVA-C03 exam guide](https://docs.aws.amazon.com/aws-certification/latest/developer-associate-03/developer-associate-03.html)            | The outline, the lists of services, and the changes from DVA-C02                 | 2026-12-29                                                   |
| The documentation of [Kiro](https://kiro.dev/docs/) and of [AWS Amplify](https://docs.amplify.aws/)                                      | The theory files on these tools, and the questions and exercises about Kiro      | With the file or the question that names the page            |
| The documentation of Kubernetes and of Docker, two AWS repositories on GitHub, and announcement, FAQ, and blog pages on `aws.amazon.com` | Single facts in the theory files. Each file lists them under "References"        | 2026-12-24                                                   |
| [OWASP Top 10 for LLM Applications](https://genai.owasp.org/llm-top-10/)                                                                 | The numbers and the titles of its entries, in the theory file on AI security     | 2026-12-24                                                   |
| [DVA-C02 exam guide](https://docs.aws.amazon.com/aws-certification/latest/developer-associate-02/developer-associate-02.html)            | The comparison of the two guides in the page on the changes from DVA-C02         | 2026-12-09                                                   |
| The pages of AWS Certification and of Pearson VUE                                                                                        | The exam page and the exam strategy. Each section links its page                 | 2026-12-09                                                   |

AWS changes its services, limits, prices, and policies often. The AWS documentation and the official page of the exam are the authority. When this kit and an official page differ, the official page is right.

`just recheck` lists the theory files by the date they are due for the next check.

## Exam outline

The titles of the domains, the tasks, and the skills in [exam/outline.md](exam/outline.md), and the lists in [exam/services-in-scope.md](exam/services-in-scope.md), are the wording of the official exam guide of AWS. [exam/changes-from-dva-c02.md](exam/changes-from-dva-c02.md) restates its comparison page.

- **Source:** the [DVA-C03 exam guide](https://docs.aws.amazon.com/aws-certification/latest/developer-associate-03/developer-associate-03.html) on `docs.aws.amazon.com`.
- **Copyright:** Amazon Web Services, Inc. or its affiliates.
- **License:** the [AWS Site Terms](https://aws.amazon.com/terms/) license the documentation on `docs.aws.amazon.com` under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
- **Changes:** each page says what was changed: the layout, the markers for new skills, and the links to the theory files.

Other pages repeat parts of that wording: the exam page restates the format and the job tasks that are out of scope, and the coverage report and the theory files repeat titles of tasks and skills. The rest of the text about the exam is in the words of this kit, with a link to the official page that states the fact.

## Other sources with a license

The theory file on AI security lists entries of the [OWASP Top 10 for LLM Applications](https://genai.owasp.org/llm-top-10/) by their numbers and titles. The list is the work of the OWASP GenAI Security Project, which shares it under CC BY-SA 4.0. The descriptions next to the titles are the words of this kit.

## Names and trademarks

AWS, Amazon Web Services, and the names of the AWS services are trademarks of Amazon.com, Inc. or its affiliates. This kit uses them in plain text, only to say what it is about. It is not affiliated with AWS, and AWS does not sponsor or endorse it.

## License

The content of this folder is under the Creative Commons Attribution-ShareAlike 4.0 International license (CC BY-SA 4.0). The full text is in [LICENSE](LICENSE).

- Copyright (c) 2026 Elia Pari, for the content written for this kit.
- The parts named under [Exam outline](#exam-outline) are copyright Amazon Web Services, Inc. or its affiliates, used under the same license.

To give credit when you reuse the content, name the kit and its author, link to it, name the license, and say what you changed. For example: "From DVA-C03 study-rig by Elia Pari, <https://github.com/ailequal/dva-c03-study-rig>, CC BY-SA 4.0, adapted."

The rest of the repository is the `study-rig` template, under the MIT license in the file `LICENSE` of the repository root.
