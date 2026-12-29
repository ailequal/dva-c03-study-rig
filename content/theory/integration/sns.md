---
title: Amazon SNS
category: integration
subjects: [Amazon SNS]
outline: ["1.1.1", "1.1.2", "1.1.8", "4.2.3", "4.3.3"]
priority: medium
last_verified: 2026-12-24
---

# Amazon SNS

Amazon Simple Notification Service (SNS) is a managed publish/subscribe service. A publisher sends a message to a topic and SNS pushes a copy to every subscriber. Exam questions use SNS for fan-out to several consumers, for message filtering per subscriber, and for alert notifications from alarms and pipelines.

## Core concepts

- **Topic.** A named channel. Publishers call `Publish` on the topic ARN.
- **Subscription.** A binding between a topic and one endpoint, with a protocol. Each subscription has its own filter policy, raw delivery setting, and dead-letter queue.
- **Push delivery.** SNS delivers to subscribers. It does not store messages for later polling. A subscriber that is unavailable relies on retries and a DLQ.
- **Application-to-application (A2A).** Delivery to SQS, Lambda, Firehose, and HTTP/S endpoints.
- **Application-to-person (A2P).** Delivery to SMS, email, and mobile push.
- **Message attributes.** Typed metadata (`String`, `String.Array`, `Number`, `Binary`) sent with the message. Filter policies use them by default.

## Features and configuration

### Subscription protocols

| Protocol              | Endpoint                     | Notes                                               |
| --------------------- | ---------------------------- | --------------------------------------------------- |
| `sqs`                 | Queue ARN                    | Fan-out, supports raw delivery                      |
| `lambda`              | Function ARN                 | Asynchronous invocation                             |
| `firehose`            | Firehose stream ARN          | Needs a subscription role, used to archive messages |
| `http`, `https`       | URL                          | Endpoint must confirm the subscription              |
| `email`, `email-json` | Email address                | Recipient must confirm                              |
| `sms`                 | Phone number                 | Delivered through AWS End User Messaging SMS        |
| `application`         | Mobile platform endpoint ARN | Mobile push                                         |

HTTP/S and email subscriptions stay in `PendingConfirmation` until the endpoint confirms. An HTTP/S endpoint receives a `SubscriptionConfirmation` message and must visit the `SubscribeURL` or call `ConfirmSubscription`.

### Standard vs FIFO topics

| Aspect      | Standard topic              | FIFO topic                                |
| ----------- | --------------------------- | ----------------------------------------- |
| Ordering    | Best effort                 | Strict per `MessageGroupId`               |
| Delivery    | At least once               | Deduplicated within 5 minutes             |
| Subscribers | All protocols               | SQS queues only (FIFO or standard)        |
| Name        | Any                         | Must end in `.fifo`                       |
| Throughput  | Very high, Region dependent | 300 messages per second per message group |

- Publish to a FIFO topic with `MessageGroupId`, and with `MessageDeduplicationId` unless `ContentBasedDeduplication` is enabled.
- To keep order end to end, subscribe SQS FIFO queues. A standard queue on a FIFO topic gets best-effort ordering.
- A FIFO topic cannot deliver to Lambda, HTTP/S, email, SMS, or mobile push directly. Put a queue in between.
- Setting `FifoThroughputScope` to `MessageGroup` enables high throughput. The change cannot be reverted.
- FIFO topics support message archiving and replay (`ArchivePolicy`, 1 to 365 days).

### Fan-out with SQS

One topic, several SQS queues, one consumer per queue. Each consumer gets every message, works at its own pace, and fails independently. Requirements:

- The queue policy allows `sqs:SendMessage` for the principal `sns.amazonaws.com`, limited to the topic with `aws:SourceArn`.
- Cross-Region and cross-account subscriptions work when the policies allow them.
- For an encrypted queue, the KMS key policy must allow the SNS service principal. See [SQS](sqs.md).

### Message filtering

By default a subscriber receives every message. A **filter policy** on the subscription is a JSON document that selects a subset. SNS evaluates it and delivers only matching messages, so consumers do not pay to receive and discard messages.

