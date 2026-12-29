---
title: AWS CloudFormation
category: developer-tools
subjects: [AWS CloudFormation]
outline: ["3.2.1", "3.3.3", "3.3.7", "4.1.4"]
priority: high
last_verified: 2026-12-24
---

# AWS CloudFormation

CloudFormation provisions AWS resources from a declarative template (JSON or YAML) and manages them as one unit called a stack. The exam tests template syntax (sections, intrinsic functions, pseudo parameters), how updates and rollbacks behave, how stacks share values, and how to read stack events to find the cause of a failed deployment. [SAM](sam.md) and [CDK](cdk.md) both compile to CloudFormation, so everything here applies to them.

## Core concepts

- **Template.** A JSON or YAML text file that declares resources and their properties.
- **Stack.** The set of resources created from one template. You create, update, and delete them together.
- **Logical ID and physical ID.** The logical ID is the resource name in the template (`MyBucket`). The physical ID is the real identifier AWS assigns (`mystack-mybucket-1abc2d3e4f`).
- **Change set.** A preview of what an update will add, modify, or replace. Nothing changes until you execute it.
- **Update behavior.** Each property change is one of: update with no interruption, update with some interruption, or replacement (new physical resource, then delete of the old one).
- **Drift.** A difference between the deployed resource and its template definition, caused by changes made outside CloudFormation.
- **Stack set.** One template deployed as stacks into many accounts and Regions from an administrator account.
- **Nested stack.** A stack created by an `AWS::CloudFormation::Stack` resource inside another stack.
- **Transform.** A macro that CloudFormation runs on the template before provisioning, for example `AWS::Serverless-2016-10-31`.

## Features and configuration

### Template anatomy

| Section                    | Required | Purpose                                                                                   |
| -------------------------- | -------- | ----------------------------------------------------------------------------------------- |
| `AWSTemplateFormatVersion` | No       | Template format. Only valid value is `2010-09-09`                                         |
| `Description`              | No       | Free text, up to 1,024 bytes                                                              |
| `Metadata`                 | No       | Extra information, for example `AWS::CloudFormation::Interface`                           |
| `Parameters`               | No       | Values supplied at create or update time                                                  |
| `Rules`                    | No       | Validate parameter combinations before provisioning                                       |
| `Mappings`                 | No       | Static lookup tables read with `Fn::FindInMap`                                            |
| `Conditions`               | No       | Booleans that control whether resources or properties exist                               |
| `Transform`                | No       | Macros to apply (`AWS::Serverless-2016-10-31`, `AWS::Include`, `AWS::LanguageExtensions`) |
| `Resources`                | Yes      | The resources to create. The only required section                                        |
| `Outputs`                  | No       | Values to show, return, or export to other stacks                                         |

```yaml
AWSTemplateFormatVersion: "2010-09-09"
Description: Web tier

Parameters:
  EnvType:
    Type: String
    Default: dev
    AllowedValues: [dev, prod]
  LatestAmi:
    Type: AWS::SSM::Parameter::Value<AWS::EC2::Image::Id>
    Default: /aws/service/ami-amazon-linux-latest/al2023-ami-kernel-6.1-x86_64

Mappings:
  EnvMap:
    dev:
      InstanceType: t3.micro
    prod:
      InstanceType: m5.large

Conditions:
  IsProd: !Equals [!Ref EnvType, prod]

Resources:
  WebServer:
    Type: AWS::EC2::Instance
    Properties:
      ImageId: !Ref LatestAmi
      InstanceType: !FindInMap [EnvMap, !Ref EnvType, InstanceType]
      Tags:
        - Key: Name
          Value: !Sub "${AWS::StackName}-web"
  Logs:
    Type: AWS::S3::Bucket
    Condition: IsProd
    DeletionPolicy: Retain
    UpdateReplacePolicy: Retain

Outputs:
  InstanceId:
    Value: !Ref WebServer
  PublicDns:
    Value: !GetAtt WebServer.PublicDnsName
    Export:
      Name: !Sub "${AWS::StackName}-PublicDns"
```

### Parameters

- `Type` is the only required attribute: `String`, `Number`, `List<Number>`, `CommaDelimitedList`, an AWS-specific type (`AWS::EC2::KeyPair::KeyName`, `AWS::EC2::VPC::Id`, `List<AWS::EC2::Subnet::Id>`), or a Systems Manager type.
- Constraints: `Default`, `AllowedValues`, `AllowedPattern`, `MinLength`, `MaxLength`, `MinValue`, `MaxValue`, `ConstraintDescription`.
- `NoEcho: true` masks the value in the console and API output. It does not mask values written to `Metadata`, `Outputs`, or resource properties that echo them.
- AWS-specific types validate that the value exists in the account and Region before the stack starts.

**SSM parameter types.** The parameter value is a Parameter Store key, and CloudFormation resolves it on every create, update, and change set.

