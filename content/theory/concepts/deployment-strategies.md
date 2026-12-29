---
title: Deployment strategies
category: concepts
subjects:
  [
    AWS Elastic Beanstalk,
    AWS CodeDeploy,
    AWS Lambda,
    Amazon ECS,
    Amazon API Gateway,
    Amazon Route 53,
    AWS CloudFormation,
    AWS AppConfig,
  ]
outline: ["3.3.2", "3.3.6", "3.3.7"]
priority: medium
last_verified: 2026-12-24
---

# Deployment strategies

A deployment strategy defines how a new version replaces the old one: all targets at once, in batches, on new infrastructure, or by shifting traffic step by step. Exam questions describe requirements (no downtime, full capacity, lowest cost, fastest rollback, test with a small share of users) and ask for the strategy or for the AWS service setting that implements it.

## Core concepts

- **In-place.** The new version is installed on the existing targets. No new infrastructure.
- **All-at-once.** Every target is updated at the same time. Fastest, with an outage during the update.
- **Rolling.** Targets are updated in batches. The batch that is being updated is out of service, so capacity is reduced.
- **Rolling with additional batch.** A new batch of targets is launched first, then a rolling update runs. Capacity never drops below 100 percent.
- **Immutable.** The new version goes to a full set of new instances next to the old ones. The old instances are removed only after the new ones are healthy.
- **Blue/green.** Two complete environments. Blue runs the current version, green runs the new one. Traffic switches from blue to green, and blue stays available for rollback.
- **Canary.** A small share of traffic goes to the new version first. After an interval with no errors, the rest moves in one step.
- **Linear.** Traffic moves to the new version in equal increments at equal intervals, for example 10 percent every minute.
- **Traffic splitting.** A fixed share of traffic is routed to the new version for an evaluation period. Elastic Beanstalk uses this name for its canary policy.
- **A/B testing.** Two variants run at the same time to compare a business metric. It uses the same traffic weighting as canary, but the goal is measurement, not release safety.
- **Feature flag.** The code for a feature is deployed but disabled. A configuration change turns it on for some or all users, and off again without a deployment.
- **Bake time.** A wait after traffic is shifted, during which alarms are monitored before the old version is removed.

## Features and configuration

### Strategy comparison

| Strategy                      | Downtime                 | Rollback speed                    | Extra cost                              | Risk                                |
| ----------------------------- | ------------------------ | --------------------------------- | --------------------------------------- | ----------------------------------- |
| All-at-once                   | Yes                      | Slow, redeploy the old version    | None                                    | High, all users hit a bad version   |
| Rolling                       | No, but reduced capacity | Slow, redeploy the old version    | None                                    | Medium, two versions run together   |
| Rolling with additional batch | No, full capacity        | Slow, redeploy the old version    | Small, one extra batch                  | Medium, two versions run together   |
| Immutable                     | No                       | Fast, terminate the new instances | High, double capacity during deployment | Low                                 |
| Blue/green                    | No                       | Fastest, switch traffic back      | High, two environments                  | Low, but all users switch together  |
| Canary                        | No                       | Fast, shift the small share back  | Medium, both versions run               | Lowest, few users see a bad version |
| Linear                        | No                       | Fast, shift traffic back          | Medium, both versions run               | Low, exposure grows step by step    |
| Feature flag                  | No                       | Immediate, turn the flag off      | None                                    | Low, limited to the flagged feature |

### Which AWS service implements which strategy

