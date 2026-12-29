---
title: AWS Serverless Application Model (AWS SAM)
category: developer-tools
subjects: [AWS SAM, AWS Serverless Application Repository]
outline: ["3.2.1", "3.2.3", "3.2.4", "3.3.3", "3.3.6", "3.3.7"]
priority: high
last_verified: 2026-12-24
---

# AWS Serverless Application Model (AWS SAM)

AWS SAM is a shorthand template syntax plus a CLI for building, testing, and deploying serverless applications. A SAM template is a CloudFormation template with one `Transform` line and a few extra resource types that expand into full CloudFormation resources. The exam tests the template structure, the SAM CLI commands, local testing, and gradual Lambda deployments through CodeDeploy.

## Core concepts

- **SAM template.** A CloudFormation template that declares `Transform: AWS::Serverless-2016-10-31`. It can mix `AWS::Serverless::*` resources with any normal CloudFormation resource.
- **Transform.** A macro hosted by CloudFormation. At deploy time it rewrites each `AWS::Serverless::*` resource into the underlying resources (function, role, API, permissions, event source mappings).
- **SAM CLI.** The `sam` command. It builds code, emulates Lambda and API Gateway locally in Docker, and deploys through CloudFormation change sets.
- **Generated resources.** Resources the transform creates for you, for example an IAM role named `<FunctionLogicalId>Role` or an implicit REST API named `ServerlessRestApi`.
- **Policy template.** A named, parameterized IAM policy that scopes a function's permissions to one resource, for example `DynamoDBCrudPolicy`.
- **AWS SAM Accelerate.** The `sam sync` workflow that pushes local changes to a development stack in seconds.
- **AWS Serverless Application Repository (SAR).** A managed repository of packaged SAM applications that you can deploy or nest.

## Features and configuration

### Template anatomy

Only `Transform` and `Resources` are required. `Globals` exists only in SAM. Every other section is the same as in [CloudFormation](cloudformation.md).

```yaml
AWSTemplateFormatVersion: "2010-09-09"
Transform: AWS::Serverless-2016-10-31
Description: Orders API

Parameters:
  Stage:
    Type: String
    Default: dev

Globals:
  Function:
    Runtime: python3.13
    Timeout: 10
    MemorySize: 256
    Tracing: Active
    Environment:
      Variables:
        TABLE_NAME: !Ref OrdersTable

Resources:
  OrdersApi:
    Type: AWS::Serverless::Api
    Properties:
      StageName: !Ref Stage

  CreateOrderFunction:
    Type: AWS::Serverless::Function
    Properties:
      CodeUri: src/create_order/
      Handler: app.handler
      AutoPublishAlias: live
      DeploymentPreference:
        Type: Canary10Percent5Minutes
        Alarms:
          - !Ref CreateOrderErrorsAlarm
        Hooks:
          PreTraffic: !Ref PreTrafficHookFunction
      Policies:
        - DynamoDBCrudPolicy:
            TableName: !Ref OrdersTable
        - SQSSendMessagePolicy:
            QueueName: !GetAtt OrdersQueue.QueueName
      Events:
        PostOrder:
          Type: Api
          Properties:
            RestApiId: !Ref OrdersApi
            Path: /orders
            Method: post

  ProcessOrderFunction:
    Type: AWS::Serverless::Function
    Properties:
      CodeUri: src/process_order/
      Handler: app.handler
      Policies:
        - DynamoDBCrudPolicy:
            TableName: !Ref OrdersTable
      Events:
        FromQueue:
          Type: SQS
          Properties:
            Queue: !GetAtt OrdersQueue.Arn
            BatchSize: 10

  PreTrafficHookFunction:
    Type: AWS::Serverless::Function
    Properties:
      FunctionName: CodeDeployHook_createOrderPreTraffic
      CodeUri: src/hooks/
      Handler: pre_traffic.handler
      Policies:
        - Version: "2012-10-17"
          Statement:
            - Effect: Allow
              Action: codedeploy:PutLifecycleEventHookExecutionStatus
              Resource: "*"
        - LambdaInvokePolicy:
            FunctionName: !Ref CreateOrderFunction

  OrdersTable:
    Type: AWS::Serverless::SimpleTable
    Properties:
      PrimaryKey:
        Name: orderId
        Type: String

  OrdersQueue:
    Type: AWS::SQS::Queue

  CreateOrderErrorsAlarm:
    Type: AWS::CloudWatch::Alarm
    Properties:
      Namespace: AWS/Lambda
      MetricName: Errors
      Dimensions:
        - Name: FunctionName
          Value: !Ref CreateOrderFunction
        - Name: Resource
          Value: !Sub "${CreateOrderFunction}:live"
      Statistic: Sum
      Period: 60
      EvaluationPeriods: 1
      Threshold: 0
      ComparisonOperator: GreaterThanThreshold

Outputs:
  ApiUrl:
    Value: !Sub "https://${OrdersApi}.execute-api.${AWS::Region}.amazonaws.com/${Stage}/orders"
```