- `FilterPolicyScope` sets what the policy inspects: `MessageAttributes` (default) or `MessageBody`. Body filtering needs a JSON payload and supports nested keys.
- Keys in the policy are combined with AND. Values in an array are combined with OR.
- Operators: exact string, `prefix`, `suffix`, `anything-but`, `equals-ignore-case`, `wildcard`, `numeric` ranges, `exists`, `cidr` for IP addresses, and `$or`.
- A change to a filter policy can take up to 15 minutes to take effect.

```json
{
  "eventType": ["order_placed", "order_cancelled"],
  "store": [{ "prefix": "eu-" }],
  "price": [{ "numeric": [">=", 100] }]
}
```

```bash
aws sns set-subscription-attributes \
  --subscription-arn arn:aws:sns:eu-west-1:123456789012:orders:1a2b3c4d \
  --attribute-name FilterPolicyScope \
  --attribute-value MessageBody
```

### Raw message delivery

Without raw delivery, SNS wraps the message in a JSON envelope (`Type`, `MessageId`, `TopicArn`, `Message`, `Timestamp`, `Signature`, and more). The consumer must parse the envelope and then parse `Message`. Set the subscription attribute `RawMessageDelivery` to `true` to deliver only the original body.

- Supported for SQS, HTTP/S, and Firehose subscriptions. Lambda subscriptions always receive the envelope.
- With raw delivery to SQS, message attributes become SQS message attributes (maximum 100).
- With raw delivery to HTTP/S, SNS adds the header `x-amz-sns-rawdelivery: true`.

### Delivery retries and dead-letter queues

SNS retries failed deliveries on server-side errors according to a delivery policy.

| Endpoint type                       | Retry policy                                                                        |
| ----------------------------------- | ----------------------------------------------------------------------------------- |
| SQS, Lambda, Firehose (AWS managed) | 100,015 attempts over 23 days. Firehose throttling errors: 50 attempts over 6 hours |
| SMS, email, mobile push             | 50 attempts over 6 hours                                                            |
| HTTP/S                              | Customizable delivery policy, total retry time maximum 3,600 seconds                |

- Client-side errors (deleted endpoint, policy that denies SNS) are not retried.
- When retries are exhausted, SNS discards the message unless the subscription has a DLQ.
- The DLQ is an SQS queue set on the **subscription** through `RedrivePolicy`, not on the topic. It must be in the same account and Region as the subscription. A FIFO topic subscription needs a FIFO queue.

```json
{ "deadLetterTargetArn": "arn:aws:sqs:eu-west-1:123456789012:orders-sub-dlq" }
```

### Publishing

- `Publish` sends one message. `PublishBatch` sends up to 10.
- `MessageStructure=json` sends a different body per protocol, with a required `default` key.
- `Subject` is used by email subscriptions.
- A message larger than the topic limit needs the SNS Extended Client Library, which stores the payload in S3 (up to 2 GB).

### Mobile push and SMS

- **Mobile push.** Create a platform application with the credentials of the push service (APNs, FCM, ADM, Baidu, WNS). Register each device token as a platform endpoint with `CreatePlatformEndpoint`. Publish to the endpoint ARN or to a topic the endpoint subscribes to.
- **SMS.** Publish directly to a phone number or to a topic with SMS subscriptions. Messages are `Promotional` or `Transactional`. Delivery now runs through AWS End User Messaging SMS. Accounts start in the SMS sandbox and have a monthly spend limit.

## Integrations and patterns

- **Event sources.** CloudWatch alarms, S3 event notifications, EventBridge rules, CodePipeline and CodeBuild notifications, Auto Scaling, CloudFormation stack events, and AWS Budgets publish to topics.
- **Fan-out.** SNS to several SQS queues, optionally with a filter policy per queue. S3 event notifications to one topic and then to several queues is a standard way to send one S3 event to many consumers.
- **Lambda.** SNS invokes the function asynchronously. Lambda retries and its own DLQ or destinations then apply. See [Lambda](../compute/lambda.md).
- **Archive.** A Firehose subscription stores every message in S3 or another destination.
- **Alerts.** Skill 4.2.3 scenarios (quota limits, deployment completions) usually end with an alarm or event that publishes to a topic with email or chat subscribers. See [CloudWatch](../observability/cloudwatch.md).

## Security

