---
title: Amazon Bedrock
category: ai
subjects:
  [
    Amazon Bedrock,
    Amazon Bedrock Guardrails,
    Amazon Bedrock Knowledge Bases,
    Amazon Bedrock Agents Classic,
  ]
outline: ["1.1.10", "1.1.5", "2.3.1", "2.3.2", "2.3.3", "2.3.5"]
priority: high
last_verified: 2026-12-24
recheck_days: 30
---

# Amazon Bedrock

Amazon Bedrock is a managed service that exposes foundation models (FMs) from Amazon and other providers through one set of AWS APIs. In DVA-C03 it is the main service behind skill 1.1.10 (integrate managed AWS AI services into applications) and most of task 2.3 (AI security). Questions are about calling the service from code, granting access, and handling errors. They are not about choosing a model or writing prompts.

## Core concepts

- **Foundation model (FM).** A pretrained model that you call with a model ID such as `amazon.nova-lite-v1:0`. You do not host it.
- **Inference.** One request that sends input to a model and returns output. Billing for on-demand inference is per input and output token.
- **Token.** The unit a model reads and writes. Quotas and prices are counted in tokens, not characters.
- **Model ID versus inference profile ID.** A model ID targets the model in the Region you call. An inference profile ID (for example `us.` or `global.` prefix) lets Bedrock route the request to another Region.
- **Control plane versus data plane.** `bedrock` manages resources (models, guardrails, logging). `bedrock-runtime` runs inference. `bedrock-agent` builds agents and knowledge bases. `bedrock-agent-runtime` invokes agents and queries knowledge bases.
- **Guardrail.** A reusable set of content policies that Bedrock evaluates on inputs and outputs. See [AI security](ai-security.md).
- **Knowledge base.** A managed Retrieval Augmented Generation (RAG) store that you query with `Retrieve` or `RetrieveAndGenerate`.
- **Agent.** A managed orchestration loop that calls models, tools, and knowledge bases. The Bedrock-native version is now called Amazon Bedrock Agents Classic and is in maintenance mode. New agent work goes to [Amazon Bedrock AgentCore](bedrock-agentcore.md).

Scope boundary from the exam guide: selecting FMs, engineering prompts, and designing RAG architectures are out of scope. Calling the APIs, wiring permissions, and applying existing controls are in scope.

## Features and configuration

### Endpoints and SDK clients

| Endpoint prefix         | SDK client (boto3)             | Used for                                                                  |
| ----------------------- | ------------------------------ | ------------------------------------------------------------------------- |
| `bedrock`               | `bedrock`                      | Control plane: list models, guardrails, logging configuration, batch jobs |
| `bedrock-runtime`       | `bedrock-runtime`              | Inference: `InvokeModel`, `Converse`, `ApplyGuardrail`, OpenAI-compatible |
| `bedrock-agent`         | `bedrock-agent`                | Build time: create agents, knowledge bases, prompts                       |
| `bedrock-agent-runtime` | `bedrock-agent-runtime`        | Run time: `InvokeAgent`, `Retrieve`, `RetrieveAndGenerate`                |
| `bedrock-mantle`        | None (OpenAI or Anthropic SDK) | OpenAI-compatible and Anthropic Messages APIs only                        |

The inference endpoint has the form `bedrock-runtime.{region}.amazonaws.com`. AWS recommends `bedrock-runtime` for most new applications. It also serves the OpenAI-compatible Responses and Chat Completions APIs and the Anthropic Messages API. `bedrock-mantle.{region}.api.aws` is a second inference endpoint for those three APIs only. Use it for capabilities that exist only there: server-side tools (web search works on both endpoints), background (asynchronous) inference, Projects beyond the default project, and Workspaces. Guardrails, cross-Region inference, intelligent prompt routing, and model invocation logging work only on `bedrock-runtime`. Per-token prices are the same on both endpoints.

A wrong client is a common bug. `InvokeModel` on the `bedrock` client fails because that client has no such operation.

