---
title: AWS CLI and SDKs
category: developer-tools
subjects: [AWS CLI, AWS SDKs, AWS CloudShell]
outline: ["1.1.3", "1.1.5", "1.1.7", "2.1.3", "2.1.5", "4.3.1"]
priority: medium
last_verified: 2026-12-24
---

# AWS CLI and SDKs

The AWS CLI and the AWS SDKs are the programmatic entry points to every AWS API. Both find credentials through a provider chain, sign each request with Signature Version 4, and retry transient failures. Exam questions ask where credentials come from, why a call fails (`SignatureDoesNotMatch`, throttling, timeouts on large lists), and how to page, filter, and retry correctly.

## Core concepts

- **AWS CLI.** A command line tool that maps one command to one API action, for example `aws s3api list-objects-v2` calls `ListObjectsV2`. Version 2 is current. Version 1 entered maintenance mode on 2026-08-05 and reaches end of support on 2027-07-15.
- **AWS SDK.** A language library (Python Boto3, JavaScript v3, Java 2.x, .NET, Go v2, and others) that wraps the same APIs and adds retries, pagination, waiters, and serialization.
- **Shared config and credentials files.** `~/.aws/config` holds settings and profiles. `~/.aws/credentials` holds access keys. The CLI and all SDKs read both.
- **Named profile.** A named set of settings and credentials. Select it with `--profile name` or the `AWS_PROFILE` environment variable.
- **Credential provider chain.** The ordered list of places the CLI or an SDK searches for credentials. The search stops at the first source that returns credentials.
- **Signature Version 4 (SigV4).** The signing protocol that authenticates every AWS API request with a hash-based signature derived from the secret access key.
- **IMDS.** The EC2 Instance Metadata Service at `169.254.169.254`. It hands the temporary credentials of the instance profile role to code on the instance.
- **CloudShell.** A browser-based shell in the console, already authenticated with the credentials of the signed-in console user.

## Features and configuration

### `aws configure` and the shared files

`aws configure` prompts for four values: access key ID, secret access key, default Region, and default output format. It writes the keys to `~/.aws/credentials` and the Region and output format to `~/.aws/config`.

```ini
# ~/.aws/credentials
[default]
aws_access_key_id = AKIAIOSFODNN7EXAMPLE
aws_secret_access_key = wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY

[dev]
aws_access_key_id = AKIAI44QH8DHBEXAMPLE
aws_secret_access_key = je7MtGbClwBF/2Zp9Utk/h3yCo8nvbEXAMPLEKEY
```

```ini
# ~/.aws/config
[default]
region = eu-west-1
output = json

[profile dev]
region = us-east-1

[profile prod-admin]
role_arn = arn:aws:iam::111122223333:role/Admin
source_profile = dev
mfa_serial = arn:aws:iam::444455556666:mfa/alice
```

- The config file uses `[profile name]` section headers. The credentials file uses `[name]` only.
- A profile with `role_arn` and `source_profile` makes the CLI call `sts:AssumeRole` and cache the temporary credentials. On EC2 or ECS, use `credential_source = Ec2InstanceMetadata` or `EcsContainer` instead of `source_profile`.
- Useful commands: `aws configure --profile dev`, `aws configure list`, `aws configure set region us-east-1`, `aws configure sso` followed by `aws sso login` (IAM Identity Center), and `aws sts get-caller-identity` to see which identity is active.
- `aws login` (CLI 2.32.0 or later) signs in with console credentials through the browser and stores short-term credentials that refresh for up to 12 hours. AWS now lists it as the recommended option for IAM users and root. An IAM user or role needs the `SignInLocalDevelopmentAccess` managed policy. Root needs no extra permission.

### Environment variables

