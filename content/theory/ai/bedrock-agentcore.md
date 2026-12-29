---
title: Amazon Bedrock AgentCore
category: ai
subjects: [Amazon Bedrock AgentCore]
outline: ["1.1.10", "2.3.1", "2.3.4", "2.3.5"]
priority: high
last_verified: 2026-12-24
recheck_days: 30
---

# Amazon Bedrock AgentCore

Amazon Bedrock AgentCore is a set of managed services for deploying and operating AI agents: a serverless runtime, memory, a tool gateway, identity, policy, and observability. It works with any agent framework and any model. In DVA-C03 it appears in skill 1.1.10 (integrate managed AI services) and above all in skill 2.3.4 (secure AI agent interactions: tool-use authorization, session isolation, human-in-the-loop approval).

## Core concepts

- **Agent.** Code that runs a loop: call a model, let the model pick a tool, run the tool, pass the result back, repeat until done.
- **Tool.** A function or API that the agent can call. A tool call is where an agent can cause real side effects, so it is where authorization matters.
- **Model Context Protocol (MCP).** An open protocol that lets an agent discover tools (`tools/list`) and call them (`tools/call`) on an MCP server.
- **Agent-to-Agent (A2A).** An open protocol for one agent calling another.
- **Session.** One conversation or task for one user, identified by a session ID that the caller supplies.
- **Inbound auth.** Who is allowed to call the agent or the gateway.
- **Outbound auth.** How the agent or gateway gets credentials for the tools and services it calls.
- **Harness.** The agent loop itself plus the infrastructure around it. AgentCore offers a managed harness, or you bring your own loop and host it on Runtime.

The services are modular. You can use Gateway or Memory alone with an agent that runs on Lambda or Amazon ECS.

### Components today

| Component        | What it does                                                                                          |
| ---------------- | ----------------------------------------------------------------------------------------------------- |
| Runtime          | Serverless hosting for agent or tool code, one isolated microVM per session                           |
| Harness          | Managed agent loop defined by configuration (model, system prompt, tools)                             |
| Memory           | Short-term conversation events and long-term extracted memories                                       |
| Gateway          | Single endpoint that exposes APIs, Lambda functions, and MCP servers as tools                         |
| Identity         | Workload identities for agents, inbound JWT authorizer, outbound credential providers and token vault |
| Policy           | Deterministic rules, evaluated at the gateway before every tool call                                  |
| Code Interpreter | Sandbox for code that the agent writes (Python, JavaScript, TypeScript)                               |
| Browser          | Managed cloud browser for web automation                                                              |
| Observability    | Traces, metrics, and logs in Amazon CloudWatch, OpenTelemetry format                                  |
| Evaluations      | Automated scoring of agent sessions and traces                                                        |
| Optimization     | Recommendations and A/B tests for prompts and tool descriptions                                       |
| Registry         | AWS Agent Registry: catalog of agents, MCP servers, tools, and skills with an approval workflow       |
| Payments         | Agents pay for APIs with microtransactions, or accept payments through Amazon Pay, Stripe, or PayPal  |

The exam guide names the service but not its components. Runtime, Gateway, Identity, Policy, Memory, and Observability map directly to the examples in skills 2.3.4 and 2.3.5. Treat the rest as recognition-level.

## Features and configuration

### Runtime: what you deploy

- You package agent code as a container image in Amazon ECR, or deploy source directly (the CLI calls this a `CodeZip` runtime). The default CPU architecture is ARM64 (Graviton). Since November 2026, platform version V2 microVMs also accept x86_64 through `cpuConfigurations`.
- The container must follow the service contract for its protocol.

| Protocol | Default port | Path                                                  | Use                                        |
| -------- | ------------ | ----------------------------------------------------- | ------------------------------------------ |
| HTTP     | 8080         | `POST /invocations`, `GET /ping`, `/ws` for WebSocket | Agents called through `InvokeAgentRuntime` |
| MCP      | 8000         | `/mcp`                                                | Hosting an MCP tool server                 |
| A2A      | 9000         | `/`                                                   | Agent-to-agent calls                       |
| AG-UI    | 8080         | `/invocations`                                        | Interactive agent user interfaces          |

