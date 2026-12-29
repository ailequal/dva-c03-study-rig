---
title: Amazon API Gateway
category: networking
subjects: [Amazon API Gateway]
outline:
  [
    "1.1.2",
    "1.1.4",
    "1.2.4",
    "2.1.2",
    "2.1.5",
    "3.1.4",
    "3.1.5",
    "3.2.2",
    "3.2.3",
    "3.2.4",
    "3.3.6",
    "4.1.1",
    "4.2.4",
    "4.3.4",
  ]
priority: high
last_verified: 2026-12-24
---

# Amazon API Gateway

Amazon API Gateway is a managed service that publishes HTTP and WebSocket APIs in front of Lambda functions, HTTP backends, and other AWS services. The exam asks about integration types, request and response transformation, authorization, stages and deployments, caching, throttling, and the error code that each failure produces.

## Core concepts

- **API types.** A REST API (version 1, CLI namespace `apigateway`) has the most features. An HTTP API (version 2, CLI namespace `apigatewayv2`) is cheaper and has fewer features. A WebSocket API (also `apigatewayv2`) keeps a stateful two-way connection.
- **Resource and method.** A resource is a URL path such as `/orders/{id}`. A method is an HTTP verb on a resource. HTTP APIs call the pair a route, for example `GET /orders/{id}`.
- **Request flow in a REST API.** Method request (authorization, validation, API key check), integration request (mapping to the backend), integration response (mapping from the backend), method response (the contract returned to the client).
- **Integration.** The backend that a method or route calls: a Lambda function, an HTTP endpoint, an AWS service action, or a mock.
- **Deployment.** An immutable snapshot of the API configuration. Changes to a REST API are not live until you create a deployment.
- **Stage.** A named reference to a deployment, such as `dev` or `prod`. Each stage has its own settings and invoke URL.
- **Invoke URL.** `https://{api-id}.execute-api.{region}.amazonaws.com/{stage}/{resource-path}`. An HTTP API can use the `$default` stage, which has no stage segment in the URL.
- **Execution ARN.** `arn:aws:execute-api:{region}:{account-id}:{api-id}/{stage}/{METHOD}/{resource-path}`. IAM policies, resource policies, and Lambda authorizer policies all use this format.

### API types at a glance

| Item                | REST API                                               | HTTP API             | WebSocket API                   |
| ------------------- | ------------------------------------------------------ | -------------------- | ------------------------------- |
| Communication       | Request and response                                   | Request and response | Two-way, stateful               |
| Endpoint types      | Edge-optimized, Regional, private                      | Regional             | Regional                        |
| Integration timeout | 50 ms to 29 s (adjustable up for Regional and private) | 30 s maximum         | 50 ms to 29 s                   |
| Payload size        | 10 MB                                                  | 10 MB                | 128 KB message, 32 KB frame     |
| Routing unit        | Resource plus method                                   | Route                | Route key from the message body |

### REST API compared with HTTP API

| Feature                                            | REST API | HTTP API                  |
| -------------------------------------------------- | -------- | ------------------------- |
| Lambda proxy and HTTP proxy integrations           | Yes      | Yes                       |
| Mock integrations                                  | Yes      | No                        |
| Request body transformation with mapping templates | Yes      | No                        |
| Request parameter transformation                   | Yes      | Yes                       |
| Request validation                                 | Yes      | No                        |
| API keys and usage plans                           | Yes      | No                        |
| Caching                                            | Yes      | No                        |
| Canary release deployments                         | Yes      | No                        |
| Automatic deployments                              | No       | Yes                       |
| Custom gateway responses                           | Yes      | No                        |
| Resource policies                                  | Yes      | No                        |
| IAM authorization                                  | Yes      | Yes                       |
| Lambda authorizers                                 | Yes      | Yes                       |
| JWT authorizers                                    | Yes      | Yes                       |
| Amazon Cognito user pool authorizer type           | Yes      | No (use a JWT authorizer) |
| AWS WAF                                            | Yes      | No                        |
| Execution logs                                     | Yes      | No                        |
| AWS X-Ray tracing                                  | Yes      | No                        |
| Access logs to CloudWatch Logs                     | Yes      | Yes                       |
| Response streaming                                 | Yes      | No                        |
| Test invocations (`test-invoke-method`)            | Yes      | No                        |

## Features and configuration

### Endpoint types