| Variable                                         | Purpose                                         |
| ------------------------------------------------ | ----------------------------------------------- |
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`     | Long-term or temporary access key pair          |
| `AWS_SESSION_TOKEN`                              | Required with temporary credentials from STS    |
| `AWS_REGION`, `AWS_DEFAULT_REGION`               | Region for requests                             |
| `AWS_PROFILE`                                    | Profile to use                                  |
| `AWS_DEFAULT_OUTPUT`                             | Output format                                   |
| `AWS_CONFIG_FILE`, `AWS_SHARED_CREDENTIALS_FILE` | Non-default file locations                      |
| `AWS_RETRY_MODE`, `AWS_MAX_ATTEMPTS`             | Retry settings                                  |
| `AWS_ENDPOINT_URL`, `AWS_ENDPOINT_URL_<SERVICE>` | Custom endpoint for all services or one service |

Setting precedence for the CLI is: command line option, then environment variable, then profile setting. For the Region that means `--region`, then `AWS_REGION`, then `AWS_DEFAULT_REGION`, then `region` in the profile.

### Credential provider chain

The AWS CLI resolves credentials in this order:

1. Command line options (`--profile`, `--region`, `--output`).
2. Environment variables.
3. Assume role (profile with `role_arn`).
4. Assume role with web identity (profile with `role_arn` and `web_identity_token_file`).
5. IAM Identity Center (`aws sso login`).
6. Credentials file (`~/.aws/credentials`).
7. Custom process (`credential_process`).
8. Config file (`~/.aws/config`).
9. Container credentials (ECS task role, EKS Pod Identity).
10. EC2 instance profile credentials through IMDS.

Each SDK has its own chain, but the pattern is the same: credentials set explicitly in code win, then environment variables (Java also checks system properties), then web identity and the shared files, then container credentials, and the EC2 instance profile last. SDKs refresh temporary credentials from these providers automatically.

The practical rule: never put access keys in code. On AWS compute, attach a role (instance profile, ECS task role, Lambda execution role) and let the chain find it. A stray `AWS_ACCESS_KEY_ID` in the environment overrides the role, which explains many "wrong permissions" scenarios.

### IMDS credentials on EC2

Code on an instance reads role credentials from `http://169.254.169.254/latest/meta-data/iam/security-credentials/<role-name>`. The response contains `AccessKeyId`, `SecretAccessKey`, `Token`, and `Expiration`. IMDSv2 requires a session token first:

```bash
TOKEN=$(curl -X PUT "http://169.254.169.254/latest/api/token" \
  -H "X-aws-ec2-metadata-token-ttl-seconds: 21600")
curl -H "X-aws-ec2-metadata-token: $TOKEN" \
  http://169.254.169.254/latest/meta-data/iam/security-credentials/
```

Set `HttpTokens` to `required` to enforce IMDSv2. The default hop limit for the `PUT` response is 1, so a container on the instance needs a hop limit of 2. See [EC2](../compute/ec2.md).

### SigV4 request signing

The CLI and SDKs sign for you. To sign by hand you:

1. Build a canonical request (method, URI, query string, headers, signed headers, payload hash).
2. Build the string to sign (algorithm, timestamp, credential scope, hash of the canonical request).
3. Derive the signing key from the secret access key, date, Region, service, and the literal `aws4_request`.
4. Compute the signature with HMAC-SHA256 and add it to the request.

The signature travels in one of two places:

- The `Authorization` HTTP header (the normal case).
- Query string parameters such as `X-Amz-Signature`, `X-Amz-Credential`, and `X-Amz-Expires` (presigned URLs, see [S3](../storage/s3.md)).

```http
Authorization: AWS4-HMAC-SHA256 Credential=AKIAIOSFODNN7EXAMPLE/20261125/us-east-1/s3/aws4_request, SignedHeaders=host;x-amz-date, Signature=fe5f80f77d5fa3beca038a248ff027d0445342fe2855ddc963176630326f1024
```

Temporary credentials add the `X-Amz-Security-Token` header. SigV4a (`AWS4-ECDSA-P256-SHA256`) signs requests that are valid in more than one Region.

### Pagination

By default the CLI follows pagination tokens and returns all items, calling the API once per page.