| Type                                              | Resolves to                                        |
| ------------------------------------------------- | -------------------------------------------------- |
| `AWS::SSM::Parameter::Name`                       | The key name itself, after checking that it exists |
| `AWS::SSM::Parameter::Value<String>`              | The String value                                   |
| `AWS::SSM::Parameter::Value<List<String>>`        | A StringList value                                 |
| `AWS::SSM::Parameter::Value<AWS::EC2::Image::Id>` | A value validated as an AWS-specific type          |

`SecureString` is not supported as an SSM parameter type. Use a dynamic reference instead. With "use existing value" on an update, CloudFormation keeps the key and still reads the latest value.

### Dynamic references

A dynamic reference pulls a value from Parameter Store or Secrets Manager when the stack operation runs. The template stores only the reference string.

```yaml
Resources:
  Db:
    Type: AWS::RDS::DBInstance
    Properties:
      DBInstanceClass: "{{resolve:ssm:/app/db/instance-class}}"
      MasterUsername: "{{resolve:secretsmanager:prod/db:SecretString:username}}"
      MasterUserPassword: "{{resolve:secretsmanager:prod/db:SecretString:password}}"
```

| Pattern                                                                               | Source                               | Notes                                                                 |
| ------------------------------------------------------------------------------------- | ------------------------------------ | --------------------------------------------------------------------- |
| `{{resolve:ssm:name:version}}`                                                        | Parameter Store String or StringList | Version optional, latest when omitted                                 |
| `{{resolve:ssm-secure:name:version}}`                                                 | Parameter Store SecureString         | Only in resource properties that support it                           |
| `{{resolve:secretsmanager:secret-id:SecretString:json-key:version-stage:version-id}}` | Secrets Manager                      | Default version is `AWSCURRENT`. Use the secret ARN for cross-account |

- Changing only the secret or parameter value does not update the stack. CloudFormation reads the value again only when the resource that holds the reference is created or updated.
- Dynamic references are not supported in `AWS::CloudFormation::Init` metadata or EC2 `UserData`, and drift detection does not cover them.
- See [Secrets Manager and Parameter Store](../security/secrets-manager-parameter-store.md).

### Intrinsic functions

You can use intrinsic functions in resource properties, outputs, metadata attributes, update policy attributes, and conditions. YAML has a short form (`!Ref`) and a full form (`Fn::...`).

| Function          | Returns                                                  | Example                                           |
| ----------------- | -------------------------------------------------------- | ------------------------------------------------- |
| `Ref`             | Parameter value, or the default identifier of a resource | `!Ref MyBucket`                                   |
| `Fn::GetAtt`      | A named attribute of a resource                          | `!GetAtt MyQueue.Arn`                             |
| `Fn::Sub`         | A string with `${Name}` variables substituted            | `!Sub "arn:aws:s3:::${MyBucket}/*"`               |
| `Fn::Join`        | List elements joined with a delimiter                    | `!Join [":", [a, b, c]]`                          |
| `Fn::Split`       | A list from a delimited string                           | `!Split [",", "a,b,c"]`                           |
| `Fn::Select`      | One element of a list by index                           | `!Select [0, !GetAZs ""]`                         |
| `Fn::GetAZs`      | Availability Zones of a Region                           | `!GetAZs ""` for the stack Region                 |
| `Fn::FindInMap`   | A value from `Mappings`                                  | `!FindInMap [EnvMap, !Ref EnvType, InstanceType]` |
| `Fn::ImportValue` | A value exported by another stack                        | `!ImportValue network-VpcId`                      |
| `Fn::Base64`      | A base64-encoded string                                  | EC2 `UserData`                                    |
| `Fn::Cidr`        | A list of CIDR blocks                                    | `!Cidr [!GetAtt Vpc.CidrBlock, 6, 8]`             |
| `Fn::If`          | One of two values based on a condition                   | `!If [IsProd, m5.large, t3.micro]`                |

What `Ref` returns depends on the resource type: bucket name for `AWS::S3::Bucket`, function name for `AWS::Lambda::Function`, queue URL for `AWS::SQS::Queue`, topic ARN for `AWS::SNS::Topic`, instance ID for `AWS::EC2::Instance`. Use `Fn::GetAtt` when you need the ARN and `Ref` does not return it.

```yaml
UserData:
  Fn::Base64: !Sub |
    #!/bin/bash
    yum install -y aws-cfn-bootstrap
    /opt/aws/bin/cfn-init -v --stack ${AWS::StackName} --resource WebServer --region ${AWS::Region}
    /opt/aws/bin/cfn-signal -e $? --stack ${AWS::StackName} --resource WebServer --region ${AWS::Region}
```

