---
title: AWS CodeDeploy
category: developer-tools
subjects: [AWS CodeDeploy]
outline: ["3.3.4", "3.3.6", "3.3.7", "4.1.4", "4.2.3"]
priority: high
last_verified: 2026-12-24
---

# AWS CodeDeploy

AWS CodeDeploy automates the deployment of application revisions to Amazon EC2 instances, on-premises servers, AWS Lambda functions, and Amazon ECS services. Exam questions test the `appspec.yml` structure, the order of lifecycle event hooks, the predefined deployment configurations, rollback behavior, and how to find the cause of a failed deployment.

## Core concepts

- **Compute platform.** The target type of an application: `Server` (EC2/on-premises), `Lambda`, or `ECS`. You choose it when you create the application and cannot change it.
- **Application.** A name that groups deployment groups, revisions, and deployments for one compute platform.
- **Deployment group.** The set of targets plus the deployment settings: deployment type, deployment configuration, load balancer, alarms, triggers, and rollback settings.
- **Revision.** The version to deploy. For EC2/on-premises it is an archive (`.zip`, `.tar`, `.tar.gz`) with the AppSpec file and the application files, stored in Amazon S3 or GitHub. For Lambda and ECS it is the AppSpec file only.
- **AppSpec file.** The YAML or JSON file that tells CodeDeploy what to deploy and which hooks to run.
- **Deployment configuration.** The rules for how fast the deployment proceeds and when it counts as failed.
- **Lifecycle event hook.** A named point in a deployment where CodeDeploy runs your script (EC2/on-premises) or your Lambda function (Lambda and ECS).
- **CodeDeploy agent.** Software on each EC2 or on-premises instance that polls CodeDeploy and runs the deployment.
- **Service role.** The IAM role that CodeDeploy assumes to read tags, call Auto Scaling, Elastic Load Balancing, Lambda, ECS, and CloudWatch.

## Features and configuration

### Compute platforms

| Platform        | Agent needed | Deployment types                | Revision content                           | Traffic control                               |
| --------------- | ------------ | ------------------------------- | ------------------------------------------ | --------------------------------------------- |
| EC2/on-premises | Yes          | In-place, blue/green (EC2 only) | Archive with `appspec.yml`, files, scripts | Minimum healthy hosts, optional load balancer |
| Lambda          | No           | Blue/green only                 | AppSpec file (YAML or JSON)                | Alias shifts between two function versions    |
| ECS             | No           | Blue/green only                 | AppSpec file (YAML or JSON)                | Load balancer shifts between two task sets    |

On-premises servers support in-place deployments only. Each on-premises server needs the agent and must be registered with CodeDeploy (`aws deploy register-on-premises-instance`, or `aws deploy register` for the IAM user method that AWS does not recommend), then tagged with on-premises instance tags.

### The CodeDeploy agent

- Required only for the EC2/on-premises platform.
- Communicates outbound over HTTPS on port 443. It needs a route to the CodeDeploy and Amazon S3 endpoints (public IP, NAT gateway, or VPC endpoints).
- Runs with the permissions of the EC2 instance profile, which must allow reading the revision from the S3 bucket.
- Install it with AWS Systems Manager (recommended) or from the Regional S3 bucket.
- Check it on Linux with `systemctl status codedeploy-agent`.
- Keeps the last revisions on disk. The `:max_revisions:` setting in the agent configuration file controls how many (default 5).

### Deployment groups

For EC2/on-premises, a deployment group selects instances by EC2 tags, on-premises tags, Amazon EC2 Auto Scaling groups, or a mix. For Lambda, it holds the deployment configuration, alarms, and rollback settings. For ECS, it names the cluster, the service, the load balancer listeners, and two target groups.

When an Auto Scaling group is in the deployment group, CodeDeploy adds a lifecycle hook to it. Each instance that scales out receives the last successful revision before it takes traffic.

### In-place and blue/green on EC2

| Aspect                     | In-place                                                 | Blue/green                                                                                        |
| -------------------------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Targets                    | The existing instances                                   | A new (replacement) set of instances                                                              |
| How                        | Stop the application, install the new revision, start it | Install on replacement instances, reroute the load balancer, then keep or terminate the originals |
| Load balancer              | Optional                                                 | Required                                                                                          |
| Capacity during deployment | Reduced, per minimum healthy hosts                       | Full                                                                                              |
| Rollback                   | Redeploy the previous revision                           | Reroute traffic to the original instances while they still exist                                  |
| Extra cost                 | None                                                     | A second fleet for the duration                                                                   |
| On-premises                | Supported                                                | Not supported                                                                                     |

