---
title: AI-assisted development
category: ai
subjects: [Kiro, Amazon Q Developer, AWS assistant, AWS Ops Agent, Amazon CloudWatch]
outline: ["1.1.9", "3.2.5", "3.3.9", "4.1.5", "4.3.6"]
priority: high
last_verified: 2026-12-24
recheck_days: 30
---

# AI-assisted development

DVA-C03 adds one "use AWS AI tools" skill to each stage of the development lifecycle: write and review code (1.1.9), test (3.2.5), deliver (3.3.9), troubleshoot (4.1.5), and optimize (4.3.6). This file maps each skill to the AWS tool that does the job today, with its current name. Questions are scenarios: a developer has a problem, and one answer uses the right AI capability with the right human control around it.

## Core concepts

- **AI-assisted development tool.** Software that uses a foundation model to produce or analyze code, tests, configuration, or telemetry for a developer.
- **Assistant versus agent.** An assistant answers and suggests. An agent plans and acts: it edits files, runs commands, opens pull requests, or queries telemetry by itself.
- **Frontier agent.** AWS's term for agents that work autonomously for long periods as part of a team: Kiro (development), AWS Ops Agent (operations, formerly AWS DevOps Agent), and AWS Security Agent (security). The former AWS FinOps Agent (preview) is now AWS Ops Agent for FinOps.
- **Spec-driven development.** Requirements, design, and tasks are written and approved before code is generated. See [Kiro and Amazon Q Developer](kiro-amazon-q-developer.md).
- **Human in the loop.** A person reviews and approves AI output before it has effect: accepting a diff, merging a pull request, approving a deployment.
- **Context.** What the tool can see: the code base, steering files, logs, metrics, traces, and connected tools through MCP. Better context gives better answers.
- **Deterministic gate.** A check that gives the same result each time: a test suite, a linter, a CloudWatch alarm, a manual approval action. AI output feeds gates. It does not replace them.

### Tool landscape in December 2026

| Tool                                           | Lifecycle stage                                             | Status                                                                        |
| ---------------------------------------------- | ----------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Kiro (IDE, CLI, Web)                           | Code, test, CI/CD, debug                                    | Current. In the DVA-C03 in-scope list                                         |
| Amazon Q Developer IDE plugins                 | Code, test, review                                          | End of support 2027-04-30. DVA-C02 scope                                      |
| AWS assistant                                  | Console questions, error diagnosis, cost analysis           | Current. Formerly Amazon Q Developer in the console                           |
| Amazon Q Developer in chat applications        | Questions and troubleshooting in Slack and Microsoft Teams  | Current. Formerly AWS Chatbot                                                 |
| CloudWatch investigations                      | Root cause analysis from telemetry                          | Current. Documentation now points to AWS Ops Agent for an improved experience |
| CloudWatch Logs Insights query generation      | Natural language to log queries                             | Current                                                                       |
| AWS Ops Agent (formerly AWS DevOps Agent)      | Incident investigation, prevention, code change risk review | Renamed 2026-12-02. Code Change Risk Analysis generally available since then  |
| AWS Security Agent (now part of AWS Continuum) | Design review, code security review, penetration testing    | Current                                                                       |
| AWS Transform                                  | Large-scale modernization (Java, .NET, mainframe, VMware)   | Current                                                                       |
| Amazon CodeGuru Reviewer                       | Automated code review                                       | No new repository associations since 2025-11-07                               |
| Amazon CodeGuru Security                       | Security scanning                                           | Discontinued 2025-11-20                                                       |
| Amazon CodeGuru Profiler                       | Runtime profiling with ML recommendations                   | Still documented. Not in the DVA-C03 in-scope list                            |

Only Kiro, Amazon Bedrock, Amazon Bedrock AgentCore, and Amazon Quick are in the DVA-C03 in-scope AI list. The in-scope list is "non-exhaustive", and Amazon CloudWatch is in scope under Management and Governance. Other tools in the table can appear as context or distractors.

## Features and configuration

### Skill 1.1.9: generate, review, and optimize code

