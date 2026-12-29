# Find the bug

20 short files for the DVA-C03 exam: policies, templates, build and deploy files, state machines, event patterns, and function code. Each has exactly one defective line. The application shows the scenario and the code, and you pick the line. The answer block names the line, gives the corrected line, explains why, and links the theory file and the AWS documentation page that decides it.

## BUG-001

A Lambda function reads archived orders from the bucket `orders-archive` with this identity policy on its execution role. The function lists the keys in the bucket without problems. Every `GetObject` call on those keys fails with `AccessDenied`. No bucket policy, SCP, or permissions boundary denies the request.

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "ListArchive",
      "Effect": "Allow",
      "Action": "s3:ListBucket",
      "Resource": "arn:aws:s3:::orders-archive"
    },
    {
      "Sid": "ReadArchivedOrders",
      "Effect": "Allow",
      "Action": "s3:GetObject",
      "Resource": "arn:aws:s3:::orders-archive"
    }
  ]
}
```

<details>
<summary>Answer</summary>

- **Line:** 14
- **Fix:** `"Resource": "arn:aws:s3:::orders-archive/*"`
- **Explanation:** `s3:GetObject` is an object operation, so its `Resource` must be an object ARN, not the bucket ARN. Adding `/*` makes the statement match every object in the bucket. Line 8 has the same bucket ARN but is correct, because `s3:ListBucket` is a bucket operation and needs the bucket ARN.
- **Outline:** 2.1.6
- **Topic:** [AWS Identity and Access Management (IAM)](../theory/security/iam.md)
- **Reference:** [Required permissions for Amazon S3 API operations](https://docs.aws.amazon.com/AmazonS3/latest/userguide/using-with-s3-policy-actions.html)

</details>

## BUG-002

The security team attaches this bucket policy to `invoice-files`. The goal is to reject any request that does not use TLS. Right after the change, every SDK call from the application fails with `403 AccessDenied`, even though the SDK always uses HTTPS.

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "DenyInsecureTransport",
      "Effect": "Deny",
      "Principal": "*",
      "Action": "s3:*",
      "Resource": [
        "arn:aws:s3:::invoice-files",
        "arn:aws:s3:::invoice-files/*"
      ],
      "Condition": {
        "Bool": {
          "aws:SecureTransport": "true"
        }
      }
    }
  ]
}
```

<details>
<summary>Answer</summary>

- **Line:** 15
- **Fix:** `"aws:SecureTransport": "false"`
- **Explanation:** `aws:SecureTransport` is `true` for HTTPS requests and `false` for HTTP requests, so this statement denies exactly the encrypted requests. With `"false"`, the deny applies only to plain HTTP. Line 6 looks suspicious, but a `Deny` effect is the right choice: an explicit deny blocks HTTP even if another statement allows the request.
- **Outline:** 2.2.1
- **Topic:** [Amazon S3 and S3 Glacier](../theory/storage/s3.md)
- **Reference:** [Examples of Amazon S3 bucket policies](https://docs.aws.amazon.com/AmazonS3/latest/userguide/example-bucket-policies.html)

</details>

## BUG-003

This AWS SAM template deploys a function that saves each new order with `PutItem`. The deployment succeeds. Every invocation then fails with `AccessDeniedException` when it writes to the table.

```yaml
AWSTemplateFormatVersion: "2010-09-09"
Transform: AWS::Serverless-2016-10-31

Resources:
  OrdersTable:
    Type: AWS::Serverless::SimpleTable
    Properties:
      PrimaryKey:
        Name: orderId
        Type: String

  SaveOrderFunction:
    Type: AWS::Serverless::Function
    Properties:
      Handler: app.handler
      Runtime: python3.12
      CodeUri: src/
      Environment:
        Variables:
          TABLE_NAME: !Ref OrdersTable
      Policies:
        - DynamoDBReadPolicy:
            TableName: !Ref OrdersTable
```

<details>
<summary>Answer</summary>

- **Line:** 22
- **Fix:** `- DynamoDBCrudPolicy:`
- **Explanation:** The `DynamoDBReadPolicy` template grants only read actions such as `GetItem`, `Query`, and `Scan`, so `PutItem` is denied. `DynamoDBCrudPolicy` adds the write actions, including `PutItem` and `UpdateItem` (`DynamoDBWritePolicy` would also work for a write-only function). Line 23 is fine: the policy template expects the table name, and `!Ref` on a `SimpleTable` returns the table name.
- **Outline:** 2.1.6
- **Topic:** [AWS Serverless Application Model (AWS SAM)](../theory/developer-tools/sam.md)
- **Reference:** [AWS SAM policy template list](https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/serverless-policy-template-list.html)

</details>

## BUG-004

This CloudFormation template creates a bucket and a role that lets a reporting function list the keys in that bucket. As written, the policy of `ReportRole` does not let the function list the keys of the bucket.

```yaml
Resources:
  OrdersBucket:
    Type: AWS::S3::Bucket

  ReportRole:
    Type: AWS::IAM::Role
    Properties:
      AssumeRolePolicyDocument:
        Version: "2012-10-17"
        Statement:
          - Effect: Allow
            Principal:
              Service: lambda.amazonaws.com
            Action: sts:AssumeRole
      Policies:
        - PolicyName: list-orders
          PolicyDocument:
            Version: "2012-10-17"
            Statement:
              - Effect: Allow
                Action: s3:ListBucket
                Resource: !Ref OrdersBucket
```

<details>
<summary>Answer</summary>

- **Line:** 22
- **Fix:** `Resource: !GetAtt OrdersBucket.Arn`
- **Explanation:** For an `AWS::S3::Bucket`, `Ref` returns the bucket name, but a policy `Resource` needs an ARN. `Fn::GetAtt` with the `Arn` attribute returns the bucket ARN, which is the right resource for `s3:ListBucket`. Line 13 is correct: Lambda is the service that assumes an execution role, so its principal belongs in the trust policy.
- **Outline:** 3.3.3
- **Topic:** [AWS CloudFormation](../theory/developer-tools/cloudformation.md)
- **Reference:** [AWS::S3::Bucket](https://docs.aws.amazon.com/AWSCloudFormation/latest/TemplateReference/aws-resource-s3-bucket.html)

</details>

## BUG-005

A CodeBuild project uses a standard image. The team wants CodeBuild to select Node.js 22 first and then run `npm ci` in the same phase. After that, the build phase compiles the code and runs the tests. The `runtime-versions` lines themselves are valid, but the buildspec reference allows them in one phase only.

```yaml
version: 0.2

phases:
  pre_build:
    runtime-versions:
      nodejs: 22
    commands:
      - npm ci
  build:
    commands:
      - npm run build
      - npm test

artifacts:
  files:
    - '**/*'
  base-directory: dist