| Service                       | Strategies                                                                                    | How                                                                                                                                          |
| ----------------------------- | --------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Elastic Beanstalk             | All at once, rolling, rolling with additional batch, immutable, traffic splitting, blue/green | `DeploymentPolicy` option in `aws:elasticbeanstalk:command`. Blue/green is a second environment plus a swap of environment URLs (CNAME swap) |
| CodeDeploy on EC2/on-premises | In-place (all-at-once, half, one at a time), blue/green                                       | Deployment configurations `CodeDeployDefault.AllAtOnce`, `HalfAtATime`, `OneAtATime`. Blue/green reroutes a load balancer                    |
| CodeDeploy on Lambda          | Canary, linear, all-at-once                                                                   | Shifts an alias between two versions, for example `LambdaCanary10Percent5Minutes`                                                            |
| CodeDeploy on ECS             | Blue/green with canary, linear, or all-at-once shifting                                       | Two target groups and task sets behind a load balancer                                                                                       |
| Amazon ECS (built in)         | Rolling, blue/green, linear, canary                                                           | Service `strategy` value `ROLLING`, `BLUE_GREEN`, `LINEAR`, or `CANARY`. Rolling uses `minimumHealthyPercent` and `maximumPercent`           |
| Amazon EKS                    | Rolling, recreate                                                                             | Kubernetes Deployment `strategy` with `maxSurge` and `maxUnavailable`                                                                        |
| Lambda alias weights          | Canary, A/B                                                                                   | `routing-config` with `AdditionalVersionWeights` on an alias                                                                                 |
| API Gateway canary release    | Canary                                                                                        | Canary settings on a stage with a traffic percentage, then promote                                                                           |
| Route 53 weighted routing     | Blue/green, canary, A/B at DNS level                                                          | Records with the same name and different weights                                                                                             |
| CloudFormation                | Rolling and replacing updates, blue/green for ECS                                             | `UpdatePolicy` attribute, change sets, automatic stack rollback                                                                              |
| AWS SAM                       | Canary, linear, all-at-once for Lambda                                                        | `AutoPublishAlias` plus `DeploymentPreference` (creates CodeDeploy resources)                                                                |
| AWS AppConfig                 | Linear and exponential rollout of configuration, feature flags, A/B experiments               | Deployment strategy with growth factor, deployment time, and bake time                                                                       |

### Elastic Beanstalk policies

| Policy                        | Deploys to                                      | Capacity during deployment | Rollback                                        |
| ----------------------------- | ----------------------------------------------- | -------------------------- | ----------------------------------------------- |
| All at once                   | Existing instances                              | Zero for a short time      | Manual redeploy                                 |
| Rolling                       | Existing instances                              | Reduced by one batch       | Manual redeploy                                 |
| Rolling with additional batch | New and existing instances                      | Full                       | Manual redeploy                                 |
| Immutable                     | New instances in a temporary Auto Scaling group | Full                       | Terminate the new instances                     |
| Traffic splitting             | New instances                                   | Full                       | Reroute traffic and terminate the new instances |
| Blue/green                    | A new environment                               | Full                       | Swap the URLs back                              |

Blue/green is the only Elastic Beanstalk option that changes DNS. Traffic splitting needs an Application Load Balancer. See [Elastic Beanstalk](../compute/elastic-beanstalk.md).

### Lambda alias weights

An alias can split traffic between two published versions. It cannot point to `$LATEST` when weighted.

```bash
# Send 10 percent of invocations of alias "live" to version 5, the rest stays on version 4
aws lambda update-alias --function-name orders --name live \
  --function-version 4 --routing-config 'AdditionalVersionWeights={"5"=0.1}'

# Complete the release
aws lambda update-alias --function-name orders --name live \
  --function-version 5 --routing-config 'AdditionalVersionWeights={}'
```

CodeDeploy and SAM automate these calls and add alarms and hooks. See [Lambda](../compute/lambda.md).

```yaml
OrdersFunction:
  Type: AWS::Serverless::Function
  Properties:
    AutoPublishAlias: live
    DeploymentPreference:
      Type: Canary10Percent10Minutes
      Alarms:
        - !Ref OrdersErrorsAlarm
      Hooks:
        PreTraffic: !Ref PreTrafficCheckFunction
        PostTraffic: !Ref PostTrafficCheckFunction
```

### API Gateway canary release

A canary release attaches a second deployment to an existing stage. A percentage of requests, chosen at random, goes to the canary. The canary can override stage variables and has its own logs and metrics. When the canary is healthy you promote it, which makes its deployment the stage deployment. See [API Gateway](../networking/api-gateway.md).

### Route 53 weighted routing

Two or more records share a name and type, and each has a weight from 0 to 255. Traffic share is the record weight divided by the sum of weights. DNS resolvers cache answers for the record TTL, so a weight change is not immediate. Use a low TTL. See [Route 53](../networking/route-53.md).

### CloudFormation

- A failed stack update rolls back to the previous state automatically.
- `UpdatePolicy` on an Auto Scaling group selects `AutoScalingRollingUpdate` (batches in place) or `AutoScalingReplacingUpdate` (a new group, similar to immutable).
- `UpdatePolicy` on a Lambda alias with `CodeDeployLambdaAliasUpdate` runs a CodeDeploy traffic shift.
- Change sets show the effect of an update before you run it.

