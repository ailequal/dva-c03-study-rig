---
title: Kiro and Amazon Q Developer
category: ai
subjects: [Kiro, Amazon Q Developer, AWS assistant]
outline: ["1.1.9", "3.2.5", "3.3.9", "4.1.5", "4.3.6"]
priority: high
last_verified: 2026-12-24
recheck_days: 30
---

# Kiro and Amazon Q Developer

Kiro is the AWS agentic development tool: an AI agent that plans, writes, tests, and reviews code from an IDE, a CLI, a browser, or a phone. Amazon Q Developer is the earlier AWS coding assistant that DVA-C02 named. DVA-C03 lists Kiro as in scope and no longer lists Amazon Q Developer, and it tests the "use AI-assisted development tools" skills (1.1.9, 3.2.5, 3.3.9, 4.1.5, 4.3.6) through scenario questions.

## Core concepts

- **Agentic coding.** The tool does not only suggest the next line. It reads the code base, edits several files, runs commands, and iterates until a task is done.
- **Spec-driven development.** You first agree on written requirements, a design, and a task list. The agent then implements the tasks. The spec is the source of truth, not the chat history.
- **Vibe coding.** Prompt, look at the result, prompt again, with no written plan. Fast for prototypes, weak for traceability.
- **Steering.** Markdown files that give the agent persistent project knowledge (stack, conventions, structure).
- **Hook.** An automation that runs a shell command or an agent prompt when an event happens (file saved, tool about to run, agent finished).
- **Model Context Protocol (MCP).** Open protocol for connecting the agent to external tools and data.
- **Power.** An MCP server bundled with usage knowledge, loaded only when relevant, so tool definitions do not fill the context window.
- **Agent harness.** The single engine behind every Kiro surface. Steering, hooks, permissions, and MCP configuration behave the same on every surface where they are available. Kiro Web runs in a cloud sandbox: permission rule files and `.kiroignore` apply to the IDE and CLI only, and file and task hook triggers do not run on the web.
- **Credit.** Kiro's unit of consumption. Each plan includes a monthly number of credits.

### Kiro surfaces

| Surface          | What it is                                        | Where the agent runs          |
| ---------------- | ------------------------------------------------- | ----------------------------- |
| Kiro IDE         | Standalone editor built on the VS Code foundation | Your machine                  |
| Kiro for VS Code | Extension for an existing VS Code install         | Your machine                  |
| Kiro CLI         | `kiro-cli` binary for the terminal and for CI     | Your machine or the CI runner |
| Kiro Web         | Browser agent at `app.kiro.dev`                   | Managed cloud sandbox         |
| Kiro Mobile      | Phone app to start and steer cloud sessions       | Managed cloud sandbox         |
| Kiro Crew        | Open-source, always-on personal agent with chat   | Your machine or a server      |

JetBrains IDEs and Zed can use Kiro as their agent through the Agent Client Protocol (ACP). There is no native Kiro plugin for Visual Studio or Eclipse.

### Name lineage and current status

| Old name or product                                                  | Current name or status                                                               |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Amazon CodeWhisperer                                                 | Became part of Amazon Q Developer on 2024-04-30                                      |
| Amazon Q Developer CLI (`q`, `q chat`)                               | Kiro CLI (`kiro-cli`) since 2025-11-17. Old entry points still work                  |
| Amazon Q Developer IDE plugins                                       | New signups blocked since 2026-05-15. End of support 2027-04-30. Replacement is Kiro |
| Amazon Q Developer in the AWS Management Console                     | AWS assistant                                                                        |
| AWS Chatbot                                                          | Amazon Q Developer in chat applications (Slack, Microsoft Teams)                     |
| Amazon Q Developer code transformation (Java upgrades, .NET porting) | Ends with the IDE plugins on 2027-04-30. Replacement is AWS Transform                |
| Kiro autonomous agent (preview, December 2025)                       | Autonomous mode in Kiro Web                                                          |
| Amazon CodeGuru Reviewer                                             | No new repository associations since 2025-11-07                                      |
| Amazon CodeGuru Security                                             | Support discontinued 2025-11-20                                                      |

