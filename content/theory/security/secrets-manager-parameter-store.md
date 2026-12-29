---
title: AWS Secrets Manager and Systems Manager Parameter Store
category: security
subjects: [AWS Secrets Manager, AWS Systems Manager Parameter Store]
outline: ["2.2.7", "3.1.4", "1.2.2"]
priority: high
last_verified: 2026-12-24
---

# AWS Secrets Manager and Systems Manager Parameter Store

Both services store values outside application code and return them at run time through an API call that IAM authorizes and KMS protects. Secrets Manager is built for credentials that must rotate. Parameter Store is built for configuration, with optional encryption. Exam questions ask which one fits a scenario, how each compute service reads the value, and why hardcoded or plaintext environment variable secrets are wrong.

## Core concepts

- **Secret.** A Secrets Manager resource that holds an encrypted value (`SecretString`, usually JSON, or `SecretBinary`) plus metadata, a rotation configuration, and an optional resource policy.
- **Secret version.** One encrypted copy of the secret value. A secret keeps several versions.
- **Staging label.** A pointer attached to a version: `AWSCURRENT`, `AWSPENDING`, or `AWSPREVIOUS`. Clients read `AWSCURRENT` by default.
- **Rotation.** Replacing the secret value on a schedule and updating the credential in the target system at the same time.
- **Parameter.** A named value in Parameter Store with a type (`String`, `StringList`, `SecureString`) and a tier (standard or advanced).
- **Hierarchy.** A parameter name written as a path, for example `/shop/prod/db/host`, which lets you read and authorize whole subtrees.
- **Dynamic reference.** A `{{resolve:...}}` string in a CloudFormation template that is replaced with a parameter or secret value during deployment.

Parameter Store is a tool inside AWS Systems Manager. Its API prefix is `ssm`. See [AWS Systems Manager](../developer-tools/systems-manager.md).

## Features and configuration

### Secrets Manager basics

```bash
aws secretsmanager create-secret --name prod/orders/db \
  --secret-string '{"username":"app","password":"EXAMPLE-ONLY"}'
aws secretsmanager get-secret-value --secret-id prod/orders/db
aws secretsmanager put-secret-value --secret-id prod/orders/db --secret-string file://new.json
aws secretsmanager delete-secret --secret-id prod/orders/db --recovery-window-in-days 7
```

```python
import boto3, json

sm = boto3.client("secretsmanager")
_cached = None

def get_db_credentials():
    global _cached
    if _cached is None:
        value = sm.get_secret_value(SecretId="prod/orders/db")["SecretString"]
        _cached = json.loads(value)
    return _cached
```

- `GetSecretValue` returns the `AWSCURRENT` version unless `VersionStage` or `VersionId` is given.
- `BatchGetSecretValue` returns up to 20 secrets in one call.
- `GetRandomPassword` generates a password. CloudFormation uses the same feature through `GenerateSecretString`.
- Every secret is encrypted with a KMS key: the AWS managed key `aws/secretsmanager` by default, or a customer managed key.
- Secret ARNs end with a hyphen and 6 random characters (`secret:prod/orders/db-AbCdEf`). Use the wildcard form `prod/orders/db-??????` in IAM policies when you do not know the suffix.
- Cache values in the application. AWS offers caching libraries, the Secrets Manager Agent, and the Lambda extension. Fetching on every request costs money and can be throttled.

### Versions and staging labels

- `AWSCURRENT`: the active value.
- `AWSPENDING`: the new value while a rotation is in progress.
- `AWSPREVIOUS`: the last known good value, kept for rollback.
- You can add your own labels with `update-secret-version-stage`, up to 20 labels per secret. A label is attached to only one version at a time.
- Versions without labels are deprecated. Secrets Manager removes them when a secret has more than 100 versions, but never ones created in the last 24 hours.
- Rollback means moving `AWSCURRENT` back to the previous version with `update-secret-version-stage`.

### Rotation with a Lambda function

Secrets Manager invokes a rotation function four times, once per step, passing `Step`, `SecretId`, and `ClientRequestToken`.

