---
title: Amazon ECS and AWS Fargate
category: containers
subjects: [Amazon ECS, AWS Fargate]
outline: ["2.2.7", "3.1.4", "3.2.4", "3.3.2", "3.3.6", "3.3.7", "4.2.5", "4.3.1"]
priority: high
last_verified: 2026-12-24
---

# Amazon ECS and AWS Fargate

Amazon Elastic Container Service (Amazon ECS) runs and scales containers described by task definitions. AWS Fargate is the serverless compute engine that runs those containers without EC2 instances to manage. Exam questions cover task definition parameters, the two IAM roles, secrets injection, network modes and port mappings, deployment types with rollback, placement strategies, and logging.

## Core concepts

- **Cluster.** A logical group of capacity (Fargate, EC2 instances, managed instances, external servers) where tasks run.
- **Task definition.** A JSON blueprint for one or more containers: images, CPU and memory, ports, roles, environment, logging, volumes. Identified by `family:revision`. Each registration creates a new immutable revision.
- **Task.** A running instantiation of a task definition. A standalone task runs once and stops (batch job, migration).
- **Service.** Keeps a desired count of tasks running, replaces failed tasks, registers them with a load balancer, and performs deployments.
- **Container instance.** An EC2 instance that runs the ECS container agent and is registered to a cluster.
- **Capacity provider.** The link between a cluster and its compute, with a strategy that decides where tasks go.
- **Container definition.** The per-container block inside a task definition.

Containers in the same task share the task lifecycle, and in `awsvpc` mode they share one network interface and reach each other on `localhost`. Put a sidecar (log router, proxy) in the same task. Put independently scaled components in separate services.

## Features and configuration

### Task definition parameters

```json
{
  "family": "web",
  "requiresCompatibilities": ["FARGATE"],
  "networkMode": "awsvpc",
  "cpu": "512",
  "memory": "1024",
  "runtimePlatform": {
    "cpuArchitecture": "ARM64",
    "operatingSystemFamily": "LINUX"
  },
  "taskRoleArn": "arn:aws:iam::123456789012:role/web-task-role",
  "executionRoleArn": "arn:aws:iam::123456789012:role/ecsTaskExecutionRole",
  "containerDefinitions": [
    {
      "name": "web",
      "image": "123456789012.dkr.ecr.us-east-1.amazonaws.com/web:1.4.2",
      "essential": true,
      "portMappings": [{ "containerPort": 8080, "protocol": "tcp" }],
      "environment": [{ "name": "LOG_LEVEL", "value": "info" }],
      "secrets": [
        {
          "name": "DB_PASSWORD",
          "valueFrom": "arn:aws:secretsmanager:us-east-1:123456789012:secret:prod/db-AbCdEf:password::"
        },
        {
          "name": "API_KEY",
          "valueFrom": "arn:aws:ssm:us-east-1:123456789012:parameter/prod/api-key"
        }
      ],
      "healthCheck": {
        "command": ["CMD-SHELL", "curl -f http://localhost:8080/health || exit 1"],
        "interval": 30,
        "timeout": 5,
        "retries": 3,
        "startPeriod": 60
      },
      "logConfiguration": {
        "logDriver": "awslogs",
        "options": {
          "awslogs-group": "/ecs/web",
          "awslogs-region": "us-east-1",
          "awslogs-stream-prefix": "web"
        }
      }
    }
  ]
}
```

