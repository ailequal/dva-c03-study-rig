---
title: AWS Elastic Beanstalk
category: compute
subjects: [AWS Elastic Beanstalk]
outline: ["3.1.1", "3.1.4", "3.3.3", "3.3.6", "3.3.7", "4.1.4", "4.1.5", "4.2.4", "4.2.5"]
priority: high
last_verified: 2026-12-24
---

# AWS Elastic Beanstalk

AWS Elastic Beanstalk deploys a web application from a source bundle and provisions the EC2 instances, Auto Scaling group, load balancer, and monitoring for it. You keep full access to the underlying resources. Exam questions focus on deployment policies and their trade-offs, `.ebextensions` configuration, the worker tier, blue/green deployments, and the database coupling caveat.

## Core concepts

- **Application.** A logical container for environments, application versions, and saved configurations.
- **Application version.** A labeled, deployable iteration of the code. It points to a source bundle (a `.zip` or `.war` file) in Amazon S3.
- **Environment.** The AWS resources that run one application version at a time. Each environment has a CNAME such as `myapp.us-east-1.elasticbeanstalk.com`.
- **Environment tier.** Web server tier (serves HTTP requests) or worker tier (processes messages from an SQS queue).
- **Environment type.** Load-balanced and scalable, or single-instance (one EC2 instance with an Elastic IP address, no load balancer).
- **Platform.** The operating system, language runtime, web server, and Elastic Beanstalk components. Platforms exist for Java, .NET, Node.js, PHP, Python, Ruby, Go, and Docker. A platform branch is a major line (for example "Python 3.13 on Amazon Linux 2023"). A platform version is a patch level within it.
- **Environment configuration.** The option settings, grouped in namespaces such as `aws:autoscaling:asg` or `aws:elasticbeanstalk:command`.
- **Saved configuration.** A stored template of option settings. The API and CLI call it a configuration template.
- **Service role.** The role Elastic Beanstalk assumes to manage and monitor resources (default name `aws-elasticbeanstalk-service-role`).
- **Instance profile.** The role the EC2 instances use (conventional name `aws-elasticbeanstalk-ec2-role`). Elastic Beanstalk no longer creates it for you: create it in IAM and attach the managed policies. The application's AWS permissions go here.

Elastic Beanstalk itself is free. You pay for the resources it creates.

### Web server tier and worker tier

| Property        | Web server tier                                                          | Worker tier                                                              |
| --------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------ |
| Input           | HTTP requests through a load balancer (or directly, for single-instance) | Messages in an SQS queue                                                 |
| Front end       | Elastic Load Balancing                                                   | SQS queue, no load balancer                                              |
| Extra component | Reverse proxy (nginx or Apache)                                          | SQS daemon (`sqsd`) on each instance                                     |
| Scaling signal  | Network, CPU, request count, latency                                     | CPU utilization. The built-in scaling trigger offers no SQS queue metric |
| Typical use     | Websites and APIs                                                        | Long-running or asynchronous jobs offloaded from the web tier            |

The standard pattern is a web environment that sends messages to SQS and a worker environment that processes them. This decouples slow work from request handling.

## Features and configuration

### Deployment policies

Set the policy with the `DeploymentPolicy` option in the `aws:elasticbeanstalk:command` namespace. Values: `AllAtOnce`, `Rolling`, `RollingWithAdditionalBatch`, `Immutable`, `TrafficSplitting`. Batch size comes from `BatchSizeType` (`Percentage` or `Fixed`) and `BatchSize`.

| Policy                        | Downtime | Capacity during deployment                                                  | Deploys to                                      | Rollback                                       | Speed                         | Extra cost                       |
| ----------------------------- | -------- | --------------------------------------------------------------------------- | ----------------------------------------------- | ---------------------------------------------- | ----------------------------- | -------------------------------- |
| All at once                   | Yes      | Zero while deploying                                                        | Existing instances                              | Manual redeploy                                | Fastest                       | None                             |
| Rolling                       | No       | Reduced by one batch                                                        | Existing instances                              | Manual redeploy                                | Moderate                      | None                             |
| Rolling with additional batch | No       | Full                                                                        | New batch first, then existing instances        | Manual redeploy                                | Slower                        | One extra batch for a short time |
| Immutable                     | No       | Full, briefly double                                                        | New instances in a temporary Auto Scaling group | Terminate the new instances                    | Slowest                       | Double capacity for a short time |
| Traffic splitting             | No       | Full. A second set of instances of the same size runs during the deployment | New instances in a temporary Auto Scaling group | Shift traffic back and terminate new instances | Slowest, plus evaluation time | Double capacity for a short time |
| Blue/green                    | No       | Full, two environments                                                      | New environment                                 | Swap the URLs back                             | Slowest                       | Second environment               |