### Resource types

| SAM resource                    | Expands to                                                          | Notes                                                      |
| ------------------------------- | ------------------------------------------------------------------- | ---------------------------------------------------------- |
| `AWS::Serverless::Function`     | Lambda function, execution role, event source mappings, permissions | The main resource                                          |
| `AWS::Serverless::Api`          | API Gateway REST API, deployment, stage                             | Supports OpenAPI, authorizers, CORS, usage plans           |
| `AWS::Serverless::HttpApi`      | API Gateway HTTP API                                                | Default stage is `$default`                                |
| `AWS::Serverless::SimpleTable`  | DynamoDB table                                                      | Single-attribute primary key only                          |
| `AWS::Serverless::LayerVersion` | Lambda layer version                                                | `ContentUri`, `CompatibleRuntimes`, `RetentionPolicy`      |
| `AWS::Serverless::StateMachine` | Step Functions state machine and role                               | `DefinitionUri` or `Definition`, `DefinitionSubstitutions` |
| `AWS::Serverless::Application`  | Nested CloudFormation stack                                         | From SAR or an S3 template                                 |
| `AWS::Serverless::Connector`    | IAM permissions between two resources                               | Declares "source may read or write destination"            |
| `AWS::Serverless::GraphQLApi`   | AppSync GraphQL API                                                 | Outside the DVA-C03 service list                           |

The current specification also lists `AWS::Serverless::WebSocketApi`, `AWS::Serverless::CapacityProvider`, `AWS::Serverless::WebFunction`, `AWS::Serverless::MicrovmImage`, and `AWS::Serverless::NetworkConnector`. These are newer than the exam's core scope.

Details that questions use:

- **Function.** `CodeUri` is a local path or S3 URI. `PackageType: Image` uses a container image instead. If you set `Role`, SAM ignores `Policies`. If you set neither, SAM creates a role with basic execution permissions.
- **Implicit API.** A function with an `Api` event and no `RestApiId` gets an implicit REST API with logical ID `ServerlessRestApi` and stage `Prod`. An `HttpApi` event without `ApiId` creates `ServerlessHttpApi`.
- **SimpleTable.** Default primary key is `id` of type `String`. Billing mode is `PAY_PER_REQUEST` unless you set `ProvisionedThroughput`. For a sort key, indexes, or streams, use `AWS::DynamoDB::Table`.
- **Application.** `Location` is either an S3 template URL or an object with `ApplicationId` (SAR ARN) and `SemanticVersion`.

### Globals

`Globals` holds properties shared by all resources of one type. Supported types include `Function`, `Api`, `HttpApi`, `SimpleTable`, and `StateMachine`. `LayerVersion` and `Application` are not supported.

Override rules when a resource sets the same property:

- Primitive values (string, number, Boolean): the resource value replaces the global value.
- Maps (for example `Environment.Variables`): entries are merged, and the resource wins on duplicate keys.
- Lists (for example `Layers`): the global list is prepended to the resource list.
- A resource cannot remove a property that `Globals` sets.

### Event sources