- **Edge-optimized.** The default for REST APIs. Requests enter through an API Gateway managed CloudFront distribution. Good for geographically spread clients. The ACM certificate for a custom domain must be in `us-east-1`.
- **Regional.** For clients in the same Region, or when you put your own CloudFront distribution in front. The ACM certificate must be in the same Region as the API.
- **Private.** Reachable only through an interface VPC endpoint for `execute-api` (see [VPC and PrivateLink](vpc-privatelink.md)). REST APIs only. A resource policy must allow the VPC or the endpoint, with `aws:SourceVpc` or `aws:SourceVpce`.

### Integration types

| Type value   | Name                                     | Mapping templates | Use                                                                                                               |
| ------------ | ---------------------------------------- | ----------------- | ----------------------------------------------------------------------------------------------------------------- |
| `AWS_PROXY`  | Lambda proxy                             | No                | The whole request goes to Lambda as one event. The function builds the response.                                  |
| `AWS`        | Lambda custom (non-proxy) or AWS service | Yes               | You map the request and the response. Also calls service actions such as SQS `SendMessage` or DynamoDB `PutItem`. |
| `HTTP_PROXY` | HTTP proxy                               | No                | The request passes through to an HTTP endpoint unchanged.                                                         |
| `HTTP`       | HTTP custom                              | Yes               | You map the request and the response for an HTTP endpoint.                                                        |
| `MOCK`       | Mock                                     | Yes               | API Gateway returns a response without calling a backend.                                                         |

- An AWS service integration needs an IAM role (the integration `credentials`) that API Gateway assumes to call the service.
- A Lambda integration needs a resource-based policy on the function that lets `apigateway.amazonaws.com` call `lambda:InvokeFunction`.
- A private integration reaches resources inside a VPC through a VPC link. REST APIs connect to a Network Load Balancer or an Application Load Balancer. HTTP APIs connect to an ALB, an NLB, or AWS Cloud Map.

### Lambda proxy integration

With a REST API (or an HTTP API with payload format `1.0`), the function must return this shape. Any other shape produces `502 Bad Gateway`.

```json
{
  "isBase64Encoded": false,
  "statusCode": 200,
  "headers": { "Content-Type": "application/json" },
  "multiValueHeaders": { "Set-Cookie": ["a=1", "b=2"] },
  "body": "{\"message\":\"ok\"}"
}
```

- `body` must be a string. Serialize JSON before you return it.
- The event carries `httpMethod`, `path`, `headers`, `queryStringParameters`, `pathParameters`, `stageVariables`, `requestContext`, `body`, and `isBase64Encoded`.
- HTTP APIs use `payloadFormatVersion` `1.0` or `2.0`. Format `2.0` has no `multiValueHeaders`, adds `rawPath` and `cookies`, and lets the function return a plain object that API Gateway wraps in a `200` response.
- With a Lambda custom (non-proxy) integration, a function error still returns `200` unless you map it. Add an integration response whose selection pattern (a regular expression) matches the `errorMessage`, and map it to a `4XX` or `5XX` method response.

### Mapping templates and transformation

REST APIs transform payloads with mapping templates written in Velocity Template Language (VTL). API Gateway picks the request template by the `Content-Type` header.

```velocity
#set($inputRoot = $input.path('$'))
{
  "orderId": "$input.params('id')",
  "customer": "$inputRoot.customerName",
  "sourceIp": "$context.identity.sourceIp",
  "table": "$stageVariables.tableName"
}
```

- `$input.body` is the raw payload. `$input.json('$.path')` returns a JSON string. `$input.path('$.path')` returns an object. `$input.params('name')` reads a path, query string, or header value.
- `$context` holds request metadata such as `$context.requestId`, `$context.stage`, and `$context.authorizer.claims`.
- `$util` has helpers such as `$util.escapeJavaScript()`, `$util.parseJson()`, and `$util.base64Encode()`.
- Typical uses: convert JSON to XML for a SOAP backend, rename or remove fields, build the request for an AWS service integration.
- Parameter mapping moves values between locations, for example `method.request.querystring.type` to `integration.request.header.X-Type`.
- `passthroughBehavior` decides what happens when no template matches the `Content-Type`: `WHEN_NO_MATCH` passes the body through, `WHEN_NO_TEMPLATES` passes it only when no template exists at all, `NEVER` rejects it with `415 Unsupported Media Type`.
- Gateway responses customize errors that API Gateway generates itself, such as `DEFAULT_4XX`, `UNAUTHORIZED`, and `THROTTLED`.