Details per policy:

- **All at once.** The default for environments created in the console. Every instance is out of service during the deployment. Suitable for development.
- **Rolling.** Deploys one batch at a time. Two versions serve traffic at once. A failure leaves completed batches on the new version, so rollback means another rolling deployment. Not available for single-instance environments. The EB CLI creates load-balanced environments with rolling deployments by default.
- **Rolling with additional batch.** Launches a batch of new instances first, so capacity never drops below 100%. The extra batch is terminated at the end.
- **Immutable.** Launches one new instance in a temporary Auto Scaling group, waits for health checks, launches the rest, then moves them to the original group and terminates the old instances. A failed deployment only terminates the new group. Requires enhanced health reporting. Check the On-Demand instance quota, because capacity doubles.
- **Traffic splitting.** A canary deployment. Elastic Beanstalk launches a full set of new instances as in an immutable deployment, sends a percentage of client traffic to them (`NewVersionPercent`, default 10) for an evaluation period (`EvaluationTime`, in minutes, default 5), then shifts all traffic if they stay healthy. Options live in `aws:elasticbeanstalk:trafficsplitting`. Requires an Application Load Balancer.
- **Blue/green.** Not a deployment policy. You deploy the new version to a separate environment (often a clone), test it, then swap the environment CNAMEs with `eb swap` or the `SwapEnvironmentCNAMEs` API. It is the only option that involves a DNS change, so do not terminate the old environment until cached DNS records expire. Use it for changes that the in-place policies cannot do, such as a new platform branch.

Related settings in `aws:elasticbeanstalk:command`:

- `Timeout`: seconds to wait for an instance to become healthy before the deployment is canceled (default 600).
- `IgnoreHealthCheck`: continue even if a batch fails health checks.
- `HealthCheckSuccessThreshold`: lowest health status that counts as healthy (`Ok`, `Warning`, `Degraded`, `Severe`).

Policies that replace all instances (immutable, traffic splitting) discard accumulated EC2 burst balances.

Configuration changes that replace instances (for example a new instance type) use a separate setting, the rolling update type in `aws:autoscaling:updatepolicy:rollingupdate`: `Time`, `Health`, or `Immutable`.

See [Deployment strategies](../concepts/deployment-strategies.md) for the general patterns.

### Configuration files in .ebextensions

Configuration files are YAML or JSON documents with a `.config` extension in a folder named `.ebextensions` at the root of the source bundle. Elastic Beanstalk processes them in alphabetical order.

| Section                      | Purpose                                                                                               |
| ---------------------------- | ----------------------------------------------------------------------------------------------------- |
| `option_settings`            | Set configuration options (namespace, option name, value)                                             |
| `Resources`                  | Add or modify AWS resources with CloudFormation syntax (for example a DynamoDB table or an SQS queue) |
| `packages`                   | Install packages with `yum`, `rpm`, `rubygems`, or `python` (pip)                                     |
| `files`                      | Create files on the instance                                                                          |
| `commands`                   | Run commands before the application and web server are set up                                         |
| `container_commands`         | Run commands after the application is extracted, before it is deployed                                |
| `services`                   | Start, stop, or enable services                                                                       |
| `sources`, `users`, `groups` | Download archives, create users and groups                                                            |

```yaml
option_settings:
  aws:elasticbeanstalk:command:
    DeploymentPolicy: Immutable
  aws:elasticbeanstalk:application:environment:
    LOG_LEVEL: info
  aws:autoscaling:asg:
    MinSize: 2
    MaxSize: 6

Resources:
  SessionTable:
    Type: AWS::DynamoDB::Table
    Properties:
      BillingMode: PAY_PER_REQUEST
      AttributeDefinitions:
        - AttributeName: id
          AttributeType: S
      KeySchema:
        - AttributeName: id
          KeyType: HASH

container_commands:
  01_migrate:
    command: "python manage.py migrate"
    leader_only: true
```

