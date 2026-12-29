# Which service?

120 items for the timed "Which service?" rounds of the application. Each item is a one-line requirement and three or four AWS services or features that are often confused. Exactly one fits. The answer block says why, and links the theory file and the AWS documentation page that decides it.

The application shows the options in a different order in each round, so do not rely on the letters.

## QP-001

A containerized batch job runs for 3 hours as one process, and the team must not provision or manage any servers.

- A. AWS Lambda function with the maximum timeout
- B. AWS Lambda function with provisioned concurrency
- C. Amazon ECS task on AWS Fargate
- D. Amazon EC2 instances in an Auto Scaling group

<details>
<summary>Answer</summary>

- **Answer:** C
- **Why:** Fargate runs containers without provisioning, configuring, or scaling virtual machines. A Lambda invocation stops at the maximum timeout of 1,800 seconds (30 minutes), or 5,400 seconds (90 minutes) for some invocations on Lambda Managed Instances, whatever concurrency setting you use.
- **Outline:** 3.3.2
- **Topic:** [ECS and Fargate](../theory/containers/ecs-fargate.md)
- **Reference:** [Configure Lambda Event Function timeout](https://docs.aws.amazon.com/lambda/latest/dg/configuration-timeout.html)

</details>

## QP-002

The team already deploys with Kubernetes manifests and kubectl and wants AWS to manage the control plane.

- A. Amazon EKS
- B. Amazon ECS on AWS Fargate
- C. Amazon ECS on Amazon EC2

<details>
<summary>Answer</summary>

- **Answer:** A
- **Why:** With Amazon EKS, AWS manages the Kubernetes control plane, so Kubernetes manifests and tools keep working. Amazon ECS is a different orchestrator that describes containers in its own JSON task definitions, whatever the launch type.
- **Outline:** 3.3.2
- **Topic:** [EKS](../theory/containers/eks.md)
- **Reference:** [What is Amazon EKS?](https://docs.aws.amazon.com/eks/latest/userguide/what-is-eks.html)

</details>

## QP-003

Event sources and permissions must keep one function ARN while each release moves it to a newly published Lambda version.

- A. The unqualified function ARN, which invokes $LATEST
- B. A published function version
- C. A Lambda layer version
- D. A Lambda alias

<details>
<summary>Answer</summary>

- **Answer:** D
- **Why:** An alias is a pointer to a function version that you can update, so callers keep the alias ARN. A published version is an immutable snapshot, and each new version gets its own ARN.
- **Outline:** 3.2.4
- **Topic:** [Lambda](../theory/compute/lambda.md)
- **Reference:** [Create an alias for a Lambda Event Function](https://docs.aws.amazon.com/lambda/latest/dg/configuration-aliases.html)

</details>

## QP-004

Ten .zip-packaged Lambda functions must share one copy of a common library that can be updated apart from their code.

- A. A Lambda alias
- B. A Lambda layer
- C. Lambda environment variables
- D. A container image for each function

<details>
<summary>Answer</summary>

- **Answer:** B
- **Why:** A layer is a .zip archive of supplementary code that shares dependencies across functions and updates them independently of function code. An alias only points to a function version and carries no code.
- **Outline:** 3.3.1
- **Topic:** [Lambda](../theory/compute/lambda.md)
- **Reference:** [Managing Lambda Event Function dependencies with layers](https://docs.aws.amazon.com/lambda/latest/dg/chapter-layers.html)

</details>

## QP-005

A latency-sensitive API on Lambda must respond in double-digit milliseconds with no cold starts during business hours.

- A. Provisioned concurrency on an alias
- B. Reserved concurrency
- C. Lambda SnapStart
- D. A higher memory setting

<details>
<summary>Answer</summary>

- **Answer:** A
- **Why:** Provisioned concurrency keeps pre-initialized execution environments ready to respond in double-digit milliseconds. Reserved concurrency only reserves and caps concurrency, and AWS recommends provisioned concurrency for strict cold start requirements that SnapStart cannot meet.
- **Outline:** 4.3.1
- **Topic:** [Lambda](../theory/compute/lambda.md)
- **Reference:** [Configuring provisioned concurrency for an Event Function](https://docs.aws.amazon.com/lambda/latest/dg/provisioned-concurrency.html)

</details>

## QP-006

A Lambda function must never run more than 50 concurrent executions, to protect a downstream database, at no extra cost.

- A. Provisioned concurrency of 50
- B. A weighted alias
- C. Reserved concurrency of 50
- D. A function timeout of 50 seconds

<details>
<summary>Answer</summary>

- **Answer:** C
- **Why:** Reserved concurrency sets aside concurrency for the function and prevents it from scaling beyond that limit, with no additional charges. Provisioned concurrency pre-initializes environments and incurs additional charges.
- **Outline:** 1.2.2
- **Topic:** [Lambda](../theory/compute/lambda.md)
- **Reference:** [Configuring reserved concurrency for an Event Function](https://docs.aws.amazon.com/lambda/latest/dg/configuration-concurrency.html)

</details>

## QP-007

A Java Lambda function initializes slowly; cut startup latency without paying for environments kept initialized all day.

- A. Provisioned concurrency
- B. Reserved concurrency
- C. Larger ephemeral storage
- D. Lambda SnapStart

<details>
<summary>Answer</summary>

- **Answer:** D
- **Why:** SnapStart resumes new environments from a cached snapshot of the initialized environment, with no additional cost for Java managed runtimes. Provisioned concurrency also removes startup latency but incurs additional charges.
- **Outline:** 1.2.2
- **Topic:** [Lambda](../theory/compute/lambda.md)
- **Reference:** [Improving startup performance with Lambda SnapStart](https://docs.aws.amazon.com/lambda/latest/dg/snapstart.html)

</details>

## QP-008

A Lambda function needs 2 GB of uncompressed libraries and model files packaged with its code.

- A. .zip archive uploaded through Amazon S3
- B. Container image stored in Amazon ECR
- C. .zip archive with the libraries split into five layers
- D. .zip archive uploaded directly to Lambda

<details>
<summary>Answer</summary>

- **Answer:** B
- **Why:** A container image can be up to 10 GB uncompressed, including all layers. A .zip deployment package is limited to 250 MB unzipped including layers, so an S3 upload or layers do not raise the limit.
- **Outline:** 3.3.1
- **Topic:** [Lambda](../theory/compute/lambda.md)
- **Reference:** [Lambda quotas](https://docs.aws.amazon.com/lambda/latest/dg/gettingstarted-limits.html)

</details>

## QP-009

Builds must pull npm packages from a private repository that fetches and stores packages from npmjs.com on demand.

- A. Amazon ECR private repository
- B. Amazon S3 bucket with versioning
- C. AWS CodeArtifact
- D. AWS CodeBuild local cache

<details>
<summary>Answer</summary>

- **Answer:** C
- **Why:** CodeArtifact connects a private repository to public ones such as npmjs.com and fetches and stores packages on demand. Amazon ECR is a container image registry, not an npm package repository.
- **Outline:** 3.1.1
- **Topic:** [CodeArtifact and CodeCommit](../theory/developer-tools/codeartifact-codecommit.md)
- **Reference:** [What is AWS CodeArtifact?](https://docs.aws.amazon.com/codeartifact/latest/ug/welcome.html)

</details>

## QP-010

Every commit must move through source, build, manual approval, and deploy stages of one modeled release process.

- A. AWS CodeBuild
- B. AWS CodeDeploy
- C. AWS CodeArtifact
- D. AWS CodePipeline

<details>
<summary>Answer</summary>

- **Answer:** D
- **Why:** CodePipeline models and automates the stages of a release and offers a manual approval action that stops the execution until someone approves. CodeDeploy only deploys application revisions to compute targets.
- **Outline:** 3.3.5
- **Topic:** [CodePipeline](../theory/developer-tools/codepipeline.md)
- **Reference:** [Add a manual approval action to a stage](https://docs.aws.amazon.com/codepipeline/latest/userguide/approvals.html)

</details>

## QP-011

New application revisions must be deployed to Amazon EC2 instances and to on-premises servers in a company data center.

- A. AWS Elastic Beanstalk
- B. AWS CodeDeploy
- C. AWS CodeBuild
- D. AWS CloudFormation

<details>
<summary>Answer</summary>

- **Answer:** B
- **Why:** CodeDeploy automates deployments to EC2 instances, on-premises instances, Lambda functions, and ECS services. Elastic Beanstalk deploys to the EC2 instances or EKS clusters that it provisions for an environment.
- **Outline:** 3.3.4
- **Topic:** [CodeDeploy](../theory/developer-tools/codedeploy.md)
- **Reference:** [What is CodeDeploy?](https://docs.aws.amazon.com/codedeploy/latest/userguide/welcome.html)

</details>

## QP-012

An Elastic Beanstalk update must place the new version only on new instances in a separate Auto Scaling group.

- A. Immutable
- B. Rolling with additional batch
- C. Rolling
- D. All at once

<details>
<summary>Answer</summary>

- **Answer:** A
- **Why:** Immutable launches a full set of new instances in a separate Auto Scaling group, alongside the old ones. Rolling with additional batch launches only one extra batch, then deploys in batches to the existing instances too.
- **Outline:** 3.3.6
- **Topic:** [Elastic Beanstalk](../theory/compute/elastic-beanstalk.md)
- **Reference:** [Deployment policies and settings](https://docs.aws.amazon.com/elasticbeanstalk/latest/dg/using-features.rolling-version-deploy.html)

</details>

## QP-013

Elastic Beanstalk must send 10% of client traffic to the new version for an evaluation period before shifting the rest.

- A. Immutable
- B. Rolling with additional batch
- C. Rolling
- D. Traffic splitting

<details>
<summary>Answer</summary>

- **Answer:** D
- **Why:** Traffic splitting launches new instances and forwards a set percentage of client traffic to them for an evaluation period. Immutable also launches new instances, but replaces the old ones after health checks pass, without a percentage split.
- **Outline:** 3.3.6
- **Topic:** [Elastic Beanstalk](../theory/compute/elastic-beanstalk.md)
- **Reference:** [Deployment policies and settings](https://docs.aws.amazon.com/elasticbeanstalk/latest/dg/using-features.rolling-version-deploy.html)

</details>

## QP-014

A Lambda deployment through CodeDeploy must shift 10% of traffic, wait five minutes, then shift the remaining 90%.

- A. CodeDeployDefault.LambdaAllAtOnce
- B. CodeDeployDefault.LambdaLinear10PercentEvery1Minute
- C. CodeDeployDefault.LambdaCanary10Percent5Minutes
- D. CodeDeployDefault.HalfAtATime

<details>
<summary>Answer</summary>

- **Answer:** C
- **Why:** The canary configuration shifts 10 percent of traffic first and the remaining 90 percent five minutes later. The linear configuration keeps shifting 10 percent every minute until all traffic is shifted.
- **Outline:** 3.3.6
- **Topic:** [CodeDeploy](../theory/developer-tools/codedeploy.md)
- **Reference:** [Working with deployment configurations in CodeDeploy](https://docs.aws.amazon.com/codedeploy/latest/userguide/deployment-configurations.html)

</details>

## QP-015

Infrastructure must be written in TypeScript with loops, classes, and reusable constructs, then deployed through CloudFormation.

- A. AWS CDK
- B. AWS SAM
- C. CloudFormation StackSets
- D. CloudFormation nested stacks

<details>
<summary>Answer</summary>

- **Answer:** A
- **Why:** The AWS CDK defines infrastructure in languages such as TypeScript, with loops and inheritance, and deploys through CloudFormation. An AWS SAM template is a CloudFormation extension with shorthand syntax, not a general-purpose programming language.
- **Outline:** 3.3.3
- **Topic:** [CDK](../theory/developer-tools/cdk.md)
- **Reference:** [What is the AWS CDK?](https://docs.aws.amazon.com/cdk/v2/guide/home.html)

</details>

## QP-016

A developer must run a Lambda function on a laptop, inside a local Docker container, before deploying it to AWS.

- A. aws lambda invoke
- B. sam local invoke
- C. cdk deploy
- D. CloudFormation change set

<details>
<summary>Answer</summary>

- **Answer:** B
- **Why:** The AWS SAM CLI builds the function in a local container using Docker and then invokes it. aws lambda invoke calls the Invoke API of the Lambda service, so the function must already exist in AWS.
- **Outline:** 3.2.1
- **Topic:** [SAM](../theory/developer-tools/sam.md)
- **Reference:** [Introduction to testing with sam local invoke](https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/using-sam-cli-local-invoke.html)

</details>

## QP-017

Before updating a production stack, the team must preview how the proposed template changes would affect its running resources.

- A. CloudFormation drift detection
- B. CloudFormation StackSets
- C. CloudFormation nested stacks
- D. CloudFormation change set

<details>
<summary>Answer</summary>

- **Answer:** D
- **Why:** A change set previews how proposed changes to a stack might impact running resources, and you then decide whether to execute it. Drift detection compares the actual resource configuration with the current template, not with a proposed update.
- **Outline:** 3.3.3
- **Topic:** [CloudFormation](../theory/developer-tools/cloudformation.md)
- **Reference:** [Update CloudFormation stacks using change sets](https://docs.aws.amazon.com/AWSCloudFormation/latest/UserGuide/using-cfn-updating-stacks-changesets.html)

</details>

## QP-018

One CloudFormation template must be deployed as stacks in 12 accounts and 4 Regions with a single operation.

- A. CloudFormation nested stacks
- B. CloudFormation change sets
- C. CloudFormation StackSets
- D. CloudFormation cross-stack references

<details>
<summary>Answer</summary>

- **Answer:** C
- **Why:** StackSets create, update, or delete stacks across multiple accounts and Regions with a single operation. Nested stacks reuse common templates by referencing them from other templates with the AWS::CloudFormation::Stack resource.
- **Outline:** 3.3.3
- **Topic:** [CloudFormation](../theory/developer-tools/cloudformation.md)
- **Reference:** [Managing stacks across accounts and Regions with StackSets](https://docs.aws.amazon.com/AWSCloudFormation/latest/UserGuide/what-is-cfnstacksets.html)

</details>

## QP-019

A feature flag must roll out gradually and roll back automatically when an Amazon CloudWatch alarm goes into ALARM.

- A. AWS Systems Manager Parameter Store
- B. AWS AppConfig
- C. AWS Secrets Manager
- D. Lambda environment variables

<details>
<summary>Answer</summary>

- **Answer:** B
- **Why:** AppConfig validates a change, rolls it out gradually, and automatically rolls it back when a monitored CloudWatch alarm goes into ALARM. Parameter Store can stay the value source, but AppConfig adds that deployment safety.
- **Outline:** 3.1.4
- **Topic:** [AppConfig](../theory/developer-tools/appconfig.md)
- **Reference:** [AWS Systems Manager Parameter Store](https://docs.aws.amazon.com/systems-manager/latest/userguide/systems-manager-parameter-store.html)

</details>

## QP-020

Untagged container images older than 14 days must be removed from a repository automatically.

- A. Amazon ECR lifecycle policy
- B. Amazon ECR tag immutability
- C. Amazon ECR image scanning
- D. Amazon ECR replication

<details>
<summary>Answer</summary>

- **Answer:** A
- **Why:** An ECR lifecycle policy expires images that match its rules, such as tag status and days since push, within 24 hours. Tag immutability only prevents image tags from being overwritten.
- **Outline:** 3.1.2
- **Topic:** [ECR](../theory/containers/ecr.md)
- **Reference:** [Automate the cleanup of images by using lifecycle policies in Amazon ECR](https://docs.aws.amazon.com/AmazonECR/latest/userguide/LifecyclePolicies.html)

</details>

## QP-021

Every new message must stay hidden from consumers for 2 minutes after it is sent, with no change to the producer code.

- A. SQS visibility timeout of 2 minutes
- B. SQS delay queue with a 2-minute delivery delay
- C. SQS long polling with a 20-second wait time
- D. SQS message retention period of 2 minutes

<details>
<summary>Answer</summary>

- **Answer:** B
- **Why:** A delay queue hides each new message when it is first added, for up to 15 minutes. A visibility timeout hides a message only after a consumer has received it.
- **Outline:** 1.1.2
- **Topic:** [Amazon SQS](../theory/integration/sqs.md)
- **Reference:** [Amazon SQS delay queues](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-delay-queues.html)

</details>

## QP-022

Consumers poll an SQS queue that is often empty, and most ReceiveMessage calls return nothing but still cost money.

- A. Short polling with a smaller batch size
- B. A delay queue with a 15-minute delay
- C. Long polling with ReceiveMessageWaitTimeSeconds above 0
- D. A longer visibility timeout on the queue

<details>
<summary>Answer</summary>

- **Answer:** C
- **Why:** Long polling waits until a message is available or the wait time expires, which reduces empty responses and cost. Short polling sends an immediate response, even when no messages are found.
- **Outline:** 4.3.3
- **Topic:** [Amazon SQS](../theory/integration/sqs.md)
- **Reference:** [Amazon SQS short and long polling](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-short-and-long-polling.html)

</details>

## QP-023

A worker sometimes needs more time than the visibility timeout for one large message, and other workers must not receive that message meanwhile.

- A. A message timer on that message
- B. Long polling on the queue
- C. A dead-letter queue for the queue
- D. ChangeMessageVisibility to extend that message's timeout

<details>
<summary>Answer</summary>

- **Answer:** D
- **Why:** ChangeMessageVisibility extends or shortens the visibility timeout of a received message, so it stays hidden while the worker finishes. A message timer only delays a new message before its first delivery.
- **Outline:** 1.1.3
- **Topic:** [Amazon SQS](../theory/integration/sqs.md)
- **Reference:** [Amazon SQS visibility timeout](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-visibility-timeout.html)

</details>

## QP-024

Messages that fail processing 5 times must leave the main SQS queue and be kept apart for later analysis.

- A. A dead-letter queue with a redrive policy and maxReceiveCount of 5
- B. A delay queue that holds each message for 5 minutes
- C. A visibility timeout 5 times longer than the processing time
- D. A FIFO queue with a separate message group for failed messages

<details>
<summary>Answer</summary>

- **Answer:** A
- **Why:** maxReceiveCount is the number of times a consumer can receive a message before SQS moves it to the dead-letter queue. A longer visibility timeout only delays redelivery and never moves the message.
- **Outline:** 1.1.3
- **Topic:** [Amazon SQS](../theory/integration/sqs.md)
- **Reference:** [Using dead-letter queues in Amazon SQS](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-dead-letter-queues.html)

</details>

## QP-025

A producer may retry SendMessage after a timeout, and the queue must drop the duplicate without the producer setting an ID.

- A. SQS standard queue with long polling
- B. SQS standard queue with a dead-letter queue
- C. SQS FIFO queue with content-based deduplication
- D. SNS standard topic with an SQS standard queue subscribed

<details>
<summary>Answer</summary>

- **Answer:** C
- **Why:** Content-based deduplication uses a SHA-256 hash of the body, so a retry within the 5-minute deduplication interval adds no duplicate. Standard queues can introduce duplicate messages.
- **Outline:** 1.1.3
- **Topic:** [Amazon SQS](../theory/integration/sqs.md)
- **Reference:** [Exactly-once processing in Amazon SQS](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/FIFO-queues-exactly-once-processing.html)

</details>

## QP-026

A Lambda function reads SQS batches of 10, and when one message fails, the 9 that succeeded must not be processed again.

- A. A longer visibility timeout on the source queue
- B. ReportBatchItemFailures, returning the failed IDs in batchItemFailures
- C. A higher maxReceiveCount on the queue's redrive policy
- D. An on-failure destination for asynchronous invocation

<details>
<summary>Answer</summary>

- **Answer:** B
- **Why:** With ReportBatchItemFailures, the function returns only the failed message IDs, so only those become visible again. By default, a batch error makes all its messages visible again, including the successful ones.
- **Outline:** 1.2.3
- **Topic:** [AWS Lambda](../theory/compute/lambda.md)
- **Reference:** [Handling errors for an SQS event source in Lambda](https://docs.aws.amazon.com/lambda/latest/dg/services-sqs-errorhandling.html)

</details>

## QP-027

S3 invokes a Lambda function asynchronously, and failed events must be kept together with the error details from the function's response.

- A. A dead-letter queue configured on the function
- B. A redrive policy on an SQS queue
- C. ReportBatchItemFailures on an event source mapping
- D. An on-failure destination for asynchronous invocation

<details>
<summary>Answer</summary>

- **Answer:** D
- **Why:** A destination receives an invocation record with details about the request and the response. A dead-letter queue receives only the content of the event, without details about the response.
- **Outline:** 1.2.3
- **Topic:** [AWS Lambda](../theory/compute/lambda.md)
- **Reference:** [Capturing records of Lambda asynchronous invocations](https://docs.aws.amazon.com/lambda/latest/dg/invocation-async-retain-records.html)

</details>

## QP-028

A Lambda function reads a Kinesis data stream, and every batch that Lambda discards after its retries must be recorded in an SQS queue.

- A. An on-failure destination on the event source mapping
- B. A dead-letter queue configured on the function
- C. A redrive policy on the SQS queue
- D. Enhanced fan-out for the stream consumer

<details>
<summary>Answer</summary>

- **Answer:** A
- **Why:** When error handling fails, Lambda discards the records, and an on-failure destination (SNS, SQS, S3 or Kafka) keeps a record of them. A function dead-letter queue applies to asynchronous invocations, not to stream event source mappings.
- **Outline:** 1.2.3
- **Topic:** [AWS Lambda](../theory/compute/lambda.md)
- **Reference:** [Retain discarded batch records for a Kinesis Data Streams event source in Lambda](https://docs.aws.amazon.com/lambda/latest/dg/kinesis-on-failure-destination.html)

</details>

## QP-029

Each order message must reach three separate SQS queues, one per service, from a single publish call.

- A. One SQS standard queue read by all three services
- B. An SNS topic with the three queues subscribed
- C. An SQS FIFO queue with three message groups
- D. An EventBridge pipe from one queue to the three queues

<details>
<summary>Answer</summary>

- **Answer:** B
- **Why:** SNS pushes each message to all subscribers, so every subscribed queue gets its own copy. A pipe is a point-to-point integration between one source and one target.
- **Outline:** 4.3.3
- **Topic:** [Amazon SNS](../theory/integration/sns.md)
- **Reference:** [Fanout Amazon SNS notifications to Amazon SQS queues for asynchronous processing](https://docs.aws.amazon.com/sns/latest/dg/sns-sqs-as-subscriber.html)

</details>

## QP-030

An order workflow must pause, possibly for days, until an external warehouse system returns a task token to resume it.

- A. Step Functions Standard workflow with .waitForTaskToken
- B. Step Functions Express workflow with .waitForTaskToken
- C. SQS delay queue with the maximum delay
- D. SQS FIFO queue with one message group per order

<details>
<summary>Answer</summary>

- **Answer:** A
- **Why:** Standard workflows support the callback (.waitForTaskToken) pattern and run for up to one year. Express workflows do not support callback patterns and run for at most five minutes.
- **Outline:** 1.1.2
- **Topic:** [AWS Step Functions](../theory/integration/step-functions.md)
- **Reference:** [Choosing workflow type in Step Functions](https://docs.aws.amazon.com/step-functions/latest/dg/choosing-workflow-type.html)

</details>

## QP-031

A Lambda function must run whenever an EC2 instance in the account changes state, with no polling code.

- A. An SNS topic subscribed to the EC2 instance
- B. An EventBridge pipe with EC2 as its source
- C. An EventBridge rule on the default event bus
- D. An SQS queue with a Lambda event source mapping

<details>
<summary>Answer</summary>

- **Answer:** C
- **Why:** AWS services send their events, including EC2 state changes, to the account's default event bus, where a rule invokes Lambda. Pipe sources are limited to streams, queues and brokers such as SQS, Kinesis and DynamoDB streams.
- **Outline:** 1.1.8
- **Topic:** [Amazon EventBridge](../theory/integration/eventbridge.md)
- **Reference:** [Events in Amazon EventBridge](https://docs.aws.amazon.com/eventbridge/latest/userguide/eb-events.html)

</details>

## QP-032

Events must go to a partner's HTTPS API that uses OAuth, throttled to 10 calls per second, without writing custom code.

- A. An SNS topic with an HTTPS subscription
- B. A Lambda function that calls the partner API
- C. An SQS queue that the partner polls
- D. An EventBridge API destination as a rule target

<details>
<summary>Answer</summary>

- **Answer:** D
- **Why:** An API destination calls an HTTPS endpoint through a connection that supports basic, OAuth or API key authorization, at an invocation rate per second you set. A Lambda function would be custom code.
- **Outline:** 1.1.8
- **Topic:** [Amazon EventBridge](../theory/integration/eventbridge.md)
- **Reference:** [API destinations as targets in Amazon EventBridge](https://docs.aws.amazon.com/eventbridge/latest/userguide/eb-api-destinations.html)

</details>

## QP-033

Messages from one SQS queue must be filtered, enriched, then sent to one Step Functions workflow, with no polling code to write.

- A. An EventBridge rule on a custom event bus
- B. An EventBridge pipe with a filter and an enrichment step
- C. An SNS topic with a subscription filter policy
- D. An EventBridge Scheduler schedule with a templated target

<details>
<summary>Answer</summary>

- **Answer:** B
- **Why:** Pipes are point-to-point integrations from a source such as an SQS queue to one target, with optional filtering and enrichment. Event buses suit many-to-many routing between event-driven services.
- **Outline:** 1.1.8
- **Topic:** [Amazon EventBridge](../theory/integration/eventbridge.md)
- **Reference:** [Amazon EventBridge Pipes](https://docs.aws.amazon.com/eventbridge/latest/userguide/eb-pipes.html)

</details>

## QP-034

A Lambda function must run once, at 09:00 on 15 March in the America/New_York time zone, and never again.

- A. An EventBridge Scheduler one-time schedule
- B. An SQS delay queue with a message timer
- C. A Step Functions Express workflow with a Wait state
- D. An EventBridge Scheduler rate-based schedule

<details>
<summary>Answer</summary>

- **Answer:** A
- **Why:** A one-time schedule invokes its target only once, at the date, time and time zone you specify. A rate-based schedule is a recurring schedule.
- **Outline:** 1.1.8
- **Topic:** [Amazon EventBridge](../theory/integration/eventbridge.md)
- **Reference:** [Schedule types in EventBridge Scheduler](https://docs.aws.amazon.com/scheduler/latest/UserGuide/schedule-types.html)

</details>

## QP-035

Three applications must each read the same click events, in order per user, and be able to reprocess the last 7 days.

- A. SQS FIFO queue with one message group per user
- B. SQS standard queue with a 7-day retention period
- C. Kinesis Data Streams, user ID as partition key, 7-day retention
- D. SNS standard topic with three SQS standard queues subscribed

<details>
<summary>Answer</summary>

- **Answer:** C
- **Why:** A Kinesis stream keeps records for up to 365 days, and each shard is read in order, so every application can re-read them. An SQS consumer deletes each message after processing it.
- **Outline:** 1.1.6
- **Topic:** [Amazon Kinesis and Amazon Data Firehose](../theory/integration/kinesis.md)
- **Reference:** [Change the data retention period](https://docs.aws.amazon.com/streams/latest/dev/kinesis-extended-retention.html)

</details>

## QP-036

JSON clickstream records must land in S3 as Parquet files, buffered in batches, with no consumer code to write or run.

- A. Kinesis Data Streams with a KCL consumer application
- B. SQS standard queue with a Lambda event source mapping
- C. Kinesis Data Streams with enhanced fan-out
- D. Amazon Data Firehose with record format conversion

<details>
<summary>Answer</summary>

- **Answer:** D
- **Why:** Firehose buffers streaming data, delivers it to S3, and can convert it to Parquet or ORC. Kinesis Data Streams needs a consumer application that you build and run to read the records.
- **Outline:** 1.1.6
- **Topic:** [Amazon Kinesis and Amazon Data Firehose](../theory/integration/kinesis.md)
- **Reference:** [Convert input data format in Amazon Data Firehose](https://docs.aws.amazon.com/firehose/latest/dev/record-format-conversion.html)

</details>

## QP-037

Five applications read the same Kinesis stream, and each needs its own 2 MB per second per shard of read throughput.

- A. Shared-throughput consumers that call GetRecords
- B. Enhanced fan-out consumers
- C. Amazon Data Firehose reading from the stream
- D. Provisioned mode with a longer retention period

<details>
<summary>Answer</summary>

- **Answer:** B
- **Why:** Each enhanced fan-out consumer gets up to 2 MB per second per shard of dedicated throughput. Shared-throughput consumers split a fixed total of 2 MB per second per shard.
- **Outline:** 1.1.6
- **Topic:** [Amazon Kinesis and Amazon Data Firehose](../theory/integration/kinesis.md)
- **Reference:** [Develop enhanced fan-out consumers with dedicated throughput](https://docs.aws.amazon.com/streams/latest/dev/enhanced-consumers.html)

</details>

## QP-038

A new Kinesis data stream has unpredictable traffic, and the team wants no capacity planning and no shard count to manage.

- A. Kinesis Data Streams in on-demand mode
- B. Kinesis Data Streams in provisioned mode with 10 shards
- C. Kinesis Data Streams in provisioned mode with UpdateShardCount scripts
- D. Kinesis Data Streams with enhanced fan-out consumers

<details>
<summary>Answer</summary>

- **Answer:** A
- **Why:** On-demand streams need no capacity planning, and Kinesis Data Streams manages the shards automatically. In provisioned mode, you must specify the number of shards and scale it yourself.
- **Outline:** 1.1.6
- **Topic:** [Amazon Kinesis and Amazon Data Firehose](../theory/integration/kinesis.md)
- **Reference:** [Choose the right mode to stream in](https://docs.aws.amazon.com/streams/latest/dev/how-do-i-size-a-stream.html)

</details>

## QP-039

A workflow charges a credit card in a step that must never run twice, and the whole process can take up to three weeks.

- A. Step Functions Express asynchronous workflow
- B. Step Functions Express synchronous workflow
- C. Step Functions Standard workflow
- D. SQS standard queue with a Lambda consumer

<details>
<summary>Answer</summary>

- **Answer:** C
- **Why:** Standard workflows run for up to one year with exactly-once execution, which suits non-idempotent actions such as payments. Express workflows run for at most five minutes, and asynchronous ones run at least once.
- **Outline:** 1.1.1
- **Topic:** [AWS Step Functions](../theory/integration/step-functions.md)
- **Reference:** [Choosing workflow type in Step Functions](https://docs.aws.amazon.com/step-functions/latest/dg/choosing-workflow-type.html)

</details>

## QP-040

An API must start a short workflow and return the workflow's result in the same HTTP response.

- A. Step Functions Standard workflow started with StartExecution
- B. Step Functions Express asynchronous workflow
- C. SQS queue with a Lambda event source mapping
- D. Step Functions Express synchronous workflow

<details>
<summary>Answer</summary>

- **Answer:** D
- **Why:** Synchronous Express workflows start a workflow, wait until it completes, and then return the result. Asynchronous Express workflows return confirmation that the workflow started but do not wait for it to complete.
- **Outline:** 1.1.2
- **Topic:** [AWS Step Functions](../theory/integration/step-functions.md)
- **Reference:** [Choosing workflow type in Step Functions](https://docs.aws.amazon.com/step-functions/latest/dg/choosing-workflow-type.html)

</details>

## QP-041

A MySQL-compatible relational database for an intermittent workload must scale capacity automatically and pause at zero capacity when idle.

- A. Amazon RDS for MySQL Multi-AZ DB instance
- B. Amazon Aurora MySQL provisioned DB cluster
- C. Amazon Aurora MySQL serverless with a minimum capacity of 0 ACUs
- D. Amazon DynamoDB with on-demand capacity

<details>
<summary>Answer</summary>

- **Answer:** C
- **Why:** Aurora serverless DB instances can scale down to zero ACUs and pause when no user connections arrive. DynamoDB on-demand also scales automatically, but it is not a relational, MySQL-compatible database.
- **Outline:** 1.3.2
- **Topic:** [RDS and Aurora](../theory/database/rds-aurora.md)
- **Reference:** [Scaling to zero ACUs with automatic pause and resume for Aurora serverless](https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/aurora-serverless-v2-auto-pause.html)

</details>

## QP-042

A read-heavy DynamoDB table needs microsecond reads of eventually consistent data with only minimal changes to the application code.

- A. DynamoDB Accelerator (DAX)
- B. Amazon ElastiCache for Valkey with lazy loading
- C. DynamoDB global tables
- D. DynamoDB on-demand capacity mode

<details>
<summary>Answer</summary>

- **Answer:** A
- **Why:** DAX is an in-memory cache that is API-compatible with DynamoDB and cuts eventually consistent reads from milliseconds to microseconds. ElastiCache with lazy loading also caches in memory, but the application must contain the cache logic.
- **Outline:** 4.3.4
- **Topic:** [Amazon DynamoDB](../theory/database/dynamodb.md)
- **Reference:** [In-memory acceleration with DynamoDB Accelerator (DAX)](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/DAX.html)

</details>

## QP-043

Repeated read queries on an Amazon RDS for MySQL database are slow, and the team wants an in-memory cache in front of the database.

- A. DynamoDB Accelerator (DAX)
- B. Amazon ElastiCache
- C. An RDS Multi-AZ standby DB instance
- D. Amazon RDS Proxy

<details>
<summary>Answer</summary>

- **Answer:** B
- **Why:** ElastiCache works with RDS, and AWS cites up to 80x faster reads with ElastiCache in front of RDS for MySQL. DAX is a DynamoDB-compatible cache, so it cannot front an RDS database.
- **Outline:** 1.3.3
- **Topic:** [ElastiCache](../theory/database/elasticache.md)
- **Reference:** [Creating an Amazon ElastiCache cache using Amazon RDS DB instance settings](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/creating-elasticache-cluster-with-RDS-settings.html)

</details>

## QP-044

An existing DynamoDB table must support lookups by email, a non-key attribute, without reading every item in the table.

- A. A local secondary index on the email attribute
- B. A Scan with a FilterExpression on the email attribute
- C. A Query with a FilterExpression on the email attribute
- D. A global secondary index with email as the partition key

<details>
<summary>Answer</summary>

- **Answer:** D
- **Why:** You can add a global secondary index to an existing table, and its key schema can differ from the table's key. A local secondary index can only be created at the same time as the table.
- **Outline:** 1.3.4
- **Topic:** [Amazon DynamoDB](../theory/database/dynamodb.md)
- **Reference:** [Improving data access with secondary indexes in DynamoDB](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/SecondaryIndexes.html)

</details>

## QP-045

Fetch all orders of one customer from a DynamoDB table whose partition key is CustomerId and whose sort key is OrderDate.

- A. Scan with a FilterExpression on CustomerId
- B. Query with a key condition on CustomerId
- C. BatchGetItem with the CustomerId value
- D. GetItem with the CustomerId value

<details>
<summary>Answer</summary>

- **Answer:** B
- **Why:** Query returns all items that have the given partition key value. A Scan reads every item in the table and only then applies the filter.
- **Outline:** 1.3.4
- **Topic:** [Amazon DynamoDB](../theory/database/dynamodb.md)
- **Reference:** [Querying tables in DynamoDB](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/Query.html)

</details>

## QP-046

A new DynamoDB application has unknown, spiky traffic, and the team wants no capacity planning and to pay only for the requests it makes.

- A. Provisioned capacity mode with auto scaling
- B. Provisioned capacity mode with reserved capacity
- C. On-demand capacity mode
- D. Provisioned capacity mode with DAX in front of the table

<details>
<summary>Answer</summary>

- **Answer:** C
- **Why:** On-demand mode scales automatically without capacity planning and bills per read or write request. Provisioned mode, even with auto scaling, requires you to set read and write capacity for the table.
- **Outline:** 1.3.4
- **Topic:** [Amazon DynamoDB](../theory/database/dynamodb.md)
- **Reference:** [DynamoDB on-demand capacity mode](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/on-demand-capacity-mode.html)

</details>

## QP-047

Item-level changes from a DynamoDB table must be kept for 7 days and read by more than two consumers per shard.

- A. Kinesis Data Streams for DynamoDB
- B. DynamoDB Streams
- C. DynamoDB export to Amazon S3

<details>
<summary>Answer</summary>

- **Answer:** A
- **Why:** Kinesis Data Streams for DynamoDB keeps records for up to 1 year and supports up to 5 consumers per shard, or 20 with enhanced fan-out. DynamoDB Streams keeps records for 24 hours and supports up to 2 consumers per shard.
- **Outline:** 1.1.6
- **Topic:** [Amazon DynamoDB](../theory/database/dynamodb.md)
- **Reference:** [Change data capture with Amazon DynamoDB](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/streamsmain.html)

</details>

## QP-048

Expired session items in a DynamoDB table must be deleted automatically without consuming write throughput.

- A. A scheduled Lambda function that scans for and deletes expired items
- B. A nightly job that sends BatchWriteItem delete requests
- C. DynamoDB Streams with a Lambda trigger that deletes old items
- D. DynamoDB Time to Live (TTL) on an expiry timestamp attribute

<details>
<summary>Answer</summary>

- **Answer:** D
- **Why:** TTL deletes expired items within a few days of their expiration time without consuming write throughput. A scheduled function that scans and deletes consumes read capacity for the scan and write capacity for every delete.
- **Outline:** 1.3.1
- **Topic:** [Amazon DynamoDB](../theory/database/dynamodb.md)
- **Reference:** [Using time to live (TTL) in DynamoDB](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/TTL.html)

</details>

## QP-049

Debit one DynamoDB item and credit another item so that both changes succeed or neither change is applied.

- A. BatchWriteItem with two put requests
- B. Two UpdateItem calls, each with a condition expression
- C. TransactWriteItems with two Update actions
- D. UpdateItem with an atomic counter on each item

<details>
<summary>Answer</summary>

- **Answer:** C
- **Why:** TransactWriteItems groups writes into one all-or-nothing operation. Each put or delete inside BatchWriteItem is atomic, but the batch as a whole is not, and two separate conditional writes can leave only one applied.
- **Outline:** 1.3.4
- **Topic:** [Amazon DynamoDB](../theory/database/dynamodb.md)
- **Reference:** [Amazon DynamoDB Transactions: how it works](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/transaction-apis.html)

</details>

## QP-050

A game needs an in-memory leaderboard ranked by score, and the cache must have replication with automatic failover.

- A. Amazon ElastiCache for Memcached
- B. Amazon ElastiCache for Valkey
- C. DynamoDB Accelerator (DAX)
- D. Amazon RDS read replica

<details>
<summary>Answer</summary>

- **Answer:** B
- **Why:** Valkey supports sorted sets, replication, and automatic failover. Memcached node-based clusters support none of these three features.
- **Outline:** 4.3.4
- **Topic:** [ElastiCache](../theory/database/elasticache.md)
- **Reference:** [Comparing node-based Valkey, Memcached, and Redis OSS clusters](https://docs.aws.amazon.com/AmazonElastiCache/latest/dg/SelectEngine.html)

</details>

## QP-051

Every write goes through the application, and data it reads from ElastiCache must never be stale compared with the database behind it.

- A. Write-through caching
- B. Lazy loading
- C. Lazy loading with a long TTL on every key

<details>
<summary>Answer</summary>

- **Answer:** A
- **Why:** Write-through updates the cache every time data is written to the database, so cached data is never stale. Lazy loading writes to the cache only on a miss, so cached data can become stale when the database changes.
- **Outline:** 4.3.4
- **Topic:** [Caching strategies](../theory/concepts/caching-strategies.md)
- **Reference:** [Caching strategies for Memcached](https://docs.aws.amazon.com/AmazonElastiCache/latest/dg/Strategies.html)

</details>

## QP-052

A customer with no AWS credentials must upload one file directly to a private S3 bucket within the next 15 minutes.

- A. A bucket policy that allows s3:PutObject to every principal
- B. A new IAM user with access keys for each customer
- C. The bucket's S3 Transfer Acceleration endpoint
- D. A presigned URL for PutObject that expires in 900 seconds

<details>
<summary>Answer</summary>

- **Answer:** D
- **Why:** A presigned URL allows an upload without the other party having AWS credentials, with the time-limited permissions of the URL creator. A public bucket policy grants write access to everyone with no expiry.
- **Outline:** 2.1.4
- **Topic:** [S3](../theory/storage/s3.md)
- **Reference:** [Uploading objects with presigned URLs](https://docs.aws.amazon.com/AmazonS3/latest/userguide/PresignedUrlUploadObject.html)

</details>

## QP-053

Upload 20 GB video files to S3 over an unreliable network so that a failed transfer resends only the portion that failed.

- A. A single PutObject request with SDK retries
- B. Multipart upload
- C. S3 Transfer Acceleration
- D. Byte-range fetches with the Range header

<details>
<summary>Answer</summary>

- **Answer:** B
- **Why:** Multipart upload sends the object in parts, and a failed part can be retransmitted without affecting the other parts. A single PUT is limited to 5 GB, and a 20 GB file exceeds it.
- **Outline:** 1.1.5
- **Topic:** [S3](../theory/storage/s3.md)
- **Reference:** [Uploading and copying objects using multipart upload](https://docs.aws.amazon.com/AmazonS3/latest/userguide/mpuoverview.html)

</details>

## QP-054

Users on other continents upload large files slowly to one S3 bucket, and the team wants faster uploads by changing only the endpoint.

- A. S3 byte-range fetches
- B. S3 Cross-Region Replication
- C. S3 Transfer Acceleration
- D. S3 Express One Zone storage class

<details>
<summary>Answer</summary>

- **Answer:** C
- **Why:** Transfer Acceleration speeds transfers over long distances by routing data through CloudFront edge locations to the bucket. Cross-Region Replication copies objects between buckets asynchronously, after the upload has finished.
- **Outline:** 1.1.5
- **Topic:** [S3](../theory/storage/s3.md)
- **Reference:** [Configuring fast, secure file transfers using Amazon S3 Transfer Acceleration](https://docs.aws.amazon.com/AmazonS3/latest/userguide/transfer-acceleration.html)

</details>

## QP-055

Object-created events from an S3 bucket must be delivered to an Amazon SQS FIFO queue.

- A. S3 Event Notifications with the FIFO queue as the destination
- B. S3 Event Notifications to an Amazon SNS FIFO topic
- C. AWS CloudTrail data events delivered to the queue
- D. Amazon EventBridge enabled on the bucket, with a rule that targets the queue

<details>
<summary>Answer</summary>

- **Answer:** D
- **Why:** SQS FIFO queues and SNS FIFO topics are not supported as S3 event notification destinations. AWS documents EventBridge as the way to send S3 events to an SQS FIFO queue.
- **Outline:** 1.1.8
- **Topic:** [S3](../theory/storage/s3.md)
- **Reference:** [Event notification types and destinations](https://docs.aws.amazon.com/AmazonS3/latest/userguide/notification-how-to-event-types-and-destinations.html)

</details>

## QP-056

Regulated records in S3 must not be deleted or overwritten by anyone, including the root user, until a retention date passes.

- A. S3 Object Lock in compliance mode
- B. S3 Object Lock in governance mode
- C. S3 Versioning with MFA delete
- D. A bucket policy that denies s3:DeleteObject

<details>
<summary>Answer</summary>

- **Answer:** A
- **Why:** In compliance mode, no user, including the root user, can overwrite or delete a protected object version during its retention period. Governance mode lets users with special permissions change the retention settings or delete the objects.
- **Outline:** 1.3.1
- **Topic:** [S3](../theory/storage/s3.md)
- **Reference:** [Locking objects with Object Lock](https://docs.aws.amazon.com/AmazonS3/latest/userguide/object-lock.html)

</details>

## QP-057

Long-lived archive data in S3 is read about once a quarter and must be returned in milliseconds when it is requested, at the lowest storage cost.

- A. S3 Standard
- B. S3 Glacier Flexible Retrieval
- C. S3 Glacier Instant Retrieval
- D. S3 Glacier Deep Archive

<details>
<summary>Answer</summary>

- **Answer:** C
- **Why:** Glacier Instant Retrieval is for long-lived archive data accessed once a quarter with millisecond access. S3 Standard also returns data in milliseconds but costs more to store. Data in Glacier Flexible Retrieval and Deep Archive is archived and not available for real-time access.
- **Outline:** 1.3.2
- **Topic:** [S3](../theory/storage/s3.md)
- **Reference:** [Understanding and managing Amazon S3 storage classes](https://docs.aws.amazon.com/AmazonS3/latest/userguide/storage-class-intro.html)

</details>

## QP-058

EC2 instances in three Availability Zones must mount the same file system and read and write shared files at the same time.

- A. One Amazon EBS volume with Multi-Attach
- B. Amazon EFS
- C. Amazon S3 with one key prefix per instance
- D. EC2 instance store volumes

<details>
<summary>Answer</summary>

- **Answer:** B
- **Why:** EFS can be accessed concurrently by compute instances in multiple Availability Zones of a Region. An EBS volume and the instance it attaches to must be in the same Availability Zone, even with Multi-Attach.
- **Outline:** 1.3.2
- **Topic:** [EBS and EFS](../theory/storage/ebs-efs.md)
- **Reference:** [How Amazon EFS works](https://docs.aws.amazon.com/efs/latest/ug/how-it-works.html)

</details>

## QP-059

A new AWS account must run ad hoc SQL queries over CSV files stored in S3, with no servers to manage and no data loading.

- A. Amazon S3 Select
- B. Amazon OpenSearch Service
- C. Amazon RDS for PostgreSQL
- D. Amazon Athena

<details>
<summary>Answer</summary>

- **Answer:** D
- **Why:** Athena analyzes data directly in S3 with standard SQL and runs ad hoc queries with no infrastructure to manage. S3 Select is no longer available to new customers.
- **Outline:** 1.3.2
- **Topic:** [Athena](../theory/analytics/athena.md)
- **Reference:** [What is Amazon Athena](https://docs.aws.amazon.com/athena/latest/ug/what-is.html)

</details>

## QP-060

Bursts of Lambda invocations open too many connections to an Aurora database, and the connections must be pooled and reused.

- A. Amazon RDS Proxy
- B. An Aurora Replica behind the reader endpoint
- C. Amazon ElastiCache for Valkey
- D. Amazon Aurora Global Database

<details>
<summary>Answer</summary>

- **Answer:** A
- **Why:** RDS Proxy establishes a database connection pool and reuses those connections, which avoids the overhead of opening a new connection each time.
- **Outline:** 4.3.1
- **Topic:** [RDS and Aurora](../theory/database/rds-aurora.md)
- **Reference:** [Amazon RDS Proxy](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/rds-proxy.html)

</details>

## QP-061

Customers of a mobile shop must sign up and sign in with email and password, and the app must get tokens to call its backend API.

- A. Amazon Cognito identity pool with guest access
- B. Amazon Cognito user pool
- C. One IAM user per customer with access keys
- D. AWS STS GetFederationToken through a custom identity broker

<details>
<summary>Answer</summary>

- **Answer:** B
- **Why:** A user pool is a user directory for web and mobile app authentication and authorization, and acts as an OIDC identity provider. An identity pool provides AWS credentials; it is not where users sign up.
- **Outline:** 2.1.1
- **Topic:** [Amazon Cognito](../theory/security/cognito.md)
- **Reference:** [Authenticating users with Amazon Cognito user pools](https://docs.aws.amazon.com/cognito/latest/developerguide/cognito-user-pools.html)

</details>

## QP-062

Users of a mobile app, including guests who have not signed in, must upload photos directly to S3 with temporary AWS credentials.

- A. Amazon Cognito user pool with an app client
- B. An IAM user whose access keys ship inside the app
- C. AWS STS GetSessionToken called from the app
- D. Amazon Cognito identity pool with guest access activated

<details>
<summary>Answer</summary>

- **Answer:** D
- **Why:** An identity pool provides temporary AWS credentials both to guests (unauthenticated) and to signed-in users. A user pool authenticates users; the Cognito docs name identity pools as the part that provides AWS credentials.
- **Outline:** 2.1.1
- **Topic:** [Amazon Cognito](../theory/security/cognito.md)
- **Reference:** [Identity pools console overview](https://docs.aws.amazon.com/cognito/latest/developerguide/identity-pools.html)

</details>

## QP-063

An application on EC2 instances must call DynamoDB without storing any long-term AWS credentials on the instances.

- A. An IAM role attached to the instances through an instance profile
- B. An IAM user with access keys in the application config file
- C. An IAM user with access keys passed in EC2 user data
- D. AWS STS GetSessionToken called at boot with an IAM user's access keys

<details>
<summary>Answer</summary>

- **Answer:** A
- **Why:** The role supplies temporary credentials through the instance profile, so no long-term access keys are distributed to the instance. Every IAM user option, including GetSessionToken, needs the user's long-term access keys on the instance.
- **Outline:** 2.1.3
- **Topic:** [AWS Identity and Access Management (IAM)](../theory/security/iam.md)
- **Reference:** [Use an IAM role to grant permissions to applications running on Amazon EC2 instances](https://docs.aws.amazon.com/IAM/latest/UserGuide/id_roles_use_switch-role-ec2.html)

</details>

## QP-064

Another AWS account must be allowed to invoke your Lambda function, and you do not want to create an IAM role for it.

- A. An identity-based policy attached to a role in your account
- B. A permissions boundary on the function's execution role
- C. A statement in the function's resource-based policy naming that account
- D. A session policy passed when the function runs

<details>
<summary>Answer</summary>

- **Answer:** C
- **Why:** A Lambda resource-based policy can grant other AWS accounts access to your function, with no role to assume. A permissions boundary only caps the permissions of the role it is set on and grants nothing to another account.
- **Outline:** 2.1.6
- **Topic:** [AWS Lambda](../theory/compute/lambda.md)
- **Reference:** [Working with resource-based policies in Lambda](https://docs.aws.amazon.com/lambda/latest/dg/access-control-resource-based.html)

</details>

## QP-065

Code running with credentials in account A needs temporary credentials to act as a role defined in account B.

- A. AWS STS GetSessionToken
- B. AWS STS AssumeRole
- C. AWS STS AssumeRoleWithWebIdentity
- D. AWS STS GetFederationToken

<details>
<summary>Answer</summary>

- **Answer:** B
- **Why:** AssumeRole returns temporary credentials for a role and is typically used within an account or for cross-account access. AssumeRoleWithWebIdentity is for users authenticated by a web identity provider, not for code that already holds AWS credentials.
- **Outline:** 2.1.7
- **Topic:** [AWS Security Token Service (STS)](../theory/security/sts.md)
- **Reference:** [AssumeRole](https://docs.aws.amazon.com/STS/latest/APIReference/API_AssumeRole.html)

</details>

## QP-066

A web app that does not use Cognito must exchange a Google OIDC ID token for temporary AWS credentials for an IAM role.

- A. AWS STS AssumeRoleWithWebIdentity
- B. AWS STS AssumeRole
- C. AWS STS GetSessionToken
- D. AWS STS AssumeRoleWithSAML

<details>
<summary>Answer</summary>

- **Answer:** A
- **Why:** AssumeRoleWithWebIdentity returns temporary credentials for users authenticated by an OIDC provider such as Google, and calling it does not require AWS security credentials. AssumeRole is called by a principal that already holds AWS credentials, which the browser user lacks.
- **Outline:** 2.1.1
- **Topic:** [AWS Security Token Service (STS)](../theory/security/sts.md)
- **Reference:** [AssumeRoleWithWebIdentity](https://docs.aws.amazon.com/STS/latest/APIReference/API_AssumeRoleWithWebIdentity.html)

</details>

## QP-067

An IAM user's CLI script must call an MFA-protected API, such as EC2 StopInstances, with temporary credentials that carry MFA.

- A. AWS STS GetFederationToken
- B. AWS STS AssumeRoleWithWebIdentity
- C. AWS STS GetSessionToken with SerialNumber and TokenCode
- D. AWS STS GetCallerIdentity

<details>
<summary>Answer</summary>

- **Answer:** C
- **Why:** GetSessionToken is typically used to MFA-protect programmatic calls such as EC2 StopInstances; the user submits the MFA device code. GetFederationToken serves a custom identity broker that issues credentials to federated users.
- **Outline:** 2.1.2
- **Topic:** [AWS Security Token Service (STS)](../theory/security/sts.md)
- **Reference:** [GetSessionToken](https://docs.aws.amazon.com/STS/latest/APIReference/API_GetSessionToken.html)

</details>

## QP-068

Developers may create IAM roles, but each role must stay within a set maximum of permissions. No other principal in the account may be limited.

- A. A service control policy on the account
- B. A session policy passed in each AssumeRole call
- C. A resource-based policy on each resource
- D. A permissions boundary required on every role they create

<details>
<summary>Answer</summary>

- **Answer:** D
- **Why:** A permissions boundary sets the maximum permissions that identity-based policies can grant to a user or role, and the IAM docs show it for delegating user creation. An SCP caps every principal in the account, not only the roles that developers create.
- **Outline:** 2.1.6
- **Topic:** [AWS Identity and Access Management (IAM)](../theory/security/iam.md)
- **Reference:** [Permissions boundaries for IAM entities](https://docs.aws.amazon.com/IAM/latest/UserGuide/access_policies_boundaries.html)

</details>

## QP-069

One AssumeRole call must get fewer permissions than the role allows, for a single task, without creating another role.

- A. A session policy passed in the AssumeRole call
- B. A permissions boundary on the role
- C. A new inline policy on the role
- D. A service control policy on the account

<details>
<summary>Answer</summary>

- **Answer:** A
- **Why:** A session policy is passed when the session is created, and the session gets the intersection of the role's policies and the session policy. A permissions boundary on the role would limit every session of that role.
- **Outline:** 2.1.7
- **Topic:** [AWS Identity and Access Management (IAM)](../theory/security/iam.md)
- **Reference:** [Policies and permissions in AWS Identity and Access Management](https://docs.aws.amazon.com/IAM/latest/UserGuide/access_policies.html)

</details>

## QP-070

An app must encrypt 50 MB files locally with a key that is protected by AWS KMS.

- A. KMS Encrypt called on each file
- B. KMS ReEncrypt called on each file
- C. KMS GenerateDataKey, then encrypt each file with the plaintext data key
- D. KMS CreateKey called once per file

<details>
<summary>Answer</summary>

- **Answer:** C
- **Why:** Encrypt accepts plaintext of up to 4,096 bytes only. GenerateDataKey returns a plaintext data key to encrypt the data outside KMS and an encrypted copy of that key to store with the data.
- **Outline:** 2.2.4
- **Topic:** [AWS Key Management Service (KMS) and encryption](../theory/security/kms.md)
- **Reference:** [Encrypt](https://docs.aws.amazon.com/kms/latest/APIReference/API_Encrypt.html)

</details>

## QP-071

Encrypted EBS snapshots must be shared with another AWS account.

- A. The AWS managed key aws/ebs
- B. A customer managed KMS key whose key policy allows the other account
- C. The AWS managed key aws/ebs with the other account added to its key policy

<details>
<summary>Answer</summary>

- **Answer:** B
- **Why:** You cannot change the key policy of an AWS managed key, so it can never allow another account. A customer managed key's key policy can allow the other account. For a snapshot already encrypted under `aws/ebs`, EBS lets you associate such a customer managed key and then share the snapshot. A customer managed key gives full control over usage, so its key policy can allow the other account.
- **Outline:** 2.2.1
- **Topic:** [AWS Key Management Service (KMS) and encryption](../theory/security/kms.md)
- **Reference:** [AWS KMS keys](https://docs.aws.amazon.com/kms/latest/developerguide/concepts.html)

</details>

## QP-072

S3 objects must be encrypted at rest with a key whose use is controlled by a key policy and logged in CloudTrail.

- A. SSE-S3
- B. SSE-C
- C. Client-side encryption with a key stored on the app server
- D. SSE-KMS with a customer managed key

<details>
<summary>Answer</summary>

- **Answer:** D
- **Why:** With SSE-KMS you define the policies that control who can use the KMS key, and CloudTrail logs operations such as GenerateDataKey and Decrypt. SSE-S3 uses keys that Amazon S3 manages, with no key policy for you to set.
- **Outline:** 2.2.1
- **Topic:** [Amazon S3 and S3 Glacier](../theory/storage/s3.md)
- **Reference:** [Using server-side encryption with AWS KMS keys (SSE-KMS)](https://docs.aws.amazon.com/AmazonS3/latest/userguide/UsingKMSEncryption.html)

</details>

## QP-073

S3 must do the encryption work, but the company supplies its own key with each request and AWS must not store that key.

- A. SSE-KMS with imported key material
- B. SSE-S3
- C. SSE-C, after allowing it in the bucket's default encryption settings
- D. Client-side encryption with the Amazon S3 Encryption Client

<details>
<summary>Answer</summary>

- **Answer:** C
- **Why:** With SSE-C, S3 encrypts and decrypts with the key sent in each request and never stores it; since April 2026 it is disabled by default on new buckets. With client-side encryption, S3 does no encryption.
- **Outline:** 2.2.3
- **Topic:** [Amazon S3 and S3 Glacier](../theory/storage/s3.md)
- **Reference:** [Using server-side encryption with customer-provided keys (SSE-C)](https://docs.aws.amazon.com/AmazonS3/latest/userguide/ServerSideEncryptionCustomerKeys.html)

</details>

## QP-074

Objects must be encrypted before they leave the application, so that neither S3 nor any other AWS service ever sees the plaintext.

- A. Client-side encryption with the Amazon S3 Encryption Client
- B. SSE-C with the key sent over HTTPS
- C. SSE-KMS with a customer managed key
- D. DSSE-KMS (dual-layer server-side encryption)

<details>
<summary>Answer</summary>

- **Answer:** A
- **Why:** With client-side encryption, S3 receives objects already encrypted and plays no role in encrypting them, so no third party, including AWS, sees them. SSE-C still sends the plaintext object to S3, which does the encryption.
- **Outline:** 2.2.3
- **Topic:** [Amazon S3 and S3 Glacier](../theory/storage/s3.md)
- **Reference:** [Protecting data by using client-side encryption](https://docs.aws.amazon.com/AmazonS3/latest/userguide/UsingClientSideEncryption.html)

</details>

## QP-075

Database credentials must be rotated automatically on a schedule and read by the application at runtime.

- A. Parameter Store SecureString parameter, standard tier
- B. Parameter Store SecureString parameter, advanced tier
- C. Lambda environment variable encrypted with a KMS key
- D. AWS Secrets Manager secret with automatic rotation turned on

<details>
<summary>Answer</summary>

- **Answer:** D
- **Why:** Secrets Manager provides automatic rotation for secrets such as database credentials. The Parameter Store docs recommend Secrets Manager for database credentials for that reason, and SecureString for encrypted configuration values.
- **Outline:** 2.2.7
- **Topic:** [AWS Secrets Manager and Systems Manager Parameter Store](../theory/security/secrets-manager-parameter-store.md)
- **Reference:** [AWS Systems Manager Parameter Store](https://docs.aws.amazon.com/systems-manager/latest/userguide/systems-manager-parameter-store.html)

</details>

## QP-076

An app needs 300 small configuration values under 4 KB each, a few of them encrypted, with no additional charge for storing them.

- A. AWS Secrets Manager secrets
- B. Parameter Store standard parameters, with SecureString for the encrypted ones
- C. Parameter Store advanced parameters, with SecureString for the encrypted ones

<details>
<summary>Answer</summary>

- **Answer:** B
- **Why:** Standard parameters have no additional charge, hold values up to 4 KB, and allow 10,000 parameters per account and Region. Advanced parameters incur charges and are meant for larger values or parameter policies.
- **Outline:** 2.2.7
- **Topic:** [AWS Secrets Manager and Systems Manager Parameter Store](../theory/security/secrets-manager-parameter-store.md)
- **Reference:** [Choosing parameter tiers in Parameter Store](https://docs.aws.amazon.com/systems-manager/latest/userguide/parameter-store-advanced-parameters.html)

</details>

## QP-077

A 30 KB secret, a certificate bundle with its private key, must be stored encrypted and fetched by apps at runtime.

- A. Parameter Store standard SecureString parameter
- B. Parameter Store advanced SecureString parameter
- C. AWS Secrets Manager secret

<details>
<summary>Answer</summary>

- **Answer:** C
- **Why:** A Secrets Manager secret value can be up to 65,536 bytes. Parameter Store values are limited to 4 KB for standard parameters and 8 KB for advanced parameters, so the advanced tier is still too small.
- **Outline:** 2.2.7
- **Topic:** [AWS Secrets Manager and Systems Manager Parameter Store](../theory/security/secrets-manager-parameter-store.md)
- **Reference:** [AWS Secrets Manager quotas](https://docs.aws.amazon.com/secretsmanager/latest/userguide/reference_limits.html)

</details>

## QP-078

IoT devices need X.509 client certificates for mutual TLS, issued from a root and subordinate CA hierarchy the company owns.

- A. AWS Private CA
- B. ACM public certificate validated by DNS
- C. ACM imported certificate bought from a public CA
- D. A self-signed certificate created with OpenSSL on each device

<details>
<summary>Answer</summary>

- **Answer:** A
- **Why:** AWS Private CA creates private CA hierarchies, including root and subordinate CAs, whose certificates can authenticate users, computers, and IoT devices. An ACM public certificate is issued by the Amazon CA for a domain you validate.
- **Outline:** 2.2.2
- **Topic:** [AWS Certificate Manager and AWS Private CA](../theory/security/acm-private-ca.md)
- **Reference:** [What is AWS Private CA?](https://docs.aws.amazon.com/privateca/latest/userguide/PcaWelcome.html)

</details>

## QP-079

An API Gateway REST API must block requests that contain SQL injection and requests that come from a list of IP ranges.

- A. A security group on the API
- B. A network ACL on a VPC subnet
- C. A usage plan with throttling limits
- D. An AWS WAF web ACL associated with the API stage

<details>
<summary>Answer</summary>

- **Answer:** D
- **Why:** AWS WAF protects REST APIs from SQL injection and can block requests from specified IP address ranges. Security groups filter traffic only by source, port range, and protocol, so they cannot inspect SQL inside a request.
- **Outline:** 2.1.2
- **Topic:** [AWS WAF and sensitive data protection](../theory/security/waf.md)
- **Reference:** [Use AWS WAF to protect your REST APIs in API Gateway](https://docs.aws.amazon.com/apigateway/latest/developerguide/apigateway-control-access-aws-waf.html)

</details>

## QP-080

A REST API must authorize callers by looking up an opaque token, sent in a custom header, in a partner's database.

- A. IAM authorization with Signature Version 4
- B. A Lambda authorizer
- C. An Amazon Cognito user pool authorizer
- D. An API key with a usage plan

<details>
<summary>Answer</summary>

- **Answer:** B
- **Why:** A Lambda authorizer implements a custom authorization scheme: it takes the caller's identity from a bearer token or request parameters and returns an IAM policy. A Cognito user pool authorizer needs an identity or access token from a user pool.
- **Outline:** 2.1.2
- **Topic:** [Amazon API Gateway](../theory/networking/api-gateway.md)
- **Reference:** [Use API Gateway Lambda authorizers](https://docs.aws.amazon.com/apigateway/latest/developerguide/apigateway-use-lambda-authorizer.html)

</details>

## QP-081

A Lambda backend must push chat messages to browser clients over connections that stay open.

- A. Amazon API Gateway REST API
- B. Amazon API Gateway HTTP API
- C. Amazon API Gateway WebSocket API
- D. AWS Lambda function URL

<details>
<summary>Answer</summary>

- **Answer:** C
- **Why:** A WebSocket API supports two-way communication, so the backend can send callback messages to connected clients. A REST or HTTP API only receives requests and responds to them.
- **Outline:** 1.1.4
- **Topic:** [Amazon API Gateway](../theory/networking/api-gateway.md)
- **Reference:** [Overview of WebSocket APIs in API Gateway](https://docs.aws.amazon.com/apigateway/latest/developerguide/apigateway-websocket-api-overview.html)

</details>

## QP-082

A Lambda backend needs an API Gateway API with JWT authorization at the lowest price, and needs no API keys or caching.

- A. Amazon API Gateway REST API
- B. Amazon API Gateway HTTP API
- C. Amazon API Gateway WebSocket API

<details>
<summary>Answer</summary>

- **Answer:** B
- **Why:** Both API types support JWT authorizers, but HTTP APIs have minimal features so that they can be offered at a lower price. A REST API is the choice when you need API keys, caching, or request validation.
- **Outline:** 1.1.4
- **Topic:** [Amazon API Gateway](../theory/networking/api-gateway.md)
- **Reference:** [Choose between REST APIs and HTTP APIs](https://docs.aws.amazon.com/apigateway/latest/developerguide/http-api-vs-rest.html)

</details>

## QP-083

Each partner calling a REST API gets its own key and a limit of 50,000 requests per month.

- A. Stage-level throttling on the REST API stage
- B. Account-level throttling for the Region
- C. Reserved concurrency on the backend Lambda function
- D. Usage plan with one API key per partner and a monthly quota

<details>
<summary>Answer</summary>

- **Answer:** D
- **Why:** A usage plan uses API keys to identify clients and sets a quota, the maximum number of requests per key in a time interval. Stage throttling limits the request rate for all callers together and has no per-client quota.
- **Outline:** 1.1.4
- **Topic:** [Amazon API Gateway](../theory/networking/api-gateway.md)
- **Reference:** [Usage plans and API keys for REST APIs in API Gateway](https://docs.aws.amazon.com/apigateway/latest/developerguide/api-gateway-api-usage-plans.html)

</details>

## QP-084

An authorized client must get a fresh response for one request, bypassing the API Gateway REST API stage cache.

- A. Send `Cache-Control: max-age=0` with `execute-api:InvalidateCache` allowed
- B. Flush the entire stage cache
- C. Create an invalidation on a CloudFront distribution
- D. Set the stage cache TTL to 0 seconds

<details>
<summary>Answer</summary>

- **Answer:** A
- **Why:** A client invalidates one cache entry by sending `Cache-Control: max-age=0`, and the policy can require `execute-api:InvalidateCache`. Flushing the stage cache empties every entry for all clients, not just one request.
- **Outline:** 4.3.4
- **Topic:** [Amazon API Gateway](../theory/networking/api-gateway.md)
- **Reference:** [Cache settings for REST APIs in API Gateway](https://docs.aws.amazon.com/apigateway/latest/developerguide/api-gateway-caching.html)

</details>

## QP-085

Static images and videos must be cached and served from locations close to users worldwide with low latency.

- A. API Gateway stage cache on a Regional REST API
- B. Amazon ElastiCache cluster in the application Region
- C. Amazon S3 Transfer Acceleration on the bucket
- D. Amazon CloudFront distribution with an S3 origin

<details>
<summary>Answer</summary>

- **Answer:** D
- **Why:** CloudFront delivers content through a worldwide network of edge locations and routes each request to the edge with the lowest latency. Transfer Acceleration speeds up transfers to and from the bucket but does not cache content near users.
- **Outline:** 4.3.4
- **Topic:** [Amazon CloudFront](../theory/networking/cloudfront.md)
- **Reference:** [What is Amazon CloudFront?](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/Introduction.html)

</details>

## QP-086

A prototype needs one Lambda function behind an HTTPS endpoint with IAM auth, at minimum cost and complexity.

- A. Amazon API Gateway REST API with a Lambda proxy integration
- B. AWS Lambda function URL
- C. Application Load Balancer with a Lambda target group

<details>
<summary>Answer</summary>

- **Answer:** B
- **Why:** AWS recommends function URLs for simple applications or prototyping that need only basic authentication, such as IAM, at minimum cost and complexity. A REST API adds features like usage plans and caching that this prototype does not need.
- **Outline:** 1.2.4
- **Topic:** [AWS Lambda](../theory/compute/lambda.md)
- **Reference:** [Select a method to invoke your Lambda Event Function using an HTTP request](https://docs.aws.amazon.com/lambda/latest/dg/apig-http-invoke-decision.html)

</details>

## QP-087

Partners must allow-list a fixed Elastic IP address in each Availability Zone for a TCP service.

- A. Application Load Balancer
- B. Network Load Balancer
- C. Amazon API Gateway Regional REST API
- D. Amazon CloudFront distribution

<details>
<summary>Answer</summary>

- **Answer:** B
- **Why:** An internet-facing Network Load Balancer accepts one Elastic IP address for each subnet, so its addresses stay fixed. An Application Load Balancer supports only HTTP and HTTPS listeners, so it cannot front this TCP service.
- **Outline:** 1.1.3
- **Topic:** [Elastic Load Balancing and EC2 Auto Scaling](../theory/networking/elb-auto-scaling.md)
- **Reference:** [Network Load Balancers](https://docs.aws.amazon.com/elasticloadbalancing/latest/network/network-load-balancers.html)

</details>

## QP-088

Requests to `/orders/*` and `/users/*` on one HTTP endpoint must reach two separate ECS services.

- A. Network Load Balancer with a TCP listener
- B. Amazon Route 53 weighted routing
- C. Application Load Balancer listener rules with path conditions

<details>
<summary>Answer</summary>

- **Answer:** C
- **Why:** An Application Load Balancer works at layer 7, and its listener rules forward requests to target groups based on the URL path. A Network Load Balancer works at layer 4 and cannot read the URL.
- **Outline:** 1.1.1
- **Topic:** [Elastic Load Balancing and EC2 Auto Scaling](../theory/networking/elb-auto-scaling.md)
- **Reference:** [What is an Application Load Balancer?](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/introduction.html)

</details>

## QP-089

Users on other continents upload multi-GB files straight to one S3 bucket and need faster long-distance transfers.

- A. Amazon S3 Transfer Acceleration
- B. API Gateway edge-optimized REST API as an S3 proxy
- C. Amazon Route 53 latency-based routing
- D. Gateway VPC endpoint for Amazon S3

<details>
<summary>Answer</summary>

- **Answer:** A
- **Why:** Transfer Acceleration speeds up transfers over long distances by entering at CloudFront edge locations and using an optimized network path to S3. An API Gateway proxy cannot carry multi-GB files because its payload limit is 10 MB.
- **Outline:** 1.1.5
- **Topic:** [Amazon S3](../theory/storage/s3.md)
- **Reference:** [Configuring fast, secure file transfers using Amazon S3 Transfer Acceleration](https://docs.aws.amazon.com/AmazonS3/latest/userguide/transfer-acceleration.html)

</details>

## QP-090

Normalize query strings into the CloudFront cache key on every viewer request, at up to millions of requests per second.

- A. Lambda@Edge function on the origin request event
- B. API Gateway method cache key parameters
- C. CloudFront Functions on the viewer request event
- D. AWS Lambda function URL behind the distribution

<details>
<summary>Answer</summary>

- **Answer:** C
- **Why:** CloudFront Functions fit cache key normalization and scale to millions of requests per second. Lambda@Edge scales to 10,000 requests per second per Region and suits heavier work.
- **Outline:** 4.3.4
- **Topic:** [Amazon CloudFront](../theory/networking/cloudfront.md)
- **Reference:** [Differences between CloudFront Functions and Lambda@Edge](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/edge-functions-choosing.html)

</details>

## QP-091

Code running at CloudFront edge locations must read the POST request body and call DynamoDB with the AWS SDK.

- A. CloudFront Functions
- B. Lambda@Edge
- C. CloudFront origin request policy

<details>
<summary>Answer</summary>

- **Answer:** B
- **Why:** Lambda@Edge fits functions that use third-party libraries such as the AWS SDK or need the body of HTTP requests. CloudFront Functions have no access to the request body and cannot use the AWS SDK. Their only network access is one call per invocation to an origin on the same distribution.
- **Outline:** 1.2.4
- **Topic:** [Amazon CloudFront](../theory/networking/cloudfront.md)
- **Reference:** [Differences between CloudFront Functions and Lambda@Edge](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/edge-functions-choosing.html)

</details>

## QP-092

A Lambda function in a private subnet must reach DynamoDB with no NAT device and no endpoint charge.

- A. NAT gateway in a public subnet
- B. Interface VPC endpoint for DynamoDB
- C. Gateway VPC endpoint for DynamoDB
- D. Internet gateway attached to the VPC

<details>
<summary>Answer</summary>

- **Answer:** C
- **Why:** A gateway endpoint connects the VPC to S3 and DynamoDB without an internet gateway or NAT device, at no additional charge. An interface endpoint for DynamoDB also works privately but is billed per hour and per GB.
- **Outline:** 1.2.1
- **Topic:** [Amazon VPC and AWS PrivateLink](../theory/networking/vpc-privatelink.md)
- **Reference:** [Gateway endpoints](https://docs.aws.amazon.com/vpc/latest/privatelink/gateway-endpoints.html)

</details>

## QP-093

A Lambda function in a private subnet must call AWS Secrets Manager with no internet gateway or NAT device.

- A. Interface VPC endpoint for Secrets Manager (AWS PrivateLink)
- B. Gateway VPC endpoint for Secrets Manager
- C. VPC peering connection to the Secrets Manager service
- D. NAT gateway in a public subnet

<details>
<summary>Answer</summary>

- **Answer:** A
- **Why:** An interface VPC endpoint, powered by AWS PrivateLink, gives private access to the Secrets Manager APIs without an internet gateway or NAT device. Gateway endpoints exist only for Amazon S3 and DynamoDB.
- **Outline:** 1.2.1
- **Topic:** [Amazon VPC and AWS PrivateLink](../theory/networking/vpc-privatelink.md)
- **Reference:** [Using an AWS Secrets Manager VPC endpoint](https://docs.aws.amazon.com/secretsmanager/latest/userguide/vpc-endpoint-overview.html)

</details>

## QP-094

About 10% of DNS traffic for `app.example.com` must go to a new version of the application for testing.

- A. Route 53 latency-based routing
- B. Route 53 failover routing
- C. Route 53 geolocation routing
- D. Route 53 weighted routing

<details>
<summary>Answer</summary>

- **Answer:** D
- **Why:** Weighted routing links several resources to one name and lets you choose how much traffic goes to each, which suits testing new versions. Latency routing picks the Region by measured latency and cannot split by percentage.
- **Outline:** 3.3.6
- **Topic:** [Amazon Route 53](../theory/networking/route-53.md)
- **Reference:** [Weighted routing](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/routing-policy-weighted.html)

</details>

## QP-095

Lambda code must emit custom metrics asynchronously as structured logs, without calling the CloudWatch metrics API.

- A. `PutMetricData` call in the function handler
- B. CloudWatch embedded metric format
- C. AWS X-Ray annotations on the function segment
- D. CloudWatch Logs Insights query on the log group

<details>
<summary>Answer</summary>

- **Answer:** B
- **Why:** The embedded metric format writes metrics as logs, and CloudWatch extracts them asynchronously without the `cloudwatch:PutMetricData` permission. `PutMetricData` is a direct API call to CloudWatch, which this requirement rules out.
- **Outline:** 4.2.2
- **Topic:** [Amazon CloudWatch](../theory/observability/cloudwatch.md)
- **Reference:** [Embedding metrics within logs](https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/CloudWatch_Embedded_Metric_Format.html)

</details>

## QP-096

Find the 10 slowest requests recorded last week across three existing CloudWatch log groups.

- A. CloudWatch Logs Insights query
- B. CloudWatch Logs metric filter
- C. CloudWatch Logs subscription filter
- D. CloudWatch Logs Live Tail

<details>
<summary>Answer</summary>

- **Answer:** A
- **Why:** Logs Insights lets you interactively search and analyze log data already stored in CloudWatch Logs, across log groups. A metric filter only counts matching events that arrive after you create it.
- **Outline:** 4.1.3
- **Topic:** [Amazon CloudWatch](../theory/observability/cloudwatch.md)
- **Reference:** [Analyzing log data with CloudWatch Logs Insights](https://docs.aws.amazon.com/AmazonCloudWatch/latest/logs/AnalyzingLogData.html)

</details>

## QP-097

Notify an Amazon SNS topic when the API Gateway `5XXError` metric stays above 10 for three periods.

- A. CloudWatch Logs metric filter
- B. AWS X-Ray group with a filter expression
- C. CloudWatch Logs Insights saved query
- D. CloudWatch metric alarm

<details>
<summary>Answer</summary>

- **Answer:** D
- **Why:** A metric alarm watches one metric against a threshold over a number of periods, and its action can notify an SNS topic. A metric filter only turns log events into a metric and sends no notification.
- **Outline:** 4.2.3
- **Topic:** [Amazon CloudWatch](../theory/observability/cloudwatch.md)
- **Reference:** [Using Amazon CloudWatch alarms](https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/CloudWatch_Alarms.html)

</details>

## QP-098

Find which downstream call in a chain of microservices adds the latency to a slow request.

- A. CloudWatch metrics for each service
- B. AWS CloudTrail event history
- C. AWS X-Ray trace map and traces
- D. VPC flow logs

<details>
<summary>Answer</summary>

- **Answer:** C
- **Why:** X-Ray records each request and its calls to downstream services, and the trace map identifies bottlenecks and latency spikes. Per-service CloudWatch metrics give aggregate values, not the timeline of calls inside one request.
- **Outline:** 4.3.5
- **Topic:** [AWS X-Ray](../theory/observability/x-ray.md)
- **Reference:** [What is AWS X-Ray?](https://docs.aws.amazon.com/xray/latest/devguide/aws-xray.html)

</details>

## QP-099

Find which IAM role deleted a DynamoDB table yesterday, and when.

- A. CloudWatch Logs Insights on the application log groups
- B. AWS X-Ray traces
- C. CloudWatch metrics for the table
- D. AWS CloudTrail event history

<details>
<summary>Answer</summary>

- **Answer:** D
- **Why:** CloudTrail records actions taken by a user, role, or AWS service as events, showing who did what and when. Application logs in CloudWatch Logs hold what the code printed, not the identity behind an AWS API call.
- **Outline:** 4.1.2
- **Topic:** [AWS CloudTrail](../theory/observability/cloudtrail.md)
- **Reference:** [What Is AWS CloudTrail?](https://docs.aws.amazon.com/awscloudtrail/latest/userguide/cloudtrail-user-guide.html)

</details>

## QP-100

Collect latency, faults, and errors per service automatically and track service level objectives (SLOs).

- A. Amazon CloudWatch Application Signals
- B. AWS CloudTrail Insights
- C. AWS X-Ray sampling rules
- D. CloudWatch Logs Insights

<details>
<summary>Answer</summary>

- **Answer:** A
- **Why:** Application Signals automatically collects metrics and traces, shows latency, faults, and errors, and lets you create and monitor SLOs. CloudTrail Insights detects unusual API call rates and error rates, not application SLOs.
- **Outline:** 4.2.5
- **Topic:** [Amazon CloudWatch](../theory/observability/cloudwatch.md)
- **Reference:** [Application Signals](https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/CloudWatch-Application-Monitoring-Sections.html)

</details>

## QP-101

Business analysts need a no-code AI workspace where chat agents answer from company documents and automate routine tasks.

- A. Amazon Bedrock with the Converse API
- B. Amazon Bedrock AgentCore Runtime
- C. Amazon Quick (now named AWS Quick)
- D. Kiro

<details>
<summary>Answer</summary>

- **Answer:** C
- **Why:** Amazon Quick, renamed AWS Quick in the documentation, is a managed AI service where users chat with agents over connected data and automate routine tasks without technical expertise. Amazon Bedrock is a model API that developers call from code, not a workspace for business users.
- **Outline:** 1.1.10
- **Topic:** [Amazon Quick](../theory/ai/amazon-quick.md)
- **Reference:** [What is AWS Quick](https://docs.aws.amazon.com/quick/latest/userguide/what-is.html)

</details>

## QP-102

One code path must send chat messages to models from several providers on Amazon Bedrock without changing the request body per model.

- A. Amazon Bedrock Converse API
- B. Amazon Bedrock InvokeModel with a JSON body per model
- C. Amazon Bedrock RetrieveAndGenerate API
- D. Amazon Bedrock InvokeModelWithResponseStream API

<details>
<summary>Answer</summary>

- **Answer:** A
- **Why:** The Converse API is one consistent API for all Bedrock models that support messages, so you write the code once. InvokeModel and its streaming variant take a request body whose format differs per model.
- **Outline:** 1.1.10
- **Topic:** [Amazon Bedrock](../theory/ai/bedrock.md)
- **Reference:** [Inference using Converse API](https://docs.aws.amazon.com/bedrock/latest/userguide/conversation-inference.html)

</details>

## QP-103

Score 50,000 support tickets overnight with a Bedrock model by submitting one job that reads prompts from S3 and writes results to S3.

- A. On-demand InvokeModel calls in a Lambda loop
- B. Provisioned Throughput for the model
- C. One AgentCore Runtime session per ticket
- D. Amazon Bedrock batch inference job

<details>
<summary>Answer</summary>

- **Answer:** D
- **Why:** Batch inference takes the prompts from files in an S3 bucket in a single request, runs them asynchronously, and writes the responses to S3. A loop of on-demand calls sends every prompt as a separate request.
- **Outline:** 1.1.10
- **Topic:** [Amazon Bedrock](../theory/ai/bedrock.md)
- **Reference:** [Process multiple prompts with batch inference](https://docs.aws.amazon.com/bedrock/latest/userguide/batch-inference.html)

</details>

## QP-104

A RAG app must get the matching chunks from a Bedrock knowledge base and build its own prompt for the model.

- A. Amazon Bedrock RetrieveAndGenerate API
- B. Amazon Bedrock Retrieve API
- C. Amazon Bedrock Converse API with the user question
- D. Amazon Bedrock Guardrails contextual grounding check

<details>
<summary>Answer</summary>

- **Answer:** B
- **Why:** Retrieve queries the knowledge base and returns the retrieval results, so your code builds the prompt. RetrieveAndGenerate also calls a foundation model and returns a generated response instead of the raw results.
- **Outline:** 1.1.10
- **Topic:** [Amazon Bedrock](../theory/ai/bedrock.md)
- **Reference:** [Retrieve API reference](https://docs.aws.amazon.com/bedrock/latest/APIReference/API_agent-runtime_Retrieve.html)

</details>

## QP-105

The same Bedrock guardrail must screen user prompts before they are sent to a model that runs outside Amazon Bedrock.

- A. guardrailConfig on a Converse call
- B. Guardrail identifier and version on an InvokeModel call
- C. ApplyGuardrail API
- D. CloudWatch Logs data protection policy

<details>
<summary>Answer</summary>

- **Answer:** C
- **Why:** ApplyGuardrail assesses any text against a configured guardrail without invoking a foundation model, so it works for models outside Bedrock. The Converse and InvokeModel guardrail parameters apply only when Bedrock runs the inference.
- **Outline:** 2.3.3
- **Topic:** [AI security](../theory/ai/ai-security.md)
- **Reference:** [Use the ApplyGuardrail API in your application](https://docs.aws.amazon.com/bedrock/latest/userguide/guardrails-use-independent-api.html)

</details>

## QP-106

A chatbot must return conversation summaries with customer names and emails replaced by placeholders instead of rejecting the response.

- A. Guardrail sensitive information filter with the mask action
- B. Guardrail sensitive information filter with the block action
- C. Guardrail denied topic for personal data
- D. Guardrail word filter that lists customer names

<details>
<summary>Answer</summary>

- **Answer:** A
- **Why:** Mask mode replaces each detected PII value with its type, such as {NAME} or {EMAIL}, and returns the rest. Block mode rejects all the content and returns the configured blocked message instead.
- **Outline:** 2.3.3
- **Topic:** [AI security](../theory/ai/ai-security.md)
- **Reference:** [Remove PII from conversations by using sensitive information filters](https://docs.aws.amazon.com/bedrock/latest/userguide/guardrails-sensitive-filters.html)

</details>

## QP-107

Several applications must reuse a saved, versioned prompt template with variables that the team tests against different models.

- A. Amazon Bedrock prompt caching
- B. Amazon Bedrock Knowledge Bases
- C. Amazon Bedrock Guardrails
- D. Amazon Bedrock Prompt management

<details>
<summary>Answer</summary>

- **Answer:** D
- **Why:** Prompt management saves reusable prompts with variables and versions, and lets you compare prompt variants. Prompt caching only reuses repeated prompt content at inference time to cut latency and input token cost; it does not store templates.
- **Outline:** 1.1.10
- **Topic:** [Amazon Bedrock](../theory/ai/bedrock.md)
- **Reference:** [Construct and store reusable prompts with Prompt management](https://docs.aws.amazon.com/bedrock/latest/userguide/prompt-management.html)

</details>

## QP-108

Each user's agent session must run in its own isolated compute, memory, and filesystem that is wiped when the session ends.

- A. AgentCore Gateway with a policy engine
- B. AgentCore Runtime with a unique session ID per user
- C. AgentCore Memory short-term memory
- D. AgentCore Identity workload identity

<details>
<summary>Answer</summary>

- **Answer:** B
- **Why:** AgentCore Runtime gives each session a dedicated microVM with isolated compute, memory, and filesystem, then terminates it and sanitizes memory. AgentCore Memory stores conversation turns and insights; it does not isolate where the agent code runs.
- **Outline:** 2.3.4
- **Topic:** [Amazon Bedrock AgentCore](../theory/ai/bedrock-agentcore.md)
- **Reference:** [Use isolated sessions for agents](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/runtime-sessions.html)

</details>

## QP-109

Existing Lambda functions and REST APIs must become MCP tools that agents discover and call through one secured endpoint.

- A. AgentCore Gateway
- B. AgentCore Runtime
- C. AgentCore Memory
- D. AgentCore Identity

<details>
<summary>Answer</summary>

- **Answer:** A
- **Why:** AgentCore Gateway converts APIs, Lambda functions, and existing services into MCP-compatible tools behind a single secure entry point. AgentCore Runtime is a serverless environment that hosts agent or tool code; it does not convert existing APIs into tools.
- **Outline:** 1.1.10
- **Topic:** [Amazon Bedrock AgentCore](../theory/ai/bedrock-agentcore.md)
- **Reference:** [Amazon Bedrock AgentCore Gateway](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/gateway.html)

</details>

## QP-110

An agent must never call the refund tool for amounts over 1,000 dollars, even when a user manipulates the model into trying.

- A. A refund limit rule in the agent's system prompt
- B. A guardrail denied topic for refunds
- C. Policy in AgentCore attached to the gateway
- D. AgentCore Observability traces of refund calls

<details>
<summary>Answer</summary>

- **Answer:** C
- **Why:** Policy in AgentCore evaluates every tool request at the gateway against deterministic Cedar policies before allowing tool access. A system prompt rule depends on the model, and a denied topic checks prompt and response text, not tool calls.
- **Outline:** 2.3.4
- **Topic:** [Amazon Bedrock AgentCore](../theory/ai/bedrock-agentcore.md)
- **Reference:** [Policy in Amazon Bedrock AgentCore](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/policy.html)

</details>

## QP-111

A team must replace Amazon Q Developer IDE plugins before end of support with a tool that offers agentic coding, chat, and MCP support.

- A. Amazon Bedrock AgentCore
- B. Amazon Quick
- C. Amazon Bedrock Converse API
- D. Kiro

<details>
<summary>Answer</summary>

- **Answer:** D
- **Why:** AWS ends support for the Amazon Q Developer IDE plugins on April 30, 2027 and points users to Kiro for agentic coding, chat, and MCP support. Amazon Quick serves business users with agents, research, and automation, not coding in an IDE.
- **Outline:** 1.1.9
- **Topic:** [Kiro and Amazon Q Developer](../theory/ai/kiro-amazon-q-developer.md)
- **Reference:** [Amazon Q Developer IDE plugins end of support](https://docs.aws.amazon.com/amazonq/latest/qdeveloper-ug/q-developer-ide-end-of-support.html)

</details>

## QP-112

A developer must run AWS CLI v2 commands from a browser without installing tools or configuring access keys.

- A. AWS CLI v2 installed locally and set up with aws configure
- B. AWS CloudShell
- C. Systems Manager Session Manager session to an EC2 instance
- D. AWS SDK for Python script on the laptop

<details>
<summary>Answer</summary>

- **Answer:** B
- **Why:** CloudShell is a browser-based, pre-authenticated shell with the AWS CLI preinstalled, and it uses the credentials of the console sign-in. A local CLI or SDK needs an installation and configured credentials.
- **Outline:** 2.1.5
- **Topic:** [CLI and SDK](../theory/developer-tools/cli-sdk.md)
- **Reference:** [What is AWS CloudShell](https://docs.aws.amazon.com/cloudshell/latest/userguide/welcome.html)

</details>

## QP-113

Code on an EC2 instance must call DynamoDB with credentials that the SDK finds and renews automatically, with no access keys stored.

- A. Access keys in AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY variables
- B. IAM role in an instance profile, read through IMDS
- C. Access keys in ~/.aws/credentials baked into the AMI
- D. Access keys passed to the instance in EC2 user data

<details>
<summary>Answer</summary>

- **Answer:** B
- **Why:** The IMDS credential provider delivers temporary credentials for the instance profile role, and the SDK credential provider chain renews them automatically. Every other option stores long-term access keys on the instance.
- **Outline:** 2.1.3
- **Topic:** [CLI and SDK](../theory/developer-tools/cli-sdk.md)
- **Reference:** [Standardized credential providers](https://docs.aws.amazon.com/sdkref/latest/guide/standardized-credentials.html)

</details>

## QP-114

A batch job writes to one DynamoDB table, gets frequent throttling, and the SDK client must slow its own request rate automatically.

- A. Standard retry mode
- B. Legacy retry mode
- C. max_attempts set to 1
- D. Adaptive retry mode

<details>
<summary>Answer</summary>

- **Answer:** D
- **Why:** Adaptive mode adds a client-side rate limiter that slows requests, including first attempts, when throttling is detected, and fits one resource with frequent throttling. Standard mode backs off retries only and never delays the initial request.
- **Outline:** 1.1.3
- **Topic:** [CLI and SDK](../theory/developer-tools/cli-sdk.md)
- **Reference:** [Retry behavior](https://docs.aws.amazon.com/sdkref/latest/guide/feature-retry-behavior.html)

</details>

## QP-115

After CreateTable, code must block until the DynamoDB table is ready, without a hand-written sleep and describe loop.

- A. SDK waiter
- B. SDK paginator
- C. Adaptive retry mode
- D. Exponential backoff with jitter

<details>
<summary>Answer</summary>

- **Answer:** A
- **Why:** A waiter polls a resource such as a DynamoDB table until it reaches the desired state, or until it determines that it never will. A paginator requests result pages and does not wait for a resource state.
- **Outline:** 1.1.5
- **Topic:** [CLI and SDK](../theory/developer-tools/cli-sdk.md)
- **Reference:** [Using waiters in the AWS SDK for Java 2.x](https://docs.aws.amazon.com/sdk-for-java/latest/developer-guide/waiters.html)

</details>

## QP-116

Code must list every object in a large S3 bucket without handling the next-page tokens itself.

- A. SDK waiter
- B. AWS CLI --max-items option
- C. SDK paginator
- D. Adaptive retry mode

<details>
<summary>Answer</summary>

- **Answer:** C
- **Why:** A paginator makes the service calls for the next page of results automatically and keeps requesting pages until none are left. A waiter polls a resource until it reaches a state and does not return list results.
- **Outline:** 1.1.5
- **Topic:** [CLI and SDK](../theory/developer-tools/cli-sdk.md)
- **Reference:** [Using paginated results in the AWS SDK for Java 2.x](https://docs.aws.amazon.com/sdk-for-java/latest/developer-guide/pagination.html)

</details>

## QP-117

Builds need private npm packages and on-demand copies of public npmjs.com packages from one managed repository.

- A. Amazon ECR private repository
- B. Amazon S3 bucket with versioning
- C. AWS CodeArtifact repository with an external connection
- D. AWS CodeCommit repository

<details>
<summary>Answer</summary>

- **Answer:** C
- **Why:** CodeArtifact stores private packages for npm and other package managers, and a connection to a public repository such as npmjs.com fetches packages on demand. Amazon ECR is a container image registry, not an npm package repository.
- **Outline:** 3.1.1
- **Topic:** [CodeArtifact and CodeCommit](../theory/developer-tools/codeartifact-codecommit.md)
- **Reference:** [What is AWS CodeArtifact](https://docs.aws.amazon.com/codeartifact/latest/ug/welcome.html)

</details>

## QP-118

A new service needs tracing instrumentation that sends traces to AWS X-Ray and still gets new feature updates.

- A. OpenTelemetry instrumentation, such as AWS Distro for OpenTelemetry
- B. X-Ray SDK with the X-Ray daemon
- C. AWS CloudTrail data events

<details>
<summary>Answer</summary>

- **Answer:** A
- **Why:** The X-Ray SDKs and daemon entered maintenance mode on February 25, 2026 and receive security fixes only. AWS recommends OpenTelemetry for instrumenting applications and sending traces to X-Ray.
- **Outline:** 4.2.4
- **Topic:** [AWS X-Ray](../theory/observability/x-ray.md)
- **Reference:** [X-Ray SDK and Daemon Support timeline](https://docs.aws.amazon.com/xray/latest/devguide/xray-sdk-daemon-timeline.html)

</details>

## QP-119

A developer must open an interactive shell on a private EC2 instance to debug an app, with no inbound ports, bastion host, or SSH keys.

- A. Systems Manager Run Command
- B. SSH through a bastion host in a public subnet
- C. Systems Manager Parameter Store
- D. Systems Manager Session Manager

<details>
<summary>Answer</summary>

- **Answer:** D
- **Why:** Session Manager gives interactive shell access to managed nodes without open inbound ports, bastion hosts, or SSH keys. Run Command automates administrative tasks and configuration changes across nodes rather than opening a shell session.
- **Outline:** 4.1.1
- **Topic:** [Systems Manager](../theory/developer-tools/systems-manager.md)
- **Reference:** [AWS Systems Manager Session Manager](https://docs.aws.amazon.com/systems-manager/latest/userguide/session-manager.html)

</details>

## QP-120

Collect diagnostic output by running one shell command on 300 managed EC2 instances at once, without logging in to any of them.

- A. Systems Manager Session Manager
- B. Systems Manager Run Command
- C. Systems Manager Parameter Store
- D. AWS CloudShell

<details>
<summary>Answer</summary>

- **Answer:** B
- **Why:** Run Command remotely manages managed nodes and automates administrative tasks at scale, with no login. Session Manager provides interactive shell access to a node, which is the login the requirement rules out.
- **Outline:** 4.1.1
- **Topic:** [Systems Manager](../theory/developer-tools/systems-manager.md)
- **Reference:** [AWS Systems Manager Run Command](https://docs.aws.amazon.com/systems-manager/latest/userguide/run-command.html)

</details>