For blue/green on EC2, CodeDeploy can copy an Auto Scaling group to create the replacement instances, or you can provide them. You choose whether to reroute traffic immediately or wait for a manual continue, and how long to keep the original instances (up to 48 hours).

### AppSpec file for EC2/on-premises

The file must be named `appspec.yml`, must be YAML, and must sit in the root of the revision. Sections: `version` (always `0.0`), `os` (`linux` or `windows`), `files`, `permissions` (Linux only), and `hooks`.

```yaml
version: 0.0
os: linux
files:
  - source: /build
    destination: /var/www/app
file_exists_behavior: OVERWRITE
permissions:
  - object: /var/www/app
    owner: appuser
    group: appuser
    mode: "755"
hooks:
  ApplicationStop:
    - location: scripts/stop.sh
      timeout: 60
      runas: root
  BeforeInstall:
    - location: scripts/install_dependencies.sh
      timeout: 300
      runas: root
  AfterInstall:
    - location: scripts/configure.sh
  ApplicationStart:
    - location: scripts/start.sh
      timeout: 60
  ValidateService:
    - location: scripts/health_check.sh
      timeout: 120
```

- `files` tells the agent what to copy during the `Install` event. `source` is relative to the revision root.
- `file_exists_behavior` is `DISALLOW` (default, the deployment fails), `OVERWRITE`, or `RETAIN`.
- Each hook lists scripts with `location`, optional `timeout` in seconds, and optional `runas`.
- A script that exits with a non-zero code fails the lifecycle event and the deployment to that instance.

### AppSpec file for Lambda

The file names one function, the alias that receives traffic, and the two versions. Hooks are Lambda function names.

```yaml
version: 0.0
Resources:
  - ordersFunction:
      Type: AWS::Lambda::Function
      Properties:
        Name: "orders"
        Alias: "live"
        CurrentVersion: "4"
        TargetVersion: "5"
Hooks:
  - BeforeAllowTraffic: "ordersPreTrafficCheck"
  - AfterAllowTraffic: "ordersPostTrafficCheck"
```

### AppSpec file for ECS

The file names the new task definition and the container and port that the load balancer targets.

```yaml
version: 0.0
Resources:
  - TargetService:
      Type: AWS::ECS::Service
      Properties:
        TaskDefinition: "arn:aws:ecs:us-east-1:111122223333:task-definition/orders:7"
        LoadBalancerInfo:
          ContainerName: "orders"
          ContainerPort: 8080
Hooks:
  - BeforeInstall: "checkBeforeInstall"
  - AfterInstall: "checkAfterInstall"
  - AfterAllowTestTraffic: "runIntegrationTests"
  - BeforeAllowTraffic: "checkBeforeTraffic"
  - AfterAllowTraffic: "checkAfterTraffic"
```

### Lifecycle event hooks for EC2/on-premises

Events marked "agent" are reserved for the CodeDeploy agent and cannot run scripts.

In-place deployment order (the six traffic events run only when the deployment group has a load balancer):

1. `BeforeBlockTraffic`
2. `BlockTraffic` (agent)
3. `AfterBlockTraffic`
4. `ApplicationStop`
5. `DownloadBundle` (agent)
6. `BeforeInstall`
7. `Install` (agent)
8. `AfterInstall`
9. `ApplicationStart`
10. `ValidateService`
11. `BeforeAllowTraffic`
12. `AllowTraffic` (agent)
13. `AfterAllowTraffic`

Blue/green deployment order:

1. On the replacement instances: `ApplicationStop`, `DownloadBundle`, `BeforeInstall`, `Install`, `AfterInstall`, `ApplicationStart`, `ValidateService`.
2. On the replacement instances: `BeforeAllowTraffic`, `AllowTraffic`, `AfterAllowTraffic`.
3. On the original instances: `BeforeBlockTraffic`, `BlockTraffic`, `AfterBlockTraffic`.

What each scriptable hook is for:

