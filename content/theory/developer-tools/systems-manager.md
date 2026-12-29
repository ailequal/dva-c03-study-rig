---
title: AWS Systems Manager
category: developer-tools
subjects: [AWS Systems Manager]
outline: ["3.1.4"]
priority: low
last_verified: 2026-12-24
---

# AWS Systems Manager

AWS Systems Manager is a set of tools to operate Amazon EC2 instances and other servers: configuration storage, shell access, remote commands, automation, and patching. For a developer, the exam cares about Parameter Store, shell access without SSH through Session Manager, and Run Command. Most questions hinge on the SSM Agent and the instance role.

## Core concepts

- **Managed node.** An EC2 instance, on-premises server, or virtual machine that Systems Manager can manage. It needs the SSM Agent, IAM permissions, and network access to the Systems Manager endpoints.
- **SSM Agent.** Software on the node that receives requests from Systems Manager and runs them. It is preinstalled on Amazon Linux 2, Amazon Linux 2023, Ubuntu Server, Windows Server, and the ECS-optimized and EKS-optimized Amazon Linux AMIs.
- **SSM document.** A JSON or YAML definition of the actions to run. Command documents are used by Run Command, and runbooks are used by Automation.
- **Tool.** The current name for what older material calls a Systems Manager capability.

## Features and configuration

### Managed instance permissions

A node has no Systems Manager permissions by default. There are two ways to grant them.

- **Instance profile.** Attach an IAM role with the AWS managed policy `AmazonSSMManagedInstanceCore` to the instance.
- **Default Host Management Configuration.** An account and Region setting that lets Systems Manager manage all EC2 instances without an instance profile. AWS recommends it when the use case allows. It uses the role `AWSSystemsManagerDefaultEC2InstanceManagementRole`, and it needs IMDSv2 and SSM Agent version 3.2.582.0 or later.

The node needs outbound HTTPS (port 443) to the `ssm`, `ssmmessages`, and `ec2messages` endpoints, through the internet, a NAT gateway, or interface VPC endpoints.

### Parameter Store

Parameter Store holds configuration values and `SecureString` secrets in a hierarchy, for example `/orders/prod/db-host`. It is covered in [Secrets Manager and Parameter Store](../security/secrets-manager-parameter-store.md).

### Session Manager

Session Manager opens an interactive shell on a managed node from the console or the AWS CLI.

- No inbound ports, no bastion host, and no SSH keys. The agent makes an outbound connection.
- Access is controlled with IAM (`ssm:StartSession` on the instance ARN), and works for instances with no public IP address.
- AWS CloudTrail records who started a session. Session output can go to Amazon S3 or CloudWatch Logs, optionally encrypted with AWS KMS.
- Port forwarding reaches a private database or web port from a workstation. Logging is not available for port forwarding and SSH sessions.
- The AWS CLI needs the Session Manager plugin.

```bash
aws ssm start-session --target i-0123456789abcdef0

# Forward local port 8080 to port 80 on the instance
aws ssm start-session --target i-0123456789abcdef0 \
  --document-name AWS-StartPortForwardingSession \
  --parameters '{"portNumber":["80"],"localPortNumber":["8080"]}'
```

### Run Command

Run Command runs a command document on one node or on many, without a login. Targets are instance IDs, tags, or resource groups. Rate controls limit how many nodes run at once (`--max-concurrency`) and when to stop (`--max-errors`). Output goes to the console, to S3, or to CloudWatch Logs.

```bash
aws ssm send-command \
  --document-name "AWS-RunShellScript" \
  --targets "Key=tag:Environment,Values=dev" \
  --parameters 'commands=["systemctl restart orders"]' \
  --max-concurrency "50%" --max-errors "1"
```

### Other tools

- **Automation.** Runs multi-step runbooks against AWS resources, for example to restart instances or build an AMI.
- **Patch Manager.** Scans and patches managed nodes against a patch baseline.
- **AWS AppConfig.** Deploys application configuration and feature flags. See [AppConfig](appconfig.md).

