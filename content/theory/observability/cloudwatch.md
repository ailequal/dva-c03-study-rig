---
title: Amazon CloudWatch
category: observability
subjects: [Amazon CloudWatch, Amazon CloudWatch Logs]
outline: ["2.2.6", "2.3.5", "4.1.2", "4.1.3", "4.1.5", "4.2.1", "4.2.2", "4.2.3", "4.2.5", "4.3.5"]
priority: high
last_verified: 2026-12-24
---

# Amazon CloudWatch

Amazon CloudWatch collects metrics, logs, and alarms for AWS resources and for your own applications. CloudWatch Logs stores and queries log data. Exam questions ask which feature emits a custom metric, why an alarm did not fire, how to query logs, how to get memory or disk metrics from EC2, and how to mask sensitive data in logs.

## Core concepts

- **Logging, monitoring, observability.** Logging records discrete events (what happened). Monitoring watches known metrics against thresholds (is it healthy). Observability combines metrics, logs, and traces so you can explain behavior you did not predict (why it happened).
- **Namespace.** A container for metrics. There is no default namespace. AWS services use `AWS/<service>` (for example `AWS/EC2`, `AWS/Lambda`). Custom namespaces should not start with `AWS/`.
- **Metric.** A time-ordered set of data points, identified by namespace, metric name, and dimensions. Metrics are Regional. You cannot delete a metric. It expires 15 months after the last data point.
- **Dimension.** A name/value pair that is part of the metric identity (for example `InstanceId=i-0abc`). Up to 30 per metric. Every unique combination of dimensions is a separate metric and is billed as one.
- **Resolution.** Standard resolution stores data at 1-minute granularity. High resolution stores data at 1-second granularity. Only custom metrics can be high resolution.
- **Period.** The length of time one statistic covers. Valid values are 1, 5, 10, 30, or any multiple of 60 seconds. Sub-minute periods work only for high-resolution metrics.
- **Statistic.** An aggregation over a period: `SampleCount`, `Sum`, `Average`, `Minimum`, `Maximum`, percentiles (`p99`), trimmed mean (`tm99`), and others.
- **Alarm.** Watches one metric or one metric math expression and changes state when a threshold is breached.
- **Log event, log stream, log group.** A log event is one timestamped message. A log stream is the sequence of events from one source (one Lambda execution environment, one container, one instance). A log group holds streams that share retention, encryption, and access settings.

## Features and configuration

### Default metrics, basic and detailed monitoring

- EC2 basic monitoring publishes default metrics every 5 minutes at no charge. Status check metrics arrive every 1 minute.
- EC2 detailed monitoring publishes the same metrics every 1 minute for a charge. Enable it with `aws ec2 monitor-instances` or at launch.
- Detailed monitoring can also use metric categories (`mc-` IDs, added in late 2026). A category adds selected metrics, such as `CPUUtilization10Sec` (CPU every 10 seconds) or GPU metrics every 1 minute. No category adds memory or disk space.
- EC2 default metrics cover CPU, network, disk I/O on instance store, and status checks. They do not include memory use or disk space use. Those need the CloudWatch agent.
- Many other services (for example Lambda, API Gateway, and Application Load Balancer) publish at 1-minute granularity by default.

### Statistics and percentiles

- Use percentiles (`p90`, `p95`, `p99`) for latency. An average hides the slow tail.
- Trimmed mean (`tm99`) ignores outliers. Winsorized mean (`wm`), trimmed count (`tc`), trimmed sum (`ts`), percentile rank (`pr`), and interquartile mean (`iqm`) also exist.
- Percentiles need raw data points. If you publish a statistic set (pre-aggregated `Min`, `Max`, `Sum`, `SampleCount`), percentiles are not available, except in trivial cases. Percentiles are also unavailable when any value is negative.
- `GetMetricData` retrieves many metrics in one call and supports metric math. `GetMetricStatistics` retrieves one metric.

### Custom metrics with `PutMetricData`

```bash
aws cloudwatch put-metric-data \
  --namespace MyApp/Orders \
  --metric-name ProcessingLatency \
  --dimensions Service=checkout,Environment=prod \
  --unit Milliseconds \
  --value 137 \
  --storage-resolution 1
```