1. `createSecret`: generate a new value and store it as the `AWSPENDING` version.
2. `setSecret`: change the credential in the database or service to the pending value.
3. `testSecret`: connect with the pending value to prove that it works.
4. `finishSecret`: move `AWSCURRENT` to the new version. The old one becomes `AWSPREVIOUS`.

Configuration facts:

- Schedule with a `rate()` or `cron()` expression. The shortest interval is 4 hours. Rotation happens inside a rotation window.
- `RotateSecret` rotates immediately by default (`RotateImmediately` is `true`).
- AWS provides rotation function templates for RDS, Aurora, Redshift, and DocumentDB.
- **Single user strategy.** The function changes the password of the one user in the secret. Open connections are not dropped. For a short time between the password change in the database and the secret update, new sign-ins with the stored credentials can be denied, so the application must retry.
- **Alternating users strategy.** The function clones the user and alternates between two users, so one valid credential always exists. It needs a separate superuser secret.
- The function's resource-based policy must allow `secretsmanager.amazonaws.com` to invoke it. Its execution role needs the secret and KMS permissions.
- The function must reach both the database and the Secrets Manager endpoint. In a private subnet that means a Secrets Manager VPC endpoint or a NAT gateway.

### Managed rotation

With managed rotation the owning service configures and runs rotation. No Lambda function is involved.

- Amazon RDS, Aurora, and DocumentDB: master user password, turned on with `ManageMasterUserPassword`, rotated every 7 days by default. Amazon Redshift: admin password, turned on with `ManageMasterPassword`, rotated every 30 days by default.
- Amazon ECS Service Connect TLS certificates and Amazon Cognito app client secrets.
- Managed external secrets (2025): credentials for integration partners such as Salesforce, in a format the partner defines, rotated without custom code.

Secrets created by a service are called managed secrets. The service can restrict how you change or delete them.

### Cross-account access, replication, and deletion

- **Cross-account.** Three things are needed: a resource policy on the secret that allows the external principal, an identity policy in the external account, and a customer managed KMS key whose key policy allows the external principal `kms:Decrypt`. The `aws/secretsmanager` key cannot be used across accounts. The caller must use the full secret ARN.
- **Replication.** A secret can be replicated to other Regions. Replicas keep the same name, and the ARN differs only in the Region. Rotation runs on the primary and the new value propagates to the replicas. A replica can be promoted to a standalone secret. Each replica is billed as a secret.
- **Deletion.** `DeleteSecret` schedules deletion after a recovery window of 7 to 30 days (default 30). The secret is unreadable during the window. `RestoreSecret` cancels it. `--force-delete-without-recovery` deletes at once.

### Secrets Manager cost

- $0.40 per secret per month, prorated.
- $0.05 per 10,000 API calls.
- No extra charge for rotation itself, but a rotation Lambda function is billed as normal Lambda usage.

Cost decides answers that compare it with Parameter Store standard parameters, which are free.

### Parameter Store basics

| Type           | Content                | Encryption                                               |
| -------------- | ---------------------- | -------------------------------------------------------- |
| `String`       | Plain text             | None                                                     |
| `StringList`   | Comma-separated values | None                                                     |
| `SecureString` | Any sensitive text     | KMS, with `aws/ssm` by default or a customer managed key |

```bash
aws ssm put-parameter --name /shop/prod/db/host --type String --value db.example.internal
aws ssm put-parameter --name /shop/prod/db/password --type SecureString \
  --key-id alias/shop-config --value 'EXAMPLE-ONLY'
aws ssm put-parameter --name /shop/prod/db/host --type String --value db2.example.internal --overwrite

aws ssm get-parameter --name /shop/prod/db/password --with-decryption
aws ssm get-parameters --names /shop/prod/db/host /shop/prod/db/port
aws ssm get-parameters-by-path --path /shop/prod --recursive --with-decryption
```