## Integrations and patterns

- **Amazon ECS.** ECS Exec (`aws ecs execute-command`) uses Session Manager to open a shell in a running container. See [ECS and Fargate](../containers/ecs-fargate.md).
- **CodeDeploy.** Systems Manager can install and update the CodeDeploy agent on EC2 instances. See [CodeDeploy](codedeploy.md).
- **EventBridge.** A rule can start Run Command or an Automation runbook as a target.
- **Private subnets.** Interface VPC endpoints for `ssm`, `ssmmessages`, and `ec2messages` remove the need for a NAT gateway. See [VPC and PrivateLink](../networking/vpc-privatelink.md).

## Security

Session Manager and Run Command replace SSH keys with IAM policies, so access is tied to an identity and logged in CloudTrail. Restrict `ssm:StartSession` and `ssm:SendCommand` by instance ARN or tag, and restrict which documents a principal can run. The instance role needs only `AmazonSSMManagedInstanceCore` for the agent, plus S3 or CloudWatch Logs permissions when output is stored there.

## Monitoring and troubleshooting

- **Instance does not appear as a managed node.** The SSM Agent is not running, the instance has no role with `AmazonSSMManagedInstanceCore`, or the subnet has no route to the Systems Manager endpoints.
- **Session fails with `TargetNotConnected`.** The agent is not connected. Check the same three causes.
- **`aws ssm start-session` fails on a workstation.** The Session Manager plugin is not installed.
- **Run Command status `Failed` or `TimedOut`.** Read the command output for each node with `aws ssm get-command-invocation`.

## DVA-C03 notes

No change in scope. Systems Manager is in both in-scope lists, and DVA-C03 names Systems Manager Parameter Store in skill 3.1.4. The documentation now calls the capabilities "tools". Default Host Management Configuration is newer than most DVA-C02 material and removes the need for an instance profile.

## Facts and numbers

| Item                                     | Value              | Notes                                |
| ---------------------------------------- | ------------------ | ------------------------------------ |
| Session Manager idle timeout             | 20 minutes default | Configurable from 1 to 60 minutes    |
| Session Manager maximum session duration | None by default    | Configurable from 1 to 1,440 minutes |
| Port for agent communication             | 443 outbound       | No inbound port needed               |

## Exam traps and tips

- **Shell access to an instance in a private subnet with no SSH port open.** Session Manager. A bastion host and key pairs are the distractors.
- **Audit who connected to an instance and what they typed.** Session Manager with CloudTrail and session logging to S3 or CloudWatch Logs.
- **Run a script on 200 instances selected by tag.** Run Command with `AWS-RunShellScript`. SSH loops and user data are the distractors.
- **Instance has the agent but is not managed.** Attach an instance profile with `AmazonSSMManagedInstanceCore`.
- **Store environment-specific configuration values.** Parameter Store. Use AppConfig when the question adds validation, gradual rollout, or feature flags.

## References

- [Configure instance permissions required for Systems Manager](https://docs.aws.amazon.com/systems-manager/latest/userguide/setup-instance-permissions.html)
- [Find AMIs with the SSM Agent preinstalled](https://docs.aws.amazon.com/systems-manager/latest/userguide/ami-preinstalled-agent.html)
- [AWS Systems Manager Session Manager](https://docs.aws.amazon.com/systems-manager/latest/userguide/session-manager.html)
- [Session Manager prerequisites](https://docs.aws.amazon.com/systems-manager/latest/userguide/session-manager-prerequisites.html)
- [Specify an idle session timeout value](https://docs.aws.amazon.com/systems-manager/latest/userguide/session-preferences-timeout.html)
- [AWS Systems Manager Run Command](https://docs.aws.amazon.com/systems-manager/latest/userguide/run-command.html)
