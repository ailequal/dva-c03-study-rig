---
title: AWS CodeBuild
category: developer-tools
subjects: [AWS CodeBuild]
outline: ["3.1.1", "3.1.2", "3.2.1", "3.3.5", "4.1.4"]
priority: medium
last_verified: 2026-12-24
---

# AWS CodeBuild

AWS CodeBuild is a managed build service. It compiles code, runs tests, builds container images, and produces artifacts in a temporary build environment. Exam questions test the `buildspec.yml` structure, where secrets and environment variables come from, why a build fails, and how to speed a build up with a cache.

## Core concepts

- **Build project.** The configuration of a build: source, environment, service role, buildspec, artifacts, cache, logs, and timeouts.
- **Build.** One run of a project. Each build starts in a fresh environment and the environment is discarded at the end.
- **Build environment.** The operating system, runtime, and tools, delivered as a Docker image, plus a compute type.
- **Buildspec.** A YAML file with the build commands and settings. The default name is `buildspec.yml` in the root of the source directory.
- **Artifact.** The files a build uploads when it ends. The destination is Amazon S3, or AWS CodePipeline when the pipeline runs the build.
- **Service role.** The IAM role that CodeBuild assumes to pull source, write logs, upload artifacts, and read secrets.
- **Report group.** A container for test reports or code coverage reports produced by builds.

## Features and configuration

### Build projects and sources

Sources are Amazon S3, AWS CodeCommit, GitHub, GitHub Enterprise Server, GitLab, GitLab Self Managed, Bitbucket, or the input artifact that CodePipeline passes in. For Git providers, a webhook with filter groups starts a build on events such as `PUSH` or `PULL_REQUEST_CREATED`.

Main API actions and CLI commands:

- `CreateProject`, `UpdateProject` (`aws codebuild create-project`).
- `StartBuild` (`aws codebuild start-build --project-name my-project`). It accepts overrides such as `--buildspec-override` and `--environment-variables-override`.
- `BatchGetBuilds` (`aws codebuild batch-get-builds --ids <build-id>`) returns status, phases, and log location.
- `StopBuild`, `RetryBuild`, `StartBuildBatch`.

### Buildspec structure

A project uses one buildspec. You can store it in the source, give another path in the project (`buildspec` value) or per build (`buildspecOverride`), or write it inline in the project. Use version `0.2`. In version `0.1` each command ran in a separate shell, so a variable set by one command was lost in the next.

```yaml
version: 0.2

env:
  shell: bash
  variables:
    AWS_ACCOUNT_ID: "111122223333"
    IMAGE_REPO_NAME: "orders-api"
  parameter-store:
    DB_HOST: "/orders/dev/db-host"
  secrets-manager:
    DB_PASSWORD: "orders/dev/db:password"
  exported-variables:
    - IMAGE_TAG

phases:
  install:
    runtime-versions:
      nodejs: 22
    commands:
      - npm ci
  pre_build:
    commands:
      - ECR_URI="$AWS_ACCOUNT_ID.dkr.ecr.$AWS_DEFAULT_REGION.amazonaws.com"
      - aws ecr get-login-password | docker login --username AWS --password-stdin "$ECR_URI"
      - IMAGE_TAG="${CODEBUILD_RESOLVED_SOURCE_VERSION:0:7}"
  build:
    on-failure: ABORT
    commands:
      - npm test
      - docker build -t "$ECR_URI/$IMAGE_REPO_NAME:$IMAGE_TAG" .
    finally:
      - echo "build phase ended"
  post_build:
    commands:
      - docker push "$ECR_URI/$IMAGE_REPO_NAME:$IMAGE_TAG"
      - printf '[{"name":"orders","imageUri":"%s"}]' "$ECR_URI/$IMAGE_REPO_NAME:$IMAGE_TAG" > imagedefinitions.json

reports:
  unit-tests:
    files:
      - "junit.xml"
    base-directory: "reports"
    file-format: JUNITXML

artifacts:
  files:
    - imagedefinitions.json
  discard-paths: yes

cache:
  paths:
    - "node_modules/**/*"
```

Points the exam tests:

- The four phases you can script are `install`, `pre_build`, `build`, and `post_build`, in that order. All are optional.
- `install` holds `runtime-versions` and package installation. `pre_build` holds sign-in and dependency steps. `build` holds compile and test commands. `post_build` holds packaging, image push, and notifications.
- `finally` commands run even when a command in the same phase fails.
- `on-failure` accepts `ABORT`, `CONTINUE`, `RETRY`, `RETRY-count`, `RETRY-regex`, and `RETRY-count-regex`. It is not supported on Lambda compute or reserved capacity.
- `env.parameter-store` maps a variable name to a Parameter Store parameter name. `env.secrets-manager` uses `secret-id:json-key:version-stage:version-id`. Only `secret-id` is required. The default version stage is `AWSCURRENT`.
- `env.exported-variables` makes variables available to later CodePipeline actions.
- `artifacts.files` lists what to upload. `base-directory` sets the root, `discard-paths: yes` flattens the folder structure, and `secondary-artifacts` produces more than one output.
- `reports` maps a report group name or ARN to result files. The default `file-format` is `JUNITXML`.

### Build environments and compute

CodeBuild has three compute modes.

- **EC2 mode.** On-demand compute, or reserved capacity fleets that stay warm. On-demand types include `BUILD_GENERAL1_SMALL` (4 GiB, 2 vCPUs), `BUILD_GENERAL1_MEDIUM` (8 GiB, 4 vCPUs), and `BUILD_GENERAL1_LARGE` (16 GiB, 8 vCPUs) for Linux and ARM.
- **Lambda mode (Lambda container compute).** Faster start and no queueing. It does not support Docker builds, caching, custom build or queue timeouts, privileged mode, VPC connectivity, tools that need root, or builds longer than 15 minutes.
- **Lambda MicroVM mode.** Each build runs in its own virtual machine, on ARM only. It supports Docker builds with privileged mode and build timeouts of up to 8 hours. It does not support VPC connectivity, custom images, local caching, batch builds, or reserved capacity fleets.

The image is a CodeBuild managed image (for example `aws/codebuild/amazonlinux-x86_64-standard:5.0`) or a custom image from Amazon ECR or another registry. Set `privilegedMode` to `true` to run the Docker daemon inside the build, which a `docker build` needs. A project can instead enable a Docker server, a managed compute environment that runs the Docker builds of the project and keeps the image layers, so the build itself does not need privileged mode.

### Environment variables precedence

A variable has type `PLAINTEXT`, `PARAMETER_STORE`, or `SECRETS_MANAGER`. When the same name is defined in several places, this order applies:

1. The value in the `StartBuild` call (highest).
2. The value in the build project definition.
3. The value in the buildspec (lowest).

Names that start with `CODEBUILD_` are reserved. Useful built-in variables: `CODEBUILD_SRC_DIR`, `CODEBUILD_BUILD_ID`, `CODEBUILD_RESOLVED_SOURCE_VERSION`, `CODEBUILD_BUILD_SUCCEEDING`, `AWS_DEFAULT_REGION`. Plaintext variables are visible in the console and the CLI, so keep secrets in Parameter Store or Secrets Manager.

### Artifacts and caching

The project artifact type is `NO_ARTIFACTS`, `S3`, or `CODEPIPELINE`. The `UPLOAD_ARTIFACTS` phase is always attempted, even when the `BUILD` phase fails.

| Cache type | Where it lives                          | Good for                                                              | Notes                                                                          |
| ---------- | --------------------------------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Amazon S3  | An S3 bucket, shared by all build hosts | Small to medium dependencies that cost more to build than to download | Set `cache.paths` in the buildspec. An optional `cache.key` versions the cache |
| Local      | The build host only                     | Large artifacts and frequent builds                                   | Best effort, because a later build can land on another host                    |

Local cache has three modes: source cache (Git metadata), Docker layer cache (Linux only, needs privileged mode), and custom cache (directories listed in `cache.paths`). Local caching is not supported when the project runs in a VPC.

### VPC access

By default a build cannot reach resources in a VPC. Add the VPC ID, subnet IDs, and security group IDs to the project. CodeBuild then creates elastic network interfaces in those subnets. Use private subnets with a NAT gateway, because the network interfaces get no public IP address and an internet gateway alone gives no internet access. Typical uses: integration tests against a private Amazon RDS database, or a private package repository.

### Local builds with the CodeBuild agent

You can run a build on your own machine with Docker and the CodeBuild agent image (`public.ecr.aws/codebuild/local-builds:latest`). The `codebuild_build.sh` script wraps the `docker run` call:

```bash
./codebuild_build.sh -i public.ecr.aws/codebuild/amazonlinux-x86_64-standard:5.0 -a ./artifacts
```

`-i` is the build image and `-a` is the artifact output directory. Use local builds to test a buildspec before you commit it.

### Batch builds

A batch build runs several coordinated builds of one project. The `batch` section of the buildspec defines them.

