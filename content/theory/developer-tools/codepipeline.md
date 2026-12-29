---
title: AWS CodePipeline
category: developer-tools
subjects: [AWS CodePipeline]
outline: ["3.1.3", "3.3.5", "3.3.7", "3.3.8", "4.1.4", "4.2.3"]
priority: medium
last_verified: 2026-12-24
---

# AWS CodePipeline

AWS CodePipeline is a continuous delivery service that orchestrates source, build, test, approval, and deploy steps. It does not build or deploy anything itself. It calls other services and passes artifacts between them. Exam questions test how a commit starts a pipeline, how artifacts move, how to add an approval gate, and how to deploy across accounts, Regions, and environments.

## Core concepts

- **Pipeline.** A workflow made of stages. It has a service role, an artifact store, a pipeline type (V1 or V2), and an execution mode.
- **Stage.** A logical unit such as Source, Build, Staging, or Production. A pipeline needs at least two stages, and the first one must contain only source actions.
- **Action.** A task in a stage. Actions with the same `runOrder` run in parallel. Actions with a higher `runOrder` run after.
- **Action type.** A category plus a provider. Categories are `Source`, `Build`, `Test`, `Deploy`, `Approval`, `Invoke`, and `Compute`.
- **Artifact.** A set of files that an action produces (output artifact) or consumes (input artifact). CodePipeline stores artifacts as ZIP files in an Amazon S3 artifact bucket.
- **Pipeline execution.** One run of the pipeline for a set of source revisions. It has its own execution ID.
- **Transition.** The link between two stages. You can disable a transition to hold executions in front of a stage.
- **Trigger.** What starts an execution: a source change, a manual start, a schedule, or a webhook event.

## Features and configuration

### Action providers

| Category | Common providers                                                                                                                                                                                     |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Source   | Amazon S3, Amazon ECR, AWS CodeCommit, `CodeStarSourceConnection` (GitHub, GitHub Enterprise Server, GitLab.com, GitLab self-managed, Bitbucket Cloud, Azure DevOps)                                 |
| Build    | AWS CodeBuild, Jenkins, Amazon ECR build and publish                                                                                                                                                 |
| Test     | AWS CodeBuild, AWS Device Farm                                                                                                                                                                       |
| Deploy   | AWS CloudFormation, CloudFormation StackSets, AWS CodeDeploy, Amazon ECS, Amazon ECS (blue/green) through `CodeDeployToECS`, AWS Elastic Beanstalk, Amazon S3, AWS AppConfig, Amazon EKS, Amazon EC2 |
| Approval | Manual                                                                                                                                                                                               |
| Invoke   | AWS Lambda, AWS Step Functions                                                                                                                                                                       |
| Compute  | Commands (V2 only)                                                                                                                                                                                   |

### Artifacts and the artifact bucket

Each pipeline has an S3 artifact bucket in its own Region. A source action downloads the revision and writes it as an output artifact. Later actions name that artifact as an input. Artifacts are encrypted with the AWS managed key for S3 by default, or with a customer managed AWS KMS key that you set on the artifact store. An S3 source bucket must have versioning enabled.

### Pipeline types V1 and V2

| Feature                                                               | V1                            | V2                          |
| --------------------------------------------------------------------- | ----------------------------- | --------------------------- |
| Action-level variables                                                | Yes                           | Yes                         |
| Pipeline-level variables                                              | No                            | Yes                         |
| Triggers that filter on Git tags, branches, pull requests, file paths | No                            | Yes                         |
| `QUEUED` and `PARALLEL` execution modes                               | No                            | Yes                         |
| Stage rollback and automatic retry                                    | No                            | Yes                         |
| Stage conditions                                                      | No                            | Yes                         |
| Commands action                                                       | No                            | Yes                         |
| Source revision overrides                                             | No                            | Yes                         |
| Pricing                                                               | Per active pipeline per month | Per action execution minute |

### Source triggers and change detection

