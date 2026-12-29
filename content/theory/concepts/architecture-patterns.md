---
title: Architecture patterns for application development
category: concepts
subjects:
  [
    Amazon SQS,
    Amazon SNS,
    Amazon EventBridge,
    AWS Step Functions,
    AWS Lambda,
    Amazon API Gateway,
    Amazon Kinesis Data Streams,
  ]
outline: ["1.1.1", "1.1.2", "1.1.3", "1.1.8"]
priority: medium
last_verified: 2026-12-24
---

# Architecture patterns for application development

This file collects the design vocabulary behind Task 1.1 of the exam: coupling, synchronous and asynchronous communication, event-driven design, and fault tolerance. Exam questions describe a symptom (lost requests during a spike, a slow downstream service, duplicate processing) and ask for the pattern and the AWS service that fixes it.

## Core concepts

- **Tight coupling.** A component calls another directly and depends on its availability, location, speed, and interface. A failure or slowdown spreads to the caller.
- **Loose coupling.** Components interact through an intermediary (queue, topic, event bus, load balancer, API) and can fail, scale, and deploy independently.
- **Synchronous.** The caller waits for the response. Simple, gives an immediate result, and ties the caller to the latency and availability of the callee.
- **Asynchronous.** The caller hands off the work and continues. The work is stored and processed later, so spikes and outages are absorbed.
- **Stateless.** A component keeps no client state between requests. Any instance can serve any request, which allows horizontal scaling and safe replacement.
- **Stateful.** A component keeps session or workflow state locally. Requests must return to the same instance, and losing the instance loses the state.
- **Event.** A record that something happened ("order placed"). The producer does not know who consumes it.
- **Idempotency.** Performing the same operation more than once has the same effect as performing it once.

## Features and configuration

### Pattern to service map

| Pattern                       | AWS services                                                                                  | DVA-C03 skill |
| ----------------------------- | --------------------------------------------------------------------------------------------- | ------------- |
| Decoupling with a queue       | SQS                                                                                           | 1.1.1, 1.1.2  |
| Publish/subscribe and fan-out | SNS, SNS with SQS, EventBridge                                                                | 1.1.1, 1.1.8  |
| Event-driven processing       | EventBridge, S3 Event Notifications, SNS, SQS, Lambda, DynamoDB Streams, Kinesis              | 1.1.8         |
| Synchronous request-response  | API Gateway with Lambda or HTTP backends, ALB                                                 | 1.1.2         |
| Orchestration                 | Step Functions                                                                                | 1.1.1, 1.1.3  |
| Choreography                  | EventBridge, SNS                                                                              | 1.1.1, 1.1.8  |
| Retry with backoff and jitter | AWS SDK retry modes, Step Functions `Retry`, Lambda and EventBridge retry policies            | 1.1.3         |
| Dead-letter queue             | SQS redrive policy, SNS subscription DLQ, Lambda DLQ and destinations, EventBridge target DLQ | 1.1.3         |
| Idempotent processing         | SQS FIFO deduplication, DynamoDB conditional writes, Powertools for AWS Lambda                | 1.1.3         |
| Circuit breaker               | Application code, Step Functions with a state store                                           | 1.1.3         |
| Graceful degradation          | CloudFront and ElastiCache caches, AppConfig feature flags, Route 53 failover                 | 1.1.3         |
| Stateless compute             | Lambda, containers behind a load balancer, state in DynamoDB, ElastiCache, or S3              | 1.1.1         |

### Tight vs loose coupling

Signs of tight coupling in a scenario: one service calls another directly over HTTP, requests fail when the downstream is down or slow, a traffic spike overloads the backend, or a change in one service forces a change in the caller.

Ways to decouple:

- **Queue between producer and consumer.** [SQS](../integration/sqs.md) buffers work. The consumer processes at its own rate and the queue length drives scaling.
- **Topic or event bus between publisher and subscribers.** [SNS](../integration/sns.md) or [EventBridge](../integration/eventbridge.md). New consumers are added without touching the publisher.
- **Load balancer or API in front of a fleet.** Callers use one stable endpoint. See [ELB and Auto Scaling](../networking/elb-auto-scaling.md) and [API Gateway](../networking/api-gateway.md).
- **Stream between producers and several readers.** [Kinesis Data Streams](../integration/kinesis.md) when consumers need ordering and replay.

### Synchronous vs asynchronous

| Aspect                | Synchronous                                                                                      | Asynchronous                                                            |
| --------------------- | ------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------- |
| Caller                | Waits for the result                                                                             | Gets an acknowledgment and continues                                    |
| Failure of the callee | The caller sees the error at once                                                                | The work waits in a queue or is retried                                 |
| Spikes                | Pass straight to the backend                                                                     | Buffered                                                                |
| Result delivery       | In the response                                                                                  | Polling, callback, webhook, or a later event                            |
| AWS examples          | API Gateway to Lambda (`RequestResponse`), ALB to a service, Step Functions `StartSyncExecution` | SQS to a worker, Lambda `Event` invocation, SNS, EventBridge, S3 events |

Choose synchronous when the user needs the answer in the same request and the work is short. Choose asynchronous when the work is long, bursty, or can be retried later. A common mixed design: API Gateway accepts the request, puts a message on SQS, and returns `202 Accepted` with a job ID. A worker processes the job, and the client polls a status endpoint or receives a notification.

Lambda invocation types follow the same split. `RequestResponse` is synchronous and returns errors to the caller, which must retry. `Event` is asynchronous: Lambda queues the event, retries failed invocations twice, and then sends the event to a DLQ or an on-failure destination if one is configured. See [Lambda](../compute/lambda.md).

### Stateless vs stateful

Move state out of the compute layer so that instances are interchangeable:

- Session data in ElastiCache or DynamoDB, not in instance memory. See [ElastiCache](../database/elasticache.md).
- Uploaded files in S3, not on local disk.
- Client-held state in signed tokens (JWT), validated on every request.
- Workflow state in Step Functions, not in a long-running process.

Sticky sessions on a load balancer keep a stateful application working, and they cause uneven load and lost sessions when an instance is replaced. Externalized state is the preferred answer.

### Event-driven architecture

Producers emit events, a router delivers them, and consumers react. The producer does not call consumers and does not wait.

- **S3 Event Notifications** to Lambda, SQS, SNS, or EventBridge when objects are created or deleted.
- **EventBridge** for AWS service events, custom application events, and routing by event content.
- **SNS** for high-throughput fan-out.
- **SQS** as the durable buffer in front of each consumer.
- **DynamoDB Streams and Kinesis** for ordered change events, read by Lambda through event source mappings.

Event delivery is at least once in most of these services, and order is not guaranteed unless the service states it (SQS FIFO, SNS FIFO, a Kinesis shard). Consumers must be idempotent.

### Fan-out

One event reaches several independent consumers. The standard form is an SNS topic with one SQS queue per consumer. Each queue isolates its consumer: a slow or failing consumer does not affect the others, and each has its own retries and DLQ. Filter policies on the subscriptions send each consumer only the messages it needs. EventBridge rules with several targets are the alternative when routing depends on event content.

### Choreography vs orchestration

| Aspect         | Choreography                                            | Orchestration                                                  |
| -------------- | ------------------------------------------------------- | -------------------------------------------------------------- |
| Control        | No central controller, services react to events         | A central workflow calls each step                             |
| AWS service    | EventBridge, SNS, SQS                                   | [Step Functions](../integration/step-functions.md)             |
| Coupling       | Lowest, services know only event formats                | The workflow knows every step                                  |
| Visibility     | The process state is spread across services             | One execution history shows the whole process                  |
| Error handling | Each service handles its own failures and compensations | Declared in the workflow with `Retry` and `Catch`              |
| Best for       | Many loosely related reactions to an event              | A business process with ordered steps, branches, and rollbacks |