| Option             | Effect                                                                    |
| ------------------ | ------------------------------------------------------------------------- |
| `--page-size`      | Items requested per API call. Same total output, more calls               |
| `--max-items`      | Total items returned to you. Output includes `NextToken` when more remain |
| `--starting-token` | The `NextToken` from the previous command, to continue                    |
| `--no-paginate`    | Only the first page, one API call                                         |

```bash
aws s3api list-objects-v2 --bucket amzn-s3-demo-bucket --page-size 100 --max-items 500
aws s3api list-objects-v2 --bucket amzn-s3-demo-bucket --max-items 500 --starting-token eyJNYXJrZXIiOiBudWxs
```

SDKs expose **paginators** that hide the token loop, for example `client.get_paginator('list_objects_v2').paginate(Bucket=...)` in Boto3 or `paginateListObjectsV2` in JavaScript v3. Without a paginator you must loop on `NextToken`, `LastEvaluatedKey`, or the service-specific marker yourself.

### `--query`, `--filter`, and `--output`

- `--query` takes a JMESPath expression and filters on the client, after the full response arrives. It does not reduce API calls or data transfer.
- Service-side parameters such as `--filters` (EC2) or `--filter-expression` filter on the server.
- `--output` accepts `json` (default), `yaml`, `yaml-stream`, `text`, `table`, and `off`.

```bash
aws ec2 describe-instances \
  --filters "Name=instance-state-name,Values=running" \
  --query "Reservations[].Instances[].{Id:InstanceId,Type:InstanceType}" \
  --output table
```

### `--dry-run` and decoding authorization failures

- `--dry-run` (EC2 commands) checks permissions without making the change. With permission the call returns the error `DryRunOperation`. Without it the call returns `UnauthorizedOperation`.
- Some failures return an encoded message. Decode it with `aws sts decode-authorization-message --encoded-message <value>`. The caller needs the `sts:DecodeAuthorizationMessage` permission.

### Retries and exponential backoff

SDKs retry automatically. The delay doubles with each attempt (exponential backoff) and a random factor (jitter) spreads clients apart so they do not retry in lockstep.

| Retry mode | Behavior                                                                                                       |
| ---------- | -------------------------------------------------------------------------------------------------------------- |
| `standard` | Default in CLI v2 and current SDKs. 3 total attempts, backoff capped at 20 seconds, retry quota (token bucket) |
| `adaptive` | Standard plus a client-side rate limiter that can delay the first request. For a single throttled resource     |
| `legacy`   | Older per-SDK handler. CLI v1 default, 5 total attempts                                                        |

Configure with `retry_mode` and `max_attempts` in the config file, `AWS_RETRY_MODE` and `AWS_MAX_ATTEMPTS`, or in client code. `max_attempts` counts the first call, so `1` disables retries.

What gets retried:

- Throttling errors: `ThrottlingException`, `Throttling`, `TooManyRequestsException`, `ProvisionedThroughputExceededException`, `RequestLimitExceeded`, `SlowDown`.
- Transient errors: `RequestTimeout`, connection errors, and HTTP `500`, `502`, `503`, `504`.
- Not retried: other `4xx` client errors such as `AccessDeniedException`, `ValidationException`, and `ResourceNotFoundException`. Fix the request instead.

When you call an API without an SDK, or the SDK retries run out, implement backoff with jitter yourself. Make retried writes idempotent, for example with a client token.

### Waiters

A waiter polls a describe call until a resource reaches a state, then returns or times out.

```bash
aws cloudformation wait stack-create-complete --stack-name my-stack
aws ec2 wait instance-running --instance-ids i-1234567890abcdef0
```

In Boto3: `client.get_waiter('table_exists').wait(TableName='Orders')`. Use a waiter instead of a hand-written `sleep` loop.

### Regional endpoints