```

<details>
<summary>Answer</summary>

- **Line:** 4
- **Fix:** `install:`
- **Explanation:** The buildspec reference defines `runtime-versions` only under the `install` phase; `pre_build`, `build`, and `post_build` accept only `run-as`, `on-failure`, `commands`, and `finally`. Renaming the phase to `install` makes the runtime selection valid, and `npm ci` still runs before the build phase. Line 5 is spelled correctly; the key is right, only the phase that holds it is wrong.
- **Outline:** 3.1.1
- **Topic:** [AWS CodeBuild](../theory/developer-tools/codebuild.md)
- **Reference:** [Build specification reference for CodeBuild](https://docs.aws.amazon.com/codebuild/latest/userguide/build-spec-ref.html)

</details>

## BUG-006

This AppSpec file shifts the `live` alias of the `checkout` function from version 7 to version 8 with CodeDeploy. The function `checkoutPreflightCheck` must validate version 8 before any traffic moves to it. The function `checkoutSmokeTest` must run after all traffic has moved.

```yaml
version: 0.0
Resources:
  - checkoutFunction:
      Type: AWS::Lambda::Function
      Properties:
        Name: "checkout"
        Alias: "live"
        CurrentVersion: "7"
        TargetVersion: "8"
Hooks:
  - BeforeInstall: "checkoutPreflightCheck"
  - AfterAllowTraffic: "checkoutSmokeTest"
