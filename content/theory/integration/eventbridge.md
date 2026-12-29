---
title: Amazon EventBridge
category: integration
subjects: [Amazon EventBridge, Amazon EventBridge Scheduler, Amazon EventBridge Pipes]
outline: ["1.1.1", "1.1.2", "1.1.3", "1.1.8", "4.2.3"]
priority: medium
last_verified: 2026-12-24
---

# Amazon EventBridge

Amazon EventBridge is a serverless event router. Sources put events on an event bus, rules match events with patterns, and matching events go to targets. Exam questions use it for event-driven workflows, reactions to AWS service events, scheduled invocations, and SaaS or cross-account event routing.

## Core concepts

- **Event.** A JSON document with a fixed envelope (`source`, `detail-type`, `account`, `region`, `time`, `resources`) and a free-form `detail` object.
- **Event bus.** The router that receives events. Rules belong to one bus.
- **Default event bus.** Exists in every account and Region. AWS services send their events to it automatically.
- **Custom event bus.** A bus you create for your own application events, sent with `PutEvents`.
- **Partner event bus.** Receives events from a SaaS partner event source (for example Datadog, Zendesk, Auth0). You associate the partner source with a bus in your account.
- **Rule.** An event pattern (or a schedule) plus up to 5 targets. An event can match several rules.
- **Target.** The resource that receives the matched event, for example a Lambda function, an SQS queue, or a Step Functions state machine.
- **Pipe.** A point-to-point connection from one source to one target with optional filtering and enrichment.
- **Schedule.** A time-based invocation created in EventBridge Scheduler.

The current documentation calls the bus that routes with rules and targets **Custom Event Bus - Classic**. A newer product named **Custom Event Bus** routes to subscribers, retains events, and supports ordered delivery. This file describes the default bus and the Classic model, which is what exam material covers. The limits in this file are Classic limits (for example, the new Custom Event Bus accepts up to 100 entries per `PutEvents` request, the Classic bus 10).

```json
{
  "version": "0",
  "id": "6a7e8feb-b491-4cf7-a9f1-bf3703467718",
  "detail-type": "EC2 Instance State-change Notification",
  "source": "aws.ec2",
  "account": "123456789012",
  "time": "2026-11-25T10:15:00Z",
  "region": "eu-west-1",
  "resources": ["arn:aws:ec2:eu-west-1:123456789012:instance/i-0abc1234"],
  "detail": { "instance-id": "i-0abc1234", "state": "terminated" }
}
```

## Features and configuration

### Sending custom events

`PutEvents` accepts up to 10 entries per request. Each entry sets `Source`, `DetailType`, `Detail` (a JSON string), and optionally `EventBusName`, `Resources`, and `Time`. The call is not atomic. Check `FailedEntryCount` and the per-entry `ErrorCode` in the response and resend failed entries.

```bash
aws events put-events --entries '[{
  "Source": "com.example.orders",
  "DetailType": "OrderPlaced",
  "Detail": "{\"orderId\":\"1234\",\"total\":250,\"country\":\"IT\"}",
  "EventBusName": "orders-bus"
}]'
```

### Rules and event patterns

An event pattern has the same structure as the event. A field matches when the event value equals any value in the pattern array. All listed fields must match (AND). Fields that the pattern omits are ignored.

```json
{
  "source": ["aws.ec2"],
  "detail-type": ["EC2 Instance State-change Notification"],
  "detail": { "state": ["stopped", "terminated"] }
}
```

Content filtering operators go inside the value array:

```json
{
  "source": ["com.example.orders"],
  "detail": {
    "total": [{ "numeric": [">=", 100, "<", 1000] }],
    "country": [{ "anything-but": ["US"] }],
    "coupon": [{ "exists": false }],
    "sku": [{ "prefix": "BOOK-" }],
    "$or": [{ "channel": ["web"] }, { "priority": ["high"] }]
  }
}
```

Available operators include `prefix`, `suffix`, `anything-but`, `numeric`, `exists`, `cidr`, `equals-ignore-case`, `wildcard`, and `$or`. Test a pattern with `aws events test-event-pattern`.

Events with `detail-type` `AWS API Call via CloudTrail` need a CloudTrail trail that records the API calls. S3 object events reach EventBridge only after you turn on EventBridge notifications on the bucket.

### Targets and input transformers