See [CloudFormation](../developer-tools/cloudformation.md).

### Rollback options

| Service           | Automatic rollback                                                                        | Manual rollback                                                                                      |
| ----------------- | ----------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| CodeDeploy        | On deployment failure or when a CloudWatch alarm fires                                    | Redeploy a previous revision. A rollback is a new deployment                                         |
| CloudFormation    | On create or update failure. Rollback triggers watch up to 5 alarms for up to 180 minutes | Update the stack with the previous template. `ContinueUpdateRollback` fixes `UPDATE_ROLLBACK_FAILED` |
| Elastic Beanstalk | Immutable and traffic splitting terminate the new instances on failure                    | Redeploy a previous application version, or swap URLs back                                           |
| Lambda            | Through CodeDeploy alarms and hooks                                                       | Point the alias at the previous version                                                              |
| API Gateway       | None built in                                                                             | Remove the canary, or point the stage at a previous deployment                                       |
| Amazon ECS        | Deployment circuit breaker with `rollback=true`, or CloudWatch alarms                     | Update the service to the previous task definition revision                                          |
| CodePipeline (V2) | Stage rollback on failure                                                                 | `rollback-stage` to a previous successful execution                                                  |
| AppConfig         | CloudWatch alarm during deployment or bake time                                           | `StopDeployment`                                                                                     |
| Route 53          | Health checks remove an unhealthy record from the answers                                 | Set the weights back, limited by TTL                                                                 |

## Integrations and patterns

- **Pipeline with gates.** CodePipeline deploys to staging, runs tests, waits for a manual approval, then starts a canary or blue/green deployment in production. See [CodePipeline](../developer-tools/codepipeline.md).
- **Alarm-driven rollback.** A CloudWatch alarm on error rate or latency is attached to the CodeDeploy deployment group, the ECS service, the CloudFormation stack, or the AppConfig environment. See [CloudWatch](../observability/cloudwatch.md).
- **Validation hooks.** Lambda functions run tests before and after traffic shifts in CodeDeploy and in ECS deployments. See [CodeDeploy](../developer-tools/codedeploy.md).
- **Decouple release from deployment.** Deploy code with the feature turned off, then enable it gradually with AppConfig feature flags. See [AppConfig](../developer-tools/appconfig.md).
- **Backward compatible data changes.** During rolling, canary, and blue/green deployments two versions run against the same database. Schema changes must work with both versions.

## Security

Deployment roles need narrow permissions: the CodeDeploy service role, the CloudFormation execution role, and the pipeline role each act on your behalf. Blue/green and immutable deployments start new instances or tasks, which must get the same instance profile, task role, and security groups as the old ones. Hook functions that validate a deployment need their own least-privilege execution role.

## Monitoring and troubleshooting

- **Rolling deployment leaves mixed versions.** A batch failed after earlier batches succeeded. Redeploy the previous version or fix and redeploy.
- **Blue/green switch fails health checks.** The green environment is not registered as healthy in the target group. Check the health check path and security groups.
- **Canary looks healthy but the full release fails.** Traffic at low volume did not exercise the failing path. Add a bake time and alarms on error rate.
- **Weighted DNS shift is slow.** Clients cache the old answer for the TTL.
- **Lambda weighted alias shows uneven split.** Routing is probabilistic, so low traffic gives high variance.

## DVA-C03 notes

- DVA-C02 split this topic into skills 3.4.5, 3.4.8, and 3.4.11. DVA-C03 merges it into skill 3.3.6 (deployment strategies) and skill 3.3.7 (automatic or manual rollback, naming CloudFormation and CodeDeploy).
- DVA-C03 adds skill 3.3.2, which names ECS rolling updates and EKS manifests.
- Amazon ECS added built-in blue/green, linear, and canary strategies in 2025. Older material says ECS blue/green always needs CodeDeploy.
- Amazon CloudWatch Evidently, which older material lists for feature flags and A/B tests, reached end of support on 2025-10-16. AppConfig feature flags are the current answer, and AppConfig experiments (generally available since 2026-07-01) are the current answer for A/B tests.

## Facts and numbers