```

<details>
<summary>Answer</summary>

- **Line:** 11
- **Fix:** `- BeforeAllowTraffic: "checkoutPreflightCheck"`
- **Explanation:** A Lambda deployment supports only two hooks: `BeforeAllowTraffic` and `AfterAllowTraffic`. `BeforeInstall` exists only for EC2/On-Premises and Amazon ECS deployments. `BeforeAllowTraffic` runs before traffic shifts to the new version. Line 1 looks odd, but `0.0` is the expected AppSpec version.
- **Outline:** 3.3.4
- **Topic:** [AWS CodeDeploy](../theory/developer-tools/codedeploy.md)
- **Reference:** [AppSpec 'hooks' section](https://docs.aws.amazon.com/codedeploy/latest/userguide/reference-appspec-file-structure-hooks.html)

</details>

## BUG-007

This task definition runs an API on Fargate. The application inside the container listens on port 8080, and the team wants a port mapping that the PortMapping API reference accepts for the `awsvpc` network mode.

```json
{
  "family": "orders-api",
  "networkMode": "awsvpc",
  "requiresCompatibilities": ["FARGATE"],
  "cpu": "512",
  "memory": "1024",
  "executionRoleArn": "arn:aws:iam::111122223333:role/ecsTaskExecutionRole",
  "containerDefinitions": [
    {
      "name": "api",
      "image": "111122223333.dkr.ecr.eu-west-1.amazonaws.com/orders-api:1.4.2",
      "essential": true,
      "portMappings": [
        {
          "containerPort": 8080,
          "hostPort": 80,
          "protocol": "tcp"
        }
      ]
    }
  ]
}
```

<details>
<summary>Answer</summary>

- **Line:** 16
- **Fix:** `"hostPort": 8080,`
- **Explanation:** With the `awsvpc` network mode, the PortMapping API reference says that `hostPort` must be left blank or set to the same value as `containerPort`. Setting it to 8080, or removing the line, gives a valid mapping. Line 3 is fine: Fargate tasks use the `awsvpc` network mode, so it is not the cause.
- **Outline:** 3.3.2
- **Topic:** [Amazon ECS and AWS Fargate](../theory/containers/ecs-fargate.md)
- **Reference:** [PortMapping](https://docs.aws.amazon.com/AmazonECS/latest/APIReference/API_PortMapping.html)

</details>

## BUG-008

This function increments a view counter stored in the `count` attribute of a DynamoDB item. A teammate already added a name placeholder for the attribute. Every call still fails with a `ValidationException`.

```python
import os

import boto3

table = boto3.resource("dynamodb").Table(os.environ["TABLE_NAME"])


def handler(event, context):
    page_id = event["pageId"]
    response = table.update_item(
        Key={"pageId": page_id},
        UpdateExpression="SET count = count + :inc",
        ExpressionAttributeNames={"#c": "count"},
        ExpressionAttributeValues={":inc": 1},
        ReturnValues="UPDATED_NEW",
    )
    return {"pageId": page_id, "views": int(response["Attributes"]["count"])}
```

<details>
<summary>Answer</summary>

- **Line:** 12
- **Fix:** `UpdateExpression="SET #c = #c + :inc",`
- **Explanation:** `COUNT` is a DynamoDB reserved word, so the expression cannot use `count` as an attribute name directly. The fix uses the `#c` placeholder in place of the reserved word. Line 13 is correct as it is: it defines `#c`, and only the expression failed to use it.
- **Outline:** 1.1.5
- **Topic:** [Amazon DynamoDB](../theory/database/dynamodb.md)
- **Reference:** [Reserved words in DynamoDB](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/ReservedWords.html)

</details>

## BUG-009

The `Orders` table has `customerId` as its partition key and `orderDate` (an ISO 8601 string) as its sort key. This function should return one customer's orders for a month, for example `month="2026-11"`. Every call fails with a `ValidationException` about the key condition.

```python
import boto3

table = boto3.resource("dynamodb").Table("Orders")


def orders_for_month(customer_id, month):
    response = table.query(
        KeyConditionExpression="begins_with(customerId, :cid) AND begins_with(orderDate, :month)",
        ExpressionAttributeValues={":cid": customer_id, ":month": month},
    )
    return response["Items"]
```

<details>
<summary>Answer</summary>

- **Line:** 8
- **Fix:** `KeyConditionExpression="customerId = :cid AND begins_with(orderDate, :month)",`
- **Explanation:** A key condition must test the partition key with an equality condition; `begins_with` is allowed only on the sort key. The fix keeps `begins_with` on `orderDate` and uses `=` on `customerId`. The `begins_with(orderDate, :month)` part is not the problem, because it is a supported sort key condition.
- **Outline:** 1.3.4
- **Topic:** [Amazon DynamoDB](../theory/database/dynamodb.md)
- **Reference:** [Key condition expressions for the Query operation in DynamoDB](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/Query.KeyConditionExpressions.html)

