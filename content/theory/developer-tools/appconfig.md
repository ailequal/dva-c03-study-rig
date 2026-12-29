---
title: AWS AppConfig
category: developer-tools
subjects: [AWS AppConfig]
outline: ["3.1.4", "3.3.6", "3.3.7"]
priority: medium
last_verified: 2026-12-24
---

# AWS AppConfig

AWS AppConfig is a tool in AWS Systems Manager that deploys configuration data and feature flags to running applications without a code deployment. It validates a configuration before release, rolls it out gradually, and rolls it back when a CloudWatch alarm fires. Exam questions ask how to change application behavior at run time, how to release a feature to a share of users, and how AppConfig differs from Parameter Store and environment variables.

## Core concepts

- **Application.** A namespace for the configuration of one application or service.
- **Environment.** A deployment target group inside an application, such as `dev`, `staging`, or `prod`. An environment can have CloudWatch alarms (monitors) that trigger a rollback.
- **Configuration profile.** A pointer to the configuration data (its URI), its type, and optional validators.
- **Hosted configuration version.** A numbered, immutable version of the data in the AppConfig hosted configuration store.
- **Deployment strategy.** How fast a new version reaches the clients and how long AppConfig watches for alarms afterward.
- **Deployment.** One rollout of one configuration version to one environment with one strategy.
- **AWS AppConfig Agent.** A local process that fetches, caches, and refreshes configuration for the application. On Lambda it runs as an extension layer.

## Features and configuration

### Configuration profile types

| Type          | Profile type value           | Storage                            | Use                                                               |
| ------------- | ---------------------------- | ---------------------------------- | ----------------------------------------------------------------- |
| Feature flags | `AWS.AppConfig.FeatureFlags` | Hosted configuration store only    | On and off switches with optional attributes and constraints      |
| Freeform      | `AWS.Freeform`               | Hosted store or an external source | Any JSON, YAML, or text, such as throttling limits or allow lists |

Multi-variant feature flags return different values to different callers. The application sends context (for example a user ID or tier), and rules on the flag pick the variant. AppConfig also has profile types for AI model invocation settings and AI prompts, stored in the hosted store.

### Configuration sources for freeform profiles

| Source                               | Notes                                                                                                                                   |
| ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------- |
| AppConfig hosted configuration store | Recommended. Versioned, no other service to manage. Created with `CreateHostedConfigurationVersion`                                     |
| Amazon S3                            | Any file type, up to 1 MB on the S3 source page (the quotas table of the same guide says 2 MB). The bucket must have versioning enabled |
| Systems Manager Parameter Store      | Standard and `SecureString` parameters                                                                                                  |
| AWS Secrets Manager                  | A secret                                                                                                                                |
| Systems Manager document store       | YAML, JSON, or text documents                                                                                                           |
| AWS CodePipeline                     | A pipeline delivers the configuration file                                                                                              |

With an external source, AppConfig reads the data at deployment time through a retrieval role. A change in S3 or Parameter Store reaches the application only after a new AppConfig deployment.

### Validators

A configuration profile can have up to two validators. AppConfig runs them before a deployment starts. If validation fails, the deployment does not start.

- **JSON Schema.** Syntactic check of a freeform JSON configuration: required keys, types, ranges. AppConfig supports JSON Schema version 4 for inline schemas. Use a Lambda validator for other versions. Feature flag profiles are validated against a built-in schema.
- **AWS Lambda function.** Semantic check with your own code, for example "the limit is lower than the database connection quota". Supported for freeform and feature flag profiles. AppConfig needs permission to invoke the function.

```json
{
  "$schema": "http://json-schema.org/draft-04/schema#",
  "type": "object",
  "properties": {
    "maxItemsPerOrder": { "type": "integer", "minimum": 1, "maximum": 500 }
  },
  "required": ["maxItemsPerOrder"]
}
```

### Deployment strategies

A strategy has four settings.

- **Deployment type.** `LINEAR` grows in equal steps. `EXPONENTIAL` grows by the formula `G*(2^N)`, for example 2, 4, 8, 16 percent with a growth factor of 2.
- **Growth factor (step percentage).** The share of clients targeted in each step.
- **Deployment duration.** The time over which the rollout runs.
- **Final bake time.** The time AppConfig keeps watching alarms after the configuration reaches 100 percent.

| Predefined strategy                       | Behavior                                                                                    | Bake time  |
| ----------------------------------------- | ------------------------------------------------------------------------------------------- | ---------- |
| `AppConfig.AllAtOnce`                     | All targets immediately                                                                     | 10 minutes |
| `AppConfig.Linear50PercentEvery30Seconds` | 50 percent every 30 seconds. For testing and demos                                          | 1 minute   |
| `AppConfig.Linear20PercentEvery6Minutes`  | 20 percent every 6 minutes, 30 minutes in total. AWS recommended for production             | 30 minutes |
| `AppConfig.Canary10Percent20Minutes`      | Exponential with a 10 percent growth factor over 20 minutes. AWS recommended for production | 10 minutes |