The `Events` property of a function creates the trigger and the permission in one step. Valid `Type` values: `Api`, `HttpApi`, `S3`, `SNS`, `SQS`, `Kinesis`, `DynamoDB`, `Schedule`, `ScheduleV2`, `EventBridgeRule`, `CloudWatchEvent`, `CloudWatchLogs`, `Cognito`, `IoTRule`, `AlexaSkill`, `MSK`, `MQ`, `SelfManagedKafka`, and `DocumentDB`.

```yaml
Events:
  Upload:
    Type: S3
    Properties:
      Bucket: !Ref UploadsBucket
      Events: s3:ObjectCreated:*
  Nightly:
    Type: Schedule
    Properties:
      Schedule: cron(0 2 * * ? *)
  TableStream:
    Type: DynamoDB
    Properties:
      Stream: !GetAtt OrdersStreamTable.StreamArn
      StartingPosition: LATEST
      BatchSize: 100
```

- An `S3` event requires the bucket to be declared in the same template.
- Poll-based sources (`SQS`, `Kinesis`, `DynamoDB`, `MSK`) create an event source mapping. The function role needs read permission on the source, which SAM adds automatically for these event types.

### Policy templates

`Policies` accepts three forms, and you can mix them in one list: AWS managed policy names, inline policy documents, and SAM policy templates.

```yaml
Policies:
  - AWSLambdaVPCAccessExecutionRole # managed policy name
  - S3ReadPolicy: # policy template with a parameter
      BucketName: !Ref UploadsBucket
  - CloudWatchPutMetricPolicy: {} # policy template without parameters
  - Statement: # inline statement
      - Effect: Allow
        Action: ssm:GetParameter
        Resource: !Sub "arn:aws:ssm:${AWS::Region}:${AWS::AccountId}:parameter/app/*"
```

Common templates and their parameter:

| Policy template                                                   | Parameter                 |
| ----------------------------------------------------------------- | ------------------------- |
| `DynamoDBCrudPolicy`, `DynamoDBReadPolicy`, `DynamoDBWritePolicy` | `TableName`               |
| `DynamoDBStreamReadPolicy`                                        | `TableName`, `StreamName` |
| `S3ReadPolicy`, `S3WritePolicy`, `S3CrudPolicy`                   | `BucketName`              |
| `SQSPollerPolicy`, `SQSSendMessagePolicy`                         | `QueueName`               |
| `SNSPublishMessagePolicy`                                         | `TopicName`               |
| `LambdaInvokePolicy`                                              | `FunctionName`            |
| `StepFunctionsExecutionPolicy`                                    | `StateMachineName`        |
| `KinesisStreamReadPolicy`                                         | `StreamName`              |
| `KMSDecryptPolicy`, `KMSEncryptPolicy`                            | `KeyId`                   |
| `AWSSecretsManagerGetSecretValuePolicy`                           | `SecretArn`               |
| `SSMParameterReadPolicy`                                          | `ParameterName`           |
| `EventBridgePutEventsPolicy`                                      | `EventBusName`            |

A template with no parameters still needs an empty object (`{}`).

### SAM CLI commands

| Command                         | What it does                                                                                                               |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `sam init`                      | Creates a project from a starter template (runtime, package type, sample app)                                              |
| `sam build`                     | Resolves dependencies and copies artifacts to `.aws-sam/build`. `--use-container` builds inside a Lambda-like Docker image |
| `sam validate`                  | Checks that the template is valid. `--lint` runs `cfn-lint`                                                                |
| `sam local invoke`              | Runs one function once in a local container                                                                                |
| `sam local start-api`           | Serves the template's API locally on `http://127.0.0.1:3000`                                                               |
| `sam local start-lambda`        | Emulates the Lambda invoke endpoint on `http://127.0.0.1:3001`                                                             |
| `sam local generate-event`      | Prints a sample event payload for a service                                                                                |
| `sam package`                   | Uploads artifacts to S3 or ECR and writes a packaged template                                                              |
| `sam deploy`                    | Packages if needed, then deploys through a CloudFormation change set                                                       |
| `sam sync`                      | Syncs local changes to a development stack, with `--watch` and `--code`                                                    |
| `sam logs`                      | Fetches CloudWatch Logs for a function or stack. `--tail`, `--filter`, `--include-traces`                                  |
| `sam remote invoke`             | Invokes a deployed function or other resource in the cloud                                                                 |
| `sam remote test-event`         | Manages shareable test events stored in the cloud                                                                          |
| `sam list`                      | Lists stack resources, endpoints, and outputs                                                                              |
| `sam traces`                    | Fetches X-Ray traces                                                                                                       |
| `sam pipeline init --bootstrap` | Generates a CI/CD pipeline configuration and its IAM resources                                                             |
| `sam publish`                   | Publishes a packaged application to SAR                                                                                    |
| `sam delete`                    | Deletes the stack and the artifacts SAM uploaded to S3 and ECR                                                             |

