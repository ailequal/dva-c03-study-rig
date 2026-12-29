---
title: AWS Lambda
category: compute
subjects: [AWS Lambda]
outline:
  [
    "1.1.2",
    "1.2.1",
    "1.2.2",
    "1.2.3",
    "1.2.4",
    "3.1.4",
    "3.2.3",
    "3.2.4",
    "3.3.1",
    "3.3.6",
    "4.3.1",
    "4.3.2",
  ]
priority: high
last_verified: 2026-12-24
---

# AWS Lambda

AWS Lambda runs your code in response to events without servers to manage, and bills per request and per millisecond of duration. The exam guide gives it a task of its own (1.2), and skills of three domains name it. Questions cover invocation models and retries, event source mappings, concurrency and throttling, configuration limits, versions and aliases, VPC access, permissions, and error handling with destinations and dead-letter queues.

## Core concepts

- **Function.** Code plus configuration (runtime, handler, memory, timeout, execution role). The current documentation calls a standard function a "Lambda Event Function" to separate it from newer compute types (see DVA-C03 notes).
- **Execution environment.** An isolated Firecracker microVM that runs one invocation at a time. Lambda reuses a warm environment for later invocations and creates new ones to scale out.
- **Handler.** The method Lambda calls. Format depends on the runtime: `file.function` (Python, Node.js), `package.Class::method` (Java).
- **Event.** The JSON document passed to the handler. Its shape depends on the invoking service.
- **Context.** The object with runtime information: request ID, function name and version, memory limit, log group and stream, remaining time (`get_remaining_time_in_millis()` in Python, `getRemainingTimeInMillis()` in Node.js).
- **Execution role.** The IAM role the function assumes. It controls what the function can call. Its trust policy names `lambda.amazonaws.com`.
- **Resource-based policy.** The policy on the function that controls who can invoke or manage it.
- **Trigger.** A service or resource that invokes the function, by push (the service calls `Invoke`) or by poll (an event source mapping reads the source and calls the function).
- **Version and alias.** A version is an immutable snapshot of code and configuration. An alias is a named pointer to a version.
- **Concurrency.** The number of in-flight requests that the function handles at the same time. Concurrency equals requests per second multiplied by average duration in seconds.

### Execution environment lifecycle

| Phase    | What happens                                                                                                                             |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Init     | Lambda creates the environment, downloads code and layers, starts extensions, starts the runtime, then runs the code outside the handler |
| Restore  | SnapStart only. Lambda resumes the environment from a snapshot and runs after-restore hooks                                              |
| Invoke   | Lambda calls the handler. The function timeout bounds this phase, extensions included                                                    |
| Shutdown | Lambda stops the runtime and sends a `Shutdown` event to extensions                                                                      |

A **cold start** is an invocation that needs a new environment, so it pays the Init phase first. A warm invocation skips Init. Code outside the handler runs once per environment: put SDK clients, database connections, and configuration loading there. Global variables and files in `/tmp` survive between invocations of the same environment, but you cannot rely on them.

The Init phase is limited to 10 seconds for on-demand functions. If it exceeds 10 seconds, Lambda retries Init at the first invocation under the function timeout. The 10-second limit does not apply with provisioned concurrency, SnapStart, or Lambda Managed Instances. Lambda bills the Init phase.

## Features and configuration

### Invocation models

| Model                           | Who calls                                                                              | Response to the caller      | Retries by Lambda           | Failure capture                                         |
| ------------------------------- | -------------------------------------------------------------------------------------- | --------------------------- | --------------------------- | ------------------------------------------------------- |
| Synchronous (`RequestResponse`) | API Gateway, ALB, Cognito, SDK `Invoke`, function URL                                  | Function result or error    | None. The caller retries    | Caller handles the error                                |
| Asynchronous (`Event`)          | S3, SNS, EventBridge, SES, CloudFormation, SDK `Invoke` with `Event`                   | `202 Accepted` only         | 2 retries on function error | Destination or dead-letter queue                        |
| Event source mapping (poll)     | Lambda service polls SQS, Kinesis, DynamoDB Streams, MSK, Kafka, Amazon MQ, DocumentDB | None (Lambda is the caller) | Depends on the source       | Source queue DLQ, or on-failure destination for streams |

Synchronous invocation:

- The `Invoke` API defaults to `InvocationType=RequestResponse`. `DryRun` validates permissions and parameters without running the code.
- A function error still returns HTTP 200. The response carries the header `X-Amz-Function-Error` and the error payload. Check `FunctionError` in the SDK response.
- Throttles and service errors return 4xx or 5xx. AWS SDKs retry these with backoff. Lambda does not retry.

```bash
aws lambda invoke --function-name my-function \
  --invocation-type Event \
  --cli-binary-format raw-in-base64-out \
  --payload '{"orderId": "123"}' response.json
```

Asynchronous invocation:

- Lambda puts the event in an internal queue and returns `202`. A separate process reads the queue and invokes the function.
- On a function error (exception, timeout, out of memory) Lambda retries twice: 1 minute after the first attempt, then 2 minutes after the second.
- On throttles (429) and system errors (5xx) Lambda returns the event to the queue and retries for up to 6 hours, with backoff from 1 second up to 5 minutes.
- Configure with `PutFunctionEventInvokeConfig`: `MaximumRetryAttempts` (0 to 2) and `MaximumEventAgeInSeconds` (60 to 21,600).
- Events can arrive more than once. Write idempotent handlers.

### Destinations and dead-letter queues