### Inference APIs

| Operation                       | Response                               | IAM action required                     |
| ------------------------------- | -------------------------------------- | --------------------------------------- |
| `InvokeModel`                   | Whole response in one body             | `bedrock:InvokeModel`                   |
| `InvokeModelWithResponseStream` | Stream of chunks                       | `bedrock:InvokeModelWithResponseStream` |
| `Converse`                      | Whole response, unified message format | `bedrock:InvokeModel`                   |
| `ConverseStream`                | Stream of events, unified format       | `bedrock:InvokeModelWithResponseStream` |

- `InvokeModel` takes a model-specific JSON `body`. The request format changes per model provider. `contentType` must be `application/json`. `accept` defaults to `application/json`.
- `Converse` takes the same request shape for every model that supports messages: `modelId`, `messages`, `system`, `inferenceConfig`, `toolConfig`, `guardrailConfig`. Switching model means changing only `modelId`. Prefer it for chat and tool use.
- There is no separate IAM action for `Converse`. A policy that allows only `bedrock:InvokeModel` lets a caller use `Converse` but not `ConverseStream`.
- The `Converse` response contains `output.message`, `stopReason`, `usage` (`inputTokens`, `outputTokens`, `totalTokens`), and `metrics.latencyMs`.
- `stopReason` values: `end_turn`, `tool_use`, `max_tokens`, `stop_sequence`, `guardrail_intervened`, `content_filtered`, `malformed_model_output`, `malformed_tool_use`, `model_context_window_exceeded`.
- The `modelId` field also accepts an inference profile ID or ARN, a Provisioned Throughput ARN, a custom or imported model ARN, or a Prompt management prompt ARN.
- Tool use (function calling) is client side. The model returns `stopReason: tool_use` with a `toolUse` block. Your code runs the tool and sends a `toolResult` message back.

```bash
aws bedrock-runtime converse \
  --model-id amazon.nova-lite-v1:0 \
  --messages '[{"role":"user","content":[{"text":"Summarize the order status API."}]}]' \
  --inference-config '{"maxTokens":300,"temperature":0.2}'
```

### Inference parameters at a glance

| Parameter      | `Converse` field                | Effect                                                 |
| -------------- | ------------------------------- | ------------------------------------------------------ |
| Temperature    | `inferenceConfig.temperature`   | Lower is more deterministic, higher is more random     |
| Top P          | `inferenceConfig.topP`          | Share of the probability mass the model samples from   |
| Top K          | `additionalModelRequestFields`  | Number of candidate tokens considered (model specific) |
| Max tokens     | `inferenceConfig.maxTokens`     | Upper limit on output length                           |
| Stop sequences | `inferenceConfig.stopSequences` | Strings that end generation                            |

Defaults and ranges depend on the model. Model-specific parameters that `inferenceConfig` does not cover go in `additionalModelRequestFields`. A response cut off with `stopReason: max_tokens` means the limit was reached, not that the call failed.

### Model access (skill 2.3.1)

DVA-C02 era material describes a "Model access" page where you request each model and wait for approval. That flow no longer applies in commercial Regions.

- Access to most serverless models is enabled by default. The first invocation of a third-party model starts an AWS Marketplace subscription in the background (up to 15 minutes).
- The principal that makes that first call needs `aws-marketplace:Subscribe`, `aws-marketplace:Unsubscribe`, and `aws-marketplace:ViewSubscriptions`. After the model is enabled for the account, other callers do not need Marketplace permissions.
- Anthropic models earlier than Claude Opus 4.7 require a one-time first time use (FTU) form per account, or once in the organization management account. Submit it in the console or with `PutUseCaseForModelAccess`. A missing form returns `FTUFormNotFilled` (HTTP 404). The form is not needed for Anthropic models called through `bedrock-mantle`.
- Programmatic management for third-party models: `ListFoundationModelAgreementOffers`, `CreateFoundationModelAgreement`, `GetFoundationModelAvailability`, `DeleteFoundationModelAgreement`.
- Models from Amazon, Meta, Mistral AI, DeepSeek, and several other providers have no Marketplace product ID. You cannot scope `aws-marketplace` actions to them. Control them with `bedrock:*` actions on the model ARN.
- Denying `aws-marketplace:Subscribe` alone does not block the first invocation, because Bedrock starts the subscription automatically. To block a model, deny `bedrock:*` on its foundation model ARN with IAM or a service control policy (SCP). This covers `InvokeModel`, `InvokeModelWithResponseStream`, and batch inference jobs.
- The **Model access** console page still applies to AWS GovCloud (US).
- Invoking a third-party model for the first time means accepting its end user license agreement (EULA).