The reference also lists `sam local execution`, `sam local callback`, `sam remote execution`, and `sam remote callback`, which inspect and drive Lambda durable function executions. They are newer than the exam's core scope.

The normal sequence is `sam init`, `sam build`, `sam local invoke` or `sam local start-api`, `sam deploy --guided`, then `sam deploy` for later releases.

**`sam deploy --guided`** prompts for stack name, Region, whether to confirm changes before deploy, whether to allow IAM role creation, whether to disable rollback, and whether to save the answers. It saves them to `samconfig.toml`, so later runs need only `sam deploy`. Other options that appear in questions:

- `--resolve-s3` lets SAM create and use a managed artifact bucket. `--s3-bucket` names your own.
- `--capabilities CAPABILITY_IAM` (or `CAPABILITY_NAMED_IAM`, `CAPABILITY_AUTO_EXPAND`).
- `--parameter-overrides Stage=prod` passes template parameters.
- `--no-confirm-changeset` and `--no-fail-on-empty-changeset` suit CI pipelines.
- `--config-env prod` selects an environment from `samconfig.toml`.
- `--express` (also on `sam sync`) deploys in CloudFormation express mode: the stack reports complete without waiting for resources to stabilize, and CloudFormation disables rollback by default in that mode (the `--disable-rollback` flag controls it). On `sam deploy` it is off by default. On `sam sync` it applies to the infrastructure sync path and AWS documents it as the default from September 1, 2026 (`--no-express` turns it off). Use it for development stacks only.

**`sam package` versus `sam deploy`.** `sam package` does the same job as `aws cloudformation package`, and `sam deploy` does the same job as `aws cloudformation deploy`. Current `sam deploy` packages implicitly, so a separate `sam package` is needed only when another tool deploys the packaged template.

### `samconfig.toml`

The project-level configuration file sits next to `template.yaml`. The default format is TOML, and YAML is also supported. Tables follow `[environment.command.parameters]`.

```toml
version = 0.1

[default.global.parameters]
stack_name = "orders-dev"

[default.build.parameters]
cached = true
parallel = true

[default.deploy.parameters]
capabilities = "CAPABILITY_IAM"
confirm_changeset = true
resolve_s3 = true
parameter_overrides = "Stage=dev"

[prod.deploy.parameters]
stack_name = "orders-prod"
confirm_changeset = true
parameter_overrides = "Stage=prod"
```

Command line options override the file. Use `--config-file` for a different file and `--config-env` for a different environment. One template plus one `samconfig.toml` environment per stage is the standard way to deploy the same application to dev, test, and prod stacks.

### Local testing

`sam local` needs Docker. It runs the function in a container image that mimics the Lambda runtime.

```bash
sam local generate-event s3 put --bucket amzn-s3-demo-bucket --key photo.jpg > events/s3.json
sam local invoke ProcessOrderFunction --event events/sqs.json --env-vars env.json
sam local start-api --port 3000
sam local start-lambda
```

```json
{
  "Parameters": { "STAGE": "local" },
  "ProcessOrderFunction": { "TABLE_NAME": "orders-local" }
}
```

- `--event` (`-e`) passes a JSON payload. `--env-vars` overrides environment variables, globally under `Parameters` or per function by logical ID.
- `--debug-port` (`-d`) starts the container in debug mode so an IDE can attach.
- `sam local start-api` picks up code changes for interpreted languages without a restart. After `sam build`, rebuild to refresh.
- `sam local start-lambda` lets an SDK or the AWS CLI call a local function with `--endpoint-url http://127.0.0.1:3001`. Use it for automated integration tests.
- Local functions use your local AWS credentials and call real AWS services unless you override endpoints. IAM permissions of the execution role are not emulated.