| Property          | Destinations                                                                                                                       | Dead-letter queue                                               |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| Trigger condition | On success and on failure, configured separately                                                                                   | On failure only                                                 |
| Targets           | SQS, SNS, Lambda, EventBridge. S3 for on-failure only                                                                              | SQS standard queue or SNS standard topic                        |
| Content           | Invocation record: request, response, error details                                                                                | Original event only, error details in message attributes        |
| Scope             | Function, version, or alias                                                                                                        | Function level only (`$LATEST` setting applies to all versions) |
| Applies to        | Asynchronous invocation. On-failure also for Kinesis, DynamoDB Streams, and Kafka event source mappings                            | Asynchronous invocation only                                    |
| Permission        | Execution role (`sqs:SendMessage`, `sns:Publish`, `events:PutEvents`, `lambda:InvokeFunction`, `s3:PutObject` and `s3:ListBucket`) | Execution role (`sqs:SendMessage` or `sns:Publish`)             |

- AWS describes destinations as the preferred option over dead-letter queues.
- FIFO queues and FIFO topics are not valid targets for either.
- Configure a DLQ with `--dead-letter-config TargetArn=<arn>` on `update-function-configuration`. Configure destinations with `--destination-config` on `update-function-event-invoke-config`.
- Destinations do not fire for synchronous invocations.
- For an SQS event source, put the dead-letter queue on the source queue (redrive policy), not on the function.

```bash
aws lambda update-function-event-invoke-config --function-name my-function \
  --maximum-retry-attempts 1 --maximum-event-age-in-seconds 3600 \
  --destination-config '{"OnFailure":{"Destination":"arn:aws:sqs:us-east-1:123456789012:failed-events"}}'
```

### Event source mappings

An event source mapping (ESM) is a Lambda resource that polls a queue or stream and invokes the function synchronously with a batch of records. Create it with `CreateEventSourceMapping`. The execution role needs read permissions on the source (managed policies `AWSLambdaSQSQueueExecutionRole`, `AWSLambdaKinesisExecutionRole`, `AWSLambdaDynamoDBExecutionRole`).

Lambda invokes the function when the first of these conditions is met: the batch size is reached, the batching window expires, or the payload reaches 6 MB.

| Setting                          | SQS                                                     | Kinesis Data Streams                                                 | DynamoDB Streams                     |
| -------------------------------- | ------------------------------------------------------- | -------------------------------------------------------------------- | ------------------------------------ |
| `BatchSize` default              | 10                                                      | 100                                                                  | 100                                  |
| `BatchSize` maximum              | 10,000 standard, 10 FIFO (10,000 with provisioned mode) | 10,000                                                               | 10,000                               |
| `MaximumBatchingWindowInSeconds` | 0 to 300                                                | 0 to 300                                                             | 0 to 300                             |
| `StartingPosition`               | Not used                                                | `TRIM_HORIZON`, `LATEST`, `AT_TIMESTAMP`                             | `TRIM_HORIZON`, `LATEST`             |
| Ordering                         | FIFO only, per message group                            | Per shard                                                            | Per shard                            |
| Default behavior on error        | Batch returns to the queue after the visibility timeout | Retries the batch until success or record expiry, blocking the shard | Same as Kinesis                      |
| Concurrency control              | `ScalingConfig.MaximumConcurrency` (2 to 1,000)         | `ParallelizationFactor` (1 to 10 batches per shard)                  | `ParallelizationFactor` (1 to 10)    |
| Failed record capture            | DLQ on the source queue                                 | On-failure destination: SQS, SNS, S3                                 | On-failure destination: SQS, SNS, S3 |

A batch size above 10 requires a batching window of at least 1 second. For an SQS FIFO queue, a batching window above 0 requires provisioned mode.

SQS specifics:

- Set the queue visibility timeout to at least 6 times the function timeout, plus the batching window.
- The function timeout must not exceed the queue visibility timeout. Lambda checks this when it creates or updates the event source mapping, and returns an error.
- The execution role needs `sqs:ReceiveMessage`, `sqs:DeleteMessage`, and `sqs:GetQueueAttributes`, which the AWS managed policy `AWSLambdaSQSQueueExecutionRole` grants.
- Lambda deletes the messages after the function returns successfully. On error the whole batch becomes visible again.
- Standard queues: Lambda starts with 5 concurrent batches, adds up to 300 concurrent invocations per minute, up to 1,250 per event source mapping.
- FIFO queues: concurrency is capped by the number of active message group IDs.
- Maximum concurrency on the ESM stops one queue from consuming all function concurrency. Keep reserved concurrency equal to or above the sum of the maximum concurrency settings.
- Provisioned mode gives the ESM dedicated event pollers for faster scaling. It cannot be combined with maximum concurrency.

Kinesis and DynamoDB Streams specifics:

- Lambda processes one batch at a time per shard, in order. A failing batch blocks the shard. With default settings a poison record blocks a Kinesis shard for up to the retention period and a DynamoDB stream shard for up to 24 hours.
- `MaximumRetryAttempts` (default -1, infinite) and `MaximumRecordAgeInSeconds` (default -1, infinite, maximum 604,800) bound the retries.
- `BisectBatchOnFunctionError` splits a failed batch in two and retries each half, to isolate the bad record.
- On-failure destinations receive metadata about the failed batch (shard and sequence numbers). The S3 destination also receives the full invocation record.
- `TumblingWindowInSeconds` (0 to 900) enables stateful aggregation over fixed windows.
- A Kinesis standard iterator is polled once per second per shard and shares the shard read throughput. An enhanced fan-out consumer gets dedicated throughput over HTTP/2.
- `IteratorAge` is the metric that shows the function is falling behind.

Partial batch response:

Add `ReportBatchItemFailures` to `FunctionResponseTypes` on the ESM, then return the IDs of the failed records. Lambda retries only those records. For SQS the identifier is the `messageId`. For streams it is the sequence number, and Lambda retries from the lowest failed sequence number.

```python
def handler(event, context):
    failures = []
    for record in event["Records"]:
        try:
            process(record["body"])
        except Exception:
            failures.append({"itemIdentifier": record["messageId"]})
    return {"batchItemFailures": failures}
```

An empty `batchItemFailures` list means full success. An unhandled exception means the whole batch failed. With a FIFO queue, stop at the first failure and return that message and all later ones as failed, to preserve order.

Event filtering:

- `FilterCriteria` holds up to 5 filter patterns per ESM (adjustable to 10). Patterns are ORed. The syntax matches EventBridge event patterns.
- SQS messages that match no filter are deleted from the queue. Stream records that match no filter are skipped.
- Filtering runs before invocation, so filtered records do not invoke the function and add no invocation charges.

```json
{
  "Filters": [
    {
      "Pattern": "{\"body\": {\"type\": [\"order\"], \"amount\": [{\"numeric\": [\">\", 100]}]}}"
    }
  ]
}
```

### Configuration

- **Memory.** 128 MB to 10,240 MB. CPU scales in proportion to memory. 1,769 MB gives the equivalent of one vCPU. There is no separate CPU setting.
- **Timeout.** Default 3 seconds. Current maximum 1,800 seconds (30 minutes). Older material and many practice questions use the previous maximum of 900 seconds (15 minutes).
- **Ephemeral storage.** `/tmp`, 512 MB to 10,240 MB, private to each execution environment, encrypted at rest.
- **Environment variables.** Key-value pairs, 4 KB total. Keys reserved by Lambda cannot be set (`AWS_REGION`, `AWS_LAMBDA_FUNCTION_NAME`, `AWS_LAMBDA_FUNCTION_MEMORY_SIZE`, `AWS_LAMBDA_FUNCTION_VERSION`, `_HANDLER`, `LAMBDA_TASK_ROOT`). They are locked when you publish a version.
- **Runtimes.** Managed runtimes for Node.js, Python, Java, .NET, and Ruby. The OS-only runtime `provided.al2023` runs Go, Rust, C++, and custom runtimes through a `bootstrap` executable that implements the Runtime API. A deprecated runtime first blocks function creation, then function updates.
- **Architectures.** `x86_64` (default) or `arm64` (Graviton). `arm64` has a lower price per GB-second. Compiled dependencies must match the architecture.
- **Layers.** A .zip archive of libraries, a custom runtime, or data, extracted to `/opt`. Up to 5 layers per function. Layers count toward the 250 MB unzipped limit. Each layer version is immutable and referenced by its full version ARN. Layers work only with .zip functions. Share a layer across accounts with `add-layer-version-permission`.
- **Extensions.** Processes that integrate monitoring, security, or configuration tools. External extensions run as separate processes from `/opt/extensions` and keep running after the invocation. Internal extensions run inside the runtime process. They share the function's memory, CPU, and permissions, and their time is billed. Examples: the AWS Parameters and Secrets Lambda Extension (local HTTP cache on port 2773), the AWS AppConfig agent extension, CloudWatch Lambda Insights.
- **Logging configuration.** Log format `Text` or `JSON`, application and system log levels, and a custom log group.

### Deployment packages

| Property      | .zip archive                                                          | Container image                                              |
| ------------- | --------------------------------------------------------------------- | ------------------------------------------------------------ |
| Size limit    | 50 MB zipped by direct upload, 250 MB unzipped including layers       | 10 GB uncompressed                                           |
| Upload        | Direct (`--zip-file fileb://`) or from S3 (`--s3-bucket`, `--s3-key`) | Push to Amazon ECR, then pass `--image-uri`                  |
| Layers        | Supported                                                             | Not supported. Put dependencies in the image                 |
| Runtime       | Managed or OS-only runtime                                            | AWS base image, or any image with a runtime interface client |
| `PackageType` | `Zip`                                                                 | `Image`                                                      |

- The image must be in a private ECR repository in the same Region as the function. A repository in another account works when its repository policy allows the function's account and the `lambda.amazonaws.com` principal, and the creator's identity policy allows `ecr:BatchGetImage` and `ecr:GetDownloadUrlForLayer`.
- Lambda resolves the image tag to a digest at deploy time. Pushing a new image to the same tag does not change the function. Call `update-function-code --image-uri` again.
- Images must target a single architecture. Multi-architecture images are not supported.
- `ImageConfig` overrides `ENTRYPOINT`, `CMD`, and `WORKDIR`.
- Use `update-function-code` for code and `update-function-configuration` for settings. A function in state `Pending` or with `LastUpdateStatus=InProgress` rejects further updates with `ResourceConflictException`.

See [Amazon ECR](../containers/ecr.md) and [Docker basics](../containers/docker-basics.md).

### Versions and aliases

- `$LATEST` is the only mutable version. `PublishVersion` creates an immutable numbered version from it.
- A qualified ARN ends with a version or alias (`:function:my-function:prod`). An unqualified ARN invokes `$LATEST`.
- An alias points to one version, or to two versions with weights. Event sources and permissions that reference the alias ARN do not change when you repoint the alias.
- Weighted alias rules: at most two versions, both published (not `$LATEST`), same execution role, same dead-letter queue configuration.
- An alias cannot point to another alias.
- AWS SAM automates the shift with `AutoPublishAlias` and `DeploymentPreference`, which uses CodeDeploy (`Canary10Percent5Minutes`, `Linear10PercentEvery1Minute`, `AllAtOnce`). See [AWS SAM](../developer-tools/sam.md) and [CodeDeploy](../developer-tools/codedeploy.md).