- A rule has up to 5 targets. Common targets: Lambda, SQS, SNS, Step Functions, Kinesis Data Streams, Firehose, ECS tasks, CodePipeline, CodeBuild, API Gateway, CloudWatch Logs, another event bus, and API destinations.
- By default the target receives the whole event. Alternatives: a constant JSON (`Input`), one part of the event (`InputPath`), or an **input transformer**.
- An input transformer has an `InputPathsMap` that extracts values with JSONPath and an `InputTemplate` that builds the new payload. Reserved variables such as `<aws.events.rule-name>` and `<aws.events.event.json>` are available.

```json
{
  "InputPathsMap": {
    "instance": "$.detail.instance-id",
    "state": "$.detail.state"
  },
  "InputTemplate": "{\"message\": \"Instance <instance> is now <state>\"}"
}
```

### Schedules: EventBridge Scheduler vs scheduled rules

| Aspect               | Scheduled rule (legacy)            | EventBridge Scheduler                                  |
| -------------------- | ---------------------------------- | ------------------------------------------------------ |
| Where it lives       | Rule on the default event bus      | Separate service, `aws scheduler` API                  |
| Expressions          | `rate()`, `cron()`                 | `rate()`, `cron()`, one-time `at()`                    |
| Time zone            | UTC only                           | Any time zone, handles daylight saving time            |
| Targets              | Rule targets, 5 per rule           | One target, templated or universal (over 270 services) |
| Flexible time window | No                                 | Yes                                                    |
| Scale                | Rule quota per bus                 | Millions of schedules                                  |
| Permissions          | Resource policy or role per target | Execution role on every schedule                       |

- Cron has six fields: `cron(minutes hours day-of-month month day-of-week year)`. One of day-of-month and day-of-week must be `?`. The smallest interval is 1 minute.
- AWS recommends Scheduler for new work. Scheduled rules still work.
- Scheduler can delete a one-time schedule after it runs with `ActionAfterCompletion` set to `DELETE`.

```bash
aws scheduler create-schedule --name nightly-report \
  --schedule-expression "cron(0 2 * * ? *)" \
  --schedule-expression-timezone "America/New_York" \
  --flexible-time-window '{"Mode": "OFF"}' \
  --target '{"Arn": "arn:aws:lambda:eu-west-1:123456789012:function:report", "RoleArn": "arn:aws:iam::123456789012:role/scheduler-invoke"}'
```

### Pipes

A pipe connects one source to one target in four steps: source, optional filter, optional enrichment, target.

- **Sources:** SQS queue, Kinesis stream, DynamoDB stream, Amazon MSK, self-managed Apache Kafka, Amazon MQ. The pipe polls the source, so no Lambda glue code is needed.
- **Filter:** an event pattern. You pay only for events that pass the filter.
- **Enrichment:** Lambda, Step Functions Express workflow, API Gateway, or an API destination, called synchronously.
- **Target:** most rule targets, including an event bus. A pipe keeps the order of the source.

### Schema registry

A schema describes the structure of an event. The registry holds AWS service schemas, your custom schemas, and schemas that **schema discovery** infers from events on a bus. You can download **code bindings** to work with events as typed objects. Supported formats are OpenAPI 3 and JSONSchema Draft4.

### Archive and replay

- An archive stores events from one bus, optionally filtered by an event pattern. Retention is indefinite by default.
- A replay sends archived events from a time range back to the same bus, optionally to selected rules only. Replayed events carry a `replay-name` field.
- Use replay to recover from a consumer bug or to feed a new consumer with past events.

### API destinations

An API destination is an HTTPS endpoint used as a target. A **connection** holds the authorization (basic, API key, or OAuth client credentials) and stores the secret in Secrets Manager. You set an invocation rate limit per destination. The endpoint must answer within 5 seconds. EventBridge retries on `401`, `407`, `409`, `429`, and `5xx`.

### Cross-account and cross-Region buses

1. In the receiving account, add a resource-based policy to the bus that allows `events:PutEvents` from the sending account or organization.
2. In the sending account, create a rule whose target is the receiving bus ARN, with an IAM role that allows `events:PutEvents` on that bus.
3. In the receiving account, create rules on the bus that match the forwarded events.

The sending account pays for the forwarded events as custom events. Forwarding does not chain: an event that one bus forwarded to a second bus is not forwarded on to a third bus.

### Retry policy and dead-letter queue