| Parameter                                    | Level     | Meaning                                                                            |
| -------------------------------------------- | --------- | ---------------------------------------------------------------------------------- |
| `family`                                     | Task      | Name of the task definition. Revisions increment under it                          |
| `taskRoleArn`                                | Task      | Role the application code uses to call AWS services                                |
| `executionRoleArn`                           | Task      | Role ECS uses to pull the image, fetch secrets, and write logs                     |
| `networkMode`                                | Task      | `awsvpc`, `bridge`, `host`, or `none`                                              |
| `requiresCompatibilities`                    | Task      | `FARGATE`, `EC2`, `MANAGED_INSTANCES`, `EXTERNAL`                                  |
| `cpu`, `memory`                              | Task      | Required for Fargate, in fixed combinations. Optional for EC2                      |
| `runtimePlatform`                            | Task      | `cpuArchitecture` (`X86_64`, `ARM64`) and `operatingSystemFamily`                  |
| `ephemeralStorage`                           | Task      | Fargate storage size in GiB                                                        |
| `volumes`                                    | Task      | Bind mounts, EFS, Docker volumes, and other volume types                           |
| `image`                                      | Container | `repository:tag` or `repository@digest`                                            |
| `essential`                                  | Container | If an essential container stops, the whole task stops. Default `true`              |
| `portMappings`                               | Container | `containerPort`, `hostPort`, `protocol`                                            |
| `memory`, `memoryReservation`                | Container | Hard limit (container is killed above it) and soft limit, in MiB                   |
| `environment`, `environmentFiles`, `secrets` | Container | Plain values, `.env` files in S3, references to Secrets Manager or Parameter Store |
| `command`, `entryPoint`                      | Container | Override the image `CMD` and `ENTRYPOINT`                                          |
| `healthCheck`                                | Container | Command, interval, timeout, retries, start period                                  |
| `dependsOn`                                  | Container | Start order with conditions `START`, `COMPLETE`, `SUCCESS`, `HEALTHY`              |
| `stopTimeout`                                | Container | Seconds between `SIGTERM` and `SIGKILL`                                            |
| `logConfiguration`                           | Container | Log driver and options                                                             |

CLI: `aws ecs register-task-definition --cli-input-json file://taskdef.json`, `aws ecs run-task`, `aws ecs create-service`, `aws ecs update-service`.

### Tasks and services

| Topic         | Standalone task                                                                                      | Service                                                                           |
| ------------- | ---------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| API           | `RunTask` (scheduler places it) or `StartTask` (you name the container instance, so not for Fargate) | `CreateService`, `UpdateService`                                                  |
| Lifetime      | Runs until the containers exit                                                                       | Runs until deleted. Failed tasks are replaced                                     |
| Use           | Batch jobs, migrations, scheduled work                                                               | Web services, APIs, long-running workers                                          |
| Load balancer | No                                                                                                   | Yes                                                                               |
| Scheduling    | On demand or EventBridge Scheduler                                                                   | `REPLICA` (desired count) or `DAEMON` (one task per container instance, EC2 only) |

By default ECS resolves the image tag to a digest when a service deployment starts, so every task in that deployment runs the same image.

### Launch types and capacity providers

| Option                  | Who manages the servers                   | Billing                                            | Notes                                                                                 |
| ----------------------- | ----------------------------------------- | -------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Fargate                 | AWS                                       | Per vCPU and GB of memory per second for each task | `awsvpc` only. Each task has its own isolation boundary                               |
| Fargate Spot            | AWS                                       | Discounted                                         | Tasks can be interrupted with a 2-minute warning (`SIGTERM` and an EventBridge event) |
| EC2                     | You (instances, AMI, agent, scaling)      | EC2 instances                                      | Full control: GPUs, placement, daemon services, all network modes                     |
| ECS Managed Instances   | AWS manages EC2 instances in your account | EC2 plus a management fee                          | Wide instance type choice without patching or scaling work                            |
| External (ECS Anywhere) | You, on premises                          | Per managed instance                               | No load balancer integration, no `awsvpc` mode                                        |

- A task or service specifies either a `launchType` or a `capacityProviderStrategy`, not both.
- A capacity provider strategy lists providers with a `base` (minimum number of tasks on that provider, only one provider can have it) and a `weight` (relative share of the remaining tasks). Example: `FARGATE` base 2 weight 1, `FARGATE_SPOT` weight 3.
- An Auto Scaling group capacity provider with managed scaling grows and shrinks the EC2 fleet to fit the tasks. Without it, tasks fail to place when the instances are full.
- Fargate task sizes run from 0.25 vCPU with 0.5 GB up to 16 vCPU with 120 GB, and 32 vCPU with 60, 120, or 244 GB. Sizes of 8 vCPU and above are Linux only. CPU and memory must be a supported combination.
- Fargate does not support privileged containers, the `host` or `bridge` network modes, or daemon services.

### Network modes

| Mode     | How it works                                                                               | Notes                                                                                |
| -------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------ |
| `awsvpc` | Each task gets its own elastic network interface, private IP address, and security groups  | Required for Fargate. Recommended everywhere. Load balancer target type must be `ip` |
| `bridge` | Containers use Docker's virtual network on the instance. Host ports map to container ports | Default on Linux EC2. Supports dynamic host ports                                    |
| `host`   | Containers use the instance's network directly                                             | No dynamic port mapping. One task per port per instance                              |
| `none`   | No external connectivity                                                                   | Port mappings are not allowed                                                        |