Kiro launched in preview in July 2025 and became generally available on 2025-11-17.

## Features and configuration

### Specs (spec-driven code generation)

Every spec lives in `.kiro/specs/<name>/` and has three files.

| File                               | Content                                                                   |
| ---------------------------------- | ------------------------------------------------------------------------- |
| `requirements.md` (or `bugfix.md`) | User stories and acceptance criteria, or the bug analysis                 |
| `design.md`                        | Architecture, sequence diagrams, data flow, error handling, test strategy |
| `tasks.md`                         | Discrete, trackable implementation tasks                                  |

- Requirements use EARS notation (Easy Approach to Requirements Syntax):

```text
WHEN a user submits a form with invalid data
THE SYSTEM SHALL display validation errors next to the relevant fields
```

- The workflow has three phases with an approval gate after each: requirements, design, tasks. You review and edit each document before the next one is generated.
- **Feature Spec, requirements-first.** Requirements, then design, then tasks. Use when behavior is known and architecture is open.
- **Feature Spec, design-first.** Design, then requirements, then tasks. Use when architecture or non-functional constraints are fixed.
- **Bugfix Spec.** `bugfix.md` records current behavior (the defect), expected behavior, and unchanged behavior (what must keep working). The design phase holds the root cause analysis. Tasks include tests that reproduce the bug, prove the fix, and guard against regressions.
- **Quick Spec.** Generates all three documents without approval gates.
- **Plan mode.** Read-only planning before any change.
- **Analyze Requirements.** Checks requirements for conflicts, ambiguity, and gaps before design.
- **Task execution.** Run one task or all. Kiro builds a dependency graph and runs independent tasks concurrently in waves.
- **Correctness (IDE only).** Kiro turns acceptance criteria into property-based tests. A property is a rule that must hold for any input. The framework generates many random inputs and shrinks a failing input to the smallest reproducing case.
- In the CLI: `/spec new <name>` starts a spec and `/spec run <name>` executes its tasks.

### Steering files

- Workspace scope: `.kiro/steering/*.md`. Global scope: `~/.kiro/steering/*.md`. On conflict, workspace steering wins.
- Foundation files: `product.md` (purpose and users), `tech.md` (stack and constraints), `structure.md` (layout and naming). They are included in every interaction.
- `AGENTS.md` files are also loaded as steering.
- Front matter sets the inclusion mode. It must be the first content in the file.

```yaml
---
inclusion: fileMatch
fileMatchPattern: "app/api/**/*"
---
```

| `inclusion` value | When the file is loaded                                  |
| ----------------- | -------------------------------------------------------- |
| `always`          | Every interaction (default)                              |
| `fileMatch`       | Only when working on files that match `fileMatchPattern` |
| `manual`          | Only when referenced with `#file-name` in chat           |
| `auto`            | When the request matches the file's `description`        |

- Custom agents do not load steering automatically. Add the files to the agent's `resources`.

### Hooks

Hook definitions are JSON files in `.kiro/hooks/`.

```json
{
  "version": "v1",
  "hooks": [
    {
      "name": "Run unit tests on save",
      "trigger": "PostFileSave",
      "matcher": "\\.(ts|tsx)$",
      "action": {
        "type": "command",
        "command": "npm test -- --findRelatedTests"
      }
    }
  ]
}
```

- Triggers include `UserPromptSubmit`, `PreToolUse`, `PostToolUse`, `PostFileSave`, file create and delete, `PreTaskExec`, post task execution, `SessionStart`, and `Stop` (agent finished its turn). Availability differs per surface.
- Action types: `command` (shell command, deterministic, no credits) and `agent` (injects a prompt, uses credits).
- A command hook receives the event as JSON on STDIN. Exit code 0 means success. Exit code 2 from a `PreToolUse` or `PreTaskExec` hook blocks the tool call or task. In Kiro CLI 3.7 or later, exit code 2 from `UserPromptSubmit` also blocks the prompt.
- Default timeout for a command hook is 60 seconds. `0` disables it.
- Typical uses: run linters, formatters, or tests after edits. Generate tests or docs when a source file appears. Block dangerous tool calls.