### Request validation and models

- A model is a JSON Schema (draft 4) that describes a payload.
- A request validator checks required query strings, headers, and path parameters, the body against a model, or both.
- Validation runs before the integration. A failure returns `400` (`BAD_REQUEST_PARAMETERS` or `BAD_REQUEST_BODY`) and the backend is never called.
- API Gateway checks only that a required parameter exists and is not blank. It does not check its type.

```yaml
x-amazon-apigateway-request-validators:
  all:
    validateRequestBody: true
    validateRequestParameters: true
x-amazon-apigateway-request-validator: all
```

### Deployments, stages, and stage variables

- Deploy a REST API with `aws apigateway create-deployment --rest-api-id <id> --stage-name prod`. A forgotten deployment is the usual reason a change is not visible.
- HTTP APIs can deploy automatically on every change.
- Roll back by pointing the stage at an earlier deployment.
- Stage variables are key-value pairs for a stage. Reference them as `${stageVariables.name}` in integration settings and as `$stageVariables.name` in mapping templates.
- Stage variables are not for secrets.

Stage variables with Lambda aliases let one API definition call a different function version per stage:

```text
arn:aws:lambda:us-east-1:123456789012:function:orders:${stageVariables.lambdaAlias}
```

Set `lambdaAlias` to `dev` on the `dev` stage and `prod` on the `prod` stage. Grant invoke permission on each alias, because the console cannot do it for a variable:

```bash
aws lambda add-permission \
  --function-name "arn:aws:lambda:us-east-1:123456789012:function:orders:prod" \
  --source-arn "arn:aws:execute-api:us-east-1:123456789012:a1b2c3/*/GET/orders" \
  --principal apigateway.amazonaws.com \
  --statement-id apigw-prod \
  --action lambda:InvokeFunction
```

### Canary releases

- A canary sends a percentage of a stage's traffic (0.0 to 100.0) to a new deployment. The rest goes to the current deployment.
- Configure `canarySettings` on the stage: `percentTraffic`, `stageVariableOverrides`, and `useStageCache`.
- Canary requests have their own execution log group, with the suffix `/Canary`, and their own metrics.
- Promote the canary to make it the stage deployment, or delete the canary settings to roll back.
- REST APIs only. See [deployment strategies](../concepts/deployment-strategies.md).

### Custom domain names

- A custom domain name replaces the `execute-api` hostname. It needs an ACM certificate and a DNS record (a Route 53 alias works at the zone apex).
- A base path mapping (REST API) or API mapping (HTTP API) connects a path such as `/v1` to one API and stage. One domain can front several APIs.
- Routing rules are a newer option for REST APIs. A rule routes by base path and headers, and is evaluated before API mappings.
- Set `disableExecuteApiEndpoint` to force clients to use the custom domain.
- Mutual TLS is configured on a custom domain name.

### Caching

- Caching is a REST API stage setting. API Gateway provisions a dedicated cache from 0.5 GB to 237 GB, billed per hour.
- Default TTL is 300 seconds. Maximum is 3600 seconds. A TTL of 0 disables caching.
- Only `GET` methods are cached by default. Override caching, TTL, and encryption per method.
- Cache keys are the method or integration parameters you mark for caching (headers, path, query strings). Requests with different key values are cached separately.
- A client forces a refresh of one entry with the header `Cache-Control: max-age=0`. Require authorization for this, and grant the action `execute-api:InvalidateCache`. Without that setting, any client can invalidate the cache.
- Flush the whole stage cache with `aws apigateway flush-stage-cache --rest-api-id <id> --stage-name prod`.
- See [caching strategies](../concepts/caching-strategies.md).

### Throttling, usage plans, and API keys

- API Gateway uses a token bucket. The rate is steady-state requests per second. The burst is the bucket size.
- Limits apply in this order: per-client or per-method limits in a usage plan, per-method limits on a stage, the account limit for the Region, then the AWS Regional limit.
- A throttled request returns `429 Too Many Requests`. Clients should retry with exponential backoff and jitter.
- A usage plan sets a throttle and a quota (requests per day, week, or month) for each API key, across the stages attached to the plan.
- Clients send the key in the `x-api-key` header. Set `apiKeyRequired` on the method. The key source is `HEADER`, or `AUTHORIZER` when a Lambda authorizer returns the key in `usageIdentifierKey`.
- API keys identify clients for metering. They are not an authentication mechanism.
- Usage plans and API keys exist only for REST APIs.