With `awsvpc`, a task in a private subnet needs a NAT gateway or VPC endpoints to pull images and send logs. A Fargate task in a public subnet needs `assignPublicIp: ENABLED`.

### Port mappings and dynamic ports with an Application Load Balancer

- In `bridge` mode, set `hostPort` to `0` or omit it. Docker picks a free port from the ephemeral range (32768 to 61000 on the ECS-optimized AMI). ECS registers the instance ID and that port in the target group.
- Dynamic host ports let several tasks from the same task definition run on one instance.
- The instance security group must allow the ephemeral port range from the load balancer security group.
- Application Load Balancers and Network Load Balancers support dynamic port mapping. Classic Load Balancers do not.
- In `awsvpc` mode you specify only `containerPort`. Each task has its own IP address, so there is no port conflict. The target group uses target type `ip`.
- In `host` mode the host port equals the container port, so a second task with the same port cannot start on the same instance.
- A service can attach up to 5 target groups. `healthCheckGracePeriodSeconds` tells the service to ignore load balancer health checks while tasks start.

### Task role and task execution role

| Question               | Task role                                                | Task execution role                                                                                                                                                                              |
| ---------------------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Used by                | Application code in the containers                       | ECS agent and Fargate, before and around the containers                                                                                                                                          |
| Typical permissions    | `s3:GetObject`, `dynamodb:PutItem`, `sqs:ReceiveMessage` | `ecr:GetAuthorizationToken`, `ecr:BatchGetImage`, `ecr:GetDownloadUrlForLayer`, `logs:CreateLogStream`, `logs:PutLogEvents`, `secretsmanager:GetSecretValue`, `ssm:GetParameters`, `kms:Decrypt` |
| Managed policy         | None, write your own                                     | `AmazonECSTaskExecutionRolePolicy` (pull and logs), plus inline policy for secrets                                                                                                               |
| Task definition field  | `taskRoleArn`                                            | `executionRoleArn`                                                                                                                                                                               |
| Trust policy principal | `ecs-tasks.amazonaws.com`                                | `ecs-tasks.amazonaws.com`                                                                                                                                                                        |

- Containers get task role credentials from the container credentials endpoint (`169.254.170.2`), announced through `AWS_CONTAINER_CREDENTIALS_RELATIVE_URI`. AWS SDKs read it automatically.
- With a task role, the SDK uses only the task role. It does not fall back to the EC2 instance role.
- The **container instance role** (`AmazonEC2ContainerServiceforEC2Role`) is a third role, for the ECS agent on EC2 instances. Do not put application permissions there: every task on the instance could use them.
- The principal that registers a task definition or runs a task needs `iam:PassRole` for both roles.

### Environment variables and secrets

- `environment`: plain name and value pairs, visible in the task definition.
- `environmentFiles`: a `.env` file in S3. The task execution role needs `s3:GetObject` on the file and `s3:GetBucketLocation` on the bucket.
- `secrets`: `name` plus `valueFrom`, a Secrets Manager secret ARN or a Parameter Store parameter ARN (or name, in the same Region). ECS fetches the value with the task execution role and sets it as an environment variable when the container starts.
- A Secrets Manager reference can select one JSON key and a version: `arn:...:secret:name-suffix:json-key:version-stage:version-id`.
- Secrets encrypted with a customer managed key also need `kms:Decrypt` on the execution role.
- Values are read only at container start. After a rotation, start new tasks, for example with `aws ecs update-service --force-new-deployment`.
- Alternative: the application calls Secrets Manager at run time with the task role. This picks up rotations without a redeploy.
- See [Secrets Manager and Parameter Store](../security/secrets-manager-parameter-store.md).

### Task placement (EC2 only)

ECS first filters container instances by CPU, memory, and port availability, then applies constraints, then strategies.

| Strategy  | Behavior                                                                                    | Field                                                                 |
| --------- | ------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| `binpack` | Fill the instance with the least available CPU or memory first, to use the fewest instances | `cpu` or `memory`                                                     |
| `spread`  | Distribute evenly across the field values                                                   | `attribute:ecs.availability-zone`, `instanceId`, or another attribute |
| `random`  | Place tasks randomly                                                                        | None                                                                  |

