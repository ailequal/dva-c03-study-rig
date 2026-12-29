# Changes from DVA-C02

What changed when DVA-C03 replaced DVA-C02, for readers who studied for the older version or who study with material written for it.

## Source

The sections up to "Content moved or merged" restate the [official comparison page](https://docs.aws.amazon.com/aws-certification/latest/developer-associate-03/dva-03-comparison.html) of the exam guide, copyright Amazon Web Services, Inc. or its affiliates, under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) as the [AWS Site Terms](https://aws.amazon.com/terms/) state for the documentation on `docs.aws.amazon.com`. The page was read on 2026-11-25 and compared again on 2026-12-29.

The sections marked "analysis" come from a comparison of the two exam guides, line by line, made for this kit. AWS does not publish them. Treat them as a reading of the guides, not as an official statement.

## Timeline

| Date       | Event                           |
| ---------- | ------------------------------- |
| 2026-10-27 | Registration for DVA-C03 opened |
| 2026-11-30 | Last day to take DVA-C02        |
| 2026-12-01 | DVA-C03 became the only version |

## Domain weights

| Domain | DVA-C02                                | DVA-C03                                | Change                   |
| ------ | -------------------------------------- | -------------------------------------- | ------------------------ |
| 1      | Development with AWS Services (32%)    | Development with AWS Services (30%)    | Down 2 points            |
| 2      | Security (26%)                         | Security (26%)                         | Same weight, new AI task |
| 3      | Deployment (24%)                       | Testing and Deployment (22%)           | Renamed, down 2 points   |
| 4      | Troubleshooting and Optimization (18%) | Troubleshooting and Optimization (22%) | Up 4 points              |

The exam format did not change: 65 questions, 50 of them scored, and a pass mark of 720.

## Content added in DVA-C03

### New task 2.3: AI security

Task 2.3 is "Identify and mitigate security risks associated with using and integrating AI services into application development". It has five skills, 2.3.1 to 2.3.5 in [the outline](outline.md): access to AI services, data privacy controls, filters on model inputs and outputs, secure agent interactions, and sensitive content in monitoring logs.

### New skills in existing tasks

| Task | Skill  | Added skill, in short                                                    |
| ---- | ------ | ------------------------------------------------------------------------ |
| 1.1  | 1.1.9  | Use AI-assisted development tools to generate, review, and optimize code |
| 1.1  | 1.1.10 | Integrate managed AWS AI services into applications                      |
| 2.1  | 2.1.4  | Use presigned URLs for secure, time-limited access                       |
| 3.1  | 3.1.2  | Build and manage container images for deployment                         |
| 3.2  | 3.2.5  | Use AWS AI tools to generate tests and automate testing workflows        |
| 3.3  | 3.3.2  | Deploy containerized applications with container orchestration services  |
| 3.3  | 3.3.9  | Use AWS AI tools to support CI/CD workflows                              |
| 4.1  | 4.1.5  | Use AWS AI tools to analyze errors and suggest fixes                     |
| 4.3  | 4.3.6  | Use AWS AI tools to identify optimization opportunities                  |

Eleven of the 14 new skills concern AI. The other three concern presigned URLs and containers, which material for DVA-C02 usually covers already. The outline marks all 14 with **(new)**.

## Content moved or merged

Moved between tasks, with the same scope:

| Content                                      | DVA-C02  | DVA-C03  |
| -------------------------------------------- | -------- | -------- |
| Unit testing by using AWS SAM                | Task 1.1 | Task 3.2 |
| AWS Lambda function performance tuning       | Task 1.2 | Task 4.3 |
| Serialize and deserialize data               | Task 1.3 | Task 1.1 |
| Amazon API Gateway stages and custom domains | Task 3.4 | Task 3.1 |
| IaC templates (CDK, AWS SAM, CloudFormation) | Task 3.3 | Task 3.3 |

Merged into fewer skills:

| Area          | DVA-C02                                                                  | DVA-C03            |
| ------------- | ------------------------------------------------------------------------ | ------------------ |
| DynamoDB      | 4 skills (partition keys, consistency, query and scan, keys and indexes) | 1 skill (1.3.4)    |
| Security      | Tasks 2.2 and 2.3, 13 skills                                             | Task 2.2, 7 skills |
| Testing       | Tasks 3.2 and 3.3, 11 skills                                             | Task 3.2, 5 skills |
| Observability | 8 skills                                                                 | 5 skills           |
| Optimization  | 9 skills                                                                 | 6 skills           |

AWS states that these consolidations "do not result in a decreased emphasis on essential skills". DynamoDB keeps its depth, although it is now one skill.

## Service scope changes (analysis)

This table compares the in-scope and out-of-scope lists of the two versions. AWS calls both lists non-exhaustive, so a service that is absent from a list is weaker evidence than a service that is present.

| Service                  | DVA-C02          | DVA-C03      | Note                                                             |
| ------------------------ | ---------------- | ------------ | ---------------------------------------------------------------- |
| Amazon Bedrock           | Not listed       | In scope     | New                                                              |
| Amazon Bedrock AgentCore | Not listed       | In scope     | New                                                              |
| Kiro                     | Not listed       | In scope     | New. It takes the role of AI-assisted development                |
| Amazon Quick             | Not listed       | In scope     | New. Amazon Quick Sight stays out of scope                       |
| Amazon Data Firehose     | Not listed       | In scope     | Now listed by name next to Amazon Kinesis                        |
| AWS PrivateLink          | Not listed       | In scope     | Tied to private connectivity for AI services (skill 2.3.2)       |
| AWS Certificate Manager  | Not listed       | In scope     | Named in skill 2.2.2                                             |
| AWS Private CA           | Skill example    | In scope     | Now also in the service list                                     |
| Amazon S3 Glacier        | Not listed       | In scope     | New in the storage list                                          |
| AWS SAM                  | Skill example    | In scope     | Now also in the service list                                     |
| Amazon CloudWatch Logs   | Under CloudWatch | In scope     | Now listed separately                                            |
| AWS AppSync              | In scope         | Not listed   | Dropped from the list                                            |
| Amazon Q Developer       | In scope         | Not listed   | Dropped from the list. DVA-C03 skills say "AWS AI tools" instead |
| Amazon SageMaker AI      | Not listed       | Out of scope | Excluded by name                                                 |
| Strands Agents           | Not listed       | Out of scope | Excluded by name                                                 |
| AWS Transfer Family      | Not listed       | Out of scope | Excluded by name                                                 |
| Amazon Chime             | Out of scope     | Not listed   | No longer mentioned                                              |

The list "Technologies and concepts" gained "ML and AI" and lost "Cost and capacity management".

[Services in scope](services-in-scope.md) has the full lists of DVA-C03.

## DVA-C02 wording that no longer appears (analysis)

These DVA-C02 skills have no matching sentence in the DVA-C03 guide. AWS says that the consolidation does not reduce emphasis, so treat them as still testable with a lower priority, not as removed. The numbers in brackets are DVA-C02 skill numbers.

- Describe architectural patterns: microservices, monolithic, choreography, orchestration (1.1.1). Fan-out survives in DVA-C03 skill 4.3.3.
- Stateful and stateless concepts (1.1.2).
- Overriding API status codes (part of 1.1.6) and circuit breakers (part of 1.1.13).
- Use Lambda to process and transform data in near real time (1.2.7).
- Secure applications by using bearer tokens (2.1.2). DVA-C03 says "security tokens" in 2.1.2.
- Cross-service authentication in microservice architectures (2.1.8).
- Encryption across account boundaries (2.2.6) and enabling or disabling key rotation (2.2.7).
- Data access patterns for multi-tenant applications (2.3.6).
- Organize files and directory structure for deployment (3.1.2).
- Staging variables for dynamic deployments (3.4.10). Stage-specific URLs survive in DVA-C03 skill 3.1.5.
- Embedded metric format named explicitly (4.1.4). Custom metrics survive in DVA-C03 skill 4.2.2.
- Add annotations for tracing services (4.2.4). Tracing survives in DVA-C03 skill 4.2.4.
- Subscription filter policies (4.3.4) and caching based on request headers (4.3.5). Messaging and caching optimization survive in DVA-C03 skills 4.3.3 and 4.3.4.

## New emphasis in the DVA-C03 wording (analysis)

- **Verbs changed from "describe" to "do".** DVA-C02 says "Describe differences between query and scan". DVA-C03 says "Configure DynamoDB to support applications". Expect more scenario questions and fewer definition questions.
- **Containers gained two skills.** Image builds with ECR lifecycle policies (3.1.2), and deployments on ECS, EKS, and Fargate (3.3.2).
- **Liveness and readiness probes** are named in 4.2.5, which points at the health checks of ECS and EKS.
- **Thread pools and connection pooling** are named in 4.3.1, which points at RDS Proxy and the reuse of SDK clients.
- **Domain 4 grew by 4 points.** Logs, metrics, traces, and optimization now weigh the same as deployment.

## If you studied for DVA-C02

Most of what DVA-C02 material teaches still applies. The part that it lacks is known and limited.

| Area                                                                      | In DVA-C02 material | What to do                                                                    |
| ------------------------------------------------------------------------- | ------------------- | ----------------------------------------------------------------------------- |
| Core services (Lambda, DynamoDB, S3, API Gateway, SQS, IAM, KMS, Cognito) | Yes                 | Review, and check the limits against the theory files                         |
| CI/CD and IaC (CloudFormation, SAM, CDK, the Code services)               | Yes                 | Review                                                                        |
| Monitoring (CloudWatch, X-Ray, CloudTrail)                                | Yes                 | Review, and add depth for the larger domain 4                                 |
| Containers (Docker, ECR, ECS, Fargate, EKS)                               | Mostly              | Add ECR lifecycle policies, EKS manifests, and probes                         |
| Presigned URLs, CloudFront signed URLs                                    | Yes                 | Review                                                                        |
| ACM, Private CA, PrivateLink, Firehose, Glacier                           | Partly              | Check each against its theory file                                            |
| Amazon Q Developer                                                        | Yes                 | Low priority: not on the DVA-C03 list, Kiro takes its role                    |
| AWS AppSync                                                               | Yes                 | Low priority: not on the DVA-C03 list                                         |
| Amazon Bedrock, Bedrock AgentCore, Kiro, Amazon Quick                     | No                  | Study from [the AI theory files](../theory/README.md)                         |
| AI security (task 2.3)                                                    | No                  | Study from [AI security](../theory/ai/ai-security.md)                         |
| AI tools in testing, CI/CD, troubleshooting, and optimization             | No                  | Study from [AI-assisted development](../theory/ai/ai-assisted-development.md) |

The column "In DVA-C02 material" is an expectation from the DVA-C02 exam guide. Check your own material against it.

Every theory file has a section "DVA-C03 notes", which says what changed for its topic.