### Authorization

| Mechanism                                           | API types             | How it works                                                                                        |
| --------------------------------------------------- | --------------------- | --------------------------------------------------------------------------------------------------- |
| IAM (`AWS_IAM`)                                     | REST, HTTP, WebSocket | The client signs the request with Signature Version 4 or 4a. The caller needs `execute-api:Invoke`. |
| Resource policy                                     | REST                  | A JSON policy on the API. Allows or denies by account, IP range, VPC, or VPC endpoint.              |
| Lambda authorizer                                   | REST, HTTP, WebSocket | A function returns an IAM policy (or a boolean for HTTP APIs).                                      |
| Cognito user pool authorizer (`COGNITO_USER_POOLS`) | REST                  | API Gateway validates a user pool token. No function to write.                                      |
| JWT authorizer                                      | HTTP, REST            | API Gateway validates a JWT from any OIDC or OAuth 2.0 issuer, including a Cognito user pool.       |

**Lambda authorizers**

- A `TOKEN` authorizer receives one header value, usually a bearer token. The header name is the cache key.
- A `REQUEST` authorizer receives headers, query strings, stage variables, and `$context` values. All configured identity sources form the cache key. AWS recommends this type.
- The function returns `principalId`, a `policyDocument`, and an optional `context` map that the integration can read as `$context.authorizer.<key>`.
- The result is cached per identity source. Default TTL is 300 seconds, maximum 3600, and 0 disables caching. A cached policy applies to every method, so return a policy that covers the whole API or turn caching off.
- An HTTP API authorizer with payload format `2.0` can return a simple response: `{"isAuthorized": true}`.
- WebSocket APIs authorize only on the `$connect` route.

```json
{
  "principalId": "user-123",
  "policyDocument": {
    "Version": "2012-10-17",
    "Statement": [
      {
        "Action": "execute-api:Invoke",
        "Effect": "Allow",
        "Resource": "arn:aws:execute-api:us-east-1:123456789012:a1b2c3/prod/GET/orders"
      }
    ]
  },
  "context": { "tenant": "acme" }
}
```

**Cognito user pool authorizers**

- The client signs in to the user pool and sends the token in the `Authorization` header.
- With no OAuth scopes on the method, send the ID token. With scopes on the method, send an access token that carries one of the scopes.
- Claims reach the backend in `$context.authorizer.claims`. See [Cognito](../security/cognito.md).

**JWT authorizers**

- Configure the issuer and the audience. API Gateway checks the signature, `iss`, `aud` (or `client_id`), `exp`, and scopes.
- An invalid or missing token returns `401`. A valid token that lacks a required scope returns `403`.

### CORS

- A browser sends a preflight `OPTIONS` request for non-simple cross-origin requests. The API must answer with `Access-Control-Allow-Origin`, `Access-Control-Allow-Methods`, and `Access-Control-Allow-Headers`.
- REST API, non-proxy integration: add an `OPTIONS` method with a mock integration that returns the headers, and return `Access-Control-Allow-Origin` from the real methods.
- REST API, proxy integration: the Lambda function or HTTP backend must return the CORS headers itself.
- HTTP API: set the CORS configuration on the API. API Gateway answers preflight requests for you.
- Add CORS headers to the `DEFAULT_4XX` and `DEFAULT_5XX` gateway responses, or the browser hides API Gateway errors.

### Binary media types

- List the content types to treat as binary in `binaryMediaTypes` on the REST API, for example `image/png` or `*/*`.
- With a Lambda proxy integration, return the body base64-encoded and set `isBase64Encoded` to `true`.
- With non-proxy integrations, set `contentHandling` to `CONVERT_TO_BINARY` or `CONVERT_TO_TEXT`.
- API Gateway reads only the first media type in the `Accept` header.

### Response streaming

- A REST API proxy integration (`AWS_PROXY` or `HTTP_PROXY`) can set the response transfer mode to `STREAM`. The default is `BUFFERED`.
- A stream can run for up to 15 minutes and can exceed the 10 MB response limit.
- Streaming disables endpoint caching, content encoding, and VTL response transformation.

### OpenAPI import, export, and SDK generation