| Constraint         | Behavior                                                                                                         |
| ------------------ | ---------------------------------------------------------------------------------------------------------------- |
| `distinctInstance` | Each task on a different container instance                                                                      |
| `memberOf`         | Only instances that match a cluster query language expression, for example `attribute:ecs.instance-type =~ t3.*` |

- Strategies can be chained, for example spread across Availability Zones, then binpack on memory.
- The default for a service is `spread` across Availability Zones.
- Fargate ignores placement strategies and constraints. It spreads tasks across the Availability Zones of the subnets you provide.

### Service auto scaling

- Service auto scaling changes the desired task count through Application Auto Scaling.
- **Target tracking** keeps a metric at a target: `ECSServiceAverageCPUUtilization`, `ECSServiceAverageMemoryUtilization`, or `ALBRequestCountPerTarget`. It is the simplest and usually the right answer. `ALBRequestCountPerTarget` is not supported with the blue/green deployment type.
- **Step scaling** reacts to CloudWatch alarms with defined steps. **Scheduled scaling** follows known time patterns. **Predictive scaling** uses historical load.
- For queue workers, scale on a custom metric such as SQS backlog per task.
- Scale-in is paused during a deployment. Scale-out continues.
- Scaling tasks is separate from scaling EC2 capacity. On EC2, a capacity provider with managed scaling adds instances when tasks cannot be placed. On Fargate there is nothing else to scale.
- See [ELB and Auto Scaling](../networking/elb-auto-scaling.md).

### Deployments

The `deploymentController` type is `ECS` (default), `CODE_DEPLOY`, or `EXTERNAL`.

| Controller and strategy           | How it works                                                                           | Rollback                                                   |
| --------------------------------- | -------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| `ECS`, rolling update (`ROLLING`) | Replaces tasks gradually within `minimumHealthyPercent` and `maximumPercent`           | Deployment circuit breaker or CloudWatch alarms, automatic |
| `ECS`, blue/green (`BLUE_GREEN`)  | Starts a full green revision, shifts traffic at once, keeps blue for a bake time       | Automatic during bake time, on alarm or hook failure       |
| `ECS`, `LINEAR` and `CANARY`      | Shifts traffic in equal steps, or a small percentage first and then the rest           | Automatic on alarm or hook failure                         |
| `CODE_DEPLOY`, blue/green         | CodeDeploy creates a replacement task set and shifts traffic between two target groups | CodeDeploy rollback on failure or alarm                    |
| `EXTERNAL`                        | A third-party controller manages task sets through the API                             | Controller-defined                                         |

Rolling update settings:

- `minimumHealthyPercent`: lower bound of running tasks during the deployment, as a percentage of desired count. Default 100.
- `maximumPercent`: upper bound of running and pending tasks. Default 200.
- With 100 and 200, ECS starts new tasks before stopping old ones: no capacity loss, temporary double capacity.
- With 50 and 100, ECS stops half the old tasks first: no extra capacity, reduced capacity during the deployment.
- The **deployment circuit breaker** stops a deployment whose tasks cannot reach a steady state. With `rollback: true` it returns the service to the last completed deployment. AWS documents it only for services that use the rolling update (`ECS`) deployment type, and not for `CODE_DEPLOY` or `EXTERNAL`. The pages on native blue/green, linear, and canary deployments do not mention it. Those strategies roll back on CloudWatch alarms and lifecycle hooks.

```bash
aws ecs update-service --cluster prod --service web --task-definition web:8 \
  --deployment-configuration "deploymentCircuitBreaker={enable=true,rollback=true},minimumHealthyPercent=100,maximumPercent=200"
```

Blue/green with CodeDeploy:

- Needs an Application Load Balancer or Network Load Balancer with two target groups, a production listener, and an optional test listener. With a Network Load Balancer, only `CodeDeployDefault.ECSAllAtOnce` is supported.
- Traffic shifting configurations: `CodeDeployDefault.ECSAllAtOnce`, `CodeDeployDefault.ECSCanary10Percent5Minutes`, `CodeDeployDefault.ECSLinear10PercentEvery1Minutes`, and similar.
- The `appspec.yaml` names the task definition, the container, and the port. Lifecycle hooks are Lambda functions: `BeforeInstall`, `AfterInstall`, `AfterAllowTestTraffic`, `BeforeAllowTraffic`, `AfterAllowTraffic`.
- AWS now recommends the ECS native blue/green strategy over CodeDeploy for new services. Native deployments use lifecycle hooks (Lambda functions or pause points), a bake time, and work with load balancers and Service Connect.

