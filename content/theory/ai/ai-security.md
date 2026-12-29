---
title: AI security (task 2.3)
category: ai
subjects:
  [
    Amazon Bedrock,
    Amazon Bedrock Guardrails,
    Amazon Bedrock AgentCore,
    AWS PrivateLink,
    Amazon CloudWatch Logs,
    AWS IAM,
    AWS KMS,
  ]
outline: ["2.3.1", "2.3.2", "2.3.3", "2.3.4", "2.3.5"]
priority: high
last_verified: 2026-12-24
recheck_days: 30
---

# AI security (task 2.3)

Task 2.3 is new in DVA-C03: identify and mitigate security risks when an application uses AI services. It has five skills: access, data privacy in transit, input and output filtering, agent security, and sensitive content in logs. Questions describe a risk (leaked PII, a manipulated prompt, an agent that does too much, prompts visible in logs) and ask which existing AWS control a developer applies.

## Core concepts

- **Prompt injection.** Input text that makes the model ignore the developer's instructions. Direct injection comes from the user. Indirect injection hides in content the model reads, such as a document, web page, or tool result.
- **Jailbreak.** A prompt that bypasses the model's own safety behavior.
- **Prompt leakage.** A prompt that makes the model reveal the system prompt.
- **Sensitive information disclosure.** PII, protected health information (PHI), or secrets that reach a model, a response, or a log.
- **Excessive agency.** An agent that can call more tools, with more permissions, than its task needs.
- **Guardrail.** A Bedrock resource that holds content policies and is evaluated on model input and output.
- **Deterministic versus probabilistic control.** IAM, endpoint policies, and Cedar policies give the same answer every time. Guardrail content detection is model-based and can miss or over-block.
- **Human in the loop (HITL).** A person approves or rejects an action before it runs.

### The scope boundary

The exam guide lists these as out-of-scope job tasks: "Design AI safety frameworks, implement guardrails, and implement AI governance". Skill 2.3.3 still expects you to "filter and control AI model inputs and outputs" with content filtering, PII redaction, denied topics, and prompt-injection protection.

Read the two together like this:

| In scope (developer applies and calls)                         | Out of scope (someone else designs)                       |
| -------------------------------------------------------------- | --------------------------------------------------------- |
| Pass a guardrail ID and version on `Converse` or `InvokeModel` | Decide the organization's content policy                  |
| Call `ApplyGuardrail` on input or output                       | Tune filter strengths and thresholds for a safety program |
| Know which guardrail policy type addresses which risk          | Design a company-wide AI governance model                 |
| Handle the `guardrail_intervened` result in code               | Select the foundation model                               |
| Grant least-privilege IAM for models, guardrails, and agents   | Design the RAG architecture                               |

Expect "which control fits this risk" and "how does the code attach it". Do not expect "design the guardrail from scratch".

## Features and configuration

### Skill 2.3.1: request and manage access to AI services