- Import an OpenAPI 2.0 or 3.0 file with `aws apigateway import-rest-api`. Update an API with `put-rest-api --mode merge` or `--mode overwrite`.
- API Gateway settings live in extensions such as `x-amazon-apigateway-integration`, `x-amazon-apigateway-authorizer`, and `x-amazon-apigateway-request-validators`.
- Export a stage with `aws apigateway get-export --export-type oas30`.
- Generate a client SDK for a deployed REST API stage with `aws apigateway get-sdk`. Supported targets are Java, JavaScript, Android, iOS (Objective-C or Swift), and Ruby.

### Mock integrations and test invocations

- A mock integration returns a fixed response with no backend. Use it to unblock client teams, to stand in for an external dependency during tests, and to answer CORS preflight requests (DVA-C03 skill 3.2.2).
- The integration request template returns a status code, as in the snippet below. The matching integration response template returns the body. VTL conditions in the request template can pick a different status code per request.
- `aws apigateway test-invoke-method` calls a REST API method without a deployment and without running the method's authorizer, and returns the execution log. Use it with a JSON payload as a test event.

```json
{ "statusCode": 200 }
```

### WebSocket APIs

- The route selection expression, usually `$request.body.action`, reads a field of the JSON message and picks the route with that key.
- `$connect` runs when a client opens a connection. Authorize here and store the `connectionId`, usually in DynamoDB.
- `$disconnect` runs when the connection closes. Delete the stored `connectionId`.
- `$default` runs when no route key matches, or when the message is not JSON.
- The backend pushes messages to a client with the `@connections` API: `POST https://{api-id}.execute-api.{region}.amazonaws.com/{stage}/@connections/{connectionId}`. The SDK client is `ApiGatewayManagementApi` and the call is `PostToConnection`.
- The caller needs the IAM action `execute-api:ManageConnections`. A `GoneException` (`410`) means the client has disconnected.

## Integrations and patterns

- **Synchronous serverless API.** API Gateway calls [Lambda](../compute/lambda.md) with a proxy integration and waits for the result. The Lambda timeout must fit inside the integration timeout.
- **Asynchronous front door.** An AWS service integration writes the request to [SQS](../integration/sqs.md), [SNS](../integration/sns.md), [Kinesis](../integration/kinesis.md), or starts a [Step Functions](../integration/step-functions.md) execution, and returns `202` at once. Use it when work takes longer than the integration timeout. For Lambda, set the header `X-Amz-Invocation-Type: Event` on a non-proxy integration.
- **Direct service proxy.** A method maps to a DynamoDB or S3 action with no Lambda function in between.
- **Environments.** One API with `dev`, `test`, and `prod` stages, each with stage variables that point at a Lambda alias or backend URL. Separate APIs per environment are also common with [SAM](../developer-tools/sam.md) and [CloudFormation](../developer-tools/cloudformation.md).
- **Large uploads.** For payloads over 10 MB, return an S3 presigned URL and let the client upload to [S3](../storage/s3.md) directly.
- **Own CDN.** Put [CloudFront](cloudfront.md) in front of a Regional API to control caching and attach [AWS WAF](../security/waf.md) at the edge.

## Security

- **Caller permissions.** `execute-api:Invoke` to call an API, `execute-api:InvalidateCache` to refresh cache entries, `execute-api:ManageConnections` for WebSocket callbacks. Management actions use the `apigateway:` prefix with HTTP verbs, for example `apigateway:POST`.
- **SigV4.** IAM authorization needs a signed request. The SDKs and generated SDKs sign for you. A plain `curl` call fails with `403`.
- **Cross-account access with IAM.** The API resource policy must allow the other account and the caller's identity policy must allow `execute-api:Invoke`. In the same account, either one is enough unless there is an explicit deny.
- **Resource policy conditions.** `aws:SourceIp` for IP allow lists, `aws:SourceVpc` and `aws:SourceVpce` for private APIs.
- **Backend authentication.** A client certificate generated by API Gateway lets an HTTP backend verify that requests come from API Gateway. An IAM role authenticates AWS service integrations.
- **TLS.** All API Gateway endpoints are HTTPS only. Private APIs support TLS 1.2 only.
- **AWS WAF.** Attach a web ACL to a REST API stage. HTTP APIs do not support WAF directly.
- **Secrets.** Do not put credentials in stage variables. Use [Secrets Manager or Parameter Store](../security/secrets-manager-parameter-store.md) from the backend.

## Monitoring and troubleshooting

### Logs, metrics, and traces

