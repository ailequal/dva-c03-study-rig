---
title: Amazon Quick (AWS Quick)
category: ai
subjects: [Amazon Quick, AWS Quick]
outline: ["1.1.10", "2.3.1", "2.3.2", "2.3.4"]
priority: medium
last_verified: 2026-12-24
recheck_days: 30
---

# Amazon Quick (AWS Quick)

Amazon Quick is an AI workspace for business users: chat agents that answer from company data, research reports, workflow automation, small web apps, and business intelligence (BI) dashboards in one service. The DVA-C03 exam guide lists "Amazon Quick" as in scope and "Amazon Quick Sight" as out of scope. On 2026-11-09 AWS renamed the service to AWS Quick, so documentation now says AWS Quick while the exam guide still says Amazon Quick.

## Core concepts

- **Chat.** The main interface. A user asks a question or gives an instruction in natural language.
- **Agent.** A configurable assistant with instructions, knowledge sources, and tools. "Quick" is the built-in system agent. Users can create custom agents.
- **Space.** A container that groups the resources an agent draws on: files, dashboards, datasets, knowledge bases, and connectors. Spaces are shared with a team.
- **Knowledge base.** External content indexed for retrieval, for example from Amazon S3, SharePoint, Confluence, Google Drive, or a web crawler.
- **Connector (action connector).** Lets an agent read from or act in an external system. A developer builds one from an OpenAPI specification or an MCP server.
- **Extension.** Quick embedded inside another application: Chrome, Slack, Microsoft Teams, Microsoft 365.
- **Permission inheritance.** An agent can access only the content and actions that the current user can access. Two users of the same agent can get different answers.

### Features inside Quick

| Feature         | What it does                                                              | Typical user                           |
| --------------- | ------------------------------------------------------------------------- | -------------------------------------- |
| Chat and agents | Answers questions and takes actions over connected data                   | Everyone                               |
| Quick Research  | Produces an in-depth report with citations from web and company data      | Analysts                               |
| Quick Flows     | Automates a repetitive task described in natural language                 | Business users                         |
| Quick Automate  | Orchestrates end-to-end processes with agents and human-in-the-loop steps | Power users                            |
| Quick Index     | Connects and indexes documents so answers are grounded in company data    | Administrators                         |
| Apps in Quick   | Builds an interactive web app from a description                          | Business users                         |
| Quick Sight     | Dashboards, datasets, SPICE, embedded analytics                           | BI authors (out of scope for the exam) |

### Name lineage

| Date              | Name                                                      |
| ----------------- | --------------------------------------------------------- |
| Before 2025-10-09 | Amazon QuickSight (BI only)                               |
| 2025-10-09        | Amazon Quick Suite. The BI part became Amazon Quick Sight |
| March 2026        | Amazon Quick                                              |
| 2026-11-09        | AWS Quick. The BI part is AWS Quick Sight                 |

The technical identifiers did not change. API calls, ARNs, IAM actions, and CLI commands still use the `quicksight` prefix. Existing QuickSight APIs, SDKs, and integrations work without changes.

## Features and configuration

### How a developer meets Quick

A developer does not usually build inside Quick. A developer makes application data and actions available to it.

- **Expose an API as a connector.** Provide an OpenAPI specification for a REST API. Quick registers the operations as actions that agents can call.
- **Expose tools through MCP.** Register a remote MCP server. Each tool on the server becomes an action. An [Amazon Bedrock AgentCore](bedrock-agentcore.md) gateway is one way to publish Lambda functions and APIs as an MCP server.
- **Provide knowledge.** Put documents in Amazon S3 and connect the bucket as a knowledge base, or bring an existing Amazon Bedrock managed knowledge base.
- **Provide structured data.** Connect databases and data lakes as datasets for Quick Sight (the BI side, out of scope).

### MCP integration details

- Only remote MCP servers are supported. Local `stdio` servers are not.
- Streamable HTTP is preferred over Server-Sent Events (SSE).
- The MCP server can be public, or private and reached through a Quick VPC connection.
- Authentication options: user OAuth (acts as the signed-in user), service-to-service OAuth (client ID and secret), a custom header (for example an API key), or none.
- Quick discovers the authorization server with OAuth 2.0 Protected Resource Metadata and supports Dynamic Client Registration. It uses PKCE with the S256 method.
- MCP integration requires an Enterprise subscription.
- An MCP operation has a fixed 5 minute timeout and fails with HTTP 424 when it exceeds it. Quick registers at most 100 tools per MCP server connection.
- Built-in MCP connectors sync tool changes automatically, twice a month. Custom MCP connectors do not: the owner chooses **Sync** (not supported over a VPC connection: delete and recreate the connector).

### Access and sign-up