```bash
aws lambda publish-version --function-name my-function
aws lambda update-alias --function-name my-function --name prod \
  --function-version 1 --routing-config 'AdditionalVersionWeights={"2"=0.1}'
```

### Concurrency

- **Account concurrency.** 1,000 concurrent executions per Region by default, shared by all functions. Adjustable.
- **Scaling rate.** Each function can add 1,000 execution environments every 10 seconds, up to the account limit.
- **Reserved concurrency.** Guarantees and caps a function's concurrency. Free. Lambda always keeps 100 units unreserved for the other functions. A value of 0 stops all invocations.
- **Provisioned concurrency.** Keeps a number of environments initialized, so those invocations have no cold start. Billed while configured. Set it on a version or alias, never on `$LATEST`. Requests above the provisioned amount use on-demand concurrency and can cold start.
- **Auto scaling of provisioned concurrency.** Application Auto Scaling supports target tracking on `LambdaProvisionedConcurrencyUtilization` and scheduled scaling.
- **Throttling.** When no concurrency is available, Lambda rejects the request with `TooManyRequestsException` (HTTP 429).

| Invocation model            | Behavior on throttle                                                                                    |
| --------------------------- | ------------------------------------------------------------------------------------------------------- |
| Synchronous                 | Caller receives 429 and must retry with backoff                                                         |
| Asynchronous                | Lambda retries for up to 6 hours, then sends the event to the DLQ or on-failure destination             |
| SQS event source mapping    | Messages return to the queue and are retried after the visibility timeout                               |
| Stream event source mapping | Lambda retries the batch until the records expire. Throttles do not count toward `MaximumRetryAttempts` |

```bash
aws lambda put-function-concurrency --function-name my-function \
  --reserved-concurrent-executions 100
aws lambda put-provisioned-concurrency-config --function-name my-function \
  --qualifier prod --provisioned-concurrent-executions 50
```

### SnapStart

- Lambda initializes the function when you publish a version, snapshots the memory and disk state, and resumes new environments from the snapshot.
- Supported runtimes: Java 11 and later, Python 3.12 and later, .NET 8 and later, for .zip and container image functions. Not supported: Node.js, Ruby, OS-only runtimes.
- Works only on published versions and aliases, not on `$LATEST`.
- Not compatible with provisioned concurrency, Amazon EFS, Amazon S3 Files, or ephemeral storage above 512 MB.
- No extra charge for Java. Python and .NET pay for snapshot caching and restores.
- State captured in the snapshot is shared by all environments. Generate unique IDs, random seeds, and temporary credentials after restore, and re-establish network connections. Runtime hooks run code before the snapshot and after restore.
- SAM: `SnapStart: { ApplyOn: PublishedVersions }`.

### VPC access

- Set `VpcConfig` with subnet IDs and security group IDs. Lambda creates Hyperplane elastic network interfaces in those subnets, shared by functions with the same subnet and security group combination.
- The execution role needs `ec2:CreateNetworkInterface`, `ec2:DescribeNetworkInterfaces`, `ec2:DeleteNetworkInterface` and related actions. The managed policy is `AWSLambdaVPCAccessExecutionRole`.
- A VPC-attached function loses default internet access. A public subnet does not help, because the function has no public IP address. For internet access, attach the function to private subnets that route to a NAT gateway in a public subnet.
- To reach AWS services without a NAT gateway, use VPC endpoints: gateway endpoints for S3 and DynamoDB, interface endpoints for the others. See [VPC and PrivateLink](../networking/vpc-privatelink.md).
- The database security group must allow inbound traffic from the function's security group.
- Use Amazon RDS Proxy to pool database connections when many concurrent environments connect to RDS or Aurora. See [RDS and Aurora](../database/rds-aurora.md).
- Select subnets in at least two Availability Zones.
- IAM condition keys `lambda:VpcIds`, `lambda:SubnetIds`, and `lambda:SecurityGroupIds` force functions into approved networks.

### Function URLs and response streaming

- A function URL is a dedicated HTTPS endpoint: `https://<url-id>.lambda-url.<region>.on.aws`. Attach it to `$LATEST` or to an alias.
- `AuthType` is `AWS_IAM` (SigV4-signed requests) or `NONE` (public, still gated by the resource-based policy).
- Function URLs created from October 2025 require both `lambda:InvokeFunctionUrl` and `lambda:InvokeFunction` permissions.
- CORS is configured on the function URL. The event uses the API Gateway HTTP API payload format 2.0.
- A function URL has no usage plans, API keys, request validation, or custom authorizers. Use [API Gateway](../networking/api-gateway.md) for those.
- `InvokeMode` is `BUFFERED` (default, 6 MB response) or `RESPONSE_STREAM`.
- Response streaming sends partial results as they are ready, which improves time to first byte, and raises the response limit to 200 MB. The first 6 MB are uncapped, the rest is limited to 2 MBps.
- Streaming is available through function URLs, the `InvokeWithResponseStream` API, and API Gateway proxy integrations. Node.js managed runtimes support it natively (`awslambda.streamifyResponse`). Other languages need a custom runtime or the Lambda Web Adapter.

### Test events

- The console stores private and shareable test events (JSON payloads). Shareable events are stored in an EventBridge schema registry.
- `sam local generate-event s3 put` produces a sample event. `sam local invoke -e event.json` runs the function locally in a container.
- `aws lambda invoke --payload file://event.json` tests the deployed function.

## Integrations and patterns