| Tool               | What it records                                                                                                 | Notes                                                                                                             |
| ------------------ | --------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Execution logging  | What API Gateway did with each request: validation, authorizer result, transformed payloads, integration result | REST and WebSocket. Log group `API-Gateway-Execution-Logs_{rest-api-id}/{stage-name}`. Levels `ERROR` and `INFO`. |
| Access logging     | One line per request with the `$context` variables you choose                                                   | Your own log group, or a Firehose stream (REST only). Formats: CLF, JSON, XML, CSV.                               |
| CloudWatch metrics | `Count`, `4XXError`, `5XXError`, `Latency`, `IntegrationLatency`, `CacheHitCount`, `CacheMissCount`             | Per-method metrics need detailed metrics enabled.                                                                 |
| X-Ray              | A trace segment for the API stage, linked to downstream segments                                                | REST only. Turn on active tracing on the stage.                                                                   |

- Before any logging works, set the account-level role (`cloudWatchRoleArn`) once per Region. The managed policy is `AmazonAPIGatewayPushToCloudWatchLogs`.
- `Latency` is the full time inside API Gateway. `IntegrationLatency` is the backend time. A large gap between them points at API Gateway overhead such as an authorizer.
- Useful access log variables: `$context.requestId`, `$context.status`, `$context.error.message`, `$context.integrationLatency`, `$context.identity.sourceIp`.
- See [CloudWatch](../observability/cloudwatch.md) and [X-Ray](../observability/x-ray.md).

### Error codes

| Code                                 | Cause                                                                                                                                      | Fix                                                       |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------- |
| `400`                                | Request validation failed                                                                                                                  | Fix the request, or the model and validator               |
| `401`                                | Lambda, Cognito, or JWT authorizer rejected a missing or invalid token                                                                     | Send a valid token in the configured header               |
| `403` `Missing Authentication Token` | Unsigned request to an IAM-protected method, or a resource path or method that does not exist                                              | Sign with SigV4, check the URL, deploy the API            |
| `403` `Forbidden`                    | Missing or invalid API key, a WAF block, or a stage name that does not exist                                                               | Send `x-api-key`, check the URL                           |
| `403` `AccessDeniedException`        | A resource policy deny, a failed IAM authorization, or a Lambda authorizer `Deny` policy. The message starts with `User is not authorized` | Review the policy or the authorizer output                |
| `413`                                | Payload larger than 10 MB                                                                                                                  | Upload through an S3 presigned URL                        |
| `415`                                | No mapping template for the `Content-Type` and passthrough is not allowed                                                                  | Add a template or change `passthroughBehavior`            |
| `429` `Too Many Requests`            | Account, stage, method, or usage plan throttle exceeded                                                                                    | Retry with backoff, raise the limit                       |
| `429` `Limit Exceeded`               | Usage plan quota exceeded                                                                                                                  | Wait for the quota period or raise the quota              |
| `500`                                | Authorizer failure or configuration error, including missing Lambda invoke permission                                                      | Check execution logs and the function policy              |
| `502`                                | Lambda proxy function returned a malformed response or threw an error                                                                      | Return `statusCode` and a string `body`                   |
| `503`                                | Backend unavailable                                                                                                                        | Check the backend health                                  |
| `504`                                | Integration did not answer within the timeout                                                                                              | Speed up the backend or switch to an asynchronous pattern |

## DVA-C03 notes

- API Gateway is in scope for both DVA-C02 and DVA-C03.
- DVA-C03 moves "API Gateway stages and custom domains" from the deployment task (DVA-C02 Task 3.4) to artifact preparation (Skill 3.1.5), and names API Gateway in Skill 3.1.4 for environment-specific configuration.
- DVA-C03 Skill 3.2.2 names API Gateway for mock APIs. Skill 3.2.3 names API Gateway for test events with JSON payloads.
- DVA-C03 Skill 1.1.2 uses "API Gateway synchronous invocation" as the example of a synchronous pattern.
- Features newer than most DVA-C02 study material: integration timeouts above 29 seconds for Regional and private REST APIs, response streaming, JWT authorizers on REST APIs, routing rules for custom domain names, and ALB targets for REST API private integrations.

## Facts and numbers