- `leader_only: true` runs a container command on one instance only. Use it for database migrations.
- `commands` run before the application code is available. `container_commands` can use the application code and the environment variables.
- Resources defined under `Resources` belong to the environment and are deleted with it.
- A file that is not valid YAML or JSON can make a new environment launch fail. A file with a validation error, such as an invalid key, is ignored and a warning event is logged.

Platform hooks on Amazon Linux 2023 platforms (and the retired Amazon Linux 2 platforms) complement `.ebextensions`. AWS recommends them over `files` and `commands` in `.ebextensions` on Amazon Linux 2023:

- `.platform/hooks/prebuild`, `.platform/hooks/predeploy`, `.platform/hooks/postdeploy`: scripts or binaries run in lexicographic order, as root, during an application deployment. A non-zero exit code fails the deployment.
- `.platform/confighooks/`: the same three stages for configuration deployments.
- `.platform/nginx/conf.d/`: extra reverse proxy configuration.
- `Buildfile` runs short build commands. `Procfile` declares the long-running application processes.

### Configuration precedence

The same option can be set in several places. From highest to lowest precedence:

1. Settings applied directly to the environment (console, EB CLI, AWS CLI, SDK, API calls such as `UpdateEnvironment`).
2. Saved configurations.
3. Configuration files in `.ebextensions`.
4. Default values.

Consequences:

- A value set in the console overrides the same option in `.ebextensions`. Editing the `.config` file then has no effect until you remove the directly applied setting.
- The EB CLI and the console also apply recommended values at the top level, which can hide file settings.
- Settings from configuration files are not stored on the environment. To remove one, change the file and deploy a new version.

### Saved configurations and env.yaml

- A saved configuration is a YAML object stored in the Elastic Beanstalk S3 bucket. Use it to create identical environments or to restore settings.
- EB CLI: `eb config save <env> --cfg <name>` saves the current settings, `eb config put <name>` uploads a local file, `eb config get <name>` downloads one, and `eb create --cfg <name>` applies one to a new environment. Local copies live in `.elasticbeanstalk/saved_configs/` as `<name>.cfg.yml`.
- API: `CreateConfigurationTemplate`, with `TemplateName` passed to `CreateEnvironment` or `UpdateEnvironment`.
- An environment manifest `env.yaml` at the root of the source bundle sets the environment name, solution stack, tier, and links between environments.

### Environment properties and secrets

- Environment properties are passed to the application as environment variables. Namespace: `aws:elasticbeanstalk:application:environment`. CLI: `eb setenv KEY=value`, `eb printenv`.
- The combined size of all environment properties cannot exceed 4,096 bytes.
- Environment properties are plain text. For secrets, reference a Secrets Manager secret or a Parameter Store parameter by ARN with the `aws:elasticbeanstalk:application:environmentsecrets` namespace (platform versions released on or after March 26, 2025). The instance profile needs permission to read the secret. Elastic Beanstalk fetches the values only at instance bootstrap. After rotation, refresh them with `UpdateEnvironment` or `RestartAppServer`.
- See [Secrets Manager and Parameter Store](../security/secrets-manager-parameter-store.md).

### Docker platforms and Dockerrun.aws.json

| File or version         | Platform           | Purpose                                                                             |
| ----------------------- | ------------------ | ----------------------------------------------------------------------------------- |
| `Dockerfile` only       | Docker             | Elastic Beanstalk builds and runs the image on each instance                        |
| `Dockerrun.aws.json` v1 | Docker             | Run one container from an image in a registry (image name, ports, volumes, logging) |
| `docker-compose.yml`    | Docker             | Run several containers per instance with Docker Compose                             |
| `Dockerrun.aws.json` v2 | ECS managed Docker | Run several containers per instance through an ECS task definition                  |
| `Dockerrun.aws.json` v3 | Docker             | Variant used together with Docker Compose                                           |