- EventBridge retries a failed delivery with exponential backoff and jitter. The default is up to 24 hours and up to 185 attempts.
- Per target, `RetryPolicy` sets `MaximumEventAgeInSeconds` (60 to 86,400) and `MaximumRetryAttempts` (0 to 185).
- Per target, `DeadLetterConfig` names an SQS standard queue in the same Region. Events that exhaust retries, and events with non-retryable errors such as missing permissions or a deleted target, go to the DLQ. Without a DLQ they are dropped.
- The DLQ message carries attributes such as `ERROR_CODE`, `ERROR_MESSAGE`, `RULE_ARN`, and `TARGET_ARN`.

## Integrations and patterns

- **React to AWS state changes.** EC2 state changes, CodePipeline and CodeBuild state changes, ECS task state changes, S3 object events, Health events, and many more arrive on the default bus.
- **Decouple microservices.** Services publish domain events to a custom bus and do not know the consumers. See [architecture patterns](../concepts/architecture-patterns.md).
- **Buffer in front of a consumer.** Target an [SQS](sqs.md) queue and let the consumer poll, instead of invoking a slow service directly.
- **Start workflows.** A rule or schedule starts a [Step Functions](step-functions.md) execution.
- **Lambda.** EventBridge invokes Lambda asynchronously. See [Lambda](../compute/lambda.md).
- **Notifications.** A rule on a deployment or quota event targets an [SNS](sns.md) topic (skill 4.2.3).

## Security

- **Targets with resource policies.** CloudWatch Logs targets always use a resource-based policy. Lambda, SNS, and SQS targets use a resource-based policy that allows `events.amazonaws.com`, unless the target is configured with an IAM execution role.
- **Targets with roles.** Kinesis, Step Functions, ECS, another event bus, and most other targets need an IAM role that EventBridge assumes. An API Gateway target needs the role only when the API uses IAM authorization.
- **Bus policy.** A resource-based policy on the bus controls who can call `events:PutEvents` and who can manage rules across accounts.
- **Scheduler.** Every schedule has an execution role that Scheduler assumes to call the target.
- **Encryption.** Events are encrypted at rest with an AWS owned key by default. A customer managed KMS key is supported on buses, archives, and pipes.
- **Private access.** An interface VPC endpoint lets private workloads call `PutEvents`.

## Monitoring and troubleshooting

- **Metrics.** `MatchedEvents`, `TriggeredRules`, `Invocations`, `FailedInvocations`, `ThrottledRules`, `InvocationsSentToDlq`, `InvocationsFailedToBeSentToDlq`.
- **A rule never fires.** The pattern does not match. Compare it with a real event (send all events to a CloudWatch Logs target to capture one) and test with `test-event-pattern`. Check that the rule is on the bus that receives the event.
- **The rule matches and the target is not invoked.** `FailedInvocations` rises. The target resource policy or the rule role is missing.
- **`PutEvents` returns HTTP 200 and events are missing.** Check `FailedEntryCount`. An event sent to a bus name that does not exist is dropped without an error.
- **Infinite loop.** A rule target writes something that matches the same rule (for example a function that writes to the bucket that triggers it). Narrow the pattern.

## DVA-C03 notes

- EventBridge stays in scope. DVA-C03 names it in skill 1.1.2 (event-driven workflows) and skill 1.1.8 (event-driven patterns).
- EventBridge Scheduler is the recommended way to schedule. The documentation labels scheduled rules as legacy. Older DVA-C02 material teaches scheduled rules ("CloudWatch Events").
- The `PutEvents` request size limit is now 1 MB. Older material says 256 KB.
- EventBridge Pipes and Scheduler are missing from early DVA-C02 material.
- The documentation now splits buses into Custom Event Bus (subscribers, retention, ordering) and Custom Event Bus - Classic (rules and targets). Expect questions written around rules, patterns, and targets.

## Facts and numbers

| Item                             | Value                     | Notes                          |
| -------------------------------- | ------------------------- | ------------------------------ |
| `PutEvents` entries per request  | 10                        |                                |
| `PutEvents` total request size   | 1 MB                      | Was 256 KB in older material   |
| Targets per rule                 | 5                         | Hard limit                     |
| Rules per event bus              | 300                       | Adjustable, 100 in two Regions |
| Event pattern size               | 2,048 characters          | Adjustable                     |
| Default retry                    | 24 hours, 185 attempts    | Configurable per target        |
| API destination response timeout | 5 seconds                 |                                |
| API destination invocation rate  | 300 per second            | Adjustable                     |
| Archive retention                | Indefinite by default     | Configurable in days           |
| Concurrent replays               | 10 per account per Region |                                |
| Scheduled rule minimum rate      | 1 minute                  |                                |
| Schedules in Scheduler           | 10,000,000 per Region     | Adjustable                     |