| Exam guide example          | Tool and feature today                                                                                                                           | What the developer does                                            |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------ |
| Spec-driven code generation | Kiro specs                                                                                                                                       | Approve `requirements.md`, `design.md`, `tasks.md`, then run tasks |
| Automated code reviews      | Kiro agent or review sub-agent, Kiro Web pull request reviews, AWS Ops Agent Code Change Risk Analysis, AWS Security Agent pull request analysis | Read findings, fix or dismiss, keep human review                   |
| Intelligent code completion | Amazon Q Developer inline suggestions in the IDE plugins (until 2027-04-30). Kiro retired its inline suggestions in IDE 1.7.54 (2026-12-17)      | Accept, edit, or reject each suggestion                            |
| Refactoring suggestions     | Kiro chat and agent                                                                                                                              | Review the diff in Supervised mode, run tests                      |
| Security scanning           | Kiro agent review and hooks that run scanners. Legacy: Amazon Q Developer code review (SAST, secrets detection, IaC issues, dependency analysis) | Fix findings before commit                                         |

- Project conventions go in steering files so generated code follows them without repeating instructions.
- Hooks make reviews and scans automatic. A `PostFileSave` hook can run a linter or a secret scanner each time the agent changes a file.
- Kiro can be extended with MCP servers, for example to read current AWS documentation, which reduces outdated API usage in generated code.

Scenario pattern: "A team wants generated code to match agreed requirements and be traceable." Answer: spec-driven development. "A team wants vulnerabilities found before code is committed." Answer: security scanning in the IDE or a pre-commit hook, not a post-deployment penetration test.

### Skill 3.2.5: generate tests and automate testing workflows

| Exam guide example            | Tool and feature today                                                                                                                 |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Generate tests                | Kiro agent and spec tasks. Kiro property-based tests derived from acceptance criteria. Legacy: Amazon Q Developer unit test generation |
| Automated test execution      | Kiro hooks (`PostFileSave`, `Stop`) that run the test command. Kiro CLI headless mode in a build step                                  |
| Test result analysis          | The agent reads failing test output from the terminal or CI log and proposes a fix                                                     |
| Regression testing automation | Kiro Bugfix Specs, which record unchanged behavior and generate regression tests                                                       |
| Test coverage                 | Ask the agent to find untested branches from a coverage report and add tests                                                           |

- Generated tests need review. A test that asserts the current (wrong) behavior passes and proves nothing.
- Property-based testing states a rule that must hold for any input and lets the framework generate many inputs. It finds edge cases that example-based tests miss.
- AI-generated tests still run in the same place as other tests: locally, with [AWS SAM](../developer-tools/sam.md) local invocation, and in [AWS CodeBuild](../developer-tools/codebuild.md).

```yaml
# buildspec.yml: tests are the gate, the AI step only explains a failure
version: 0.2
env:
  secrets-manager:
    KIRO_API_KEY: "ci/kiro:api_key"
phases:
  install:
    commands:
      - curl -fsSL https://cli.kiro.dev/install | bash
  build:
    commands:
      - npm ci
      - npm test -- --coverage > test-output.txt 2>&1
  post_build:
    commands:
      - cat test-output.txt
      - |
        if [ "$CODEBUILD_BUILD_SUCCEEDING" = "0" ]; then
          kiro-cli chat --v3 --no-interactive --trust-tools=read_file \
            "Read test-output.txt and summarize the root cause of the failing tests"
        fi
```

The build still fails when a test fails. `CODEBUILD_BUILD_SUCCEEDING` is `0` in `post_build` after a failed `build` phase, so the AI step only adds an explanation to the build log.

### Skill 3.3.9: AI tools in CI/CD workflows

The exam guide gives three examples and names no tool for them. AWS documentation supports the following mapping.

| Exam guide example             | Tool and feature today                                                                                                                                               | Human or deterministic control that remains                       |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| Automated deployment approvals | AWS Ops Agent Code Change Risk Analysis: reviews each pull request and returns a recommended action                                                                  | Branch protection, pipeline gates, manual approval for production |
| Environment provisioning       | Kiro generating AWS CDK, AWS SAM, or CloudFormation templates from a spec. Console-to-Code turning recorded console actions into CLI, CDK, or CloudFormation         | Template review, change sets, `cdk diff`                          |
| Post-deployment validation     | AWS Ops Agent and CloudWatch investigations analyzing alarms, metrics, logs, and deployment events after a release. Kiro CLI running smoke checks in a pipeline step | CloudWatch alarms and CodeDeploy automatic rollback               |

