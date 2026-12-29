---
title: Amazon SQS
category: integration
subjects: [Amazon SQS]
outline: ["1.1.1", "1.1.2", "1.1.3", "1.1.8", "1.2.3", "1.2.4", "1.3.1", "4.3.3"]
priority: high
last_verified: 2026-12-24
---

# Amazon SQS

Amazon Simple Queue Service (SQS) is a managed message queue. Producers send messages, the queue stores them, and consumers poll for them. Exam questions use SQS to decouple components, absorb traffic spikes, process work asynchronously, and handle failed messages with dead-letter queues.

## Core concepts

- **Queue.** A durable buffer for messages, stored redundantly across Availability Zones in one Region. The backlog size is unlimited.
- **Producer and consumer.** The producer calls `SendMessage`. The consumer calls `ReceiveMessage`, processes the message, then calls `DeleteMessage`. SQS never pushes messages. Consumers always poll.
- **Standard queue.** At-least-once delivery, best-effort ordering, nearly unlimited throughput. A message can arrive more than once and out of order.
- **FIFO queue.** Strict ordering inside a message group and exactly-once processing through deduplication. The queue name must end in `.fifo`. You cannot convert a standard queue to FIFO.
- **Visibility timeout.** The period after a receive during which the message is hidden from other consumers. If the consumer does not delete the message before the timeout ends, the message becomes visible again.
- **Receipt handle.** The token returned by each `ReceiveMessage` call. You need it to delete the message or change its visibility. It changes on every receive.
- **In-flight message.** A message that a consumer received and has not yet deleted.
- **Dead-letter queue (DLQ).** A normal queue that receives messages that failed processing too many times.
- **Message attributes.** Up to 100 typed key-value pairs (`String`, `Number`, `Binary`) sent next to the body. They count toward the message size.

## Features and configuration

### Core API actions

| Action                                                                  | Purpose                                                               |
| ----------------------------------------------------------------------- | --------------------------------------------------------------------- |
| `CreateQueue`, `SetQueueAttributes`, `GetQueueAttributes`               | Create and configure a queue                                          |
| `GetQueueUrl`                                                           | Resolve a queue name to the queue URL that other calls need           |
| `SendMessage`, `SendMessageBatch`                                       | Add one message, or up to 10 messages                                 |
| `ReceiveMessage`                                                        | Poll for up to 10 messages (`MaxNumberOfMessages` 1 to 10, default 1) |
| `DeleteMessage`, `DeleteMessageBatch`                                   | Remove processed messages by receipt handle                           |
| `ChangeMessageVisibility`, `ChangeMessageVisibilityBatch`               | Extend or end the visibility timeout of a received message            |
| `PurgeQueue`                                                            | Delete every message in the queue                                     |
| `StartMessageMoveTask`, `ListMessageMoveTasks`, `CancelMessageMoveTask` | DLQ redrive                                                           |

```bash
aws sqs receive-message \
  --queue-url https://sqs.eu-west-1.amazonaws.com/123456789012/orders \
  --max-number-of-messages 10 \
  --wait-time-seconds 20 \
  --message-attribute-names All
```

### Standard vs FIFO queues

| Aspect            | Standard         | FIFO                                                                                                         |
| ----------------- | ---------------- | ------------------------------------------------------------------------------------------------------------ |
| Ordering          | Best effort      | Strict per `MessageGroupId`                                                                                  |
| Delivery          | At least once    | Exactly-once processing                                                                                      |
| Throughput        | Nearly unlimited | 300 API calls per second per action, 3,000 messages per second with batching, more with high throughput mode |
| Name              | Any              | Must end in `.fifo`                                                                                          |
| Per-message delay | Supported        | Not supported, queue-level delay only                                                                        |
| DLQ type          | Standard         | FIFO                                                                                                         |

### FIFO message group ID

`MessageGroupId` is required on every send to a FIFO queue. SQS keeps order inside one group. Different groups are processed in parallel by different consumers. While a message of a group is in flight, SQS does not deliver later messages of the same group. Use one group ID per entity that needs ordering, for example the order ID or customer ID. A single group ID for the whole queue gives total ordering and allows only one consumer at a time.