### Unit and integration tests

- **Unit tests.** Import the handler and call it with an event object. No AWS, no Docker. `sam init` scaffolds `tests/unit` and an `events/` folder. Build payloads with `sam local generate-event` and mock SDK clients.
- **Local integration tests.** Start `sam local start-lambda` or `sam local start-api`, then call the local endpoint from the test with the SDK or HTTP.
- **Cloud tests.** `sam sync --watch` to a development stack, then `sam remote invoke` with a saved test event, and `sam logs --tail` to read the output.
- **Template validation.** `sam validate --lint` in the build stage of a pipeline.

### Gradual deployments

Two function properties turn on traffic shifting through [CodeDeploy](codedeploy.md).

```yaml
AutoPublishAlias: live
DeploymentPreference:
  Type: Linear10PercentEvery1Minute
  Alarms:
    - !Ref AliasErrorsAlarm
  Hooks:
    PreTraffic: !Ref PreTrafficHookFunction
    PostTraffic: !Ref PostTrafficHookFunction
```

- **`AutoPublishAlias`.** SAM publishes a new Lambda version and points the named alias at it when a deployment changes the code, `Environment`, `MemorySize`, or `SnapStart`. Set `AutoPublishAliasAllProperties: true` to publish on any property change. Callers must invoke the alias. SAM attaches the function's `Events` to the alias.
- A deployment that changes only a stack parameter value does not publish a new version. SAM compares the unresolved template, so the change reaches `$LATEST` only.
- **`DeploymentPreference`.** Requires `AutoPublishAlias`. SAM creates a CodeDeploy application (`ServerlessDeploymentApplication`), a deployment group per function, and a CodeDeploy service role. CodeDeploy then shifts the alias weights.
- **`Type`.** One of the predefined configurations below. A custom CodeDeploy deployment configuration name also works.
- **`Alarms`.** CloudWatch alarms. If one goes to `ALARM` during the deployment, CodeDeploy rolls the alias back to the previous version.
- **`Hooks`.** `PreTraffic` runs before any traffic moves, `PostTraffic` after all traffic moved. Each hook is a Lambda function that must call `codedeploy:PutLifecycleEventHookExecutionStatus` with `Succeeded` or `Failed`. A failed hook rolls back the deployment.
- The default CodeDeploy role may invoke only functions whose names start with `CodeDeployHook_`.
- The first deployment has no previous version, so nothing is shifted. Deploy once with `AutoPublishAlias`, then add `DeploymentPreference`.

| Type                            | Behavior                                                   |
| ------------------------------- | ---------------------------------------------------------- |
| `Canary10Percent5Minutes`       | 10 percent first, the remaining 90 percent after 5 minutes |
| `Canary10Percent10Minutes`      | 10 percent first, the rest after 10 minutes                |
| `Canary10Percent15Minutes`      | 10 percent first, the rest after 15 minutes                |
| `Canary10Percent30Minutes`      | 10 percent first, the rest after 30 minutes                |
| `Linear10PercentEvery1Minute`   | 10 percent more every minute                               |
| `Linear10PercentEvery2Minutes`  | 10 percent more every 2 minutes                            |
| `Linear10PercentEvery3Minutes`  | 10 percent more every 3 minutes                            |
| `Linear10PercentEvery10Minutes` | 10 percent more every 10 minutes                           |
| `AllAtOnce`                     | All traffic at once                                        |

Canary shifts in two steps. Linear shifts in equal steps. See [Deployment strategies](../concepts/deployment-strategies.md).

### SAM Accelerate (`sam sync`)

- `sam sync --watch` deploys the stack, then watches local files. Code-only changes go straight to the service API (for example `UpdateFunctionCode`), which skips CloudFormation. Infrastructure changes still run a CloudFormation deployment.
- `sam sync --code` syncs code only. `--resource-id` limits it to one resource.
- Because it bypasses change sets and can cause drift, use it only on development stacks. Production uses `sam deploy` or a pipeline.