| Hook                 | Typical use                                                                        |
| -------------------- | ---------------------------------------------------------------------------------- |
| `ApplicationStop`    | Stop the running application. Uses the scripts of the previous successful revision |
| `BeforeInstall`      | Decrypt files, back up the current version, install packages                       |
| `AfterInstall`       | Configure the application, change file permissions                                 |
| `ApplicationStart`   | Start or restart services                                                          |
| `ValidateService`    | Verify the deployment (health check, smoke test)                                   |
| `BeforeBlockTraffic` | Run tasks before the instance is deregistered from the load balancer               |
| `AfterBlockTraffic`  | Run tasks after the instance is deregistered                                       |
| `BeforeAllowTraffic` | Run tasks before the instance is registered with the load balancer                 |
| `AfterAllowTraffic`  | Run tasks after the instance is registered                                         |

Facts to remember:

- `ApplicationStop` does not run on the first deployment to an instance, because no previous revision exists.
- `ApplicationStop`, `BeforeBlockTraffic`, and `AfterBlockTraffic` run the scripts from the previous successful revision. All other hooks run the scripts from the new revision.
- Hook scripts can read these environment variables: `APPLICATION_NAME`, `DEPLOYMENT_ID`, `DEPLOYMENT_GROUP_NAME`, `DEPLOYMENT_GROUP_ID`, `LIFECYCLE_EVENT`.

### Lifecycle event hooks for Lambda

Order: `BeforeAllowTraffic`, then `AllowTraffic` (CodeDeploy shifts the alias, not scriptable), then `AfterAllowTraffic`.

- `BeforeAllowTraffic` runs before any traffic reaches the new version. Use it for smoke tests against the new version.
- `AfterAllowTraffic` runs after all traffic is shifted. Use it for final validation.

Each hook is a Lambda function. It must report its result with `PutLifecycleEventHookExecutionStatus`. If CodeDeploy receives no result within one hour, the deployment fails.

```python
import boto3

codedeploy = boto3.client("codedeploy")

def handler(event, context):
    status = "Succeeded"  # or "Failed" after running the checks
    codedeploy.put_lifecycle_event_hook_execution_status(
        deploymentId=event["DeploymentId"],
        lifecycleEventHookExecutionId=event["LifecycleEventHookExecutionId"],
        status=status,
    )
```

### Lifecycle event hooks for ECS

Order, with the non-scriptable events in parentheses:

1. `BeforeInstall`. Runs before the replacement task set is created. A rollback is not possible at this point.
2. (`Install`). CodeDeploy creates the replacement task set.
3. `AfterInstall`. Runs after the replacement task set is created.
4. (`TestTraffic`). The optional test listener routes to the replacement task set.
5. `AfterAllowTestTraffic`. Run validation tests through the test listener here.
6. `BeforeAllowTraffic`. Runs before production traffic shifts.
7. (`AllowTraffic`). Production traffic shifts according to the deployment configuration.
8. `AfterAllowTraffic`. Runs after production traffic is shifted.

ECS hooks are Lambda functions and use the same `PutLifecycleEventHookExecutionStatus` callback. A hook that returns `Failed` from `AfterInstall` onward can trigger a rollback.

### Deployment configurations

EC2/on-premises configurations work with a minimum healthy hosts value. The default is `CodeDeployDefault.OneAtATime`.

| Configuration                   | Behavior                                                        | Deployment succeeds when                                             |
| ------------------------------- | --------------------------------------------------------------- | -------------------------------------------------------------------- |
| `CodeDeployDefault.AllAtOnce`   | Deploys to as many instances as possible at once                | At least one instance succeeds                                       |
| `CodeDeployDefault.HalfAtATime` | Deploys to up to half of the instances at a time (rounded down) | At least half succeed (rounded up)                                   |
| `CodeDeployDefault.OneAtATime`  | Deploys to one instance at a time                               | All succeed, except that a failure on the last instance is tolerated |

Lambda and ECS configurations shift traffic.

| Type        | Behavior                                                            | Lambda presets                                                                          | ECS presets                                                          |
| ----------- | ------------------------------------------------------------------- | --------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| Canary      | Two increments: a first percentage, then the rest after an interval | `LambdaCanary10Percent5Minutes`, `10Minutes`, `15Minutes`, `30Minutes`                  | `ECSCanary10Percent5Minutes`, `ECSCanary10Percent15Minutes`          |
| Linear      | Equal increments at equal intervals                                 | `LambdaLinear10PercentEvery1Minute`, `Every2Minutes`, `Every3Minutes`, `Every10Minutes` | `ECSLinear10PercentEvery1Minutes`, `ECSLinear10PercentEvery3Minutes` |
| All-at-once | All traffic shifts at once                                          | `LambdaAllAtOnce`                                                                       | `ECSAllAtOnce`                                                       |