- Without `--with-decryption` (`WithDecryption=true` in the SDK), a `SecureString` comes back as ciphertext.
- `PutParameter` on an existing name fails with `ParameterAlreadyExists` unless `Overwrite` is `true`.
- Each change creates a new version. Up to 100 versions are kept. Read a specific one with `name:3`, or by label with `name:prod`.
- Public parameters published by AWS live under `/aws/service/`, for example the latest Amazon Linux AMI ID.
- Parameter Store has no built-in rotation.

### Standard and advanced tiers

| Feature                               | Standard                | Advanced                      |
| ------------------------------------- | ----------------------- | ----------------------------- |
| Parameters per account and Region     | 10,000                  | 100,000                       |
| Maximum value size                    | 4 KB                    | 8 KB                          |
| Parameter policies                    | No                      | Yes                           |
| Sharing with other accounts (AWS RAM) | No                      | Yes                           |
| Cost                                  | Free                    | $0.05 per parameter per month |
| Change of tier                        | Can upgrade to advanced | Cannot downgrade to standard  |

The Intelligent-Tiering setting picks standard when possible and moves a parameter to advanced when it needs the size, a policy, or the count. The default tier for an account and Region is configurable.

### Hierarchies and GetParametersByPath

- Names can have up to 15 levels: `/app/env/component/key`.
- `GetParametersByPath` returns everything under a path. Add `Recursive` for all levels below it. It returns at most 10 parameters per call, so follow `NextToken`.
- `GetParameters` accepts at most 10 names per call.
- IAM policies can scope by path, for example `arn:aws:ssm:eu-west-1:111122223333:parameter/shop/prod/*`. Access to a path grants access to all levels below it.
- One code base reads `/shop/${ENV}/...` and works in every environment. This is the standard pattern for environment-specific configuration.

### Parameter policies

Advanced parameters only. A parameter can have up to 10 policies.

- `Expiration`: deletes the parameter at a set time.
- `ExpirationNotification`: sends an EventBridge event a set number of days or hours before expiry.
- `NoChangeNotification`: sends an EventBridge event when the parameter has not changed for a set period. Useful as a reminder to rotate a password by hand.

```json
[
  {
    "Type": "Expiration",
    "Version": "1.0",
    "Attributes": { "Timestamp": "2027-01-31T00:00:00.000Z" }
  },
  {
    "Type": "ExpirationNotification",
    "Version": "1.0",
    "Attributes": { "Before": "15", "Unit": "Days" }
  }
]
```

### Referencing Secrets Manager from Parameter Store

A service that only speaks the Parameter Store API can still read a secret through the reserved path:

```bash
aws ssm get-parameter --name /aws/reference/secretsmanager/prod/orders/db --with-decryption
```

- Works only with `GetParameter` and `GetParameters`, and is read-only.
- The caller needs permission for both the `ssm` call and `secretsmanager:GetSecretValue`.
- Rotation and versions stay in Secrets Manager.

### Throughput

Parameter Store defaults to 40 transactions per second shared by `GetParameter`, `GetParameters`, and `GetParametersByPath`. Turning on the higher throughput setting raises the limits to 10,000 per second for `GetParameter`, 1,000 for `GetParameters`, and 500 for `GetParametersByPath`, and adds a charge of $0.05 per 10,000 API interactions. Beyond the limit the SDK reports `ThrottlingException`. Cache values and prefer one `GetParametersByPath` call at startup.

### Reading values from each compute service

**Lambda.** Three options:

1. Call the SDK outside the handler and keep the value in a global variable, so that warm invocations reuse it.
2. Add the AWS Parameters and Secrets Lambda Extension as a layer. It serves and caches both services from a local HTTP endpoint.
3. Use Powertools for AWS Lambda parameter utilities, which wrap the SDK with caching.

```python
import json, os, urllib.request

def handler(event, context):
    url = "http://localhost:2773/secretsmanager/get?secretId=prod/orders/db"
    req = urllib.request.Request(url)
    req.add_header("X-Aws-Parameters-Secrets-Token", os.environ["AWS_SESSION_TOKEN"])
    secret = json.loads(urllib.request.urlopen(req).read())["SecretString"]
    return {"ok": True}
```

