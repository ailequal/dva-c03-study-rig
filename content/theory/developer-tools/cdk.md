---
title: AWS Cloud Development Kit (AWS CDK)
category: developer-tools
subjects: [AWS CDK]
outline: ["3.2.1", "3.3.3"]
priority: medium
last_verified: 2026-12-24
---

# AWS Cloud Development Kit (AWS CDK)

The AWS CDK defines infrastructure in a general-purpose programming language and synthesizes it into CloudFormation templates. The exam asks what the CDK is for, how its construct levels differ, which CLI command does what, why bootstrapping is needed, and how to test CDK code with the assertions module.

## Core concepts

- **App.** The root of a CDK program. It contains one or more stacks.
- **Stack.** The unit of deployment. One CDK stack becomes one CloudFormation stack.
- **Construct.** A reusable building block that represents one or more AWS resources. Apps and stacks are constructs too.
- **Construct tree.** The hierarchy of constructs. Each construct has a scope (its parent) and an ID. CloudFormation logical IDs are derived from the path in this tree.
- **Synthesis.** Running the app to produce a cloud assembly (templates and assets) in `cdk.out`.
- **Environment.** The target AWS account and Region of a stack.
- **Asset.** A local file, directory, or Docker image that the CDK uploads to S3 or ECR during deployment, for example Lambda code.
- **Bootstrapping.** A one-time setup per environment that creates the resources the CDK needs to deploy.

## Features and configuration

### Construct levels

| Level | Also called        | What it is                                                                           | Example                                             |
| ----- | ------------------ | ------------------------------------------------------------------------------------ | --------------------------------------------------- |
| L1    | CFN resources      | One-to-one mapping to a CloudFormation resource. Name starts with `Cfn`. No defaults | `s3.CfnBucket`                                      |
| L2    | Curated constructs | One resource with sensible defaults, helper methods, and `grant` methods             | `s3.Bucket`                                         |
| L3    | Patterns           | Several resources wired together for a common task                                   | `ecsPatterns.ApplicationLoadBalancedFargateService` |

L1 constructs are generated from the CloudFormation resource specification, so every CloudFormation resource has one. L2 methods such as `bucket.grantRead(fn)` generate the least-privilege IAM statements for you.

```typescript
import { App, Stack, StackProps, RemovalPolicy, Duration } from "aws-cdk-lib";
import { Construct } from "constructs";
import * as lambda from "aws-cdk-lib/aws-lambda";
import * as dynamodb from "aws-cdk-lib/aws-dynamodb";

export class OrdersStack extends Stack {
  constructor(scope: Construct, id: string, props?: StackProps) {
    super(scope, id, props);

    const table = new dynamodb.Table(this, "Orders", {
      partitionKey: { name: "orderId", type: dynamodb.AttributeType.STRING },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      removalPolicy: RemovalPolicy.DESTROY,
    });

    const fn = new lambda.Function(this, "CreateOrder", {
      runtime: lambda.Runtime.PYTHON_3_13,
      handler: "app.handler",
      code: lambda.Code.fromAsset("src/create_order"),
      timeout: Duration.seconds(10),
      environment: { TABLE_NAME: table.tableName },
    });

    table.grantReadWriteData(fn);
  }
}

const app = new App();
new OrdersStack(app, "OrdersDev", {
  env: { account: "111122223333", region: "eu-west-1" },
});
```

### Supported languages

TypeScript, JavaScript, Python, Java, C#, and Go. The CDK is written in TypeScript and exposed to the other languages through JSII. The CDK CLI needs Node.js whatever language the app uses. CDK v2 ships one library package, `aws-cdk-lib`, plus `constructs`. CDK v1 reached end of life on 2023-06-01.

### Workflow commands