## Exam traps and tips

- **Run a function every day at a local time, or once at a future date.** EventBridge Scheduler with a time zone or an `at()` expression. A scheduled rule is UTC only and cannot run once.
- **React to an AWS resource state change without polling.** Rule on the default event bus with a pattern on `source` and `detail-type`.
- **Route events from a SaaS provider.** Partner event source and partner event bus. Polling the SaaS API from Lambda is the distractor.
- **Route by content of the event body to different targets.** EventBridge rules with event patterns. SNS filter policies are narrower and SQS has no routing.
- **Send only part of the event, or a reshaped payload, to the target.** Input transformer. No Lambda function in between.
- **Reprocess past events after fixing a bug.** Archive and replay.
- **Call a third-party HTTP API on each event with authentication and rate limiting.** API destination with a connection.
- **Connect a DynamoDB stream or SQS queue to a target with filtering and enrichment and no custom polling code.** EventBridge Pipes.
- **Failed deliveries must be kept.** DLQ (SQS standard queue) on the rule target, plus a retry policy.

## Compared with

| Aspect                 | EventBridge                                     | SNS                                               |
| ---------------------- | ----------------------------------------------- | ------------------------------------------------- |
| Sources                | AWS services, custom apps, SaaS partners        | Publishers that call `Publish`, some AWS services |
| Filtering              | Patterns on any event field, rich operators     | Filter policy on attributes or body               |
| Targets                | 5 per rule, many AWS services, API destinations | Millions of subscribers, fewer protocols          |
| Payload shaping        | Input transformer                               | Raw delivery only                                 |
| Schedules              | Yes (Scheduler)                                 | No                                                |
| Archive and replay     | Yes                                             | FIFO topics only                                  |
| Person-facing delivery | No                                              | SMS, email, mobile push                           |
| Ordering               | Not guaranteed on the Classic bus               | FIFO topics                                       |
| Throughput and latency | Lower default limits, higher latency            | Very high throughput, low latency                 |

Choose EventBridge for routing by content, AWS service events, SaaS events, and schedules. Choose [SNS](sns.md) for simple high-throughput fan-out and for notifications to people.

## References

- [Amazon EventBridge event bus (default and Classic)](https://docs.aws.amazon.com/eventbridge/latest/userguide/eb-event-bus.html)
- [Amazon EventBridge quotas](https://docs.aws.amazon.com/eventbridge/latest/userguide/eb-quota.html)
- [Sending events with PutEvents](https://docs.aws.amazon.com/eventbridge/latest/userguide/eb-putevents.html)
- [Comparison operators for use in event patterns](https://docs.aws.amazon.com/eventbridge/latest/userguide/eb-create-pattern-operators.html)
- [Amazon EventBridge input transformation](https://docs.aws.amazon.com/eventbridge/latest/userguide/eb-transform-target-input.html)
- [Setting a schedule pattern for scheduled rules (legacy)](https://docs.aws.amazon.com/eventbridge/latest/userguide/eb-scheduled-rule-pattern.html)
- [What is Amazon EventBridge Scheduler](https://docs.aws.amazon.com/scheduler/latest/UserGuide/what-is-scheduler.html)
- [Schedule types in EventBridge Scheduler](https://docs.aws.amazon.com/scheduler/latest/UserGuide/schedule-types.html)
- [Amazon EventBridge Pipes sources](https://docs.aws.amazon.com/eventbridge/latest/userguide/eb-pipes-event-source.html)
- [Amazon EventBridge schemas](https://docs.aws.amazon.com/eventbridge/latest/userguide/eb-schema.html)
- [Archiving and replaying events](https://docs.aws.amazon.com/eventbridge/latest/userguide/eb-archive.html)
- [API destinations as targets](https://docs.aws.amazon.com/eventbridge/latest/userguide/eb-api-destinations.html)
- [Sending and receiving events between AWS accounts](https://docs.aws.amazon.com/eventbridge/latest/userguide/eb-cross-account.html)
- [Using dead-letter queues to process undelivered events](https://docs.aws.amazon.com/eventbridge/latest/userguide/eb-rule-dlq.html)