All preset names start with `CodeDeployDefault.`. You can create custom configurations with `aws deploy create-deployment-config`: `--minimum-healthy-hosts type=HOST_COUNT|FLEET_PERCENT,value=N` for EC2, or `--traffic-routing-config` with `TimeBasedCanary` or `TimeBasedLinear` for Lambda and ECS. With a Network Load Balancer, ECS supports only `CodeDeployDefault.ECSAllAtOnce`.

### Rollback

A rollback is a new deployment with a new deployment ID. CodeDeploy redeploys the last known good revision. It does not restore a snapshot.

- **Automatic rollback when a deployment fails.** Event `DEPLOYMENT_FAILURE`.
- **Automatic rollback when alarm thresholds are met.** Event `DEPLOYMENT_STOP_ON_ALARM`. Add CloudWatch alarms to the deployment group. When an alarm goes to `ALARM` during the deployment, CodeDeploy stops the deployment and rolls back.
- **Manual rollback.** Create a new deployment with a previous revision, or stop a running deployment and choose to roll back.

You set automatic rollback on the deployment group and can override it for one deployment. For Lambda, a rollback shifts the alias back to the original version. For ECS, it reroutes traffic to the original task set. For EC2 blue/green, it reroutes the load balancer to the original instances if they still exist.

```bash
aws deploy update-deployment-group \
  --application-name orders \
  --current-deployment-group-name prod \
  --auto-rollback-configuration enabled=true,events=DEPLOYMENT_FAILURE,DEPLOYMENT_STOP_ON_ALARM \
  --alarm-configuration 'enabled=true,alarms=[{name=orders-5xx}]'
```

During a rollback or redeployment on EC2, CodeDeploy first removes the files that the last successful deployment installed, using a cleanup file. Files that your scripts created are not in the cleanup file and stay on the instance.

### Triggers and notifications

- **Triggers.** A deployment group publishes to an Amazon SNS topic on deployment events (`DeploymentStart`, `DeploymentSuccess`, `DeploymentFailure`, `DeploymentStop`, `DeploymentRollback`, `DeploymentReady`) and instance events (`InstanceStart`, `InstanceSuccess`, `InstanceFailure`, `InstanceReady`). The SNS topic can fan out to email, SQS, or Lambda.
- **EventBridge.** CodeDeploy emits `CodeDeploy Deployment State-change Notification` and `CodeDeploy Instance State-change Notification` events. Use a rule to invoke a Lambda function or start another workflow.
- **Notification rules.** The Developer Tools console can send deployment events to an SNS topic or a chat channel.

### CLI commands

```bash
# Bundle the current folder and upload it to S3 as a revision
aws deploy push --application-name orders \
  --s3-location s3://my-revisions/orders-1.4.zip --source .

# Deploy the revision
aws deploy create-deployment --application-name orders \
  --deployment-group-name prod \
  --deployment-config-name CodeDeployDefault.HalfAtATime \
  --s3-location bucket=my-revisions,key=orders-1.4.zip,bundleType=zip

# Inspect and stop
aws deploy get-deployment --deployment-id d-EXAMPLE111
aws deploy list-deployment-targets --deployment-id d-EXAMPLE111
aws deploy stop-deployment --deployment-id d-EXAMPLE111 --auto-rollback-enabled
```

Useful `create-deployment` options: `--file-exists-behavior`, `--ignore-application-stop-failures`, `--auto-rollback-configuration`, `--update-outdated-instances-only`, and `--override-alarm-configuration` (for example to turn off alarm polling for a fix deployment). The `deploymentMode` parameter accepts `STANDARD` (default) or `RESTART`, which restarts the application from the last successful revision without a new download. `RESTART` works only for EC2/on-premises in-place deployments.

## Integrations and patterns