### On-demand, service tiers, Provisioned Throughput, and batch

| Mode                      | Billing                              | Use when                                      |
| ------------------------- | ------------------------------------ | --------------------------------------------- |
| On-demand (Standard tier) | Per token                            | Default. Variable traffic                     |
| Priority tier             | Per token, 75 percent premium        | Latency-sensitive, no reservation             |
| Flex tier                 | Per token, 50 percent discount       | Workload tolerates longer processing          |
| Reserved tier             | Fixed monthly price per reserved TPM | Capacity must be guaranteed for 1 or 3 months |
| Provisioned Throughput    | Hourly per model unit                | Steady high volume, or some custom models     |
| Batch inference           | Per token, discount                  | Large offline jobs with results in S3         |

- Select a tier per request with `serviceTier` (`priority`, `default`, `flex`, `reserved`). No value means Standard.
- Provisioned Throughput is bought in model units (MUs) with no commitment, 1 month, or 6 months. You pass the provisioned model ARN as `modelId`. Billing continues until you delete it.
- Inference profiles do not support Provisioned Throughput.
- Batch inference uses `CreateModelInvocationJob` on the `bedrock` client. Input is JSONL files in Amazon S3 and output is written to S3. Use Amazon EventBridge to react to job state changes instead of polling. Batch does not work with provisioned models.
- Batch inference is priced at 50 percent of on-demand for supported models.

### Cross-Region inference profiles

| Type       | ID prefix example     | Routing                         | Price                  |
| ---------- | --------------------- | ------------------------------- | ---------------------- |
| Geographic | `us.`, `eu.`, `apac.` | Regions inside one geography    | Standard               |
| Global     | `global.`             | Any supported commercial Region | About 10 percent lower |

- Call the profile from your source Region and pass the profile ID as `modelId`. Bedrock picks the destination Region.
- There is no extra routing charge. Price follows the source Region.
- Data stays on the AWS network and is encrypted in transit between Regions.
- Requests can go to Regions that are not enabled in the account.
- CloudTrail logs the call in the source Region. `additionalEventData.inferenceRegion` shows where it ran.
- IAM must allow `bedrock:InvokeModel` on the inference profile ARN and on the foundation model ARN in each destination Region. The `bedrock:InferenceProfileArn` condition key restricts a model to use through a given profile.
- An SCP that denies unused Regions breaks geographic profiles unless all destination Regions are allowed. Global profiles need `"aws:RequestedRegion": "unspecified"` allowed.
- Application inference profiles are user-created profiles for cost and usage tracking with tags.

### Knowledge Bases

- A knowledge base ingests data sources (for example an S3 bucket), chunks and embeds them, and stores vectors. `StartIngestionJob` on `bedrock-agent` syncs a data source.
- Two types exist today: Managed Knowledge Base (Bedrock runs storage and retrieval) and customer-managed (you own the vector store, for example Amazon OpenSearch Serverless or Amazon Aurora).
- `Retrieve` returns the matching chunks with source locations and scores. Your code builds the prompt and calls the model.
- `RetrieveAndGenerate` retrieves, calls the model, and returns generated text with `citations`. It needs `knowledgeBaseId` and `modelArn`. Passing the returned `sessionId` continues the conversation. `RetrieveAndGenerateStream` streams the answer.
- `RetrieveAndGenerate` cannot be used with a Managed Knowledge Base. Use `Retrieve` or `AgenticRetrieveStream` there.
- A guardrail can be attached to generation with `guardrailConfiguration` (`guardrailId`, `guardrailVersion`).
- Both operations live on `bedrock-agent-runtime`, not `bedrock-runtime`.

