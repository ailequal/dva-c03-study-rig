---
title: AWS X-Ray
category: observability
subjects: [AWS X-Ray]
outline: ["4.1.2", "4.2.4", "4.3.5"]
priority: high
last_verified: 2026-12-24
---

# AWS X-Ray

AWS X-Ray collects traces: records of how one request travels through your application and the services it calls. Exam questions ask how to enable tracing on a given platform, why traces are missing, how to search traces by a business value (annotations), and how sampling works.

## Core concepts

- **Trace.** All the data for one request, identified by a trace ID. Format: `1-<8 hex digits of epoch time>-<24 hex digits>`, for example `1-5759e988-bd862e3fe1be46a994272793`.
- **Segment.** The work one service did for the request: host, request, response, start and end time, errors. Each compute resource sends its own segment.
- **Subsegment.** A finer breakdown inside a segment: one call to an AWS service, an HTTP API, an SQL database, or a block of your code.
- **Inferred segment.** A node that X-Ray builds from a subsegment for a downstream service that sends no segment of its own (for example DynamoDB).
- **Service graph and trace map.** The JSON graph of services and edges that X-Ray derives from traces. The console draws it as the trace map (called the service map in older material). It shows latency and error rates per node.
- **Sampling.** The rule that decides which requests are traced. It controls cost.
- **Tracing header.** The HTTP header `X-Amzn-Trace-Id` that carries the trace ID, parent segment ID, and sampling decision between services.
- **Annotation.** A key-value pair that X-Ray indexes. You can filter and group traces by it. Values are strings, numbers, or Booleans.
- **Metadata.** A key-value pair with a value of any type, including objects and lists. It is stored with the trace but not indexed, so you cannot search on it.
- **Error, fault, throttle.** `Error` is a 4xx client error. `Fault` is a 5xx server error. `Throttle` is a 429.
- **Group.** A named filter expression. Each group gets its own trace map and CloudWatch metrics.
- **Insights.** Automatic detection of abnormal fault rates in a group.

## Features and configuration

### Current status: maintenance mode for the X-Ray SDKs and daemon