### Microservices vs monolith

- **Monolith.** One deployable unit, one database. Simple to build and test at first. Every change redeploys everything, and the whole application scales as one.
- **Microservices.** Small services, each with its own data store and its own deployment, that communicate through APIs and events. Teams deploy and scale each service independently. The cost is distributed-system work: network failures, retries, eventual consistency, and tracing across services.
- On AWS, microservices commonly run on Lambda or on containers (see [ECS and Fargate](../containers/ecs-fargate.md)), expose APIs through API Gateway or a load balancer, and integrate through SQS, SNS, and EventBridge. X-Ray traces requests across them. See [X-Ray](../observability/x-ray.md).
- The **strangler fig** approach moves a monolith to microservices one route at a time behind a facade such as API Gateway or an ALB.

### Idempotency

Retries and at-least-once delivery cause duplicates. Techniques:

- **Idempotency key.** The client sends a unique ID with the request. The service stores the key and the result, and returns the stored result for a repeat. Many AWS APIs accept such a token (`ClientToken`, `ClientRequestToken`).
- **Conditional write.** A DynamoDB `PutItem` with `ConditionExpression: attribute_not_exists(pk)` succeeds only the first time. See [DynamoDB](../database/dynamodb.md).
- **Deduplication in the transport.** SQS FIFO and SNS FIFO drop repeats with the same deduplication ID inside a 5 minute window.
- **Naturally idempotent operations.** "Set status to SHIPPED" is safe to repeat. "Add 1 to the counter" is not.
- **Powertools for AWS Lambda** has an idempotency utility that stores keys in DynamoDB.

### Retries with exponential backoff and jitter

Retry only transient errors: throttling (`ThrottlingException`, `ProvisionedThroughputExceededException`, HTTP 429) and server errors (HTTP 5xx). Do not retry client errors such as validation failures or access denied (other HTTP 4xx).

- **Exponential backoff.** Wait longer after each failed attempt: base delay multiplied by 2 to the power of the attempt number, up to a cap.
- **Jitter.** Add randomness to the wait so that many clients do not retry at the same moment (the thundering herd problem).
- **Limit.** Stop after a maximum number of attempts or a total time budget, then fail or send the work to a DLQ.

```python
import random
import time

def call_with_backoff(operation, max_attempts=5, base=0.1, cap=20.0):
    for attempt in range(max_attempts):
        try:
            return operation()
        except TransientError:
            if attempt == max_attempts - 1:
                raise
            delay = random.uniform(0, min(cap, base * 2 ** attempt))  # full jitter
            time.sleep(delay)
```

The AWS SDKs already retry with backoff and jitter. The `standard` retry mode is the default, with 3 total attempts. `adaptive` mode adds client-side rate limiting. Configure them with `AWS_RETRY_MODE` and `AWS_MAX_ATTEMPTS`, or `retry_mode` and `max_attempts` in the shared config file. See [CLI and SDK](../developer-tools/cli-sdk.md).

```ini
[default]
retry_mode = standard
max_attempts = 5
```

### Circuit breaker

A circuit breaker stops calls to a dependency that keeps failing, so the caller fails fast instead of waiting on timeouts and piling up retries.

- **Closed.** Calls pass. Failures are counted.
- **Open.** After a failure threshold, calls are rejected at once and a fallback is returned.
- **Half-open.** After a wait, a few trial calls pass. Success closes the circuit and failure opens it again.

AWS has no single managed circuit breaker for application calls. Implement it in code or in a library, or keep the circuit state in DynamoDB and check it from a Step Functions workflow. Short client timeouts and bounded retries belong with it. The ECS deployment circuit breaker is a different feature that rolls back failed deployments.

### Graceful degradation

When a dependency fails, the application keeps serving a reduced result instead of an error.