- `Fn::Sub` with a map supplies local variables: `!Sub ["${Host}:${Port}", {Host: !GetAtt Db.Endpoint.Address, Port: 3306}]`. Write `${!Literal}` to keep a literal `${Literal}`.
- Condition functions: `Fn::Equals`, `Fn::And`, `Fn::Or`, `Fn::Not`, `Fn::If`. Define conditions in `Conditions`, then attach one with the `Condition` key on a resource or output, or use `Fn::If` inside a property.
- `!If [HasKey, !Ref KeyName, !Ref "AWS::NoValue"]` removes a property when the condition is false.
- The `AWS::LanguageExtensions` transform adds `Fn::ForEach`, `Fn::Length`, `Fn::ToJsonString`, and a default value for `Fn::FindInMap`.
- `Fn::GetStackOutput` reads an output of another stack without an export, including across accounts and Regions. It is a weak reference: the producing stack can change or disappear without warning.

### Pseudo parameters

| Pseudo parameter        | Value                                          |
| ----------------------- | ---------------------------------------------- |
| `AWS::AccountId`        | Account ID of the stack                        |
| `AWS::Region`           | Region of the stack                            |
| `AWS::StackName`        | Stack name                                     |
| `AWS::StackId`          | Stack ARN                                      |
| `AWS::Partition`        | `aws`, `aws-cn`, or `aws-us-gov`               |
| `AWS::URLSuffix`        | Domain suffix, usually `amazonaws.com`         |
| `AWS::NotificationARNs` | List of SNS topic ARNs for stack notifications |
| `AWS::NoValue`          | Removes the property when returned by `Fn::If` |

### Mappings and conditions

- Mappings are two-level static tables: top-level key, second-level key, value. Keys are literal strings. Use them for values that vary by Region or environment and are known in advance, such as AMI IDs.
- Use a parameter when the user must choose the value. Use a mapping when the template can derive it.
- Conditions are evaluated from parameters, mappings, and pseudo parameters at create or update time. A resource with a false condition is not created, and neither are resources that depend on it.

### Outputs, exports, and cross-stack references

- An output with `Export.Name` publishes the value to other stacks in the same account and Region. Consumers read it with `Fn::ImportValue`.
- Export names must be unique per account per Region.
- While another stack imports a value, you cannot delete the exporting stack or change the exported value. Remove the imports first. List them with `aws cloudformation list-imports --export-name <name>`.
- `Fn::ImportValue` and export names cannot contain `Ref` or `Fn::GetAtt` that depend on a resource.

### Nested stacks

```yaml
Resources:
  Network:
    Type: AWS::CloudFormation::Stack
    Properties:
      TemplateURL: https://s3.amazonaws.com/amzn-s3-demo-bucket/network.yaml
      Parameters:
        CidrBlock: 10.0.0.0/16
  App:
    Type: AWS::EC2::Instance
    Properties:
      SubnetId: !GetAtt Network.Outputs.PublicSubnetId
```

- The parent reads child outputs with `!GetAtt <LogicalId>.Outputs.<OutputName>`.
- `TemplateURL` must point to S3. `aws cloudformation package` uploads local child templates and rewrites the URL.
- Always update and delete through the root stack, never a nested stack directly.

### Change sets

```bash
aws cloudformation create-change-set --stack-name app --change-set-name v2 \
  --template-body file://template.yaml --capabilities CAPABILITY_IAM
aws cloudformation describe-change-set --stack-name app --change-set-name v2
aws cloudformation execute-change-set --stack-name app --change-set-name v2
```

- The change set lists each resource action (`Add`, `Modify`, `Remove`) and whether a modification needs replacement.
- Executing one change set deletes the other change sets of the stack.
- A change set does not guarantee success. Runtime failures, such as custom resource errors or service-specific constraints, can still fail the execution.
- Change set creation now runs pre-deployment validation (property syntax, name conflicts, quotas). Drift-aware change sets (`create-change-set --deployment-mode REVERT_DRIFT`) compare against the live resource state and revert drifted resources to the template.

### Resource attributes

| Attribute             | Purpose                                                                                |
| --------------------- | -------------------------------------------------------------------------------------- |
| `DeletionPolicy`      | What happens to the resource when it is removed from the stack or the stack is deleted |
| `UpdateReplacePolicy` | What happens to the old physical resource when an update replaces it                   |
| `DependsOn`           | Explicit creation order                                                                |
| `CreationPolicy`      | Wait for success signals before `CREATE_COMPLETE`                                      |
| `UpdatePolicy`        | How Auto Scaling groups, Lambda aliases, and some other resources apply updates        |
| `Condition`           | Create the resource only when the condition is true                                    |
| `Metadata`            | Structured data, for example `AWS::CloudFormation::Init`                               |

**`DeletionPolicy` values.**

- `Delete`: the default for almost all resources. An S3 bucket must be empty or the delete fails.
- `Retain`: keep the resource and remove it from CloudFormation management. Works for any resource type.
- `Snapshot`: take a final snapshot, then delete. Supported by `AWS::EC2::Volume`, `AWS::RDS::DBInstance`, `AWS::RDS::DBCluster`, `AWS::ElastiCache::CacheCluster`, `AWS::ElastiCache::ReplicationGroup`, `AWS::Redshift::Cluster`, `AWS::Neptune::DBCluster`, and `AWS::DocDB::DBCluster`.
- `RetainExceptOnCreate`: like `Retain`, except that a rollback of the operation that first created the resource deletes it.
- Default exception: `AWS::RDS::DBCluster`, and `AWS::RDS::DBInstance` without `DBClusterIdentifier`, default to `Snapshot`.