| Command                              | What it does                                                        |
| ------------------------------------ | ------------------------------------------------------------------- |
| `cdk init app --language typescript` | Creates a new project from a template                               |
| `cdk bootstrap aws://ACCOUNT/REGION` | Deploys the bootstrap stack (`CDKToolkit`) to an environment        |
| `cdk synth`                          | Runs the app and writes the CloudFormation template to `cdk.out`    |
| `cdk diff`                           | Compares the synthesized template with the deployed stack           |
| `cdk deploy`                         | Synthesizes, publishes assets, and deploys through CloudFormation   |
| `cdk destroy`                        | Deletes the stack                                                   |
| `cdk list` (`cdk ls`)                | Lists the stacks in the app                                         |
| `cdk watch`                          | Watches files and redeploys on change                               |
| `cdk import`                         | Brings existing resources under a CDK stack                         |
| `cdk migrate`                        | Generates a CDK app from existing resources, a stack, or a template |
| `cdk drift`                          | Detects drift on deployed CDK stacks                                |
| `cdk context`                        | Shows and clears cached context values                              |
| `cdk doctor`                         | Prints environment information for troubleshooting                  |

- `cdk deploy` asks for confirmation when a change broadens IAM permissions or security group rules. `--require-approval never` disables the prompt in pipelines. Other values are `any-change` and `broadening`.
- `cdk deploy --hotswap` updates supported resources (for example Lambda code) directly through service APIs and skips CloudFormation. It causes drift on purpose and is for development only. `--hotswap-fallback` falls back to a full CloudFormation deployment when a change cannot be hotswapped.
- `cdk deploy --express` uses CloudFormation express mode: the stack reports complete without waiting for resources to stabilize, and rollback is off unless you add `--rollback`. It is for development only, and unlike hotswap it keeps the stack in line with the template.
- A failed deployment rolls back like any CloudFormation stack. `--no-rollback` keeps the failed state for debugging, and `cdk rollback` rolls it back later.

### Bootstrapping and assets

`cdk bootstrap` deploys a CloudFormation stack named `CDKToolkit` that contains:

- An S3 bucket for file assets and large templates.
- An ECR repository for Docker image assets.
- IAM roles for publishing assets, deploying, and looking up context, plus the CloudFormation execution role.
- An SSM parameter that stores the bootstrap version.

Rules a question can use:

- Bootstrap once per environment, meaning each account and Region pair you deploy to.
- Without it, deployment fails with a message that the SSM parameter `/cdk-bootstrap/hnb659fds/version` was not found and asks whether the environment has been bootstrapped.
- For cross-account deployment, bootstrap the target account with `--trust <deploying-account-id>` and set `--cloudformation-execution-policies`.
- Assets are declared in code, for example `lambda.Code.fromAsset("src/")` or `ecs.ContainerImage.fromAsset("./image")`. `cdk deploy` uploads them to the bootstrap bucket or repository and puts their location in the template.

### Environments

Set `env: { account, region }` on a stack to bind it to an environment. Without `env`, the stack is environment-agnostic and deploys to the account and Region of the current CLI profile. Lookups such as `Vpc.fromLookup` need an explicit environment. `CDK_DEFAULT_ACCOUNT` and `CDK_DEFAULT_REGION` expose the CLI's current account and Region to the app.

### Context

Context values are key-value pairs available to the app during synthesis.

- Sources: `--context key=value` (`-c`) on the command line, `cdk.context.json`, the `context` key in `cdk.json`, and the `context` key in `~/.cdk.json`.
- Read with `this.node.tryGetContext("key")`.
- The CDK caches lookup results (Availability Zones, AMI IDs, VPC details, hosted zones) in `cdk.context.json` so that later synths give the same template. Commit `cdk.json` and `cdk.context.json` to source control.
- Feature flags are context values too.
- `cdk context --reset <key>` or `--clear` forces a fresh lookup.

A common pattern is `cdk deploy -c stage=prod` with the app reading `stage` to choose stack names and sizes.

### Aspects (pointer)

An aspect applies an operation to every construct in a scope, using the visitor pattern: `Aspects.of(scope).add(new MyAspect())`. Typical uses are tagging everything (`Tags.of(app).add("team", "orders")` is built on aspects) and compliance checks, for example failing synthesis when a bucket is not encrypted.

### Removal policy