- `GET /ping` is the health check. A status of `HealthyBusy` tells Runtime that background work is running, so the session stays active.
- The AgentCore Python SDK wraps the contract:

```python
from bedrock_agentcore.runtime import BedrockAgentCoreApp

app = BedrockAgentCoreApp()

@app.entrypoint
def invoke(payload):
    question = payload.get("prompt", "")
    # Call your framework or the Bedrock Converse API here.
    return {"result": answer_for(question)}

if __name__ == "__main__":
    app.run()
```

- Runtime needs an IAM execution role. Its trust policy names the service principal `bedrock-agentcore.amazonaws.com`. The agent code gets this role's credentials, so the role defines what the agent can touch in AWS.
- Each update creates a new immutable version. The `DEFAULT` endpoint always points to the latest version. Named endpoints (for example `prod`) point to a version you choose and must be updated explicitly. This is the AgentCore equivalent of Lambda versions and aliases.
- Two compute types exist: microVMs (serverless, default) and Instances (AWS managed Amazon EC2 in your account, for multi-day sessions or GPUs).
- MicroVM runtimes have a platform version, V1 or V2. Since December 2026 new runtimes use V2 by default. Existing runtimes keep their version.

### Deploying with the AgentCore CLI

The AgentCore CLI is a Node.js tool (Node.js 20.12 or later). Under the hood it provisions resources with AWS CDK constructs.

```bash
npm install -g @aws/agentcore
agentcore create --name MyProject --template agent-python-strands
cd MyProject
agentcore dev            # run the runtime locally
agentcore deploy         # provision and deploy
agentcore status
agentcore invoke --runtime agent --payload '{"prompt":"Hello"}'
```

- Project configuration lives in `agentcore/agentcore.json`. A managed harness is configured in `harness.yaml`.
- Other interfaces: the AWS SDK and AWS CLI (`bedrock-agentcore-control` for the control plane, `bedrock-agentcore` for the data plane), the console, and an AgentCore MCP server for coding assistants such as Kiro.
- Tutorials from 2025 use a Python starter toolkit with `agentcore configure` and `agentcore launch`. The current documentation uses the Node.js CLI shown above. The starter toolkit CLI is no longer supported, and its `agentcore` command can shadow the new one until you run `pip uninstall bedrock-agentcore-starter-toolkit`.

### Invoking an agent

```python
import json, uuid, boto3

client = boto3.client("bedrock-agentcore")
session_id = f"user-42-{uuid.uuid4()}"          # at least 33 characters

response = client.invoke_agent_runtime(
    agentRuntimeArn="arn:aws:bedrock-agentcore:eu-west-1:111122223333:runtime/support_agent-AbCdEf",
    qualifier="prod",                            # endpoint name, DEFAULT if omitted
    runtimeSessionId=session_id,
    payload=json.dumps({"prompt": "Where is my order?"}).encode(),
)
for line in response["response"].iter_lines():
    print(line.decode("utf-8"))
```

- The operation is `InvokeAgentRuntime` on the data plane. The caller needs `bedrock-agentcore:InvokeAgentRuntime`.
- The payload is binary, up to 100 MB. The response is a stream (`text/event-stream`) or JSON.
- Reuse the same `runtimeSessionId` to continue a conversation. Use a new one per user and per conversation.
- `InvokeAgentRuntimeCommand` runs a shell command in the same session, for example to run tests.
- If the runtime uses JWT inbound auth, you cannot call it with the AWS SDK. Send an HTTPS request with the bearer token.

### Session isolation

- Each session gets a dedicated microVM with its own CPU, memory, and filesystem. When the session ends, the microVM is terminated and its memory is sanitized. One user's session cannot read another's data.
- Session state in memory or on disk is ephemeral by default. Use AgentCore Memory for data that must outlive the session, or configure session storage for files.
- A session stops after 15 minutes idle (default) or after its maximum lifetime of 8 hours on microVMs. `StopRuntimeSession` stops it explicitly. The next call with the same ID provisions a new microVM.
- Your backend must map users to session IDs. On platform version V2 microVMs, session pinning binds a session to the user who created it and rejects other users with `AccessDeniedException`. On V1 and on Instances, AgentCore does not enforce that mapping.
- On V2, the credentials vended to a session carry the context keys `aws:AgentCoreRuntimeSourceSid` (session ID) and `aws:AgentCoreRuntimeSourceArn`. Use them in the execution role policy to scope each session to its own S3 prefix or DynamoDB items.