- **CodePipeline.** Deploy actions use the providers `CodeDeploy` (EC2 and on-premises instances, per the action reference) and `CodeDeployToECS` (ECS blue/green, which needs `appspec.yaml` and `taskdef.json` in the input artifacts). A pipeline usually shifts Lambda traffic through a CloudFormation deploy action whose AWS SAM template sets `DeploymentPreference`, which creates the CodeDeploy deployment. See [CodePipeline](codepipeline.md).
- **AWS SAM.** `AutoPublishAlias` plus `DeploymentPreference` on a function creates the CodeDeploy application, deployment group, and traffic shifting for you. `Hooks` maps `PreTraffic` and `PostTraffic` to the `BeforeAllowTraffic` and `AfterAllowTraffic` hooks. See [SAM](sam.md).
- **Elastic Load Balancing.** In-place deployments deregister each instance before the update and register it again after. Blue/green deployments reroute the listener. See [ELB and Auto Scaling](../networking/elb-auto-scaling.md).
- **Amazon EC2 Auto Scaling.** Scaled-out instances receive the last successful revision.
- **Amazon ECS.** The service must use the `CODE_DEPLOY` deployment controller, with a load balancer, a production listener, an optional test listener, and two target groups. See [ECS and Fargate](../containers/ecs-fargate.md).
- **CloudWatch alarms.** Alarms on the deployment group stop and roll back a deployment.

For the strategy trade-offs, see [Deployment strategies](../concepts/deployment-strategies.md).

## Security

- **Service role.** Trusts `codedeploy.amazonaws.com`. AWS managed policies: `AWSCodeDeployRole` (EC2/on-premises), `AWSCodeDeployRoleForLambda`, `AWSCodeDeployRoleForECS`.
- **Instance profile.** The EC2 instance role must allow `s3:GetObject` and `s3:ListBucket` on the revision bucket (managed policy `AmazonEC2RoleforAWSCodeDeploy`). Add `kms:Decrypt` when the bucket uses a customer managed key.
- **On-premises instances.** Each server authenticates with an IAM user or with temporary credentials from an IAM role that it refreshes through AWS STS.
- **Hook functions.** The Lambda execution role of a hook needs `codedeploy:PutLifecycleEventHookExecutionStatus`.
- **Secrets in hook scripts.** Read them from Secrets Manager or Parameter Store at run time with the instance role. Do not put them in the revision.

## Monitoring and troubleshooting

### Where the logs are

| Log                              | Linux path                                                                                     | Content                                                 |
| -------------------------------- | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| Agent log                        | `/var/log/aws/codedeploy-agent/codedeploy-agent.log`                                           | Agent start, polling, credential and connection errors  |
| Deployment log (all deployments) | `/opt/codedeploy-agent/deployment-root/deployment-logs/codedeploy-agent-deployments.log`       | Output of hook scripts                                  |
| Script log (one deployment)      | `/opt/codedeploy-agent/deployment-root/<deployment-group-id>/<deployment-id>/logs/scripts.log` | `stdout` and `stderr` of the scripts of that deployment |

On Windows Server the agent log is `C:\ProgramData\Amazon\CodeDeploy\log\codedeploy-agent.log`. Install the CloudWatch agent to send these files to CloudWatch Logs, so that you do not need to sign in to each instance. The console also shows the failed lifecycle event and the last lines of script output for each instance. For Lambda and ECS deployments, read the CloudWatch Logs of the hook functions.

### Common failures

| Symptom                                                                          | Cause                                                                                               | Fix                                                                                                                    |
| -------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| All lifecycle events skipped, error code `HEALTH_CONSTRAINTS`                    | Agent not installed or not running, no route to the endpoints on port 443, or no instance profile   | Start the agent, add a NAT gateway or VPC endpoints, attach the instance profile                                       |
| Deployment fails 5 minutes after start with no event started                     | Agent did not pick up the deployment                                                                | Check the agent status and the agent log                                                                               |
| `DownloadBundle` fails with `UnknownError: not opened for reading`               | Instance profile cannot read the S3 revision, or the bucket is in another Region than the instances | Fix the instance role permissions, or use a bucket in the same Region                                                  |
| `The deployment failed because a specified file already exists at this location` | Files exist at the destination that CodeDeploy did not install                                      | Use `file_exists_behavior: OVERWRITE` or `RETAIN`                                                                      |
| `ApplicationStop` fails                                                          | A broken script from the previous revision runs                                                     | Redeploy with `--ignore-application-stop-failures`                                                                     |
| Hook script times out                                                            | A script started a long-running process, and a plain `&` is not enough                              | Start it in the background and redirect `stdout`, `stderr`, and `stdin` (`cmd > /dev/null 2> /dev/null < /dev/null &`) |
| `AllowTraffic` fails with no error in the logs (blue/green)                      | Load balancer health checks fail on the new instances                                               | Fix the health check path, port, or security group                                                                     |
| Lambda or ECS deployment fails after one hour at a hook                          | Hook function did not call `PutLifecycleEventHookExecutionStatus`                                   | Call it with `Succeeded` or `Failed` on every code path                                                                |
| `InvalidSignatureException - Signature expired` in the agent log                 | Instance clock is wrong                                                                             | Synchronize the instance time                                                                                          |
| AppSpec errors                                                                   | Wrong file name, wrong location, or wrong indentation                                               | Name it `appspec.yml`, place it in the root, use spaces                                                                |