```json
{
  "AWSEBDockerrunVersion": "1",
  "Image": {
    "Name": "123456789012.dkr.ecr.us-east-1.amazonaws.com/web:1.4.2",
    "Update": "true"
  },
  "Ports": [{ "ContainerPort": 8080 }],
  "Logging": "/var/log/app"
}
```

- If you supply only one of `Dockerfile` or `Dockerrun.aws.json`, you can upload it without a `.zip` archive. With both, bundle them in a `.zip` file.
- `Dockerrun.aws.json` v2 uses the `containerDefinitions` and `volumes` format of an ECS task definition. Elastic Beanstalk creates the ECS cluster, the task definition, and the tasks.
- The old "Multi-container Docker on Amazon Linux AMI" platform is retired. Its replacement is the ECS managed Docker platform ("ECS running on AL2023"). The Amazon Linux 2 branches were retired on August 6, 2026.
- To pull from a private ECR repository, the instance profile needs ECR read permissions (for example `AmazonEC2ContainerRegistryReadOnly`). See [Amazon ECR](../containers/ecr.md).

### Platform updates

- Elastic Beanstalk releases new platform versions with operating system, runtime, and agent updates.
- **Managed platform updates** apply patch updates, or minor and patch updates, automatically in a weekly maintenance window. They run as immutable updates, so they need enhanced health reporting and enough instance quota. An option replaces all instances in each window even without an update.
- Managed updates never move the environment to a different platform branch (a new major runtime or operating system version). Do that with a blue/green deployment.
- Manual update: `eb upgrade` or the console.

### Application version lifecycle policy

- The application version quota is 1,000 per Region, across all applications. When it is reached, new deployments fail.
- A lifecycle policy deletes old versions by count (keep the latest N) or by age (older than N days). Elastic Beanstalk applies it each time a new version is created and deletes at most 100 versions per run.
- Versions in use by an environment, or deployed to an environment terminated less than ten weeks ago, are never deleted.
- By default the source bundle stays in S3 after its version is deleted. An option deletes the bundle too.
- The policy runs under the service role, which needs permission to delete versions.

### Worker tier and cron.yaml

- The SQS daemon reads a message from the queue and sends an HTTP `POST` to `http://localhost/` on port 80, with the message body as the request body. The path is configurable (`HttpPath`).
- A `200 OK` response makes the daemon delete the message. Any other response returns the message to the queue after `ErrorVisibilityTimeout`. No response returns it after `InactivityTimeout`.
- After `MaxRetries` attempts the message goes to the dead-letter queue. An autogenerated queue gets a dead-letter queue by default.
- The daemon adds headers such as `X-Aws-Sqsd-Msgid`, `X-Aws-Sqsd-Queue`, `X-Aws-Sqsd-Receive-Count`, and `X-Aws-Sqsd-Attr-<name>` for message attributes.
- Periodic tasks are defined in `cron.yaml` at the root of the source bundle. At the scheduled time the daemon on the leader instance posts a message to the queue, and any instance can process it. The request carries `X-Aws-Sqsd-Taskname`.
- Leader election uses a DynamoDB table, so each task is queued once.
- Periodic tasks are not supported when the worker queue is an SQS FIFO queue.

```yaml
version: 1
cron:
  - name: "nightly-report"
    url: "/tasks/report"
    schedule: "0 23 * * *"
  - name: "cleanup"
    url: "/tasks/cleanup"
    schedule: "0 */12 * * *"
```

### EB CLI

| Command                               | Purpose                                                                               |
| ------------------------------------- | ------------------------------------------------------------------------------------- |
| `eb init`                             | Configure the project directory: Region, application, platform, key pair              |
| `eb create`                           | Create an environment and deploy the current code                                     |
| `eb deploy`                           | Create a new application version and deploy it                                        |
| `eb status`, `eb health`, `eb events` | Show environment state, enhanced health, and recent events                            |
| `eb logs`                             | Retrieve instance logs. `--cloudwatch-logs enable` turns on CloudWatch Logs streaming |
| `eb logs --analyze`                   | Request an AI analysis of logs, events, and health (Amazon Bedrock)                   |
| `eb open`, `eb ssh`                   | Open the URL in a browser, connect to an instance                                     |
| `eb config`                           | Edit, save, or apply environment configuration                                        |
| `eb setenv`, `eb printenv`            | Set and show environment properties                                                   |
| `eb swap`                             | Swap the CNAME with another environment (blue/green)                                  |
| `eb clone`                            | Create a copy of an environment                                                       |
| `eb scale`                            | Set the number of instances                                                           |
| `eb appversion`                       | Manage application versions and the lifecycle policy                                  |
| `eb upgrade`                          | Update the platform version                                                           |
| `eb abort`                            | Cancel an update in progress                                                          |
| `eb local`                            | Run a Docker application locally                                                      |
| `eb terminate`                        | Delete the environment. `--all` also deletes the application                          |

