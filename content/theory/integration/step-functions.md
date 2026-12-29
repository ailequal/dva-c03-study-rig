---
title: AWS Step Functions
category: integration
subjects: [AWS Step Functions]
outline: ["1.1.1", "1.1.2", "1.1.3", "1.1.5", "1.1.8"]
priority: medium
last_verified: 2026-12-24
---

# AWS Step Functions

AWS Step Functions is a serverless workflow service. You define a state machine in JSON and Step Functions runs each step, keeps the state, retries failures, and records what happened. Exam questions use it to orchestrate several Lambda functions or AWS API calls, to add retries and error handling without code, and to wait for long jobs or human approval.

## Core concepts

- **State machine.** The workflow definition, written in Amazon States Language (ASL).
- **Execution.** One run of a state machine, started with a JSON input.
- **State.** One step. Each state receives JSON input and produces JSON output for the next state.
- **Task.** A state that does work: invoke a Lambda function, call an AWS API, run an activity, or call an HTTPS endpoint.
- **Workflow type.** Standard or Express. You choose it at creation and cannot change it later.
- **Execution role.** The IAM role that Step Functions assumes to call the services used in the tasks.
- **Orchestration.** A central coordinator calls each service and controls the flow. Step Functions is the AWS orchestration service.
- **Choreography.** Services react to each other's events with no central coordinator, for example through [EventBridge](eventbridge.md) or [SNS](sns.md).

## Features and configuration

### Standard vs Express workflows

| Aspect                          | Standard                                                                 | Express                                                               |
| ------------------------------- | ------------------------------------------------------------------------ | --------------------------------------------------------------------- |
| Maximum duration                | 1 year                                                                   | 5 minutes                                                             |
| Execution semantics             | Exactly once                                                             | At least once (asynchronous), at most once (synchronous)              |
| Start API                       | `StartExecution`                                                         | `StartExecution` (asynchronous) or `StartSyncExecution` (synchronous) |
| Execution history               | Stored by Step Functions for 90 days, visible with `GetExecutionHistory` | Not stored, send it to CloudWatch Logs                                |
| Pricing                         | Per state transition                                                     | Per execution, duration, and memory                                   |
| `.sync` and `.waitForTaskToken` | Supported                                                                | Not supported                                                         |
| Activities                      | Supported                                                                | Not supported                                                         |
| Distributed Map                 | Supported                                                                | Not supported as the parent workflow                                  |
| Redrive of failed executions    | Supported, within 14 days                                                | Not supported                                                         |
| Best for                        | Long-running, auditable, non-idempotent steps                            | High-volume, short, idempotent event processing                       |

A Synchronous Express workflow returns the result to the caller. API Gateway can call `StartSyncExecution` to back a REST or HTTP API with a workflow.

### Amazon States Language state types

| State      | Purpose                                                                             |
| ---------- | ----------------------------------------------------------------------------------- |
| `Task`     | Do one unit of work                                                                 |
| `Choice`   | Branch on conditions                                                                |
| `Parallel` | Run fixed branches at the same time, output is an array with one element per branch |
| `Map`      | Run the same steps for each item of a collection                                    |
| `Wait`     | Pause for a duration or until a timestamp                                           |
| `Pass`     | Pass input to output, optionally inject or reshape data                             |
| `Succeed`  | End the execution with success                                                      |
| `Fail`     | End the execution with failure, with `Error` and `Cause`                            |

The top level has `StartAt` and `States`. Every state has `Type` and either `Next` or `"End": true`. A `Choice` state has no `End` and uses `Choices` plus an optional `Default`.

```json
{
  "Comment": "Order workflow",
  "StartAt": "ChargeCard",
  "States": {
    "ChargeCard": {
      "Type": "Task",
      "Resource": "arn:aws:states:::lambda:invoke",
      "Parameters": { "FunctionName": "charge", "Payload.$": "$" },
      "TimeoutSeconds": 30,
      "Retry": [
        {
          "ErrorEquals": ["Lambda.TooManyRequestsException", "States.Timeout"],
          "IntervalSeconds": 2,
          "MaxAttempts": 4,
          "BackoffRate": 2.0,
          "JitterStrategy": "FULL"
        }
      ],
      "Catch": [
        {
          "ErrorEquals": ["States.ALL"],
          "ResultPath": "$.error",
          "Next": "Refund"
        }
      ],
      "Next": "Done"
    },
    "Done": { "Type": "Succeed" },
    "Refund": {
      "Type": "Fail",
      "Error": "ChargeFailed",
      "Cause": "Card was declined"
    }
  }
}
```

### Error handling with `Retry` and `Catch`

`Task`, `Parallel`, and `Map` states accept `Retry` and `Catch`. Without them, any error fails the whole execution.

`Retry` is an array of retriers, evaluated in order:

| Field             | Meaning                                             | Default  |
| ----------------- | --------------------------------------------------- | -------- |
| `ErrorEquals`     | Error names this retrier matches                    | Required |
| `IntervalSeconds` | Wait before the first retry                         | 1        |
| `MaxAttempts`     | Maximum number of retries, 0 means never retry      | 3        |
| `BackoffRate`     | Multiplier applied to the interval after each retry | 2.0      |
| `MaxDelaySeconds` | Cap on the wait between retries                     | None     |
| `JitterStrategy`  | `FULL` adds randomness to the wait, `NONE` does not | `NONE`   |

`Catch` is an array of catchers. Each has `ErrorEquals`, `Next` (the fallback state), and optionally `ResultPath` to keep the original input and add the error. Step Functions applies `Catch` only after retries are exhausted.

Predefined error names:

- `States.ALL` matches any error. It must appear alone and in the last retrier or catcher. It does not catch `States.DataLimitExceeded` or `States.Runtime`.
- `States.TaskFailed` matches any task error except `States.Timeout`.
- `States.Timeout` is raised when a task exceeds `TimeoutSeconds`. `States.HeartbeatTimeout` is raised when a task misses its `HeartbeatSeconds` window.
- `States.Permissions` means the execution role lacks permission.
- `States.DataLimitExceeded` means a payload is over the size limit.
- Lambda errors appear by exception name, for example `Lambda.ServiceException` or your own error class.

Set `TimeoutSeconds` on tasks so that a stuck task fails instead of waiting. Use `HeartbeatSeconds` with activities and callback tasks.

### Service integration patterns

The `Resource` ARN suffix selects the pattern.

| Pattern                    | `Resource` example                                  | Behavior                                                              |
| -------------------------- | --------------------------------------------------- | --------------------------------------------------------------------- |
| Request response (default) | `arn:aws:states:::sns:publish`                      | Call the API and continue as soon as the HTTP response arrives        |
| Run a job                  | `arn:aws:states:::ecs:runTask.sync`                 | Call the API and wait until the job finishes                          |
| Wait for callback          | `arn:aws:states:::sqs:sendMessage.waitForTaskToken` | Call the API, pass a task token, and pause until the token comes back |

- **Optimized integrations** exist for services such as Lambda, DynamoDB, SQS, SNS, ECS, Batch, Glue, EventBridge, and nested Step Functions executions.
- **AWS SDK integrations** call most AWS API actions directly: `arn:aws:states:::aws-sdk:s3:getObject`. This removes the need for a Lambda function that only calls an API.
- **Callback pattern.** The task passes `$$.Task.Token` from the context object to an external system. That system calls `SendTaskSuccess` or `SendTaskFailure` with the token, and `SendTaskHeartbeat` to stay alive. The execution can wait up to the 1 year limit. This is the pattern for human approval.
- Express workflows support only request response.

### Map state and Distributed Map

| Aspect               | Inline Map                             | Distributed Map                                                            |
| -------------------- | -------------------------------------- | -------------------------------------------------------------------------- |
| Input                | JSON array from the state input        | JSON array, or S3 data (objects list, CSV, JSON file) through `ItemReader` |
| Concurrency          | Up to 40 iterations                    | Up to 10,000 parallel child executions                                     |
| Where iterations run | Inside the parent execution            | As child workflow executions, each with its own history                    |
| History limit        | Counts toward the parent 25,000 events | Not limited by the parent history                                          |
| Extras               | `MaxConcurrency`, `ItemsPath`          | `ItemBatcher`, `ResultWriter` to S3, tolerated failure thresholds          |

Set the mode with `ItemProcessor.ProcessorConfig.Mode` (`INLINE` or `DISTRIBUTED`). Use Distributed Map to process large S3 datasets in parallel.

### Input and output processing

Two query languages exist. The top-level or per-state `QueryLanguage` field selects one. `JSONPath` is the default and the one in most exam material. `JSONata` is the newer option.

JSONPath fields, in the order Step Functions applies them:

| Field            | Effect                                                                                    |
| ---------------- | ----------------------------------------------------------------------------------------- |
| `InputPath`      | Selects a part of the state input                                                         |
| `Parameters`     | Builds the task input. Keys that end in `.$` take a JSONPath value                        |
| `ResultSelector` | Reshapes the raw task result                                                              |
| `ResultPath`     | Places the result into the original input. `null` discards the result and keeps the input |
| `OutputPath`     | Selects a part of the combined document as state output                                   |

- `$` is the state input. `$$` is the context object (execution ID, state name, task token).
- Intrinsic functions such as `States.Format`, `States.StringToJson`, `States.JsonToString`, `States.Array`, and `States.UUID` work inside `Parameters` and `ResultSelector`.
- `ResultPath` is the usual answer for "keep the input and add the result": for example `"ResultPath": "$.taskResult"`.