Stateful L2 constructs such as S3 buckets and DynamoDB tables default to `RemovalPolicy.RETAIN`, which maps to `DeletionPolicy: Retain` in the template. `cdk destroy` then leaves them behind as orphaned resources. Set `RemovalPolicy.DESTROY` for throwaway environments. A bucket also needs `autoDeleteObjects: true`, because CloudFormation cannot delete a non-empty bucket.

### Escape hatches

When an L2 construct does not expose a property, reach the underlying L1 resource: `const cfn = bucket.node.defaultChild as s3.CfnBucket`, then set the property or call `addPropertyOverride`. `CfnInclude` imports an existing CloudFormation template into a CDK app.

### Testing with the assertions module

CDK tests run locally against the synthesized template. Nothing is deployed, and no AWS credentials are needed. Use the `aws-cdk-lib/assertions` module with a normal test framework (Jest, pytest, JUnit).

```typescript
import { App } from "aws-cdk-lib";
import { Template, Match } from "aws-cdk-lib/assertions";
import { OrdersStack } from "../lib/orders-stack";

const template = Template.fromStack(new OrdersStack(new App(), "Test"));

test("function has the expected runtime and table variable", () => {
  template.hasResourceProperties("AWS::Lambda::Function", {
    Runtime: "python3.13",
    Environment: { Variables: { TABLE_NAME: Match.anyValue() } },
  });
  template.resourceCountIs("AWS::DynamoDB::Table", 1);
});

test("matches the stored snapshot", () => {
  expect(template.toJSON()).toMatchSnapshot();
});
```

| Test type               | What it checks                                    | Use for                                                             |
| ----------------------- | ------------------------------------------------- | ------------------------------------------------------------------- |
| Fine-grained assertions | Specific resources and properties in the template | Regression checks and test-driven development. The most common type |
| Snapshot tests          | The whole template against a stored baseline      | Refactoring safely. Fails on any change, including CDK upgrades     |

- `Template.fromStack(stack)` synthesizes the stack for testing.
- `hasResourceProperties(type, props)` does a partial match by default. `hasResource` also matches attributes such as `DeletionPolicy`. `resourceCountIs`, `hasOutput`, and `findResources` cover the rest.
- Matchers: `Match.objectLike`, `Match.objectEquals`, `Match.arrayWith`, `Match.anyValue`, `Match.absent`, `Match.stringLikeRegexp`. `Capture` extracts a value for later assertions.
- Update a snapshot on an intended change with the framework's update flag (`jest --updateSnapshot`).
- These tests validate the template, not the behavior of deployed resources. Test Lambda handler code with ordinary unit tests, and deployed behavior with integration tests.

### Local testing with the SAM CLI

The SAM CLI can run Lambda functions and APIs defined in a CDK app. Synthesize first, then point `sam` at the template in `cdk.out`.

```bash
cdk synth --no-staging
sam local invoke CreateOrder --no-event -t ./cdk.out/OrdersDev.template.json
sam local start-api -t ./cdk.out/OrdersDev.template.json
sam local start-lambda -t ./cdk.out/OrdersDev.template.json
```

Identify the function by its construct ID. Add the stack name as a prefix when nested stacks reuse an ID. See [SAM](sam.md).

### CDK Pipelines (pointer)

The `aws-cdk-lib/pipelines` module defines a CodePipeline pipeline in CDK code. Its `CodePipeline` construct takes a `ShellStep` that runs `cdk synth`, then `addStage()` deploys application stages to one or more environments, with optional `ManualApprovalStep` gates. The pipeline is self-mutating: it updates its own definition when you commit a change to it. See [CodePipeline](codepipeline.md).

## Integrations and patterns