- In a Git repository, `eb deploy` packages the latest commit with `git archive`. Uncommitted changes are not deployed. `--staged` deploys the files staged in the Git index instead of the HEAD commit.
- `.ebignore` lists files to leave out of the source bundle. When it is present, the EB CLI does not use Git to package, so uncommitted files are included.
- Project settings live in `.elasticbeanstalk/config.yml`.

### RDS coupling caveat

- You can create an RDS database as part of an environment. Elastic Beanstalk passes the connection details in `RDS_HOSTNAME`, `RDS_PORT`, `RDS_DB_NAME`, `RDS_USERNAME`, and `RDS_PASSWORD`.
- That database is tied to the environment lifecycle. Terminating the environment, or decoupling the database, applies the database deletion policy: create a snapshot, `Retain`, or `Delete`.
- A coupled database also blocks blue/green deployments, because the new environment would get its own database.
- For production, create the database outside Elastic Beanstalk, or decouple an existing one with the `Retain` policy. Pass the endpoint through environment properties and the credentials through Secrets Manager, and allow the instances' security group in the database security group.
- See [RDS and Aurora](../database/rds-aurora.md).

### HTTPS

- **Terminate at the load balancer.** The simplest option. Add an HTTPS listener on port 443 with an ACM certificate. With an Application Load Balancer, configure `aws:elbv2:listener:443` with `Protocol: HTTPS` and `SSLCertificateArns`. Traffic from the load balancer to the instances stays HTTP.
- **Terminate on the instance.** Required for single-instance environments. Configure the reverse proxy with `.ebextensions` or `.platform` files and supply the certificate and private key (from S3 or a secret, not from the source bundle).
- **End-to-end encryption.** HTTPS listener on the load balancer and HTTPS on the instances.
- **TCP passthrough.** The load balancer forwards encrypted traffic without decrypting it.
- Redirect HTTP to HTTPS with an Application Load Balancer listener rule or in the proxy configuration.
- See [ACM and Private CA](../security/acm-private-ca.md).

### X-Ray integration

- Enable the X-Ray daemon on the instances with one option. No manual installation is needed on supported platforms.
- The instance profile needs permission to send traces (`AWSXrayWriteOnlyAccess`, included in the managed policies that the documentation tells you to attach to the instance profile).
- The application still needs the X-Ray SDK or OpenTelemetry instrumentation in its code. The daemon only relays segments.
- See [X-Ray](../observability/x-ray.md).

```yaml
option_settings:
  aws:elasticbeanstalk:xray:
    XRayEnabled: true
```

### Relation to CloudFormation

- Elastic Beanstalk creates one CloudFormation stack per environment (named `awseb-e-<id>-stack`) to provision the resources.
- The `Resources` section of `.ebextensions` is CloudFormation syntax, merged into that stack.
- You can also define Elastic Beanstalk in your own templates with `AWS::ElasticBeanstalk::Application`, `AWS::ElasticBeanstalk::ApplicationVersion`, `AWS::ElasticBeanstalk::ConfigurationTemplate`, and `AWS::ElasticBeanstalk::Environment`.
- Do not edit the generated stack directly. Change the environment configuration instead.
- See [CloudFormation](../developer-tools/cloudformation.md).

## Integrations and patterns

- **CodePipeline.** Elastic Beanstalk is a deploy action provider. See [CodePipeline](../developer-tools/codepipeline.md).
- **Web plus worker.** Web environment publishes to SQS, worker environment consumes. See [SQS](../integration/sqs.md).
- **Session state.** Instances are replaced during deployments and scaling. Store sessions in ElastiCache or DynamoDB, not on the instance. See [ElastiCache](../database/elasticache.md).
- **Static files and uploads.** Store them in S3. See [S3](../storage/s3.md).
- **Auto Scaling and load balancing.** Configured through `aws:autoscaling:asg`, `aws:autoscaling:trigger`, and `aws:elbv2:*` namespaces. See [ELB and Auto Scaling](../networking/elb-auto-scaling.md).