## DVA-C03 notes

- CodeDeploy stays in scope. DVA-C03 names it in skill 3.3.4 (deploy application revisions) and skill 3.3.7 (automatic or manual rollback).
- Amazon ECS now has built-in blue/green, linear, and canary deployment strategies, and the ECS documentation recommends them over CodeDeploy for new services. CodeDeploy for ECS still works and can still appear in questions.
- CodeDeploy agent version 2.0.0 (July 2026) is a single native binary and no longer needs Ruby. Older study material lists Ruby as a prerequisite. The Linux log paths are unchanged. On Windows Server the agent log is now `codedeploy-agent.log` (it was `codedeploy-agent-log.txt` up to version 1.8.x). Version 2.x is an opt-in install (Systems Manager package `AWSCodeDeployAgentV2`), and the documentation now lists 2.1.x as the minimum supported agent version.
- The `RESTART` deployment mode (September 2026) restarts an application on EC2/on-premises instances from the last successful revision.
- The alarm quota per deployment group is 50. Older material often says 10.

## Facts and numbers

| Item                                                                 | Value                         | Notes                                    |
| -------------------------------------------------------------------- | ----------------------------- | ---------------------------------------- |
| Lifecycle event script timeout                                       | 3,600 seconds (1 hour)        | Default and maximum, per lifecycle event |
| Lambda or ECS hook function response                                 | 1 hour                        | Deployment fails with no response        |
| Time until a deployment fails when a lifecycle event does not start  | 5 minutes                     | Typical cause: agent not running         |
| Concurrent deployments per deployment group                          | 1                             | Not adjustable                           |
| Deployment groups per ECS service                                    | 1                             | Not adjustable                           |
| EC2 in-place deployment maximum run time                             | 12 hours                      | Not adjustable                           |
| EC2 blue/green deployment maximum run time                           | 109 hours                     | Not adjustable                           |
| Lambda deployment maximum run time                                   | 50 hours                      | Not adjustable                           |
| Time between first and last Lambda traffic shift                     | 2,880 minutes (48 hours)      | Canary or linear                         |
| Maximum traffic in one Lambda increment                              | 99 percent                    | Not adjustable                           |
| Wait before traffic shifts to replacement instances (EC2 blue/green) | 48 hours                      | Maximum                                  |
| Wait before original instances terminate (EC2 blue/green)            | 48 hours                      | Maximum                                  |
| Alarms per deployment group                                          | 50                            | Adjustable                               |
| Triggers per deployment group                                        | 10                            | Adjustable                               |
| Auto Scaling groups per deployment group                             | 10                            | Adjustable                               |
| Custom deployment configurations per account                         | 50                            | Not adjustable                           |
| Instances per deployment                                             | 1,000 (2,000 in some Regions) | Adjustable                               |

## Exam traps and tips