- **Code Change Risk Analysis** checks a change against organization standards, cross-repository dependencies, and what the agent knows about production (alarms, IAM policies, data flows). It can also build and test the change in a managed verification environment.
- Each review ends with a recommended action: `BLOCK`, Deploy with Caution, Standard Deployment, Request Permissions, or Insufficient Data.
- It runs in three places: during code generation in Kiro and Claude Code, automatically on GitHub and GitLab pull or merge requests (inline comments), and on demand through chat or webhooks.
- **Headless Kiro** (`kiro-cli chat --no-interactive`) runs in any CI runner with an API key. Tool permissions must be granted explicitly with `--trust-tools`.
- **Kiro Web** delivers work as pull requests and never merges by itself, so the existing pipeline stays the release path.
- [AWS CodePipeline](../developer-tools/codepipeline.md) manual approval actions and [AWS CodeDeploy](../developer-tools/codedeploy.md) alarm-based rollback are not AI features. They are the controls an AI recommendation feeds into.

AWS does not publish a feature literally named "automated deployment approvals". Read a question on this skill as: which AI tool assesses the change or the deployment, and where does approval stay with a person or a deterministic gate.

### Skill 4.1.5: analyze errors and generate troubleshooting suggestions

| Situation                                              | Tool and feature today                                     |
| ------------------------------------------------------ | ---------------------------------------------------------- |
| Alarm fired, cause unknown                             | CloudWatch investigations or AWS Ops Agent                 |
| Error message on a console page                        | AWS assistant "diagnose console errors"                    |
| Need a log query but do not know the syntax            | CloudWatch Logs Insights natural language query generation |
| Stack trace or failing build in the editor or terminal | Kiro chat or CLI, with the error output as context         |
| Bug that needs a careful fix                           | Kiro Bugfix Spec                                           |
| Question from a team chat channel                      | Amazon Q Developer in chat applications                    |

- **CloudWatch investigations** scans metrics, logs, deployment events, AWS Health events, CloudTrail change events, and X-Ray traces, then proposes observations and root-cause hypotheses. You start one from an alarm, a metric, or a Logs Insights query.
- Without setup, an investigation uses the signed-in user's permissions and runs once. With an investigation group configured, the team can accept or discard suggestions, share the investigation, add cross-account data, and run suggested Systems Manager Automation runbooks.
- Every action taken by CloudWatch investigations is logged in CloudTrail. An investigation creates no resources.
- **AWS Ops Agent** (formerly AWS DevOps Agent) starts investigating when an alert or ticket arrives, correlates telemetry with code and deployment data, and proposes a mitigation plan with validation and rollback steps. It can hand a code fix to Kiro as agent-ready instructions. It integrates with CloudWatch, third-party observability tools, GitHub, GitLab, Slack, PagerDuty, and ServiceNow.
- **AWS assistant** diagnoses console errors for Amazon EC2, Amazon ECS, Amazon S3, AWS Lambda, and AWS Step Functions, and IAM permission errors on all console pages. It answers resource questions with read-only get, list, and describe calls under your own permissions.
- AI suggestions are hypotheses. Confirm them against [CloudWatch](../observability/cloudwatch.md) metrics and logs and [X-Ray](../observability/x-ray.md) traces before changing production.

### Skill 4.3.6: identify optimization opportunities

| Exam guide example               | Tool and feature today                                                                                                                     |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Performance bottleneck detection | AWS Ops Agent investigations and prevention recommendations. CloudWatch investigations on latency alarms. Legacy: Amazon CodeGuru Profiler |
| Resource usage optimization      | AWS assistant cost analysis ("identify optimization opportunities"). AWS Ops Agent infrastructure recommendations                          |
| Code efficiency improvement      | Kiro agent analysis and refactoring. Legacy: Amazon Q Developer code quality findings                                                      |

- AWS Ops Agent analyzes patterns across past incidents and recommends improvements to observability, infrastructure, deployment pipelines, and application resilience.
- The AWS assistant can analyze historical and forecasted costs and explain pricing.
- For code, give the agent evidence: a profile, a slow trace, or a metric. "Make this faster" without data produces guesses.
- Measure before and after. An AI suggestion to raise Lambda memory or add a cache is tested the same way as any other tuning. See [Lambda](../compute/lambda.md).

### Responsible use