- `build-list`: a fixed list of builds that run in parallel.
- `build-matrix`: one build for each combination of variables or images.
- `build-graph`: builds with `depend-on` dependencies.
- `build-fanout`: splits tests across parallel builds.

Batch builds need a separate batch service role that allows `StartBuild`, `StopBuild`, and `RetryBuild`.

### Test reports

The `reports` section sends test results to a report group. Supported test formats are JUnit XML, Cucumber JSON, NUnit XML, NUnit3 XML, TestNG XML, and Visual Studio TRX. Code coverage formats are JaCoCo XML, Cobertura XML, Clover XML, SimpleCov JSON, and LCOV INFO. CodeBuild creates the report group when it does not exist. A report expires after 30 days. Export the raw results to S3 to keep them longer.

## Integrations and patterns

- **CodePipeline.** CodeBuild is the build or test action provider. The pipeline passes the source as an input artifact, and the buildspec `artifacts` become the output artifact. See [CodePipeline](codepipeline.md).
- **Amazon ECR and Amazon ECS.** The build pushes an image to ECR and writes `imagedefinitions.json` for the ECS deploy action. See [ECR](../containers/ecr.md).
- **AWS SAM and CloudFormation.** The build runs `sam build` and `sam package`, or `aws cloudformation package`, and outputs the packaged template. See [SAM](sam.md).
- **CodeArtifact.** The build runs `aws codeartifact login` in `pre_build` to pull private packages. See [CodeArtifact and CodeCommit](codeartifact-codecommit.md).
- **EventBridge.** CodeBuild emits `CodeBuild Build State Change` and `CodeBuild Build Phase Change` events for notifications.

## Security

- The service role needs `logs:CreateLogGroup`, `logs:CreateLogStream`, `logs:PutLogEvents`, S3 read and write on the source and artifact buckets, and ECR pull permissions for a custom image.
- `env.parameter-store` needs `ssm:GetParameters`. `env.secrets-manager` needs `secretsmanager:GetSecretValue`. Encrypted values also need `kms:Decrypt` on the key.
- VPC builds need EC2 network interface permissions such as `ec2:CreateNetworkInterface` and `ec2:DescribeSubnets`.
- Reports need `codebuild:CreateReportGroup`, `codebuild:CreateReport`, `codebuild:UpdateReport`, and `codebuild:BatchPutTestCases`.
- Build artifacts are encrypted. The default is the AWS managed key for S3. Use a customer managed KMS key for cross-account access.
- Never write credentials in the buildspec. The build gets temporary credentials from the service role.

## Monitoring and troubleshooting

Build logs go to CloudWatch Logs (log group `/aws/codebuild/<project-name>` by default), to S3, or to both. Each build lists its phases with status and duration: `SUBMITTED`, `QUEUED`, `PROVISIONING`, `DOWNLOAD_SOURCE`, `INSTALL`, `PRE_BUILD`, `BUILD`, `POST_BUILD`, `UPLOAD_ARTIFACTS`, `FINALIZING`, `COMPLETED`. The failed phase points to the cause.

| Symptom                                                  | Cause                                                                                                                                               | Fix                                                                                                  |
| -------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `DOWNLOAD_SOURCE` fails with `Parameter does not exist`  | Service role lacks `ssm:GetParameters`, or the parameter name is wrong                                                                              | Add the permission or correct the name                                                               |
| `Cannot connect to the Docker daemon`                    | Privileged mode is off                                                                                                                              | Enable `privilegedMode`                                                                              |
| `BUILD_CONTAINER_UNABLE_TO_PULL_IMAGE`                   | CodeBuild has no permission to pull the image from Amazon ECR, the image is in another Region, or the image is larger than the available disk space | Update the ECR repository permissions, use an image in the same Region, or use a larger compute type |
| `Unable to locate credentials` inside a nested container | The inner Docker container does not get the build credentials                                                                                       | Pass the credentials to the container                                                                |
| Build times out reaching the internet from a VPC         | Subnet has no NAT gateway route                                                                                                                     | Use a private subnet with a NAT gateway                                                              |
| `Failed to upload artifacts: Invalid arn`                | Artifact bucket is in another Region                                                                                                                | Use a bucket in the project Region                                                                   |
| Variable set in one command is empty in the next         | Buildspec version `0.1`                                                                                                                             | Use version `0.2`                                                                                    |
| `YAML_FILE_ERROR`                                        | Buildspec is missing or has invalid YAML                                                                                                            | Check the file name, location, and indentation                                                       |

## DVA-C03 notes