`UpdateReplacePolicy` accepts `Delete`, `Retain`, and `Snapshot`. It applies only when an update replaces the resource. Set both attributes to protect data in both cases.

**`DependsOn`.** CloudFormation orders resources automatically when one references another with `Ref`, `Fn::GetAtt`, or `Fn::Sub`. Add `DependsOn` when there is no such reference, for example an instance that needs the VPC gateway attachment, or a Lambda function that needs an IAM policy attached to its role.

**`CreationPolicy` and `cfn-signal`.** The resource stays in `CREATE_IN_PROGRESS` until it receives `Count` success signals or the `Timeout` passes. Supported on `AWS::EC2::Instance`, `AWS::AutoScaling::AutoScalingGroup`, `AWS::CloudFormation::WaitCondition`, and `AWS::AppStream::Fleet`.

```yaml
WebServer:
  Type: AWS::EC2::Instance
  CreationPolicy:
    ResourceSignal:
      Count: 1
      Timeout: PT15M
```

### Helper scripts

The helper scripts ship in the `aws-cfn-bootstrap` package and are preinstalled on Amazon Linux AMIs in `/opt/aws/bin`.

| Script             | Job                                                                                                                |
| ------------------ | ------------------------------------------------------------------------------------------------------------------ |
| `cfn-init`         | Reads `AWS::CloudFormation::Init` metadata and installs packages, writes files, runs commands, and starts services |
| `cfn-signal`       | Sends success or failure to a `CreationPolicy` or wait condition                                                   |
| `cfn-get-metadata` | Prints resource metadata                                                                                           |
| `cfn-hup`          | Daemon that detects metadata changes on stack update and runs hooks, usually `cfn-init` again                      |

- `AWS::CloudFormation::Init` config keys run in this order: `packages`, `groups`, `users`, `sources`, `files`, `commands`, `services`. Use `configSets` to group config keys and force a different order.
- Without `cfn-hup`, a metadata change in a stack update does not reach a running instance.
- Compared with a long `UserData` script, `cfn-init` is declarative, logs to `/var/log/cfn-init.log`, and can be re-run on update.

### Custom resources

A custom resource lets a template run your own provisioning logic, usually a Lambda function. Use it for anything CloudFormation does not support natively, such as emptying an S3 bucket before deletion or looking up a value.

```yaml
EmptyBucket:
  Type: Custom::EmptyBucket
  Properties:
    ServiceToken: !GetAtt EmptyBucketFunction.Arn
    ServiceTimeout: 300
    BucketName: !Ref Logs
```

- The type is `AWS::CloudFormation::CustomResource` or `Custom::<Name>`. `ServiceToken` is required and is a Lambda function ARN or SNS topic ARN in the same Region as the stack.
- CloudFormation sends a request with `RequestType` (`Create`, `Update`, or `Delete`), `ResponseURL`, `StackId`, `RequestId`, `LogicalResourceId`, and `ResourceProperties`.
- The function must send an HTTP `PUT` to the presigned S3 `ResponseURL` with `Status` (`SUCCESS` or `FAILED`), `PhysicalResourceId`, `StackId`, `RequestId`, `LogicalResourceId`, and optional `Data`. Read `Data` values with `!GetAtt EmptyBucket.<Key>`.
- If the function never responds, the stack waits for the timeout (default 1 hour). This is the classic stuck-stack cause. Always send a response, including on exceptions and on `Delete`.
- The `cfn-response` module provides `send()`. It is available only when the function code is inline (`ZipFile`).
- Returning a different `PhysicalResourceId` on `Update` makes CloudFormation treat it as a replacement and send a `Delete` for the old ID.

### Rollback behavior and failure options

| Operation fails             | Default behavior                           | Resulting status           |
| --------------------------- | ------------------------------------------ | -------------------------- |
| Create                      | Roll back: delete everything created       | `ROLLBACK_COMPLETE`        |
| Update                      | Roll back to the previous working state    | `UPDATE_ROLLBACK_COMPLETE` |
| Rollback of an update fails | Stack is stuck                             | `UPDATE_ROLLBACK_FAILED`   |
| Delete                      | Resources that could not be deleted remain | `DELETE_FAILED`            |