- Most services are Regional: `https://<service>.<region>.amazonaws.com`. A request reaches only the Region in its endpoint, and the SigV4 credential scope must name the same Region.
- A few services use global endpoints (IAM, CloudFront, Route 53). STS has a global endpoint and Regional endpoints. Current major versions (AWS CLI v2, SDK for Java 2.x, JavaScript v3, Go v2, .NET 4.x) call the Regional STS endpoint and do not support the `sts_regional_endpoints` setting. AWS CLI v1, Java 1.x, JavaScript v2, and Go v1 default to `legacy`, the global endpoint. Where the setting exists, set `sts_regional_endpoints = regional` (or `AWS_STS_REGIONAL_ENDPOINTS`).
- Override the endpoint with `--endpoint-url`, `endpoint_url` in a profile, or `AWS_ENDPOINT_URL`. This is how you point at DynamoDB Local, a VPC interface endpoint, or a FIPS endpoint.

### Serialization and deserialization

The SDK converts language objects to the wire format of each service and back. What a developer still handles:

- **Payloads you own.** SQS and SNS message bodies, Kinesis records, and S3 objects are strings or bytes. Your code serializes objects (usually `JSON.stringify` or `json.dumps`) and the consumer parses them.
- **Binary data.** Blob parameters travel base64-encoded. SDKs encode and decode for you. CLI v2 expects base64 input for blobs by default (`cli_binary_format`), and `fileb://` reads raw bytes from a file.
- **Encoded payloads in events.** Kinesis record `data` arrives base64-encoded in Lambda events, and API Gateway sets `isBase64Encoded` for binary bodies. Decode before parsing.
- **DynamoDB items.** The low-level API uses typed attribute values such as `{"S": "abc"}` and `{"N": "42"}`. Use the document client (`DynamoDBDocumentClient` in `@aws-sdk/lib-dynamodb`), `marshall` and `unmarshall` from `@aws-sdk/util-dynamodb`, the Boto3 `Table` resource, or the Java Enhanced Client to map native types. See [DynamoDB](../database/dynamodb.md).
- **Lambda.** The runtime deserializes the JSON event into a language object and serializes the return value. Non-JSON-serializable return values fail the invocation. See [Lambda](../compute/lambda.md).

### Connection pools and thread pools

Skill 4.3.1 names thread pool management and connection pooling. Both limit how many calls an application makes at the same time.

- **Connection pool.** An SDK client keeps open HTTPS connections and reuses them. A request that finds no free connection waits in a queue. Create one client per service and share it. A new client per request opens new connections and repeats the TLS handshake.
- **Thread pool.** A fixed set of worker threads that run tasks from a queue. It caps the parallel work of one process.
- **Size the two together.** Worker threads beyond the connection pool size wait for a connection. In the AWS SDK for Java, that shows up as a timeout while waiting for a connection from the pool. Raise the pool size or lower the thread count.
- **Size against the downstream limit.** The number of instances or tasks multiplied by the pool size must stay below what the target accepts, for example `max_connections` of a database. For databases, [RDS Proxy](../database/rds-aurora.md) pools connections for many clients.

SDK settings:

| SDK                    | Setting                                            | Behavior                                                                                    |
| ---------------------- | -------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| JavaScript v3, Node.js | `maxSockets` on the request handler agent          | Maximum connections per origin. Extra requests queue. TCP connections are reused by default |
| Python (Boto3)         | `max_pool_connections` in `botocore.config.Config` | Maximum connections kept in the pool                                                        |
| Java 2.x, sync client  | `maxConnections` on the HTTP client builder        | Each call blocks its thread until the response arrives                                      |
| Java 2.x, async client | `FUTURE_COMPLETION_EXECUTOR`                       | Non-blocking I/O on a few Netty threads. You can supply your own thread pool executor       |

On the default Lambda compute type, one execution environment runs one invocation at a time, so a thread pool only helps parallel I/O inside one invocation. Lambda Managed Instances run several invocations in one environment, so code there must be thread-safe. Create SDK clients and database connections outside the handler, so that warm invocations reuse them. Each environment holds its own connections, so high concurrency multiplies database connections. See [Lambda](../compute/lambda.md).