### Serverless Application Repository

- Publish: add a `Metadata` section with `AWS::ServerlessRepo::Application` (name, description, author, `SemanticVersion`, license and readme files), run `sam package`, then `sam publish --template packaged.yaml`.
- Applications are private by default. You can share them with specific accounts or make them public. Public sharing requires a license file and a semantic version.
- Consume: deploy from the SAR console, or nest it with `AWS::Serverless::Application`.

```yaml
Resources:
  SharedAuth:
    Type: AWS::Serverless::Application
    Properties:
      Location:
        ApplicationId: arn:aws:serverlessrepo:us-east-1:123456789012:applications/shared-auth
        SemanticVersion: 1.2.0
      Parameters:
        Stage: !Ref Stage
```

Deploying a template that contains nested applications requires `CAPABILITY_AUTO_EXPAND`.

### Relation to CloudFormation

- SAM is an extension of CloudFormation, not a separate service. All CloudFormation features work in a SAM template: parameters, mappings, conditions, intrinsic functions, outputs, nested stacks.
- Deployment produces a normal CloudFormation stack. You see it, its events, and its change sets in CloudFormation.
- Rollback behavior, capabilities, and drift follow CloudFormation rules.
- Reference a generated resource by its logical ID or its referenceable property, for example `!Ref CreateOrderFunction.Alias` or `!GetAtt CreateOrderFunctionRole.Arn`.

## Integrations and patterns

- **API plus function plus table.** `AWS::Serverless::Function` with an `Api` event and a `DynamoDBCrudPolicy`. See [API Gateway](../networking/api-gateway.md), [Lambda](../compute/lambda.md), and [DynamoDB](../database/dynamodb.md).
- **Queue worker.** A function with an `SQS` event. SAM creates the event source mapping and the polling permissions.
- **Pipelines.** A [CodeBuild](codebuild.md) project runs `sam build` and `sam package`, and [CodePipeline](codepipeline.md) deploys the packaged template with a CloudFormation action. `sam pipeline init` generates this setup.
- **Multiple environments.** One template, one stack per stage, selected by `--config-env` and `--parameter-overrides`.
- **CDK.** The SAM CLI can run functions from a synthesized CDK template. See [CDK](cdk.md).
- **Step Functions.** `AWS::Serverless::StateMachine` with `DefinitionUri` pointing to an Amazon States Language file and `DefinitionSubstitutions` injecting function ARNs. See [Step Functions](../integration/step-functions.md).

## Security

- Prefer policy templates or scoped inline statements over broad managed policies such as `AmazonDynamoDBFullAccess`.
- The deployer needs CloudFormation permissions, access to the artifact bucket, `iam:PassRole` and IAM permissions for generated roles, and permissions on each service in the template.
- `sam deploy` needs `CAPABILITY_IAM` because the transform generates roles.
- API authorization: `Auth` on `Api` (REST) supports Cognito user pool authorizers, Lambda authorizers, IAM, and API keys with usage plans. `Auth` on `HttpApi` supports OAuth 2.0 (JWT) authorizers, which can use a Cognito user pool as the issuer, Lambda authorizers, and IAM (with `EnableIamAuthorizer: true`). HTTP APIs have no API keys or usage plans.
- Keep secrets out of `Environment.Variables` in the template. Reference Secrets Manager or Parameter Store at run time. See [Secrets Manager and Parameter Store](../security/secrets-manager-parameter-store.md).

## Monitoring and troubleshooting