</details>

## BUG-010

This EventBridge rule should send failed payments in euros or US dollars to an alerting queue. The payment service publishes events with the source `com.example.payments` and the detail type `Payment Processed`. One value of the pattern is not written in the form that the EventBridge reference requires.

```json
{
  "source": ["com.example.payments"],
  "detail-type": ["Payment Processed"],
  "detail": {
    "status": "FAILED",
    "currency": ["EUR", "USD"]
  }
}
```

<details>
<summary>Answer</summary>

- **Line:** 5
- **Fix:** `"status": ["FAILED"],`
- **Explanation:** In an event pattern, the value to match goes in a JSON array, so a plain string is not a valid match value. Wrapping `"FAILED"` in square brackets makes the field match events whose status is exactly `FAILED`. Line 6 is fine: an array with two values matches either `EUR` or `USD`.
- **Outline:** 1.1.8
- **Topic:** [Amazon EventBridge](../theory/integration/eventbridge.md)
- **Reference:** [Event pattern syntax](https://docs.aws.amazon.com/eventbridge/latest/userguide/eb-create-pattern.html)

</details>
## BUG-011

This state machine charges a card through a Lambda function. The team wants every error retried up to three times with exponential backoff, and that includes the 30 second task timeout. One line of the `Retry` field breaks a rule of the Amazon States Language.

```json
{
  "StartAt": "ChargeCard",
  "States": {
    "ChargeCard": {
      "Type": "Task",
      "Resource": "arn:aws:states:::lambda:invoke",
      "Parameters": {
        "FunctionName": "arn:aws:lambda:eu-west-1:111122223333:function:charge-card",
        "Payload.$": "$"
      },
      "TimeoutSeconds": 30,
      "Retry": [
        {
          "ErrorEquals": ["States.ALL", "States.Timeout"],
          "IntervalSeconds": 2,
          "MaxAttempts": 3,
          "BackoffRate": 2.0
        }
      ],
      "End": true
    }
  }
}
```

<details>
<summary>Answer</summary>

- **Line:** 14
- **Fix:** `"ErrorEquals": ["States.ALL"],`
- **Explanation:** `States.ALL` is a wildcard that must appear alone in the `ErrorEquals` array, so listing it next to another error name makes the definition invalid. `States.ALL` already matches `States.Timeout`, so the fix keeps the same behavior and removes the extra name. The `TimeoutSeconds` line on line 11 is fine: it only sets when the task times out, and the retrier then handles that timeout.
- **Outline:** 1.1.3
- **Topic:** [AWS Step Functions](../theory/integration/step-functions.md)
- **Reference:** [Handling errors in Step Functions workflows](https://docs.aws.amazon.com/step-functions/latest/dg/concepts-error-handling.html)

</details>

## BUG-012

This state machine reserves stock through a Lambda function that is often throttled. When Lambda throttles the call, the workflow should retry up to five times and wait 1, 2, 4, 8 and 16 seconds between the attempts. The execution history shows that every throttled execution fails at once, with no retry at all.

```json
{
  "StartAt": "ReserveStock",
  "States": {
    "ReserveStock": {
      "Type": "Task",
      "Resource": "arn:aws:states:::lambda:invoke",
      "Parameters": {
        "FunctionName": "arn:aws:lambda:eu-west-1:111122223333:function:reserve-stock",
        "Payload.$": "$"
      },
      "Retry": [
        {
          "ErrorEquals": ["Lambda.TooManyRequestsException"],
          "IntervalSeconds": 1,
          "MaxAttempts": 0,
          "BackoffRate": 2.0
        }
      ],
      "End": true
    }
  }
}
```

<details>
<summary>Answer</summary>

- **Line:** 15
- **Fix:** `"MaxAttempts": 5,`
- **Explanation:** A `MaxAttempts` value of 0 means that the matched error is never retried, so the first throttle fails the execution. Setting it to 5 allows the five retries the team wants. The `BackoffRate` on line 16 is fine: with an `IntervalSeconds` of 1, a rate of 2.0 gives waits of 1, 2, 4, 8 and 16 seconds.
- **Outline:** 1.1.3
- **Topic:** [AWS Step Functions](../theory/integration/step-functions.md)
- **Reference:** [Handling errors in Step Functions workflows](https://docs.aws.amazon.com/step-functions/latest/dg/concepts-error-handling.html)

</details>

## BUG-013

This Lambda function reads orders from an SQS queue. Its event source mapping has `ReportBatchItemFailures` turned on, so only the failed messages should return to the queue. When one order in a batch of ten is invalid, all ten messages come back, and the nine valid orders are processed again.

```python
import json


def process(order):
    if order["quantity"] <= 0:
        raise ValueError("invalid quantity")
    print(f"Processed order {order['orderId']}")


def lambda_handler(event, context):
    batch_item_failures = []
    for record in event["Records"]:
        try:
            process(json.loads(record["body"]))
        except Exception:
            batch_item_failures.append({"itemIdentifier": record["receiptHandle"]})
    return {"batchItemFailures": batch_item_failures}
```

<details>
<summary>Answer</summary>

- **Line:** 16
- **Fix:** `batch_item_failures.append({"itemIdentifier": record["messageId"]})`
- **Explanation:** The `itemIdentifier` must be the message ID, and Lambda treats an identifier that is not an existing message ID as a failure of the whole batch. With the receipt handle, every message returns to the queue. The broad `except Exception` on line 15 is fine: the function must catch all exceptions and report them, because an uncaught exception also fails the whole batch.
- **Outline:** 1.2.3
- **Topic:** [Amazon SQS](../theory/integration/sqs.md)
- **Reference:** [Handling errors for an SQS event source in Lambda](https://docs.aws.amazon.com/lambda/latest/dg/services-sqs-errorhandling.html)

</details>

## BUG-014

This producer writes orders to a Kinesis data stream with four provisioned shards and the default record distribution, which uses partition keys. Every order has a unique `orderId`, and only the events of the same order must stay in order. CloudWatch shows that one shard returns `ProvisionedThroughputExceededException` while the other three shards receive no data.

```python
import json

import boto3

kinesis = boto3.client("kinesis")
STREAM_NAME = "orders-stream"


def publish_orders(orders: list) -> None:
    for order in orders:
        kinesis.put_record(
            StreamName=STREAM_NAME,
            Data=json.dumps(order).encode("utf-8"),
            PartitionKey="orders",
        )
```

<details>
<summary>Answer</summary>

- **Line:** 14
- **Fix:** `PartitionKey=order["orderId"],`
- **Explanation:** Kinesis hashes the partition key to choose a shard, so a constant key sends every record to the same shard. Using the order ID spreads the orders across all four shards and still keeps the events of one order on one shard. The single `put_record` call on line 11 is not the cause: batching with `put_records` would not change where the records go, because each record would still carry the same key.
- **Outline:** 1.1.6
- **Topic:** [Amazon Kinesis and Amazon Data Firehose](../theory/integration/kinesis.md)
- **Reference:** [PutRecord](https://docs.aws.amazon.com/kinesis/latest/APIReference/API_PutRecord.html)

</details>

## BUG-015

This browser code runs on the sign-in callback page. It exchanges the authorization code at the Amazon Cognito token endpoint, then calls `GET /orders` on an API Gateway REST API. The method uses a Cognito user pool authorizer with the authorization scope `https://api.example.com/orders.read`, and the sign-in request asks for `openid` and that scope. Every call to `/orders` returns 401 Unauthorized.

```javascript
const COGNITO_DOMAIN = "https://shop-auth.auth.eu-west-1.amazoncognito.com";
const CLIENT_ID = "1example23456789abcdefghij";
const API_URL = "https://a1b2c3d4e5.execute-api.eu-west-1.amazonaws.com/prod";

export async function loadOrdersAfterSignIn(authorizationCode, codeVerifier) {
  const tokenResponse = await fetch(`${COGNITO_DOMAIN}/oauth2/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      client_id: CLIENT_ID,
      code: authorizationCode,
      redirect_uri: "https://shop.example.com/callback",
      code_verifier: codeVerifier,
    }),
  });
  const tokens = await tokenResponse.json();
  const response = await fetch(`${API_URL}/orders`, {
    headers: { Authorization: tokens.id_token },
  });
  if (!response.ok) {
    throw new Error(`Orders request failed: ${response.status}`);
  }
  return response.json();
}
```

<details>
<summary>Answer</summary>

- **Line:** 19
- **Fix:** `headers: { Authorization: tokens.access_token },`
- **Explanation:** When a method has authorization scopes, API Gateway treats the supplied token as an access token and checks the scopes it claims against the method, so the ID token fails with 401. Sending the access token, which carries the requested scope, lets the call succeed. The token request on lines 6 to 16 is fine: it is a standard authorization code exchange with PKCE, and the response contains both tokens.
- **Outline:** 2.1.2
- **Topic:** [Amazon Cognito](../theory/security/cognito.md)
- **Reference:** [Integrate a REST API with an Amazon Cognito user pool](https://docs.aws.amazon.com/apigateway/latest/developerguide/apigateway-enable-cognito-user-pool.html)

</details>

## BUG-016

This function archives monthly reports, which are PDF files of 3 to 8 MB. The team wants envelope encryption: a KMS key protects a data key, the data key encrypts the report locally, and only the encrypted copy of the data key is stored with the object. Every call fails, because one AWS KMS operation cannot take a file of this size.

```python
import base64
import os