- Return cached or stale data from CloudFront or ElastiCache. See [caching strategies](caching-strategies.md).
- Return a default (for example a generic product list when the recommendation service is down).
- Turn off non-essential features with AWS AppConfig feature flags. See [AppConfig](../developer-tools/appconfig.md).
- Accept the request, queue it in SQS, and process it when the dependency recovers.
- Shed excess load with API Gateway throttling and usage plans so that the remaining requests succeed.

### Dead-letter queues

A DLQ holds messages or events that could not be processed after all retries, so they do not block the flow and are not lost.

| Service                                          | Where the DLQ is configured                               | Target                                                               |
| ------------------------------------------------ | --------------------------------------------------------- | -------------------------------------------------------------------- |
| SQS                                              | Redrive policy on the source queue (`maxReceiveCount`)    | SQS queue of the same type                                           |
| SNS                                              | `RedrivePolicy` on the subscription                       | SQS queue                                                            |
| Lambda asynchronous invocation                   | Function `DeadLetterConfig`, or an on-failure destination | SQS or SNS for the DLQ. Destinations add Lambda, EventBridge, and S3 |
| Lambda stream source (Kinesis, DynamoDB Streams) | On-failure destination on the event source mapping        | SQS, SNS, S3, or a Kafka topic                                       |
| EventBridge                                      | `DeadLetterConfig` on the rule target                     | SQS standard queue                                                   |

Alarm on the DLQ depth (`ApproximateNumberOfMessagesVisible` above zero), inspect the failures, fix the cause, and redrive.

## Integrations and patterns

- **Web tier, queue, worker tier.** The web tier writes to SQS and answers at once. Workers scale on backlog per instance.
- **S3 upload processing.** S3 Event Notifications to SQS to Lambda, with a DLQ, for retries and controlled concurrency. Direct S3 to Lambda is simpler and has less buffering control.
- **Order processing with fan-out.** An order service publishes to SNS. Billing, shipping, and analytics each have a queue with a filter policy.
- **Long-running API request.** API Gateway to SQS or to Step Functions `StartExecution`, a `202` response, and a status endpoint.
- **Saga.** A Step Functions workflow runs each step and, through `Catch`, the compensating step for work already done.

## Security

- Decoupling services adds resource policies: queue policies for SNS and EventBridge senders, topic policies for publishers, and Lambda resource policies for event sources.
- Give each service its own IAM role with access only to its own queue, topic, and data store.
- Events and messages can carry sensitive data. Encrypt queues, topics, and streams with KMS and avoid putting secrets in event payloads. See [KMS](../security/kms.md).

## Monitoring and troubleshooting

- **Requests are lost during traffic spikes.** Synchronous, tightly coupled path. Insert an SQS queue.
- **A downstream outage causes errors in the user-facing service.** Tight coupling. Make the call asynchronous, or add timeouts, a circuit breaker, and a fallback.
- **The same order is charged twice.** A retry or duplicate delivery hit a non-idempotent operation. Add an idempotency key or a conditional write.
- **Throttling errors grow under load and retries make it worse.** Retries without backoff and jitter. Use the SDK retry modes and cap attempts.
- **Messages disappear after repeated failures.** No DLQ. Add one and alarm on it.
- **Users are logged out when instances scale in.** Session state is in instance memory. Move it to ElastiCache or DynamoDB.
- **Nobody can tell where a multi-service request failed.** Add X-Ray tracing and correlation IDs, or move the process into Step Functions.

## DVA-C03 notes

- DVA-C03 groups these ideas in Task 1.1. Skill 1.1.1 covers tight and loose coupling. Skill 1.1.2 covers synchronous and asynchronous patterns and names API Gateway, SQS, and EventBridge. Skill 1.1.3 covers fault tolerance and names retry with backoff and graceful degradation. Skill 1.1.8 covers event-driven patterns and names EventBridge, S3 Event Notifications, SQS, and SNS.
- DVA-C02 covered the same ideas in Task 1.1 with "describe" skills: 1.1.1 (event-driven, microservices, monolithic, choreography, orchestration, fanout), 1.1.2 (stateful and stateless), 1.1.3 (tightly and loosely coupled), 1.1.12 (EventBridge event-driven patterns), and 1.1.13 (retry logic, circuit breakers, error handling). DVA-C03 rewrites them as action skills with named services. Circuit breaker and microservices vs monolith are no longer named in the DVA-C03 skill text.
- The SDK reference now describes an updated retry behavior that is opt-in through `AWS_NEW_RETRIES_2026=true` until it becomes the default. The `standard` mode and 3 attempts remain the defaults to remember.