| Source                                  | How the pipeline detects a change                                           |
| --------------------------------------- | --------------------------------------------------------------------------- |
| GitHub, GitLab, Bitbucket, Azure DevOps | A connection (AWS CodeConnections). The connection manages change detection |
| CodeCommit                              | An Amazon EventBridge rule (recommended), or polling                        |
| Amazon S3                               | An EventBridge rule, with or without AWS CloudTrail data events, or polling |
| Amazon ECR                              | An EventBridge rule on image push                                           |

- AWS CodeConnections is the current name of AWS CodeStar Connections. The action provider is still named `CodeStarSourceConnection`. The pipeline role needs `codeconnections:UseConnection`.
- A connection created with the CLI or CloudFormation starts in the `PENDING` state. Someone must complete the handshake in the console before it becomes `AVAILABLE`.
- Polling (`PollForSourceChanges: true`) is the legacy method. Event-based detection is faster and is the recommended answer.
- The console creates the EventBridge rule for you. With the CLI or CloudFormation you create it yourself.
- The older GitHub action that uses OAuth tokens and webhooks (GitHub version 1) is not recommended. Use a connection.

V2 pipelines add trigger filters for connection sources. A push trigger filters on branches, file paths, or Git tags. A pull request trigger filters on branches and file paths, for the events opened, updated, and closed.

```json
"triggers": [
  {
    "providerType": "CodeStarSourceConnection",
    "gitConfiguration": {
      "sourceActionName": "Source",
      "push": [
        { "tags": { "includes": ["release-*"] } },
        {
          "branches": { "includes": ["main"] },
          "filePaths": { "includes": ["services/orders/**"] }
        }
      ]
    }
  }
]
```

### Variables

Reference syntax is `#{namespace.key}`.

- `#{codepipeline.PipelineExecutionId}`: the reserved namespace with implicit variables.
- `#{variables.ENVIRONMENT}`: pipeline-level variables (V2), set at start with `aws codepipeline start-pipeline-execution --variables name=ENVIRONMENT,value=staging`.
- `#{SourceVariables.CommitId}`: output variables of an action that has a namespace. CodeBuild exposes the variables listed under `env.exported-variables`.

### Manual approval actions

An approval action pauses the execution until someone with the `codepipeline:PutApprovalResult` permission approves or rejects it.

- Configuration keys: `NotificationArn` (an Amazon SNS topic in the same Region as the pipeline), `ExternalEntityLink` (a URL to review), and `CustomData` (a comment for the reviewer).
- A rejected action, or one that gets no response before the timeout, fails the stage. The default timeout is 7 days.
- The SNS topic can notify by email, or invoke a Lambda function that approves through the API.

### Execution modes

| Mode         | Behavior                                                                    | Type   |
| ------------ | --------------------------------------------------------------------------- | ------ |
| `SUPERSEDED` | Default. A newer execution overtakes an older one that waits between stages | V1, V2 |
| `QUEUED`     | Executions run one by one in the order they started                         | V2     |
| `PARALLEL`   | Executions run at the same time, independent of each other                  | V2     |

In `SUPERSEDED` and `QUEUED` modes a stage processes one execution at a time. Stopping an execution has two options: stop and wait (in-progress actions finish) or stop and abandon.

### Stage rollback, retry, and conditions

- **Retry.** `RetryStageExecution` retries the failed actions (`FAILED_ACTIONS`) or the whole stage (`ALL_ACTIONS`) without a new execution.
- **Rollback (V2).** A stage rolls back to a previous successful execution of that stage. You start it manually (`aws codepipeline rollback-stage`) or configure it on failure. A rollback is a new execution that reuses the source revisions and variables of the target execution. You cannot roll back a source stage, and rollback is not available in `PARALLEL` mode.
- **Conditions (V2).** Entry conditions (result `FAIL` or `SKIP`), on failure conditions (result `ROLLBACK`), and on success conditions (result `ROLLBACK` or `FAIL`). The `onFailure` block also takes `RETRY` for automatic stage retry, but automatic retry cannot be combined with on failure conditions. Rules include `CloudWatchAlarm`, `LambdaInvoke`, `VariableCheck`, and `DeploymentWindow` (a cron window for deployments). An entry condition with `SKIP` supports only the `LambdaInvoke` and `VariableCheck` rules.