import boto3
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

kms = boto3.client("kms")
s3 = boto3.client("s3")


def archive_report(report_id: str, report_bytes: bytes) -> None:
    data_key = kms.encrypt(KeyId="alias/reports", Plaintext=report_bytes)
    nonce = os.urandom(12)
    ciphertext = AESGCM(data_key["Plaintext"]).encrypt(nonce, report_bytes, None)
    s3.put_object(
        Bucket="shop-report-archive",
        Key=f"reports/{report_id}.bin",
        Body=nonce + ciphertext,
        Metadata={"encrypted-key": base64.b64encode(data_key["CiphertextBlob"]).decode()},
    )
```

<details>
<summary>Answer</summary>

- **Line:** 12
- **Fix:** `data_key = kms.generate_data_key(KeyId="alias/reports", KeySpec="AES_256")`
- **Explanation:** The KMS `Encrypt` operation accepts at most 4,096 bytes of plaintext, so a multi-megabyte report is rejected. `GenerateDataKey` returns a plaintext data key and a copy encrypted under the KMS key, which is what the rest of the function expects. The AES-GCM line on line 14 is fine: it encrypts the report locally with the 256-bit plaintext data key.
- **Outline:** 2.2.4
- **Topic:** [AWS Key Management Service (KMS) and encryption](../theory/security/kms.md)
- **Reference:** [Encrypt](https://docs.aws.amazon.com/kms/latest/APIReference/API_Encrypt.html)

</details>

## BUG-017

This function opens a database connection with settings from Parameter Store. `/shop/db-host` is a `String` parameter and `/shop/db-password` is a `SecureString` parameter. The role has `ssm:GetParameter` and `kms:Decrypt`. The function reaches the database host, but the login fails with "password authentication failed", and a debug log shows a long, unreadable password value.

```python
import boto3
import psycopg2