```yaml
version: 0.0
Resources:
  - TargetService:
      Type: AWS::ECS::Service
      Properties:
        TaskDefinition: "arn:aws:ecs:us-east-1:123456789012:task-definition/web:8"
        LoadBalancerInfo:
          ContainerName: "web"
          ContainerPort: 8080
Hooks:
  - AfterAllowTestTraffic: "arn:aws:lambda:us-east-1:123456789012:function:validate-green"
```

CodePipeline deploy actions: the standard Amazon ECS action reads `imagedefinitions.json` (container name and image URI) and performs a rolling update. The Amazon ECS (Blue/Green) action uses `imageDetail.json`, `taskdef.json`, and `appspec.yaml` with CodeDeploy. See [CodeDeploy](../developer-tools/codedeploy.md), [CodePipeline](../developer-tools/codepipeline.md), and [Deployment strategies](../concepts/deployment-strategies.md).

### Logging

- **`awslogs`.** Sends container stdout and stderr to CloudWatch Logs. Options: `awslogs-group`, `awslogs-region`, `awslogs-stream-prefix`, `awslogs-create-group`. The stream name is `prefix/container-name/task-id`. The task execution role needs `logs:CreateLogStream` and `logs:PutLogEvents`, plus `logs:CreateLogGroup` when `awslogs-create-group` is `true`.
- **Delivery mode.** `mode: blocking` can stall the application when CloudWatch Logs is unreachable. `mode: non-blocking` with `max-buffer-size` drops logs instead. The default is `non-blocking` unless the `defaultLogDriverMode` account setting says otherwise.
- **FireLens (`awsfirelens`).** A Fluent Bit or Fluentd sidecar container, declared with `firelensConfiguration`, routes logs to Amazon Data Firehose, OpenSearch Service, S3, CloudWatch Logs, or partner tools. The task role needs permissions for the destination.
- On Fargate, the supported log drivers are `awslogs`, `splunk`, and `awsfirelens`.
- See [CloudWatch](../observability/cloudwatch.md).

### Storage

| Volume type               | Persistence                                             | Launch types                    | Use                                         |
| ------------------------- | ------------------------------------------------------- | ------------------------------- | ------------------------------------------- |
| Bind mount                | Ephemeral, tied to the task (Fargate) or the host (EC2) | Fargate, EC2, Managed Instances | Share files between containers in a task    |
| Fargate ephemeral storage | Ephemeral                                               | Fargate                         | Scratch space, 20 GiB by default            |
| Amazon EFS                | Persistent, shared across tasks and Availability Zones  | Fargate, EC2, Managed Instances | Shared state, content, configuration        |
| Amazon EBS                | Per task, configured at deployment                      | Fargate, EC2, Managed Instances | High-performance block storage for one task |
| Docker volume             | Persistent on the host or through a driver              | EC2 only                        | Host-level or plugin storage                |

- EFS volumes use `efsVolumeConfiguration` with `fileSystemId`, optional `transitEncryption: ENABLED`, and `authorizationConfig` with an access point and IAM authorization. The task's security group must reach the mount targets on port 2049.
- Containers mount volumes with `mountPoints` (`sourceVolume`, `containerPath`, `readOnly`).
- Tasks are disposable. Keep state in EFS, S3, or a database. See [EBS and EFS](../storage/ebs-efs.md).

### ECS Exec

```bash
aws ecs update-service --cluster prod --service web --enable-execute-command --force-new-deployment
aws ecs execute-command --cluster prod --task 0123456789abcdef --container web \
  --interactive --command "/bin/sh"
```

- ECS Exec opens a shell or runs a command in a running container through AWS Systems Manager Session Manager. No SSH, no inbound port.
- Requirements: `enableExecuteCommand` on the task or service (existing tasks must be replaced), the Session Manager plugin on the client, and a **task role** that allows `ssmmessages:CreateControlChannel`, `ssmmessages:CreateDataChannel`, `ssmmessages:OpenControlChannel`, and `ssmmessages:OpenDataChannel`. On EC2, a task without a task role falls back to the instance role.
- Private tasks need a route to the `ssmmessages` endpoint (NAT gateway or interface endpoint).
- Not compatible with `readonlyRootFilesystem`. Commands run as `root`. Idle sessions time out after 20 minutes.
- CloudTrail records the `ExecuteCommand` call. Command output can be logged to CloudWatch Logs or S3.