- **API Gateway.** Synchronous. Lambda proxy integration passes the full request and expects `statusCode`, `headers`, `body`. The API Gateway default integration timeout is 29 seconds, well below the Lambda maximum. See [API Gateway](../networking/api-gateway.md).
- **Application Load Balancer.** Synchronous. The function is a target group target. See [ELB and Auto Scaling](../networking/elb-auto-scaling.md).
- **S3 event notifications.** Asynchronous. Avoid writing to the bucket and prefix that triggers the function. See [S3](../storage/s3.md).
- **SNS.** Asynchronous. Fan-out to many functions or to SQS queues. See [SNS](../integration/sns.md).
- **SQS.** Event source mapping. Buffers load and protects downstream systems. See [SQS](../integration/sqs.md).
- **EventBridge.** Asynchronous. Rules and schedules invoke the function. See [EventBridge](../integration/eventbridge.md).
- **Kinesis and DynamoDB Streams.** Event source mapping. Near real time processing and change data capture. See [Kinesis](../integration/kinesis.md) and [DynamoDB](../database/dynamodb.md).
- **Step Functions.** Orchestrates functions with retries, catch, and waits. Prefer it to chaining functions in code or to waiting inside a function. See [Step Functions](../integration/step-functions.md).
- **Cognito, CloudFormation custom resources, CloudWatch Logs subscriptions.** Push invocations that need a resource-based policy statement.
- **Lambda@Edge and CloudFront Functions.** Lambda@Edge runs Node.js or Python functions, authored in `us-east-1`, on the four CloudFront events. CloudFront Functions run lightweight JavaScript on viewer events only. See [CloudFront](../networking/cloudfront.md).
- **Configuration and secrets.** Read from Parameter Store, Secrets Manager, or AppConfig at init, cache the value, and prefer the Lambda extensions that cache for you. See [Secrets Manager and Parameter Store](../security/secrets-manager-parameter-store.md) and [AppConfig](../developer-tools/appconfig.md).

A SAM function with an SQS event source, partial batch responses, and an on-failure destination for asynchronous invocations:

```yaml
Resources:
  OrderFunction:
    Type: AWS::Serverless::Function
    Properties:
      Handler: app.handler
      Runtime: python3.13
      Architectures: [arm64]
      MemorySize: 512
      Timeout: 30
      AutoPublishAlias: live
      ReservedConcurrentExecutions: 50
      Environment:
        Variables:
          TABLE_NAME: !Ref OrdersTable
      Policies:
        - DynamoDBCrudPolicy:
            TableName: !Ref OrdersTable
      EventInvokeConfig:
        MaximumRetryAttempts: 1
        DestinationConfig:
          OnFailure:
            Type: SQS
            Destination: !GetAtt FailedEvents.Arn
      Events:
        Orders:
          Type: SQS
          Properties:
            Queue: !GetAtt OrdersQueue.Arn
            BatchSize: 10
            FunctionResponseTypes: [ReportBatchItemFailures]
            ScalingConfig:
              MaximumConcurrency: 20
```

## Security

### Execution role and resource-based policy

| Question                                                     | Execution role                      | Resource-based policy                                    |
| ------------------------------------------------------------ | ----------------------------------- | -------------------------------------------------------- |
| What it controls                                             | What the function can access        | Who can invoke or manage the function                    |
| Attached to                                                  | IAM role assumed by Lambda          | The function, version, or alias                          |
| Needed for push triggers (S3, SNS, API Gateway, EventBridge) | No                                  | Yes: allow the service principal `lambda:InvokeFunction` |
| Needed for poll triggers (SQS, Kinesis, DynamoDB Streams)    | Yes: read permissions on the source | No                                                       |
| Cross-account invoke                                         | Not involved                        | Yes, plus an identity policy in the calling account      |

```bash
aws lambda add-permission --function-name my-function \
  --statement-id s3-invoke --action lambda:InvokeFunction \
  --principal s3.amazonaws.com \
  --source-arn arn:aws:s3:::amzn-s3-demo-bucket \
  --source-account 123456789012
```

- `AWSLambdaBasicExecutionRole` grants `logs:CreateLogGroup`, `logs:CreateLogStream`, and `logs:PutLogEvents`.
- Add `--source-arn` and `--source-account` to avoid the confused deputy problem.
- Lambda assumes the execution role for you. Do not call `sts:AssumeRole` for it in code. To act in another account, the function assumes a role in that account with STS. See [IAM](../security/iam.md) and [STS](../security/sts.md).
- `iam:PassRole` is required for the principal that creates or updates a function with a role.

### Environment variable encryption

- Lambda always encrypts environment variables at rest. The default key is the AWS managed key `aws/lambda`. No KMS permission is needed for the default key.
- You can choose a customer managed key. Users then need `kms:Decrypt` to view the values, and Lambda creates a grant on the key.
- Encryption helpers add client-side encryption: the console stores ciphertext, and the function code calls `kms:Decrypt` at run time. The execution role needs `kms:Decrypt` on the key.
- Environment variables are visible to anyone with `lambda:GetFunctionConfiguration`. With a customer managed key, the caller also needs `kms:Decrypt`. Store secrets in Secrets Manager or Parameter Store and keep only the reference in the variable. See [KMS](../security/kms.md).

### Other controls

- Code signing configurations accept only packages signed by AWS Signer profiles you trust.
- Lambda encrypts deployment packages at rest. A customer managed key for .zip packages is optional.
- Interface VPC endpoints for Lambda allow private invocation from a VPC.

## Monitoring and troubleshooting