```bash
aws appconfig start-deployment \
  --application-id abc1234 --environment-id def5678 \
  --configuration-profile-id ghi9012 --configuration-version 3 \
  --deployment-strategy-id AppConfig.Linear20PercentEvery6Minutes
```

### Automatic rollback

Attach CloudWatch alarms to the environment, with an IAM role that allows `cloudwatch:DescribeAlarms`. If an alarm goes to `ALARM` or `INSUFFICIENT_DATA` during the deployment or the bake time, AppConfig rolls back to the previous configuration version. `StopDeployment` rolls back a deployment that is still in progress. For a completed deployment, `StopDeployment` with `AllowRevert` reverts to the previous version. A deployment does not roll back when the alarm actions are disabled. Deployment states include `VALIDATING`, `DEPLOYING`, `BAKING`, `COMPLETE`, `ROLLING_BACK`, and `ROLLED_BACK`.

### Retrieving configuration with the data plane API

The `appconfigdata` API has two actions. The older `GetConfiguration` action is deprecated.

1. Call `StartConfigurationSession` once, with the application, environment, and configuration profile identifiers. It returns an `InitialConfigurationToken`.
2. Call `GetLatestConfiguration` with the token. The response has the configuration, a `NextPollConfigurationToken`, and `NextPollIntervalInSeconds`.
3. Poll again with the new token. The `Configuration` field is empty when the client already has the latest version, so keep the cached copy.

A token is used once and is valid for up to 24 hours. An expired token returns `BadRequestException`, and the client must start a new session.

```bash
aws appconfigdata start-configuration-session \
  --application-identifier orders --environment-identifier prod \
  --configuration-profile-identifier feature-flags

aws appconfigdata get-latest-configuration --configuration-token <token> config.json
```

### Retrieving configuration with the AppConfig Agent

The agent is the recommended method. It manages the session, the tokens, the polling, and a local cache. The application reads the configuration with an HTTP GET on `localhost:2772`.

- **Lambda.** Add the AWS AppConfig Agent Lambda extension as a layer. Each execution environment keeps its own cache.
- **Amazon EC2, Amazon ECS, Amazon EKS.** Run the agent as a process or as a sidecar container.

```python
import json
import urllib.request

URL = "http://localhost:2772/applications/orders/environments/prod/configurations/feature-flags"

def handler(event, context):
    with urllib.request.urlopen(URL) as response:
        flags = json.loads(response.read())
    if flags["new_checkout"]["enabled"]:
        return {"checkout": "v2"}
    return {"checkout": "v1"}
```

Settings are environment variables: `AWS_APPCONFIG_EXTENSION_POLL_INTERVAL_SECONDS` (default 45), `AWS_APPCONFIG_EXTENSION_HTTP_PORT` (default 2772), and `AWS_APPCONFIG_EXTENSION_PREFETCH_LIST` (fetch at start to shorten cold starts).

## Integrations and patterns

- **Feature flags and dark launches.** Deploy the code with the flag off, then enable it with a gradual AppConfig deployment. See [Deployment strategies](../concepts/deployment-strategies.md).
- **Operational tuning.** Change log levels, throttling limits, or allow lists at run time.
- **Kill switch.** A flag that disables a feature during an incident, deployed with `AppConfig.AllAtOnce`.
- **Secrets and parameters.** A freeform profile can point at a Secrets Manager secret or a Parameter Store parameter, which adds validation and gradual rollout. See [Secrets Manager and Parameter Store](../security/secrets-manager-parameter-store.md).
- **CodePipeline.** AppConfig is a deploy action provider, so a pipeline can release configuration. See [CodePipeline](codepipeline.md).
- **Lambda.** The extension layer avoids an API call on every invocation. See [Lambda](../compute/lambda.md).

## Security

- The application role needs `appconfig:StartConfigurationSession` and `appconfig:GetLatestConfiguration` on the application, environment, and configuration profile resources.
- A configuration encrypted with a customer managed key needs `kms:Decrypt` for the reader.
- External sources need a retrieval role that AppConfig assumes to read the S3 object, parameter, or secret.
- The rollback monitor needs a role with `cloudwatch:DescribeAlarms`.
- Feature flags and freeform data in the hosted store are not meant for secrets. Keep secrets in Secrets Manager.

## Monitoring and troubleshooting

- **Deployment rolled back.** An environment alarm went to `ALARM` or `INSUFFICIENT_DATA`. Check the alarm history and the deployment event log.
- **Deployment does not start.** A validator rejected the configuration. Read the validation error, which names the failed schema rule or the Lambda error.
- **Application still shows the old value.** The rollout has not reached that client, or the agent has not polled yet. The delay is the strategy duration plus the poll interval.
- **`BadRequestException` on `GetLatestConfiguration`.** The token expired or was reused. Start a new session.
- **High AppConfig cost or throttling.** The code calls the API on every request. Use the agent or cache the configuration and honor `NextPollIntervalInSeconds`.