- `--storage-resolution 1` makes the metric high resolution. The default is 60.
- You can send single values, a statistic set, or `Values` plus `Counts` arrays (up to 150 values per metric).
- The timestamp can be up to two weeks in the past and up to two hours in the future.
- CloudWatch does not aggregate across dimensions for custom metrics. If you publish `Service=checkout,Environment=prod`, you cannot query `Service=checkout` alone unless you also publish that combination.
- Every `PutMetricData` call is billed and throttled. The IAM action is `cloudwatch:PutMetricData`.
- AWS documentation now recommends OpenTelemetry (OTLP) for new custom metrics. The exam guide still names `PutMetricData` and the embedded metric format.

### Embedded metric format (EMF)

EMF is a JSON log format. You write a structured log line, and CloudWatch Logs extracts the metrics asynchronously. There is no `PutMetricData` call, so there is no added latency and no API throttling in the request path. The full log event stays queryable in Logs Insights.

```json
{
  "_aws": {
    "Timestamp": 1574109732004,
    "CloudWatchMetrics": [
      {
        "Namespace": "MyApp/Orders",
        "Dimensions": [["Service", "Environment"]],
        "Metrics": [
          {
            "Name": "ProcessingLatency",
            "Unit": "Milliseconds",
            "StorageResolution": 60
          },
          { "Name": "OrdersPlaced", "Unit": "Count" }
        ]
      }
    ]
  },
  "Service": "checkout",
  "Environment": "prod",
  "ProcessingLatency": 137,
  "OrdersPlaced": 1,
  "requestId": "989ffbf8-9ace-4817-a57c-e4dd734019ee",
  "customerTier": "gold"
}
```

- `_aws.CloudWatchMetrics` is the metric directive. `Dimensions` is an array of dimension sets. Each set creates one metric per metric name.
- Dimension values and metric values are top-level members of the same JSON object. Other members (`requestId`, `customerTier`) are log-only context with high cardinality at no metric cost.
- In Lambda, print the JSON to standard output. No extra setup is needed. On EC2, ECS, or EKS, send it through the CloudWatch agent or with `PutLogEvents`. The header `x-amzn-logs-format: json/emf` is optional.
- Client libraries exist (`aws-embedded-metrics`, Powertools for AWS Lambda Metrics).
- EMF works only in log groups of the Standard log class.

### Metric filters on logs

A metric filter turns matching log events into metric data points.

```bash
aws logs put-metric-filter \
  --log-group-name /aws/lambda/orders \
  --filter-name error-count \
  --filter-pattern '{ $.level = "ERROR" }' \
  --metric-transformations \
    metricName=ErrorCount,metricNamespace=MyApp/Orders,metricValue=1,defaultValue=0
```

- Pattern types: plain terms (`ERROR`), JSON selectors (`{ $.statusCode = 500 }`), and space-delimited fields (`[ip, user, timestamp, request, status_code=5*, bytes]`).
- Filters are not retroactive. They count only events ingested after you create the filter.
- `defaultValue` publishes a value (usually 0) when no event matches, so alarms do not go to `INSUFFICIENT_DATA`. You cannot set a default value when the filter assigns dimensions.
- Choose a metric filter when you cannot change the application code. Choose EMF when you can.

### Alarms

```bash
aws cloudwatch put-metric-alarm \
  --alarm-name orders-errors-high \
  --namespace MyApp/Orders --metric-name ErrorCount \
  --statistic Sum --period 60 \
  --evaluation-periods 5 --datapoints-to-alarm 3 \
  --threshold 10 --comparison-operator GreaterThanOrEqualToThreshold \
  --treat-missing-data notBreaching \
  --alarm-actions arn:aws:sns:us-east-1:111122223333:ops-alerts
```

- **States.** `OK`, `ALARM`, `INSUFFICIENT_DATA` (alarm just created, metric not available, or not enough data).
- **Period.** Seconds per data point. Use a period at least as long as the metric resolution (300 for EC2 basic monitoring).
- **Evaluation periods (N) and datapoints to alarm (M).** The alarm fires when M of the last N data points breach. The example fires on 3 of 5. The breaching points do not need to be consecutive.
- **Missing data.** `TreatMissingData` accepts `missing` (default, alarm goes to `INSUFFICIENT_DATA` when all points are missing), `notBreaching`, `breaching`, and `ignore` (keep the current state). Alarms on `AWS/DynamoDB` metrics default to `ignore`.
- **High-resolution alarms.** Period of 10, 20, or 30 seconds on a high-resolution metric, at a higher price.
- **Actions.** Each of the three states can have up to 5 actions: publish to an SNS topic, invoke a Lambda function, run an EC2 action (stop, terminate, reboot, recover), run an Auto Scaling or Application Auto Scaling policy, create a Systems Manager OpsItem or incident, or start a CloudWatch investigation.
- Actions run only on a state change. An alarm that stays in `ALARM` does not notify again. Auto Scaling actions are the exception.
- **Composite alarms.** `PutCompositeAlarm` combines other alarms with a rule expression such as `(ALARM("CpuHigh") OR ALARM("DiskHigh")) AND OK("Deploying")`. They reduce alarm noise. They cannot run EC2 or Auto Scaling actions. `ActionsSuppressor` mutes actions while another alarm is in `ALARM` (for example during a deployment).