```json
{
  "name": "Production",
  "onFailure": { "result": "ROLLBACK" },
  "actions": []
}
```

### Cross-region and cross-account actions

- **Cross-region.** Set `region` on the action. The pipeline needs one artifact bucket in each Region where an action runs (`artifactStores` map). CodePipeline copies the artifacts to the other Region. Source actions, third-party actions, and custom actions cannot be cross-region.
- **Cross-account.** Set `roleArn` on the action to a role in the target account. The artifact bucket must use a customer managed KMS key, because the AWS managed key cannot be shared. The bucket policy and the key policy must grant access to the target account, and the pipeline service role must be allowed to call `sts:AssumeRole` on the target role.

## Integrations and patterns

- **CodeBuild.** Build and test provider. The source artifact is the build input, and the buildspec `artifacts` section defines the output. See [CodeBuild](codebuild.md).
- **CodeDeploy.** The `CodeDeploy` action deploys the build artifact to EC2 and on-premises instances. For Lambda, a CloudFormation deploy action with an AWS SAM `DeploymentPreference` makes CodeDeploy shift the traffic. See [CodeDeploy](codedeploy.md).
- **Amazon ECS.** The standard ECS deploy action needs an `imagedefinitions.json` file with the container name and image URI. The `CodeDeployToECS` action (blue/green) needs `appspec.yaml` and `taskdef.json`, plus `imageDetail.json` from an ECR source to fill the image placeholder. See [ECS and Fargate](../containers/ecs-fargate.md).
- **CloudFormation.** Action modes are `CREATE_UPDATE`, `DELETE_ONLY`, `REPLACE_ON_FAILURE`, `CHANGE_SET_REPLACE`, and `CHANGE_SET_EXECUTE`. A common pattern is: create a change set, manual approval, execute the change set. `ParameterOverrides` and a template configuration file supply per-environment parameters. See [CloudFormation](cloudformation.md) and [SAM](sam.md).
- **Lambda invoke.** The function must report the result with `PutJobSuccessResult` or `PutJobFailureResult`.
- **Multiple environments.** One pipeline with stages for dev, staging, and production, separated by tests and a manual approval. The same artifact moves through all stages.
- **EventBridge.** CodePipeline emits events with source `aws.codepipeline` and three detail types: `CodePipeline Pipeline Execution State Change`, `CodePipeline Stage Execution State Change`, and `CodePipeline Action Execution State Change`. States include `STARTED`, `SUCCEEDED`, `FAILED`, `CANCELED`, `STOPPED`, and `SUPERSEDED`. Route them to SNS or Lambda for alerts. Notification rules in the console do the same with less setup. See [EventBridge](../integration/eventbridge.md).

```json
{
  "source": ["aws.codepipeline"],
  "detail-type": ["CodePipeline Pipeline Execution State Change"],
  "detail": { "pipeline": ["orders-pipeline"], "state": ["FAILED"] }
}
```

## Security

- The pipeline service role trusts `codepipeline.amazonaws.com`. It needs access to the artifact bucket and permission to call each action provider, for example `codebuild:StartBuild`, `codedeploy:CreateDeployment`, `cloudformation:CreateStack`, and `iam:PassRole` for the roles it hands to CloudFormation or ECS.
- Each action provider uses its own role too. The CodeBuild service role needs read and write access to the artifact bucket.
- Limit approvals with an IAM policy on `codepipeline:PutApprovalResult` scoped to the pipeline, stage, and action ARN.
- Encrypt artifacts with a customer managed KMS key when other accounts need them.
- Keep secrets out of pipeline variables and action configuration. Resolve them in CodeBuild from Secrets Manager or Parameter Store.