Designing the RAG architecture is out of scope. Knowing which API returns chunks and which returns an answer is in scope.

### Agents and action groups

- An agent has instructions, a model, optional knowledge bases, and action groups. An action group is defined by an OpenAPI schema or a function schema and is fulfilled by a Lambda function or returned to the caller (return of control).
- Test with the draft alias `TSTALIASID`. For production create a version and an alias.
- `InvokeAgent` (on `bedrock-agent-runtime`) takes `agentId`, `agentAliasId`, `sessionId`, and `inputText`. It returns an event stream. `enableTrace` adds the reasoning trace.
- Status: Amazon Bedrock Agents is now Amazon Bedrock Agents Classic. It stopped accepting new customers on 2026-07-30 and is in maintenance mode. Existing users keep access. AWS recommends Amazon Bedrock AgentCore for new agents. Models, Knowledge Bases, and Guardrails are not affected.

### Guardrails from the caller side

- With `InvokeModel`, pass `guardrailIdentifier` and `guardrailVersion` (HTTP headers `X-Amzn-Bedrock-GuardrailIdentifier` and `X-Amzn-Bedrock-GuardrailVersion`). The version is a number or `DRAFT`. The response body carries `amazon-bedrock-guardrailAction` with `INTERVENED` or `NONE`.
- With `Converse`, pass `guardrailConfig`. A blocked request returns `stopReason: guardrail_intervened` and the configured blocked message. A masked (anonymized) response also returns `guardrail_intervened`, with the masked text. Only the trace (`ANONYMIZED` versus `BLOCKED`) tells them apart.
- `ApplyGuardrail` evaluates text without calling a model. Set `source` to `INPUT` or `OUTPUT`. The response `action` is `NONE` or `GUARDRAIL_INTERVENED`. It needs only `bedrock:ApplyGuardrail`.
- Supplying a guardrail identifier without a version is an error.

```python
response = client.converse(
    modelId="amazon.nova-lite-v1:0",
    messages=[{"role": "user", "content": [{"text": user_text}]}],
    guardrailConfig={
        "guardrailIdentifier": "gr-abc123example",
        "guardrailVersion": "3",
        "trace": "enabled",
    },
)
if response["stopReason"] == "guardrail_intervened":
    return {"statusCode": 200, "body": response["output"]["message"]["content"][0]["text"]}
```

### Prompt management and prompt caching

- Prompt management stores versioned prompts with variables. Pass the prompt version ARN as `modelId` and fill variables with `promptVariables` in `Converse`.
- Prompt caching stores a static prompt prefix so repeat calls are cheaper and faster. Explicit prompt caching is opt-in: in `Converse` you mark the end of the prefix with a `cachePoint` block, and Anthropic models cache nothing without one. Implicit prompt caching needs no change to the request and is best effort, for example on Amazon Nova models. Minimum prefix size is 512 to 4,096 tokens depending on the model. The cache time to live (TTL) is 5 minutes for many models and resets on each hit.
- Cache reads do not count toward the tokens per minute quota. Cache writes do.

### Bedrock API keys

- A Bedrock API key is a bearer token that replaces SigV4 signing. Set it in `AWS_BEARER_TOKEN_BEDROCK` or send `Authorization: Bearer`.
- Short-term keys last up to 12 hours, inherit the permissions of the IAM principal that created them, and work only in the Region where they were generated. AWS recommends them for production.
- Long-term keys create an IAM user with the `AmazonBedrockLimitedAccess` managed policy. AWS recommends them for exploration only.
- `bedrock:CallWithBearerToken` controls key use on `bedrock-runtime`, and `bedrock-mantle:CallWithBearerToken` on `bedrock-mantle`. Deny both to block API keys.