## Security

- The **instance profile** carries the permissions of your application code and of the platform (pull from S3 and ECR, write logs, send X-Ray traces). Managed policies: `AWSElasticBeanstalkWebTier`, `AWSElasticBeanstalkWorkerTier`, `AWSElasticBeanstalkMulticontainerDocker`.
- The **service role** lets Elastic Beanstalk call other services for health monitoring and managed updates.
- An `AccessDenied` error in application code points to the instance profile, not the service role.
- Source bundles and logs are stored in an S3 bucket named `elasticbeanstalk-<region>-<account-id>`.
- Launch templates replace launch configurations. Setting `DisableIMDSv1: true`, `RootVolumeType: gp3`, a `gp3` block device mapping, or `EnableSpot: true` moves an environment to launch templates. `DisableIMDSv1` defaults to `true` on Amazon Linux 2023 platforms. See [Amazon EC2](ec2.md) for IMDSv2.
- Place instances in private subnets and the load balancer in public subnets.

## Monitoring and troubleshooting

- **Basic health** uses load balancer health checks. **Enhanced health** adds an agent on each instance that reports request statistics and operating system metrics. Statuses: `Ok`, `Warning`, `Degraded`, `Severe`, `Info`, `Pending`, `Unknown`, `Suspended`.
- Health colors: green, yellow, red, grey.
- **Logs.** `eb logs` or the console retrieves tail logs (last 100 lines) or full bundle logs through S3. Enable log streaming to CloudWatch Logs with `StreamLogs` in `aws:elasticbeanstalk:cloudwatch:logs`. Log rotation can publish rotated files to S3.
- Deployment logs on the instance: `/var/log/eb-engine.log` on Amazon Linux 2 and 2023, `/var/log/cfn-init.log` for `.ebextensions` processing, `/var/log/cfn-init-cmd.log` for the output of container commands.
- **AI analysis.** When health is `Warning`, `Degraded`, or `Severe`, the console shows an **AI Analysis** button. `eb logs --analyze` or `RequestEnvironmentInfo` with `InfoType=analyze` does the same. Elastic Beanstalk sends recent events, health data, and logs to Amazon Bedrock and returns root causes and fixes. In a Beanstalk Standard environment, the instance profile needs `bedrock:InvokeModel`, `bedrock:ListFoundationModels`, `elasticbeanstalk:DescribeEvents`, and `elasticbeanstalk:DescribeEnvironmentHealth`, and the platform version must be one released on or after February 26, 2026 (Amazon Linux) or April 22, 2026 (Windows Server).
- **Events.** `eb events` shows the deployment timeline and the first error.

| Symptom                                                             | Cause                                                                                     | Fix                                                                |
| ------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Deployment fails with a command error                               | A `commands` or `container_commands` entry or a platform hook exited with a non-zero code | Read `eb-engine.log` and `cfn-init.log`, fix the script            |
| A setting in `.ebextensions` is ignored                             | The same option was set directly on the environment or in a saved configuration           | Remove the higher-precedence setting                               |
| Application version limit exceeded                                  | 1,000 versions reached                                                                    | Configure a lifecycle policy or delete versions                    |
| Immutable or traffic-splitting deployment fails to launch instances | Instance quota too low for double capacity                                                | Raise the quota or use rolling with additional batch               |
| Environment health is `Severe` after deployment                     | Health check path returns errors                                                          | Fix the application or the health check URL                        |
| Worker messages are processed repeatedly                            | Application returns a non-200 status or takes longer than the timeouts                    | Return `200 OK`, raise `InactivityTimeout` and `VisibilityTimeout` |
| Database deleted with the environment                               | Database was created inside the environment                                               | Use an external database or the `Retain` policy                    |
| `eb deploy` does not include recent edits                           | Changes are not committed                                                                 | Commit, or stage them with `git add` and use `--staged`            |

## DVA-C03 notes