## DVA-C03 notes

AppConfig is in scope for both versions. DVA-C02 named it in skill 3.1.5. DVA-C03 names it in skill 3.1.4 next to Parameter Store, Secrets Manager, API Gateway, and Lambda, so expect comparison questions. The `GetConfiguration` API is deprecated in favor of the `appconfigdata` session API. The default hosted configuration size is now 2,048 KB (older material says 1 MB). Multi-variant flags and AI configuration profile types are newer than most DVA-C02 material. AppConfig experiments, generally available since 2026-07-01, run A/B tests on feature flags and replace CloudWatch Evidently for that use.

## Facts and numbers

| Item                                   | Value            | Notes                      |
| -------------------------------------- | ---------------- | -------------------------- |
| Hosted configuration size              | 2,048 KB default | Adjustable, up to 4,000 KB |
| Validators per configuration profile   | 2                | Hard limit                 |
| Configuration token validity           | 24 hours         | Then `BadRequestException` |
| Agent default poll interval            | 45 seconds       | Configurable               |
| Agent default port                     | 2772             | Configurable               |
| Applications per Region                | 100              | Adjustable                 |
| Environments per application           | 20               | Adjustable                 |
| Configuration profiles per application | 100              | Adjustable                 |
| Deployment strategies per Region       | 20               | Adjustable                 |

## Exam traps and tips

- **Release a feature to users gradually and turn it off at once if errors rise.** AppConfig feature flag with a linear or canary strategy and a CloudWatch alarm on the environment.
- **Change a setting in many Lambda functions without redeploying them.** AppConfig with the Lambda extension. Environment variables need a function update for each function.
- **Prevent a malformed configuration from reaching production.** Add a JSON Schema validator, or a Lambda validator for logic checks.
- **Which API calls fetch configuration.** `StartConfigurationSession` then `GetLatestConfiguration`. `GetConfiguration` is deprecated and is the distractor.
- **Lambda function calls AppConfig on every invocation and is slow.** Add the AppConfig Agent Lambda extension, which caches locally on port 2772.
- **Configuration updated in S3 but the application did not change.** Start a new AppConfig deployment. AppConfig reads the source only at deployment time.
- **Store a database password.** Secrets Manager, not AppConfig feature flags.

## Compared with

| Aspect                    | AppConfig                            | Parameter Store                 | Lambda environment variables                |
| ------------------------- | ------------------------------------ | ------------------------------- | ------------------------------------------- |
| Change takes effect       | After a deployment, at the next poll | At the next `GetParameter` call | After a function update                     |
| Gradual rollout           | Yes                                  | No                              | No                                          |
| Validation before release | JSON Schema, Lambda                  | Allowed pattern only            | None                                        |
| Automatic rollback        | Yes, on CloudWatch alarms            | No                              | No                                          |
| Feature flags             | Built in                             | Manual convention               | Manual convention                           |
| Secrets                   | Not intended                         | `SecureString`                  | Encrypted at rest, visible in configuration |
| Size                      | 2,048 KB default in the hosted store | 4 KB standard, 8 KB advanced    | 4 KB total                                  |

## References

- [What is AWS AppConfig?](https://docs.aws.amazon.com/appconfig/latest/userguide/what-is-appconfig.html)
- [Creating a configuration profile in AWS AppConfig](https://docs.aws.amazon.com/appconfig/latest/userguide/appconfig-creating-configuration-profile.html)
- [Creating a free form configuration profile in AWS AppConfig](https://docs.aws.amazon.com/appconfig/latest/userguide/appconfig-free-form-configurations-creating.html)
- [Understanding validators](https://docs.aws.amazon.com/appconfig/latest/userguide/appconfig-creating-configuration-and-profile-validators.html)
- [Working with deployment strategies](https://docs.aws.amazon.com/appconfig/latest/userguide/appconfig-creating-deployment-strategy.html)
- [Using predefined deployment strategies](https://docs.aws.amazon.com/appconfig/latest/userguide/appconfig-creating-deployment-strategy-predefined.html)
- [Monitoring deployments for automatic rollback](https://docs.aws.amazon.com/appconfig/latest/userguide/monitoring-deployments.html)
- [Retrieving configuration data without AWS AppConfig Agent](https://docs.aws.amazon.com/appconfig/latest/userguide/about-data-plane.html)
- [What is AWS AppConfig Agent?](https://docs.aws.amazon.com/appconfig/latest/userguide/appconfig-agent.html)
- [Using AWS AppConfig Agent with AWS Lambda](https://docs.aws.amazon.com/appconfig/latest/userguide/appconfig-integration-lambda-extensions.html)
- [AWS AppConfig endpoints and quotas](https://docs.aws.amazon.com/general/latest/gr/appconfig.html)
- [AWS AppConfig launches managed experimentation tools for A/B testing](https://aws.amazon.com/about-aws/whats-new/2026/6/aws-appconfig-experimentation/)