### AWS Copilot status

AWS Copilot is an open-source CLI that builds, releases, and operates containerized applications on ECS and Fargate. It generates CloudFormation stacks from a `manifest.yml` per service. Its concepts are an application, environments (for example `test` and `prod`, each with its own VPC and cluster), services, jobs, and pipelines. Typical commands: `copilot init`, `copilot env init`, `copilot svc deploy`, `copilot pipeline init`.

AWS Copilot reached end of support on June 12, 2026. It receives no new features, security patches, or support. Existing deployments keep running. DVA-C03 skill 3.2.4 still lists "AWS Copilot environments" as an example, so know the concept of one isolated environment per stage. For new work, use AWS CDK, CloudFormation, or SAM. See [AWS CDK](../developer-tools/cdk.md).

## Integrations and patterns

- **Amazon ECR.** Image source. See [Amazon ECR](ecr.md) and [Docker basics](docker-basics.md).
- **Elastic Load Balancing.** Application Load Balancer for HTTP with path and host routing, Network Load Balancer for TCP and static IP addresses.
- **Service discovery.** Service Connect and AWS Cloud Map give services stable names for service-to-service calls.
- **EventBridge.** Schedules standalone tasks and receives task state change and deployment events. See [EventBridge](../integration/eventbridge.md).
- **Step Functions.** Runs a task and waits for it with the `ecs:runTask.sync` integration. See [Step Functions](../integration/step-functions.md).
- **SQS workers.** A service polls a queue and scales on backlog. See [SQS](../integration/sqs.md).
- **X-Ray and CloudWatch.** Run the X-Ray daemon or the CloudWatch agent or ADOT collector as a sidecar container. Container Insights provides task and service metrics. See [X-Ray](../observability/x-ray.md).

## Security

- Give each service its own task role with least privilege.
- Keep secrets in Secrets Manager or Parameter Store and reference them with `secrets`. Never bake them into the image or put them in `environment`.
- Use `awsvpc` mode to assign security groups per task.
- Fargate isolates each task with its own kernel boundary. On EC2, containers share the host kernel.
- Block container access to the instance metadata service on EC2 so tasks cannot use the instance role: `ECS_AWSVPC_BLOCK_IMDS=true` in the agent configuration for `awsvpc` tasks, an `iptables` rule for `bridge` tasks.
- Enable ECR image scanning and deploy immutable tags or digests.

## Monitoring and troubleshooting

- **Health.** A task is unhealthy when an essential container fails its `healthCheck`, or when the load balancer target health check fails. The service replaces unhealthy tasks. Container health checks play the role of liveness probes on ECS.
- **Service events** and the task `stoppedReason` are the first places to look. `aws ecs describe-tasks` shows the exit code and reason.
- **Metrics.** `CPUUtilization` and `MemoryUtilization` per service and cluster. Container Insights adds task-level and container-level metrics.

| Symptom or error                                                                   | Cause                                                                                                 | Fix                                                                                                  |
| ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `CannotPullContainerError`                                                         | Execution role lacks ECR permissions, image or tag missing, or no network path to ECR                 | Fix the role or the image URI, add a NAT gateway or VPC endpoints, or assign a public IP             |
| `ResourceInitializationError: unable to pull secrets or registry auth`             | Execution role cannot read the secret, or no network path to Secrets Manager, Systems Manager, or ECR | Add permissions (`secretsmanager:GetSecretValue`, `ssm:GetParameters`, `kms:Decrypt`), add endpoints |
| `AccessDenied` in application logs                                                 | Task role lacks the permission                                                                        | Add it to the task role, not the execution role                                                      |
| `OutOfMemoryError: Container killed due to memory usage`                           | Container exceeded its hard memory limit                                                              | Raise `memory` or fix the leak                                                                       |
| `Essential container in task exited`                                               | The main process ended or crashed                                                                     | Read the container logs and exit code                                                                |
| `Task failed ELB health checks`                                                    | Wrong health check path or port, slow startup, security group blocks the load balancer                | Fix the health check, set `healthCheckGracePeriodSeconds`, open the port                             |
| `unable to place a task because no container instance met all of its requirements` | Not enough CPU or memory, port already in use, or a constraint excludes all instances                 | Add capacity, use dynamic ports, relax constraints                                                   |
| No logs in CloudWatch                                                              | Missing `logConfiguration`, missing log group, or execution role lacks log permissions                | Add `awslogs` options and permissions                                                                |
| Deployment never completes                                                         | New tasks keep failing and being restarted                                                            | Enable the circuit breaker with rollback                                                             |
| `execute-command` fails                                                            | ECS Exec not enabled, task role lacks `ssmmessages` actions, or task started before enabling          | Enable it, fix the role, force a new deployment                                                      |