- A stack in `ROLLBACK_COMPLETE` after a failed create cannot be updated. Delete it and create it again.
- `--disable-rollback` (or `--on-failure DO_NOTHING` on `create-stack`) preserves successfully provisioned resources so you can debug. The stack goes to `CREATE_FAILED` or `UPDATE_FAILED`. You then retry, update, or roll back with `aws cloudformation rollback-stack`.
- `--on-failure` on `create-stack` accepts `ROLLBACK` (default), `DELETE`, and `DO_NOTHING`.
- Fix `UPDATE_ROLLBACK_FAILED` by correcting the cause and running `aws cloudformation continue-update-rollback`. As a last resort add `--resources-to-skip`, which marks those resources `UPDATE_COMPLETE` and leaves them out of sync.
- Fix `DELETE_FAILED` by emptying or fixing the resource, by `delete-stack --retain-resources <LogicalId>`, or by `--deletion-mode FORCE_DELETE_STACK`.
- **Rollback triggers.** `--rollback-configuration` names up to 5 CloudWatch alarms. If one goes to `ALARM` during the operation or the monitoring time afterwards, CloudFormation rolls back.
- **Express mode.** `--deployment-config '{"mode": "EXPRESS"}'` reports each resource complete without waiting for it to stabilize. Rollback is disabled by default in this mode. Use it for development, not production.

### Stack policies, termination protection, and drift

**Stack policy.** A JSON document that controls which resources an update may change. With no policy, all updates are allowed. Once you set a policy, every resource is protected by default and you must add explicit `Allow` statements.

```json
{
  "Statement": [
    {
      "Effect": "Allow",
      "Action": "Update:*",
      "Principal": "*",
      "Resource": "*"
    },
    {
      "Effect": "Deny",
      "Action": ["Update:Replace", "Update:Delete"],
      "Principal": "*",
      "Resource": "LogicalResourceId/ProductionDatabase"
    }
  ]
}
```

- Actions: `Update:Modify`, `Update:Replace`, `Update:Delete`, `Update:*`. A `Deny` always wins.
- You cannot remove a stack policy, only replace it. To update a protected resource, pass a temporary override with `--stack-policy-during-update-body`.
- A stack policy guards updates only. It does not stop `delete-stack`.

**Termination protection.** Blocks `delete-stack`. Disabled by default. Toggle with `aws cloudformation update-termination-protection --enable-termination-protection --stack-name app`. Set it on the root stack, and it applies to nested stacks.

**Drift detection.** `aws cloudformation detect-stack-drift`, then `describe-stack-resource-drifts`. Stack status is `DRIFTED`, `IN_SYNC`, or `NOT_CHECKED`. Resource status is `MODIFIED`, `DELETED`, `IN_SYNC`, or `NOT_CHECKED`. Drift is checked only for properties set explicitly in the template, only for supported resource types, and not inside nested stacks unless you run it on them directly. Detection reports drift. It does not fix it.

### StackSets

- You create a stack set in an **administrator account** and it creates **stack instances** in **target accounts** and Regions.
- **Self-managed permissions.** You create `AWSCloudFormationStackSetAdministrationRole` in the administrator account and `AWSCloudFormationStackSetExecutionRole` in each target account.
- **Service-managed permissions.** Works with AWS Organizations. StackSets creates the roles, targets organizational units, and can deploy automatically to accounts that join the OU.
- Operation preferences: maximum concurrent accounts, failure tolerance, and Region order (sequential by default, or parallel).

### Capabilities

| Capability               | Required when the template                                                                          |
| ------------------------ | --------------------------------------------------------------------------------------------------- |
| `CAPABILITY_IAM`         | Creates IAM resources without custom names                                                          |
| `CAPABILITY_NAMED_IAM`   | Creates IAM resources with custom names                                                             |
| `CAPABILITY_AUTO_EXPAND` | Contains macros or nested applications, including SAM templates with `AWS::Serverless::Application` |

Without the acknowledgment the call fails with `InsufficientCapabilitiesException`. `CAPABILITY_NAMED_IAM` also covers the unnamed case.

### `package` and `deploy`

```bash
aws cloudformation package --template-file template.yaml \
  --s3-bucket amzn-s3-demo-bucket --output-template-file packaged.yaml
aws cloudformation deploy --template-file packaged.yaml --stack-name app \
  --parameter-overrides EnvType=prod --capabilities CAPABILITY_IAM
```

- `package` uploads local artifacts (Lambda code directories, nested templates, API definitions) to S3 and writes a template that points to the S3 locations.
- `deploy` creates and executes a change set. It creates the stack when it does not exist and updates it when it does. `--no-execute-changeset` stops after creating the change set.
- `deploy` returns exit code 0 when there are no changes, unless you pass `--fail-on-empty-changeset`.
- `sam package` and `sam deploy` follow the same package-then-change-set flow. One default differs: `sam deploy` returns a non-zero exit code on an empty change set unless you pass `--no-fail-on-empty-changeset`.

### Service role

By default CloudFormation acts with the permissions of the caller. Pass `--role-arn` to make it use a service role (trusted by `cloudformation.amazonaws.com`) instead. The caller needs `iam:PassRole` for that role. This lets a developer deploy resources without holding permissions on them directly. The role stays attached to the stack for all later operations.

## Integrations and patterns

