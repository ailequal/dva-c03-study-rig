---
title: AWS CloudTrail
category: observability
subjects: [AWS CloudTrail]
outline: ["4.1.1", "4.1.2", "4.2.3"]
priority: low
last_verified: 2026-12-24
---

# AWS CloudTrail

AWS CloudTrail records API activity in an AWS account: who called which API, when, from where, and with what result. On the exam it is the answer to "who made this call" and "which principal changed or deleted this resource" questions.

## Core concepts

- **Event.** One record of activity from the console, CLI, SDKs, or an AWS service. Key fields: `userIdentity`, `eventSource`, `eventName`, `eventTime`, `awsRegion`, `sourceIPAddress`, `requestParameters`, `errorCode`.
- **Management events.** Control plane operations on resources (`RunInstances`, `CreateBucket`, `AttachRolePolicy`, `ConsoleLogin`). Logged by default. Split into read-only and write-only.
- **Data events.** Data plane operations inside a resource: S3 object-level calls (`GetObject`, `PutObject`), Lambda `Invoke`, DynamoDB item-level calls. High volume. Not logged by default. Extra charge.
- **Network activity events.** API calls made through a VPC endpoint, recorded for the endpoint owner. Not logged by default.
- **Insights events.** Generated only when CloudTrail detects an unusual API call rate or error rate compared to a baseline. Opt in per trail. Extra charge.
- **Event history.** The last 90 days of management events, per Region, on by default, free, immutable. Search with the console or `LookupEvents`.
- **Trail.** A configuration that delivers events continuously to an S3 bucket, and optionally to CloudWatch Logs. Needed for retention beyond 90 days, for data events, and for Insights.
- **CloudTrail Lake.** Managed event data stores queried with SQL. Retention up to 3,653 days (about 10 years) or 2,557 days (about 7 years), depending on the pricing option. Closed to new customers since 2026-05-31. Existing customers keep access. AWS points new users to CloudWatch.

## Features and configuration

### Looking up events

```bash
aws cloudtrail lookup-events \
  --lookup-attributes AttributeKey=EventName,AttributeValue=DeleteBucket --max-results 10
```

- `lookup-events` reads event history. One attribute per call. Valid keys include `EventName`, `EventSource`, `Username`, `ResourceName`, `ReadOnly`, and `AccessKeyId`.
- Global services (IAM, STS, CloudFront) record their events in `us-east-1`.

```json
{
  "eventTime": "2026-11-20T14:03:11Z",
  "eventSource": "s3.amazonaws.com",
  "eventName": "DeleteBucket",
  "awsRegion": "eu-west-1",
  "sourceIPAddress": "203.0.113.10",
  "userIdentity": {
    "type": "AssumedRole",
    "arn": "arn:aws:sts::111122223333:assumed-role/deploy-role/session1"
  },
  "errorCode": "AccessDenied"
}
```

### Trails and delivery

- A trail created in the console is multi-Region. A single-Region trail can only be created with the CLI or API. An organization trail covers every account in AWS Organizations.
- Log files are gzip JSON objects under `AWSLogs/<account-id>/CloudTrail/<region>/<yyyy>/<mm>/<dd>/`. Delivery is typically within about 5 minutes of the call. It is not real time.
- Log files and digest files are encrypted with SSE-KMS when you set a KMS key on the trail, otherwise with SSE-S3. The KMS key must be in the same Region as the bucket.
- Optional delivery to a CloudWatch Logs log group needs an IAM role that CloudTrail assumes. Then use metric filters and alarms (for example on `AccessDenied` or root logins) or Logs Insights queries.
- EventBridge receives API activity as events with detail type `AWS API Call via CloudTrail`. Use a rule to react to a specific call, for example to notify when a security group changes.

### Log file integrity validation

- When enabled (`--enable-log-file-validation`), CloudTrail hashes every log file with SHA-256 and delivers a signed digest file every hour (SHA-256 with RSA). Each digest also references the previous digest.
- `aws cloudtrail validate-logs --trail-arn <arn> --start-time <time>` detects modified, deleted, or forged log files.

## Integrations and patterns

- **Audit archive.** Multi-Region or organization trail to a central S3 bucket, queried with [Athena](../analytics/athena.md).
- **Alert on an API call.** Trail to CloudWatch Logs with a metric filter and alarm, or an [EventBridge](../integration/eventbridge.md) rule on `AWS API Call via CloudTrail` with an [SNS](../integration/sns.md) target.
- **Root cause of a permission error.** Look up the failed call, read `errorCode` and `userIdentity`, then fix the policy in [IAM](../security/iam.md).