### FIFO deduplication ID

SQS drops a message when another message with the same `MessageDeduplicationId` was accepted in the last 5 minutes. Two ways to provide the ID:

- Send `MessageDeduplicationId` explicitly on each message.
- Enable `ContentBasedDeduplication` on the queue. SQS then uses a SHA-256 hash of the message body. Message attributes are not part of the hash.

A send without a deduplication ID to a FIFO queue that has content-based deduplication disabled fails.

### High throughput mode for FIFO

High throughput mode raises the FIFO limits by partitioning the queue on message group ID. It requires two queue attributes: `DeduplicationScope` set to `messageGroup` and `FifoThroughputLimit` set to `perMessageGroupId`. Each partition handles 300 calls per second (3,000 messages with batching), so throughput grows only when messages use many distinct group IDs.

### Fair queues

A standard queue treats `MessageGroupId` as a tenant identifier. SQS then limits the effect of a noisy tenant on the dwell time of other tenants. This feature is called fair queues. It does not add ordering.

### Visibility timeout and `ChangeMessageVisibility`

- The queue default is 30 seconds. The range is 0 seconds to 12 hours. `ReceiveMessage` can override it per call with `VisibilityTimeout`.
- Set the timeout longer than the processing time. A timeout that is too short causes duplicate processing. A timeout that is too long delays retries after a consumer crash.
- A consumer that needs more time calls `ChangeMessageVisibility` with a new value (a heartbeat). The 12 hour maximum counts from the first receive and an extension does not reset it.
- A consumer that cannot process a message calls `ChangeMessageVisibility` with `VisibilityTimeout=0` to release it at once.

### Short and long polling

- **Short polling** is the default (`WaitTimeSeconds=0`). SQS queries a subset of its servers and answers at once, so a response can be empty even when messages exist.
- **Long polling** is active when `WaitTimeSeconds` is greater than 0 (maximum 20). SQS queries all servers and waits until a message arrives or the wait time ends. Long polling cuts empty responses and cost.
- Set it per call with `WaitTimeSeconds`, or per queue with the `ReceiveMessageWaitTimeSeconds` attribute. The value on the call takes precedence.

### Delay queues and message timers

- A **delay queue** hides every new message for `DelaySeconds` (queue attribute, 0 to 15 minutes).
- A **message timer** sets `DelaySeconds` on one message and overrides the queue delay. FIFO queues do not support per-message timers.
- Changing the queue delay is not retroactive on a standard queue. It is retroactive on a FIFO queue.
- For delays longer than 15 minutes, use EventBridge Scheduler or a Step Functions `Wait` state.

### Dead-letter queues and redrive

The **redrive policy** on the source queue names the DLQ and the receive limit.

```json
{
  "deadLetterTargetArn": "arn:aws:sqs:eu-west-1:123456789012:orders-dlq",
  "maxReceiveCount": 5
}
```

- `maxReceiveCount` (1 to 1,000) is the number of receives before SQS moves the message to the DLQ.
- The DLQ must be in the same account and Region as the source queue, and of the same type (FIFO source, FIFO DLQ).
- The **redrive allow policy** on the DLQ controls which source queues can use it: `allowAll` (default), `denyAll`, or `byQueue` with up to 10 source queue ARNs.
- On a standard queue the message keeps its original enqueue timestamp when it moves to the DLQ. Set the DLQ retention period longer than the source queue retention, or messages expire soon after arrival. On a FIFO queue the timestamp resets.
- **DLQ redrive** moves messages out of the DLQ. `StartMessageMoveTask` sends them back to the source queue by default, or to another queue of the same type. You can cap the rate (maximum 500 messages per second).

### Message size and the Extended Client Library

- The maximum message size is 1 MiB (1,048,576 bytes), body plus attributes. The limit was 256 KiB until a 2025 increase. The `MaximumMessageSize` queue attribute can lower the limit.
- For larger payloads, use the **Amazon SQS Extended Client Library** (Java and Python). It stores the payload in an S3 bucket and sends a pointer in the SQS message. The payload can be up to 2 GB. You can store every payload in S3 or only those over a size threshold.
- The consumer must also use the library, and needs read access to the bucket.