- Extension port: 2773 (`PARAMETERS_SECRETS_EXTENSION_HTTP_PORT`).
- The `X-Aws-Parameters-Secrets-Token` header carries the function's session token. `AWS_SESSION_TOKEN` is not set in every initialization mode (SnapStart, for example), so AWS recommends reading the token from the SDK credential provider chain.
- Parameter path: `/systemsmanager/parameters/get?name=<url-encoded-name>&withDecryption=true`.
- Cache TTL: 300 seconds by default, set with `SECRETS_MANAGER_TTL` and `SSM_PARAMETER_STORE_TTL` (0 to 300). Cache size: 1,000 items by default.
- The extension does not notice a rotation until the TTL expires. Lower the TTL for frequently rotated secrets.
- The execution role needs `secretsmanager:GetSecretValue` or `ssm:GetParameter`, plus `kms:Decrypt` for a customer managed key. A function in a VPC needs VPC endpoints or a NAT gateway.

**Amazon ECS.** Reference the value in the container definition. ECS injects it as an environment variable when the container starts.

```json
{
  "containerDefinitions": [
    {
      "name": "api",
      "secrets": [
        {
          "name": "DB_PASSWORD",
          "valueFrom": "arn:aws:secretsmanager:eu-west-1:111122223333:secret:prod/orders/db-AbCdEf:password::"
        },
        {
          "name": "API_URL",
          "valueFrom": "arn:aws:ssm:eu-west-1:111122223333:parameter/shop/prod/api/url"
        }
      ]
    }
  ]
}
```

- The task execution role (not the task role) needs `secretsmanager:GetSecretValue`, `ssm:GetParameters`, and `kms:Decrypt` for customer managed keys.
- The Secrets Manager `valueFrom` format is `secret-arn:json-key:version-stage:version-id`.
- A running task does not see a rotated value. Start new tasks, for example with "force new deployment".
- See [Amazon ECS and Fargate](../containers/ecs-fargate.md).

**CloudFormation dynamic references.**

```yaml
Resources:
  Db:
    Type: AWS::RDS::DBInstance
    Properties:
      MasterUsername: "{{resolve:secretsmanager:prod/orders/db:SecretString:username}}"
      MasterUserPassword: "{{resolve:secretsmanager:prod/orders/db:SecretString:password}}"
      DBInstanceClass: "{{resolve:ssm:/shop/prod/db/class}}"
  Cache:
    Type: AWS::ElastiCache::ReplicationGroup
    Properties:
      AuthToken: "{{resolve:ssm-secure:/shop/prod/cache/token:2}}"
```

- `{{resolve:ssm:name:version}}`: plaintext parameters. The version is optional. Without it CloudFormation uses the latest value at each stack operation.
- `{{resolve:ssm-secure:name:version}}`: `SecureString` parameters. Allowed only in a fixed list of resource properties, mostly passwords.
- `{{resolve:secretsmanager:secret-id:SecretString:json-key:version-stage:version-id}}`: secrets. Without a stage or ID it resolves `AWSCURRENT`.
- CloudFormation stores the reference string, never the resolved secure value. Drift detection does not cover dynamic references.
- Dynamic references are not resolved in `AWS::CloudFormation::Init` metadata or EC2 `UserData`.
- A template parameter of type `AWS::SSM::Parameter::Value<String>` is the other way to read a plaintext parameter.
- A template `NoEcho` parameter hides a value in the console but still requires someone to supply it. Dynamic references are the preferred answer.
- See [AWS CloudFormation](../developer-tools/cloudformation.md).

**CodeBuild.** Map values in `buildspec.yml`. CodeBuild resolves them before the build and masks them in logs.

```yaml
version: 0.2
env:
  parameter-store:
    API_URL: /shop/prod/api/url
  secrets-manager:
    DB_PASSWORD: prod/orders/db:password
phases:
  build:
    commands:
      - ./run-migrations.sh
```