## Facts and numbers

| Item                                  | Value                                                   | Notes                                                                                                           |
| ------------------------------------- | ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| SDK default retry mode                | `standard`, 3 total attempts                            | `AWS_MAX_ATTEMPTS` changes it                                                                                   |
| Lambda asynchronous retries           | 2 retries                                               | 1 minute, then 2 minutes apart                                                                                  |
| Lambda asynchronous maximum event age | 6 hours default                                         | For throttles and system errors                                                                                 |
| EventBridge target retries            | 24 hours, 185 attempts default                          | Configurable per target                                                                                         |
| SNS retries to SQS and Lambda         | 100,015 attempts over 23 days                           |                                                                                                                 |
| Step Functions `Retry` defaults       | `IntervalSeconds` 1, `MaxAttempts` 3, `BackoffRate` 2.0 |                                                                                                                 |
| SQS and SNS FIFO deduplication window | 5 minutes                                               |                                                                                                                 |
| API Gateway integration timeout       | 29 seconds default                                      | REST API. Regional and private APIs can raise it with a quota request. Longer work needs an asynchronous design |

## Exam traps and tips

- **"Decouple" or "components must scale independently".** Put SQS, SNS, or EventBridge between them. A bigger instance or a direct Lambda-to-Lambda call is the distractor.
- **The client needs the result immediately and the operation is short.** Synchronous API Gateway and Lambda. Do not add a queue.
- **The operation takes minutes, or the backend cannot absorb spikes.** Asynchronous with SQS, and return an acknowledgment.
- **Several consumers must each get every event.** Fan-out with SNS and SQS. One shared queue splits the messages between consumers.
- **A multi-step process needs ordering, retries, and compensation in one place.** Orchestration with Step Functions. Chained events are harder to trace.
- **Many clients retry at the same time after a throttle.** Exponential backoff with jitter. A fixed retry interval is the distractor.
- **A handler can receive the same message twice.** Make it idempotent. Do not assume exactly-once delivery from standard queues, SNS, EventBridge, or Lambda event source mappings.
- **Keep serving users when a non-critical dependency is down.** Graceful degradation with cached or default responses.
- **Keep failed events for later analysis.** DLQ on the queue, subscription, function, or rule target.

## References

- [AWS SDKs and Tools retry behavior](https://docs.aws.amazon.com/sdkref/latest/guide/feature-retry-behavior.html)
- [How Lambda handles errors and retries with asynchronous invocation](https://docs.aws.amazon.com/lambda/latest/dg/invocation-async-error-handling.html)
- [Using dead-letter queues in Amazon SQS](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-dead-letter-queues.html)
- [Amazon SNS dead-letter queues](https://docs.aws.amazon.com/sns/latest/dg/sns-dead-letter-queues.html)
- [How EventBridge retries delivering events](https://docs.aws.amazon.com/eventbridge/latest/userguide/eb-rule-retry-policy.html)
- [Handling errors in Step Functions workflows](https://docs.aws.amazon.com/step-functions/latest/dg/concepts-error-handling.html)
- [Amazon SNS message delivery for FIFO topics](https://docs.aws.amazon.com/sns/latest/dg/fifo-message-delivery.html)
- [Quotas for configuring and running a REST API in API Gateway (integration timeout)](https://docs.aws.amazon.com/apigateway/latest/developerguide/api-gateway-execution-service-limits-table.html)
- [Exponential backoff and jitter (AWS Architecture Blog)](https://aws.amazon.com/blogs/architecture/exponential-backoff-and-jitter/)