### Permission modes and rules

| Mode                | Behavior                                                                                    |
| ------------------- | ------------------------------------------------------------------------------------------- |
| Supervised          | Kiro pauses after each turn that edits files. You accept or reject each change              |
| Accept file changes | Kiro edits files without asking and asks before running commands. Formerly called Autopilot |
| Approve for me      | A model approves routine actions that your rules do not cover, and asks when unsure         |

- Permission rules are the fine-grained layer: allow, ask, or deny per capability. Deny overrides ask, and ask overrides allow.
- `.kiroignore` keeps files out of the agent's reach with gitignore-style patterns.
- Checkpoints let you undo agent changes or rewind the conversation.

### Agents

- Built-in agents: Default, Spec, Quick Spec, Bug Fix, and Plan.
- Custom agents are profiles with their own prompt, tools, MCP servers, and permissions. The main agent can call them as sub-agents for delegated work such as a security review.
- Agent Skills are portable instruction packages that the agent loads when a task matches.

### MCP

Workspace MCP configuration is `.kiro/settings/mcp.json`.

```json
{
  "mcpServers": {
    "docs": {
      "command": "uvx",
      "args": ["example-docs-mcp-server@latest"],
      "env": { "LOG_LEVEL": "ERROR" },
      "disabled": false,
      "autoApprove": ["search_documentation"]
    },
    "tickets": {
      "url": "https://mcp.example.com/mcp",
      "headers": { "Authorization": "Bearer ${TICKETS_TOKEN}" }
    }
  }
}
```

- Local servers use `command`, `args`, and `env`. Remote servers use `url` and `headers`, and can use OAuth.
- `autoApprove` lists tools that run without a prompt. `"*"` approves every tool of that server. `disabledTools` hides tools.
- Environment variables expand with `${NAME}`, so tokens stay out of the file.

### Kiro CLI

```bash
curl -fsSL https://cli.kiro.dev/install | bash
kiro-cli login
kiro-cli                     # interactive chat in the current project

# Headless, for scripts and CI/CD
export KIRO_API_KEY=...      # from a secret store, never hard-coded
kiro-cli chat --v3 --no-interactive --trust-tools=read_file,grep_search \
  "Review the diff on this branch for security issues and summarize findings"
```

- `--no-interactive` runs one prompt end to end. No person can approve tool calls, so pass `--trust-tools` with a specific list or `--trust-all-tools`.
- `--v3` names the agent harness. A local headless run that names no harness uses the older V2 harness, which has its own tool names, so the documentation adds `--v3` to every headless example.
- API key authentication for headless use needs a paid plan. Administrator governance rules still apply to headless sessions.
- `PreToolUse` hooks run in V3 headless runs and can deny a call.

### Kiro Web and autonomous mode

- Kiro Web clones the connected GitHub or GitLab repository into an isolated cloud sandbox and delivers work as a pull request or merge request. It never merges automatically.
- **Autonomous mode** is a toggle. The agent plans, delegates steps to sub-agents, verifies, and opens the pull request. If it needs input, the task moves to a "Needs attention" state.
- Review comments on the pull request are picked up by the agent. `/kiro all` addresses all comments and `/kiro fix` addresses one thread.
- Scheduled tasks run on a cron and open pull requests.
- Kiro Web needs a paid plan.

### Authentication and plans

- Sign-in providers: GitHub, Google, AWS Builder ID, AWS IAM Identity Center, and external identity providers such as Okta and Microsoft Entra ID. No AWS account is needed for individual use.
- Organizations subscribe users through the Kiro console inside the AWS console, backed by IAM Identity Center or an external identity provider.

| Plan         | Monthly credits |
| ------------ | --------------- |
| Kiro Free    | 50              |
| Kiro Pro     | 1,000           |
| Kiro Pro+    | 2,000           |
| Kiro Pro Max | 5,000           |
| Kiro Power   | 10,000          |

- Content from Free tier users and individual subscribers may be used for service improvement unless they opt out. Content from Kiro enterprise users is not used for service improvement.