| Item                                                     | Value                         | Notes                                                                                          |
| -------------------------------------------------------- | ----------------------------- | ---------------------------------------------------------------------------------------------- |
| Account throttle per Region                              | 10,000 requests per second    | Adjustable. Shared by all REST, HTTP, and WebSocket APIs. Some newer Regions default to 2,500. |
| Account burst                                            | 5,000 requests                | Set by AWS. Not adjustable by the customer.                                                    |
| Integration timeout, REST Regional and private           | 50 ms to 29 s                 | Can be raised above 29 s through Service Quotas, possibly with a lower account throttle.       |
| Integration timeout, REST edge-optimized                 | 50 ms to 29 s                 | Hard limit                                                                                     |
| Integration timeout, HTTP API                            | 30 s                          | Hard limit                                                                                     |
| Integration timeout, WebSocket API                       | 29 s                          | Hard limit                                                                                     |
| Payload size, REST and HTTP                              | 10 MB                         | Hard limit. Larger requests return `413`.                                                      |
| WebSocket message and frame size                         | 128 KB and 32 KB              | Hard limits                                                                                    |
| WebSocket connection duration                            | 2 hours                       | Hard limit                                                                                     |
| WebSocket idle timeout                                   | 10 minutes                    | Hard limit                                                                                     |
| Cache TTL                                                | 300 s default, 0 to 3600 s    | 0 disables caching                                                                             |
| Maximum cached response size                             | 1,048,576 bytes               | Hard limit                                                                                     |
| Cache capacity                                           | 0.5 GB to 237 GB              | Billed per hour, not in the Free Tier                                                          |
| Lambda authorizer result TTL                             | 300 s default, 3600 s maximum | 0 disables caching                                                                             |
| Stages per API                                           | 10                            | Adjustable                                                                                     |
| Stage variables per stage                                | 100                           | Hard limit                                                                                     |
| Resources per REST API, routes per HTTP or WebSocket API | 300                           | Adjustable                                                                                     |
| Response stream duration                                 | 15 minutes                    | REST API proxy integrations in `STREAM` mode                                                   |

## Exam traps and tips

- **Lambda runs fine in the console but the API returns `502`.** The proxy response shape is wrong. The function must return `statusCode` and a string `body`. `504` is the timeout, not `502`.
- **Processing takes 2 minutes and clients get `504`.** Raising the Lambda timeout does not help. Use an asynchronous pattern (SQS or Step Functions behind the API, plus polling or WebSocket), or request a timeout increase for a Regional or private REST API. "The integration timeout is always 29 seconds" is outdated for those two endpoint types.
- **A change to a REST API is not visible to clients.** Create a new deployment to the stage. Saving the change is not enough.
- **One API definition must call different Lambda versions per environment.** Stage variables plus Lambda aliases. Add `lambda:InvokeFunction` permission for each alias.
- **A client must be able to get fresh data past the cache.** Send `Cache-Control: max-age=0` and hold `execute-api:InvalidateCache`. Flushing the whole stage cache is the wrong tool for one request.
- **Test a new API version on 10% of production traffic.** A canary release on the stage. A second stage would need a different URL.
- **Limit each customer to 1,000 requests per day.** Usage plan with a quota and one API key per customer. Stage throttling applies to all callers together.
- **Authorize with a third-party OAuth token or custom header logic.** Lambda authorizer. Use `REQUEST` type when the decision needs several headers or query strings.
- **Users sign in with a Cognito user pool.** Cognito user pool authorizer on a REST API, or a JWT authorizer (HTTP APIs, and now REST APIs too). An identity pool with IAM authorization is the answer only when the question mentions temporary AWS credentials.
- **Callers are IAM users or roles in another account.** IAM authorization with SigV4 plus a resource policy that allows the account.
- **Browser reports a CORS error on a Lambda proxy integration.** The function must return `Access-Control-Allow-Origin`. Enabling CORS in the console only sets up the `OPTIONS` method.
- **Frontend team needs the API before the backend exists.** Mock integration with mapping templates. No Lambda function is needed.
- **Reject requests with a missing field before Lambda is invoked.** Request validator with a model. This also saves Lambda cost.
- **A SOAP or XML backend must be exposed as JSON.** REST API with mapping templates. HTTP APIs cannot transform the body.
- **Cheapest API in front of Lambda with JWT authorization and no caching or API keys.** HTTP API.
- **API reachable only from inside a VPC.** Private REST API with an interface VPC endpoint and a resource policy. A Regional API with a security group is not possible, because APIs have no security groups.
- **`403 Missing Authentication Token` on a public method.** The URL is wrong: bad resource path or HTTP verb. A stage name that does not exist returns `403 Forbidden` instead.
- **Push server messages to browser clients.** WebSocket API with `PostToConnection` on the `@connections` endpoint.