- Scope is unchanged. Elastic Beanstalk remains in the Compute in-scope list. It appears under deployment strategies (skill 3.3.6), rollback (3.3.7), and configuration management (3.1.1, 3.1.4).
- Elastic Beanstalk now has two modes. **Beanstalk Standard** is the EC2-based service described in this file. **Beanstalk Cluster** runs the application as containers on a service-operated Amazon EKS cluster with EKS Auto Mode nodes. Cluster environments use `aws:elasticbeanstalk:eks:*` namespaces, support rolling (`max-surge`, `max-unavailable`) and `Recreate` (all at once) strategies plus CNAME swap, and do not use `.ebextensions`. The DVA-C03 exam guide does not mention this mode. Expect questions on Standard.
- All Amazon Linux 2 platform branches were retired on August 6, 2026. Current platforms run on Amazon Linux 2023 or Windows Server.
- AI-powered environment analysis (2026) fits skill 4.1.5: it uses Amazon Bedrock to suggest root causes from logs, events, and health.
- Secrets Manager and Parameter Store references as environment variables (2025) and the launch template requirement for new accounts (launch configurations unavailable to accounts created after October 1, 2024) postdate most DVA-C02 material.

## Facts and numbers

| Item                       | Value                | Notes                                        |
| -------------------------- | -------------------- | -------------------------------------------- |
| Application versions       | 1,000 per Region     | Across all applications. Adjustable          |
| Applications               | 75 per Region        | Adjustable                                   |
| Environments               | 200 per Region       | Across all applications. Adjustable          |
| Configuration templates    | 2,000 per Region     | Adjustable                                   |
| Source bundle size         | 500 MB               | Single `.zip` or `.war`, no parent folder    |
| Environment properties     | 4,096 bytes combined | Stored as `key=value` strings                |
| Lifecycle policy deletions | 100 versions per run | Runs when a new version is created           |
| Worker `MaxRetries`        | Up to 100            | Default 10. Then the message goes to the DLQ |

## Exam traps and tips

- **Deploy with zero downtime and no reduced capacity, at the lowest extra cost.** Rolling with additional batch. Plain rolling reduces capacity. Immutable costs more.
- **Fastest rollback and no mixed versions on old instances.** Immutable. Rollback terminates the new Auto Scaling group.
- **Send 10% of users to the new version first.** Traffic splitting (requires an Application Load Balancer). Rolling does not control the traffic percentage.
- **Development environment, shortest deployment time, downtime acceptable.** All at once.
- **Upgrade to a new major platform version or runtime.** Blue/green with a CNAME swap. Managed platform updates and in-place policies cannot change the platform branch.
- **A blue/green swap must not lose data.** Decouple the RDS database from the environment first.
- **Run database migrations once per deployment.** `container_commands` with `leader_only: true`.
- **Install a package or create a DynamoDB table with the environment.** `.ebextensions` config file with `packages` or `Resources`.
- **A change in `.ebextensions` has no effect.** A value applied directly to the environment has higher precedence.
- **Offload long-running tasks from web requests.** Worker environment with an SQS queue. Schedule recurring jobs with `cron.yaml`.
- **Deployments start failing after months of releases.** The application version quota is full. Add a lifecycle policy.
- **Run several containers per instance on Elastic Beanstalk.** ECS managed Docker platform with `Dockerrun.aws.json` v2, or Docker Compose on the Docker platform.
- **Enable tracing with the least effort.** Set `XRayEnabled` to `true`. Installing the daemon by hand is the distractor.
- **Need full control over resources or a serverless stack.** Use CloudFormation, SAM, or CDK directly. Elastic Beanstalk suits standard web applications where you want AWS to manage the platform.

## Compared with

| Need               | Elastic Beanstalk              | CloudFormation            | ECS and Fargate                     | Lambda            |
| ------------------ | ------------------------------ | ------------------------- | ----------------------------------- | ----------------- |
| Unit of deployment | Source bundle or Docker image  | Template of any resources | Container image and task definition | Function package  |
| You manage         | Code and configuration options | Every resource definition | Task definitions, services          | Code              |
| Server access      | Yes (EC2 instances)            | Depends on resources      | EC2 launch type only                | No                |
| Best for           | Standard web apps and workers  | Arbitrary infrastructure  | Containerized microservices         | Event-driven code |

