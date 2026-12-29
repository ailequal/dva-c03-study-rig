# Matching pairs

20 matching sets for the DVA-C03 exam. Each set is a table of correct pairs: error codes and their causes, settings and their effects, options and who holds the key. The application keeps the left column in order and shuffles the right one, and you connect each pair. The answer block explains the pairs, and links the theory file and the AWS documentation page that decides them.

## MAT-001

Match each API Gateway HTTP status code to the cause of the gateway response.

| Status code | Cause                                                                 |
| ----------- | --------------------------------------------------------------------- |
| `401`       | A JWT authorizer rejects the token because the token fails validation |
| `403`       | AWS WAF blocks the request                                            |
| `413`       | The request content length exceeds 10,485,760 bytes                   |
| `429`       | A throttling limit or the usage plan quota is exceeded                |
| `504`       | The backend integration times out                                     |

<details>
<summary>Answer</summary>

- **Explanation:** API Gateway maps each gateway response type to a default status code. Many causes share `403`, such as an AWS WAF block, an invalid API key, or a missing authentication token, and both throttling and quota errors return `429`. Learners often mix up `401` and `403`: a JWT token that fails validation returns `401`, but a failed scope or claim check returns `403`.
- **Outline:** 4.1.1
- **Topic:** [API Gateway](../theory/networking/api-gateway.md)
- **Reference:** [Gateway response types for API Gateway](https://docs.aws.amazon.com/apigateway/latest/developerguide/supported-gateway-response-types.html)

</details>

## MAT-002

Match each DynamoDB exception to its cause.

| Exception                                  | Cause                                                                             |
| ------------------------------------------ | --------------------------------------------------------------------------------- |
| `ProvisionedThroughputExceededException`   | Requests exceed the provisioned capacity of a table or a global secondary index   |
| `ConditionalCheckFailedException`          | A condition in a conditional write evaluated to false                             |
| `ValidationException`                      | A required parameter is missing or a value has the wrong data type                |
| `ResourceNotFoundException`                | The table does not exist or is too early in the `CREATING` state                  |
| `ItemCollectionSizeLimitExceededException` | Items with one partition key exceed 10 GB in a table with a local secondary index |

<details>
<summary>Answer</summary>

- **Explanation:** All five exceptions return HTTP 400, but only the capacity and size errors are safe to retry as they are. The AWS SDKs retry `ProvisionedThroughputExceededException` automatically with exponential backoff, while `ConditionalCheckFailedException`, `ValidationException`, and `ResourceNotFoundException` need a fix in the request first. Do not confuse `ProvisionedThroughputExceededException` with `RequestLimitExceeded`, which means the account-level throughput limit is exceeded.
- **Outline:** 4.1.1
- **Topic:** [DynamoDB](../theory/database/dynamodb.md)
- **Reference:** [Error handling with DynamoDB](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/Programming.Errors.html)

</details>

## MAT-003

Match each way a Lambda function is invoked to how errors are retried.

| Invocation                                      | Retry behavior                                                                          |
| ----------------------------------------------- | --------------------------------------------------------------------------------------- |
| Asynchronous invocation                         | Lambda retries function errors up to two times                                          |
| Event source mapping on a stream                | Retries the whole batch; errors block the shard until resolved or the items expire      |
| Event source mapping on a queue                 | The visibility timeout and redrive policy of the queue set retry timing and destination |
| Synchronous invocation from API Gateway         | No retry; the error response goes back to the requester                                 |
| Synchronous invocation from S3 Batch Operations | Retries the operation when the function returns `TemporaryFailure`                      |

<details>
<summary>Answer</summary>

- **Explanation:** For synchronous invocation, the invoking service decides whether to retry, so API Gateway relays the error while S3 Batch Operations retries on `TemporaryFailure`. For asynchronous invocation, Lambda itself retries up to two times, whatever the source. Learners often mix up the two event source mapping cases: a stream retries the whole batch and blocks the shard, while a queue relies on its own visibility timeout and redrive policy.
- **Outline:** 1.2.3
- **Topic:** [Lambda](../theory/compute/lambda.md)
- **Reference:** [Understanding retry behavior in Lambda](https://docs.aws.amazon.com/lambda/latest/dg/invocation-retries.html)

</details>

## MAT-004

Match each Elastic Beanstalk deployment policy to its behavior.

| Policy                        | Behavior                                                                          |
| ----------------------------- | --------------------------------------------------------------------------------- |
| All at once                   | Fastest; deploys to every instance at once, with a short loss of service possible |
| Rolling                       | Deploys to existing instances one batch at a time, with one batch out of service  |
| Rolling with additional batch | Launches an extra batch first, then rolls, so full capacity stays available       |
| Immutable                     | New instances replace the old ones only after all of them pass health checks      |
| Traffic splitting             | Canary test that sends a portion of client traffic to the new version             |

<details>
<summary>Answer</summary>

- **Explanation:** The policies trade deployment speed for availability: all at once is fastest but can cause downtime, while immutable and traffic splitting are slowest and deploy only to new instances. Rolling and rolling with additional batch both update existing instances, but only the additional batch keeps full capacity during the deployment. Learners often confuse immutable with traffic splitting; only traffic splitting sends a set percentage of client traffic to the new version for a canary test.
- **Outline:** 3.3.6
- **Topic:** [Elastic Beanstalk](../theory/compute/elastic-beanstalk.md)
- **Reference:** [Deploying applications to Elastic Beanstalk environments](https://docs.aws.amazon.com/elasticbeanstalk/latest/dg/using-features.deploy-existing-version.html)

</details>

## MAT-005

Match each CodeDeploy predefined Lambda deployment configuration to how it shifts traffic.

| Configuration                                           | Traffic shift                                               |
| ------------------------------------------------------- | ----------------------------------------------------------- |
| `CodeDeployDefault.LambdaAllAtOnce`                     | All traffic moves to the updated function at once           |
| `CodeDeployDefault.LambdaCanary10Percent10Minutes`      | 10 percent first, the remaining 90 percent 10 minutes later |
| `CodeDeployDefault.LambdaLinear10PercentEvery10Minutes` | 10 percent more every 10 minutes until all traffic moves    |
| `CodeDeployDefault.LambdaCanary10Percent15Minutes`      | 10 percent first, the remaining 90 percent 15 minutes later |
| `CodeDeployDefault.LambdaLinear10PercentEvery3Minutes`  | 10 percent more every three minutes until all traffic moves |

<details>
<summary>Answer</summary>

- **Explanation:** A canary configuration shifts traffic in two increments, while a linear configuration shifts equal increments at equal intervals until all traffic moves. The number in the name is the wait before the second increment for canary, and the interval between increments for linear. Learners most often mix up `LambdaCanary10Percent10Minutes` and `LambdaLinear10PercentEvery10Minutes`: the canary moves the remaining 90 percent in one step after 10 minutes, while the linear one adds only 10 percent every 10 minutes.
- **Outline:** 3.3.4
- **Topic:** [CodeDeploy](../theory/developer-tools/codedeploy.md)
- **Reference:** [Working with deployment configurations in CodeDeploy](https://docs.aws.amazon.com/codedeploy/latest/userguide/deployment-configurations.html)

</details>

## MAT-006

Match each Amazon S3 server-side encryption option to how its keys are managed.

| Option   | Key management                                                             |
| -------- | -------------------------------------------------------------------------- |
| SSE-S3   | Amazon S3 manages the keys; the default encryption for every bucket        |
| SSE-KMS  | One layer with an AWS KMS key that you can control and audit in CloudTrail |
| DSSE-KMS | Two layers: an AWS KMS data key, then a separate S3 managed key            |
| SSE-C    | You manage and provide the key; S3 performs the encryption and decryption  |

<details>
<summary>Answer</summary>

- **Explanation:** The four options are mutually exclusive and differ in who manages the key and how many layers of encryption apply. SSE-S3 is the default for every bucket, and SSE-C is now disabled by default for new buckets, so you must enable it with `PutBucketEncryption`. Learners often mix up SSE-KMS and DSSE-KMS: both use AWS KMS keys, but only DSSE-KMS adds a second, independent layer of AES-256 encryption.
- **Outline:** 2.2.3
- **Topic:** [S3](../theory/storage/s3.md)
- **Reference:** [Protecting data with server-side encryption](https://docs.aws.amazon.com/AmazonS3/latest/userguide/serv-side-encryption.html)

</details>

## MAT-007

Match each AWS STS operation to what it does.

| Operation                   | What it does                                                                               |
| --------------------------- | ------------------------------------------------------------------------------------------ |
| `AssumeRole`                | A caller with active AWS credentials gets role credentials, for example in another account |
| `AssumeRoleWithWebIdentity` | Trades a JWT from an OIDC provider, such as Google, for role credentials                   |
| `AssumeRoleWithSAML`        | Trades a SAML assertion from a corporate identity system for role credentials              |
| `GetSessionToken`           | Gives an existing IAM user temporary credentials, often to include MFA state               |

<details>
<summary>Answer</summary>

- **Explanation:** All four operations return temporary credentials made of an access key ID, a secret access key, and a session token. `AssumeRole` and `GetSessionToken` need valid AWS credentials to call, while `AssumeRoleWithWebIdentity` and `AssumeRoleWithSAML` are unsigned calls that trust a token or assertion from an identity provider. Learners often confuse `GetSessionToken` with `AssumeRole`: `GetSessionToken` keeps the IAM user's own identity, while `AssumeRole` switches to a role.
- **Outline:** 2.1.7
- **Topic:** [STS](../theory/security/sts.md)
- **Reference:** [Request temporary security credentials](https://docs.aws.amazon.com/IAM/latest/UserGuide/id_credentials_temp_request.html)

</details>

## MAT-008

Match each Amazon SQS queue parameter to what it controls.

| Parameter                 | Controls                                                                             |
| ------------------------- | ------------------------------------------------------------------------------------ |
| Visibility timeout        | How long a received message stays hidden from other consumers; default 30 seconds    |
| Message retention period  | How long SQS keeps a message in the queue; default 4 days, up to 14 days             |
| Delivery delay            | How long SQS waits before it delivers a new message; up to 15 minutes                |
| Receive message wait time | How long SQS waits for messages after a receive request; non-zero means long polling |
| Maximum message size      | The largest message the queue accepts, from 1 KiB to 1024 KiB                        |

<details>
<summary>Answer</summary>

- **Explanation:** Each parameter sets a time or size limit at a different point in a message's life: before delivery, while waiting for a receive, after a receive, and while stored. Learners often mix up delivery delay and visibility timeout: delivery delay hides a new message before any consumer receives it, while the visibility timeout hides a message after one consumer receives it. A receive message wait time of 0 seconds means short polling, and any non-zero value means long polling.
- **Outline:** 4.3.3
- **Topic:** [SQS](../theory/integration/sqs.md)
- **Reference:** [Configuring queue parameters using the Amazon SQS console](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-configure-queue-parameters.html)

</details>

## MAT-009

Match each CloudFormation template section to its purpose.

| Section      | Purpose                                                                          |
| ------------ | -------------------------------------------------------------------------------- |
| `Parameters` | Values passed in at runtime when you create or update a stack                    |
| `Mappings`   | Lookup tables of key-value pairs read with `Fn::FindInMap`                       |
| `Conditions` | Decide whether a resource is created or a property gets a value                  |
| `Resources`  | The required section that declares the stack resources and their properties      |
| `Outputs`    | Values returned when you view the stack properties, such as resource IDs or URLs |
| `Transform`  | Applies macros, such as the AWS SAM transform for serverless applications        |

<details>
<summary>Answer</summary>

- **Explanation:** `Resources` is the only required section; the others make a template flexible or reusable. `Parameters` take input from the user at stack creation or update, while `Mappings` hold fixed lookup values inside the template, for example per AWS Region. Learners often mix up `Conditions` and `Mappings`: a condition decides whether something is created, a mapping only returns a value.
- **Outline:** 3.3.3
- **Topic:** [CloudFormation](../theory/developer-tools/cloudformation.md)
- **Reference:** [CloudFormation template sections](https://docs.aws.amazon.com/AWSCloudFormation/latest/UserGuide/template-anatomy.html)

</details>

## MAT-010

Match each DynamoDB Accelerator (DAX) cache feature or setting to its effect.

| DAX feature                                | Effect                                                                       |
| ------------------------------------------ | ---------------------------------------------------------------------------- |
| Item cache                                 | Stores `GetItem` and `BatchGetItem` results by primary key value             |
| Query cache                                | Stores `Query` and `Scan` result sets by parameter values                    |
| Strongly consistent read                   | DAX passes it to DynamoDB and does not cache the result                      |
| Write-through operation, such as `PutItem` | Writes to the table first, then to DAX; succeeds only if both writes succeed |
| Item cache TTL of 0                        | Items refresh only after an LRU eviction or a write-through operation        |
| Query cache TTL of 0                       | Query responses are not cached                                               |

<details>
<summary>Answer</summary>

- **Explanation:** DAX keeps two separate caches, each with its own TTL and LRU eviction: the item cache for key lookups and the query cache for `Query` and `Scan` result sets. Writes such as `PutItem` are write-through, so they update the table and the item cache together. Learners often assume a TTL of 0 works the same for both caches, but it keeps items cached until eviction or a write in the item cache and turns caching off in the query cache.
- **Outline:** 4.3.4
- **Topic:** [Caching strategies](../theory/concepts/caching-strategies.md)
- **Reference:** [DAX: How it works](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/DAX.concepts.html)

</details>

## MAT-011

Match each Step Functions state type to what it does.

| State type | What it does                                                           |
| ---------- | ---------------------------------------------------------------------- |
| `Task`     | Adds a single unit of work, such as invoking a Lambda function         |
| `Choice`   | Picks one of several branches of execution based on the input          |
| `Parallel` | Runs separate branches of execution at the same time                   |
| `Map`      | Runs the same steps for each element of an input array                 |
| `Wait`     | Pauses the workflow for an amount of time or until a set date and time |
| `Pass`     | Passes its input to its output, optionally adding fixed data           |

<details>
<summary>Answer</summary>

- **Explanation:** Task states do the work, and the other states control the flow of the workflow. Learners most often mix up `Parallel` and `Map`. A `Parallel` state runs different branches side by side, while a `Map` state runs the same steps once for each item of an input array. A `Pass` state does no work and only passes, filters, or adds data.
- **Outline:** 1.1.1
- **Topic:** [AWS Step Functions](../theory/integration/step-functions.md)
- **Reference:** [Discovering workflow states to use in Step Functions](https://docs.aws.amazon.com/step-functions/latest/dg/workflow-states.html)

</details>

## MAT-012

Match each Step Functions error name to its meaning.

| Error name                 | Meaning                                                                         |
| -------------------------- | ------------------------------------------------------------------------------- |
| `States.ALL`               | Wildcard that must be alone in `ErrorEquals` and in the last retrier or catcher |
| `States.TaskFailed`        | A Task state failed; in a retrier it matches all known errors except timeouts   |
| `States.Timeout`           | A Task state or the whole execution ran longer than its `TimeoutSeconds` value  |
| `States.Permissions`       | A Task state lacked the privileges to run the specified code                    |
| `States.Runtime`           | An exception it could not process, such as `InputPath` on a null payload        |
| `States.DataLimitExceeded` | A state's input or output is larger than the payload size quota                 |

<details>
<summary>Answer</summary>

- **Explanation:** Step Functions names built-in errors with the `States.` prefix, and you list them in the `ErrorEquals` field of a Retry or Catch block. `States.ALL` and `States.TaskFailed` are both wildcards, but `States.TaskFailed` does not match `States.Timeout`. `States.ALL` does not catch `States.Runtime`, which is never retried, or `States.DataLimitExceeded`, which you must name explicitly.
- **Outline:** 1.1.3
- **Topic:** [AWS Step Functions](../theory/integration/step-functions.md)
- **Reference:** [Handling errors in Step Functions workflows](https://docs.aws.amazon.com/step-functions/latest/dg/concepts-error-handling.html)

</details>

## MAT-013

Match each CodeBuild buildspec section to its use.

| Section      | Use                                                                          |
| ------------ | ---------------------------------------------------------------------------- |
| `install`    | Install packages in the build environment, such as a code testing framework  |
| `pre_build`  | Run commands before the build, such as signing in to Amazon ECR              |
| `build`      | Run the build itself, such as running Mocha, RSpec, or sbt                   |
| `post_build` | Run commands after the build, such as pushing a Docker image to Amazon ECR   |
| `artifacts`  | Say where the build output is and how to prepare it for the S3 output bucket |
| `cache`      | Say which files to upload to an S3 cache bucket for later builds             |

<details>
<summary>Answer</summary>

- **Explanation:** The four phases run in order: `install`, `pre_build`, `build`, and `post_build`. AWS recommends the `install` phase only for installing packages, so steps such as signing in to Amazon ECR belong in `pre_build`. The `artifacts` and `cache` sections are not phases: they tell CodeBuild which files to upload to Amazon S3 as output or as cache.
- **Outline:** 3.1.1
- **Topic:** [AWS CodeBuild](../theory/developer-tools/codebuild.md)
- **Reference:** [Build specification reference for CodeBuild](https://docs.aws.amazon.com/codebuild/latest/userguide/build-spec-ref.html)

</details>

## MAT-014

Match each X-Ray concept to its meaning.

| Concept       | Meaning                                                                      |
| ------------- | ---------------------------------------------------------------------------- |
| Segment       | Data that a compute resource sends about its work on a request               |
| Subsegment    | Finer timing and details for one downstream call, such as a call to DynamoDB |
| Trace         | All the segments that a single request generates, linked by one ID           |
| Annotation    | Indexed key-value pair that you can use in filter expressions                |
| Metadata      | Key-value pair of any type that is stored in the trace but not indexed       |
| Sampling rule | Decides which requests get traced to control volume and cost                 |

<details>
<summary>Answer</summary>

- **Explanation:** Resources send segments, segments break down into subsegments, and X-Ray groups the segments of one request into a trace. Learners most often mix up annotations and metadata. Only annotations are indexed, so only annotations work in filter expressions and the `GetTraceSummaries` API. By default the X-Ray SDK traces the first request each second and five percent of any additional requests.
- **Outline:** 4.2.4
- **Topic:** [AWS X-Ray](../theory/observability/x-ray.md)
- **Reference:** [AWS X-Ray concepts](https://docs.aws.amazon.com/xray/latest/devguide/xray-concepts.html)

</details>

## MAT-015

Match each CloudWatch feature to what it does.

| Feature               | What it does                                                               |
| --------------------- | -------------------------------------------------------------------------- |
| Metric filter         | Extracts numeric values from log events to create CloudWatch metrics       |
| Alarm                 | Watches a metric against a threshold and can trigger automated actions     |
| Logs Insights         | Runs interactive queries on log data, with a choice of query languages     |
| Subscription filter   | Sends log events in real time to Kinesis Data Streams, Firehose, or Lambda |
| Dashboard             | Shows visualizations of metrics and logs in one place                      |
| Log anomaly detection | Finds unusual patterns in the log events of a log group                    |

<details>
<summary>Answer</summary>

- **Explanation:** Metric filters and subscription filters both read log events, but a metric filter turns them into metrics while a subscription filter forwards them to another service. Alarms act on metrics, including metrics that a metric filter creates. Logs Insights is for interactive queries when you investigate an issue, not for continuous monitoring.
- **Outline:** 4.1.2
- **Topic:** [Amazon CloudWatch](../theory/observability/cloudwatch.md)
- **Reference:** [What is Amazon CloudWatch?](https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/WhatIsCloudWatch.html)

</details>

## MAT-016

Match each AWS KMS operation to its use.

| Operation                         | Use                                                                   |
| --------------------------------- | --------------------------------------------------------------------- |
| `GenerateDataKey`                 | Get a new data key in plaintext plus a copy encrypted under a KMS key |
| `GenerateDataKeyWithoutPlaintext` | Get only an encrypted copy of a new data key                          |
| `Decrypt`                         | Turn a stored encrypted data key back into a plaintext data key       |
| `GenerateDataKeyPair`             | Get an asymmetric data key pair                                       |
| `GenerateRandom`                  | Get a cryptographically secure random byte string                     |

<details>
<summary>Answer</summary>

- **Explanation:** In envelope encryption you call `GenerateDataKey`, encrypt the data locally with the plaintext key, erase that key from memory, and store the encrypted key with the data. To read the data later, you call `Decrypt` on the stored encrypted data key. Learners often mix up the two data key operations: `GenerateDataKeyWithoutPlaintext` returns no plaintext key, so you call `Decrypt` when you need to use it.
- **Outline:** 2.2.4
- **Topic:** [AWS KMS](../theory/security/kms.md)
- **Reference:** [GenerateDataKey](https://docs.aws.amazon.com/kms/latest/APIReference/API_GenerateDataKey.html)

</details>

## MAT-017

Match each EventBridge event pattern operator to what it matches.

| Operator       | Matches                                                                |
| -------------- | ---------------------------------------------------------------------- |
| `prefix`       | A string value that begins with the given characters                   |
| `suffix`       | A string value that ends with the given characters                     |
| `anything-but` | Any value except the ones that you list                                |
| `numeric`      | A number that equals a value or falls within a range                   |
| `exists`       | Events in which the field is present, or absent when set to false      |
| `wildcard`     | A string that matches a pattern in which `*` stands for any characters |

<details>
<summary>Answer</summary>

- **Explanation:** Comparison operators work on leaf nodes of the event, except `$or` and `anything-but`. `exists` checks only whether a field is in the event JSON, not its value. You can combine `anything-but` with `prefix`, `suffix`, `equals-ignore-case`, or `wildcard` to exclude values that match.
- **Outline:** 1.1.8
- **Topic:** [Amazon EventBridge](../theory/integration/eventbridge.md)
- **Reference:** [Comparison operators for use in event patterns in Amazon EventBridge](https://docs.aws.amazon.com/eventbridge/latest/userguide/eb-create-pattern-operators.html)

</details>

## MAT-018

Match each Lambda concurrency and scaling setting to its effect.

| Setting                   | Effect                                                                          |
| ------------------------- | ------------------------------------------------------------------------------- |
| Reserved concurrency      | Sets aside part of the account pool for one function and caps it at that amount |
| Provisioned concurrency   | Keeps a set number of execution environments initialized ahead, at extra cost   |
| SnapStart                 | Resumes environments from a cached snapshot; no extra cost on Java runtimes     |
| Unreserved concurrency    | The pool shared by all functions that have no reserved concurrency              |
| Account concurrency limit | 1,000 concurrent executions across all functions in a Region by default         |

<details>
<summary>Answer</summary>

- **Explanation:** Reserved concurrency is both a minimum and a maximum, so it protects a critical function and also prevents it from scaling beyond that value. Learners often expect reserved concurrency to prevent cold starts, but its environments are not pre-initialized. Provisioned concurrency and SnapStart both reduce cold starts, and you cannot use both on the same function version.
- **Outline:** 4.3.1
- **Topic:** [AWS Lambda](../theory/compute/lambda.md)
- **Reference:** [Understanding Lambda Event Function scaling](https://docs.aws.amazon.com/lambda/latest/dg/lambda-concurrency.html)

</details>

## MAT-019

Match each standardized AWS SDK credential provider to where the credentials come from.

| Provider             | Credential source                                                                         |
| -------------------- | ----------------------------------------------------------------------------------------- |
| AWS access keys      | An IAM user's keys, such as `AWS_ACCESS_KEY_ID` and `AWS_SECRET_ACCESS_KEY`               |
| Web identity or OIDC | A JSON Web Token from an external identity provider, exchanged for a role through AWS STS |
| IAM Identity Center  | Credentials that AWS IAM Identity Center provides                                         |
| Container provider   | Credentials for a containerized application on Amazon ECS or Amazon EKS                   |
| IMDS provider        | An EC2 instance profile role, delivered through the instance metadata service             |
| Process provider     | An external source or process, including IAM Roles Anywhere                               |

<details>
<summary>Answer</summary>

- **Explanation:** The SDK checks credential sources in order and stops at the first valid credentials, and each SDK has its own exact order. Settings in code always take precedence, and environment variables and shared config files are ways to supply values to a provider. Learners often mix up the container and IMDS providers: ECS and EKS use the container provider, while code on an EC2 instance uses the instance profile through IMDS.
- **Outline:** 2.1.3
- **Topic:** [AWS CLI and SDKs](../theory/developer-tools/cli-sdk.md)
- **Reference:** [AWS SDKs and Tools standardized credential providers](https://docs.aws.amazon.com/sdkref/latest/guide/standardized-credentials.html)

</details>

## MAT-020

Match each Amazon Bedrock AgentCore service to its purpose.

| Service          | Purpose                                                                                |
| ---------------- | -------------------------------------------------------------------------------------- |
| Runtime          | Serverless environment that deploys and scales agents with session isolation           |
| Memory           | Short-term memory for multi-turn chats and long-term memory across sessions            |
| Gateway          | Turns APIs and Lambda functions into MCP-compatible tools for agents                   |
| Identity         | Agent identity, access, and authentication that works with existing identity providers |
| Code Interpreter | Isolated sandbox in which agents run code                                              |
| Policy           | Deterministic rules on which tools an agent can call, checked before each tool call    |

<details>
<summary>Answer</summary>

- **Explanation:** AgentCore services are modular, so you can use them together or one at a time with any framework and model. Learners most often mix up Gateway and Policy. Gateway makes your APIs available to agents as tools, while Policy integrates with Gateway to check every tool call against your rules before it runs.
- **Outline:** 1.1.10
- **Topic:** [Amazon Bedrock AgentCore](../theory/ai/bedrock-agentcore.md)
- **Reference:** [Overview](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/what-is-bedrock-agentcore.html)

</details>