## DVA-C03 notes

- New in DVA-C03: skill 3.3.2, "Deploy containerized applications by using AWS container orchestration services (for example, Amazon ECS task definitions, Amazon EKS manifests, AWS Fargate launch types, rolling updates)". DVA-C02 listed ECS as in scope but had no dedicated container deployment skill.
- Skill 4.2.5 (health checks, liveness and readiness probes) and skill 3.2.4 (container image tags, AWS Copilot environments) also touch ECS.
- AWS Copilot was removed from the DVA-C02 in-scope service list in the Version 2.1 revision (December 12, 2024), and the tool reached end of support on June 12, 2026. The wording "AWS Copilot environments" remains in skill 3.2.4.
- Changes since most DVA-C02 material was written: ECS has native blue/green, linear, and canary deployment strategies, and AWS recommends them over CodeDeploy blue/green. ECS Managed Instances is a third compute option next to Fargate and EC2. Fargate supports Amazon EBS volumes and larger task sizes. Predictive scaling is available for services.

## Facts and numbers

| Item                                      | Value                                              | Notes                                     |
| ----------------------------------------- | -------------------------------------------------- | ----------------------------------------- |
| Containers per task definition            | 10                                                 | Hard limit                                |
| Task definition size                      | 64 KiB                                             | Hard limit                                |
| Tasks per service                         | 5,000                                              | Hard limit                                |
| Services per cluster                      | 5,000                                              | Hard limit                                |
| Tasks per `RunTask` call                  | 10                                                 | Hard limit                                |
| Target groups per service                 | 5                                                  | Hard limit                                |
| Security groups per `awsvpcConfiguration` | 5                                                  | Hard limit                                |
| Fargate ephemeral storage                 | 20 GiB default, 200 GiB maximum                    | Platform version 1.4.0 or later           |
| `stopTimeout`                             | 30 seconds default, 120 seconds maximum on Fargate | Then `SIGKILL`                            |
| Container health check                    | Interval 30 seconds, timeout 5 seconds, retries 3  | Defaults. Interval range 5 to 300 seconds |
| Rolling update defaults                   | `minimumHealthyPercent` 100, `maximumPercent` 200  | Replica services                          |
| Fargate Spot interruption warning         | 2 minutes                                          | `SIGTERM` plus EventBridge event          |
| ECS Exec idle timeout                     | 20 minutes                                         | Fixed                                     |
| Dynamic host port range                   | 32768 to 61000                                     | ECS-optimized AMI, `bridge` mode          |

## Exam traps and tips