- Secrets Manager format: `secret-id:json-key:version-stage:version-id`.
- The CodeBuild service role needs `ssm:GetParameters` or `secretsmanager:GetSecretValue`.
- Plain `env: variables:` values appear in plaintext in the console and CLI. Never put secrets there.
- See [AWS CodeBuild](../developer-tools/codebuild.md).

**Elastic Beanstalk.** Platform versions released on or after March 26, 2025 support environment secrets: environment variables whose value is the ARN of a secret or parameter.

```yaml
option_settings:
  aws:elasticbeanstalk:application:environmentsecrets:
    DB_PASSWORD: arn:aws:secretsmanager:eu-west-1:111122223333:secret:prod/orders/db-AbCdEf
    API_URL: arn:aws:ssm:eu-west-1:111122223333:parameter/shop/prod/api/url
```

- Values are fetched when instances bootstrap. After a rotation you must refresh the environment yourself with `UpdateEnvironment` or `RestartAppServer`.
- Platform versions released on or after January 13, 2026 can extract one top-level JSON key by appending `:json-key` to the secret ARN.
- The EC2 instance profile needs `secretsmanager:GetSecretValue` or `ssm:GetParameter`, plus `kms:Decrypt`.
- On older platform versions, call the SDK from the application or from an `.ebextensions` script.
- See [AWS Elastic Beanstalk](../compute/elastic-beanstalk.md).

### Lambda environment variable encryption

- Lambda always encrypts environment variables at rest with KMS. The default is an AWS managed key. You can choose a customer managed key per function.
- Lambda decrypts them when the execution environment starts, so the code sees plaintext. Anyone with `lambda:GetFunctionConfiguration` (and key access) can read the values in the console or API.
- For stronger protection, enable the console "helpers for encryption in transit". The value is encrypted client-side with a customer managed key, stored as ciphertext, and the function code calls `kms:Decrypt` at run time. The execution role needs `kms:Decrypt`.
- The total size of all environment variables is limited to 4 KB.
- Use environment variables for non-secret configuration such as table names, or for the name of a secret. Keep the secret itself in Secrets Manager or a `SecureString`. See [AWS Lambda](../compute/lambda.md) and [AWS KMS](kms.md).

### Why hardcoded secrets are the wrong answer

- Source code is copied to repositories, build logs, artifacts, container images, and laptops. A secret in code leaks with every copy.
- Rotation requires a code change and a redeploy.
- There is no audit trail of who read the value and no per-environment separation.
- Access cannot be limited with IAM.

The same reasons rule out secrets in plaintext environment variables, AMIs, user data, `Dockerfile` instructions, and CloudFormation template defaults.

## Integrations and patterns

- **Database credentials.** Let RDS or Aurora manage the master password in Secrets Manager, and have the application read the secret at start and on authentication failure.
- **RDS Proxy.** Reads database credentials from Secrets Manager and lets applications authenticate with IAM. It does not support the alternating users rotation strategy.
- **Environment-specific configuration.** One parameter path per environment, read with `GetParametersByPath`. For feature flags and validated, gradually deployed configuration use [AWS AppConfig](../developer-tools/appconfig.md).
- **Amazon EKS.** The AWS Secrets and Configuration Provider for the Secrets Store CSI Driver mounts secrets and parameters as files in pods.
- **EventBridge.** Parameter Store emits events on parameter changes and policy notifications. Secrets Manager events arrive through CloudTrail and native events.
- **CloudFormation.** `AWS::SecretsManager::Secret` with `GenerateSecretString` creates a random password that no person ever sees.

## Security

- Scope IAM policies to specific secret ARNs or parameter paths. Avoid `Resource: "*"` on `secretsmanager:GetSecretValue`.
- With a customer managed key, the reader also needs `kms:Decrypt` on that key. With the AWS managed keys (`aws/secretsmanager`, `aws/ssm`), permission to the service is enough inside the account.
- Use a customer managed key for cross-account access, for key policy control, and for a CloudTrail record tied to your own key.
- Use resource policies on secrets for cross-account access. Advanced parameters are shared through AWS RAM.
- Use interface VPC endpoints for `secretsmanager` and `ssm` from private subnets.
- Turn on rotation. A stored secret that never changes is only slightly better than a hardcoded one.
- Do not log secret values. CodeBuild masks them, but application code must take care.