- **Logs.** Output goes to CloudWatch Logs, log group `/aws/lambda/<function-name>` by default. The `REPORT` line shows `Duration`, `Billed Duration`, `Memory Size`, `Max Memory Used`, and `Init Duration` on cold starts. See [CloudWatch](../observability/cloudwatch.md).
- **Metrics.** `Invocations`, `Errors`, `Throttles`, `Duration`, `ConcurrentExecutions`, `IteratorAge`, `DeadLetterErrors`, `DestinationDeliveryFailures`, `AsyncEventAge`, `AsyncEventsDropped`, `ProvisionedConcurrencySpilloverInvocations`, `RecursiveInvocationsDropped`.
- **Tracing.** Set `TracingConfig` mode to `Active` and grant X-Ray write permissions to the execution role. See [X-Ray](../observability/x-ray.md).
- **Lambda Insights.** An extension that reports memory, CPU, and network metrics per function.

| Symptom or error                                                                            | Cause                                                                                          | Fix                                                                               |
| ------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `Task timed out after N seconds`                                                            | Timeout too low, slow downstream call, or no network route (VPC function calling the internet) | Raise the timeout, add a NAT gateway or VPC endpoint, set client timeouts         |
| `TooManyRequestsException` (429)                                                            | Account, reserved, or scaling-rate limit reached                                               | Raise the limit, adjust reserved concurrency, retry with backoff, buffer with SQS |
| `Runtime exited with error: signal: killed` and `Max Memory Used` equal to `Memory Size`    | Out of memory                                                                                  | Increase memory                                                                   |
| `AccessDeniedException` on a downstream call                                                | Execution role lacks the permission                                                            | Add the action to the execution role                                              |
| Trigger does not invoke the function                                                        | Missing resource-based policy statement                                                        | `add-permission` for the service principal                                        |
| No logs in CloudWatch                                                                       | Execution role lacks the `logs:*` actions                                                      | Attach `AWSLambdaBasicExecutionRole`                                              |
| `KMSAccessDeniedException`                                                                  | Role cannot use the key that encrypts the environment variables                                | Grant `kms:Decrypt` on the key                                                    |
| `RequestTooLargeException` (413, shown by some clients as `RequestEntityTooLargeException`) | Payload above 6 MB synchronous or 1 MB asynchronous                                            | Pass an S3 object reference instead                                               |
| `CodeStorageExceededException`                                                              | Regional code storage quota reached                                                            | Delete old versions and layers                                                    |
| `ResourceConflictException` (409)                                                           | Update while a previous update is in progress                                                  | Wait for `LastUpdateStatus=Successful`                                            |
| `EC2ThrottledException`, `ENILimitReachedException`                                         | VPC networking setup failed                                                                    | Check ENI quota and free IP addresses in the subnets                              |
| `IteratorAge` rising                                                                        | Stream consumer too slow or blocked by a failing batch                                         | Add shards, raise `ParallelizationFactor`, bisect on error, set retry limits      |
| SQS messages processed twice                                                                | Visibility timeout shorter than processing time                                                | Set visibility timeout to 6 times the function timeout                            |
| `DeadLetterErrors` above zero                                                               | Lambda cannot write to the DLQ                                                                 | Fix execution role permissions or the message size                                |

### Performance tuning

- Raise memory to get more CPU. Duration often drops enough to lower the total cost. AWS Lambda Power Tuning measures the best setting.
- AWS Compute Optimizer analyzes the usage history of a function (14 days by default) and recommends a memory size, for `x86_64` functions only. It also covers EC2 instances, Auto Scaling groups, EBS volumes, ECS services on Fargate, RDS and Aurora databases, and other resources. It works only after you opt in, at no charge for the default analysis.
- Initialize SDK clients and connections outside the handler, and enable HTTP keep-alive.
- Keep the package small and import only what you use, to shorten Init.
- Use provisioned concurrency for strict latency targets, SnapStart for slow-starting Java, Python, or .NET functions.
- Choose `arm64` when the dependencies support it.
- Cache static data in `/tmp` or in memory, with a refresh strategy.
- Do not wait inside a function for long external work. Use Step Functions, a queue, or a callback.

## DVA-C03 notes

- Task 1.2 keeps four Lambda skills (1.2.1 to 1.2.4). DVA-C02 skills 1.2.4 (test code), 1.2.6 (performance tuning), and 1.2.7 (near real time processing) were merged or moved. Lambda performance tuning now sits in Task 4.3 (skills 4.3.1 and 4.3.2).
- Skill 1.2.2 no longer lists "triggers, destinations" as examples. Destinations moved to skills 1.2.3 and 1.2.4, which name event source mappings explicitly.
- Skill 3.3.1 asks for packaging methods "to optimize deployment efficiency" (.zip, container images, layers). DVA-C02 skill 3.4.1 asked only to describe the options.
- Limits that changed since most DVA-C02 material was written: timeout 900 seconds to 1,800 seconds, asynchronous payload 256 KB to 1 MB, streamed response 20 MB to 200 MB, scaling rate now 1,000 environments per 10 seconds per function (the old model was a regional burst of 500 to 3,000 plus 500 per minute), SQS ESM scaling now 300 per minute up to 1,250 (was 60 per minute up to 1,000).
- Features added after DVA-C02 launched and likely to appear: SnapStart for Python and .NET, S3 as an on-failure destination, SQS ESM maximum concurrency and provisioned mode, recursive loop detection, JSON log format, function URL dual permission requirement.
- Newer Lambda compute types are not named in the DVA-C03 exam guide: durable functions (checkpointed workflows that run up to one year), Lambda Managed Instances (functions on EC2 capacity, timeout up to 90 minutes for asynchronous and most ESM invocations), Lambda Web Functions, and Lambda MicroVMs. Know that they exist. Expect questions on standard functions.

## Facts and numbers