### Inbound auth

| Method           | How the caller authenticates                                                                       | Notes                                                           |
| ---------------- | -------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| IAM (SigV4)      | AWS credentials and an IAM policy                                                                  | Default, no extra configuration                                 |
| JWT bearer token | Token from an OpenID Connect identity provider such as Amazon Cognito, Okta, or Microsoft Entra ID | Configure discovery URL, allowed audiences, clients, and scopes |

- A runtime supports IAM or JWT inbound auth, not both at the same time.
- With SigV4 you can pass an end-user ID in the `X-Amzn-Bedrock-AgentCore-Runtime-User-Id` header. That needs the extra action `bedrock-agentcore:InvokeAgentRuntimeForUser`. AgentCore does not verify the header value, so grant the action only to trusted backends and derive the ID from the authenticated principal.
- The JWT path validates issuer, signature, and expiry. AWS recommends it for production when an identity provider exists.

### Outbound auth with AgentCore Identity

- Every runtime gets a workload identity automatically.
- A credential provider stores how to reach a third-party service: an OAuth 2.0 client or an API key. Secrets sit in the AgentCore token vault, not in agent code or prompts.
- OAuth has two flows. User federation (three-legged, `USER_FEDERATION`) acts on behalf of a signed-in user after that user consents. Machine-to-machine (two-legged) acts as the agent itself.
- The agent exchanges its workload access token for the resource token at call time. The Python SDK hides this behind decorators:

```python
from bedrock_agentcore.identity.auth import requires_access_token

@requires_access_token(
    provider_name="google-calendar",
    scopes=["https://www.googleapis.com/auth/calendar.readonly"],
    auth_flow="USER_FEDERATION",
)
async def list_events(*, access_token: str):
    ...
```

- Tokens are bound to the agent identity and the user ID, so one user's token is never used for another user.

### Gateway: tools behind one endpoint

- A gateway is a managed MCP endpoint. Each target becomes one or more tools.
- MCP target types: Lambda functions, OpenAPI specifications, Smithy models, API Gateway REST APIs, existing MCP servers, and built-in integrations.
- HTTP targets pass traffic straight through to another agent or service. Inference targets route model requests to model providers.
- Inbound authorizer types: `CUSTOM_JWT`, `AWS_IAM`, `AUTHENTICATE_ONLY`, and `NONE`. `NONE` is for development only.
- Outbound: Lambda and Smithy targets use the gateway execution role. OpenAPI and MCP server targets use a credential provider (API key or OAuth), SigV4, or no auth.
- Semantic tool search lets an agent find the right tool among many without loading every tool definition into the prompt.

### Policy: tool-use authorization

- A policy engine holds policies and is attached to a gateway. The gateway intercepts every tool call and asks the engine before it runs the tool.
- Policies are written in Cedar, or generated from natural language and then validated. A newer compatible language, Dogwood, adds conditions on session history and on guardrail scores.
- Semantics: default deny, and `forbid` wins over `permit`.
- Modes: `ENFORCE` blocks denied calls. `LOG_ONLY` evaluates and logs but lets every call through.
- Enforcement happens outside the agent code, so a prompt injection that changes the model's behavior cannot change the rule.

```cedar
permit(principal,
  action == AgentCore::Action::"RefundTarget___process_refund",
  resource == AgentCore::Gateway::"<gateway-arn>")
when {
  context.input.amount < 1000
};
```