- **Review generated code.** You own what you commit. Read the diff, run tests, and apply the same code review as for human-written code.
- **Keep a human approval.** Use Supervised mode for sensitive code, pull requests for agent work, and a manual approval before production. Do not give a pipeline agent blanket tool approval.
- **License and reference tracking.** Suggestions can resemble public open source code. Amazon Q Developer and Kiro can flag such suggestions with code references and keep a reference log, so you can attribute or reject them. In Kiro the setting is off by default, and an enterprise administrator can control it for all users.
- **Do not paste secrets or regulated data.** Prompts are sent to a service. Keep credentials, keys, and customer data out of chat, steering files, and specs. Use `.kiroignore` and deny rules for secret files.
- **Know the data-use terms.** Content from Kiro Free tier and individual subscribers, and from Amazon Q Developer Free tier, can be used for service improvement unless you opt out. Enterprise and Pro content is not.
- **Least privilege for agents and tools.** An agent with your credentials can do what you can do. Scope tokens for MCP servers and CI keys.
- **Verify facts.** Models can invent API names, parameters, and limits. Check against documentation.
- **Scan anyway.** AI-written code can contain vulnerabilities. Keep security scanning and dependency checks in the pipeline.

## Integrations and patterns

- **Inner loop.** Kiro IDE with steering for conventions, specs for features, and hooks that run tests and scanners on each change.
- **Pull request loop.** An agent (Kiro Web or a developer with Kiro) opens a pull request. AI reviewers comment (Code Change Risk Analysis, Security Agent). CodeBuild runs tests. A person approves.
- **Pipeline loop.** [CodePipeline](../developer-tools/codepipeline.md) builds and deploys with a [deployment strategy](../concepts/deployment-strategies.md) such as canary. CloudWatch alarms guard the rollout. An AI investigation explains a failed deployment. Rollback stays automatic and deterministic.
- **Operations loop.** A CloudWatch alarm triggers an investigation. The agent posts findings to Slack. A developer applies the fix through the normal pipeline.
- **Infrastructure as code.** Ask the agent for a [CDK](../developer-tools/cdk.md) or [CloudFormation](../developer-tools/cloudformation.md) change, review `cdk diff` or the change set, then deploy.

## Security

- CloudWatch investigations without configuration acts with the signed-in user's permissions. A configured investigation group uses an IAM role that you provide, which also scans resources periodically to map topology.
- The AWS assistant can only read resources that your identity can access. Its IAM actions and managed policies keep the `q` prefix, for example `AmazonQDeveloperAccess`.
- AWS Ops Agent works inside an Agent Space that an administrator configures with the accounts, integrations, and access it may use.
- Store CI credentials for AI tools in [Secrets Manager](../security/secrets-manager-parameter-store.md). Restrict headless agents with `--trust-tools` and permission rules.
- AI-generated IAM policies tend to be broad. Review them for least privilege. See [IAM](../security/iam.md).
- Risks specific to AI services (prompt injection, sensitive data in logs, agent permissions) are in [AI security](ai-security.md).

## Monitoring and troubleshooting

| Symptom                                                 | Cause                                                | Fix                                                                        |
| ------------------------------------------------------- | ---------------------------------------------------- | -------------------------------------------------------------------------- |
| Generated code uses a deprecated API or wrong parameter | Model knowledge is older than the service            | Give current documentation through MCP, verify against docs                |
| Generated tests pass but the feature is broken          | Tests assert current behavior, not required behavior | Derive tests from requirements, review assertions                          |
| Agent ignores team conventions                          | No steering file, or it is not loaded                | Add steering with the right inclusion mode                                 |
| Headless agent stops with a permission denial           | Tool not trusted in non-interactive mode             | Add the tool to `--trust-tools`                                            |
| Investigation finds no cause                            | Missing telemetry sources or permissions             | Add CloudTrail, X-Ray, and cross-account access to the investigation group |
| Investigation cannot be shared with a teammate          | No investigation group configured                    | Configure CloudWatch investigations in the account                         |
| AWS assistant says it cannot see a resource             | Your role lacks read permission                      | Fix IAM for your own identity                                              |
| Third investigation will not start                      | 2 concurrent active investigations per group         | Close or archive one                                                       |

## DVA-C03 notes