| Path                   | Identity                                                | AWS account needed                          |
| ---------------------- | ------------------------------------------------------- | ------------------------------------------- |
| `aws.com/quick`        | Email or social sign-in (Google, Apple, Amazon, GitHub) | No. Free, Plus, and Max plans               |
| AWS Management Console | AWS IAM Identity Center or IAM federation               | Yes. Per-user subscriptions on the AWS bill |

- A console sign-up starts with a 30 day free trial for 25 users. A new `aws.com/quick` account gets 30 days of Plus at no cost.
- Administrators control which agents, connectors, web search, and guardrails users get.

### Surfaces

Quick runs in the cloud and is used from the web, a desktop application, mobile, and the extensions listed above. Conversations and agents follow the user across surfaces. The desktop application can also use local files and local MCP servers.

## Integrations and patterns

- **Internal API to business users.** REST API on [API Gateway](../networking/api-gateway.md), described with OpenAPI, registered as a Quick connector. Users trigger the API from chat.
- **Existing Lambda tools to Quick.** Lambda functions behind an AgentCore gateway, exposed as MCP, registered in Quick.
- **Company documents.** Files in [Amazon S3](../storage/s3.md) indexed as a Quick knowledge base. Answers cite the source.
- **Chat where people work.** Extensions bring the same agents into Slack, Teams, and Microsoft 365.
- **Amazon Q Business.** An existing Amazon Q Business index can be reused in Quick (bring your own index).

## Security

Quick's own documentation frames agent risk with two conditions that must both hold for harm: the assistant reads content from outside your trust boundary, and the assistant can take a consequential action. Reducing either one reduces exposure. This is the same idea behind skill 2.3.4.

- **Access.** Console deployments use IAM Identity Center or IAM federation. Users, groups, and roles inside Quick decide who can use which space, agent, and connector.
- **Least privilege for connectors.** With user OAuth, an action runs as the signed-in user. With service-to-service credentials, every user acts with the same service identity, so scope that identity narrowly.
- **Untrusted content.** Knowledge base documents, web search results, connector responses, and MCP tool output can carry prompt injection. Limit which agents combine untrusted reading with write actions.
- **Human in the loop.** Quick Automate supports human approval steps for sensitive actions (the human-in-the-loop task center). On desktop, each tool can be set to **Always allow**, **Ask each time**, or **Always deny**. On-demand actions in the web experience run without a per-action prompt.
- **Automated workflows.** Scheduled or event-triggered workflows authenticate at service level, not as the user who created them. They can reach anything the service credential allows.
- **Data use.** Quick does not use customer data to train or improve the underlying large language models.
- **Encryption.** Data is encrypted in transit and at rest. Customer managed AWS KMS keys are supported, with some feature limits (chat memory is not available with customer managed keys).
- **Private connectivity.** A VPC connection reaches private data sources and private MCP servers.
- **Audit.** AWS CloudTrail records Quick API activity.

## Monitoring and troubleshooting

| Symptom                                             | Cause                                                                       | Fix                                                       |
| --------------------------------------------------- | --------------------------------------------------------------------------- | --------------------------------------------------------- |
| Agent cannot see a document                         | The user lacks access to the space or knowledge base                        | Share the space or fix source permissions                 |
| Two users get different answers from the same agent | Permission inheritance                                                      | Expected behavior                                         |
| MCP server cannot be registered                     | Server is local `stdio`, or OAuth metadata is unreachable                   | Use a remote server, or add an auth-server VPC connection |
| Action fails with an authorization error            | User has not completed OAuth consent, or the service credential lacks scope | Re-authenticate or widen the scope                        |
| IAM policy written for "Quick" has no effect        | Actions still use the `quicksight` prefix                                   | Use `quicksight:` actions                                 |

## DVA-C03 notes

- Amazon Quick is new in DVA-C03. DVA-C02 listed Amazon Quick Sight only, as out of scope, and it remains out of scope in DVA-C03.
- The exam guide does not explain what a developer is expected to do with Amazon Quick, and no skill names it. The September 2026 AWS Training and Certification blog preview listed "Amazon Q" as a new in-scope service where the published guide lists "Amazon Quick". Official sources do not say how the exam tests this service.
- The most defensible reading: recognize what Quick is, tell it apart from Bedrock, AgentCore, Kiro, and Quick Sight, and know the developer touch points (connectors from OpenAPI or MCP, knowledge sources, identity and permissions).
- The rename to AWS Quick happened three weeks before DVA-C03 went live. Exam questions use the names in the exam guide, so read "Amazon Quick" and "AWS Quick" as the same service.
- re:Invent 2026 (2026-11-30 to 2026-12-04) added Kiro integration with a shared Kiro and Quick license (plan in the Quick desktop app, hand the build to Kiro), and Quick Docs in preview. None of them changes the developer touch points above.

## Facts and numbers