ssm = boto3.client("ssm")


def get_connection():
    host = ssm.get_parameter(Name="/shop/db-host")["Parameter"]["Value"]
    password = ssm.get_parameter(Name="/shop/db-password")["Parameter"]["Value"]
    return psycopg2.connect(
        host=host,
        dbname="shop",
        user="app",
        password=password,
        connect_timeout=5,
    )
```

<details>
<summary>Answer</summary>

- **Line:** 9
- **Fix:** `password = ssm.get_parameter(Name="/shop/db-password", WithDecryption=True)["Parameter"]["Value"]`
- **Explanation:** Without `WithDecryption=True`, `GetParameter` returns the encrypted value of a `SecureString` parameter, so the app sends ciphertext as the password. With the flag, Parameter Store calls KMS `Decrypt` and returns the plaintext. Line 8 also has no `WithDecryption`, but it is fine because the flag is ignored for `String` parameters.
- **Outline:** 2.2.7
- **Topic:** [AWS Secrets Manager and Systems Manager Parameter Store](../theory/security/secrets-manager-parameter-store.md)
- **Reference:** [AWS KMS encryption for AWS Systems Manager Parameter Store SecureString parameters](https://docs.aws.amazon.com/systems-manager/latest/userguide/secure-string-parameter-kms-encryption.html)

</details>

## BUG-018

A Lambda function writes this log line in CloudWatch embedded metric format on 2026-12-09 at 10:15 UTC. The team's dashboards and alarms already read the metric `OrderLatency` in the namespace `Shop/Checkout`, with the dimension `Service` set to `checkout`. The log lines reach CloudWatch Logs, but no `OrderLatency` data appears for that dimension.

```json
{
  "_aws": {
    "Timestamp": 1796811300000,
    "CloudWatchMetrics": [
      {
        "Namespace": "Shop/Checkout",
        "Dimensions": [["Service"]],
        "Metrics": [
          {
            "Name": "OrderLatency",
            "Unit": "Milliseconds"
          }
        ]
      }
    ]
  },
  "ServiceName": "checkout",
  "OrderLatency": 182,
  "requestId": "6f1c2a9e-0d4b-4c51-9a77-2f8e4b1d3c10"
}
```

<details>
<summary>Answer</summary>

- **Line:** 17
- **Fix:** `"Service": "checkout",`
- **Explanation:** Every name in a dimension set must also be a member on the root node, and the root has `ServiceName` but no `Service`. CloudWatch does not publish the metrics for a dimension set that references a missing member, so renaming the member makes the metric appear. The `Dimensions` line on line 7 is fine because the dashboards expect the name `Service`, and the `requestId` member on line 19 is allowed because extra root members are not turned into dimensions.
- **Outline:** 4.2.2
- **Topic:** [Amazon CloudWatch](../theory/observability/cloudwatch.md)
- **Reference:** [Specification: Embedded metric format](https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/CloudWatch_Embedded_Metric_Format_Specification.html)

</details>

## BUG-019

The `Orders` table has the partition key `orderId`. Its global secondary index `CustomerIdIndex` has the partition key `customerId`, the sort key `createdAt`, and projects all attributes. This function should return the 20 newest orders of a customer, but every call fails with a `ValidationException`.

```python
import boto3
from boto3.dynamodb.conditions import Key