### Retention

`MessageRetentionPeriod` defaults to 4 days. The range is 60 seconds to 14 days. SQS deletes messages that reach the retention period, even when they were never received.

### Batching

`SendMessageBatch`, `DeleteMessageBatch`, and `ChangeMessageVisibilityBatch` take up to 10 entries. The total payload of a `SendMessageBatch` call cannot exceed 1 MiB. Batching lowers cost because SQS bills per request. A batch response reports `Successful` and `Failed` entries separately, so check both lists.

### Temporary queues and request-response

The **Temporary Queue Client** (Java) creates lightweight **virtual queues** that share one real host queue. A virtual queue makes no API calls, so it costs nothing to create. The main use is the request-response pattern:

1. The requester creates a temporary reply queue and sends a request that carries the reply queue URL in a message attribute.
2. The responder processes the request and sends the answer to that reply queue.
3. The requester reads the answer and matches it to the request, often with a correlation ID.

## Integrations and patterns

### Lambda event source mapping

Lambda polls the queue for you through an event source mapping and invokes the function synchronously with a batch of messages. See [Lambda](../compute/lambda.md).

- **Deletion.** Lambda deletes the batch when the function returns success. When the function throws, the whole batch becomes visible again after the visibility timeout.
- **Partial batch response.** Add `ReportBatchItemFailures` to `FunctionResponseTypes` and return the failed message IDs. Only those messages return to the queue.

```json
{
  "batchItemFailures": [{ "itemIdentifier": "059f36b4-87a3-44ab-83d2-661975830a7d" }]
}
```

- **Visibility timeout.** Set the queue visibility timeout to at least six times the function timeout, plus `MaximumBatchingWindowInSeconds`. Lambda rejects a mapping when the function timeout is greater than the queue visibility timeout.
- **Scaling, standard queue.** Lambda starts with 5 concurrent batches, adds up to 300 concurrent invocations per minute, and stops at 1,250 concurrent invocations per mapping.
- **Scaling, FIFO queue.** Concurrency is capped by the number of active message group IDs. Lambda keeps the order inside each group.
- **Maximum concurrency.** `ScalingConfig.MaximumConcurrency` (2 to 1,000) limits how many concurrent invocations one queue can drive. Prefer it over reserved concurrency to protect downstream systems, because reserved concurrency causes throttled batches that return to the queue and can end up in the DLQ.
- **Provisioned mode.** `ProvisionedPollerConfig` sets a minimum and maximum number of dedicated event pollers (minimum 2 to 200, maximum 2 to 10,000) for faster scaling, up to 100,000 concurrent invocations. It cannot be combined with maximum concurrency.
- **Failures.** Configure the DLQ on the source queue with a redrive policy. The Lambda function DLQ setting applies only to asynchronous invocations, not to SQS polling.
- **Filtering.** `FilterCriteria` on the mapping drops non-matching messages. Lambda deletes filtered-out SQS messages from the queue.
- **Permissions.** The execution role needs `sqs:ReceiveMessage`, `sqs:DeleteMessage`, and `sqs:GetQueueAttributes`.
- **Idempotency.** Processing is at least once. Write idempotent handlers.

### Fan-out with SNS

Subscribe several queues to one [SNS](sns.md) topic. Each queue gets its own copy of every message and each consumer works at its own pace. The queue policy must allow `sns.amazonaws.com` to call `sqs:SendMessage`.

### Buffering and decoupling

- Put a queue between a fast producer and a slow consumer to absorb spikes (for example API Gateway to SQS to Lambda, or web tier to SQS to worker tier).
- S3 event notifications, EventBridge rules, and Step Functions tasks can all target a queue.
- SQS is a common DLQ target for SNS subscriptions, EventBridge targets, and Lambda asynchronous invocations.

### Scaling consumers on queue metrics