### CloudShell

CloudShell runs on Amazon Linux 2023 with the AWS CLI, SAM CLI, CDK, and common runtimes installed. It uses the console user's credentials, so there are no access keys to configure. It has no additional charge. A CloudShell VPC environment can reach private resources but has no persistent storage.

## Integrations and patterns

- **Roles on compute.** EC2 instance profile, ECS task role, and Lambda execution role all reach the SDK through the provider chain. No configuration in code.
- **Cross-account access.** A profile with `role_arn` plus `source_profile`, or `sts:AssumeRole` in code. See [STS](../security/sts.md).
- **CI/CD.** CodeBuild exposes its service role through container credentials, so `aws` commands in a `buildspec.yml` need no keys. See [CodeBuild](codebuild.md).
- **Local testing.** Point the SDK at a local endpoint with `endpoint_url` (DynamoDB Local, `sam local start-lambda`). See [SAM](sam.md).

## Security

- Prefer short-term credentials: roles, IAM Identity Center, or `aws login`. Long-term IAM user access keys are the last resort.
- Access keys in `~/.aws/credentials` are plaintext. Never commit them, and never bake them into an AMI or container image.
- Every signed request is tied to the principal that owns the key. IAM policies on that principal decide the outcome. See [IAM](../security/iam.md).
- Require IMDSv2 to block SSRF-style credential theft from instances.
- CloudTrail records API calls made through the CLI and SDKs, including the access key ID and user agent. See [CloudTrail](../observability/cloudtrail.md).

## Monitoring and troubleshooting

| Symptom                                                | Cause                                                | Fix                                                                 |
| ------------------------------------------------------ | ---------------------------------------------------- | ------------------------------------------------------------------- |
| `Unable to locate credentials`                         | No source in the chain returned credentials          | Run `aws configure` or `aws login`, set a profile, or attach a role |
| `SignatureDoesNotMatch` (HTTP 403)                     | Wrong secret key, or a hand-built signature is wrong | Check the key and the canonical request                             |
| `Signature expired: <date> is now earlier than <date>` | Client clock is off by more than the allowed window  | Sync the system clock (NTP)                                         |
| `RequestTimeTooSkewed` from S3                         | Request time and S3 server time differ too much      | Sync the system clock                                               |
| `ExpiredToken` or `ExpiredTokenException`              | Temporary credentials expired                        | Refresh or assume the role again                                    |
| `You must specify a region`                            | No Region from option, environment, or profile       | Set `--region` or `AWS_REGION`                                      |
| `ThrottlingException` after retries                    | Sustained request rate above the quota               | Back off, batch calls, or request a quota increase                  |
| List command times out                                 | Page size too large for the service                  | Lower `--page-size`                                                 |
| `UnauthorizedOperation` with an encoded message        | Missing IAM permission                               | `aws sts decode-authorization-message`                              |

Add `--debug` to any CLI command to see the credential source, the signed request, and each retry.

## DVA-C03 notes

- Serialization and deserialization moved from the DVA-C02 data store task (skill 1.3.5, persistence to a data store) to DVA-C03 skill 1.1.7, reworded as integrating application code with AWS services.
- Retry with backoff is now an explicit example in DVA-C03 skill 1.1.3. DVA-C02 covered it under skills 1.1.5 and 1.1.13.
- AWS CLI and CloudShell are in scope for both versions.
- Current-state changes that older study material misses: CLI v1 is in maintenance mode, `aws login` exists, `standard` is the default retry mode, and the SDK reference documents an updated retry behavior (opt in with `AWS_NEW_RETRIES_2026=true`) that uses a 50 ms base delay for transient errors, 1,000 ms for throttling, and 4 default attempts for DynamoDB.

## Facts and numbers