## Security

- CloudTrail writes to S3 through the bucket policy, which must allow the `cloudtrail.amazonaws.com` service principal. An SSE-KMS key policy must allow it too.
- Restrict who can call `StopLogging`, `DeleteTrail`, and `UpdateTrail`.

## Monitoring and troubleshooting

- **S3 object reads or Lambda invocations are missing.** Data events are off by default. Enable them on a trail.
- **No log files arrive in S3.** The bucket policy or the KMS key policy does not allow CloudTrail. Check `get-trail-status`.

## DVA-C03 notes

No change in exam scope: CloudTrail is in scope for both versions with no dedicated skill. Service changes since most DVA-C02 material: CloudTrail Lake is closed to new customers (2026-05-31), network activity events are a fourth event type, and Insights can also analyze data events.

## Facts and numbers

| Item                | Value                      | Notes                                                                                                             |
| ------------------- | -------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Event history       | 90 days                    | Management events only, per Region                                                                                |
| Trails per Region   | 5                          | Hard limit. A multi-Region trail counts once in every Region                                                      |
| S3 delivery time    | About 5 minutes on average | Not guaranteed. Insights events within about 30 minutes, the first ones up to 36 hours after you turn Insights on |
| `LookupEvents` rate | 2 requests per second      | Per account, per Region. Up to 50 results per page                                                                |

## Exam traps and tips

- **Who terminated the instance, deleted the table, or changed the security group.** CloudTrail event history or a trail. CloudWatch Logs holds application output, and X-Ray holds request traces.
- **Who downloaded or deleted an S3 object.** Enable S3 data events on a trail. Management events do not include object-level calls. S3 server access logs are the other option.
- **Prove log files were not tampered with.** Log file integrity validation with digest files and `validate-logs`.
- **Get notified in near real time when a specific API is called.** EventBridge rule on the CloudTrail event, not polling S3.
- **Detect an unusual spike in API calls or errors.** CloudTrail Insights.

## Compared with

| Service                     | Records                                            | Typical question                                 | Default retention                     |
| --------------------------- | -------------------------------------------------- | ------------------------------------------------ | ------------------------------------- |
| CloudTrail                  | API calls and the identity behind them             | Who did what, when, from where                   | 90 days in event history              |
| [CloudWatch](cloudwatch.md) | Metrics, logs, alarms                              | Is it healthy, what did the application log      | Metrics 15 months, logs never expire  |
| [X-Ray](x-ray.md)           | Request traces across services                     | Where is the latency or error in this request    | 30 days                               |
| AWS Config                  | Resource configuration history and rule compliance | What did the resource look like, is it compliant | 7 years, configurable down to 30 days |

## References

- [CloudTrail concepts](https://docs.aws.amazon.com/awscloudtrail/latest/userguide/cloudtrail-concepts.html)
- [Working with CloudTrail event history](https://docs.aws.amazon.com/awscloudtrail/latest/userguide/view-cloudtrail-events.html)
- [Viewing recent management events with the AWS CLI](https://docs.aws.amazon.com/awscloudtrail/latest/userguide/view-cloudtrail-events-cli.html)
- [Validating CloudTrail log file integrity](https://docs.aws.amazon.com/awscloudtrail/latest/userguide/cloudtrail-log-file-validation-intro.html)
- [Getting and viewing CloudTrail log files](https://docs.aws.amazon.com/awscloudtrail/latest/userguide/get-and-view-cloudtrail-log-files.html)
- [Sending events to CloudWatch Logs](https://docs.aws.amazon.com/awscloudtrail/latest/userguide/send-cloudtrail-events-to-cloudwatch-logs.html)
- [CloudTrail Insights](https://docs.aws.amazon.com/awscloudtrail/latest/userguide/logging-insights-events-with-cloudtrail.html)
- [CloudTrail Lake availability change](https://docs.aws.amazon.com/awscloudtrail/latest/userguide/cloudtrail-lake-service-availability-change.html)
- [Quotas in AWS CloudTrail](https://docs.aws.amazon.com/awscloudtrail/latest/userguide/WhatIsCloudTrail-Limits.html)
- [Encrypting CloudTrail log files with AWS KMS keys](https://docs.aws.amazon.com/awscloudtrail/latest/userguide/encrypting-cloudtrail-log-files-with-aws-kms.html)