## Monitoring and troubleshooting

`aws codepipeline get-pipeline-state --name my-pipeline` shows the status of each stage and action and the error message of a failed action. The console links a failed action to the provider details, such as the CodeBuild log or the CodeDeploy deployment. `list-pipeline-executions` and `list-action-executions` show history. AWS CloudTrail records API calls.

| Symptom                                                                                      | Cause                                                                                                   | Fix                                                                                                                                  |
| -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Pipeline does not start on a commit                                                          | EventBridge rule missing or pointing at another branch, polling disabled, or connection still `PENDING` | Create or correct the rule, or complete the connection                                                                               |
| Source action fails with insufficient permissions                                            | Pipeline role cannot read the repository, bucket, or connection                                         | Add the missing permission to the service role                                                                                       |
| S3 source action fails                                                                       | Source bucket has no versioning                                                                         | Enable versioning                                                                                                                    |
| `InternalError` with code `JobFailed`                                                        | Artifact bucket is in another Region than the pipeline                                                  | Use a bucket in the pipeline Region                                                                                                  |
| Cross-account action gets access denied on the artifact                                      | Default AWS managed key, or bucket and key policies do not include the other account                    | Use a customer managed KMS key and update both policies                                                                              |
| CodeBuild action cannot run Git commands on the source                                       | Source artifact is a ZIP without Git metadata                                                           | Set the output artifact format to full clone (`CODEBUILD_CLONE_REF`) and grant `codeconnections:UseConnection` to the CodeBuild role |
| `CodeDeployToECS` returns `Exception while trying to read the task definition artifact file` | Task definition file is missing, or the input artifact ZIP is larger than 3 MB                          | Include the file and keep the artifact under 3 MB                                                                                    |
| Execution stays at an approval then fails                                                    | No one responded before the timeout                                                                     | Approve in time or change the timeout                                                                                                |
| Newer commit skipped an older execution                                                      | `SUPERSEDED` mode                                                                                       | Use `QUEUED` mode on a V2 pipeline                                                                                                   |

## DVA-C03 notes

CodePipeline stays in scope. DVA-C03 skill 3.3.5 names two examples: invoking pipelines from linked code repositories (connections and triggers) and progression through multiple environments. V2 pipelines, trigger filters, execution modes, stage rollback, and stage conditions were released from late 2023 onward and are missing from most DVA-C02 study material. AWS CodeStar Connections is now AWS CodeConnections.

## Facts and numbers

| Item                                                 | Value                                | Notes                                                              |
| ---------------------------------------------------- | ------------------------------------ | ------------------------------------------------------------------ |
| Stages per pipeline                                  | 2 to 50                              | Hard limit                                                         |
| Actions per stage                                    | 1 to 50                              | Hard limit                                                         |
| Actions per pipeline                                 | 1,000                                | Maximum                                                            |
| Pipelines per Region per account                     | 1,000                                | Includes polling and event-based pipelines                         |
| Manual approval timeout                              | 7 days default                       | Configurable per action from 5 minutes to 86,400 minutes (60 days) |
| CodeBuild build action timeout                       | 36 hours                             | Test action: 8 hours                                               |
| Lambda invoke action timeout                         | 24 hours                             | Fails if the function sends no status for 20 minutes               |
| CloudFormation deploy action timeout                 | 3 days                               | Configurable                                                       |
| CodeDeploy deploy action timeout                     | 5 days                               | Configurable                                                       |
| Source artifact size                                 | 7 GB (S3), 1 GB (CodeCommit, GitHub) | 512 MB when deploying to Elastic Beanstalk                         |
| CloudFormation action input artifact size            | 256 MB                               | Hard limit                                                         |
| Pipeline-level variables                             | 50                                   | V2 only                                                            |
| Triggers per pipeline                                | 50                                   | V2 only                                                            |
| Concurrent executions in `QUEUED` or `PARALLEL` mode | 50                                   | Per pipeline                                                       |
| Execution history retention                          | 12 months                            | Hard limit                                                         |