- **Nested stacks versus cross-stack references.** Use nested stacks to reuse a component template inside one application with one lifecycle. Use exports when independent stacks with different lifecycles share a resource, such as a network stack used by many application stacks.
- **CodePipeline.** The CloudFormation deploy action creates or updates stacks and change sets. A common pipeline is: create change set, manual approval, execute change set. See [CodePipeline](codepipeline.md).
- **Lambda.** Inline code with `ZipFile` (Node.js and Python only) or `S3Bucket` and `S3Key`. Changing the code object key or version triggers an update. See [Lambda](../compute/lambda.md).
- **SAM and CDK.** SAM templates are CloudFormation templates with a transform. CDK synthesizes CloudFormation templates. Both deploy through change sets.
- **Auto Scaling.** `UpdatePolicy` with `AutoScalingRollingUpdate` or `AutoScalingReplacingUpdate` controls how instances are replaced. See [Deployment strategies](../concepts/deployment-strategies.md).

## Security

- The caller, or the service role, needs permission for every resource action the template performs, plus the CloudFormation actions themselves.
- Never put secrets in templates or plain parameters. Use dynamic references to Secrets Manager or `ssm-secure`, and `NoEcho` for parameters you cannot avoid.
- Stack policies protect resources from updates. Termination protection protects stacks from deletion. IAM policies with `cloudformation:*` condition keys restrict who can do what.
- Templates in S3 and artifacts uploaded by `package` follow the bucket's encryption and access settings.

## Monitoring and troubleshooting

Read stack events newest first, then scroll back to the **first** event with a `FAILED` status. Its `ResourceStatusReason` holds the root cause. Later failures are usually cancellations caused by that first one.

```bash
aws cloudformation describe-stack-events --stack-name app \
  --query "StackEvents[?contains(ResourceStatus,'FAILED')].[LogicalResourceId,ResourceStatusReason]"
```

| Symptom                                               | Cause                                                                                         | Fix                                                                                           |
| ----------------------------------------------------- | --------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `InsufficientCapabilitiesException`                   | Template creates IAM resources or uses macros                                                 | Add `--capabilities`                                                                          |
| `ROLLBACK_COMPLETE` after first create                | A resource failed to create                                                                   | Read the first failed event, delete the stack, fix, create again                              |
| `UPDATE_ROLLBACK_FAILED`                              | A resource could not return to its old state, often changed or deleted outside CloudFormation | Fix manually, then `continue-update-rollback`                                                 |
| `DELETE_FAILED`                                       | Non-empty S3 bucket, resource in use, or missing permission                                   | Empty the bucket, or retain the resource                                                      |
| `Export ... cannot be deleted as it is in use by ...` | Another stack imports the value                                                               | Remove the import first                                                                       |
| `No updates are to be performed`                      | Template and parameters are unchanged                                                         | Nothing to do, or change a real property                                                      |
| Resource creation stuck, then timeout                 | Custom resource never responded, or `cfn-signal` never arrived                                | Send a response in all code paths, check `/var/log/cfn-init.log` and instance internet access |
| `... already exists`                                  | A custom-named resource collides with an existing one                                         | Remove the explicit name or rename                                                            |
| `is not authorized to perform`                        | Caller or service role lacks permission on the underlying service                             | Add the permission                                                                            |
| Quota exceeded during update                          | Replacement creates the new resource before deleting the old one                              | Request a quota increase or free capacity                                                     |

To debug a failed instance bootstrap, disable rollback so the instance survives, then read `/var/log/cloud-init-output.log` and `/var/log/cfn-init.log`.

## DVA-C03 notes

- CloudFormation stays in scope with the same depth. Skills that name it: 3.2.1 (develop and validate tests with SAM, CDK, CloudFormation), 3.3.3 (use IaC templates), and 3.3.7 (automatic or manual rollback with CloudFormation and CodeDeploy). Deployment log reading sits in 4.1.4.
- DVA-C02 split IaC across skills 3.3.4 (implement and deploy templates) and 3.4.3 (update existing templates). DVA-C03 merges them into 3.3.3.
- Rollback is now named with CloudFormation as an example service (3.3.7), so failure options, rollback triggers, and `continue-update-rollback` deserve attention.
- Features newer than most DVA-C02 material: `RetainExceptOnCreate`, `ServiceTimeout` for custom resources, `FORCE_DELETE_STACK`, pre-deployment validation, drift-aware change sets, `Fn::GetStackOutput`, `AWS::LanguageExtensions` functions, and express mode. Know that they exist. Core questions still target the classic features.

## Facts and numbers