| Item                         | Value                                          | Notes                                                                                               |
| ---------------------------- | ---------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Timeout                      | 1,800 seconds (30 minutes)                     | Default 3 seconds. Was 900 seconds in older material                                                |
| Memory                       | 128 MB to 10,240 MB                            | 1 MB increments. 1,769 MB equals one vCPU                                                           |
| Ephemeral storage (`/tmp`)   | 512 MB to 10,240 MB                            | Default 512 MB. Up to 32,768 MB for a function that uses `AcceleratorConfig`                        |
| Environment variables        | 4 KB total                                     | Hard limit                                                                                          |
| Layers per function          | 5                                              | Hard limit                                                                                          |
| .zip package                 | 50 MB zipped (direct upload), 250 MB unzipped  | Unzipped limit includes layers                                                                      |
| Container image              | 10 GB                                          | Uncompressed, all layers                                                                            |
| Synchronous payload          | 6 MB request, 6 MB response                    | Hard limit                                                                                          |
| Streamed response            | 200 MB                                         | 2 MBps after the first 6 MB                                                                         |
| Asynchronous payload         | 1 MB                                           | Was 256 KB in older material                                                                        |
| Account concurrency          | 1,000 per Region                               | Adjustable                                                                                          |
| Concurrency scaling rate     | 1,000 environments per 10 seconds per function | Hard limit                                                                                          |
| Unreserved concurrency floor | 100                                            | Cannot be reserved                                                                                  |
| Synchronous request rate     | 10 times the concurrency                       | Per function                                                                                        |
| Asynchronous retries         | 2                                              | Configurable 0 to 2                                                                                 |
| Asynchronous event age       | 6 hours                                        | Configurable 60 to 21,600 seconds                                                                   |
| ESM batch payload            | 6 MB                                           | Hard limit                                                                                          |
| ESM batching window          | 0 to 300 seconds                               | Default 0 for SQS, Kinesis, DynamoDB                                                                |
| ESM filters                  | 5 per mapping                                  | Adjustable to 10                                                                                    |
| SQS ESM scaling              | 5 batches, plus 300 per minute, up to 1,250    | Standard queues, default mode                                                                       |
| Init phase                   | 10 seconds                                     | Not for provisioned concurrency, SnapStart, or Lambda Managed Instances                             |
| Resource-based policy        | 20 KB                                          | Hard limit                                                                                          |
| Code storage per Region      | 300 GB                                         | .zip functions and layers, all versions. Not adjustable: use self-managed S3 code storage beyond it |
| Recursive loop detection     | About 16 invocations in one chain              | SQS, SNS, S3, EventBridge custom buses                                                              |
| Console test events          | 10 per function                                | Private events                                                                                      |

## Exam traps and tips

- **A function must access an RDS instance in a private subnet and call a public third-party API.** Attach the function to private subnets and route them to a NAT gateway. A public subnet or an internet gateway alone does not give a function internet access.
- **A VPC function times out when calling DynamoDB or S3.** Add a gateway VPC endpoint (or a NAT gateway). The execution role is not the problem when the symptom is a timeout.
- **S3 uploads must trigger processing, and failed events must be kept with the error details.** S3 invokes asynchronously: configure an on-failure destination. A DLQ keeps only the event, without the response details.
- **An SQS-triggered function fails on some messages and the whole batch is reprocessed.** Enable `ReportBatchItemFailures` and return `batchItemFailures`. The failed-message DLQ belongs on the source queue, not on the function.
- **One bad record blocks a Kinesis shard.** Configure `BisectBatchOnFunctionError`, `MaximumRetryAttempts`, `MaximumRecordAgeInSeconds`, and an on-failure destination.
- **Eliminate cold starts for a latency-sensitive API.** Provisioned concurrency on an alias. Reserved concurrency does not pre-warm anything.
- **Protect a downstream database from too many connections.** Reserved concurrency caps the function. Add RDS Proxy for connection pooling.
- **Stop a runaway function immediately.** Set reserved concurrency to 0.
- **Shift 10% of traffic to a new version.** Weighted alias with `AdditionalVersionWeights`, or SAM `DeploymentPreference` with CodeDeploy. Both versions must be published. `$LATEST` is not allowed.
- **Provisioned concurrency or SnapStart on `$LATEST`.** Not possible. Publish a version.
- **Dependencies exceed 250 MB unzipped.** Package the function as a container image (up to 10 GB). Layers do not raise the 250 MB limit.
- **Share common libraries across many functions.** Use a layer (up to 5 per function, .zip functions only).
- **The function needs more CPU.** Increase memory. There is no CPU setting.
- **A synchronous caller gets HTTP 200 but the function failed.** Check the `X-Amz-Function-Error` header or `FunctionError` field.
- **A workload runs longer than the Lambda timeout.** Split it with Step Functions or move it to ECS or Fargate. Check which maximum the question assumes (15 minutes in older questions, 30 minutes in current documentation).
- **API Gateway returns 504 while the function succeeds later.** The integration timeout (29 seconds by default) is shorter than the function duration. Switch to an asynchronous pattern.
- **Secrets in environment variables.** Encrypted at rest by default with `aws/lambda`. For a compliance requirement to control the key, use a customer managed key. For rotation, use Secrets Manager.
- **Process messages in order.** SQS FIFO with message group IDs, or a stream with one batch per shard. Standard SQS does not preserve order.
- **Reduce SQS polling cost and invocations.** Raise the batch size and add a batching window. Filter criteria drop unwanted messages before invocation.
- **A new image was pushed with the same tag but the function runs old code.** Lambda pinned the digest. Run `update-function-code` again.
- **Cross-account invocation.** Resource-based policy on the function plus an identity policy in the caller's account.