JSONata and variables (current, opt-in per state machine or per state):

- JSONata replaces the five JSONPath fields with two: `Arguments` (task input) and `Output` (state output).
- Expressions are written as `"{% ... %}"`. Keys do not use the `.$` suffix.
- The reserved variable `$states` gives `$states.input`, `$states.result`, `$states.errorOutput`, and `$states.context`.
- **Variables.** The `Assign` field stores values in workflow variables that later states read as `$name`. Variables work with both query languages and avoid passing data through every state.

```json
{
  "Type": "Task",
  "QueryLanguage": "JSONata",
  "Resource": "arn:aws:states:::lambda:invoke",
  "Arguments": {
    "FunctionName": "price",
    "Payload": { "sku": "{% $states.input.sku %}" }
  },
  "Assign": { "price": "{% $states.result.Payload.price %}" },
  "Output": {
    "sku": "{% $states.input.sku %}",
    "price": "{% $states.result.Payload.price %}"
  },
  "End": true
}
```

A variable set with `Assign` is readable from the next state on, not inside the `Output` of the state that assigns it.

### Activities

An activity lets a worker outside Step Functions do a task. The worker runs anywhere (EC2, ECS, on premises).

Create the activity with `CreateActivity` and use its ARN as the task `Resource`. The worker long polls with `GetActivityTask`, receives the input and a task token, and reports with `SendTaskSuccess`, `SendTaskFailure`, and `SendTaskHeartbeat`. Activities are polling-based and Standard only. The callback pattern is the push-based alternative.

### Execution history and redrive

- Standard workflows record every event (state entered, task scheduled, task failed). Read it in the console or with `GetExecutionHistory`.
- Express workflows keep no history in the service. Enable CloudWatch Logs on the state machine to see executions.
- **Redrive** restarts a failed, aborted, or timed out Standard execution from the failed state with the same input. Successful states are not rerun. Use `RedriveExecution` within 14 days.
- Standard execution names are unique for 90 days. `StartExecution` with the same name and same input as a running execution is idempotent.

## Integrations and patterns

- **Triggers.** `StartExecution` from the SDK or CLI, API Gateway, EventBridge rules and Scheduler, EventBridge Pipes, Lambda, or another state machine.
- **Lambda orchestration.** Replace function-to-function calls with a state machine. Each function stays small and the workflow handles sequencing, retries, and branching. See [Lambda](../compute/lambda.md).
- **Saga pattern.** Each step has a compensating step reached through `Catch`, for example refund after a failed shipment.
- **Large payloads.** Store the data in S3 and pass the object key between states to stay under 256 KiB.
- **Long histories.** Split the work into child executions, or start a new execution before the 25,000 event limit.
- **Local and unit tests.** The `TestState` API runs one state in isolation. The SAM CLI and CDK can deploy and test state machines. See [SAM](../developer-tools/sam.md).

## Security

- The state machine execution role needs permission for every task: `lambda:InvokeFunction`, `sqs:SendMessage`, `states:StartExecution`, and so on. A missing permission raises `States.Permissions` or an access denied task failure.
- `.sync` integrations need extra permissions, because Step Functions uses EventBridge managed rules and polling to track the job.
- Callers need `states:StartExecution` or `states:StartSyncExecution`. External workers need `states:SendTaskSuccess`, `states:SendTaskFailure`, and `states:SendTaskHeartbeat`.
- Execution data is encrypted at rest. A customer managed KMS key is supported. Input and output appear in history and logs, so do not pass secrets in state data.
- An interface VPC endpoint gives private access to the Step Functions API.

## Monitoring and troubleshooting

- **Metrics.** `ExecutionsStarted`, `ExecutionsSucceeded`, `ExecutionsFailed`, `ExecutionsTimedOut`, `ExecutionsAborted`, `ExecutionThrottled`, and `ExecutionTime`.
- **Logs and traces.** Log levels are `ALL`, `ERROR`, `FATAL`, and `OFF`. Express workflows need logging to be debuggable. X-Ray tracing can be enabled per state machine. See [X-Ray](../observability/x-ray.md).
- **`States.DataLimitExceeded`.** A state input or output is over 256 KiB. Move the payload to S3 or trim it with `ResultSelector` and `OutputPath`.
- **Execution fails at 25,000 history events.** A loop or a large Inline Map. Use Distributed Map or child executions.
- **A callback task waits forever.** The external system never returned the token and the task has no `TimeoutSeconds` or `HeartbeatSeconds`.
- **The state output lost the original input.** The default `ResultPath` is `$`, which replaces the input with the result. Set `ResultPath` to a sub-path.
- **A `.sync` or callback task fails in an Express workflow.** Express supports only request response.

## DVA-C03 notes