## Monitoring and troubleshooting

- **`AccessDeniedException` on `GetSecretValue` or `GetParameter`.** Missing IAM permission, missing `kms:Decrypt` on a customer managed key, or a cross-account call without a resource policy.
- **`ResourceNotFoundException` (Secrets Manager), `ParameterNotFound` (Parameter Store).** Wrong name, wrong Region, or the requested version stage does not exist.
- **`InvalidRequestException`: secret is marked for deletion.** Restore it with `RestoreSecret` or wait for the window to end before reusing the name.
- **`DecryptionFailure`.** Secrets Manager cannot use the KMS key (disabled key or missing permission).
- **`SecureString` returns ciphertext.** `WithDecryption` was not set.
- **`ThrottlingException` or `Rate exceeded`.** Too many calls. Cache values, use the Lambda extension, batch calls, or enable Parameter Store higher throughput.
- **Rotation fails or hangs with an `AWSPENDING` version left behind.** The rotation function cannot reach the database or the Secrets Manager endpoint (VPC without endpoint or NAT), or it lacks permissions. Check its CloudWatch logs, fix the network, remove the `AWSPENDING` label, and retry.
- **Application fails right after rotation.** It cached the old password. Refresh the secret on authentication errors, or use the alternating users strategy.
- **ECS task stops with `ResourceInitializationError: unable to pull secrets`.** The task execution role lacks permission, or the task has no network path to the service.
- CloudTrail records `GetSecretValue`, `GetParameter`, and all changes, including the calling principal. See [AWS CloudTrail](../observability/cloudtrail.md).

## DVA-C03 notes

- DVA-C03 skill 2.2.7, "use secret management services to secure sensitive data", carries over DVA-C02 skill 2.3.3. The separate DVA-C02 skill 2.3.2, "encrypt environment variables that contain sensitive data", is not listed on its own any more. It is covered by the merged Task 2.2 and by skill 1.2.2 on Lambda environment variables.
- DVA-C03 skill 3.1.4 names AWS AppConfig, Systems Manager Parameter Store, and Secrets Manager together as the services for environment-specific application configuration.
- Changes since most DVA-C02 material was written: managed rotation (no Lambda function) for RDS, Aurora, Redshift, and DocumentDB master passwords, managed external secrets for partner credentials, `BatchGetSecretValue`, the 4-hour minimum rotation interval, cross-account sharing of advanced parameters through AWS RAM, the Parameter Store higher throughput figures, and Elastic Beanstalk environment secrets (2025).

## Facts and numbers

| Item                                   | Value                                              | Notes                           |
| -------------------------------------- | -------------------------------------------------- | ------------------------------- |
| Secret value size                      | 65,536 bytes                                       | Fixed                           |
| Secrets per Region                     | 500,000                                            | Fixed                           |
| Versions per secret                    | 100                                                | Unlabeled versions are pruned   |
| Staging labels per secret              | 20                                                 | Fixed                           |
| Secret resource policy size            | 20,480 characters                                  | Fixed                           |
| Shortest rotation interval             | 4 hours                                            | Longest is 999 days             |
| Secret deletion recovery window        | 7 to 30 days                                       | Default 30                      |
| `BatchGetSecretValue`                  | 20 secrets per call                                | 100 calls per second            |
| `GetSecretValue` rate                  | 10,000 per second                                  | Per Region                      |
| Secrets Manager price                  | $0.40 per secret per month, $0.05 per 10,000 calls | Replicas count as secrets       |
| Parameter value size                   | 4 KB standard, 8 KB advanced                       | Larger values: Secrets Manager  |
| Parameters per Region                  | 10,000 standard, 100,000 advanced                  | Per account                     |
| Parameter hierarchy depth              | 15 levels                                          | Fixed                           |
| Parameter versions                     | 100                                                | Oldest removed first            |
| `GetParameters` names per call         | 10                                                 | Fixed                           |
| `GetParametersByPath` results per call | 10                                                 | Paginate with `NextToken`       |
| Parameter policies per parameter       | 10                                                 | Advanced tier only              |
| Parameter Store default throughput     | 40 TPS                                             | Shared by the three get actions |
| Lambda extension cache TTL             | 300 seconds default                                | Range 0 to 300                  |
| Lambda extension port                  | 2773                                               | Configurable                    |
| Lambda environment variables           | 4 KB total                                         | Hard limit                      |