| Item                                       | Value                            | Notes                                                      |
| ------------------------------------------ | -------------------------------- | ---------------------------------------------------------- |
| Resources per template                     | 500                              | Split with nested stacks                                   |
| Parameters per template                    | 200                              |                                                            |
| Mappings per template                      | 200                              |                                                            |
| Outputs per template                       | 200                              |                                                            |
| Dynamic references per template            | 60                               |                                                            |
| Template body in an API request            | 51,200 bytes                     | Larger templates must be in S3                             |
| Template file in S3                        | 1 MB                             |                                                            |
| Parameter value size                       | 4,096 bytes                      |                                                            |
| Custom resource response                   | 4,096 bytes                      |                                                            |
| `cfn-signal` data                          | 4,096 bytes                      |                                                            |
| Custom resource timeout (`ServiceTimeout`) | 1 to 3,600 seconds               | Default 3,600 seconds (1 hour)                             |
| `CreationPolicy` timeout                   | Default `PT5M`, maximum 12 hours | ISO 8601 duration                                          |
| `cfn-hup` check interval                   | 15 minutes                       | Default, set in `cfn-hup.conf`                             |
| Rollback triggers                          | 5 alarms                         | Monitoring time 0 to 180 minutes                           |
| Stack name length                          | 128 characters                   |                                                            |
| Stacks per account per Region              | 300,000                          | Current documented quota. Older material says 200 or 2,000 |

## Exam traps and tips

- **Only one section is mandatory.** `Resources`. `AWSTemplateFormatVersion` and `Parameters` are optional.
- **Keep the database when the stack is deleted.** `DeletionPolicy: Retain` or `Snapshot`. Termination protection and stack policies do not keep individual resources.
- **Prevent an update from replacing a production database.** A stack policy that denies `Update:Replace` and `Update:Delete`. To keep the old data if a replacement does happen, add `UpdateReplacePolicy`.
- **See what an update will do before it runs.** Create a change set. Drift detection shows past out-of-band changes, not future ones.
- **Share a VPC ID between stacks owned by different teams.** `Outputs` with `Export` and `Fn::ImportValue`. Nested stacks fit a single application made of reusable parts.
- **The exporting stack will not delete.** Another stack still imports its value.
- **The stack must wait until software on the instance is installed.** `CreationPolicy` plus `cfn-signal`. `DependsOn` only orders resource creation and knows nothing about what happens inside the instance.
- **Apply a metadata change to running instances on stack update.** `cfn-hup`.
- **A template with IAM roles fails from the CLI.** Add `--capabilities CAPABILITY_IAM`, or `CAPABILITY_NAMED_IAM` when the roles have explicit names. A SAM template with nested applications needs `CAPABILITY_AUTO_EXPAND`.
- **Pass a database password to a template.** Dynamic reference to Secrets Manager. A `NoEcho` parameter is weaker, and a plain parameter or mapping is wrong.
- **Always use the latest AMI ID without editing the template.** Parameter of type `AWS::SSM::Parameter::Value<AWS::EC2::Image::Id>` with a public Parameter Store path as default.
- **Deploy the same template to many accounts and Regions.** StackSets.
- **A stack is stuck creating a custom resource for an hour.** The Lambda function did not send a response to the `ResponseURL`.
- **Local Lambda code referenced in a template.** Run `aws cloudformation package` (or `sam package`) first. `deploy` alone does not upload code.
- **A Region-specific value such as an AMI ID with no user input.** `Mappings` with `Fn::FindInMap` and `AWS::Region`.

## Compared with

| Topic                | Option A                                                  | Option B                                                          |
| -------------------- | --------------------------------------------------------- | ----------------------------------------------------------------- |
| Sharing values       | Nested stack outputs: one lifecycle, parent passes values | Cross-stack exports: separate lifecycles, same account and Region |
| Protecting resources | Stack policy: blocks updates to resources                 | Termination protection: blocks stack deletion                     |
| Keeping data         | `DeletionPolicy`: on delete or removal                    | `UpdateReplacePolicy`: on replacement during update               |
| Waiting              | `CreationPolicy`: signals for EC2 and Auto Scaling        | `DependsOn`: creation order only                                  |
| Runtime values       | `Parameters`: user input                                  | `Mappings`: fixed lookup                                          |
| Secrets              | Dynamic reference: resolved at deploy time, not stored    | `NoEcho` parameter: masked but passed by the caller               |
| Authoring            | CloudFormation: declarative JSON or YAML                  | SAM: serverless shorthand. CDK: programming language              |

## References