| Item                                           | Value               | Notes                                                                           |
| ---------------------------------------------- | ------------------- | ------------------------------------------------------------------------------- |
| Default total attempts, `standard` mode        | 3                   | 1 call plus 2 retries                                                           |
| Default total attempts, `legacy` mode (CLI v1) | 5                   | DynamoDB: 10                                                                    |
| Maximum backoff per retry                      | 20 seconds          | `standard` mode                                                                 |
| SigV4 request time window                      | 5 minutes           | Request must arrive within 5 minutes of its timestamp in most cases             |
| Presigned URL maximum lifetime                 | 7 days              | SigV4 with IAM user credentials. Shorter when signed with temporary credentials |
| IMDSv2 session token TTL                       | 1 second to 6 hours | 21,600 seconds maximum                                                          |
| IMDSv2 `PUT` response hop limit                | 1                   | Default. Use 2 for containers                                                   |
| `aws login` credential refresh                 | Up to 12 hours      | CLI 2.32.0 or later                                                             |
| SDK for JavaScript v3 `maxSockets`             | 50                  | Default per origin in Node.js                                                   |
| Boto3 `max_pool_connections`                   | 10                  | Default connection pool size                                                    |
| CloudShell persistent storage                  | 1 GB per Region     | Deleted 120 days after the last session in that Region                          |
| CloudShell inactivity timeout                  | 20 to 30 minutes    | Sessions also end after about 12 hours                                          |
| CloudShell concurrent shells                   | 10 per Region       | Adjustable                                                                      |

## Exam traps and tips

- **A list command against thousands of resources times out.** Use `--page-size` with a smaller number. `--max-items` only limits what is printed, and `--query` filters after the data arrives.
- **Code on EC2 needs AWS access.** Attach an IAM role through an instance profile. The SDK reads it from IMDS. Storing keys in the code, a config file on the AMI, or user data is the wrong answer.
- **An app on EC2 has a role but uses the wrong permissions.** Environment variables or a credentials file sit earlier in the chain and override the instance profile. Remove them.
- **Check whether a user may launch an instance without launching it.** `--dry-run`. `DryRunOperation` means allowed, `UnauthorizedOperation` means denied.
- **An API error contains a long encoded string.** `aws sts decode-authorization-message`, with `sts:DecodeAuthorizationMessage` allowed.
- **Calls to a service fail with `ThrottlingException` during bursts.** Retry with exponential backoff and jitter. The SDK does this already, so raising `max_attempts` or using the SDK instead of raw HTTP calls is the fix.
- **A `400` validation error is retried forever in custom code.** Do not retry client errors. Retry only `5xx` and throttling.
- **Requests fail with a signature expiry error on one server only.** Clock skew on that server.
- **`--query` versus `--filters`.** `--query` is client-side JMESPath. `--filters` is server-side and reduces the response size.
- **Run CLI commands without installing anything or creating access keys.** CloudShell.
- **Requests wait or time out while the service is not throttling, and the application uses many threads with one SDK client.** The connection pool is smaller than the thread pool. Raise the maximum connections of the client or lower the thread count.
- **A function or service creates a new SDK client or database connection for every request.** Create it once and reuse it. In Lambda, create it outside the handler.

## Compared with

| Need                                     | Use                                  | Not                         |
| ---------------------------------------- | ------------------------------------ | --------------------------- |
| Fewer items per API call                 | `--page-size`                        | `--max-items`               |
| Fewer items in the output                | `--max-items` and `--starting-token` | `--page-size`               |
| Server returns less data                 | `--filters` or API filter parameters | `--query`                   |
| Wait for a resource state                | Waiter                               | Fixed `sleep`               |
| Throttled single resource at high volume | `adaptive` retry mode                | Raising `max_attempts` only |

## References