### Amazon Q Developer: what it was and what remains

Study material for DVA-C02 still teaches these features. Know them, and know where each one went.

| Amazon Q Developer feature                 | Status in November 2026                       | Kiro or other equivalent                                       |
| ------------------------------------------ | --------------------------------------------- | -------------------------------------------------------------- |
| Inline code suggestions                    | Available in IDE plugins until 2027-04-30     | None. Kiro retired Tab Autocomplete in IDE 1.7.54 (2026-12-17) |
| Chat about code                            | Available until 2027-04-30                    | Kiro chat                                                      |
| Agentic coding (formerly `/dev`)           | Available until 2027-04-30                    | Kiro default agent and specs                                   |
| Unit test generation (formerly `/test`)    | Available until 2027-04-30                    | Kiro agent, spec tasks, property-based tests                   |
| Documentation generation (formerly `/doc`) | Available until 2027-04-30                    | Kiro agent and hooks                                           |
| Code review (formerly `/review`)           | Available until 2027-04-30                    | Kiro agent, hooks, custom review sub-agent                     |
| Code transformation (`/transform`)         | Ends 2027-04-30                               | AWS Transform                                                  |
| Chat in the AWS Management Console         | Renamed                                       | AWS assistant                                                  |
| Chat in Slack and Microsoft Teams          | Still Amazon Q Developer in chat applications | Not replaced                                                   |
| Command line                               | Renamed                                       | Kiro CLI                                                       |

- Amazon Q Developer code reviews detect: security vulnerabilities in source (SAST), hardcoded secrets, infrastructure as code (IaC) misconfigurations, code quality issues, deployment risks, and vulnerable third-party dependencies (software composition analysis). A bare "review my code" request reviews the changes in the active file, based on `git diff`.
- Tiers were Free (sign in with AWS Builder ID) and Pro (subscription through IAM Identity Center). Pro content is not used for service improvement. Free tier content may be.
- IDE support: VS Code, JetBrains, Visual Studio, and Eclipse (preview).
- The AWS assistant in the console answers questions about your resources and costs, diagnoses console errors, and opens AWS Support cases. Technical names did not change: IAM actions and managed policies still use the `q` prefix, for example `AmazonQDeveloperAccess`.

### Feature to skill map

| DVA-C03 skill                            | Kiro feature                                                          | Amazon Q Developer feature (legacy) |
| ---------------------------------------- | --------------------------------------------------------------------- | ----------------------------------- |
| 1.1.9 spec-driven code generation        | Specs: `requirements.md`, `design.md`, `tasks.md`                     | None                                |
| 1.1.9 automated code reviews             | Review prompts, hooks, sub-agents, pull request comments in Kiro Web  | Code reviews                        |
| 1.1.9 intelligent code completion        | None since IDE 1.7.54 (Tab Autocomplete retired 2026-12-17)           | Inline suggestions                  |
| 1.1.9 refactoring suggestions            | Agent chat                                                            | Chat and inline chat                |
| 1.1.9 security scanning                  | Agent review, hooks that run scanners                                 | SAST, secrets detection, SCA        |
| 3.2.5 generate tests, automate test runs | Spec tasks with tests, property-based tests, hooks on save or on stop | Unit test generation                |
| 3.3.9 AI in CI/CD                        | Kiro CLI headless mode, Kiro Web pull requests, scheduled tasks       | None                                |
| 4.1.5 analyze errors                     | Bugfix Specs, chat with terminal output, CLI                          | Chat, AWS assistant error diagnosis |
| 4.3.6 optimization opportunities         | Agent analysis and refactoring                                        | Code quality findings, chat         |

## Integrations and patterns