## Integrations and patterns

### Calling Bedrock from Lambda

```python
import json
import boto3
from botocore.config import Config

# Create the client outside the handler so warm invocations reuse it.
client = boto3.client(
    "bedrock-runtime",
    config=Config(retries={"max_attempts": 5, "mode": "adaptive"}, read_timeout=120),
)

def handler(event, context):
    body = json.loads(event["body"])
    response = client.converse(
        modelId="us.amazon.nova-lite-v1:0",
        system=[{"text": "Answer in one short paragraph."}],
        messages=[{"role": "user", "content": [{"text": body["question"]}]}],
        inferenceConfig={"maxTokens": 400, "temperature": 0.2},
    )
    return {
        "statusCode": 200,
        "body": json.dumps({
            "answer": response["output"]["message"]["content"][0]["text"],
            "tokens": response["usage"]["totalTokens"],
        }),
    }
```

Points a question can test:

- The Lambda execution role needs `bedrock:InvokeModel` on the model (and the inference profile if one is used).
- The default Lambda timeout of 3 seconds is too short for most model calls. Raise it.
- A function in a private subnet needs a NAT gateway or an interface VPC endpoint for `bedrock-runtime`. See [VPC and PrivateLink](../networking/vpc-privatelink.md).
- Keep the model ID in an environment variable or [AWS AppConfig](../developer-tools/appconfig.md), not in code.

### Streaming responses

- Use `ConverseStream` or `InvokeModelWithResponseStream` to lower time to first token.
- Lambda response streaming works through a function URL with invoke mode `RESPONSE_STREAM` or the `InvokeWithResponseStream` API. Managed runtime support is Node.js, with `awslambda.streamifyResponse()`. Python needs a custom runtime or the Lambda Web Adapter.
- Amazon API Gateway REST APIs can stream a proxy integration response when the response transfer mode is `STREAM` (default is `BUFFERED`). Streaming lasts up to 15 minutes and bypasses the 10 MB payload limit and the 29 second integration timeout. HTTP APIs do not support it.
- Streaming disables API Gateway endpoint caching, content encoding, and VTL response transformation.
- A streamed Lambda response can be up to 200 MB. The first 6 MB is uncapped and the rest is limited to 2 MBps.
- Lambda function URLs do not support response streaming inside a VPC.

### Asynchronous pattern

For slow generations behind an API with a short timeout, put the request on [Amazon SQS](../integration/sqs.md), run the model call in a consumer Lambda function, and store the result in [DynamoDB](../database/dynamodb.md) or S3. Orchestrate multi-step flows with [Step Functions](../integration/step-functions.md), which has a direct Bedrock `InvokeModel` integration.

## Security