- **IAM is the gate.** Inference needs `bedrock:InvokeModel` and `bedrock:InvokeModelWithResponseStream` on the model ARN, and on the inference profile ARN when one is used. Agents need `bedrock-agentcore:InvokeAgentRuntime`. Guardrails need `bedrock:ApplyGuardrail`.
- **Model access today.** Most serverless models are enabled by default. The first call to a third-party model starts an AWS Marketplace subscription, so that caller needs `aws-marketplace:Subscribe`, `aws-marketplace:Unsubscribe`, and `aws-marketplace:ViewSubscriptions`. Older Anthropic models need a one-time use case form (`PutUseCaseForModelAccess`). Details are in [Amazon Bedrock](bedrock.md).
- **Blocking a model.** Deny `bedrock:*` on the foundation model ARN in an IAM policy or a service control policy (SCP). This covers `bedrock:InvokeModel`, `bedrock:InvokeModelWithResponseStream`, and batch inference with `bedrock:CreateModelInvocationJob`, also through an inference profile. An SCP does not apply to the management account, so use an IAM policy there. Denying only `aws-marketplace:Subscribe` does not block the first call. SCPs are covered in [IAM](../security/iam.md).
- **Forcing a guardrail.** The `bedrock:GuardrailIdentifier` condition key denies inference calls that do not carry the required guardrail.

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "InvokeOnlyWithGuardrail",
      "Effect": "Allow",
      "Action": ["bedrock:InvokeModel", "bedrock:InvokeModelWithResponseStream"],
      "Resource": "arn:aws:bedrock:eu-west-1::foundation-model/amazon.nova-lite-v1:0",
      "Condition": {
        "StringEquals": {
          "bedrock:GuardrailIdentifier": "arn:aws:bedrock:eu-west-1:111122223333:guardrail/abc123example:3"
        }
      }
    }
  ]
}
```

- **Organization-wide guardrails.** Amazon Bedrock policies in AWS Organizations and account-level enforcement apply one guardrail to every model invocation in the selected accounts. Setting these up is a governance task. Knowing they exist is enough.
- **Credentials.** Prefer IAM roles and temporary credentials. Bedrock API keys exist: short-term keys last up to 12 hours and inherit the caller's permissions, long-term keys are for exploration only. Deny `bedrock:CallWithBearerToken` (and `bedrock-mantle:CallWithBearerToken` for the `bedrock-mantle` endpoint) to block API keys.
- **Developer tools.** Kiro access for an organization is granted through the Kiro console with AWS IAM Identity Center or an external identity provider. See [Kiro and Amazon Q Developer](kiro-amazon-q-developer.md).

### Skill 2.3.2: data privacy controls in transit

**Private connectivity.** Create interface VPC endpoints (AWS PrivateLink) so traffic to the AI service does not use the internet.

| Service name                                       | Covers                                           |
| -------------------------------------------------- | ------------------------------------------------ |
| `com.amazonaws.<region>.bedrock`                   | Bedrock control plane                            |
| `com.amazonaws.<region>.bedrock-runtime`           | `InvokeModel`, `Converse`, `ApplyGuardrail`      |
| `com.amazonaws.<region>.bedrock-agent`             | Agents and knowledge bases build time            |
| `com.amazonaws.<region>.bedrock-agent-runtime`     | `InvokeAgent`, `Retrieve`, `RetrieveAndGenerate` |
| `com.amazonaws.<region>.bedrock-mantle`            | OpenAI-compatible and Messages APIs              |
| `com.amazonaws.<region>.bedrock-agentcore`         | AgentCore data plane                             |
| `com.amazonaws.<region>.bedrock-agentcore-control` | AgentCore control plane                          |
| `com.amazonaws.<region>.bedrock-agentcore.gateway` | AgentCore Gateway                                |

- With private DNS enabled, the SDK keeps using the standard hostname and no code changes. Without private DNS, pass the endpoint-specific URL as `endpoint_url`.
- An endpoint policy restricts which principals, actions, and resources can be used through the endpoint. The default policy allows full access.
- AgentCore endpoint policies can match only IAM principals. For OAuth (JWT) callers of AgentCore Runtime or Gateway to pass through the endpoint, the policy statement needs `"Principal": "*"`.
- A Lambda function in a private subnet without a NAT gateway needs the `bedrock-runtime` endpoint, or the call times out. See [VPC and PrivateLink](../networking/vpc-privatelink.md).
- `aws:SourceIp` is not present for requests that arrive through a VPC endpoint. Use `aws:SourceVpce` or `aws:SourceVpc` conditions instead.

**No training on your data.** The Amazon Bedrock FAQ states that "your content is not used to improve the base models and is not shared with any model providers". Mechanically, each model provider's software runs in a Model Deployment Account that the Bedrock service team owns, and providers have no access to those accounts, to Bedrock logs, or to customer prompts and completions.

Other services have their own rules:

| Service or tier                           | Content used for service improvement |
| ----------------------------------------- | ------------------------------------ |
| Amazon Bedrock                            | No                                   |
| Amazon Quick                              | No                                   |
| Kiro enterprise users                     | No                                   |
| Kiro Free tier and individual subscribers | Possibly, unless the user opts out   |
| Amazon Q Developer Pro                    | No                                   |
| Amazon Q Developer Free tier              | Possibly, unless opted out           |

- For AWS AI services that can use content for service improvement, an AI services opt-out policy in AWS Organizations opts out all accounts centrally. Opting out also deletes previously stored content.
- **Abuse detection and retention.** Bedrock runs automated abuse detection. A few models retain flagged or all traffic for up to 30 days for that purpose, inside AWS. A data retention mode, set per Region at the account level or per project, controls this: `none` (zero data retention, and requests to models that require retention are blocked), `default`, and `aws_review`. A fourth mode, `provider_data_share`, is legacy: new configurations use `aws_review`. Unset scopes stay at `inherit` and fall back to each model's default. A model that requires `aws_review` returns `ValidationException` on `bedrock-runtime` until the mode allows it. Retained content is not shared with model providers.

**Encryption.** Bedrock requires TLS 1.2 or later. Customer managed [KMS](../security/kms.md) keys can protect custom models, agents, knowledge base data sources, guardrails, and the S3 buckets or log groups that hold invocation logs.

**Data residency.** A plain model ID keeps processing in the calling Region. A geographic inference profile (`us.`, `eu.`, `apac.`) keeps it inside that geography. A `global.` profile can process in any commercial Region. Cross-Region traffic stays on the AWS network and is encrypted. Guardrails on the Standard tier also use cross-Region inference.

### Skill 2.3.3: filter and control model inputs and outputs

Amazon Bedrock Guardrails policy types:

| Policy                        | What it catches                                                                  | Developer-relevant options                                                    |
| ----------------------------- | -------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Content filters               | Hate, Insults, Sexual, Violence, Misconduct in text and images                   | Strength `NONE`, `LOW`, `MEDIUM`, `HIGH`, set separately for input and output |
| Prompt attack filter          | Jailbreaks, prompt injection, and prompt leakage (leakage on Standard tier only) | A content filter category, evaluated on input                                 |
| Denied topics                 | Subjects the application must not discuss                                        | Up to 30 topics, each with a definition and sample phrases                    |
| Word filters                  | Exact words and phrases, plus a managed profanity list                           | Case-insensitive whole-word match                                             |
| Sensitive information filters | Built-in PII types and custom regex patterns                                     | Action block, mask, or detect only                                            |
| Contextual grounding checks   | Hallucinations: answers not grounded in the source or not relevant to the query  | Grounding and relevance thresholds                                            |
| Automated Reasoning checks    | Answers that contradict formal policy rules                                      | Returns findings that explain why                                             |

Facts a question can hinge on:

- **PII masking versus blocking.** Block rejects the whole request or response and returns the configured message. Mask (action `ANONYMIZE`) replaces each detected value with its type, for example `{NAME}` or `{EMAIL}`, and lets the rest through.
- **PHI.** The exam guide says "PII/PHI redaction". Guardrails handle it with the same sensitive information filters and custom regex for identifiers such as record numbers.
- **Input and output.** A guardrail evaluates the prompt first. If the prompt is blocked, the model is not called and you pay only for the guardrail. Then it evaluates the response.
- **Attaching to inference.** `InvokeModel` takes `guardrailIdentifier` and `guardrailVersion`. `Converse` takes `guardrailConfig`. The version is a number or `DRAFT`.
- **Result in code.** `Converse` returns `stopReason: guardrail_intervened`. `InvokeModel` returns `amazon-bedrock-guardrailAction: INTERVENED`. Masking also returns `guardrail_intervened`, with the masked text instead of the blocked message. Only the trace (`ANONYMIZED` versus `BLOCKED`) tells the two apart.
- **Standalone use.** `ApplyGuardrail` checks any text with `source` set to `INPUT` or `OUTPUT`, without a model call. Use it for models outside Bedrock, for tool inputs and outputs, and for text before it is stored or logged.
- **Tagging user input.** With `InvokeModel`, prompt attack detection only runs on text wrapped in `<amazon-bedrock-guardrails-guardContent_SUFFIX>` tags, with the suffix declared in `amazon-bedrock-guardrailConfig.tagSuffix`. Use a new random suffix per request. With `Converse`, wrap the user text in a `guardContent` block.
- **Selective evaluation.** Once any `guardContent` block is present in the messages, the guardrail evaluates only those blocks. This lets you skip trusted context. With `Converse`, the system prompt is evaluated only when it has its own `guardContent` block.
- **Blind spots.** Guardrails evaluate text content. They do not evaluate tool results, tool definitions, or arguments the model writes into a tool call, and they skip reasoning content blocks. PII in those fields is not masked.
- **Streaming.** `ConverseStream` accepts `streamProcessingMode` of `sync` (default: hold chunks until checked) or `async` (send chunks immediately, check in the background, so unsafe text can reach the user first). With `InvokeModelWithResponseStream`, set `"streamProcessingMode": "ASYNCHRONOUS"` in `amazon-bedrock-guardrailConfig`. Masking of sensitive information is not supported in asynchronous mode.
- **Tiers.** Standard tier has wider language support, better prompt attack detection, and coverage of code. Classic tier supports English, French, and Spanish.
- **Model coverage.** Most models support guardrails on `InvokeModel`, `InvokeModelWithResponseStream`, `Converse`, and `ConverseStream`. Embedding, reranking, speech, and some other models do not, and the request fails with `ValidationException: Guardrail is not supported with the chosen model`. Do not infer support from the model type (Stability AI image models do support guardrails, and all of them are in the Legacy state since 2026-11-09). Check the model card. The `bedrock-mantle` endpoint does not support guardrails.
- **Checks without a guardrail resource.** `InvokeGuardrailChecks` (`bedrock:InvokeGuardrailChecks`) runs content filter, prompt attack, and sensitive information checks at any point of an agent loop, for example on a tool result. It is detect-only: it returns a score from 0 to 1 per check and does not block or redact. Your code decides the action.

```python
check = runtime.apply_guardrail(
    guardrailIdentifier="abc123example",
    guardrailVersion="3",
    source="INPUT",
    content=[{"text": {"text": user_text}}],
)
if check["action"] == "GUARDRAIL_INTERVENED":
    safe_text = check["outputs"][0]["text"]   # blocked message or masked text