- **CloudFormation.** Every deployment is a CloudFormation stack. Change sets, rollback, drift, stack events, and quotas all apply. See [CloudFormation](cloudformation.md).
- **Multiple environments.** Instantiate the same stack class several times with different `env` and props, or wrap stacks in a `Stage`.
- **Cross-stack references.** Passing a construct from one stack to another makes the CDK generate the `Export` and `Fn::ImportValue` pair automatically (a strong reference, the default). A weak reference uses `Fn::GetStackOutput` instead, needs no export, and also works across accounts and Regions.
- **Lambda.** `lambda.Function` with `Code.fromAsset`, or language-specific constructs that bundle dependencies. See [Lambda](../compute/lambda.md).
- **Amplify Gen 2.** Amplify backends are CDK apps underneath. See [Amplify](amplify.md).

## Security

- The CDK CLI assumes the bootstrap roles to publish assets and deploy. CloudFormation then uses the bootstrap execution role, which has `AdministratorAccess` by default. Restrict it with `--cloudformation-execution-policies`.
- `grant` methods produce scoped IAM policies. Prefer them over hand-written wildcard statements.
- `cdk diff` and the deploy approval prompt show IAM and security group changes before they apply.
- Never hardcode secrets in CDK code. They end up in the template. Reference Secrets Manager or Parameter Store. See [Secrets Manager and Parameter Store](../security/secrets-manager-parameter-store.md).

## Monitoring and troubleshooting

| Symptom                                                    | Cause                                         | Fix                                            |
| ---------------------------------------------------------- | --------------------------------------------- | ---------------------------------------------- |
| `SSM parameter /cdk-bootstrap/hnb659fds/version not found` | Environment not bootstrapped                  | `cdk bootstrap aws://ACCOUNT/REGION`           |
| Cross-account deploy cannot assume role                    | Target account bootstrapped without `--trust` | Bootstrap again with `--trust`                 |
| `Cloud assembly schema version mismatch`                   | CDK CLI older than the construct library      | Upgrade the CLI                                |
| Deployment fails and rolls back                            | A CloudFormation resource failed              | Read the stack events in CloudFormation        |
| Stack stops matching the code after quick iterations       | `--hotswap` introduced drift                  | Run a full `cdk deploy --revert-drift`         |
| Bucket or table survives `cdk destroy`                     | Default `RemovalPolicy.RETAIN`                | Set `RemovalPolicy.DESTROY` or delete manually |
| Different template on a colleague's machine                | `cdk.context.json` not committed              | Commit it                                      |
| Snapshot test fails after a library upgrade                | Synthesized template changed                  | Review the diff, then update the snapshot      |

## DVA-C03 notes

- AWS CDK is in scope for both versions. DVA-C03 skill 3.2.1 names CDK next to SAM and CloudFormation for developing and validating tests, so the assertions module and `sam local` on CDK apps matter more than in DVA-C02.
- The comparison table of the exam guide lists "IaC templates (CDK, AWS SAM, AWS CloudFormation)" under Task 3.3 in both versions, now skill 3.3.3.
- Current-state changes that older material misses: CDK v1 is past end of life, the CDK CLI is versioned separately from `aws-cdk-lib`, and newer CLI commands exist (`cdk migrate`, `cdk drift`, `cdk refactor`).

## Facts and numbers

| Item                        | Value                              | Notes                                                         |
| --------------------------- | ---------------------------------- | ------------------------------------------------------------- |
| Resources per stack         | 500                                | CloudFormation quota. Split into more stacks or nested stacks |
| Bootstrap stack name        | `CDKToolkit`                       | Default                                                       |
| Bootstrap version parameter | `/cdk-bootstrap/hnb659fds/version` | `hnb659fds` is the default qualifier                          |
| Cloud assembly directory    | `cdk.out`                          | Default                                                       |
| Supported languages         | 6                                  | TypeScript, JavaScript, Python, Java, C#, Go                  |
| CDK v1 end of life          | 2023-06-01                         | Use v2                                                        |

## Exam traps and tips