- For EC2 Auto Scaling or ECS workers, scale on **backlog per instance**: `ApproximateNumberOfMessagesVisible` divided by the number of running instances or tasks. Use it as the metric of a target tracking policy (custom metric or metric math). A policy on raw queue length alone ignores how many workers already run.
- Alarm on `ApproximateAgeOfOldestMessage` to detect consumers that are stuck or too slow.

## Security

- **Identity policies.** Grant `sqs:SendMessage`, `sqs:ReceiveMessage`, `sqs:DeleteMessage`, and so on to roles.
- **Queue policy (resource policy).** Needed for cross-account access and for AWS services that send to the queue. Restrict the caller with `aws:SourceArn`.

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Principal": { "Service": "sns.amazonaws.com" },
      "Action": "sqs:SendMessage",
      "Resource": "arn:aws:sqs:eu-west-1:123456789012:orders",
      "Condition": {
        "ArnEquals": {
          "aws:SourceArn": "arn:aws:sns:eu-west-1:123456789012:order-events"
        }
      }
    }
  ]
}
```

- **Encryption in transit.** The standard endpoints accept HTTP and HTTPS. To enforce encryption in transit, add a queue policy statement that denies requests when `aws:SecureTransport` is `false`.
- **SSE-SQS.** Server-side encryption with keys that SQS owns. No KMS permissions and no KMS cost.
- **SSE-KMS.** Server-side encryption with a KMS key (`KmsMasterKeyId`). The AWS managed key is `alias/aws/sqs`. Producers need `kms:GenerateDataKey` and `kms:Decrypt`. Consumers need `kms:Decrypt`. SQS caches data keys for the data key reuse period (`KmsDataKeyReusePeriodSeconds`), which reduces KMS calls.
- **Services that send to an encrypted queue.** SNS, S3 event notifications, and EventBridge need a customer managed key whose key policy allows the service principal `kms:GenerateDataKey` and `kms:Decrypt`. The AWS managed key `alias/aws/sqs` does not work for this, and it does not work for cross-account Lambda consumers.
- **Private access.** Use an interface VPC endpoint so that workloads in private subnets reach SQS without internet access. See [VPC and PrivateLink](../networking/vpc-privatelink.md).

## Monitoring and troubleshooting

SQS pushes metrics to CloudWatch every minute for active queues. A queue with no activity for six hours becomes inactive and stops reporting. Metrics can take up to 15 minutes to appear after it wakes up.

| Metric                                                                        | Meaning                                                      |
| ----------------------------------------------------------------------------- | ------------------------------------------------------------ |
| `ApproximateNumberOfMessagesVisible`                                          | Backlog waiting to be received                               |
| `ApproximateNumberOfMessagesNotVisible`                                       | In-flight messages                                           |
| `ApproximateNumberOfMessagesDelayed`                                          | Messages still inside their delay period                     |
| `ApproximateAgeOfOldestMessage`                                               | Age in seconds of the oldest unprocessed message             |
| `NumberOfEmptyReceives`                                                       | Receive calls that returned nothing, high with short polling |
| `NumberOfMessagesSent`, `NumberOfMessagesReceived`, `NumberOfMessagesDeleted` | Throughput counters                                          |

Symptoms and causes:

- **The same message is processed twice.** The visibility timeout is shorter than the processing time, or the consumer never deletes the message. Raise the timeout, extend it with `ChangeMessageVisibility`, and make the handler idempotent.
- **Messages land in the DLQ under load with Lambda.** The function is throttled (reserved concurrency too low) and receives count toward `maxReceiveCount`. Use `MaximumConcurrency` on the mapping and raise `maxReceiveCount`.
- **`ReceiveMessage` often returns empty responses and the bill is high.** Short polling. Set `WaitTimeSeconds` to 20.
- **`OverLimit` error.** The in-flight limit is reached. Delete messages after processing or add queues.
- **`QueueDoesNotExist`** (legacy code `AWS.SimpleQueueService.NonExistentQueue`). Wrong queue URL, wrong Region, deleted queue, or missing permission across accounts.
- **`ReceiptHandleIsInvalid`.** The handle is from an older receive of the same message. Use the most recent handle.
- **`KmsAccessDenied`** (legacy code `KMS.AccessDeniedException`) on send or receive. The caller lacks `kms:GenerateDataKey` or `kms:Decrypt` on the queue key.
- **SNS or S3 messages never reach an encrypted queue.** The key is the AWS managed key, or the key policy does not allow the service principal.
- **A FIFO queue stops delivering for one group.** A message of that group is in flight or fails repeatedly. It blocks the group until it is deleted or moved to the DLQ.
- **`ApproximateAgeOfOldestMessage` grows.** Consumers are too slow or failing. Scale out consumers and check the DLQ.

## DVA-C03 notes

- SQS stays in scope. DVA-C03 names it in skill 1.1.2 (asynchronous processing), 1.1.8 (event-driven patterns), and 4.3.3 (optimize application messaging).
- The maximum message size is now 1 MiB. DVA-C02 study material says 256 KB. The Extended Client Library with S3 is still the answer for larger payloads.
- The FIFO in-flight limit is now 120,000. Older material says 20,000.
- Lambda scaling for standard queues is now 300 concurrent invocations per minute up to 1,250. Older material says 60 per minute up to 1,000.
- Newer features that older material omits: DLQ redrive through the API (`StartMessageMoveTask`), `MaximumConcurrency` on the Lambda mapping, provisioned mode for the mapping, and fair queues.

## Facts and numbers

| Item                                  | Value                           | Notes                                                                                |
| ------------------------------------- | ------------------------------- | ------------------------------------------------------------------------------------ |
| Message size                          | 1 byte to 1 MiB                 | Was 256 KiB until 2025                                                               |
| Extended Client payload               | Up to 2 GB                      | Stored in S3                                                                         |
| Retention                             | 4 days default                  | 60 seconds to 14 days                                                                |
| Visibility timeout                    | 30 seconds default              | 0 seconds to 12 hours                                                                |
| Delay (queue or message)              | 0 seconds default               | Maximum 15 minutes                                                                   |
| Long polling wait                     | Maximum 20 seconds              | `WaitTimeSeconds`                                                                    |
| Messages per receive or batch         | 10                              | Batch payload maximum 1 MiB total                                                    |
| Message attributes                    | 100 per message                 | Was 10 in older material                                                             |
| In-flight messages, standard          | About 120,000                   | Short polling returns `OverLimit` when reached                                       |
| In-flight messages, FIFO              | 120,000                         | Adjustable by AWS Support                                                            |
| FIFO throughput, default              | 300 calls per second per action | 3,000 messages per second with batches of 10                                         |
| FIFO throughput, high throughput mode | Up to 70,000 calls per second   | us-east-1, us-west-2, eu-west-1. Lower in other Regions, 2,400 minimum               |
| Deduplication interval                | 5 minutes                       | FIFO                                                                                 |
| `maxReceiveCount`                     | 1 to 1,000                      |                                                                                      |
| DLQ redrive velocity                  | Maximum 500 messages per second | Task runs up to 36 hours                                                             |
| Queue name                            | 80 characters                   | Includes the `.fifo` suffix                                                          |
| KMS data key reuse period             | 5 minutes default               | 60 seconds to 24 hours                                                               |
| Lambda batch size                     | 10 default                      | Up to 10,000 for standard queues. FIFO: 10, or 10,000 in provisioned mode            |
| Lambda batch window                   | 0 to 300 seconds                | Required (at least 1 second) when batch size is over 10. FIFO: provisioned mode only |

## Exam traps and tips

- **Order matters and duplicates are not acceptable.** FIFO queue with a `MessageGroupId` per entity. A standard queue is wrong even with application-level sorting.
- **Maximum throughput, occasional duplicates are fine.** Standard queue with idempotent consumers.
- **Messages are processed more than once and processing takes longer than expected.** Increase the visibility timeout or call `ChangeMessageVisibility`. Do not pick the delay queue.
- **Reduce the number of empty receives and the SQS cost.** Long polling with `WaitTimeSeconds` up to 20. Short polling is the distractor.
- **Postpone processing of every new message by a few minutes.** Delay queue (`DelaySeconds`, up to 15 minutes). Visibility timeout applies only after a receive.
- **Payload larger than the SQS limit.** Extended Client Library with S3. Do not split the message by hand, and do not pick Kinesis only for size.
- **Isolate messages that keep failing.** Redrive policy with `maxReceiveCount` and a DLQ of the same type. After the fix, use DLQ redrive to send them back.
- **Lambda consumer fails on one message of a batch and the whole batch is retried.** Enable `ReportBatchItemFailures` and return `batchItemFailures`.
- **A Lambda consumer overloads a database.** Set `MaximumConcurrency` on the event source mapping. Reserved concurrency throttles and pushes messages toward the DLQ.
- **Several consumers must each receive every message.** SNS topic with one SQS queue per consumer (fan-out). Several consumers on one queue compete for messages.
- **Scale a worker fleet on queue depth.** Target tracking on backlog per instance, built from `ApproximateNumberOfMessagesVisible`. Scaling on CPU is the distractor.
- **Messages from many FIFO producers with the same body are dropped.** Content-based deduplication hashes only the body. Send an explicit `MessageDeduplicationId`.
- **A message must be replayed by many consumers or kept after it is read.** That is a stream. Choose [Kinesis Data Streams](kinesis.md), not SQS.

## Compared with

| Need                  | SQS                               | SNS                          | EventBridge       | Kinesis Data Streams |
| --------------------- | --------------------------------- | ---------------------------- | ----------------- | -------------------- |
| Model                 | Queue, pull                       | Pub/sub, push                | Event bus, push   | Stream, pull or push |
| Consumers per message | One                               | Many subscribers             | Many targets      | Many consumers       |
| Persistence           | Up to 14 days                     | None                         | Optional archive  | 24 hours to 365 days |
| Replay                | No                                | No (FIFO topic archive only) | Yes, from archive | Yes                  |
| Ordering              | FIFO queues                       | FIFO topics                  | No (Classic bus)  | Per shard            |
| Filtering             | In the consumer or Lambda mapping | Subscription filter policy   | Event patterns    | In the consumer      |

See [SNS](sns.md), [EventBridge](eventbridge.md), [Kinesis](kinesis.md), and [architecture patterns](../concepts/architecture-patterns.md).

## References

- [Amazon SQS message quotas](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/quotas-messages.html)
- [Amazon SQS standard queue quotas](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/quotas-queues.html)
- [Amazon SQS FIFO queue quotas](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/quotas-fifo.html)
- [Amazon SQS visibility timeout](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-visibility-timeout.html)
- [Amazon SQS short and long polling](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-short-and-long-polling.html)
- [Amazon SQS delay queues](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-delay-queues.html)
- [Using dead-letter queues in Amazon SQS](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-dead-letter-queues.html)
- [Configure a dead-letter queue redrive](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-configure-dead-letter-queue-redrive.html)
- [Exactly-once processing in Amazon SQS](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/FIFO-queues-exactly-once-processing.html)
- [High throughput for FIFO queues](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/high-throughput-fifo.html)
- [Managing large Amazon SQS messages using Java and Amazon S3](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-s3-messages.html)
- [Encryption at rest in Amazon SQS](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-server-side-encryption.html)
- [Amazon SQS key management](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-key-management.html)
- [Amazon SQS temporary queues](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-temporary-queues.html)
- [Amazon SQS fair queues](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-fair-queues.html)
- [Available CloudWatch metrics for Amazon SQS](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-available-cloudwatch-metrics.html)
- [Using Lambda with Amazon SQS](https://docs.aws.amazon.com/lambda/latest/dg/with-sqs.html)
- [Configuring scaling behavior for SQS event source mappings](https://docs.aws.amazon.com/lambda/latest/dg/services-sqs-scaling.html)
- [Handling errors for an SQS event source in Lambda](https://docs.aws.amazon.com/lambda/latest/dg/services-sqs-errorhandling.html)
- [Scaling policy based on Amazon SQS](https://docs.aws.amazon.com/autoscaling/ec2/userguide/as-using-sqs-queue.html)