CodeBuild is in scope for both versions. DVA-C03 adds skill 3.1.2 (build and manage container images), so expect buildspec questions that build an image and push it to Amazon ECR. Lambda compute, reserved capacity fleets, and the `cache.key` syntax are newer than most DVA-C02 study material.

## Facts and numbers

| Item                                     | Value                         | Notes                                                                    |
| ---------------------------------------- | ----------------------------- | ------------------------------------------------------------------------ |
| Build timeout                            | 5 to 2,160 minutes (36 hours) | Default 60 minutes                                                       |
| Queued timeout                           | 5 to 480 minutes (8 hours)    | Build stops if it is still queued                                        |
| Lambda compute maximum run time          | 15 minutes                    | Hard limit for Lambda container compute. Lambda MicroVM compute: 8 hours |
| Build history retention                  | 1 year                        | Hard limit                                                               |
| Test report retention                    | 30 days                       | Export to S3 to keep longer                                              |
| Test cases per report                    | 500                           | Default                                                                  |
| Security groups in the VPC configuration | 5                             | Not adjustable                                                           |
| Subnets in the VPC configuration         | 16                            | Not adjustable                                                           |
| Build projects per Region                | 5,000                         | Adjustable                                                               |

## Exam traps and tips

- **A build needs a database password.** Store it in Secrets Manager or as a Parameter Store `SecureString`, and reference it under `env.secrets-manager` or `env.parameter-store`. Plaintext `env.variables` is the distractor.
- **Same variable in the buildspec, the project, and the `StartBuild` call.** The `StartBuild` value wins, then the project, then the buildspec.
- **Build downloads the same dependencies on every run.** Add a `cache` section with an S3 cache. For repeated large Docker builds, use local Docker layer cache.
- **`docker build` fails with a Docker daemon error.** Enable privileged mode on the project.
- **Tests must reach a private RDS instance.** Configure the project with the VPC, private subnets, and security groups. A NAT gateway provides internet access.
- **Commands must run even when the tests fail.** Put them in the `finally` block of the phase. The `post_build` phase also runs after a failed `build` phase, so check `CODEBUILD_BUILD_SUCCEEDING` there.
- **Pass a value from the build to a later pipeline action.** List it under `env.exported-variables` and give the build action a variable namespace.
- **Test a buildspec without committing.** Run the build locally with the CodeBuild agent.
- **Buildspec is not in the repository root or has another name.** Set the buildspec path in the project or use `buildspecOverride`.

## Compared with

| Service                         | Role                                            | Config file                |
| ------------------------------- | ----------------------------------------------- | -------------------------- |
| CodeBuild                       | Builds, tests, packages                         | `buildspec.yml`            |
| [CodeDeploy](codedeploy.md)     | Deploys a revision to EC2, Lambda, or ECS       | `appspec.yml`              |
| [CodePipeline](codepipeline.md) | Orchestrates source, build, test, deploy stages | Pipeline definition (JSON) |

## References

- [Lambda MicroVM compute in AWS CodeBuild](https://docs.aws.amazon.com/codebuild/latest/userguide/lambda-microvm.html)
- [Build specification reference for CodeBuild](https://docs.aws.amazon.com/codebuild/latest/userguide/build-spec-ref.html)
- [Build environment compute modes and types](https://docs.aws.amazon.com/codebuild/latest/userguide/build-env-ref-compute-types.html)
- [Cache builds to improve performance](https://docs.aws.amazon.com/codebuild/latest/userguide/build-caching.html)
- [Use AWS CodeBuild with Amazon Virtual Private Cloud](https://docs.aws.amazon.com/codebuild/latest/userguide/vpc-support.html)
- [Run builds locally with the AWS CodeBuild agent](https://docs.aws.amazon.com/codebuild/latest/userguide/use-codebuild-agent.html)
- [Run builds in batches](https://docs.aws.amazon.com/codebuild/latest/userguide/batch-build.html)
- [Test reports in AWS CodeBuild](https://docs.aws.amazon.com/codebuild/latest/userguide/test-reporting.html)
- [Run builds on AWS Lambda compute](https://docs.aws.amazon.com/codebuild/latest/userguide/lambda.html)
- [Quotas for AWS CodeBuild](https://docs.aws.amazon.com/codebuild/latest/userguide/limits.html)
- [Troubleshooting AWS CodeBuild](https://docs.aws.amazon.com/codebuild/latest/userguide/troubleshooting.html)
- [Docker image build server sample for CodeBuild](https://docs.aws.amazon.com/codebuild/latest/userguide/sample-docker-server.html)