- Bedrock uses identity-based IAM policies. Model ARNs have no account ID: `arn:aws:bedrock:us-east-1::foundation-model/amazon.nova-lite-v1:0`.
- Managed policies: `AmazonBedrockFullAccess`, `AmazonBedrockReadOnly`, `AmazonBedrockLimitedAccess`.
- The `bedrock:GuardrailIdentifier` condition key forces callers to send a specific guardrail on inference.
- Inputs and outputs are not used to train base models and are not shared with model providers. Details and wording are in [AI security](ai-security.md).
- Interface VPC endpoints exist for `bedrock`, `bedrock-runtime`, `bedrock-mantle`, `bedrock-agent`, and `bedrock-agent-runtime`.
- TLS 1.2 is required. Custom models, agents, knowledge base data, and guardrails can use customer managed [KMS](../security/kms.md) keys.

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "InvokeOneModelOnly",
      "Effect": "Allow",
      "Action": ["bedrock:InvokeModel", "bedrock:InvokeModelWithResponseStream"],
      "Resource": "arn:aws:bedrock:eu-west-1::foundation-model/amazon.nova-lite-v1:0"
    }
  ]
}
```

## Monitoring and troubleshooting

- CloudWatch namespace `AWS/Bedrock`: `Invocations`, `InvocationLatency`, `InvocationClientErrors`, `InvocationServerErrors`, `InvocationThrottles`, `InputTokenCount`, `OutputTokenCount`, `TimeToFirstToken`, `CacheReadInputTokenCount`, `CacheWriteInputTokenCount`.
- Throttled requests are counted in `InvocationThrottles` only, not in `Invocations`.
- CloudTrail records `InvokeModel`, `Converse`, and their streaming variants as management events. `InvokeAgent`, `Retrieve`, `RetrieveAndGenerate`, and `ApplyGuardrail` are data events that you must enable.
- Model invocation logging is off by default. It captures full request and response bodies to CloudWatch Logs, S3, or both, in the same account and Region. Configure it with `PutModelInvocationLoggingConfiguration`.

| Error                           | HTTP | Cause                                                                        | Fix                                                                             |
| ------------------------------- | ---- | ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `AccessDeniedException`         | 403  | Missing IAM permission, model not enabled, or subscription still in progress | Fix the policy, complete model access steps, retry after setup                  |
| `ValidationException`           | 400  | Bad request body, wrong parameter, or unsupported feature for the model      | Fix the request. Do not retry unchanged                                         |
| `ResourceNotFoundException`     | 404  | Wrong model ID or model not offered in the Region                            | Check ID and Region, or use an inference profile                                |
| `ThrottlingException`           | 429  | Account quota (TPM or RPM) exceeded                                          | Exponential backoff with jitter, request quota increase, cross-Region inference |
| `ModelNotReadyException`        | 429  | Model not ready to serve                                                     | SDK retries up to 5 times automatically                                         |
| `ServiceQuotaExceededException` | 400  | Request exceeds a service quota                                              | Reduce or request an increase                                                   |
| `ModelTimeoutException`         | 408  | Model took too long                                                          | Shorten the prompt or output, or stream                                         |
| `ModelErrorException`           | 424  | The model failed while processing                                            | Check input format, retry                                                       |
| `ServiceUnavailableException`   | 503  | Service capacity is constrained. Not a quota problem                         | Backoff and retry, another Region, cross-Region inference                       |
| `InternalServerException`       | 500  | Server error                                                                 | Backoff and retry                                                               |

A 429 means your account quota. A 503 means service capacity. The fix for both includes retry with backoff, but only a 429 is solved by a quota increase.

## DVA-C03 notes

- Amazon Bedrock is not in the DVA-C02 in-scope list. It is new in DVA-C03 under "Machine Learning and Artificial Intelligence".
- Skill 1.1.10 (integrate managed AWS AI services into applications) and task 2.3 are new. DVA-C02 material has no Bedrock API content.
- Study material written before late 2025 teaches the manual "Model access" request page. Current behavior is automatic enablement plus Marketplace permissions and the Anthropic FTU form.
- Study material that presents Amazon Bedrock Agents as the current agent service is out of date. It is Agents Classic in maintenance mode since 2026-07-30.
- The `bedrock-mantle` endpoint, service tiers, global inference profiles, and Bedrock API keys were added in 2025 and 2026. The official guide does not say whether the exam tests them. Know that they exist and that `bedrock-runtime` is the default.
- AWS re:Invent 2026 (December 2026) announced Amazon Bedrock Gateway (dollar spending limits per user, group, or IAM role) and smart routing (picks a model inside a model family per request), both in gated preview. Previews are not exam content.
- The exam guide does not list specific Bedrock API operations. The operation names in this file come from the service documentation, chosen because they are what skills 1.1.10 and 2.3.1 to 2.3.5 require in practice.

## Facts and numbers

| Item                                      | Value                      | Notes                                                                                                    |
| ----------------------------------------- | -------------------------- | -------------------------------------------------------------------------------------------------------- |
| Model invocation logging inline body      | 100 KB                     | Larger bodies and binary data go to S3                                                                   |
| Guardrails per account                    | 100 per Region             | Not adjustable                                                                                           |
| Versions per guardrail                    | 20                         | Not adjustable                                                                                           |
| `Retrieve` requests per second            | 20                         | Not adjustable. Managed Knowledge Bases: 100, adjustable                                                 |
| `RetrieveAndGenerate` requests per second | 20                         | Not adjustable                                                                                           |
| Short-term API key lifetime               | Up to 12 hours             | Or session length if shorter                                                                             |
| Third-party model first-use subscription  | Up to 15 minutes           | Calls may succeed during setup. If a prerequisite is missing, later calls return `AccessDeniedException` |
| Minimum records per batch job             | 100                        | Value listed for several models, model specific                                                          |
| Prompt cache TTL                          | 5 minutes                  | Some models also support 1 hour                                                                          |
| Provisioned Throughput commitment         | None, 1 month, or 6 months | Hourly billing                                                                                           |
| Reserved tier term                        | 1 or 3 months              | Minimum 100,000 input and 10,000 output tokens per minute                                                |
| `ModelNotReadyException` SDK retries      | Up to 5                    | Automatic in AWS SDKs                                                                                    |

Tokens per minute (TPM) and requests per minute (RPM) quotas are per model and per Region. They are shared by `InvokeModel`, `Converse`, and the OpenAI-compatible APIs on `bedrock-runtime`. Traffic to `bedrock-mantle` counts against separate quotas. View and raise them in Service Quotas.

## Exam traps and tips

- **Code must work with several model providers without rewriting the payload.** Use `Converse`. `InvokeModel` needs a provider-specific body.
- **Chat UI shows nothing until the full answer arrives.** Use `ConverseStream` or `InvokeModelWithResponseStream`, and grant `bedrock:InvokeModelWithResponseStream`. Allowing only `bedrock:InvokeModel` is the distractor.
- **`AccessDeniedException` on the first call to a third-party model, IAM allows `bedrock:InvokeModel`.** The caller lacks `aws-marketplace:Subscribe`, or the Anthropic FTU form is missing. "Request access on the Model access page and wait" is outdated for commercial Regions.
- **Lambda in a private subnet times out calling Bedrock.** Add an interface VPC endpoint for `bedrock-runtime` or a NAT gateway. Changing the IAM role does not fix a network path.
- **Frequent `ThrottlingException` during traffic peaks.** Add retry with exponential backoff and jitter, then use a cross-Region inference profile or request a quota increase. Provisioned Throughput fits steady predictable load, not a first response to bursts.
- **Process 100,000 documents overnight at the lowest cost.** Batch inference with `CreateModelInvocationJob` and S3. Not a loop of on-demand calls.
- **Data must stay in the EU but more capacity is needed.** Use a geographic `eu.` inference profile. A `global.` profile can route anywhere.
- **Screen user text before sending it to a model hosted outside Bedrock.** Call `ApplyGuardrail`. Attaching a guardrail to `InvokeModel` only covers Bedrock models.
- **Return source documents so the application builds its own prompt.** `Retrieve`. `RetrieveAndGenerate` returns a generated answer with citations.
- **An SCP denies all Regions except two and cross-Region inference fails.** Allow the destination Regions of the profile, or `aws:RequestedRegion` equal to `unspecified` for global profiles.
- **Need per-team cost tracking for the same model.** Application inference profiles with cost allocation tags.
- **API Gateway returns a timeout after 29 seconds on long generations.** Set the REST API integration response transfer mode to `STREAM`, or move to an asynchronous pattern.

## Compared with

| Need                           | Use                                             | Not                                 |
| ------------------------------ | ----------------------------------------------- | ----------------------------------- |
| Call a model from code         | Amazon Bedrock `Converse`                       | Amazon SageMaker AI (out of scope)  |
| Host and run agent code        | Amazon Bedrock AgentCore                        | Bedrock Agents Classic for new work |
| AI coding assistant            | Kiro                                            | Amazon Bedrock                      |
| Business user assistant and BI | Amazon Quick                                    | Amazon Bedrock                      |
| Speech or image analysis API   | Amazon Polly, Amazon Rekognition (out of scope) | Amazon Bedrock                      |

## References

- [Request access to models](https://docs.aws.amazon.com/bedrock/latest/userguide/model-access.html)
- [Inference endpoints supported by Amazon Bedrock](https://docs.aws.amazon.com/bedrock/latest/userguide/endpoints.html)
- [Making inference requests](https://docs.aws.amazon.com/bedrock/latest/userguide/inference.html)
- [Converse API reference](https://docs.aws.amazon.com/bedrock/latest/APIReference/API_runtime_Converse.html)
- [InvokeModel API reference](https://docs.aws.amazon.com/bedrock/latest/APIReference/API_runtime_InvokeModel.html)
- [ApplyGuardrail API reference](https://docs.aws.amazon.com/bedrock/latest/APIReference/API_runtime_ApplyGuardrail.html)
- [Inference parameters](https://docs.aws.amazon.com/bedrock/latest/userguide/inference-parameters.html)
- [Service tiers for inference](https://docs.aws.amazon.com/bedrock/latest/userguide/service-tiers-inference.html)
- [Provisioned Throughput](https://docs.aws.amazon.com/bedrock/latest/userguide/prov-throughput.html)
- [Batch inference](https://docs.aws.amazon.com/bedrock/latest/userguide/batch-inference.html)
- [Amazon Bedrock pricing (batch inference discount)](https://aws.amazon.com/bedrock/pricing/)
- [Cross-Region inference](https://docs.aws.amazon.com/bedrock/latest/userguide/cross-region-inference.html)
- [Knowledge Bases](https://docs.aws.amazon.com/bedrock/latest/userguide/knowledge-base.html)
- [RetrieveAndGenerate API reference](https://docs.aws.amazon.com/bedrock/latest/APIReference/API_agent-runtime_RetrieveAndGenerate.html)
- [Amazon Bedrock Agents Classic maintenance mode](https://docs.aws.amazon.com/bedrock/latest/userguide/agents-classic-maintenance-mode.html)
- [Bedrock Guardrails](https://docs.aws.amazon.com/bedrock/latest/userguide/guardrails.html)
- [Prompt management](https://docs.aws.amazon.com/bedrock/latest/userguide/prompt-management.html)
- [Prompt caching](https://docs.aws.amazon.com/bedrock/latest/userguide/prompt-caching.html)
- [Bedrock API keys](https://docs.aws.amazon.com/bedrock/latest/userguide/api-keys.html)
- [Model invocation logging](https://docs.aws.amazon.com/bedrock/latest/userguide/model-invocation-logging.html)
- [Troubleshooting API error codes](https://docs.aws.amazon.com/bedrock/latest/userguide/troubleshooting-api-error-codes.html)
- [Quotas for the bedrock-runtime endpoint](https://docs.aws.amazon.com/bedrock/latest/userguide/quotas-runtime.html)
- [Amazon Bedrock endpoints and quotas](https://docs.aws.amazon.com/general/latest/gr/bedrock.html)
- [CloudWatch metrics for Amazon Bedrock](https://docs.aws.amazon.com/bedrock/latest/userguide/monitoring-runtime-metrics.html)
- [CloudTrail logging for Amazon Bedrock](https://docs.aws.amazon.com/bedrock/latest/userguide/logging-using-cloudtrail.html)
- [Interface VPC endpoints for Amazon Bedrock](https://docs.aws.amazon.com/bedrock/latest/userguide/vpc-interface-endpoints.html)
- [Amazon Bedrock Gateway](https://aws.amazon.com/bedrock/gateway/)
- [Lambda response streaming](https://docs.aws.amazon.com/lambda/latest/dg/configuration-response-streaming.html)
- [API Gateway response streaming](https://docs.aws.amazon.com/apigateway/latest/developerguide/response-transfer-mode.html)