- On 2026-02-25 the X-Ray SDKs and the X-Ray daemon entered maintenance mode. AWS now releases only security fixes for them. No end-of-support date is published.
- The X-Ray service itself is not deprecated. It still stores, indexes, and displays traces, and its API is unchanged.
- AWS recommends OpenTelemetry for new instrumentation: the AWS Distro for OpenTelemetry (ADOT) SDKs and auto-instrumentation agents, or CloudWatch Application Signals.
- To replace the daemon, use the CloudWatch agent (version 1.300025.0 or later accepts traces from both OpenTelemetry and X-Ray SDKs), the ADOT Collector, or the OTLP endpoint for traces.
- Source: [X-Ray SDK and daemon support timeline](https://docs.aws.amazon.com/xray/latest/devguide/xray-sdk-daemon-timeline.html).
- The exam guide still lists AWS X-Ray, and the concepts below (segments, annotations, sampling, daemon, header) remain the tested vocabulary.

| X-Ray concept                 | OpenTelemetry equivalent                     |
| ----------------------------- | -------------------------------------------- |
| Segment                       | Server span                                  |
| Subsegment                    | Non-server span                              |
| Annotations and metadata      | Span attributes                              |
| Sampling rules                | Sampler (ADOT can read X-Ray sampling rules) |
| `X-Amzn-Trace-Id` propagation | W3C Trace Context propagation                |
| X-Ray daemon                  | CloudWatch agent or OpenTelemetry Collector  |

### Instrumenting an application with the X-Ray SDK

The SDK does three jobs: it traces incoming HTTP requests (a filter or middleware), it instruments AWS SDK clients, and it instruments outgoing HTTP and SQL calls. The SDK does not call the X-Ray API. It sends segment documents over UDP to the daemon.

Python: patch libraries, then add annotations and metadata.

```python
from aws_xray_sdk.core import xray_recorder, patch_all

patch_all()  # instruments boto3, botocore, requests, and other supported libraries

@xray_recorder.capture("process_order")  # custom subsegment
def process_order(order):
    subsegment = xray_recorder.current_subsegment()
    subsegment.put_annotation("customer_tier", order["tier"])  # indexed, filterable
    subsegment.put_metadata("order", order)  # not indexed
```

Node.js: wrap the AWS SDK client and the HTTP module.

```javascript
const AWSXRay = require("aws-xray-sdk");
const { DynamoDBClient } = require("@aws-sdk/client-dynamodb");

const ddb = AWSXRay.captureAWSv3Client(new DynamoDBClient({})); // AWS SDK v3
AWSXRay.captureHTTPsGlobal(require("https")); // outgoing HTTP calls
```

- AWS SDK for JavaScript v2 uses `AWSXRay.captureAWS(require('aws-sdk'))` for all clients or `captureAWSClient` for one client. Do not use both.
- Java uses the `AWSXRayServletFilter` for incoming requests. For AWS SDK clients it uses the instrumentor submodule (automatic), a `TracingHandler` (AWS SDK v1), or a `TracingInterceptor` (AWS SDK v2).
- An uninstrumented AWS SDK client produces no subsegments. The downstream service then does not appear on the trace map.

### Annotations and metadata

| Property                     | Annotations                          | Metadata                         |
| ---------------------------- | ------------------------------------ | -------------------------------- |
| Indexed                      | Yes                                  | No                               |
| Usable in filter expressions | Yes, `annotation[key]`               | No                               |
| Value types                  | String, number, Boolean              | Any, including objects and lists |
| Limit                        | 50 indexed per trace                 | Bounded by segment size          |
| Typical use                  | Customer tier, order type, tenant ID | Full payloads, debug data        |

### Sampling

- Default rule: the first request each second (the reservoir) plus 5 percent of additional requests (the rate).
- A custom sampling rule has a priority (1 to 9999, lowest number evaluated first), a reservoir size, a fixed rate, and matching criteria: service name, service type, host, HTTP method, URL path, resource ARN, and optional attributes. The X-Ray SDK ignores rules that set attributes and supports only a resource ARN of `*`.
- An optional `SamplingRateBoost` (maximum rate and cooldown window) lets X-Ray raise the sampling rate for a rule during anomalies.
- Rules defined in the X-Ray console or with `CreateSamplingRule` are central. You change them without redeploying code. The service divides the reservoir across all running instances.
- The SDK and ADOT fetch central rules with `GetSamplingRules` and report usage with `GetSamplingTargets`. The X-Ray SDK makes these calls through the daemon on TCP port 2000.
- Rules in a local JSON file apply per instance, so the effective reservoir multiplies by the instance count. Changing them needs a redeploy.
- In the console the rate is a percentage from 0 to 100. In a JSON document it is a decimal from 0 to 1.
- The sampling decision is made once, by the first service that handles the request, and travels in the tracing header (`Sampled=1` or `Sampled=0`).

Central rule for `aws xray create-sampling-rule --cli-input-json`:

```json
{
  "SamplingRule": {
    "RuleName": "checkout-posts",
    "Priority": 100,
    "ReservoirSize": 10,
    "FixedRate": 0.1,
    "ServiceName": "checkout",
    "ServiceType": "*",
    "Host": "*",
    "HTTPMethod": "POST",
    "URLPath": "/api/checkout/*",
    "ResourceARN": "*",
    "Version": 1
  }
}
```

Local sampling document used by the SDK when it cannot reach central rules:

```json
{
  "version": 2,
  "rules": [
    {
      "description": "Trace few health checks",
      "host": "*",
      "http_method": "GET",
      "url_path": "/health",
      "fixed_target": 0,
      "rate": 0.01
    }
  ],
  "default": { "fixed_target": 1, "rate": 0.05 }
}
```

### The X-Ray daemon

The daemon listens on UDP port 2000 for segment documents, buffers them, and uploads them in batches with `PutTraceSegments`. It also proxies sampling API calls on TCP port 2000. It needs AWS credentials with write permission.

| Platform              | How the daemon runs                                                 | Where permissions come from               |
| --------------------- | ------------------------------------------------------------------- | ----------------------------------------- |
| EC2                   | You install and start it (user data script or package)              | Instance profile role                     |
| ECS on EC2 or Fargate | Sidecar container in the same task (`amazon/aws-xray-daemon` image) | Task role                                 |
| Elastic Beanstalk     | Built into the platform, turned on with an option                   | Environment instance profile              |
| Lambda                | Managed by Lambda when active tracing is on                         | Execution role                            |
| On-premises or local  | Run the binary with `-o` (local mode)                               | Credentials file or environment variables |

Useful daemon options:

| Option               | Meaning                                                      |
| -------------------- | ------------------------------------------------------------ |
| `-o`, `--local-mode` | Do not check EC2 instance metadata                           |
| `-n`, `--region`     | Region to send segments to                                   |
| `-b`, `--bind`       | UDP address and port for segments (default `127.0.0.1:2000`) |
| `-t`, `--bind-tcp`   | TCP address and port for sampling calls                      |
| `-r`, `--role-arn`   | Assume a role, used to send traces to another account        |
| `-c`, `--config`     | Path to a YAML configuration file                            |

ECS sidecar container definition:

```json
{
  "name": "xray-daemon",
  "image": "amazon/aws-xray-daemon",
  "cpu": 32,
  "memoryReservation": 256,
  "portMappings": [{ "containerPort": 2000, "protocol": "udp" }]
}
```

- In `awsvpc` network mode (always the case on Fargate) containers in a task share `localhost`, so the SDK default address works.
- In bridge mode, link the containers and set `AWS_XRAY_DAEMON_ADDRESS` to `xray-daemon:2000` in the application container.

Elastic Beanstalk `.ebextensions/xray-daemon.config`:

```yaml
option_settings:
  aws:elasticbeanstalk:xray:
    XRayEnabled: true
```

Elastic Beanstalk does not provide the daemon on its Amazon ECS based Docker platform (the old Multicontainer Docker platform). Run it as a container there.

### Lambda tracing

```bash
aws lambda update-function-configuration \
  --function-name my-function \
  --tracing-config Mode=Active
```

- `Active`: Lambda samples invocations, creates the function segments, and sends them to X-Ray. No daemon to install.
- `PassThrough` (default): Lambda only forwards the tracing header to downstream calls. It sends no segments by itself, even when the incoming header says `Sampled=1`.
- In CloudFormation set `TracingConfig: { Mode: Active }` on `AWS::Lambda::Function`. In SAM set `Tracing: Active` on the function or in `Globals`.
- Your code cannot modify the function segment. Use the SDK to add subsegments, annotations, and metadata inside the handler.
- You cannot change the sampling rate that Lambda applies to a function (1 request per second plus 5 percent) when Lambda makes the decision. An upstream service that already sampled the request decides instead.
- X-Ray tracing is not supported for event source mappings from Amazon MSK, self-managed Kafka, Amazon MQ, or Amazon DocumentDB.

### Environment variables

| Variable                   | Purpose                                                                                                                         |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `AWS_XRAY_DAEMON_ADDRESS`  | Host and port of the daemon. Default `127.0.0.1:2000`. Set by Lambda automatically.                                             |
| `AWS_XRAY_CONTEXT_MISSING` | Behavior when code records data with no open segment: `RUNTIME_ERROR`, `LOG_ERROR`, or `IGNORE_ERROR`. Lambda sets `LOG_ERROR`. |
| `AWS_XRAY_TRACING_NAME`    | Service name the SDK uses for segments.                                                                                         |
| `AWS_XRAY_SDK_ENABLED`     | Set to `false` to turn the SDK off.                                                                                             |
| `_X_AMZN_TRACE_ID`         | The tracing header for the current Lambda invocation. Set by Lambda, changes per invocation.                                    |

Current SDK versions default `AWS_XRAY_CONTEXT_MISSING` to `LOG_ERROR`. Older versions defaulted to `RUNTIME_ERROR`, which threw an exception.

### Tracing header

```text
X-Amzn-Trace-Id: Root=1-5759e988-bd862e3fe1be46a994272793;Parent=53995c3f42cd8ad8;Sampled=1
```

- `Root` is the trace ID. `Parent` is the ID of the calling segment. `Sampled` is the sampling decision.
- The first X-Ray-integrated service that receives the request adds the header if it is missing.
- A client can send its own header. Strip it from untrusted requests if you do not want callers to force sampling.
- `Lineage` can be appended by Lambda and other services. Do not use it.

### API actions

| Action                              | Use                                                                                                   |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `PutTraceSegments`                  | Upload segment documents (called by the daemon or directly)                                           |
| `PutTelemetryRecords`               | Upload daemon health telemetry                                                                        |
| `GetSamplingRules`                  | Read central sampling rules                                                                           |
| `GetSamplingTargets`                | Report sampling statistics and get a reservoir quota                                                  |
| `GetServiceGraph`                   | Get the service graph JSON for a time range                                                           |
| `GetTraceSummaries`                 | List trace IDs and summaries (with annotations) for a time range, optionally with a filter expression |
| `BatchGetTraces`                    | Get full traces (all segments) for a list of trace IDs                                                |
| `GetTraceGraph`                     | Get the service graph for specific trace IDs                                                          |
| `CreateGroup`, `CreateSamplingRule` | Manage groups and sampling rules                                                                      |
| `PutEncryptionConfig`               | Choose the KMS key for encryption at rest                                                             |

The usual read pattern is `GetTraceSummaries` to find trace IDs, then `BatchGetTraces` to download them. When CloudWatch Transaction Search is on, traces are not indexed in X-Ray and `BatchGetTraces` cannot find them.

### Filter expressions, groups, and Insights

```text
service("api.example.com") { fault }
annotation[customer_tier] = "gold" AND responsetime > 5
http.status != 200
duration >= 5 AND duration <= 8
edge("api.example.com", "backend.example.com") { error }
http.url CONTAINS "/v2/" AND !ok
```

- Keywords include `ok`, `error`, `throttle`, `fault`, `partial`, `responsetime`, `duration`, `http.status`, `http.url`, `http.method`, `user`, `service()`, `edge()`, and `annotation[key]`.
- `responsetime` is the time until the response was sent. `duration` is the total time including all downstream calls.
- A group stores a filter expression. X-Ray publishes group metrics to CloudWatch every minute, so you can alarm on, for example, the fault count of one customer tier. The `Default` group cannot be deleted.
- Changing a group's filter expression affects only new traces.
- Insights is enabled per group. It models the expected fault rate and opens an insight when faults exceed it. Insight notifications go to EventBridge.

### Storage and console

- Traces and service graph data are kept for 30 days.
- X-Ray pages now live in the CloudWatch console (trace map, traces). The ServiceLens map was merged into the trace map.
- CloudWatch Transaction Search can ingest all spans into the `aws/spans` log group and index a percentage as trace summaries.

## Integrations and patterns

- **API Gateway.** Active tracing is a stage setting and works for REST APIs only. API Gateway applies X-Ray sampling rules, adds the tracing header, and sends its own segments. See [API Gateway](../networking/api-gateway.md).
- **Lambda.** Active tracing as above. Lambda adds a service node and a function node to the trace map. See [Lambda](../compute/lambda.md).
- **ECS and Fargate.** Daemon sidecar plus a task role. See [ECS and Fargate](../containers/ecs-fargate.md).
- **Elastic Beanstalk.** `XRayEnabled` option plus instance profile permissions. See [Elastic Beanstalk](../compute/elastic-beanstalk.md).
- **EC2.** Install the daemon in user data and attach an instance profile. See [EC2](../compute/ec2.md).
- **SNS.** A topic passes the trace context from an instrumented publisher to its subscribers. Active tracing on the topic also sends SNS segments, and needs an X-Ray resource-based policy when configured outside the console. See [SNS](../integration/sns.md).
- **SQS.** The trace header travels in the `AWSTraceHeader` message system attribute. It does not count against message size or attribute quotas. Lambda consumers are linked to the sender's trace automatically. Other consumers must read the attribute and continue the trace in code. See [SQS](../integration/sqs.md).
- **Application Load Balancer.** Adds or updates `X-Amzn-Trace-Id` on requests but sends no segments to X-Ray.
- **EventBridge and Step Functions.** EventBridge propagates the trace header from an instrumented `PutEvents` caller to targets. Step Functions has a tracing setting per state machine.
- **CloudWatch.** Application Signals, the trace map, Logs correlation, and CloudWatch investigations all read X-Ray traces. See [CloudWatch](cloudwatch.md).
- **Finding a bottleneck.** Open the trace map, pick the node with high latency or faults, filter traces with `responsetime > N`, and read the subsegment timeline to see which downstream call is slow.

## Security

- `AWSXRayDaemonWriteAccess` is the managed policy for anything that sends traces: `xray:PutTraceSegments`, `xray:PutTelemetryRecords`, `xray:GetSamplingRules`, `xray:GetSamplingTargets`, and `xray:GetSamplingStatisticSummaries`.
- `AWSXrayReadOnlyAccess` covers console and read APIs (`GetServiceGraph`, `GetTraceSummaries`, `BatchGetTraces`). `AWSXrayFullAccess` adds management of groups, sampling rules, and encryption. Note the lowercase "ray" in these two policy names.
- `AWSXRayAPIKeyAccess` (added October 2026) lets an IAM user send spans to the OTLP traces endpoint with an X-Ray API key (bearer token).
- Attach the write policy to the right role: instance profile (EC2, Elastic Beanstalk), task role (ECS), or execution role (Lambda).
- For cross-account tracing, run the daemon with `--role-arn` so it assumes a role in the central account.
- Data is always encrypted at rest. `PutEncryptionConfig` switches from the default key to the AWS managed key `aws/xray` or a customer managed [KMS](../security/kms.md) key.
- The daemon sends data to the X-Ray endpoint over HTTPS. In a private subnet, add an interface VPC endpoint for X-Ray.
- Do not put secrets or PII in annotations or metadata. Anyone with read access to traces can see them.

## Monitoring and troubleshooting

- **No traces from EC2.** The daemon is not running, the instance profile lacks `AWSXRayDaemonWriteAccess`, or the SDK sends to the wrong address.
- **No traces from ECS.** No daemon sidecar in the task, the task role lacks permissions, or `AWS_XRAY_DAEMON_ADDRESS` is not set in bridge mode.
- **No traces from Lambda.** Active tracing is off (the function is in `PassThrough`), or the execution role lacks `xray:PutTraceSegments`.
- **Lambda appears on the map but DynamoDB or S3 does not.** The AWS SDK client is not instrumented. Patch or wrap it.
- **Only a small share of requests has a trace.** That is sampling. Add a higher-priority custom rule with a higher rate for the path you debug.
- **Cannot filter traces by a custom value.** It was recorded as metadata. Record it as an annotation.
- **Exception about a missing segment or context.** Code recorded data outside an open segment. Set `AWS_XRAY_CONTEXT_MISSING=LOG_ERROR`, or open a segment first.
- **Trace breaks at an SQS queue.** A non-Lambda consumer does not continue the trace automatically. Read `AWSTraceHeader` and set the parent in code.
- **API Gateway HTTP API shows no traces.** X-Ray tracing is for REST APIs only.
- **The daemon logs `AccessDeniedException`.** The role in use lacks the write policy, or the daemon points at the wrong Region (`-n`).

## DVA-C03 notes

- AWS X-Ray is in scope for both DVA-C02 and DVA-C03.
- DVA-C02 had a separate skill for annotations (4.2.4, add annotations for tracing services) next to 4.2.6 (implement tracing). DVA-C03 keeps one skill, 4.2.4 (implement tracing by using AWS services and tools). Annotations stay in scope.
- Since DVA-C02 was written, the X-Ray SDKs and daemon moved to maintenance mode (2026-02-25) and AWS recommends OpenTelemetry. Expect DVA-C03 answers to accept ADOT, the CloudWatch agent, or Application Signals as tracing tools in addition to the X-Ray SDK.
- The X-Ray console moved into the CloudWatch console, and the service map is now called the trace map.

## Facts and numbers

| Item                                | Value                                    | Notes                                        |
| ----------------------------------- | ---------------------------------------- | -------------------------------------------- |
| Daemon port                         | UDP 2000 (segments), TCP 2000 (sampling) | Default bind `127.0.0.1`                     |
| Default sampling                    | 1 request per second, then 5 percent     | Reservoir plus rate                          |
| Sampling rule priority              | 1 to 9999                                | Lowest number wins                           |
| Custom sampling rules per Region    | 25                                       | Adjustable                                   |
| Groups per account                  | 25                                       | Per Region, not adjustable                   |
| Indexed annotations per trace       | 50                                       | Hard limit                                   |
| Segment document size               | 64 KB                                    | Send subsegments separately to stay under it |
| Trace document size                 | 100 KB to 500 KB                         | Dynamic upper limit                          |
| Segments per second                 | 2,600                                    | Per Region, not adjustable                   |
| Trace and service graph retention   | 30 days                                  | Not configurable                             |
| Trace IDs per `BatchGetTraces` call | 5                                        | Hard limit                                   |
| SDKs and daemon maintenance mode    | Since 2026-02-25                         | Security fixes only                          |

## Exam traps and tips

- **Search or group traces by user ID, tenant, or order type.** Add an annotation. Metadata is not indexed.
- **Store a large object with the trace for later debugging only.** Metadata.
- **Enable tracing on Lambda with the least effort.** Turn on active tracing (`TracingConfig` mode `Active`, or `Tracing: Active` in SAM). Do not install a daemon. Do not add a layer for the daemon.
- **Enable tracing on ECS or Fargate.** Add the daemon as a sidecar container, expose UDP 2000, and grant the task role `AWSXRayDaemonWriteAccess`. The task execution role is the wrong role.
- **Enable tracing on Elastic Beanstalk.** Set `XRayEnabled: true` in `.ebextensions` or the console, and add permissions to the instance profile.
- **Application on EC2 is instrumented but nothing arrives.** The daemon is missing or the instance profile lacks permissions. The SDK alone never calls the X-Ray API.
- **Reduce tracing cost without code changes.** Lower the rate in a central sampling rule. Local rules need a redeploy.
- **Trace every request for one endpoint during an incident.** Add a rule with priority 1, a matching URL path, and a rate of 100 percent.
- **Which port must be open between application and daemon.** UDP 2000.
- **Which header carries the trace ID.** `X-Amzn-Trace-Id`. In Lambda the value is in `_X_AMZN_TRACE_ID`.
- **Get full trace data through the API.** `GetTraceSummaries` returns IDs, then `BatchGetTraces` returns segments. `GetServiceGraph` returns the map only.
- **Find which downstream call is slow in a microservice chain.** X-Ray trace map and subsegment timeline. CloudWatch metrics show that latency is high, not where.
- **Who deleted a resource.** [CloudTrail](cloudtrail.md), not X-Ray.
- **New project in 2026 asks for the recommended instrumentation.** OpenTelemetry with ADOT or Application Signals, with traces still sent to X-Ray. The X-Ray SDKs and daemon are in maintenance mode.

## Compared with

| Question                     | X-Ray                                             | CloudWatch Logs         | CloudTrail               |
| ---------------------------- | ------------------------------------------------- | ----------------------- | ------------------------ |
| Data type                    | Traces                                            | Log events              | API activity events      |
| Answers                      | Where is the latency or error in the request path | What did the code print | Who called which API     |
| Needs code or config changes | Yes, instrumentation or active tracing            | Usually no              | No                       |
| Sampling                     | Yes                                               | No                      | No                       |
| Retention                    | 30 days                                           | Configurable            | 90 days in event history |

| Collector        | Receives                                                  | Status                         |
| ---------------- | --------------------------------------------------------- | ------------------------------ |
| X-Ray daemon     | X-Ray SDK segments over UDP 2000                          | Maintenance mode               |
| CloudWatch agent | X-Ray SDK and OpenTelemetry traces, plus metrics and logs | Supported, replaces the daemon |
| ADOT Collector   | OpenTelemetry traces and metrics                          | Supported                      |

## References

- [X-Ray SDK and daemon support timeline](https://docs.aws.amazon.com/xray/latest/devguide/xray-sdk-daemon-timeline.html)
- [Migrating from X-Ray instrumentation to OpenTelemetry instrumentation](https://docs.aws.amazon.com/xray/latest/devguide/xray-sdk-migration.html)
- [AWS X-Ray concepts](https://docs.aws.amazon.com/xray/latest/devguide/xray-concepts.html)
- [Instrumenting your application for X-Ray](https://docs.aws.amazon.com/xray/latest/devguide/xray-instrumenting-your-app.html)
- [X-Ray daemon](https://docs.aws.amazon.com/xray/latest/devguide/xray-daemon.html)
- [Configuring the X-Ray daemon](https://docs.aws.amazon.com/xray/latest/devguide/xray-daemon-configuration.html)
- [Running the X-Ray daemon on Amazon ECS](https://docs.aws.amazon.com/xray/latest/devguide/xray-daemon-ecs.html)
- [Running the X-Ray daemon on Elastic Beanstalk](https://docs.aws.amazon.com/xray/latest/devguide/xray-daemon-beanstalk.html)
- [Configuring sampling rules](https://docs.aws.amazon.com/xray/latest/devguide/xray-console-sampling.html)
- [Using sampling rules with the X-Ray API](https://docs.aws.amazon.com/xray/latest/devguide/xray-api-sampling.html)
- [Using filter expressions](https://docs.aws.amazon.com/xray/latest/devguide/xray-console-filters.html)
- [Configuring groups](https://docs.aws.amazon.com/xray/latest/devguide/xray-console-groups.html)
- [Using X-Ray insights](https://docs.aws.amazon.com/xray/latest/devguide/xray-console-insights.html)
- [X-Ray identity-based policy examples and managed policies](https://docs.aws.amazon.com/xray/latest/devguide/security_iam_id-based-policy-examples.html)
- [X-Ray endpoints and quotas](https://docs.aws.amazon.com/general/latest/gr/xray.html)
- [BatchGetTraces API reference](https://docs.aws.amazon.com/xray/latest/api/API_BatchGetTraces.html)
- [Configuring the X-Ray SDK for Python (environment variables)](https://docs.aws.amazon.com/xray/latest/devguide/xray-sdk-python-configuration.html)
- [Visualize Lambda function invocations using X-Ray](https://docs.aws.amazon.com/lambda/latest/dg/services-xray.html)
- [Lambda environment variables](https://docs.aws.amazon.com/lambda/latest/dg/configuration-envvars.html)
- [API Gateway active tracing support for X-Ray](https://docs.aws.amazon.com/xray/latest/devguide/xray-services-apigateway.html)
- [Amazon SQS and X-Ray](https://docs.aws.amazon.com/xray/latest/devguide/xray-services-sqs.html)
- [Amazon SNS and X-Ray](https://docs.aws.amazon.com/xray/latest/devguide/xray-services-sns.html)
- [CloudWatch Transaction Search](https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/CloudWatch-Transaction-Search.html)