- [Configuring settings for the AWS CLI (precedence order)](https://docs.aws.amazon.com/cli/latest/userguide/cli-chap-configure.html)
- [Authentication and access credentials for the AWS CLI](https://docs.aws.amazon.com/cli/latest/userguide/cli-chap-authentication.html)
- [Configuration and credential file settings in the AWS CLI](https://docs.aws.amazon.com/cli/latest/userguide/cli-configure-files.html)
- [Login for AWS local development using console credentials](https://docs.aws.amazon.com/cli/latest/userguide/cli-configure-sign-in.html)
- [AWS CLI retries](https://docs.aws.amazon.com/cli/latest/userguide/cli-configure-retries.html)
- [Using the pagination options in the AWS CLI](https://docs.aws.amazon.com/cli/latest/userguide/cli-usage-pagination.html)
- [Filtering output in the AWS CLI](https://docs.aws.amazon.com/cli/latest/userguide/cli-usage-filter.html)
- [Setting the output format in the AWS CLI](https://docs.aws.amazon.com/cli/latest/userguide/cli-usage-output-format.html)
- [AWS SDKs and Tools: retry behavior](https://docs.aws.amazon.com/sdkref/latest/guide/feature-retry-behavior.html)
- [AWS SDKs and Tools: standardized credential providers](https://docs.aws.amazon.com/sdkref/latest/guide/standardized-credentials.html)
- [AWS SDKs and Tools: service-specific endpoints](https://docs.aws.amazon.com/sdkref/latest/guide/feature-ss-endpoints.html)
- [AWS SDKs and Tools version lifecycle](https://docs.aws.amazon.com/sdkref/latest/guide/version-support-matrix.html)
- [CLI v1 maintenance mode announcement](https://aws.amazon.com/blogs/developer/cli-v1-maintenance-mode-announcement/)
- [AWS CLI v1 documentation (maintenance mode notice)](https://docs.aws.amazon.com/cli/v1/index.html)
- [AWS Signature Version 4 for API requests](https://docs.aws.amazon.com/IAM/latest/UserGuide/reference_sigv.html)
- [Elements of an AWS API request signature](https://docs.aws.amazon.com/IAM/latest/UserGuide/reference_sigv-signing-elements.html)
- [Troubleshoot Signature Version 4 signing](https://docs.aws.amazon.com/IAM/latest/UserGuide/reference_sigv-troubleshooting.html)
- [Use the Instance Metadata Service to access instance metadata](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/configuring-instance-metadata-service.html)
- [DecodeAuthorizationMessage API reference](https://docs.aws.amazon.com/STS/latest/APIReference/API_DecodeAuthorizationMessage.html)
- [AWS STS common error types (`ExpiredTokenException`)](https://docs.aws.amazon.com/STS/latest/APIReference/CommonErrors.html)
- [Amazon S3 API error codes (`ExpiredToken`, `RequestTimeTooSkewed`)](https://docs.aws.amazon.com/AmazonS3/latest/API/API_Error.html)
- [RunInstances API reference (DryRun parameter)](https://docs.aws.amazon.com/AWSEC2/latest/APIReference/API_RunInstances.html)
- [Service quotas and restrictions for AWS CloudShell](https://docs.aws.amazon.com/cloudshell/latest/userguide/limits.html)
- [Configure maxSockets in Node.js](https://docs.aws.amazon.com/sdk-for-javascript/v3/developer-guide/node-configuring-maxsockets.html)
- [Reuse connections with keep-alive in Node.js](https://docs.aws.amazon.com/sdk-for-javascript/v3/developer-guide/node-reusing-connections.html)
- [Programming asynchronously using the AWS SDK for Java 2.x](https://docs.aws.amazon.com/sdk-for-java/latest/developer-guide/asynchronous.html)
- [Configure the Apache-based HTTP client](https://docs.aws.amazon.com/sdk-for-java/latest/developer-guide/http-configuration-apache.html)
- [Botocore Config reference](https://docs.aws.amazon.com/botocore/latest/reference/config.html)
- [Best practices for working with AWS Lambda functions](https://docs.aws.amazon.com/lambda/latest/dg/best-practices.html)
- [Programming Amazon DynamoDB with JavaScript](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/programming-with-javascript.html)
- [Sharing objects with presigned URLs](https://docs.aws.amazon.com/AmazonS3/latest/userguide/using-presigned-url.html)