- DVA-C02 had two AI skills, both naming Amazon Q Developer: 1.1.11 (development assistance) and 3.3.6 (generate automated tests). DVA-C03 has five tool-neutral skills: 1.1.9, 3.2.5, 3.3.9, 4.1.5, 4.3.6.
- Skills 3.3.9 (CI/CD), 4.1.5 (troubleshooting), and 4.3.6 (optimization) have no DVA-C02 equivalent.
- The exam introduction now says the exam validates proficiency "including using AI-assisted development tools", and "Use AI tools to develop applications" is listed among the validated tasks.
- DVA-C02 material teaches Amazon Q Developer slash commands (`/dev`, `/test`, `/review`, `/doc`, `/transform`). Those names were retired in the plugin, the plugin reaches end of support on 2027-04-30, and the console experience is now the AWS assistant.
- The exam guide names only "AWS AI tools" for skills 3.2.5, 3.3.9, 4.1.5, and 4.3.6. It does not say which tools. Kiro is the only AI development tool on the in-scope list. AWS Ops Agent, AWS Security Agent, and the AWS assistant are not on the in-scope or out-of-scope lists, so whether they appear by name is unknown.
- The AWS Training and Certification blog describes the additions as "code generation and automated review (Domain 1), test automation and regression testing (Domain 3), CI/CD workflow support including automated deployment approvals (Domain 3), error analysis and troubleshooting suggestions (Domain 4), and performance optimization recommendations (Domain 4)". It gives no tool names either.
- AWS DevOps Agent was renamed AWS Ops Agent on 2026-12-02 at AWS re:Invent 2026, and Code Change Risk Analysis became generally available (no extra cost through 2027-02-02). The API, the AWS CLI (`aws devops-agent`), and IAM actions keep the old names. Material written before December 2026 uses AWS DevOps Agent.
- Safe strategy: learn each capability and the control that surrounds it. A correct answer usually pairs an AI capability with review, least privilege, or a deterministic gate.

## Facts and numbers

| Item                                          | Value              | Notes                                                        |
| --------------------------------------------- | ------------------ | ------------------------------------------------------------ |
| CloudWatch investigation groups               | 1 per account      | Account-level configuration                                  |
| Concurrent active investigations              | 2                  | Per investigation group                                      |
| Enhanced investigations with AI analysis      | 150 per month      | Per account                                                  |
| AWS DevOps Agent general availability         | 2026-03-31         | Preview started 2025-12-02. Renamed AWS Ops Agent 2026-12-02 |
| Code Change Risk Analysis initial indexing    | About 1 to 2 hours | After connecting repositories. GA since 2026-12-02           |
| Amazon Q Developer IDE plugins end of support | 2027-04-30         | New signups blocked since 2026-05-15                         |
| Amazon CodeGuru Reviewer new associations     | Stopped 2025-11-07 | Existing associations still work                             |
| Kiro hook command timeout                     | 60 seconds         | Default                                                      |
| AWS assistant conversation retention          | 90 days            | Up to 80 saved conversations                                 |

## Exam traps and tips

- **Requirements must be agreed and traceable before code is generated.** Spec-driven development with Kiro. Inline completion is the distractor.
- **Find vulnerabilities and hardcoded secrets while coding.** Security scanning in the AI coding tool or a hook before commit. Post-deployment scanning is later and costlier.
- **Create unit tests for an existing module quickly.** AI test generation with the coding assistant, then review and run them. "Skip tests because the AI wrote the code" is always wrong.
- **Run tests automatically each time the agent edits code.** A Kiro hook with a command action. A steering file does not execute commands.
- **A production alarm fired and the developer must find the cause across metrics, logs, and recent deployments.** CloudWatch investigations or AWS Ops Agent. Writing Logs Insights queries by hand across services is the slower distractor.
- **A developer gets an "access denied" error in the Lambda console.** AWS assistant error diagnosis. The older name in study material is Amazon Q Developer in the console.
- **Assess each pull request for release risk before deployment.** AWS Ops Agent Code Change Risk Analysis. It recommends, and the merge or production approval remains a controlled step.
- **Use an AI agent inside a CodeBuild job.** Kiro CLI in headless mode with an API key from Secrets Manager. The IDE and the console assistant cannot run in a pipeline.
- **An answer lets the AI deploy to production with no review or rollback.** Wrong. Prefer answers that keep human approval or alarm-based rollback.
- **A suggestion matches open source code.** Use code references and the reference log to check the license. Do not ignore attribution.
- **A developer wants to paste a stack trace that includes an access key.** Remove the secret first, then rotate the key if it was exposed.
- **A question names Amazon CodeGuru Reviewer for a new project.** It no longer accepts new repository associations. Choose the AI coding tool's review or another current service.

## Compared with

| Need                                             | Use                                      | Not                                                      |
| ------------------------------------------------ | ---------------------------------------- | -------------------------------------------------------- |
| Write, refactor, and test code with an agent     | Kiro                                     | AWS assistant                                            |
| Ask about AWS resources and costs in the console | AWS assistant                            | Kiro                                                     |
| Root cause from telemetry                        | CloudWatch investigations, AWS Ops Agent | Kiro alone, which has no production telemetry by default |
| Risk review of a code change before release      | AWS Ops Agent Code Change Risk Analysis  | CloudWatch investigations, which works after the fact    |
| Security design review and penetration testing   | AWS Security Agent                       | Bedrock Guardrails, which filters model content          |
| Upgrade Java or port .NET at scale               | AWS Transform                            | Amazon Q Developer `/transform`, ending 2027-04-30       |
| Call a model from application code               | Amazon Bedrock                           | Any of the tools above                                   |