- The principal is `AgentCore::OAuthUser` (from the JWT `sub` claim) or `AgentCore::IamEntity` (from the caller's IAM identity).
- A policy that names specific tool actions must name a specific gateway ARN as the resource. A policy with an unconstrained action uses the type test `resource is AgentCore::Gateway`. A bare wildcard resource is rejected.

### Human-in-the-loop approval

- In the managed harness, an inline function tool runs on the client side. When the model calls it, the harness pauses and returns the tool call to your application. Your code asks a person, then sends the result back. This is the return-of-control pattern.
- Temporal policies can require that an approval step happened earlier in the same session before a sensitive tool is allowed.
- AgentCore Browser has a live view so a person can watch or take over a browser session.

### Memory

- Short-term memory stores raw conversation turns as events with `CreateEvent`, keyed by actor ID and session ID.
- Long-term memory is extracted asynchronously by strategies: semantic facts, summaries, user preferences, and episodic memories.
- Scope memory by actor ID so that one user's memories are not returned to another.

### Built-in tools

- Code Interpreter runs model-written code in a sandbox. Default execution time is 15 minutes, extendable to 8 hours. Inline file upload is up to 100 MB.
- Browser sessions default to 15 minutes and can run up to 8 hours. Sessions are isolated and ephemeral. Custom browsers support session recording to Amazon S3.

## Integrations and patterns

- **Frameworks.** Runtime hosts agents written with Strands Agents, LangGraph, CrewAI, LlamaIndex, the OpenAI Agents SDK, or no framework. Strands Agents is on the DVA-C03 out-of-scope list as a product, so expect questions about the AgentCore service, not about framework code.
- **Models.** The agent can call models on Amazon Bedrock or outside it. See [Amazon Bedrock](bedrock.md).
- **Existing APIs as tools.** Put a [Lambda](../compute/lambda.md) function or an [API Gateway](../networking/api-gateway.md) REST API behind Gateway instead of rewriting it as an MCP server.
- **Identity providers.** [Amazon Cognito](../security/cognito.md) user pools are the common JWT issuer for inbound auth.
- **Front a runtime with a gateway.** The gateway becomes the single entry point, which adds policy checks, Bedrock Guardrails, and unified logs outside the agent environment.
- **Bedrock Agents Classic.** AWS points Agents Classic users to AgentCore. Action groups map to gateway tools, the `AMAZON.CodeInterpreter` action group maps to Code Interpreter, return of control maps to inline function tools, and agent memory maps to AgentCore Memory.
- **Step Functions.** A managed harness can be called from a [Step Functions](../integration/step-functions.md) state.

## Security

- **Least-privilege execution role.** The agent can do whatever its execution role allows. Scope it to the exact tables, buckets, and models it needs.
- **Caller permissions.** Grant `bedrock-agentcore:InvokeAgentRuntime` on specific runtime ARNs. Deny `bedrock-agentcore:InvokeAgentRuntimeForUser` where user-ID delegation is not needed.
- **Managed policy.** `BedrockAgentCoreFullAccess` is broad and includes `GetWorkloadAccessTokenForUserId`. Do not attach it to application roles.
- **Resource-based policies** are supported on runtimes for cross-account access.
- **Secrets.** Keep third-party credentials in AgentCore Identity credential providers or [Secrets Manager](../security/secrets-manager-parameter-store.md), never in the system prompt or environment variables in plain text.
- **Network.** Runtime can attach to your VPC. Interface VPC endpoints: `com.amazonaws.region.bedrock-agentcore` (data plane), `com.amazonaws.region.bedrock-agentcore-control` (control plane), and `com.amazonaws.region.bedrock-agentcore.gateway`.
- **Gateway policy mode.** Anyone with `bedrock-agentcore:UpdateGateway` can switch a gateway from `ENFORCE` to `LOG_ONLY`. Restrict that action.

The full treatment of skill 2.3.4 is in [AI security](ai-security.md).

## Monitoring and troubleshooting

- AgentCore Observability sends traces, spans, metrics, and logs to Amazon CloudWatch. Telemetry uses the OpenTelemetry format. Built-in metrics include session count, latency, token usage, and error rates.
- AWS CloudTrail records API activity for Gateway and Registry. Gateway tool calls can be logged as data events.
- Policy decisions are logged to CloudWatch, which lets you run in `LOG_ONLY` first and review what would be denied.

| Symptom                                   | Cause                                                                                   | Fix                                                        |
| ----------------------------------------- | --------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| `AccessDeniedException` on invoke         | Missing `bedrock-agentcore:InvokeAgentRuntime`, or a different user on a pinned session | Fix the IAM policy, or use the session's own user identity |
| `ResourceNotFoundException`               | Wrong runtime ARN or endpoint qualifier                                                 | Check the ARN and endpoint name                            |
| `ValidationException`                     | Session ID shorter than 33 characters, or malformed payload                             | Fix the request                                            |
| `ThrottlingException`                     | Request rate above quota                                                                | Exponential backoff and retry                              |
| `RetryableConflictException` (HTTP 409)   | Second operation while the session is being provisioned or torn down                    | Retry with short backoff. SDKs retry by default            |
| Agent forgets earlier turns               | New session ID on each call, or session expired                                         | Reuse the session ID, persist with Memory                  |
| Tool call denied unexpectedly             | Policy engine in `ENFORCE` and no matching `permit`                                     | Check the policy action and resource                       |
| SDK call fails on a JWT-protected runtime | SDK signs with SigV4                                                                    | Call over HTTPS with the bearer token                      |

## DVA-C03 notes

- Amazon Bedrock AgentCore is new in DVA-C03. No DVA-C02 material covers it.
- Skill 2.3.4 uses three examples that match AgentCore features by name: tool-use authorization (Policy and Gateway), session isolation (Runtime), and human-in-the-loop approval flows.
- AgentCore reached general availability in October 2025 and has added Harness, Policy, Evaluations, Optimization, Registry, and Payments since. Study material from 2025 shows a shorter component list.
- The registry is now named AWS Agent Registry and has its own `agent-registry` API namespace (August 2026). Older material calls it AgentCore Registry.
- Around AWS re:Invent 2026 (December 2026), AgentCore added fleet cost and usage views in AWS Agent Registry and agent and workload identity, both in preview, and third-party guardrail providers in Policy. Previews are not exam content.
- The exam guide does not list AgentCore API operations or components. Which details the exam tests is not published. Prioritize the security concepts in skill 2.3.4 over CLI syntax.
- Strands Agents is explicitly out of scope. AgentCore documentation uses it in examples, but the exam should not ask about the framework itself.
- "Design AI safety frameworks" and "implement AI governance" are out-of-scope job tasks. Applying an existing policy engine or authorizer to an agent is in scope. Designing the organization's agent governance model is not.

## Facts and numbers

| Item                         | Value                                             | Notes                                         |
| ---------------------------- | ------------------------------------------------- | --------------------------------------------- |
| `InvokeAgentRuntime` payload | 100 MB                                            | Request and response                          |
| Synchronous request timeout  | 15 minutes                                        | Hard limit                                    |
| Streaming maximum duration   | 60 minutes                                        | Response stream or WebSocket                  |
| Session idle timeout         | 15 minutes                                        | Default, set with `idleRuntimeSessionTimeout` |
| Session maximum lifetime     | 8 hours                                           | microVMs. Up to 14 days on Instances          |
| Session ID length            | 33 characters minimum                             | Use a UUID plus a prefix                      |
| Container image size         | 2 GB (V1), 10 GB (V2)                             | Compressed                                    |
| Hardware per session         | 2 vCPU, 8 GB default                              | Up to 8 vCPU, 32 GB on V2                     |
| Active sessions per account  | 5,000 in us-east-1 and us-west-2, 2,500 elsewhere | Adjustable                                    |
| Data plane request rate      | 1,000 TPS per account                             | Shared across data plane APIs, adjustable     |
| Gateway tool call payload    | 6 MB                                              | Adjustable                                    |
| Gateway tool-call rate       | 2,000 TPS per gateway and per account             | Adjustable. Was 200 before November 2026      |
| HTTP protocol port           | 8080                                              | MCP 8000, A2A 9000                            |

## Exam traps and tips

- **Each user's agent conversation must be isolated from every other user's.** AgentCore Runtime with a unique `runtimeSessionId` per user. Each session runs in its own microVM. A shared Lambda execution environment is the distractor.
- **An agent must not issue refunds above a limit, even if a user tricks the model.** Policy in AgentCore attached to the gateway in `ENFORCE` mode. Adding the rule to the system prompt is not deterministic.
- **A sensitive action must wait for a person to approve.** Human-in-the-loop: an inline function tool (return of control) that pauses the agent, or an approval condition in policy. Not a guardrail content filter.
- **The agent calls a third-party API on behalf of the signed-in user.** AgentCore Identity with an OAuth credential provider and the user federation flow. Not a shared API key in an environment variable.
- **Existing Lambda functions must become agent tools without rewriting.** Add them as AgentCore Gateway targets. Gateway translates MCP to Lambda invocations.
- **End users sign in with Amazon Cognito and call the agent directly.** Configure JWT inbound auth with the user pool discovery URL. IAM SigV4 would require AWS credentials on the client.
- **The agent must remember user preferences next week.** AgentCore Memory long-term memory. Session state in the microVM is gone when the session ends.
- **New prompt version must be tested before production traffic sees it.** Deploy a new runtime version and point a named endpoint at it. `DEFAULT` moves to the newest version automatically.
- **Team wants to see what a policy would block before turning it on.** `LOG_ONLY` mode, then switch to `ENFORCE`.
- **New agent project, which service.** Amazon Bedrock AgentCore. Bedrock Agents Classic is closed to new customers.

## Compared with

| Topic            | Amazon Bedrock AgentCore                              | Amazon Bedrock Agents Classic                              | Lambda                                          |
| ---------------- | ----------------------------------------------------- | ---------------------------------------------------------- | ----------------------------------------------- |
| Status           | Current                                               | Maintenance mode, closed to new customers since 2026-07-30 | Current                                         |
| Agent loop       | Yours (Runtime) or managed (harness)                  | Managed                                                    | Yours                                           |
| Model            | Any, in or outside Bedrock                            | Bedrock models                                             | Any                                             |
| Isolation        | microVM per session                                   | Managed                                                    | Execution environment reused across invocations |
| Maximum run time | 8 hours per session on microVMs, 14 days on Instances | Managed                                                    | 30 minutes per invocation                       |
| Tools            | Gateway targets, MCP                                  | Action groups                                              | Your code                                       |
| Invoke API       | `InvokeAgentRuntime`                                  | `InvokeAgent`                                              | `Invoke`                                        |

| Control             | Decides                                           | Type          |
| ------------------- | ------------------------------------------------- | ------------- |
| IAM execution role  | Which AWS resources the agent can reach           | Deterministic |
| Policy in AgentCore | Which tools, with which arguments, for which user | Deterministic |
| Bedrock Guardrails  | Whether text content is acceptable                | Probabilistic |

## References

- [What is Amazon Bedrock AgentCore](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/what-is-bedrock-agentcore.html)
- [Release notes for Amazon Bedrock AgentCore (general availability, October 2025)](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/release-notes.html)
- [Get started with AgentCore (AgentCore CLI and the older starter toolkit)](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/agentcore-get-started-cli.html)
- [Bedrock AgentCore starter toolkit repository (no longer supported notice)](https://github.com/aws/bedrock-agentcore-starter-toolkit)
- [AgentCore Runtime](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/agents-tools-runtime.html)
- [Runtime service contract](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/runtime-service-contract.html)
- [Use isolated sessions for agents](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/runtime-sessions.html)
- [Invoke an AgentCore Runtime agent](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/runtime-invoke-agent.html)
- [Runtime versioning and endpoints](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/agent-runtime-versioning.html)
- [Inbound Auth and Outbound Auth](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/runtime-oauth.html)
- [IAM permissions for AgentCore Runtime](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/runtime-permissions.html)
- [Security best practices for AgentCore Runtime](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/runtime-security-best-practices.html)
- [AgentCore Gateway](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/gateway.html)
- [Gateway inbound authorization](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/gateway-inbound-auth.html)
- [AgentCore Identity](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/identity.html)
- [Policy in AgentCore](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/policy.html)
- [Policy enforcement modes](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/policy-enforcement-modes.html)
- [Action and resource scoped policies](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/example-policies-action-resource.html)
- [AgentCore Memory](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/memory.html)
- [AgentCore harness](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/harness.html)
- [AgentCore harness tools](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/harness-tools.html)
- [AgentCore Code Interpreter](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/code-interpreter-tool.html)
- [AgentCore Browser](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/browser-tool.html)
- [AgentCore Observability](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/observability.html)
- [Interfaces for using AgentCore](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/develop-agents.html)
- [Quotas for Amazon Bedrock AgentCore](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/bedrock-agentcore-limits.html)
- [Amazon Bedrock Agents Classic maintenance mode](https://docs.aws.amazon.com/bedrock/latest/userguide/agents-classic-maintenance-mode.html)
