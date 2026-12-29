# The exam

AWS Certified Developer - Associate is a certification of Amazon Web Services (AWS). It is for developers who build, deploy, and debug applications on AWS, and AWS recommends 1 or more years of such work before the exam. The current version of the exam has the code DVA-C03.

This page states the facts about the exam: format, scoring, weights, and rules. They come from the official AWS pages listed under [Sources](#sources), read on 2026-11-25 and checked again on 2026-12-09.

AWS changes prices, policies, and exam details without notice. The [official page of the exam](https://aws.amazon.com/certification/certified-developer-associate/) is the authority. Check it before you book.

## Version

DVA-C03 is the only version of the exam. It has been delivered since 2026-12-01. The version before it, DVA-C02, could be taken until 2026-11-30 and is retired. [Changes from DVA-C02](changes-from-dva-c02.md) lists what changed.

## Format

| Item                   | Value                                                                                       |
| ---------------------- | ------------------------------------------------------------------------------------------- |
| Exam code              | DVA-C03                                                                                     |
| Level                  | Associate                                                                                   |
| Questions              | 65: 50 scored and 15 unscored                                                               |
| Time                   | 130 minutes                                                                                 |
| Question types         | Multiple choice (1 of 4) and multiple response (2 or more of 5 or more)                     |
| Score                  | Scaled, from 100 to 1,000                                                                   |
| Pass mark              | 720                                                                                         |
| Scoring model          | Compensatory: only the overall score must pass, not each domain                             |
| Price                  | 150 USD                                                                                     |
| Delivery               | Pearson VUE testing center, or online with a proctor                                        |
| Languages              | English, Japanese, Korean, Portuguese (Brazil), Simplified Chinese, Spanish (Latin America) |
| Validity               | 3 years                                                                                     |
| Recommended experience | 1 or more years of developing and maintaining applications on AWS                           |

Scoring rules that affect how to answer:

- **No penalty for guessing.** An unanswered question counts as wrong, so answer every question.
- **Multiple response is all or nothing.** You get credit only when you select every correct response.
- **Unscored questions are not marked.** The 15 unscored questions look like the others. Treat every question as scored.
- **Short service names.** The exam writes Amazon SNS, not Amazon Simple Notification Service. The Help button in the exam lists the short and the full names.

## The pass mark in this kit

The real score is scaled, and AWS does not publish how many right answers give 720. A scaled score of 720 is not 72% of the questions.

The exam simulation of the application counts right answers over 65 questions and passes at 72%. That number is a study target of this kit, not the official pass mark. The application takes it, the number of questions, and the time from [the certification file](../certification.yaml).

## Domains and weights

| Domain | Title                            | Weight |
| ------ | -------------------------------- | ------ |
| 1      | Development with AWS Services    | 30%    |
| 2      | Security                         | 26%    |
| 3      | Testing and Deployment           | 22%    |
| 4      | Troubleshooting and Optimization | 22%    |

With 50 scored questions, the weights work out to about 15, 13, 11, and 11 scored questions per domain. This is arithmetic on the published weights, not a number that AWS publishes.

[The outline](outline.md) lists every task and skill of the four domains.

## Pages in this folder

- [The outline](outline.md): the domains, the tasks, and the skills of the exam.
- [Services in scope](services-in-scope.md): the AWS services that the exam guide lists as in scope and as out of scope.
- [Changes from DVA-C02](changes-from-dva-c02.md): what changed from the version before, for readers with older material.

## What the exam does not test

The exam guide names job tasks that are out of scope. In short:

- Designing architectures, such as distributed systems, microservices, and database schemas.
- Designing and creating CI/CD pipelines.
- Administering IAM users and groups.
- Administering servers and operating systems.
- Selecting foundation models, engineering prompts, and designing RAG architectures.
- Designing AI safety frameworks, implementing guardrails, and implementing AI governance.
- Designing and creating ETL pipelines.
- Designing AWS networking infrastructure.

The exam expects you to use these things as a developer. It does not expect you to design them.

## Recertification and discounts

- The certification is valid for 3 years.
- You recertify by passing the latest version of this exam, or by earning AWS Certified DevOps Engineer - Professional.
- An active AWS Certification gives a voucher for 50% off the next exam. The voucher is in the AWS Certification Account.

## Sources

- [AWS Certified Developer - Associate, the page of the exam](https://aws.amazon.com/certification/certified-developer-associate/)
- [DVA-C03 exam guide](https://docs.aws.amazon.com/aws-certification/latest/developer-associate-03/developer-associate-03.html)
- [Comparison of DVA-C02 and DVA-C03](https://docs.aws.amazon.com/aws-certification/latest/developer-associate-03/dva-03-comparison.html)
- [Exam prep plan for DVA-C03 on AWS Skill Builder](https://skillbuilder.aws/category/exam-prep/developer-associate-DVA-C03)