| Item                            | Value             | Notes                         |
| ------------------------------- | ----------------- | ----------------------------- |
| Free trial at console sign-up   | 30 days, 25 users | Then paid subscription        |
| MCP transport                   | Remote only       | No `stdio` except desktop app |
| OAuth PKCE method               | S256              | For MCP connectors            |
| MCP operation timeout           | 5 minutes         | Fixed. Fails with HTTP 424    |
| Tools per MCP server connection | 100               | Only the first 100 register   |
| API and IAM prefix              | `quicksight`      | Unchanged by the renames      |

The exam guide gives no numbers for this service. No Quick quota is likely to decide a developer-level answer.

## Exam traps and tips

- **Business analysts need a no-code assistant that answers from company documents and triggers workflows.** Amazon Quick. Amazon Bedrock is the distractor: it is an API for developers, not a workspace for business users.
- **Developers need an AI agent that writes and reviews code.** Kiro. Amazon Quick is not a development tool.
- **An application must call a foundation model from Lambda.** Amazon Bedrock `Converse`. Quick has no role in application inference.
- **Give Quick agents the ability to create a ticket through an internal REST API.** Register the API as a connector from its OpenAPI specification, or expose it as a remote MCP server. Do not grant users direct database access.
- **A question asks only for dashboards, datasets, or embedded analytics.** That is Amazon Quick Sight, which is out of scope, so it is not the tested answer.
- **Agent must not act beyond what the user may do.** Use user OAuth on the connector so actions run as the signed-in user. A shared service credential gives every user the same rights.
- **Old material mentions Amazon QuickSight or Amazon Quick Suite.** Same lineage. QuickSight is now the Quick Sight feature inside Quick.

## Compared with

| Service                              | Audience          | Purpose                                                                          | DVA-C03 scope |
| ------------------------------------ | ----------------- | -------------------------------------------------------------------------------- | ------------- |
| Amazon Quick (AWS Quick)             | Business users    | AI workspace: chat agents, research, automation, apps                            | In scope      |
| Amazon Quick Sight (AWS Quick Sight) | BI authors        | Dashboards and analytics inside Quick                                            | Out of scope  |
| Amazon Bedrock                       | Developers        | API access to foundation models                                                  | In scope      |
| Amazon Bedrock AgentCore             | Developers        | Run and govern custom agents                                                     | In scope      |
| Kiro                                 | Developers        | AI-assisted software development                                                 | In scope      |
| Amazon Q Business                    | Business users    | Enterprise assistant over company data. Closed to new customers since 2026-06-30 | Not listed    |
| AWS assistant                        | AWS console users | Questions about AWS resources and costs                                          | Not listed    |

## References

- [What is AWS Quick](https://docs.aws.amazon.com/quick/latest/userguide/what-is.html)
- [How AWS Quick works](https://docs.aws.amazon.com/quick/latest/userguide/how-quicksuite-works.html)
- [Agents in AWS Quick](https://docs.aws.amazon.com/quick/latest/userguide/working-with-agents.html)
- [Work with integrations in AWS Quick](https://docs.aws.amazon.com/quick/latest/userguide/working-with-integrations.html)
- [Model Context Protocol integration in AWS Quick](https://docs.aws.amazon.com/quick/latest/userguide/mcp-integration.html)
- [OpenAPI integration in AWS Quick](https://docs.aws.amazon.com/quick/latest/userguide/openapi-integration.html)
- [AI and agent security in AWS Quick](https://docs.aws.amazon.com/quick/latest/userguide/ai-and-agent-security.html)
- [Data protection in AWS Quick](https://docs.aws.amazon.com/quick/latest/userguide/data-protection.html)
- [Setting up and signing in to AWS Quick](https://docs.aws.amazon.com/quick/latest/userguide/setting-up.html)
- [AWS News Blog: Amazon Quick Suite launch](https://aws.amazon.com/blogs/aws/reimagine-the-way-you-work-with-ai-agents-in-amazon-quick-suite)
- [AWS Business Intelligence Blog: QuickSight evolves to Quick Suite](https://aws.amazon.com/blogs/business-intelligence/reimagine-business-intelligence-amazon-quicksight-evolves-to-amazon-quick-suite)
- [AWS What's New: Amazon Quick is now AWS Quick (2026-11-09)](https://aws.amazon.com/about-aws/whats-new/2026/11/amazon-quick-aws-quick/)
- [AWS What's New: Quick Kiro integration and shared license](https://aws.amazon.com/about-aws/whats-new/2026/11/aws-quick-kiro-integration-shared-license/)
- [AWS What's New: Quick Docs (Preview)](https://aws.amazon.com/about-aws/whats-new/2026/11/aws-quick-docs-preview/)
- [DVA-C03 in-scope services](https://docs.aws.amazon.com/aws-certification/latest/developer-associate-03/dva-03-in-scope-services.html)