| Control     | AI role                                | Human or deterministic role                      |
| ----------- | -------------------------------------- | ------------------------------------------------ |
| Code change | Generates and reviews                  | Developer approves the diff and the pull request |
| Tests       | Generates and explains failures        | Test suite decides pass or fail                  |
| Deployment  | Assesses risk, validates after release | Manual approval, alarms, automatic rollback      |
| Incident    | Proposes root cause and mitigation     | Engineer confirms and applies the fix            |

## References

- [DVA-C03 exam guide comparison with DVA-C02](https://docs.aws.amazon.com/aws-certification/latest/developer-associate-03/dva-03-comparison.html)
- [September 2026 AWS Training and Certification blog (DVA-C03 preview)](https://aws.amazon.com/blogs/training-and-certification/september-2026-new-offerings/)
- [Kiro specs](https://kiro.dev/docs/specs)
- [Kiro bugfix specs](https://kiro.dev/docs/specs/bugfix-specs)
- [Kiro correctness with property-based tests](https://kiro.dev/docs/specs/correctness)
- [Kiro hooks](https://kiro.dev/docs/hooks)
- [Kiro CLI headless mode](https://kiro.dev/docs/cli/headless)
- [Kiro autonomous mode](https://kiro.dev/docs/web/autonomous-mode)
- [Kiro code references](https://kiro.dev/docs/privacy-and-security/code-references)
- [Kiro data protection](https://kiro.dev/docs/privacy-and-security/data-protection)
- [Reviewing code with Amazon Q Developer](https://docs.aws.amazon.com/amazonq/latest/qdeveloper-ug/code-reviews.html)
- [Chatting with Amazon Q Developer about code](https://docs.aws.amazon.com/amazonq/latest/qdeveloper-ug/q-in-IDE-chat.html)
- [Amazon Q Developer Console-to-Code](https://docs.aws.amazon.com/amazonq/latest/qdeveloper-ug/console-to-code.html)
- [Amazon Q Developer IDE plugins end of support](https://docs.aws.amazon.com/amazonq/latest/qdeveloper-ug/q-developer-ide-end-of-support.html)
- [What is the AWS assistant](https://docs.aws.amazon.com/assistant/latest/userguide/what-is.html)
- [Diagnosing console errors with the AWS assistant](https://docs.aws.amazon.com/assistant/latest/userguide/diagnose-errors.html)
- [CloudWatch investigations](https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/Investigations.html)
- [CloudWatch Logs Insights natural language query generation](https://docs.aws.amazon.com/AmazonCloudWatch/latest/logs/CloudWatchLogs-Insights-Query-Assist.html)
- [About AWS Ops Agent (formerly AWS DevOps Agent)](https://docs.aws.amazon.com/devopsagent/latest/userguide/about-aws-devops-agent.html)
- [AWS Ops Agent Code Change Risk Analysis](https://docs.aws.amazon.com/devopsagent/latest/userguide/working-with-devops-agent-code-change-risk-analysis-index.html)
- [AWS DevOps Agent general availability announcement](https://aws.amazon.com/about-aws/whats-new/2026/03/aws-devops-agent-generally-available)
- [AWS Ops Agent: the next evolution of AWS DevOps Agent](https://aws.amazon.com/blogs/mt/aws-ops-agent-evolution-of-aws-devops-agent/)
- [AWS Ops Agent code change risk analysis is generally available](https://aws.amazon.com/about-aws/whats-new/2026/12/ops-agent-code-change-analysis/)
- [What is AWS Security Agent](https://docs.aws.amazon.com/securityagent/latest/userguide/what-is.html)
- [AWS frontier agents](https://aws.amazon.com/ai/frontier-agents/)
- [What is AWS Transform](https://docs.aws.amazon.com/transform/latest/userguide/what-is-service.html)
- [Amazon CodeGuru Reviewer availability change](https://docs.aws.amazon.com/codeguru/latest/reviewer-ug/codeguru-reviewer-availability-change.html)
- [What is Amazon CodeGuru Profiler](https://docs.aws.amazon.com/codeguru/latest/profiler-ug/what-is-codeguru-profiler.html)