## Exam traps and tips

- **Database credentials must rotate automatically every 30 days with the least effort.** Secrets Manager with rotation. Parameter Store has no rotation.
- **Store non-sensitive configuration at no extra cost.** Parameter Store standard tier. Secrets Manager costs $0.40 per secret per month.
- **Store a password encrypted at the lowest cost, with no rotation need.** Parameter Store `SecureString`, standard tier.
- **A Lambda function calls Secrets Manager on every invocation and is slow or throttled.** Cache the value outside the handler, or use the AWS Parameters and Secrets Lambda Extension.
- **A secret must be readable from a second account.** Resource policy on the secret, plus a customer managed KMS key shared in its key policy. The default `aws/secretsmanager` key blocks this.
- **Load all settings for one environment in a single call.** `GetParametersByPath` on `/app/prod` with `Recursive` and `WithDecryption`.
- **A CloudFormation template needs a database password without exposing it.** `{{resolve:secretsmanager:...}}` or `{{resolve:ssm-secure:...}}`. A plaintext parameter default is the distractor.
- **ECS containers need a secret as an environment variable.** `secrets` with `valueFrom` in the task definition, and permissions on the task execution role. `environment` with a plaintext value is the distractor.
- **A CodeBuild project needs a Docker Hub password.** `env: secrets-manager:` (or `parameter-store:`) in the buildspec. `env: variables:` exposes it.
- **Rotation works in a test but fails for a database in a private subnet.** The rotation Lambda function needs the same VPC access as the database and a route to Secrets Manager.
- **A parameter must be reviewed or deleted after a date.** Advanced parameter with an `Expiration` or `NoChangeNotification` policy.
- **A secret must be available in a second Region for disaster recovery.** Replicate the secret. Rotation on the primary updates the replica.
- **Encrypt a Lambda environment variable so that console users cannot read it.** Customer managed key plus encryption helpers, with `kms:Decrypt` in the code. Better still, move the value to Secrets Manager.
- **A value larger than 4 KB must be stored in Parameter Store.** Advanced tier (8 KB). Above that, use Secrets Manager (64 KB) or S3.

## Compared with

| Aspect                       | Secrets Manager          | Parameter Store                        |
| ---------------------------- | ------------------------ | -------------------------------------- |
| Main purpose                 | Credentials and keys     | Configuration and simple secrets       |
| Automatic rotation           | Yes, Lambda or managed   | No                                     |
| Encryption                   | Always (KMS)             | Optional (`SecureString`)              |
| Maximum size                 | 64 KB                    | 4 KB standard, 8 KB advanced           |
| Cost                         | Per secret and per call  | Standard free, advanced per parameter  |
| Cross-account access         | Resource policy          | AWS RAM, advanced tier only            |
| Multi-Region replication     | Yes                      | No                                     |
| Hierarchies and path queries | Names only               | Yes, `GetParametersByPath`             |
| Random password generation   | Yes                      | No                                     |
| Versions                     | Staging labels           | Numbered versions and labels, 100 kept |
| CloudFormation reference     | `resolve:secretsmanager` | `resolve:ssm`, `resolve:ssm-secure`    |

Related choices: [AWS AppConfig](../developer-tools/appconfig.md) for feature flags and validated configuration rollouts, Lambda environment variables for non-secret settings, and [AWS KMS](kms.md) directly only when you manage ciphertext yourself.

## References