| Elastic Beanstalk policy | CodeDeploy equivalent for EC2                              |
| ------------------------ | ---------------------------------------------------------- |
| All at once              | `CodeDeployDefault.AllAtOnce`                              |
| Rolling                  | `CodeDeployDefault.OneAtATime` or `HalfAtATime` (in-place) |
| Immutable, blue/green    | Blue/green deployment with a new Auto Scaling group        |

## References

- [Understanding concepts in Elastic Beanstalk](https://docs.aws.amazon.com/elasticbeanstalk/latest/dg/concepts.html)
- [Deploying applications to Elastic Beanstalk environments (policy comparison)](https://docs.aws.amazon.com/elasticbeanstalk/latest/dg/using-features.deploy-existing-version.html)
- [Deployment policies and settings](https://docs.aws.amazon.com/elasticbeanstalk/latest/dg/using-features.rolling-version-deploy.html)
- [Immutable environment updates](https://docs.aws.amazon.com/elasticbeanstalk/latest/dg/environmentmgmt-updates-immutable.html)
- [Blue/Green deployments with Elastic Beanstalk](https://docs.aws.amazon.com/elasticbeanstalk/latest/dg/using-features.CNAMESwap.html)
- [Configuration options and precedence](https://docs.aws.amazon.com/elasticbeanstalk/latest/dg/command-options.html)
- [Advanced environment customization with configuration files (.ebextensions)](https://docs.aws.amazon.com/elasticbeanstalk/latest/dg/ebextensions.html)
- [Platform hooks](https://docs.aws.amazon.com/elasticbeanstalk/latest/dg/platforms-linux-extend.hooks.html)
- [Using Elastic Beanstalk saved configurations](https://docs.aws.amazon.com/elasticbeanstalk/latest/dg/environment-configuration-savedconfig.html)
- [Environment variables and other software settings](https://docs.aws.amazon.com/elasticbeanstalk/latest/dg/environments-cfg-softwaresettings.html)
- [Using Elastic Beanstalk with Secrets Manager and Parameter Store environment variables](https://docs.aws.amazon.com/elasticbeanstalk/latest/dg/AWSHowTo.secrets.env-vars.html)
- [Preparing your Docker image for deployment (Dockerrun.aws.json v1)](https://docs.aws.amazon.com/elasticbeanstalk/latest/dg/single-container-docker-configuration.html)
- [Configuring the Dockerrun.aws.json v2 file](https://docs.aws.amazon.com/elasticbeanstalk/latest/dg/create_deploy_docker_v2config.html)
- [Managed platform updates](https://docs.aws.amazon.com/elasticbeanstalk/latest/dg/environment-platform-update-managed.html)
- [Configuring application version lifecycle settings](https://docs.aws.amazon.com/elasticbeanstalk/latest/dg/applications-lifecycle.html)
- [Elastic Beanstalk worker environments](https://docs.aws.amazon.com/elasticbeanstalk/latest/dg/using-features-managing-env-tiers.html)
- [Adding a database to your Elastic Beanstalk environment](https://docs.aws.amazon.com/elasticbeanstalk/latest/dg/using-features.managing.db.html)
- [Configuring HTTPS for your Elastic Beanstalk environment](https://docs.aws.amazon.com/elasticbeanstalk/latest/dg/configuring-https.html)
- [Configuring AWS X-Ray debugging](https://docs.aws.amazon.com/elasticbeanstalk/latest/dg/environment-configuration-debugging.html)
- [EB CLI command reference](https://docs.aws.amazon.com/elasticbeanstalk/latest/dg/eb3-cmd-commands.html)
- [Beanstalk Cluster architecture](https://docs.aws.amazon.com/elasticbeanstalk/latest/dg/beanstalk-cluster-concepts.html)
- [Elastic Beanstalk endpoints and quotas](https://docs.aws.amazon.com/general/latest/gr/elasticbeanstalk.html)
- [AI-powered environment analysis](https://docs.aws.amazon.com/elasticbeanstalk/latest/dg/health-ai-analysis.html)
- [Elastic Beanstalk platform versions scheduled for retirement](https://docs.aws.amazon.com/elasticbeanstalk/latest/platforms/platforms-retiring.html)