| Symptom                                                           | Cause                                                                         | Fix                                                          |
| ----------------------------------------------------------------- | ----------------------------------------------------------------------------- | ------------------------------------------------------------ |
| Template rejected, `AWS::Serverless::Function` is an unknown type | `Transform` line missing or misspelled                                        | Add `Transform: AWS::Serverless-2016-10-31`                  |
| `Requires capabilities : [CAPABILITY_IAM]`                        | Generated IAM role not acknowledged                                           | Add `--capabilities CAPABILITY_IAM`                          |
| `Requires capabilities : [CAPABILITY_AUTO_EXPAND]`                | Template nests an application                                                 | Add `CAPABILITY_AUTO_EXPAND`                                 |
| `sam local invoke` fails to start                                 | Docker is not running                                                         | Start Docker                                                 |
| Function works locally, `AccessDenied` in AWS                     | Local run used developer credentials. The execution role lacks the permission | Add a policy template or statement                           |
| Deployed code is old                                              | `sam build` was not run before `sam deploy`                                   | Build, then deploy                                           |
| Deployment hangs at traffic shifting, then rolls back             | Hook did not report status, or an alarm fired                                 | Call `PutLifecycleEventHookExecutionStatus`, check the alarm |
| `DeploymentPreference` error at transform time                    | `AutoPublishAlias` missing                                                    | Add `AutoPublishAlias`                                       |
| No traffic shifting on first deploy                               | No previous version exists                                                    | Expected. Shifting starts with the second deployment         |

`sam logs -n CreateOrderFunction --stack-name orders-dev --tail` streams function logs. Stack failures are read in CloudFormation stack events. Deployment failures during traffic shifting are read in the CodeDeploy deployment.

## DVA-C03 notes

- AWS SAM appears by name in the DVA-C03 in-scope service list (Management and Governance). The DVA-C02 list did not name it, although DVA-C02 skills did.
- Unit testing with SAM moved from DVA-C02 Domain 1 (skill 1.1.7) to DVA-C03 Domain 3, skill 3.2.1: develop and validate tests by using SAM, CDK, and CloudFormation.
- DVA-C02 skills 3.2.4 (deploy a SAM template to a different staging environment), 3.3.1 (test events for SAM resources), 3.3.4, and 3.4.3 (IaC templates) map to DVA-C03 skills 3.2.3, 3.2.4, and 3.3.3.
- DVA-C03 skill 3.3.7 names automatic rollback with CloudFormation and CodeDeploy, which is what `DeploymentPreference` alarms and hooks provide.
- Newer than most DVA-C02 material: `sam remote invoke`, `sam remote test-event`, `sam list`, YAML `samconfig`, `.env` files for `--env-vars`, and the newer resource types listed above.

## Facts and numbers

| Item                                     | Value                             | Notes                                               |
| ---------------------------------------- | --------------------------------- | --------------------------------------------------- |
| Transform value                          | `AWS::Serverless-2016-10-31`      | Exact string, required                              |
| Required sections                        | `Transform`, `Resources`          |                                                     |
| `sam local start-api` default address    | `http://127.0.0.1:3000`           |                                                     |
| `sam local start-lambda` default address | `http://127.0.0.1:3001`           |                                                     |
| `samconfig.toml` version key             | `version = 0.1`                   |                                                     |
| Canary first step                        | 10 percent                        | Wait 5, 10, 15, or 30 minutes                       |
| Linear step                              | 10 percent                        | Every 1, 2, 3, or 10 minutes                        |
| `SimpleTable` default key                | `id`, type `String`               | `PAY_PER_REQUEST` by default                        |
| CloudFormation quotas                    | Apply to the transformed template | 500 resources per template, counted after expansion |

## Exam traps and tips

- **Which line makes a template a SAM template.** `Transform: AWS::Serverless-2016-10-31`. `Resources` is still required. `Globals` is optional.
- **Shift 10 percent of traffic to a new Lambda version, then the rest after 10 minutes, with automatic rollback.** `AutoPublishAlias` plus `DeploymentPreference` with `Type: Canary10Percent10Minutes` and `Alarms`. Do not build this by hand with alias weights.
- **Run a validation function before traffic shifts.** `Hooks.PreTraffic`. The hook must report back to CodeDeploy.
- **Test a function locally with a sample S3 event.** `sam local generate-event s3 put` and `sam local invoke -e`.
- **Test the whole API locally.** `sam local start-api`. `sam local start-lambda` is for SDK-driven integration tests.
- **Fast iteration against a real cloud stack during development.** `sam sync --watch`. Not for production.
- **Same settings for all functions.** `Globals`. A resource can override or extend, never remove.
- **Least-privilege access to one table.** `DynamoDBCrudPolicy` with `TableName`. A full-access managed policy is the distractor.
- **Deploy the same template to a staging stack.** `sam deploy --config-env staging` or a different `--stack-name` with `--parameter-overrides`.
- **`sam package` or `sam deploy`.** `package` only uploads and rewrites. `deploy` creates and executes the change set. `sam build` comes before both.
- **Need a sort key or a GSI.** `AWS::DynamoDB::Table`, not `AWS::Serverless::SimpleTable`.
- **Share a serverless application across the organization.** Publish to SAR with `sam publish`, consume with `AWS::Serverless::Application`.
- **Stream logs of a deployed function from the terminal.** `sam logs --tail`.