- **Define infrastructure in Python or TypeScript with loops and reusable components.** CDK. SAM and CloudFormation are declarative YAML or JSON.
- **First `cdk deploy` to a new account or Region fails.** Run `cdk bootstrap` for that environment.
- **See the CloudFormation template the code will produce.** `cdk synth`. See what will change against the deployed stack: `cdk diff`.
- **Verify that a stack contains an encrypted bucket without deploying.** A fine-grained assertion with `Template.fromStack` and `hasResourceProperties`.
- **Detect any unintended template change during a refactor.** A snapshot test.
- **Run a Lambda function from a CDK app locally.** `cdk synth`, then `sam local invoke -t cdk.out/<Stack>.template.json`.
- **Need a property the L2 construct does not expose.** Use the L1 `Cfn*` construct or an escape hatch. Do not abandon CDK for raw templates.
- **Highest-level construct that creates a load-balanced Fargate service in a few lines.** An L3 pattern.
- **Pass a value such as the stage name at deploy time.** Context with `-c stage=prod`, read by `tryGetContext`.

## Compared with

| Aspect                      | CloudFormation                            | SAM                            | CDK                                     |
| --------------------------- | ----------------------------------------- | ------------------------------ | --------------------------------------- |
| Format                      | YAML or JSON                              | YAML or JSON plus `Transform`  | Programming language                    |
| Abstraction                 | None, every resource explicit             | Serverless shorthand resources | L1, L2, L3 constructs                   |
| Logic                       | Conditions, mappings, intrinsic functions | Same as CloudFormation         | Full language: loops, classes, packages |
| Deploy tool                 | `aws cloudformation deploy`               | `sam deploy`                   | `cdk deploy`                            |
| Local run of Lambda         | No                                        | `sam local`                    | Through `sam local` on `cdk.out`        |
| Template tests              | Linting (`cfn-lint`), change sets         | `sam validate --lint`          | `assertions` module, snapshot tests     |
| Prerequisite in the account | None                                      | Artifact bucket                | Bootstrap stack                         |
| Result                      | Stack                                     | Stack                          | Stack                                   |

## References

- [What is the AWS CDK](https://docs.aws.amazon.com/cdk/v2/guide/home.html)
- [AWS CDK constructs (L1, L2, L3)](https://docs.aws.amazon.com/cdk/v2/guide/constructs.html)
- [Supported programming languages for the AWS CDK](https://docs.aws.amazon.com/cdk/v2/guide/languages.html)
- [AWS CDK CLI command reference](https://docs.aws.amazon.com/cdk/v2/guide/ref-cli-cmd.html)
- [cdk deploy command reference](https://docs.aws.amazon.com/cdk/v2/guide/ref-cli-cmd-deploy.html)
- [AWS CDK bootstrapping](https://docs.aws.amazon.com/cdk/v2/guide/bootstrapping.html)
- [Bootstrap your environment for use with the AWS CDK](https://docs.aws.amazon.com/cdk/v2/guide/bootstrapping-env.html)
- [Assets and the AWS CDK](https://docs.aws.amazon.com/cdk/v2/guide/assets.html)
- [Environments for the AWS CDK](https://docs.aws.amazon.com/cdk/v2/guide/environments.html)
- [Context values and the AWS CDK](https://docs.aws.amazon.com/cdk/v2/guide/context.html)
- [Aspects and the AWS CDK](https://docs.aws.amazon.com/cdk/v2/guide/aspects.html)
- [Resources and the AWS CDK (removal policies)](https://docs.aws.amazon.com/cdk/v2/guide/resources.html)
- [Deploy AWS CloudFormation stacks faster with express mode](https://docs.aws.amazon.com/AWSCloudFormation/latest/UserGuide/cloudformation-express-mode.html)
- [Testing AWS CDK applications](https://docs.aws.amazon.com/cdk/v2/guide/testing.html)
- [Locally test and build AWS CDK applications with the AWS SAM CLI](https://docs.aws.amazon.com/cdk/v2/guide/testing-locally.html)
- [Continuous integration and delivery using CDK Pipelines](https://docs.aws.amazon.com/cdk/v2/guide/cdk-pipeline.html)
- [AWS CDK versioning and stability](https://docs.aws.amazon.com/cdk/v2/guide/versioning.html)
- [Migrating from AWS CDK v1 to v2](https://docs.aws.amazon.com/cdk/v2/guide/migrating-v2.html)