- **Other alarm types.** Metric math alarms, anomaly detection alarms, Metrics Insights query alarms, log alarms (`PutLogAlarm`, a scheduled Logs Insights query evaluated against a threshold, no metric filter needed), and PromQL alarms for OpenTelemetry metrics.
- **Testing.** `aws cloudwatch set-alarm-state` forces a state to test the actions.
- **Quota alerts.** Service usage metrics live in the `AWS/Usage` namespace. The metric math function `SERVICE_QUOTA()` returns the quota, so an alarm can fire at, for example, 80 percent of a quota.
- **Billing alerts.** The `EstimatedCharges` metric in `AWS/Billing` exists only in `us-east-1`.

### Anomaly detection

CloudWatch trains a model on up to two weeks of metric history and draws a band of expected values that accounts for hourly, daily, and weekly patterns. An alarm can fire when the metric goes above the band, below it, or both. Use it when a fixed threshold does not fit a metric with seasonal traffic. The metric math function is `ANOMALY_DETECTION_BAND`.

### CloudWatch Logs basics

- **Retention.** Log groups keep data forever by default. Set retention per log group with `PutRetentionPolicy` (1 day to 3653 days, fixed values only).
- **Writing.** `PutLogEvents` sends batches to one log stream. The sequence token is ignored now, so parallel writes to one stream are allowed.
- **Reading.** `GetLogEvents` reads one stream. `FilterLogEvents` searches a log group with a filter pattern. `aws logs tail <group> --follow` follows a group from the CLI.
- **Encryption.** Log data is always encrypted at rest. Attach your own KMS key to a log group with `AssociateKmsKey`.
- **Log classes.** Standard has every feature. Essentials (formerly Infrequent Access, API values `ESSENTIALS` or `INFREQUENT_ACCESS`) has a lower ingestion price and no Live Tail, metric filters, subscription filters, EMF, `GetLogEvents`, or `FilterLogEvents`. It still supports Logs Insights, masking, and export to S3. The class cannot be changed after creation. From December 2026, read APIs return `ESSENTIALS` instead of `INFREQUENT_ACCESS`. A third class, Delivery, only forwards Lambda logs to S3 or Firehose and keeps events for a fixed 2 days.

### Subscription filters and export to S3

- A subscription filter streams matching log events in near real time to Kinesis Data Streams, Amazon Data Firehose, Lambda, or Amazon OpenSearch Service.
- Payloads are gzip compressed. Lambda receives them base64 encoded in `awslogs.data`.
- Up to 5 subscription filters per log group. One account-level subscription filter per Region.
- Cross-account delivery uses a CloudWatch Logs destination (`PutDestination`) in the receiving account, in front of a Kinesis stream or Firehose stream.
- `CreateExportTask` copies a time range of a log group to S3 as a batch job. Data can take up to 12 hours to become available for export. Only one export task can be active per account. It is not real time.
- For continuous archiving to S3, use a subscription filter to Firehose, not repeated export tasks.

### Logs Insights

Logs Insights runs queries over one or more log groups. Commands are chained with the pipe character. JSON log events have their fields discovered automatically. System fields start with `@`: `@timestamp`, `@message`, `@logStream`, `@log`, `@ingestionTime`. Lambda logs add `@requestId`, `@duration`, `@billedDuration`, `@maxMemoryUsed`, `@memorySize`, and `@type`.