## Exam traps and tips

- **Start a pipeline on a commit to a GitHub repository.** Use a connection (AWS CodeConnections) as the source. Polling and personal access tokens are distractors.
- **Start a pipeline only for a Git tag or only for changes in one folder.** V2 pipeline with trigger filters on tags or file paths.
- **Require a human decision before production.** Add a manual approval action before the deploy stage, with an SNS topic for notification.
- **Notify a team when a pipeline fails.** EventBridge rule on `CodePipeline Pipeline Execution State Change` with state `FAILED`, target SNS.
- **Deploy to another account.** Customer managed KMS key on the artifact bucket, bucket policy for the other account, and a cross-account role in `roleArn`.
- **Deploy to another Region.** Add an artifact bucket for that Region and set the action `region`. CodePipeline copies the artifact.
- **Every commit must be deployed in order, none skipped.** `QUEUED` execution mode. The default `SUPERSEDED` mode lets a newer execution overtake.
- **A failed production stage must return to the last good version automatically.** Configure automatic stage rollback on a V2 pipeline, or automatic rollback in CodeDeploy for the deployment itself.
- **Review infrastructure changes before they apply.** CloudFormation `CHANGE_SET_REPLACE`, manual approval, then `CHANGE_SET_EXECUTE`.
- **Stop changes from reaching production during an incident.** Disable the transition into the production stage.

## Compared with

| Service                                            | Role                                                          |
| -------------------------------------------------- | ------------------------------------------------------------- |
| CodePipeline                                       | Orchestrates the release workflow and passes artifacts        |
| [CodeBuild](codebuild.md)                          | Runs build and test commands                                  |
| [CodeDeploy](codedeploy.md)                        | Deploys revisions and shifts traffic                          |
| [Step Functions](../integration/step-functions.md) | General workflow orchestration, not release specific          |
| [Amplify](amplify.md) Hosting                      | Built-in CI/CD for web front ends, one branch per environment |

## References

- [What type of pipeline is right for me?](https://docs.aws.amazon.com/codepipeline/latest/userguide/pipeline-types-planning.html)
- [Source actions and change detection methods](https://docs.aws.amazon.com/codepipeline/latest/userguide/change-detection-methods.html)
- [Add third-party source providers to pipelines using AWS CodeConnections](https://docs.aws.amazon.com/codepipeline/latest/userguide/pipelines-connections.html)
- [Add trigger with code push or pull request event types](https://docs.aws.amazon.com/codepipeline/latest/userguide/pipelines-filter.html)
- [Variables reference](https://docs.aws.amazon.com/codepipeline/latest/userguide/reference-variables.html)
- [Manage approval actions in pipelines](https://docs.aws.amazon.com/codepipeline/latest/userguide/approvals.html)
- [How pipeline executions work](https://docs.aws.amazon.com/codepipeline/latest/userguide/concepts-how-it-works.html)
- [Configuring stage rollback](https://docs.aws.amazon.com/codepipeline/latest/userguide/stage-rollback.html)
- [Configure conditions for a stage](https://docs.aws.amazon.com/codepipeline/latest/userguide/stage-conditions.html)
- [Add a cross-region action in CodePipeline](https://docs.aws.amazon.com/codepipeline/latest/userguide/actions-create-cross-region.html)
- [Create a pipeline that uses resources from another AWS account](https://docs.aws.amazon.com/codepipeline/latest/userguide/pipelines-create-cross-account.html)
- [Monitoring CodePipeline events](https://docs.aws.amazon.com/codepipeline/latest/userguide/detect-state-changes-cloudwatch-events.html)
- [Quotas in AWS CodePipeline](https://docs.aws.amazon.com/codepipeline/latest/userguide/limits.html)
- [Troubleshooting CodePipeline](https://docs.aws.amazon.com/codepipeline/latest/userguide/troubleshooting.html)