- **CI/CD.** Run `kiro-cli chat --no-interactive` in an [AWS CodeBuild](../developer-tools/codebuild.md) step to review a diff, generate missing tests, or explain a failed build. Store `KIRO_API_KEY` in [Secrets Manager](../security/secrets-manager-parameter-store.md).
- **Pull request flow.** Kiro Web opens a pull request. Your normal [CodePipeline](../developer-tools/codepipeline.md) checks and human reviewers decide the merge.
- **AWS knowledge through MCP.** Connect AWS MCP servers so the agent can read current AWS documentation and call AWS APIs with your credentials.
- **AgentCore.** The AgentCore MCP server lets Kiro scaffold and deploy agents to [Amazon Bedrock AgentCore](bedrock-agentcore.md).
- **AWS Ops Agent (formerly AWS DevOps Agent).** It can hand agent-ready fix instructions to Kiro. See [AI-assisted development](ai-assisted-development.md).
- **Team standards.** Commit `.kiro/steering/`, `.kiro/hooks/`, and `.kiro/specs/` to the repository so every developer and every cloud session uses the same rules.

## Security

- Do not paste secrets, credentials, or customer data into prompts. Content from Free and individual plans may be used for service improvement unless you opt out.
- Use `.kiroignore` and deny rules to keep `.env` files, keys, and production configuration away from the agent.
- `autoApprove: ["*"]` and `--trust-all-tools` remove the human check on tool calls. Prefer explicit tool lists.
- An MCP server runs with the access you give it. Scope its tokens and review third-party servers before use.
- Enterprise administrators can restrict MCP servers, models, sign-in methods, and API key creation, and can turn on prompt logging and CloudTrail logging of Kiro tool calls.
- Kiro enterprise data is encrypted with AWS owned keys by default. Administrators can supply a customer managed [KMS](../security/kms.md) key.
- Code references flag suggestions that resemble public code. In Kiro the setting is off by default and enterprise administrators can control it for all users.
- Generated code is your responsibility. Review it, run tests, and scan it like any other change.

## Monitoring and troubleshooting

| Symptom                                                                                          | Cause                                                                                     | Fix                                            |
| ------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------- | ---------------------------------------------- |
| Agent ignores a project convention                                                               | No steering file, or `inclusion` is `manual` or a `fileMatch` pattern that does not match | Add or fix the steering file                   |
| Front matter has no effect                                                                       | Blank line or text before the `---` block                                                 | Put front matter first in the file             |
| Headless run prints `[denied] tool permission approval is not supported in non-interactive mode` | Tool not trusted                                                                          | Add it to `--trust-tools` or a permission rule |
| Tool call blocked unexpectedly                                                                   | A `PreToolUse` hook exited with code 2, or a deny rule matched                            | Check hooks and permission rules               |
| Custom agent ignores steering                                                                    | Steering is not loaded automatically for custom agents                                    | Add steering files to `resources`              |
| Requests fail late in the month                                                                  | Plan credits used up                                                                      | Add-on credits or a higher plan                |
| Amazon Q Developer sign-up fails                                                                 | New signups blocked since 2026-05-15                                                      | Use Kiro                                       |

Kiro enterprise usage can be exported as reports and OpenTelemetry metrics. Kiro tool calls can be logged with [AWS CloudTrail](../observability/cloudtrail.md).

## DVA-C03 notes

- DVA-C02 skills 1.1.11 ("Use Amazon Q Developer to assist with development") and 3.3.6 ("Use Amazon Q Developer to generate automated tests") named the product. DVA-C03 rewrites them as tool-neutral skills (1.1.9, 3.2.5) and adds three more (3.3.9, 4.1.5, 4.3.6).
- The DVA-C03 in-scope list has Kiro and does not have Amazon Q Developer. The September 2026 AWS Training and Certification blog preview listed "Amazon Q" among new in-scope services, but the published exam guide lists Amazon Quick instead.
- "Spec-driven code generation" in skill 1.1.9 is a Kiro concept. Amazon Q Developer had no spec workflow, so DVA-C02 material does not cover it.
- Steering, hooks, MCP configuration, permission modes, Kiro Web, and autonomous mode are absent from DVA-C02 material.
- The exam guide does not say which Kiro features are tested or how deeply. Skill wording points to concepts (spec, review, completion, refactoring, security scan, test generation), so expect scenario matching more than file syntax.
- Because exam questions are written months before delivery, a question could still describe a capability that Amazon Q Developer and Kiro share (chat, test generation). Answer by capability, not by brand.
- Kiro retired Tab Autocomplete in IDE 1.7.54 (2026-12-17), so inline code suggestions no longer appear as you type. The exam guide still names "intelligent code completion" in skill 1.1.9. A question on it describes the capability that Amazon Q Developer inline suggestions provide in the IDE plugins.
- AWS re:Invent 2026 (2026-11-30 to 2026-12-04) added a shared Kiro Crew workspace for teams, a Kiro and AWS Quick integration with a shared license, and the Amazon Ergo open-weight coding model in Kiro. None of these is in the exam guide.
- Kiro changes fast. Names such as Autopilot (now Accept file changes) and Kiro autonomous agent (now autonomous mode in Kiro Web) changed within a year.