```

Application-level controls still matter. AWS documentation compares prompt injection to SQL injection: the service is secure, and the application must validate input. Validate and length-limit user input, keep instructions in the system prompt and user text in user messages, treat model output as untrusted before you render it or pass it to a shell, SQL, or an API, and give the model's caller least privilege.

### Skill 2.3.4: secure AI agent interactions

| Exam guide example         | AWS mechanism                                                                                |
| -------------------------- | -------------------------------------------------------------------------------------------- |
| Tool-use authorization     | Policy in AgentCore on an AgentCore gateway, gateway inbound authorizer, IAM execution role  |
| Session isolation          | AgentCore Runtime: one microVM per session, unique session ID per user                       |
| Human-in-the-loop approval | Return of control or inline function tools, user confirmation, approval conditions in policy |

- **Least-privilege execution role.** The agent acts with its IAM execution role. Scope it to the specific tables, buckets, functions, and models. A prompt injection cannot exceed what the role allows.
- **Tool-use authorization.** A policy engine attached to an AgentCore gateway evaluates every tool call before it runs. Policies are Cedar statements over the principal, the tool (action), and the tool input. Default deny, and `forbid` wins. `ENFORCE` mode blocks, `LOG_ONLY` only records. Any principal with `bedrock-agentcore:UpdateGateway` can switch a gateway to `LOG_ONLY`, so grant it narrowly. The check runs outside the agent code, so the model cannot talk its way past it.
- **User identity on tool calls.** With JWT inbound auth, the policy principal comes from the token's `sub` claim, so rules can depend on who the user is.
- **Outbound credentials.** AgentCore Identity keeps OAuth clients and API keys in a token vault and issues tokens bound to the agent identity and the user. The model never sees the secret.
- **Session isolation.** Each AgentCore Runtime session has dedicated compute, memory, and filesystem, destroyed at the end. Your backend must issue one session ID per user and conversation. On platform version V2, session pinning rejects another user who presents the same ID.
- **Human in the loop.** With the AgentCore managed harness, an inline function tool pauses the agent and returns the tool call to your application for a person to approve. With Bedrock Agents Classic, an action group can use return of control (`returnControl` in the `InvokeAgent` response, answered with `returnControlInvocationResults` in `sessionState`) or user confirmation (the user answers `CONFIRM` or `DENY`).
- **Guardrails on agents.** A guardrail filters what the agent reads and says. It does not authorize actions.
- **MCP servers.** Each MCP server extends what an agent can do. Use only trusted servers, require authentication, and scope their tokens.
- **Coding agents.** The same ideas apply to Kiro: permission modes, deny rules, `PreToolUse` hooks, and avoiding blanket tool approval.

Details of each AgentCore component are in [Amazon Bedrock AgentCore](bedrock-agentcore.md).

### Skill 2.3.5: protect sensitive content in monitoring logs

Where prompts and responses can end up:

| Log source                                         | Contains prompt or response text                 | Default                                |
| -------------------------------------------------- | ------------------------------------------------ | -------------------------------------- |
| Bedrock model invocation logging                   | Yes, full request and response bodies            | Off                                    |
| CloudTrail events for `InvokeModel` and `Converse` | No, API metadata only                            | On (management events)                 |
| Guardrail trace in the API response                | Yes, including the unmasked values               | Off unless `trace` is enabled          |
| Your own application logs (Lambda, containers)     | Only if your code logs them                      | Your choice                            |
| AgentCore Observability traces and spans           | Can include agent inputs, outputs, and tool data | Depends on instrumentation             |
| Kiro enterprise prompt logging                     | Yes                                              | Off unless an administrator enables it |

Controls:

- **Decide whether to log bodies at all.** Model invocation logging is disabled by default. When enabled, it applies to all supported invocations in the account and Region and writes to CloudWatch Logs, Amazon S3, or both, in the same account and Region.
- **Restrict access.** Limit `logs:GetLogEvents`, `logs:StartQuery`, and `s3:GetObject` on the log group and bucket to the few roles that need them. Encrypt the log group and bucket with a customer managed KMS key and restrict the key policy.
- **Mask in CloudWatch Logs.** A data protection policy on a log group, or on the whole account, detects managed data identifiers (credentials, financial data, PII, PHI) and custom patterns, and masks them at every egress point. Only principals with `logs:Unmask` can see the original values.
- **Redact before logging.** Do not write raw prompts, responses, or tool arguments from application code. Log request IDs, token counts, and guardrail actions. If text must be logged, pass it through `ApplyGuardrail` with a masking policy or your own redaction first.
- **Guardrail masking does not reach invocation logs.** The `input` field of model invocation logs always holds the original request, even when a guardrail masked PII. Protect those logs with a CloudWatch Logs data protection policy.
- **Guardrail trace.** The trace returns the model output as it was before masking and the matched values. Do not log the trace object in production.
- **Retention.** Set a retention period on the log group and an S3 Lifecycle rule on the bucket.

```json
{
  "Name": "mask-pii-in-ai-logs",
  "Version": "2021-06-01",
  "Statement": [
    {
      "Sid": "audit",
      "DataIdentifier": ["arn:aws:dataprotection::aws:data-identifier/EmailAddress"],
      "Operation": { "Audit": { "FindingsDestination": {} } }
    },
    {
      "Sid": "redact",
      "DataIdentifier": ["arn:aws:dataprotection::aws:data-identifier/EmailAddress"],
      "Operation": { "Deidentify": { "MaskConfig": {} } }
    }
  ]
}
```

```bash
aws logs put-data-protection-policy \
  --log-group-identifier "/app/bedrock/invocations" \
  --policy-document file://policy.json