- [What is AWS Secrets Manager?](https://docs.aws.amazon.com/secretsmanager/latest/userguide/intro.html)
- [What is in a Secrets Manager secret, including versions](https://docs.aws.amazon.com/secretsmanager/latest/userguide/whats-in-a-secret.html)
- [Rotation by Lambda function](https://docs.aws.amazon.com/secretsmanager/latest/userguide/rotate-secrets_lambda.html)
- [Lambda rotation functions and the four steps](https://docs.aws.amazon.com/secretsmanager/latest/userguide/rotate-secrets_lambda-functions.html)
- [Rotation schedules](https://docs.aws.amazon.com/secretsmanager/latest/userguide/rotate-secrets_schedule.html)
- [Managed rotation for Secrets Manager secrets](https://docs.aws.amazon.com/secretsmanager/latest/userguide/rotate-secrets_managed.html)
- [Managed external secrets](https://docs.aws.amazon.com/secretsmanager/latest/userguide/managed-external-secrets.html)
- [Troubleshoot Secrets Manager rotation](https://docs.aws.amazon.com/secretsmanager/latest/userguide/troubleshoot_rotation.html)
- [Access Secrets Manager secrets from a different account](https://docs.aws.amazon.com/secretsmanager/latest/userguide/auth-and-access_examples_cross.html)
- [Replicate Secrets Manager secrets across Regions](https://docs.aws.amazon.com/secretsmanager/latest/userguide/replicate-secrets.html)
- [Delete a Secrets Manager secret](https://docs.aws.amazon.com/secretsmanager/latest/userguide/manage_delete-secret.html)
- [Secrets Manager quotas](https://docs.aws.amazon.com/secretsmanager/latest/userguide/reference_limits.html)
- [AWS Secrets Manager pricing](https://aws.amazon.com/secrets-manager/pricing/)
- [AWS Systems Manager Parameter Store](https://docs.aws.amazon.com/systems-manager/latest/userguide/systems-manager-parameter-store.html)
- [Choosing parameter tiers in Parameter Store](https://docs.aws.amazon.com/systems-manager/latest/userguide/parameter-store-advanced-parameters.html)
- [Working with parameter hierarchies](https://docs.aws.amazon.com/systems-manager/latest/userguide/sysman-paramstore-hierarchies.html)
- [Assigning parameter policies](https://docs.aws.amazon.com/systems-manager/latest/userguide/parameter-store-policies.html)
- [Referencing Secrets Manager secrets from Parameter Store parameters](https://docs.aws.amazon.com/systems-manager/latest/userguide/integration-ps-secretsmanager.html)
- [Parameter Store throughput](https://docs.aws.amazon.com/systems-manager/latest/userguide/parameter-store-throughput.html)
- [How Parameter Store uses AWS KMS](https://docs.aws.amazon.com/systems-manager/latest/userguide/secure-string-parameter-kms-encryption.html)
- [Using Parameter Store parameters in Lambda functions (extension)](https://docs.aws.amazon.com/systems-manager/latest/userguide/ps-integration-lambda-extensions.html)
- [Use Secrets Manager secrets in Lambda functions](https://docs.aws.amazon.com/lambda/latest/dg/with-secrets-manager.html)
- [Securing Lambda environment variables](https://docs.aws.amazon.com/lambda/latest/dg/configuration-envvars-encryption.html)
- [Pass Secrets Manager secrets through Amazon ECS environment variables](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/secrets-envvar-secrets-manager.html)
- [Pass Systems Manager parameters through Amazon ECS environment variables](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/secrets-envvar-ssm-paramstore.html)
- [CloudFormation dynamic references](https://docs.aws.amazon.com/AWSCloudFormation/latest/UserGuide/dynamic-references.html)
- [CodeBuild build specification reference](https://docs.aws.amazon.com/codebuild/latest/userguide/build-spec-ref.html)
- [Elastic Beanstalk environment secrets as environment variables](https://docs.aws.amazon.com/elasticbeanstalk/latest/dg/AWSHowTo.secrets.env-vars.html)
- [Password management with Amazon RDS and AWS Secrets Manager](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/rds-secrets-manager.html)