## Facts and numbers

| Item                                          | Value           | Notes                                                     |
| --------------------------------------------- | --------------- | --------------------------------------------------------- |
| Kiro general availability                     | 2025-11-17      | Preview started July 2025                                 |
| Amazon Q Developer new signups blocked        | 2026-05-15      | Existing Pro subscriptions can still add users            |
| Amazon Q Developer IDE plugins end of support | 2027-04-30      | Includes paid subscriptions and code transformation       |
| Kiro Free credits                             | 50 per month    | No add-on credits                                         |
| Kiro Pro credits                              | 1,000 per month | Add-on credits available                                  |
| Hook command timeout                          | 60 seconds      | Default, `0` disables                                     |
| Spec files                                    | 3               | `requirements.md` or `bugfix.md`, `design.md`, `tasks.md` |
| Steering inclusion modes                      | 4               | `always`, `fileMatch`, `manual`, `auto`                   |
| Permission modes                              | 3               | Supervised, Accept file changes, Approve for me           |
| AWS assistant conversation retention          | 90 days         | Up to 80 saved conversations                              |

## Exam traps and tips

- **Team wants requirements, a design, and a task list agreed before the agent writes code.** Spec-driven development with Kiro specs. Inline completion or free chat is the distractor.
- **Agent keeps using the wrong library and naming style.** Add a steering file (`tech.md`, `structure.md`). Repeating the instruction in each prompt does not scale.
- **Run the linter and unit tests every time the agent changes a file.** A hook with a `PostFileSave` trigger and a `command` action. A steering file only gives guidance and does not execute anything.
- **Rules for API handlers should load only when editing API files.** Steering with `inclusion: fileMatch` and a `fileMatchPattern`.
- **Fix a bug in a critical path without changing other behavior.** A Bugfix Spec. It records unchanged behavior and generates regression tests.
- **Generate tests and review code inside the pipeline with no human at the keyboard.** Kiro CLI with `--no-interactive` and an API key. The IDE cannot run in CI.
- **New developer on a sensitive code base wants to approve every change.** Supervised mode. Accept file changes (Autopilot) applies edits without asking.
- **Agent must query an internal ticket system.** Add an MCP server in `.kiro/settings/mcp.json`. Pasting ticket text into chat is manual and stale.
- **Company still uses the Amazon Q Developer plugin and asks what to plan for.** Migrate to Kiro before 2027-04-30. Java and .NET transformations move to AWS Transform.
- **A question mentions "Amazon Q Developer in the console" for resource questions.** The current name is AWS assistant. IAM policies keep the `q` prefix.
- **Agent must not read `.env` files.** `.kiroignore` or a deny permission rule. A steering instruction is advice to the model, not an access control.

## Compared with

| Tool                             | Purpose                                                         | Status                                                                           |
| -------------------------------- | --------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Kiro                             | Agentic development: specs, steering, hooks, MCP, IDE, CLI, web | Current, in scope for DVA-C03                                                    |
| Amazon Q Developer (IDE plugins) | Completions, chat, agentic coding, reviews, tests               | End of support 2027-04-30, in scope for DVA-C02 only                             |
| AWS assistant                    | Chat in the AWS console about resources, costs, and errors      | Current, formerly Amazon Q Developer in the console                              |
| AWS Transform                    | Large-scale code and infrastructure modernization               | Current, takes over Q Developer transformations                                  |
| Amazon Bedrock                   | API to call foundation models from your application             | Current, not a coding assistant                                                  |
| Amazon Q Business                | Enterprise assistant over company data                          | Separate product, not a developer tool. Closed to new customers since 2026-06-30 |