```

Rules for the policy document: the audit statement and the de-identify statement must list the same `DataIdentifier` array, and `MaskConfig` must be an empty object.

## Integrations and patterns

- **Private RAG API.** [API Gateway](../networking/api-gateway.md) to Lambda in a VPC, interface endpoints for `bedrock-runtime` and `bedrock-agent-runtime`, a guardrail on `RetrieveAndGenerate`, invocation logs in an encrypted log group with a data protection policy.
- **Guard a non-Bedrock model.** Call `ApplyGuardrail` on the user input, call the external model, call `ApplyGuardrail` on the output.
- **Agent with spending authority.** Tools behind an AgentCore gateway, a Cedar policy that caps amounts, an inline approval tool for anything above the cap, and an execution role limited to the needed resources.
- **Multi-tenant chat.** One AgentCore session ID per user conversation, memory scoped by actor ID, JWT inbound auth from [Amazon Cognito](../security/cognito.md).
- **Secrets.** Keep API keys for tools in [Secrets Manager](../security/secrets-manager-parameter-store.md) or AgentCore Identity, never in prompts.

### OWASP Top 10 for LLM Applications (2026) mapping

Only the entries that help recognize task 2.3 scenarios. The 2026 edition (published 2026-08-04) renumbered the list and renamed System Prompt Leakage to Hidden Context Exposure.

| OWASP entry                            | Symptom in a question                                    | AWS control                                                                          |
| -------------------------------------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| LLM01 Prompt Injection                 | User text or a retrieved document overrides instructions | Guardrails prompt attack filter with tagged input, input validation, least privilege |
| LLM02 Sensitive Information Disclosure | PII in responses or logs                                 | Sensitive information filters, log data protection policy, redaction before logging  |
| LLM03 Excessive Agency                 | Agent performs an action it should not                   | Policy in AgentCore, least-privilege role, human approval                            |
| LLM06 Unbounded Consumption            | Runaway token cost                                       | `maxTokens`, quotas, throttling at API Gateway                                       |
| LLM08 Hidden Context Exposure          | User extracts the system prompt                          | Prompt leakage detection (Standard tier), no secrets in prompts                      |
| LLM10 Improper Output Handling         | Model output executed or rendered without checks         | Validate and encode output in application code                                       |

## Security

This whole file is about security. The short checklist:

- Identity: IAM roles with specific model, guardrail, and runtime ARNs. No long-term keys in code.
- Network: interface VPC endpoints with endpoint policies.
- Data: TLS, KMS keys, the right inference profile for residency.
- Content: a guardrail on every inference path, including streaming and RAG.
- Agents: deterministic tool authorization, isolation per session, approval for sensitive actions.
- Logs: off by default, encrypted, access-restricted, masked.

## Monitoring and troubleshooting

- Guardrail metrics are in the `AWS/Bedrock/Guardrails` CloudWatch namespace, for example invocation and intervention counts.
- CloudTrail logs `ApplyGuardrail`, including guardrail evaluations during inference, as data events for the `AWS::Bedrock::Guardrail` resource type. Data events must be enabled.
- CloudWatch Logs data protection emits `LogEventsWithFindings` in the `AWS/Logs` namespace when it detects sensitive data. Alarm on it.
- AgentCore policy decisions are logged to CloudWatch.

| Symptom                                                    | Cause                                                                                             | Fix                                                         |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| Prompt injection not detected with `InvokeModel`           | User input not wrapped in guardrail input tags                                                    | Add tags and `tagSuffix`                                    |
| PII appears in a tool call argument                        | Guardrails do not evaluate tool use fields                                                        | Validate or run `ApplyGuardrail` on tool input in code      |
| Guardrail seems to ignore the system prompt                | With `Converse`, the system prompt is checked only inside its own `guardContent` block            | Wrap the system prompt text in `guardContent`               |
| Unsafe text reached the user while streaming               | `streamProcessingMode` is `async`                                                                 | Use `sync`                                                  |
| Old log events still show PII after adding a policy        | Masking applies at ingestion from that moment on                                                  | Expire or delete older events                               |
| Engineer sees `****` in Logs Insights                      | Data is masked and the role lacks `logs:Unmask`                                                   | Expected. Grant `logs:Unmask` only when justified           |
| `ValidationException` when passing a guardrail             | Guardrail identifier or version missing or malformed, for example an identifier without a version | Send one valid guardrail ID and a version number or `DRAFT` |
| `AccessDeniedException` on inference after a policy change | IAM requires a guardrail through `bedrock:GuardrailIdentifier`                                    | Send the required guardrail                                 |
| Lambda in a VPC times out calling Bedrock                  | No route to the service                                                                           | Add the `bedrock-runtime` interface endpoint                |

## DVA-C03 notes

- Task 2.3 does not exist in DVA-C02. All five skills are new. DVA-C02 material has nothing on Guardrails, AgentCore security, or AI log protection.
- Domain 2 keeps a 26 percent weight, and the former encryption and sensitive data tasks were merged into task 2.2, which made room for task 2.3.
- General PII handling (skill 2.2.6: identify, mask, and limit access to sensitive data) carries over from DVA-C02. Skill 2.3.5 applies it to AI interaction logs.
- The exam guide gives examples, not a list of services, for each skill. The mapping of examples to Bedrock Guardrails, AgentCore, PrivateLink, and CloudWatch Logs in this file follows AWS documentation. AWS does not publish which features the exam tests.
- The out-of-scope list says "implement guardrails" while skill 2.3.3 says to apply content filtering and PII redaction. The guide does not resolve that wording itself. The reading used here (apply and call, do not design) is an interpretation.
- Features newer than most study material: Standard and Classic guardrail tiers, prompt leakage detection, organization-level guardrail enforcement, data retention modes, AgentCore Policy, and session pinning.
- Announced at or just before re:Invent 2026 and still in preview: stateful guardrails (gated preview, multi-turn prompt attack and security threat checks), AWS IAM agent and workload identity, AWS Greenlight (automated reasoning checks on agent actions), and Amazon Bedrock Gateway (model access and per-user spending limits). Previews are unlikely exam material.
- The AWS Skill Builder exam prep page for DVA-C03 could not be read during research (the page renders only with JavaScript), so nothing here is based on it.

## Facts and numbers

| Item                                               | Value                                                                                           | Notes                                                            |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| Denied topics per guardrail                        | 30                                                                                              | Each definition up to 200 characters (Classic), 1,000 (Standard) |
| Sample phrases per denied topic                    | 5                                                                                               | Up to 100 characters each                                        |
| Content filter strengths                           | `NONE`, `LOW`, `MEDIUM`, `HIGH`                                                                 | Per category, per direction                                      |
| Contextual grounding input sizes                   | 100,000 characters source (50,000 outside us-east-1 and us-west-2), 1,000 query, 5,000 response | Maximums                                                         |
| Guardrail input tag suffix                         | 1 to 20 alphanumeric characters                                                                 | Use a random value per request                                   |
| Guardrails per account                             | 100 per Region                                                                                  | Not adjustable                                                   |
| Versions per guardrail                             | 20                                                                                              | Not adjustable                                                   |
| Invocation log inline body                         | 100 KB                                                                                          | Larger bodies go to S3                                           |
| CloudWatch Logs data protection policy size        | 30,720 characters                                                                               | One log-group-level policy per log group                         |
| Custom data identifiers per data protection policy | 10                                                                                              | Each regex up to 200 characters                                  |
| Custom words per guardrail word filter             | 10,000                                                                                          | Words or phrases of up to three words                            |
| Regex patterns per sensitive information filter    | 30                                                                                              | Each pattern up to 500 characters                                |
| Short-term Bedrock API key                         | Up to 12 hours                                                                                  | Region-bound                                                     |
| Abuse detection retention for specific models      | Up to 30 days                                                                                   | Inside AWS, not shared with providers                            |
| Minimum TLS version for Bedrock                    | 1.2                                                                                             | 1.3 recommended                                                  |

## Exam traps and tips

- **Prompts must not travel over the public internet.** Interface VPC endpoint for `bedrock-runtime` (AWS PrivateLink). A gateway endpoint is only for S3 and DynamoDB. A NAT gateway still uses the internet.
- **Compliance asks for proof that prompts do not train models.** Amazon Bedrock does not use inputs or outputs to train base models and does not share them with model providers. No setting needs to be changed. For other AI services, use an AI services opt-out policy.
- **Customer names and emails must be removed from summaries, but the summary must still be returned.** Sensitive information filter with the mask action. Block would return the blocked message instead.
- **The assistant must refuse investment advice.** Denied topic. A word filter only matches exact terms.
- **Users try "ignore previous instructions".** Prompt attack filter, with user input tagged on `InvokeModel`. A longer system prompt is not a control.
- **Same safety rules for a model hosted outside Bedrock.** `ApplyGuardrail`.
- **An agent must never delete records, whatever the prompt says.** Deterministic control: a `forbid` policy in AgentCore and no delete permission on the execution role. A guardrail is content filtering, not authorization.
- **Refunds over a threshold need a manager.** Human-in-the-loop: return of control or an inline approval tool, or user confirmation on the action.
- **One user saw another user's conversation context.** Missing session isolation: use a unique session ID per user and conversation on AgentCore Runtime.
- **Support engineers can read full prompts with PII in CloudWatch Logs.** Add a log group data protection policy to mask, restrict log access, and keep `logs:Unmask` away from general roles.
- **Team enables guardrail tracing in production and logs the response object.** The trace contains unmasked matches. Disable the trace or strip it before logging.
- **A question asks who designs the organization's guardrail strategy.** Out of scope for this exam. Pick the answer where the developer applies an existing guardrail.
- **Data must stay in the EU.** Regional model ID or an `eu.` inference profile. Not a `global.` profile.

## Compared with

| Control                          | Protects against                                        | Deterministic        | Where it runs            |
| -------------------------------- | ------------------------------------------------------- | -------------------- | ------------------------ |
| IAM policy or SCP                | Unauthorized API use                                    | Yes                  | AWS authorization        |
| VPC endpoint and endpoint policy | Internet exposure, unapproved principals                | Yes                  | Network                  |
| Bedrock Guardrails               | Harmful content, PII, off-topic answers, prompt attacks | No, model-based      | Around model inference   |
| Policy in AgentCore              | Unauthorized tool calls                                 | Yes                  | AgentCore gateway        |
| Human approval                   | High-impact actions                                     | Yes, by a person     | Application flow         |
| CloudWatch Logs data protection  | Sensitive data visible in logs                          | Pattern and ML based | Log ingestion and egress |

| Need                    | Sensitive information filter (Guardrails) | CloudWatch Logs data protection    |
| ----------------------- | ----------------------------------------- | ---------------------------------- |
| Acts on                 | Prompts and model responses               | Log events                         |
| When                    | At inference time                         | At log ingestion                   |
| Effect                  | Block or mask in the response             | Mask at read, unless `logs:Unmask` |
| Covers application logs | No                                        | Yes                                |

## References

- [DVA-C03 exam guide, Domain 2](https://docs.aws.amazon.com/aws-certification/latest/developer-associate-03/developer-associate-03-domain2.html)
- [Request access to models](https://docs.aws.amazon.com/bedrock/latest/userguide/model-access.html)
- [Data protection in Amazon Bedrock](https://docs.aws.amazon.com/bedrock/latest/userguide/data-protection.html)
- [Amazon Bedrock FAQs](https://aws.amazon.com/bedrock/faqs/)
- [Amazon Bedrock security and compliance](https://aws.amazon.com/bedrock/security-compliance/)
- [Interface VPC endpoints for Amazon Bedrock](https://docs.aws.amazon.com/bedrock/latest/userguide/vpc-interface-endpoints.html)
- [Interface VPC endpoints for Amazon Bedrock AgentCore](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/vpc-interface-endpoints.html)
- [Data encryption in Amazon Bedrock](https://docs.aws.amazon.com/bedrock/latest/userguide/data-encryption.html)
- [Data retention](https://docs.aws.amazon.com/bedrock/latest/userguide/data-retention.html)
- [Amazon Bedrock abuse detection](https://docs.aws.amazon.com/bedrock/latest/userguide/abuse-detection.html)
- [Cross-Region inference](https://docs.aws.amazon.com/bedrock/latest/userguide/cross-region-inference.html)
- [AI services opt-out policies](https://docs.aws.amazon.com/organizations/latest/userguide/orgs_manage_policies_ai-opt-out.html)
- [Amazon Bedrock Guardrails](https://docs.aws.amazon.com/bedrock/latest/userguide/guardrails.html)
- [How Amazon Bedrock Guardrails works](https://docs.aws.amazon.com/bedrock/latest/userguide/guardrails-how.html)
- [Content filters](https://docs.aws.amazon.com/bedrock/latest/userguide/guardrails-content-filters.html)
- [Denied topics](https://docs.aws.amazon.com/bedrock/latest/userguide/guardrails-denied-topics.html)
- [Sensitive information filters](https://docs.aws.amazon.com/bedrock/latest/userguide/guardrails-sensitive-filters.html)
- [Prompt attack detection](https://docs.aws.amazon.com/bedrock/latest/userguide/guardrails-prompt-attack.html)
- [Contextual grounding checks](https://docs.aws.amazon.com/bedrock/latest/userguide/guardrails-contextual-grounding-check.html)
- [Safeguard tiers for guardrails](https://docs.aws.amazon.com/bedrock/latest/userguide/guardrails-tiers.html)
- [Input tags for guardrails](https://docs.aws.amazon.com/bedrock/latest/userguide/guardrails-tagging.html)
- [Guardrails with the Converse API](https://docs.aws.amazon.com/bedrock/latest/userguide/guardrails-use-converse-api.html)
- [ApplyGuardrail API](https://docs.aws.amazon.com/bedrock/latest/userguide/guardrails-use-independent-api.html)
- [InvokeGuardrailChecks API](https://docs.aws.amazon.com/bedrock/latest/userguide/guardrails-use-invoke-guardrail-checks.html)
- [Guardrails streaming behavior](https://docs.aws.amazon.com/bedrock/latest/userguide/guardrails-streaming.html)
- [Supported Regions and models for Guardrails](https://docs.aws.amazon.com/bedrock/latest/userguide/guardrails-supported.html)
- [Enforce a guardrail with IAM condition keys](https://docs.aws.amazon.com/bedrock/latest/userguide/guardrails-permissions-id.html)
- [Guardrails enforcements across accounts](https://docs.aws.amazon.com/bedrock/latest/userguide/guardrails-enforcements.html)
- [Prompt injection security](https://docs.aws.amazon.com/bedrock/latest/userguide/prompt-injection.html)
- [User confirmation for Bedrock agent actions](https://docs.aws.amazon.com/bedrock/latest/userguide/agents-userconfirmation.html)
- [Return of control for Bedrock agents](https://docs.aws.amazon.com/bedrock/latest/userguide/agents-returncontrol.html)
- [Policy in AgentCore](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/policy.html)
- [Policy enforcement modes](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/policy-enforcement-modes.html)
- [AgentCore Runtime session isolation](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/runtime-sessions.html)
- [AgentCore harness tools and inline functions](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/harness-tools.html)
- [Model invocation logging](https://docs.aws.amazon.com/bedrock/latest/userguide/model-invocation-logging.html)
- [CloudTrail logging for Amazon Bedrock](https://docs.aws.amazon.com/bedrock/latest/userguide/logging-using-cloudtrail.html)
- [Monitor Amazon Bedrock Guardrails using CloudWatch metrics](https://docs.aws.amazon.com/bedrock/latest/userguide/monitoring-guardrails-cw-metrics.html)
- [CloudWatch Logs sensitive data masking](https://docs.aws.amazon.com/AmazonCloudWatch/latest/logs/mask-sensitive-log-data.html)
- [Create a data protection policy for a log group](https://docs.aws.amazon.com/AmazonCloudWatch/latest/logs/mask-sensitive-log-data-start.html)
- [OWASP Top 10 for LLM Applications (project page)](https://genai.owasp.org/llm-top-10/)
- [OWASP Top 10 for LLM Applications 2026 (GitHub)](https://github.com/GenAI-Security-Project/GenAI-LLM-Top10)
- [AWS What's New: stateful guardrails (gated preview)](https://aws.amazon.com/about-aws/whats-new/2026/11/bedrock-guardrails-stateful-guardrails-preview/)