## Compared with

| Need                                                | Lambda                                         | Alternative                                              |
| --------------------------------------------------- | ---------------------------------------------- | -------------------------------------------------------- |
| Long-running or stateful process                    | Bounded by the function timeout                | ECS or Fargate task, or Step Functions for orchestration |
| Container with full control of runtime and ports    | Container image must implement the Runtime API | [ECS and Fargate](../containers/ecs-fargate.md)          |
| Edge logic on every viewer request, sub-millisecond | Lambda@Edge is heavier                         | CloudFront Functions                                     |
| Managed web platform with EC2 access                | Not applicable                                 | [Elastic Beanstalk](elastic-beanstalk.md)                |

| Property                       | CloudFront Functions                                                                        | Lambda@Edge                                               |
| ------------------------------ | ------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| Language                       | JavaScript                                                                                  | Node.js, Python                                           |
| Events                         | Viewer request, viewer response                                                             | Viewer and origin request and response                    |
| Network and file system access | One network call per invocation, only to an origin of the same distribution. No file system | Yes                                                       |
| Request body access            | No                                                                                          | Yes                                                       |
| Package size                   | 10 KB                                                                                       | 50 MB                                                     |
| Memory                         | 2 MB                                                                                        | 128 MB on viewer events, up to 10,240 MB on origin events |
| Scale                          | Millions of requests per second                                                             | 10,000 requests per second per Region                     |

## References

- [EphemeralStorage in the AWS Lambda API reference](https://docs.aws.amazon.com/lambda/latest/api/API_EphemeralStorage.html)
- [Lambda quotas](https://docs.aws.amazon.com/lambda/latest/dg/gettingstarted-limits.html)
- [Creating and configuring an Amazon SQS event source mapping](https://docs.aws.amazon.com/lambda/latest/dg/services-sqs-configure.html)
- [AWSLambdaSQSQueueExecutionRole](https://docs.aws.amazon.com/aws-managed-policy/latest/reference/AWSLambdaSQSQueueExecutionRole.html)
- [Understanding the Lambda execution environment lifecycle](https://docs.aws.amazon.com/lambda/latest/dg/lambda-runtime-environment.html)
- [How Lambda handles errors and retries with asynchronous invocation](https://docs.aws.amazon.com/lambda/latest/dg/invocation-async-error-handling.html)
- [Capturing records of Lambda asynchronous invocations (destinations and dead-letter queues)](https://docs.aws.amazon.com/lambda/latest/dg/invocation-async-retain-records.html)
- [How Lambda processes records from stream and queue-based event sources](https://docs.aws.amazon.com/lambda/latest/dg/invocation-eventsourcemapping.html)
- [CreateEventSourceMapping API reference](https://docs.aws.amazon.com/lambda/latest/api/API_CreateEventSourceMapping.html)
- [Control which events Lambda sends to your function (event filtering)](https://docs.aws.amazon.com/lambda/latest/dg/invocation-eventfiltering.html)
- [Configuring scaling behavior for SQS event source mappings](https://docs.aws.amazon.com/lambda/latest/dg/services-sqs-scaling.html)
- [Handling errors for an SQS event source in Lambda](https://docs.aws.amazon.com/lambda/latest/dg/services-sqs-errorhandling.html)
- [Configuring partial batch response with Kinesis Data Streams and Lambda](https://docs.aws.amazon.com/lambda/latest/dg/services-kinesis-batchfailurereporting.html)
- [Understanding Lambda function scaling](https://docs.aws.amazon.com/lambda/latest/dg/lambda-concurrency.html)
- [Lambda scaling behavior](https://docs.aws.amazon.com/lambda/latest/dg/scaling-behavior.html)
- [Configuring provisioned concurrency for a function](https://docs.aws.amazon.com/lambda/latest/dg/provisioned-concurrency.html)
- [Improving startup performance with Lambda SnapStart](https://docs.aws.amazon.com/lambda/latest/dg/snapstart.html)
- [Giving Lambda functions access to resources in an Amazon VPC](https://docs.aws.amazon.com/lambda/latest/dg/configuration-vpc.html)
- [Control access to Lambda function URLs](https://docs.aws.amazon.com/lambda/latest/dg/urls-auth.html)
- [Response streaming for Lambda functions](https://docs.aws.amazon.com/lambda/latest/dg/configuration-response-streaming.html)
- [Implement Lambda canary deployments using a weighted alias](https://docs.aws.amazon.com/lambda/latest/dg/configuring-alias-routing.html)
- [Managing Lambda dependencies with layers](https://docs.aws.amazon.com/lambda/latest/dg/chapter-layers.html)
- [Create a Lambda function using a container image](https://docs.aws.amazon.com/lambda/latest/dg/images-create.html)
- [Securing Lambda environment variables](https://docs.aws.amazon.com/lambda/latest/dg/configuration-envvars-encryption.html)
- [Encrypting Lambda .zip deployment packages](https://docs.aws.amazon.com/lambda/latest/dg/encrypt-zip-package.html)
- [Lambda runtimes](https://docs.aws.amazon.com/lambda/latest/dg/lambda-runtimes.html)
- [Types of metrics for Lambda functions](https://docs.aws.amazon.com/lambda/latest/dg/monitoring-metrics-types.html)
- [Use Lambda recursive loop detection to prevent infinite loops](https://docs.aws.amazon.com/lambda/latest/dg/invocation-recursion.html)
- [Differences between CloudFront Functions and Lambda@Edge](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/edge-functions-choosing.html)
- [What is AWS Compute Optimizer?](https://docs.aws.amazon.com/compute-optimizer/latest/ug/what-is-compute-optimizer.html)