| Command   | Purpose                                                          |
| --------- | ---------------------------------------------------------------- |
| `fields`  | Select or compute fields to display                              |
| `filter`  | Keep events that match a condition (`=`, `like`, `in`, regex)    |
| `stats`   | Aggregate (`count`, `sum`, `avg`, `min`, `max`, `pct`) with `by` |
| `parse`   | Extract fields from text with a glob or regex                    |
| `sort`    | Order results `asc` or `desc`                                    |
| `limit`   | Cap the number of returned events                                |
| `dedup`   | Remove duplicates by field                                       |
| `pattern` | Cluster events into recurring patterns                           |
| `unmask`  | Show data hidden by a data protection policy                     |

The 25 most recent errors in a JSON-logging application:

```text
fields @timestamp, level, message, requestId
| filter level = "ERROR"
| sort @timestamp desc
| limit 25
```

Slowest Lambda invocations and memory headroom:

```text
filter @type = "REPORT"
| stats avg(@duration), max(@duration), pct(@duration, 99), max(@maxMemoryUsed / 1000 / 1000) as maxMemoryUsedMB by bin(5m)
```

Extract a field from unstructured text, then aggregate:

```text
parse @message "user=* action=* status=*" as user, action, status
| filter status = "FAILED"
| stats count(*) as failures by user
| sort failures desc
```

- You pay per GB of data scanned. Narrow the time range and the log groups.
- A query times out after 60 minutes. Results stay available for 7 days.
- The API is `StartQuery` then `GetQueryResults`. Logs Insights also accepts OpenSearch PPL and OpenSearch SQL.
- Natural-language query generation and result summaries are built in (AI-assisted).

### Live Tail

Live Tail streams new log events as they arrive, with optional filtering. Use it for interactive debugging right after a deployment. Start it in the console, with `aws logs start-live-tail`, or with the `StartLiveTail` API. A CLI session lasts up to 3 hours. It is billed per minute and works only on the Standard log class.

### Data protection policies (masking)

A data protection policy detects sensitive data at ingestion and masks it at every egress point: console, Logs Insights, metric filters, and subscription filters.