- [CloudFormation template sections](https://docs.aws.amazon.com/AWSCloudFormation/latest/UserGuide/template-anatomy.html)
- [Understand CloudFormation quotas](https://docs.aws.amazon.com/AWSCloudFormation/latest/UserGuide/cloudformation-limits.html)
- [Intrinsic function reference](https://docs.aws.amazon.com/AWSCloudFormation/latest/TemplateReference/intrinsic-function-reference.html)
- [Fn::GetStackOutput](https://docs.aws.amazon.com/AWSCloudFormation/latest/TemplateReference/intrinsic-function-reference-getstackoutput.html)
- [Get AWS values using pseudo parameters](https://docs.aws.amazon.com/AWSCloudFormation/latest/UserGuide/pseudo-parameter-reference.html)
- [CloudFormation template Parameters syntax](https://docs.aws.amazon.com/AWSCloudFormation/latest/UserGuide/parameters-section-structure.html)
- [CloudFormation-supplied parameter types (SSM parameter types)](https://docs.aws.amazon.com/AWSCloudFormation/latest/UserGuide/cloudformation-supplied-parameter-types.html)
- [Get values stored in other services using dynamic references](https://docs.aws.amazon.com/AWSCloudFormation/latest/UserGuide/dynamic-references.html)
- [Get exported outputs from a deployed CloudFormation stack](https://docs.aws.amazon.com/AWSCloudFormation/latest/UserGuide/using-cfn-stack-exports.html)
- [Split a template into reusable pieces using nested stacks](https://docs.aws.amazon.com/AWSCloudFormation/latest/UserGuide/using-cfn-nested-stacks.html)
- [Update CloudFormation stacks using change sets](https://docs.aws.amazon.com/AWSCloudFormation/latest/UserGuide/using-cfn-updating-stacks-changesets.html)
- [DeletionPolicy attribute](https://docs.aws.amazon.com/AWSCloudFormation/latest/TemplateReference/aws-attribute-deletionpolicy.html)
- [UpdateReplacePolicy attribute](https://docs.aws.amazon.com/AWSCloudFormation/latest/TemplateReference/aws-attribute-updatereplacepolicy.html)
- [DependsOn attribute](https://docs.aws.amazon.com/AWSCloudFormation/latest/TemplateReference/aws-attribute-dependson.html)
- [CreationPolicy attribute](https://docs.aws.amazon.com/AWSCloudFormation/latest/TemplateReference/aws-attribute-creationpolicy.html)
- [CloudFormation helper scripts reference](https://docs.aws.amazon.com/AWSCloudFormation/latest/TemplateReference/cfn-helper-scripts-reference.html)
- [AWS::CloudFormation::Init metadata](https://docs.aws.amazon.com/AWSCloudFormation/latest/TemplateReference/aws-resource-init.html)
- [CloudFormation template format version](https://docs.aws.amazon.com/AWSCloudFormation/latest/UserGuide/format-version-structure.html)
- [cfn-hup](https://docs.aws.amazon.com/AWSCloudFormation/latest/TemplateReference/cfn-hup.html)
- [Create custom provisioning logic with custom resources](https://docs.aws.amazon.com/AWSCloudFormation/latest/UserGuide/template-custom-resources.html)
- [AWS::CloudFormation::CustomResource](https://docs.aws.amazon.com/AWSCloudFormation/latest/TemplateReference/aws-resource-cloudformation-customresource.html)
- [cfn-response module](https://docs.aws.amazon.com/AWSCloudFormation/latest/UserGuide/cfn-lambda-function-code-cfnresponsemodule.html)
- [Choose how to handle failures when provisioning resources](https://docs.aws.amazon.com/AWSCloudFormation/latest/UserGuide/stack-failure-options.html)
- [Continue rolling back an update](https://docs.aws.amazon.com/AWSCloudFormation/latest/UserGuide/using-cfn-updating-stacks-continueupdaterollback.html)
- [Deploy CloudFormation stacks faster with express mode](https://docs.aws.amazon.com/AWSCloudFormation/latest/UserGuide/cloudformation-express-mode.html)
- [Using drift-aware change sets](https://docs.aws.amazon.com/AWSCloudFormation/latest/UserGuide/drift-aware-change-sets.html)
- [Roll back your CloudFormation stack on alarm breach with rollback triggers](https://docs.aws.amazon.com/AWSCloudFormation/latest/UserGuide/using-cfn-rollback-triggers.html)
- [Prevent updates to stack resources (stack policies)](https://docs.aws.amazon.com/AWSCloudFormation/latest/UserGuide/protect-stack-resources.html)
- [Protect CloudFormation stacks from being deleted](https://docs.aws.amazon.com/AWSCloudFormation/latest/UserGuide/using-cfn-protect-stacks.html)
- [Detect unmanaged configuration changes with drift detection](https://docs.aws.amazon.com/AWSCloudFormation/latest/UserGuide/using-cfn-stack-drift.html)
- [StackSets concepts](https://docs.aws.amazon.com/AWSCloudFormation/latest/UserGuide/stacksets-concepts.html)
- [Control CloudFormation access with IAM (capabilities)](https://docs.aws.amazon.com/AWSCloudFormation/latest/UserGuide/control-access-with-iam.html)
- [CloudFormation service role](https://docs.aws.amazon.com/AWSCloudFormation/latest/UserGuide/using-iam-servicerole.html)
- [Troubleshooting CloudFormation](https://docs.aws.amazon.com/AWSCloudFormation/latest/UserGuide/troubleshooting.html)
- [AWS CLI reference: cloudformation package](https://docs.aws.amazon.com/cli/latest/reference/cloudformation/package.html)
- [AWS CLI reference: cloudformation deploy](https://docs.aws.amazon.com/cli/latest/reference/cloudformation/deploy.html)