| Item                                     | Value                                             | Notes                                                                                 |
| ---------------------------------------- | ------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Lambda alias versions with weights       | 2                                                 | Both must be published versions                                                       |
| Route 53 record weight                   | 0 to 255                                          | 0 stops traffic to that record, unless every record with a higher weight is unhealthy |
| CloudFormation rollback triggers         | 5 alarms                                          | Monitoring time 0 to 180 minutes                                                      |
| CodeDeploy Lambda traffic shift duration | 48 hours                                          | Between first and last shift                                                          |
| ECS linear step percent                  | 3 to 100                                          | Step bake time 0 to 1,440 minutes                                                     |
| ECS rolling defaults (replica service)   | `minimumHealthyPercent` 100, `maximumPercent` 200 | Rolling batch size derives from these                                                 |

## Exam traps and tips

- **No downtime, full capacity, lowest extra cost on Elastic Beanstalk.** Rolling with additional batch. Rolling reduces capacity. Immutable costs more.
- **Fastest rollback on Elastic Beanstalk without a DNS change.** Immutable. Rollback only terminates the new instances.
- **Test a new Elastic Beanstalk version with a share of real traffic.** Traffic splitting.
- **Switch all users at once with an instant way back.** Blue/green. On Elastic Beanstalk that means swap environment URLs.
- **Send 10 percent of Lambda traffic to a new version, then all of it after 10 minutes.** Canary (`Canary10Percent10Minutes`). Linear moves 10 percent repeatedly.
- **Test a new API version with a small share of requests on the same stage.** API Gateway canary release, not a second stage.
- **Fastest deployment in a development environment, downtime accepted.** All-at-once.
- **Turn a feature off in production without a redeploy.** Feature flag in AppConfig. Changing a Lambda environment variable needs a function update, so it is the distractor.
- **Roll back automatically when the error rate rises.** CloudWatch alarm plus automatic rollback in CodeDeploy, ECS, AppConfig, or CloudFormation rollback triggers.
- **Shift traffic between two Regions or two stacks gradually.** Route 53 weighted records.

## Compared with

| Pair                       | Difference                                                                                                                  |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Rolling vs immutable       | Rolling reuses instances and reduces capacity. Immutable uses new instances and keeps the old ones until the end            |
| Immutable vs blue/green    | Immutable stays in one environment behind the same load balancer. Blue/green uses a second environment and a traffic switch |
| Canary vs linear           | Canary has two steps. Linear has many equal steps                                                                           |
| Canary vs A/B testing      | Canary checks that a release is safe. A/B testing compares variants on a business metric                                    |
| Feature flag vs deployment | A flag changes behavior without new code on the targets                                                                     |

## References

- [Deploying applications to Elastic Beanstalk environments](https://docs.aws.amazon.com/elasticbeanstalk/latest/dg/using-features.deploy-existing-version.html)
- [Elastic Beanstalk deployment policies and settings](https://docs.aws.amazon.com/elasticbeanstalk/latest/dg/using-features.rolling-version-deploy.html)
- [Working with deployment configurations in CodeDeploy](https://docs.aws.amazon.com/codedeploy/latest/userguide/deployment-configurations.html)
- [Implement Lambda canary deployments using a weighted alias](https://docs.aws.amazon.com/lambda/latest/dg/configuring-alias-routing.html)
- [Deploying serverless applications gradually with AWS SAM](https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/automating-updates-to-serverless-apps.html)
- [Set up an API Gateway canary release deployment](https://docs.aws.amazon.com/apigateway/latest/developerguide/canary-release.html)
- [Amazon ECS DeploymentConfiguration API reference](https://docs.aws.amazon.com/AmazonECS/latest/APIReference/API_DeploymentConfiguration.html)
- [Amazon ECS blue/green deployments](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/deployment-type-blue-green.html)
- [How the Amazon ECS deployment circuit breaker detects failures](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/deployment-circuit-breaker.html)
- [Amazon CloudWatch document history (CloudWatch Evidently end of support notice)](https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/DocumentHistory.html)
- [AWS AppConfig launches managed experimentation tools for A/B testing](https://aws.amazon.com/about-aws/whats-new/2026/6/aws-appconfig-experimentation/)
- [Route 53 weighted routing](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/routing-policy-weighted.html)
- [Roll back your CloudFormation stack on alarm breach with rollback triggers](https://docs.aws.amazon.com/AWSCloudFormation/latest/UserGuide/using-cfn-rollback-triggers.html)
- [CloudFormation UpdatePolicy attribute](https://docs.aws.amazon.com/AWSCloudFormation/latest/TemplateReference/aws-attribute-updatepolicy.html)