## Compared with

| Topic                 | SAM                                                   | CloudFormation                                 | CDK                                          |
| --------------------- | ----------------------------------------------------- | ---------------------------------------------- | -------------------------------------------- |
| Authoring             | YAML or JSON with serverless shorthand                | YAML or JSON, every resource spelled out       | TypeScript, Python, Java, C#, Go, JavaScript |
| Scope                 | Serverless first, any CloudFormation resource allowed | Any resource                                   | Any resource                                 |
| Local testing         | `sam local` built in                                  | None built in                                  | Through the SAM CLI on synthesized templates |
| Deploy command        | `sam deploy`                                          | `aws cloudformation deploy`                    | `cdk deploy`                                 |
| Gradual Lambda deploy | `DeploymentPreference`                                | Manual CodeDeploy resources and `UpdatePolicy` | `LambdaDeploymentGroup` construct            |

| Command                  | Runs where   | Use                                       |
| ------------------------ | ------------ | ----------------------------------------- |
| `sam local invoke`       | Local Docker | One invocation with one event             |
| `sam local start-api`    | Local Docker | HTTP requests against the API             |
| `sam local start-lambda` | Local Docker | SDK calls in integration tests            |
| `sam remote invoke`      | AWS          | Test the deployed function                |
| `sam sync`               | AWS          | Push local changes to a development stack |

## References

- [What is AWS SAM](https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/what-is-sam.html)
- [AWS SAM template anatomy](https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/sam-specification-template-anatomy.html)
- [Globals section of the AWS SAM template](https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/sam-specification-template-anatomy-globals.html)
- [AWS SAM resources and properties](https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/sam-specification-resources-and-properties.html)
- [Generated CloudFormation resources for AWS SAM](https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/sam-specification-generated-resources.html)
- [EventSource property of AWS::Serverless::Function](https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/sam-property-function-eventsource.html)
- [AWS::Serverless::SimpleTable](https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/sam-resource-simpletable.html)
- [AWS SAM policy templates](https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/serverless-policy-templates.html)
- [AWS SAM policy template list](https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/serverless-policy-template-list.html)
- [Deploying serverless applications gradually with AWS SAM](https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/automating-updates-to-serverless-apps.html)
- [DeploymentPreference property](https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/sam-property-function-deploymentpreference.html)
- [Safe Lambda deployments (AWS SAM specification on GitHub)](https://github.com/aws/serverless-application-model/blob/develop/docs/safe_lambda_deployments.rst)
- [AWSCodeDeployRoleForLambda managed policy](https://docs.aws.amazon.com/aws-managed-policy/latest/reference/AWSCodeDeployRoleForLambda.html)
- [AWS SAM CLI command reference](https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/serverless-sam-cli-command-reference.html)
- [sam deploy command reference](https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/sam-cli-command-reference-sam-deploy.html)
- [AWS SAM CLI configuration file](https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/serverless-sam-cli-config.html)
- [Introduction to using sam sync](https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/using-sam-cli-sync.html)
- [Test your serverless application with AWS SAM](https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/serverless-test-and-debug.html)
- [Locally invoke Lambda functions with AWS SAM (environment variable files)](https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/serverless-sam-cli-using-invoke.html)
- [Automate local integration tests with AWS SAM](https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/serverless-sam-cli-using-automated-tests.html)
- [Installing Docker to use with the AWS SAM CLI](https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/install-docker.html)
- [Publishing serverless applications using the AWS SAM CLI](https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/serverless-sam-template-publishing-applications.html)
- [AWS::Serverless::Application](https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/sam-resource-application.html)