```json
{
  "Name": "mask-pii",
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

- The policy has exactly two statements: `Audit` and `Deidentify`, with the same data identifiers.
- Managed data identifiers cover credentials, financial data, PII, PHI, and device identifiers. Custom data identifiers use a regex.
- Apply it per log group (`aws logs put-data-protection-policy`) or account-wide. One policy per log group.
- Only data ingested after the policy exists is masked. Older events stay in clear text.
- Only principals with `logs:Unmask` can see the original data, through `unmask(@message)` in Logs Insights or the `unmask` parameter of `GetLogEvents` and `FilterLogEvents`.
- Detections increment the `LogEventsWithFindings` metric in `AWS/Logs`. Audit findings can go to CloudWatch Logs, S3, or Firehose.

### The unified CloudWatch agent

The CloudWatch agent runs on EC2 instances, on-premises servers, and containers. It collects system metrics, log files, and traces.

```json
{
  "metrics": {
    "namespace": "CWAgent",
    "metrics_collected": {
      "mem": { "measurement": ["mem_used_percent"] },
      "disk": { "measurement": ["used_percent"], "resources": ["/"] }
    }
  },
  "logs": {
    "logs_collected": {
      "files": {
        "collect_list": [{ "file_path": "/var/log/app/app.log", "log_group_name": "app-logs" }]
      }
    }
  }
}
```

- Memory (`mem_used_percent`) and disk space (`disk_used_percent`) come only from the agent. The default namespace is `CWAgent`. Agent metrics are billed as custom metrics.
- The agent accepts custom metrics over StatsD and collectd, and accepts EMF logs, X-Ray segments, and OpenTelemetry traces.
- Store the JSON configuration in Systems Manager Parameter Store to share it across a fleet.
- The instance role needs the `CloudWatchAgentServerPolicy` managed policy.
- The agent replaces the older CloudWatch Logs agent and the EC2 monitoring scripts.

### Lambda, ECS, and structured logging

- Lambda sends everything written to stdout and stderr to the log group `/aws/lambda/<function-name>` by default. The execution role needs `logs:CreateLogGroup`, `logs:CreateLogStream`, and `logs:PutLogEvents` (managed policy `AWSLambdaBasicExecutionRole`). Logs can take a few minutes to appear.
- Lambda `LoggingConfig` sets `LogFormat` (`Text` is the default, or `JSON`), `ApplicationLogLevel`, `SystemLogLevel`, and a custom `LogGroup`. Log-level filtering needs the JSON format.
- Each invocation writes `START`, `END`, and `REPORT` lines. `REPORT` holds duration, billed duration, memory size, max memory used, and init duration on a cold start.
- ECS tasks use the `awslogs` log driver. The task execution role needs `logs:CreateLogStream` and `logs:PutLogEvents`. FireLens (`awsfirelens`) routes logs to other destinations.

```json
"logConfiguration": {
  "logDriver": "awslogs",
  "options": {
    "awslogs-group": "/ecs/orders",
    "awslogs-region": "us-east-1",
    "awslogs-stream-prefix": "web"
  }
}
```

Structured logging means one JSON object per event with stable keys. Logs Insights then filters on fields without `parse`, and metric filters can use JSON selectors.

```json
{
  "level": "ERROR",
  "message": "payment declined",
  "requestId": "989ffbf8-9ace-4817-a57c-e4dd734019ee",
  "orderId": "A-1042",
  "durationMs": 137
}
```

Log a correlation ID (request ID, trace ID) in every event. Never log secrets, tokens, or full PII.

### Dashboards and insight features

- **Dashboards.** Widgets for metrics, alarms, and Logs Insights queries. One dashboard can show several Regions and accounts. Create with `PutDashboard` and a JSON body.
- **Synthetics canaries.** Scripts (Node.js, Python, or Java) that run on a schedule as Lambda functions, as often as once per minute. They test endpoints and UI flows even with no user traffic. Use them for availability checks and broken-link or API checks.
- **CloudWatch RUM.** Real user monitoring. A snippet in the web or mobile client reports page load time, client errors, and user sessions. Data is kept 30 days.
- **Application Signals.** Automatic application performance monitoring based on OpenTelemetry instrumentation. It shows services, dependencies, latency, faults, and errors, and tracks service level objectives (SLOs). Supports Java, Python, Node.js, and .NET through ADOT auto-instrumentation on EKS, ECS, EC2, and Lambda. PHP, Ruby, and Go work through standard OpenTelemetry zero-code instrumentation.
- **Contributor Insights.** Rules over log data that show top-N contributors (top talkers, URLs with most errors, heaviest users). DynamoDB has a built-in version for most accessed keys.
- **Container Insights.** Metrics and logs for ECS, EKS, and Kubernetes clusters at cluster, service, task, and pod level. On EKS it installs through the `amazon-cloudwatch-observability` add-on.
- **Lambda Insights.** A Lambda extension, added as a layer, that reports CPU, memory, network, and cold start data per invocation through EMF.
- **ServiceLens.** The ServiceLens map and the X-Ray service map are now one feature, the trace map in the CloudWatch console. See [X-Ray](x-ray.md).

### AI-assisted troubleshooting

- **CloudWatch investigations.** A generative AI assistant that scans metrics, logs, traces, deployment events, and CloudTrail change events, then proposes root-cause hypotheses. Start one from an alarm, a metric, or a Logs Insights query, or as an alarm action. It was previewed in December 2024 as Amazon Q Developer operational investigations.
- **AWS Ops Agent.** The CloudWatch investigations page now points to AWS Ops Agent (formerly AWS DevOps Agent, renamed at re:Invent 2026) for an improved investigation experience. You start investigations from an agent space.
- **CloudWatch Omni.** An AI observability experience added in September 2026. It answers plain-language questions by writing SQL or PromQL queries and scores AI agent responses with evaluators.
- **Query assistance.** Natural-language query generation for Logs Insights and Metrics Insights, and natural-language summaries of query results.
- **Pattern analysis and log anomaly detection.** The `pattern` command groups similar events. Log anomaly detectors flag unusual patterns in a log group.
- **Generative AI observability.** Prebuilt views for model invocations and Bedrock AgentCore agents (latency, token usage, errors, traces).

## Integrations and patterns

- **EventBridge.** CloudWatch Events is the former name of [EventBridge](../integration/eventbridge.md). Alarm state changes are sent to the default event bus with source `aws.cloudwatch` and detail type `CloudWatch Alarm State Change`. Use a rule when you need a target that alarms do not support directly.
- **Notifications.** Alarm to [SNS](../integration/sns.md) topic to email, SMS, Lambda, or chat. Deployment completions from CodeDeploy and CodePipeline arrive as EventBridge events or notification rules, not as alarms.
- **Automatic rollback.** [CodeDeploy](../developer-tools/codedeploy.md) deployment groups and AppConfig can watch an alarm and roll back when it fires.
- **Scaling.** Target tracking and step scaling policies are driven by alarms. See [ELB and Auto Scaling](../networking/elb-auto-scaling.md).
- **Workload health.** Combine EC2 status checks, load balancer `HealthyHostCount` and `UnHealthyHostCount`, Route 53 health checks (which can also watch an alarm), Synthetics canaries, and container health checks. Kubernetes liveness and readiness probes are covered in [EKS](../containers/eks.md).
- **Log pipelines.** Subscription filter to Firehose to S3 for archive and [Athena](../analytics/athena.md). Subscription filter to Lambda for custom alerting. Subscription filter to [OpenSearch](../analytics/opensearch.md) for search.
- **Performance bottlenecks.** Start from a latency percentile metric, open Logs Insights for the same window, then follow the trace ID into [X-Ray](x-ray.md). Lambda `REPORT` lines show whether memory is undersized.
- **Powertools for AWS Lambda.** Logger (structured JSON), Metrics (EMF), and Tracer utilities for [Lambda](../compute/lambda.md).

## Security

- IAM actions use the prefixes `cloudwatch:` and `logs:`. `cloudwatch:PutMetricData` can be limited with the `cloudwatch:namespace` condition key.
- Services that write logs on your behalf (API Gateway, Route 53, EventBridge) need a log group resource policy (`PutResourcePolicy`) or a service role.
- A subscription filter to Lambda needs a resource-based permission that lets `logs.amazonaws.com` invoke the function. Kinesis and Firehose destinations need an IAM role that CloudWatch Logs assumes.
- Encrypt log groups with a customer managed [KMS](../security/kms.md) key through `AssociateKmsKey`. The key policy must allow the CloudWatch Logs service principal for the Region.
- Use interface VPC endpoints (`monitoring`, `logs`) so instances in private subnets can publish without internet access.
- **Sensitive data in AI logs (skill 2.3.5).** Amazon Bedrock model invocation logging is off by default. When enabled, it writes full prompts and responses to CloudWatch Logs or S3. Protect that log group with a data protection policy, a KMS key, tight IAM access, and a short retention. See [AI security](../ai/ai-security.md).
- Grant `logs:Unmask` only to roles that must see raw data. The `CloudWatchLogsFullAccess` managed policy includes it.

## Monitoring and troubleshooting

- **EC2 memory or disk metric missing.** The agent is not installed, not running, or the instance role lacks `CloudWatchAgentServerPolicy`.
- **Lambda function runs but has no logs.** The execution role lacks the `logs:` permissions.
- **Alarm stuck in `INSUFFICIENT_DATA`.** The dimensions do not match the published metric, the period is shorter than the metric interval, or the metric is sparse. Set `TreatMissingData` or a metric filter `defaultValue`.
- **Alarm fired once and never again.** Actions run on state change only. The alarm never left `ALARM`.
- **Custom metric not visible in the console.** No data in the last two weeks, wrong Region, or a different dimension combination.
- **`PutMetricData` throttled or slow in the request path.** Batch data points, publish statistic sets, or switch to EMF.
- **Logs Insights shows only `@message`.** The events are not JSON. Use `parse`, or change the application to structured logging.
- **Metric filter shows no data for past events.** Filters are not retroactive.
- **Sensitive value still visible after adding a policy.** The event was ingested before the policy, or the viewer has `logs:Unmask`.
- **Export task rejected.** Another export task is still active in the account.

## DVA-C03 notes

- DVA-C03 lists Amazon CloudWatch Logs as its own in-scope service. DVA-C02 listed only Amazon CloudWatch.
- Skill 2.3.5 is new: protect sensitive content in monitoring logs during interactions with AI services. Data protection policies and Bedrock invocation logging are the relevant features.
- Skill 4.1.5 is new: use AWS AI tools to analyze errors. CloudWatch investigations and Logs Insights query assistance apply.
- DVA-C02 had separate skills for the difference between logging, monitoring, and observability (4.2.1), for EMF custom metrics (4.1.4), and for dashboards and insights (4.1.5). DVA-C03 has no separate skills for these. The content maps to 4.2.1, 4.2.2, and 4.1.2 and stays in scope.
- DVA-C02 named readiness probes in skill 4.2.8. DVA-C03 skill 4.2.5 names health checks plus liveness and readiness probes.

## Facts and numbers

| Item                                | Value                               | Notes                                                      |
| ----------------------------------- | ----------------------------------- | ---------------------------------------------------------- |
| Dimensions per metric               | 30                                  | Hard limit                                                 |
| Metric retention, period under 60 s | 3 hours                             | High-resolution data                                       |
| Metric retention, 1-minute data     | 15 days                             | Then aggregated to 5 minutes                               |
| Metric retention, 5-minute data     | 63 days                             | Then aggregated to 1 hour                                  |
| Metric retention, 1-hour data       | 455 days (15 months)                | Maximum retention                                          |
| `PutMetricData` request size        | 1 MB, 1,000 metrics                 | gzip allowed                                               |
| `PutMetricData` rate                | 500 per second                      | Adjustable                                                 |
| Metric timestamp window             | 2 weeks past, 2 hours future        | Applies to EMF too                                         |
| EC2 basic and detailed monitoring   | 5 minutes and 1 minute              | Detailed is paid. A metric category can add 10-second CPU  |
| High-resolution alarm period        | 10, 20, or 30 seconds               | Regular alarms use multiples of 60                         |
| Actions per alarm state             | 5                                   | Per `AlarmActions`, `OKActions`, `InsufficientDataActions` |
| Alarms in one composite rule        | 100                                 | Hard limit                                                 |
| EMF metrics per log event           | 100                                 | 30 dimension keys per dimension set                        |
| Log event size                      | 1 MB                                | Was 256 KB in older material                               |
| `PutLogEvents` batch                | 1,048,576 bytes or 10,000 events    | 26 bytes overhead per event                                |
| Log retention                       | 1 day to 3653 days, or never expire | Default is never expire                                    |
| Metric filters per log group        | 100                                 | Hard limit                                                 |
| Subscription filters per log group  | 5                                   | Was 2 in older material                                    |
| Active export tasks                 | 1 per account                       | Data available after up to 12 hours                        |
| Logs Insights query timeout         | 60 minutes                          | Results kept 7 days                                        |
| Live Tail CLI session               | 3 hours                             | Sampled above 500 events per second                        |
| Anomaly detection training data     | Up to 2 weeks                       | Model retrains over time                                   |

## Exam traps and tips

- **Memory or disk space use of an EC2 instance.** Install the unified CloudWatch agent. Detailed monitoring changes the interval from 5 minutes to 1 minute. Its optional metric categories add only CPU and GPU metrics, never memory or disk space.
- **Custom metric from Lambda with the least overhead.** Embedded metric format written to stdout. `PutMetricData` adds a synchronous API call and can be throttled.
- **Metric from existing logs without code changes.** Metric filter on the log group, then an alarm on the new metric.
- **Sub-minute alerting.** High-resolution custom metric (`StorageResolution` of 1) plus a high-resolution alarm (10, 20, or 30 seconds). EC2 detailed monitoring is 1 minute, except the optional 10-second `CPUUtilization10Sec` metric from a metric category.
- **Alarm should fire only when the error is sustained.** Raise evaluation periods and use datapoints to alarm (M of N). Do not lengthen the period alone.
- **Metric emitted only when errors occur and the alarm flaps to `INSUFFICIENT_DATA`.** Set `TreatMissingData` to `notBreaching`.
- **Too many alarms for one incident.** Composite alarm. It cannot trigger Auto Scaling or EC2 actions.
- **Real-time log processing or streaming to OpenSearch, Firehose, or Lambda.** Subscription filter. Export to S3 is batch and can lag by up to 12 hours.
- **Find the slowest requests or count errors by field across log groups.** Logs Insights with `filter`, `stats`, and `sort`. A metric filter only counts going forward.
- **Mask credit card numbers or email addresses in logs.** CloudWatch Logs data protection policy. Macie scans S3, not log groups. Only new events are masked.
- **Logs kept forever and cost grows.** Set a retention policy on the log group. The default is never expire.
- **Latency SLA question.** Use `p99` or `p95`, not `Average`.
- **Test an API endpoint every minute from outside, even with no traffic.** Synthetics canary. RUM needs real users.
- **Who called an API.** That is [CloudTrail](cloudtrail.md), not CloudWatch.
- **Cheap log class but need a subscription filter or metric filter.** Not possible on Essentials (Infrequent Access). Use Standard.

## Compared with

| Need                                                  | Use                           | Not                |
| ----------------------------------------------------- | ----------------------------- | ------------------ |
| Emit a metric from code, synchronous                  | `PutMetricData`               | Metric filter      |
| Emit a metric from Lambda, asynchronous, with context | Embedded metric format        | `PutMetricData`    |
| Derive a metric from existing logs                    | Metric filter                 | EMF                |
| Numbers over time and thresholds                      | CloudWatch metrics and alarms | X-Ray              |
| Text search and aggregation over events               | CloudWatch Logs Insights      | CloudTrail         |
| Request path and latency per service                  | X-Ray traces                  | CloudWatch metrics |
| Who made an API call, and when                        | CloudTrail                    | CloudWatch Logs    |
| React to a state change or schedule                   | EventBridge                   | CloudWatch alarm   |

## References

- [CloudWatch metrics concepts](https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/cloudwatch_concepts.html)
- [PutMetricData API reference](https://docs.aws.amazon.com/AmazonCloudWatch/latest/APIReference/API_PutMetricData.html)
- [Embedded metric format specification](https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/CloudWatch_Embedded_Metric_Format_Specification.html)
- [Alarm evaluation](https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/alarm-evaluation.html)
- [Configuring how alarms treat missing data](https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/alarms-and-missing-data.html)
- [Alarm actions](https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/alarm-actions.html)
- [PutMetricAlarm API reference](https://docs.aws.amazon.com/AmazonCloudWatch/latest/APIReference/API_PutMetricAlarm.html)
- [Math expressions with metrics (`SERVICE_QUOTA` function)](https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/using-metric-math.html)
- [AWS usage metrics (`AWS/Usage` namespace)](https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/CloudWatch-Service-Quota-Integration.html)
- [CloudWatch service quotas](https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/cloudwatch_limits.html)
- [CloudWatch Logs quotas](https://docs.aws.amazon.com/AmazonCloudWatch/latest/logs/cloudwatch_limits_cwl.html)
- [PutLogEvents API reference](https://docs.aws.amazon.com/AmazonCloudWatchLogs/latest/APIReference/API_PutLogEvents.html)
- [Log classes](https://docs.aws.amazon.com/AmazonCloudWatch/latest/logs/CloudWatch_Logs_Log_Classes.html)
- [Creating metrics from log events using filters](https://docs.aws.amazon.com/AmazonCloudWatch/latest/logs/MonitoringLogData.html)
- [Real-time processing of log data with subscriptions](https://docs.aws.amazon.com/AmazonCloudWatch/latest/logs/Subscriptions.html)
- [Exporting log data to Amazon S3](https://docs.aws.amazon.com/AmazonCloudWatch/latest/logs/S3Export.html)
- [Logs Insights query syntax](https://docs.aws.amazon.com/AmazonCloudWatch/latest/logs/CWL_QuerySyntax.html)
- [Live Tail](https://docs.aws.amazon.com/AmazonCloudWatch/latest/logs/CloudWatchLogs_LiveTail.html)
- [Help protect sensitive log data with masking](https://docs.aws.amazon.com/AmazonCloudWatch/latest/logs/mask-sensitive-log-data.html)
- [CloudWatch agent](https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/Install-CloudWatch-Agent.html)
- [Manage detailed monitoring for EC2 instances](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/manage-detailed-monitoring.html)
- [Sending Lambda function logs to CloudWatch Logs](https://docs.aws.amazon.com/lambda/latest/dg/monitoring-cloudwatchlogs.html)
- [Lambda JSON and plain text log formats](https://docs.aws.amazon.com/lambda/latest/dg/monitoring-cloudwatchlogs-logformat.html)
- [Send Amazon ECS logs to CloudWatch](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/using_awslogs.html)
- [CloudWatch anomaly detection](https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/CloudWatch_Anomaly_Detection.html)
- [Synthetics canaries](https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/CloudWatch_Synthetics_Canaries.html)
- [Application Signals](https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/CloudWatch-Application-Monitoring-Sections.html)
- [CloudWatch investigations](https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/Investigations.html)
- [What is Amazon CloudWatch (CloudWatch Omni overview)](https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/WhatIsCloudWatch.html)
- [Alarm events and EventBridge](https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/cloudwatch-and-eventbridge.html)
- [Amazon Bedrock model invocation logging](https://docs.aws.amazon.com/bedrock/latest/userguide/model-invocation-logging.html)