- **A container must read from DynamoDB.** Add the permission to the task role. The task execution role is for pulling images, fetching secrets, and writing logs. The instance role is the distractor on EC2.
- **A task fails to start with an error about pulling the image or a secret.** Fix the task execution role or the network path to ECR, Secrets Manager, or Systems Manager.
- **Pass a database password to a container securely.** `secrets` with `valueFrom` that points to Secrets Manager or Parameter Store. Plain `environment` values are the distractor.
- **A rotated secret is not picked up by running tasks.** Secrets are injected at start. Force a new deployment.
- **Run several copies of the same task on one EC2 instance behind an Application Load Balancer.** `bridge` mode with dynamic host port mapping (`hostPort` 0), or `awsvpc` mode with `ip` targets.
- **Run containers without managing servers or cluster capacity.** Fargate.
- **Reduce the number of EC2 instances in use.** `binpack` placement strategy. For high availability, `spread` across Availability Zones.
- **Deploy without reducing capacity and roll back automatically on failure.** Rolling update with `minimumHealthyPercent` 100, `maximumPercent` 200, and the deployment circuit breaker with rollback.
- **Test the new version on a test port before production traffic, then shift 10% first.** Blue/green with a test listener and a canary configuration (CodeDeploy, or the ECS native strategies).
- **Shared persistent storage for tasks on Fargate across Availability Zones.** Amazon EFS. Bind mounts and ephemeral storage disappear with the task.
- **Send container logs to CloudWatch Logs.** `awslogs` log driver and execution role log permissions. For other destinations or log filtering, FireLens.
- **Debug a running Fargate container.** ECS Exec. There is no SSH access to Fargate.
- **Scale a web service on load.** Target tracking on `ECSServiceAverageCPUUtilization` or `ALBRequestCountPerTarget`.
- **Cost-optimize interruptible batch tasks.** Capacity provider strategy with `FARGATE_SPOT`, and handle `SIGTERM` within the 2-minute warning.

## Compared with

| Need              | ECS on Fargate                  | ECS on EC2                                                       | EKS                              | Lambda                  |
| ----------------- | ------------------------------- | ---------------------------------------------------------------- | -------------------------------- | ----------------------- |
| Server management | None                            | You manage instances                                             | Nodes or Fargate                 | None                    |
| Orchestration API | ECS                             | ECS                                                              | Kubernetes                       | Not applicable          |
| Pricing unit      | Task vCPU and memory per second | EC2 instances                                                    | Cluster fee plus compute         | Requests and duration   |
| Maximum run time  | Unlimited                       | Unlimited                                                        | Unlimited                        | Function timeout        |
| Best for          | Most containerized services     | GPUs, special instance types, daemon tasks, cost tuning at scale | Teams standardized on Kubernetes | Short event-driven code |

| Elastic Beanstalk Docker                         | ECS                                                 |
| ------------------------------------------------ | --------------------------------------------------- |
| Platform manages the cluster for one application | You define clusters, services, and task definitions |
| `Dockerrun.aws.json`                             | Task definition                                     |

## References

- [Amazon ECS task definition parameters](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/task_definition_parameters.html)
- [Amazon ECS launch types and compute options](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/ecs-configuration.html)
- [Amazon ECS capacity providers](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/clusters.html#capacity-providers)
- [Amazon ECS clusters for Fargate and Fargate Spot](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/fargate-capacity-providers.html)
- [Amazon ECS task networking options for EC2](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/task-networking.html)
- [Use an Application Load Balancer for Amazon ECS (dynamic port mapping)](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/alb.html)
- [Amazon ECS task IAM role](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/task-iam-roles.html)
- [Amazon ECS task execution IAM role](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/task_execution_IAM_role.html)
- [Pass Secrets Manager secrets through Amazon ECS environment variables](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/secrets-envvar-secrets-manager.html)
- [Amazon ECS task placement strategies](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/task-placement-strategies.html)
- [Amazon ECS task placement constraints](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/task-placement-constraints.html)
- [Automatically scale your Amazon ECS service](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/service-auto-scaling.html)
- [Deploy Amazon ECS services by replacing tasks (rolling update)](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/deployment-type-ecs.html)
- [How the Amazon ECS deployment circuit breaker detects failures](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/deployment-circuit-breaker.html)
- [Amazon ECS blue/green deployments](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/deployment-type-blue-green.html)
- [CodeDeploy blue/green deployments for Amazon ECS](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/deployment-type-bluegreen.html)
- [DeploymentController API reference](https://docs.aws.amazon.com/AmazonECS/latest/APIReference/API_DeploymentController.html)
- [Send Amazon ECS logs to an AWS service or AWS Partner (FireLens)](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/using_firelens.html)
- [Storage options for Amazon ECS tasks](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/using_data_volumes.html)
- [Fargate task ephemeral storage for Amazon ECS](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/fargate-task-storage.html)
- [Monitor Amazon ECS containers with ECS Exec](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/ecs-exec.html)
- [Determine Amazon ECS task health using container health checks](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/healthcheck.html)
- [Creating Amazon ECS resources using the AWS Copilot command line interface (end-of-support notice)](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/AWS_Copilot.html)
- [Amazon ECS endpoints and quotas](https://docs.aws.amazon.com/general/latest/gr/ecs-service.html)