table = boto3.resource("dynamodb").Table("Orders")


def latest_orders(customer_id: str) -> list:
    response = table.query(
        IndexName="CustomerIdIndex",
        KeyConditionExpression=Key("customerId").eq(customer_id),
        ConsistentRead=True,
        ScanIndexForward=False,
        Limit=20,
    )
    return response["Items"]
```

<details>
<summary>Answer</summary>

- **Line:** 11
- **Fix:** `ConsistentRead=False,`
- **Explanation:** Global secondary indexes support only eventually consistent reads, and a query on a GSI with `ConsistentRead` set to true returns a `ValidationException`. Setting it to false, or leaving it out, uses an eventually consistent read. The `ScanIndexForward=False` line is fine: it sorts by the `createdAt` sort key in descending order, so the newest orders come first.
- **Outline:** 1.3.4
- **Topic:** [Amazon DynamoDB](../theory/database/dynamodb.md)
- **Reference:** [Query](https://docs.aws.amazon.com/amazondynamodb/latest/APIReference/API_Query.html)

</details>

## BUG-020

This worker reads orders from an SQS queue. The team wants the longest long polling wait that SQS allows, to cut empty responses and cost. One line asks SQS for more than it allows.

```python
import boto3

sqs = boto3.client("sqs")
QUEUE_URL = "https://sqs.eu-west-1.amazonaws.com/111122223333/orders"


def poll_forever(handle):
    while True:
        response = sqs.receive_message(
            QueueUrl=QUEUE_URL,
            MaxNumberOfMessages=10,
            WaitTimeSeconds=30,
            VisibilityTimeout=60,
        )
        for message in response.get("Messages", []):
            handle(message["Body"])
            sqs.delete_message(
                QueueUrl=QUEUE_URL,
                ReceiptHandle=message["ReceiptHandle"],
            )
```

<details>
<summary>Answer</summary>

- **Line:** 12
- **Fix:** `WaitTimeSeconds=20,`
- **Explanation:** The maximum long polling wait time is 20 seconds, so a value of 30 is out of range. A value of 20 gives the longest wait that SQS allows. The `MaxNumberOfMessages=10` line is fine because 10 is the largest valid value for that parameter.
- **Outline:** 4.3.3
- **Topic:** [Amazon SQS](../theory/integration/sqs.md)
- **Reference:** [Amazon SQS short and long polling](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-short-and-long-polling.html)

</details>