| Kiro mechanism  | Is it enforced                          | Use for                           |
| --------------- | --------------------------------------- | --------------------------------- |
| Steering        | No, it is context for the model         | Conventions and project knowledge |
| Hook            | Yes, it runs every time the event fires | Automation and gates              |
| Permission rule | Yes                                     | Allow, ask, or deny capabilities  |
| Spec            | Process, with approval gates            | Planned features and bug fixes    |

## References

- [Kiro documentation index](https://kiro.dev/llms.txt)
- [How Kiro works](https://kiro.dev/docs/how-kiro-works)
- [Kiro specs](https://kiro.dev/docs/specs)
- [Kiro feature specs](https://kiro.dev/docs/specs/feature-specs)
- [Kiro bugfix specs](https://kiro.dev/docs/specs/bugfix-specs)
- [Kiro correctness with property-based tests](https://kiro.dev/docs/specs/correctness)
- [Kiro steering](https://kiro.dev/docs/steering)
- [Kiro hooks](https://kiro.dev/docs/hooks)
- [Kiro hook types](https://kiro.dev/docs/hooks/types)
- [Kiro MCP configuration](https://kiro.dev/docs/mcp/configuration)
- [Kiro permission modes](https://kiro.dev/docs/ide/chat/autopilot)
- [Kiro built-in agents](https://kiro.dev/docs/custom-agents/built-in)
- [Kiro CLI](https://kiro.dev/docs/cli)
- [Kiro CLI headless mode](https://kiro.dev/docs/cli/headless)
- [Kiro Web](https://kiro.dev/docs/web)
- [Kiro autonomous mode](https://kiro.dev/docs/web/autonomous-mode)
- [Kiro authentication](https://kiro.dev/docs/getting-started/authentication)
- [Kiro billing](https://kiro.dev/docs/billing)
- [Kiro data protection](https://kiro.dev/docs/privacy-and-security/data-protection)
- [Kiro code references](https://kiro.dev/docs/privacy-and-security/code-references)
- [Migrating from Amazon Q Developer to Kiro](https://kiro.dev/docs/upgrade-guides/migrating-from-q-developer)
- [Upgrading from Amazon Q Developer CLI](https://kiro.dev/docs/upgrade-guides/migrating-from-q)
- [Kiro general availability blog post](https://kiro.dev/blog/general-availability/)
- [Amazon Q Developer IDE plugins end of support](https://docs.aws.amazon.com/amazonq/latest/qdeveloper-ug/q-developer-ide-end-of-support.html)
- [Amazon Q Developer end of support announcement](https://aws.amazon.com/blogs/devops/amazon-q-developer-end-of-support-announcement/)
- [What is Amazon Q Developer](https://docs.aws.amazon.com/amazonq/latest/qdeveloper-ug/what-is.html)
- [Amazon Q Developer document history (Amazon CodeWhisperer merge)](https://docs.aws.amazon.com/amazonq/latest/qdeveloper-ug/doc-history.html)
- [Reviewing code with Amazon Q Developer](https://docs.aws.amazon.com/amazonq/latest/qdeveloper-ug/code-reviews.html)
- [Amazon Q Developer service improvement](https://docs.aws.amazon.com/amazonq/latest/qdeveloper-ug/service-improvement.html)
- [What is the AWS assistant](https://docs.aws.amazon.com/assistant/latest/userguide/what-is.html)
- [Amazon CodeGuru Reviewer availability change](https://docs.aws.amazon.com/codeguru/latest/reviewer-ug/codeguru-reviewer-availability-change.html)
- [September 2026 AWS Training and Certification blog (DVA-C03 preview)](https://aws.amazon.com/blogs/training-and-certification/september-2026-new-offerings/)