- **Order the hooks for an in-place deployment.** `ApplicationStop`, `DownloadBundle`, `BeforeInstall`, `Install`, `AfterInstall`, `ApplicationStart`, `ValidateService`. Options that put `BeforeInstall` before `ApplicationStop` are wrong.
- **Run a smoke test after the application starts on EC2.** Use `ValidateService`. `AfterInstall` runs before the application starts.
- **Validate a new Lambda version before it gets traffic.** Use a `BeforeAllowTraffic` hook function. Lambda has only two hooks.
- **Shift 10 percent of Lambda traffic, wait, then shift the rest.** Canary, for example `CodeDeployDefault.LambdaCanary10Percent5Minutes`. Linear shifts 10 percent repeatedly.
- **Deployment must stop and revert when the error rate rises.** Add a CloudWatch alarm to the deployment group and enable automatic rollback on alarm.
- **What happens on a rollback.** CodeDeploy creates a new deployment with a new ID that deploys the last known good revision.
- **Deploy to on-premises servers.** Install and register the agent. Only in-place is possible. Lambda and ECS distractors do not apply.
- **Deployment to EC2 fails immediately and every event is skipped.** The agent is not running or the instance has no instance profile.
- **Lambda and ECS deployments need the agent.** False. The agent is for EC2/on-premises only.
- **Zero capacity loss during an EC2 deployment.** Blue/green. In-place with `OneAtATime` still takes one instance out.
- **Fastest EC2 deployment that accepts downtime.** `CodeDeployDefault.AllAtOnce`.
- **Test an ECS replacement task set before production traffic.** Add a test listener and run tests in `AfterAllowTestTraffic`.
- **Notify a team when a deployment fails.** Add an SNS trigger to the deployment group, or an EventBridge rule on the deployment state change event.
- **`appspec.yml` and `buildspec.yml` mixed up.** `appspec.yml` is CodeDeploy and has `hooks`. `buildspec.yml` is CodeBuild and has `phases`.

## Compared with

| Service                                              | Deploys what                                  | How it differs                                                                        |
| ---------------------------------------------------- | --------------------------------------------- | ------------------------------------------------------------------------------------- |
| CodeDeploy                                           | Revisions to EC2, on-premises, Lambda, ECS    | You own the infrastructure. CodeDeploy only deploys                                   |
| [Elastic Beanstalk](../compute/elastic-beanstalk.md) | Application versions to a managed environment | Provisions and manages the infrastructure, with its own deployment policies           |
| [CloudFormation](cloudformation.md)                  | Infrastructure as stacks                      | Declarative resource changes, rollback of the stack                                   |
| Amazon ECS deployments                               | Service revisions                             | ECS has its own rolling, blue/green, linear, and canary strategies without CodeDeploy |
| [CodeBuild](codebuild.md)                            | Nothing. It builds and tests                  | Uses `buildspec.yml`                                                                  |

## References

- [AppSpec 'hooks' section](https://docs.aws.amazon.com/codedeploy/latest/userguide/reference-appspec-file-structure-hooks.html)
- [CodeDeploy AppSpec file reference](https://docs.aws.amazon.com/codedeploy/latest/userguide/reference-appspec-file.html)
- [AppSpec file example](https://docs.aws.amazon.com/codedeploy/latest/userguide/reference-appspec-file-example.html)
- [AppSpec 'files' section (EC2/on-premises deployments only)](https://docs.aws.amazon.com/codedeploy/latest/userguide/reference-appspec-file-structure-files.html)
- [Working with deployment configurations in CodeDeploy](https://docs.aws.amazon.com/codedeploy/latest/userguide/deployment-configurations.html)
- [Redeploy and roll back a deployment with CodeDeploy](https://docs.aws.amazon.com/codedeploy/latest/userguide/deployments-rollback-and-redeploy.html)
- [Working with the CodeDeploy agent](https://docs.aws.amazon.com/codedeploy/latest/userguide/codedeploy-agent.html)
- [Monitoring deployments with Amazon SNS event notifications](https://docs.aws.amazon.com/codedeploy/latest/userguide/monitoring-sns-event-notifications.html)
- [View log data for CodeDeploy EC2/on-premises deployments](https://docs.aws.amazon.com/codedeploy/latest/userguide/deployments-view-logs.html)
- [Troubleshoot EC2/on-premises deployment issues](https://docs.aws.amazon.com/codedeploy/latest/userguide/troubleshooting-deployments.html)
- [CodeDeploy quotas](https://docs.aws.amazon.com/codedeploy/latest/userguide/limits.html)
- [CreateDeployment API reference (`deploymentMode`)](https://docs.aws.amazon.com/codedeploy/latest/APIReference/API_CreateDeployment.html)
- [CodeDeploy blue/green deployments for Amazon ECS](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/deployment-type-bluegreen.html)