- **Topic policy.** A resource policy that controls who can `sns:Publish` and `sns:Subscribe`. Needed for cross-account access and for AWS services that publish. Limit service publishers with `aws:SourceArn` or `aws:SourceAccount`.

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Principal": { "Service": "s3.amazonaws.com" },
      "Action": "sns:Publish",
      "Resource": "arn:aws:sns:eu-west-1:123456789012:uploads",
      "Condition": {
        "ArnLike": { "aws:SourceArn": "arn:aws:s3:::amzn-s3-demo-bucket" }
      }
    }
  ]
}
```

- **Encryption at rest.** SSE with a KMS key (`KmsMasterKeyId`). The AWS managed key is `alias/aws/sns`. SSE encrypts the message body only. It does not encrypt topic metadata, the subject, or message attributes. Publishers need `kms:GenerateDataKey` and `kms:Decrypt`. AWS services that publish to an encrypted topic need a customer managed key whose policy allows the service principal.
- **Encryption in transit.** API calls use HTTPS. Use HTTPS subscriptions for endpoints. Deny plain HTTP publishes with `aws:SecureTransport`.
- **Message signing.** HTTP/S subscribers verify the `Signature` in the envelope against the SNS certificate.
- **Message data protection.** Data protection policies on a topic can audit, mask, or block sensitive data such as PII. The feature is closed to new customers since 2026-04-30. AWS suggests a Lambda function with Amazon Bedrock Guardrails instead.
- **Private access.** Interface VPC endpoints let private workloads publish without internet access.

## Monitoring and troubleshooting

- **Metrics.** `NumberOfMessagesPublished`, `NumberOfNotificationsDelivered`, `NumberOfNotificationsFailed`, `NumberOfNotificationsFilteredOut`, `NumberOfNotificationsRedrivenToDlq`, and `NumberOfNotificationsFailedToRedriveToDlq`.
- **Delivery status logging.** A topic can log delivery results per protocol to CloudWatch Logs through an IAM role.
- **Messages do not reach an SQS queue.** The queue policy does not allow the topic, or the queue is encrypted with a key that SNS cannot use.
- **A subscriber receives nothing after a filter policy was added.** The policy scope is `MessageAttributes` but the publisher puts the fields in the body. Set `FilterPolicyScope` to `MessageBody` or publish message attributes.
- **A consumer fails to parse the SQS message body.** Raw delivery is off, so the body is the SNS envelope. Enable `RawMessageDelivery` or parse `Message` from the envelope.
- **`NumberOfNotificationsFailedToRedriveToDlq` is above zero.** The DLQ policy does not allow SNS, or the DLQ key policy blocks it.
- **`InvalidParameter` on publish.** The message is larger than the topic `MaximumMessageSize`.

## DVA-C03 notes

- SNS stays in scope. DVA-C03 names it in skill 1.1.8 (event-driven patterns) and skill 4.3.3 (SNS fan-out patterns).
- A topic can now accept messages up to 1 MiB through `MaximumMessageSize`. The default stays 256 KiB, which is the value in DVA-C02 material.
- Payload-based filtering (`FilterPolicyScope=MessageBody`) and FIFO topic delivery to standard queues are missing from older material.
- SMS delivery is now handled by AWS End User Messaging SMS. The SNS `Publish` API for SMS is unchanged.

## Facts and numbers

| Item                                         | Value                                   | Notes                                                       |
| -------------------------------------------- | --------------------------------------- | ----------------------------------------------------------- |
| Message size                                 | 256 KiB default                         | Up to 1 MiB with the topic attribute `MaximumMessageSize`   |
| Topic with `MaximumMessageSize` over 256 KiB | 100 subscriptions maximum               | Only SQS, Lambda, and Firehose subscribers                  |
| Extended Client payload                      | Up to 2 GB                              | Stored in S3                                                |
| Topics per account                           | 100,000 standard, 1,000 FIFO            | Adjustable                                                  |
| Subscriptions per topic                      | 12,500,000 standard, 100 FIFO           | Adjustable                                                  |
| Filter policies                              | 200 per topic, 10,000 per account       | Adjustable                                                  |
| Filter policy complexity                     | 5 keys, 150 value combinations, 256 KB  |                                                             |
| Filter policy propagation                    | Up to 15 minutes                        | Eventual consistency                                        |
| `PublishBatch`                               | 10 messages                             |                                                             |
| FIFO throughput                              | 300 messages per second per group       | 3,000 per topic by default with `FifoThroughputScope=Topic` |
| FIFO deduplication interval                  | 5 minutes                               |                                                             |
| Attributes with raw delivery to SQS          | 100                                     | SQS attribute limit                                         |
| Email delivery rate                          | 10 messages per second per subscription | Hard limit                                                  |

## Exam traps and tips

- **One event must trigger several independent consumers.** SNS topic with one SQS queue per consumer. A single queue with several consumers delivers each message to only one of them.
- **Each consumer wants only some message types.** Subscription filter policy. Filtering in the consumer code costs more and is the distractor.
- **The filter must match fields inside the JSON payload.** Set `FilterPolicyScope` to `MessageBody`. The default scope reads message attributes only.
- **The SQS consumer should get the original payload without the SNS envelope.** Enable raw message delivery on the subscription.
- **Messages to an unavailable subscriber must not be lost.** Attach an SQS DLQ to the subscription with `RedrivePolicy`. A DLQ on the topic does not exist.
- **Ordered fan-out with no duplicates.** SNS FIFO topic with SQS FIFO queues. A FIFO topic cannot target Lambda or HTTP/S directly.
- **Subscribers must process at their own speed or survive downtime.** Put SQS between SNS and the consumer. SNS alone has no backlog.
- **Many event sources, content-based routing to many AWS targets, schedules, or SaaS events.** [EventBridge](eventbridge.md), not SNS.

## Compared with

| Aspect                 | SNS                                  | SQS                        | EventBridge                          |
| ---------------------- | ------------------------------------ | -------------------------- | ------------------------------------ |
| Model                  | Push to many subscribers             | Pull by one consumer group | Push to targets by rule              |
| Filtering              | Filter policy on attributes or body  | None in the service        | Event patterns on the whole event    |
| Subscribers or targets | Millions per standard topic          | Not applicable             | 5 targets per rule                   |
| Persistence            | None                                 | Up to 14 days              | Optional archive and replay          |
| Person-facing delivery | SMS, email, mobile push              | No                         | No                                   |
| Latency and throughput | Lowest latency, very high throughput | High throughput            | Higher latency, lower default limits |

## References

- [Amazon SNS endpoints and quotas](https://docs.aws.amazon.com/general/latest/gr/sns.html)
- [Amazon SNS message filtering](https://docs.aws.amazon.com/sns/latest/dg/sns-message-filtering.html)
- [Amazon SNS subscription filter policy scope](https://docs.aws.amazon.com/sns/latest/dg/sns-message-filtering-scope.html)
- [Filter policy constraints in Amazon SNS](https://docs.aws.amazon.com/sns/latest/dg/subscription-filter-policy-constraints.html)
- [Amazon SNS raw message delivery](https://docs.aws.amazon.com/sns/latest/dg/sns-large-payload-raw-message-delivery.html)
- [Amazon SNS message delivery retries](https://docs.aws.amazon.com/sns/latest/dg/sns-message-delivery-retries.html)
- [Amazon SNS dead-letter queues](https://docs.aws.amazon.com/sns/latest/dg/sns-dead-letter-queues.html)
- [Amazon SNS message delivery for FIFO topics](https://docs.aws.amazon.com/sns/latest/dg/fifo-message-delivery.html)
- [Amazon SNS message deduplication for FIFO topics](https://docs.aws.amazon.com/sns/latest/dg/fifo-message-dedup.html)
- [High throughput FIFO topics in Amazon SNS](https://docs.aws.amazon.com/sns/latest/dg/fifo-high-throughput.html)
- [Publishing large messages with Amazon SNS](https://docs.aws.amazon.com/sns/latest/dg/large-message-payloads.html)
- [Amazon SNS message attributes](https://docs.aws.amazon.com/sns/latest/dg/sns-message-attributes.html)
- [Securing Amazon SNS data with server-side encryption](https://docs.aws.amazon.com/sns/latest/dg/sns-server-side-encryption.html)
- [Mobile text messaging with Amazon SNS](https://docs.aws.amazon.com/sns/latest/dg/sns-mobile-phone-number-as-subscriber.html)
- [Mobile push notifications with Amazon SNS](https://docs.aws.amazon.com/sns/latest/dg/sns-mobile-application-as-subscriber.html)