- Step Functions stays in scope. The DVA-C03 skills that fit are 1.1.1 (decoupling), 1.1.2 (synchronous vs asynchronous), and 1.1.3 (retry with backoff).
- JSONata and workflow variables (`QueryLanguage`, `Arguments`, `Output`, `Assign`) are current features that DVA-C02 material does not cover. JSONPath fields remain valid.
- Redrive, `JitterStrategy`, `MaxDelaySeconds`, Distributed Map, and the `TestState` API are also newer than most DVA-C02 material.

## Facts and numbers

| Item                                        | Value                                                   | Notes                                                |
| ------------------------------------------- | ------------------------------------------------------- | ---------------------------------------------------- |
| Maximum execution time, Standard            | 1 year                                                  | Then fails with `States.Timeout`                     |
| Maximum execution time, Express             | 5 minutes                                               |                                                      |
| Execution history size, Standard            | 25,000 events                                           | Execution fails when reached                         |
| History retention, Standard                 | 90 days after the execution closes                      |                                                      |
| Input or output size per state or execution | 256 KiB                                                 | Error `States.DataLimitExceeded`                     |
| State machine definition size               | 1 MB                                                    | Hard limit                                           |
| Inline Map concurrency                      | 40                                                      |                                                      |
| Distributed Map concurrency                 | 10,000 child executions                                 |                                                      |
| Redrive period                              | 14 days                                                 | Standard only                                        |
| `Retry` defaults                            | `IntervalSeconds` 1, `MaxAttempts` 3, `BackoffRate` 2.0 |                                                      |
| `GetActivityTask` long poll                 | 60 seconds                                              | Set the client socket timeout to at least 65 seconds |

## Exam traps and tips

- **Several Lambda functions must run in order with retries and branching.** Step Functions state machine. Chaining with direct Lambda-to-Lambda invokes is the distractor.
- **A workflow must pause for manual approval for days.** Standard workflow with `.waitForTaskToken`, then `SendTaskSuccess` with the task token.
- **High-volume, short event processing at the lowest cost.** Express workflow. It must finish in 5 minutes and its steps should be idempotent.
- **A payment step must never run twice.** Standard workflow (exactly once). Express is at least once.
- **Wait for an ECS task, Batch job, or Glue job to finish before the next step.** `.sync` integration. No polling loop with `Wait` and `Choice`.
- **Retry a throttled task with growing delays.** `Retry` with `IntervalSeconds`, `BackoffRate`, and `MaxAttempts`, plus `JitterStrategy` to spread retries.
- **Run a fallback state after retries fail and keep the original input.** `Catch` with `ResultPath`.
- **Process millions of S3 objects in parallel.** Distributed Map. Inline Map stops at 40 concurrent iterations and 256 KiB of input.
- **API Gateway must return the workflow result in the same request.** Synchronous Express workflow with `StartSyncExecution`.

## Compared with

| Need                                     | Step Functions                | SQS and Lambda                      | EventBridge                           |
| ---------------------------------------- | ----------------------------- | ----------------------------------- | ------------------------------------- |
| Coordination style                       | Orchestration, central state  | Queue-based decoupling              | Choreography, routing by event        |
| Tracks the state of a multi-step process | Yes                           | No, the application must            | No                                    |
| Retries and error branches               | Declarative per state         | Redrive and DLQ                     | Retry policy and DLQ per target       |
| Long waits                               | Up to 1 year                  | Up to 14 days retention             | Not applicable                        |
| Coupling                                 | The workflow knows every step | Producer does not know the consumer | Publisher does not know the consumers |

See [architecture patterns](../concepts/architecture-patterns.md) for orchestration vs choreography.

## References

- [Choosing workflow type in Step Functions](https://docs.aws.amazon.com/step-functions/latest/dg/choosing-workflow-type.html)
- [Step Functions service quotas](https://docs.aws.amazon.com/step-functions/latest/dg/service-quotas.html)
- [Handling errors in Step Functions workflows](https://docs.aws.amazon.com/step-functions/latest/dg/concepts-error-handling.html)
- [Discover service integration patterns in Step Functions](https://docs.aws.amazon.com/step-functions/latest/dg/connect-to-resource.html)
- [Map workflow state](https://docs.aws.amazon.com/step-functions/latest/dg/state-map.html)
- [Transforming data with JSONata in Step Functions](https://docs.aws.amazon.com/step-functions/latest/dg/transforming-data.html)
- [Passing data between states with variables](https://docs.aws.amazon.com/step-functions/latest/dg/workflow-variables.html)
- [Learn about activities in Step Functions](https://docs.aws.amazon.com/step-functions/latest/dg/concepts-activities.html)
- [Restarting state machine executions with redrive](https://docs.aws.amazon.com/step-functions/latest/dg/redrive-executions.html)
- [GetActivityTask API reference](https://docs.aws.amazon.com/step-functions/latest/apireference/API_GetActivityTask.html)