## Compared with

| Need                                                              | API Gateway                        | Alternative                                                                                                                |
| ----------------------------------------------------------------- | ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| HTTP entry point for Lambda with throttling, API keys, validation | Yes                                | Lambda function URLs give a plain HTTPS endpoint with IAM or no auth and none of these features                            |
| Path-based routing to containers and instances, long requests     | Limited by the integration timeout | An [Application Load Balancer](elb-auto-scaling.md) has no 29 s limit, no usage plans, and a 1 MB limit for Lambda targets |
| GraphQL with subscriptions                                        | No                                 | AWS AppSync                                                                                                                |
| Global caching of static and dynamic content                      | Stage cache only                   | [CloudFront](cloudfront.md)                                                                                                |

## References

- [Choose between REST APIs and HTTP APIs](https://docs.aws.amazon.com/apigateway/latest/developerguide/http-api-vs-rest.html)
- [Amazon API Gateway quotas](https://docs.aws.amazon.com/apigateway/latest/developerguide/limits.html)
- [Quotas for configuring and running a REST API](https://docs.aws.amazon.com/apigateway/latest/developerguide/api-gateway-execution-service-limits-table.html)
- [Quotas for configuring and running an HTTP API](https://docs.aws.amazon.com/apigateway/latest/developerguide/http-api-quotas.html)
- [Quotas for configuring and running a WebSocket API](https://docs.aws.amazon.com/apigateway/latest/developerguide/apigateway-execution-service-websocket-limits-table.html)
- [Lambda proxy integrations in API Gateway](https://docs.aws.amazon.com/apigateway/latest/developerguide/set-up-lambda-proxy-integrations.html)
- [Method request behavior for payloads without mapping templates](https://docs.aws.amazon.com/apigateway/latest/developerguide/integration-passthrough-behaviors.html)
- [Request validation for REST APIs](https://docs.aws.amazon.com/apigateway/latest/developerguide/api-gateway-method-request-validation.html)
- [Set up an API Gateway canary release deployment](https://docs.aws.amazon.com/apigateway/latest/developerguide/canary-release.html)
- [Custom domain names and routing modes](https://docs.aws.amazon.com/apigateway/latest/developerguide/rest-api-routing-mode.html)
- [Cache settings for REST APIs](https://docs.aws.amazon.com/apigateway/latest/developerguide/api-gateway-caching.html)
- [Throttle requests to your REST APIs](https://docs.aws.amazon.com/apigateway/latest/developerguide/api-gateway-request-throttling.html)
- [Usage plans and API keys for REST APIs](https://docs.aws.amazon.com/apigateway/latest/developerguide/api-gateway-api-usage-plans.html)
- [Use API Gateway Lambda authorizers](https://docs.aws.amazon.com/apigateway/latest/developerguide/apigateway-use-lambda-authorizer.html)
- [Control access to REST APIs using JWT authorizers](https://docs.aws.amazon.com/apigateway/latest/developerguide/rest-api-jwt-authorizer.html)
- [Control access to HTTP APIs with JWT authorizers](https://docs.aws.amazon.com/apigateway/latest/developerguide/http-api-jwt-authorizer.html)
- [CORS for REST APIs](https://docs.aws.amazon.com/apigateway/latest/developerguide/how-to-cors.html)
- [Stream the integration response for proxy integrations](https://docs.aws.amazon.com/apigateway/latest/developerguide/response-transfer-mode.html)
- [Gateway response types](https://docs.aws.amazon.com/apigateway/latest/developerguide/supported-gateway-response-types.html)
- [Set up CloudWatch logging for REST APIs](https://docs.aws.amazon.com/apigateway/latest/developerguide/set-up-logging.html)
- [Mock integrations for REST APIs](https://docs.aws.amazon.com/apigateway/latest/developerguide/how-to-mock-integration.html)
- [Create routes for WebSocket APIs](https://docs.aws.amazon.com/apigateway/latest/developerguide/websocket-api-develop-routes.html)
- [Use @connections commands in your backend service](https://docs.aws.amazon.com/apigateway/latest/developerguide/apigateway-how-to-call-websocket-api-connections.html)
- [Private REST APIs in API Gateway](https://docs.aws.amazon.com/apigateway/latest/developerguide/apigateway-private-apis.html)
