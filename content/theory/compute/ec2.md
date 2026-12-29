---
title: Amazon EC2 for developers
category: compute
subjects: [Amazon EC2]
outline: ["2.1.3", "2.1.5", "2.1.6", "2.1.7", "2.2.5", "4.3.1"]
priority: medium
last_verified: 2026-12-24
---

# Amazon EC2 for developers

Amazon EC2 provides virtual servers. The developer exam does not test instance sizing or fleet design. It tests how code on an instance gets credentials (instance profile and the instance metadata service), how an instance is bootstrapped (user data, AMIs), and how network access is controlled (security groups).

## Core concepts

- **Instance.** A virtual machine launched from an AMI, with an instance type, a subnet, security groups, and optional IAM role.
- **AMI (Amazon Machine Image).** The template for the root volume, plus launch permissions and block device mappings. AMIs are Regional.
- **Instance metadata service (IMDS).** A link-local HTTP endpoint, reachable only from the instance, that returns data about the instance and temporary credentials for its role.
- **User data.** A script or cloud-init directive passed at launch and run during the first boot.
- **Instance profile.** The container that attaches one IAM role to an instance.
- **Security group.** A stateful virtual firewall attached to the instance's network interface.
- **Launch template.** A versioned set of launch parameters used by Auto Scaling groups and by `RunInstances`.

## Features and configuration

### Instance metadata service

- IPv4 endpoint: `http://169.254.169.254/latest/meta-data/`. IPv6 endpoint: `http://[fd00:ec2::254]/latest/meta-data/` (Nitro instances in IPv6-enabled subnets). The IPv6 endpoint is off until you enable it (`HttpProtocolIpv6=enabled`).
- Other paths: `/latest/user-data`, `/latest/dynamic/instance-identity/document`, `/latest/api/token`.
- Useful metadata keys: `instance-id`, `ami-id`, `instance-type`, `local-ipv4`, `public-ipv4`, `placement/availability-zone`, `iam/security-credentials/<role-name>`, `spot/instance-action`.
- Requests to IMDS are free. They are subject to a shared limit of 1,024 packets per second for link-local services.
- Metadata and user data are not encrypted and not protected by authentication beyond the IMDSv2 token. Never store secrets in user data.

| Property        | IMDSv1                                   | IMDSv2                                                                                          |
| --------------- | ---------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Style           | Request and response                     | Session-oriented                                                                                |
| Token           | None                                     | Required: `PUT /latest/api/token` first                                                         |
| Token lifetime  | Not applicable                           | 1 second to 21,600 seconds (6 hours), set by `X-aws-ec2-metadata-token-ttl-seconds`             |
| Request header  | None                                     | `X-aws-ec2-metadata-token: <token>`                                                             |
| SSRF protection | Weak: a simple `GET` returns credentials | Strong: needs a `PUT`, rejects requests with `X-Forwarded-For`, default response hop limit of 1 |
| Setting         | `HttpTokens=optional`                    | `HttpTokens=required`                                                                           |

```bash
TOKEN=$(curl -s -X PUT "http://169.254.169.254/latest/api/token" \
  -H "X-aws-ec2-metadata-token-ttl-seconds: 21600")
curl -s -H "X-aws-ec2-metadata-token: $TOKEN" \
  http://169.254.169.254/latest/meta-data/iam/security-credentials/my-role
```

Instance metadata options:

- `HttpTokens`: `optional` (IMDSv1 and IMDSv2) or `required` (IMDSv2 only).
- `HttpEndpoint`: `enabled` or `disabled`. Disabling turns IMDS off for the instance.
- `HttpPutResponseHopLimit`: 1 by default. Set 2 when containers on the instance must reach IMDS through an extra network hop. When no preference is set, an AMI with `ImdsSupport: v2.0` (for example Amazon Linux 2023) launches with IMDSv2 required and a hop limit of 2.
- Change a running instance with `aws ec2 modify-instance-metadata-options --instance-id i-0abc --http-tokens required --http-endpoint enabled`.
- Set an account-level default per Region with `aws ec2 modify-instance-metadata-defaults --http-tokens required`. It applies to new instances only.
- Enforce IMDSv2 per Region with `--http-tokens-enforced enabled` on the same command. A launch with IMDSv1 enabled then fails with `UnsupportedOperation`.
- Enforce with IAM: condition key `ec2:MetadataHttpTokens` on `ec2:RunInstances`, and `ec2:RoleDelivery` to reject credentials obtained through IMDSv1.
- The CloudWatch metric `MetadataNoToken` counts IMDSv1 calls. Use it before you require IMDSv2.

### User data

- Runs as `root` during the first boot only, by default. Shell scripts must start with `#!`. cloud-init directives start with `#cloud-config`.
- Limit: 16 KB before base64 encoding. The API expects base64. The console and CLI (`--user-data file://script.sh`) encode it for you.
- Read it from the instance at `http://169.254.169.254/latest/user-data`.
- To change user data, stop the instance first. The new script does not run again unless you configure cloud-init to do so.
- Output goes to `/var/log/cloud-init-output.log` on Amazon Linux.

```bash
#!/bin/bash
dnf install -y amazon-cloudwatch-agent
aws s3 cp s3://amzn-s3-demo-bucket/app.jar /opt/app/app.jar
systemctl enable --now myapp
```

### IAM roles and instance profiles

- An instance profile holds exactly one role. One role can be in several instance profiles.
- The IAM console creates an instance profile with the same name as the role. With the CLI or SDK you create it separately: `aws iam create-instance-profile`, `aws iam add-role-to-instance-profile`, then `aws ec2 associate-iam-instance-profile`.
- The role's trust policy must allow `ec2.amazonaws.com` to call `sts:AssumeRole`.
- The principal that launches the instance or attaches the profile needs `iam:PassRole` on the role.
- EC2 delivers temporary credentials (`AccessKeyId`, `SecretAccessKey`, `Token`, `Expiration`) at `iam/security-credentials/<role-name>`. EC2 rotates them automatically and publishes new credentials at least 5 minutes before the old ones expire.
- You can attach or replace a role on a running instance. Permission changes to the role's policies take effect without a restart.

### How SDK credentials resolve on EC2

AWS SDKs and the AWS CLI search a default credential provider chain and stop at the first provider that returns credentials. The exact order varies slightly by SDK. The common order is:

1. Credentials set in code or passed as command-line options.
2. Environment variables: `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_SESSION_TOKEN`.
3. Web identity token (`AWS_WEB_IDENTITY_TOKEN_FILE` and `AWS_ROLE_ARN`), used by EKS IRSA.
4. Shared credentials and config files (`~/.aws/credentials`, `~/.aws/config`), including IAM Identity Center and `role_arn` profiles.
5. Container credentials (`AWS_CONTAINER_CREDENTIALS_RELATIVE_URI` or `AWS_CONTAINER_CREDENTIALS_FULL_URI`), used by ECS tasks and EKS Pod Identity.
6. Instance profile credentials from IMDS.

Consequences:

- On EC2, write no credential code. The SDK finds the role credentials and refreshes them before they expire.
- Access keys left in environment variables or in `~/.aws/credentials` take precedence over the instance role. This explains "wrong permissions" symptoms on an instance.
- The Region is not part of the role. Set `AWS_REGION`, the config file, or read it from metadata.
- A container on an EC2 instance can reach the instance role through IMDS unless the hop limit or the network configuration blocks it. Prefer ECS task roles. See [ECS and Fargate](../containers/ecs-fargate.md).

See [AWS CLI and SDK](../developer-tools/cli-sdk.md), [IAM](../security/iam.md), and [STS](../security/sts.md).

### Security groups

- Stateful: return traffic for an allowed connection is always allowed.
- Allow rules only. There are no deny rules. All rules are evaluated together.
- Default for a new group: no inbound traffic, all outbound traffic.
- A rule's source can be a CIDR block, a prefix list, or another security group. Referencing a security group allows traffic from every resource that uses it, which is the standard way to let an application tier reach a database tier.
- Attached to network interfaces. Changes apply immediately.
- Network ACLs are the stateless, subnet-level counterpart with allow and deny rules. See [VPC and PrivateLink](../networking/vpc-privatelink.md).

### AMIs

- AMIs are Regional. Copy one to another Region with `aws ec2 copy-image`. The copy gets a new AMI ID.
- Create an AMI from an instance with `aws ec2 create-image`. EBS-backed AMIs are stored as EBS snapshots.
- Share an AMI by adding account IDs to its launch permissions. An AMI encrypted with a customer managed KMS key also requires sharing the key. An AMI encrypted with the AWS managed key cannot be shared.
- A "golden AMI" with software pre-installed starts faster than installing everything in user data. A common mix is a golden AMI for slow, static dependencies and user data for environment-specific configuration.
- CloudFormation templates map Regions to AMI IDs with `Mappings`, or read the latest ID from a public Systems Manager parameter.

### Purchasing options

| Option                | Commitment                                      | Typical use                                                                 |
| --------------------- | ----------------------------------------------- | --------------------------------------------------------------------------- |
| On-Demand             | None, billed per second                         | Short or unpredictable workloads                                            |
| Savings Plans         | USD per hour for 1 or 3 years                   | Steady usage with flexibility across instance families, Fargate, and Lambda |
| Reserved Instances    | Instance configuration for 1 or 3 years         | Steady usage of a known instance type                                       |
| Spot Instances        | None, can be interrupted with a 2-minute notice | Fault-tolerant, stateless, or batch work                                    |
| Dedicated Hosts       | Physical server                                 | Per-socket or per-core licenses, compliance                                 |
| Dedicated Instances   | Single-tenant hardware                          | Isolation without host-level control                                        |
| Capacity Reservations | Capacity in one Availability Zone               | Guaranteed capacity, no price discount on its own                           |

### Key pairs and remote access

- `aws ec2 create-key-pair --key-name dev --key-type ed25519 --query KeyMaterial --output text > dev.pem` creates a key pair. AWS keeps only the public key. Import your own public key with `import-key-pair`.
- Restrict the private key file with `chmod 400` before using it with `ssh`.
- EC2 Instance Connect pushes a one-time public key for 60 seconds. Session Manager (AWS Systems Manager) gives shell access with no inbound port and no SSH key. See [Systems Manager](../developer-tools/systems-manager.md).

### Auto Scaling pointer

An Auto Scaling group launches instances from a launch template and keeps the count between a minimum and a maximum. Launch configurations are legacy: accounts created after October 1, 2024 cannot create them. Scaling policies, health checks, and load balancer integration are covered in [ELB and Auto Scaling](../networking/elb-auto-scaling.md).

## Integrations and patterns

- **Load balancing and scaling.** Instances register in target groups. An Auto Scaling group replaces unhealthy instances.
- **Storage.** EBS volumes persist independently of the instance. Instance store volumes are lost on stop or termination. See [EBS and EFS](../storage/ebs-efs.md).
- **Deployment.** CodeDeploy installs revisions on instances through the CodeDeploy agent, which needs the instance role to read the revision from S3. See [CodeDeploy](../developer-tools/codedeploy.md).
- **Managed platforms on EC2.** [Elastic Beanstalk](elastic-beanstalk.md) and ECS on EC2 both run your code on instances that use an instance profile.
- **Monitoring.** Default metrics exclude memory and disk usage. Install the CloudWatch agent for those and for log files. See [CloudWatch](../observability/cloudwatch.md).

## Security

- Use an IAM role through an instance profile. Never store long-term access keys on an instance or bake them into an AMI.
- Require IMDSv2 (`HttpTokens=required`) and keep the hop limit at 1 unless containers need 2.
- Scope the instance role to least privilege. Every process on the instance can use it.
- Use security group references instead of IP ranges between tiers.
- Fetch secrets at run time from Secrets Manager or Parameter Store with the instance role. See [Secrets Manager and Parameter Store](../security/secrets-manager-parameter-store.md).
- EBS encryption uses KMS keys and is transparent to the application. See [KMS](../security/kms.md).

## Monitoring and troubleshooting

| Symptom                                                           | Cause                                                               | Fix                                                               |
| ----------------------------------------------------------------- | ------------------------------------------------------------------- | ----------------------------------------------------------------- |
| `Unable to locate credentials` from the CLI or SDK on an instance | No instance profile attached, or IMDS disabled                      | Attach a role, enable the metadata endpoint                       |
| `401 Unauthorized` from IMDS                                      | IMDSv2 is required and the request has no valid token               | Send the `PUT` first and pass the token header, or update the SDK |
| `403 Forbidden` from IMDS                                         | Metadata endpoint is disabled                                       | Set `HttpEndpoint=enabled`                                        |
| Credentials work on the host but time out inside a container      | Hop limit of 1                                                      | Set `HttpPutResponseHopLimit` to 2, or use task roles             |
| `AccessDenied` although the instance role allows the action       | Environment variables or a credentials file override the role       | Remove the static keys, run `aws sts get-caller-identity`         |
| `UnauthorizedOperation` with `iam:PassRole` when launching        | Caller cannot pass the role                                         | Grant `iam:PassRole` on the role                                  |
| Connection times out                                              | Security group, network ACL, or route blocks the traffic            | Open the port in the security group, check the route table        |
| Connection refused                                                | Traffic reaches the instance but nothing listens on the port        | Start the application or fix the port                             |
| User data did not run                                             | Missing `#!` line, script error, or the instance was only restarted | Check `/var/log/cloud-init-output.log`                            |
| `InstanceLimitExceeded`                                           | Running instance quota reached in the Region (counted in vCPUs)     | Request a quota increase                                          |
| `InsufficientInstanceCapacity`                                    | No capacity for that type in the Availability Zone                  | Retry, change the type or zone                                    |

## DVA-C03 notes

No change in scope. EC2 stays in the in-scope list for both versions and is tested through security and credential skills (Task 2.1) and through concurrency (skill 4.3.1 names Amazon EC2 Auto Scaling as an example). IMDSv2 is now the launch default for current Amazon Linux AMIs, so material that shows a plain `curl` to `169.254.169.254` without a token describes IMDSv1.

## Facts and numbers

| Item                          | Value                                            | Notes                                                     |
| ----------------------------- | ------------------------------------------------ | --------------------------------------------------------- |
| IMDS IPv4 address             | `169.254.169.254`                                | Link-local, reachable only from the instance              |
| IMDS IPv6 address             | `fd00:ec2::254`                                  | Nitro instances in IPv6 subnets. Off by default           |
| IMDSv2 token TTL              | 1 second to 21,600 seconds                       | Maximum 6 hours                                           |
| IMDSv2 PUT response hop limit | 1 default, 2 for AMIs with `ImdsSupport: v2.0`   | Range 1 to 64                                             |
| User data size                | 16 KB                                            | Before base64 encoding                                    |
| Roles per instance profile    | 1                                                | Hard limit                                                |
| Role credential refresh       | New credentials at least 5 minutes before expiry | Automatic                                                 |
| Spot interruption notice      | 2 minutes                                        | Metadata key `spot/instance-action` and EventBridge event |
| On-Demand billing granularity | 1 second                                         | 60-second minimum                                         |

## Exam traps and tips

- **An application on EC2 needs to call S3 or DynamoDB.** Attach an IAM role through an instance profile. Options that store access keys in code, in user data, in an AMI, or in environment variables are wrong.
- **Code must discover its own instance ID, Region, or private IP.** Query instance metadata at `169.254.169.254`. User data is the script you passed in, not information about the instance.
- **A requirement to protect role credentials from server-side request forgery.** Require IMDSv2. IMDSv1 answers a plain `GET`.
- **An older SDK or script breaks after enforcing IMDSv2.** It sends no token. Update the SDK or add the `PUT` token request.
- **Software must be installed automatically at launch.** User data script. It runs once, as root, at first boot.
- **The same code works on a laptop and fails on EC2 with a different identity.** Check the credential chain order: environment variables and shared files come before the instance profile.
- **Allow the web tier to reach the database tier without managing IP addresses.** Reference the web tier security group as the source in the database security group.
- **A user can launch instances but fails when selecting a role.** Missing `iam:PassRole`.
- **An AMI is not found in another Region.** AMIs are Regional. Copy the AMI and use the new ID.
- **A batch job tolerates interruption and must be cheap.** Spot Instances, with handling for the 2-minute notice.

## Compared with

| Topic      | Instance metadata                             | User data                          |
| ---------- | --------------------------------------------- | ---------------------------------- |
| Content    | Facts about the instance and role credentials | Script or configuration you supply |
| Path       | `/latest/meta-data/`                          | `/latest/user-data`                |
| Written by | AWS                                           | You                                |

| Credential source        | Scope                          | Used by                                  |
| ------------------------ | ------------------------------ | ---------------------------------------- |
| Instance profile         | Every process on the instance  | Applications on EC2, ECS container agent |
| ECS task role            | One task                       | Containers in an ECS task                |
| Lambda execution role    | One function                   | Lambda                                   |
| IRSA or EKS Pod Identity | One Kubernetes service account | Pods on EKS                              |

## References

- [Use the Instance Metadata Service to access instance metadata](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/configuring-instance-metadata-service.html)
- [Configure instance metadata options for new instances](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/configuring-IMDS-new-instances.html)
- [Access instance metadata for an EC2 instance](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/instancedata-data-retrieval.html)
- [Run commands when you launch an EC2 instance with user data input](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/user-data.html)
- [IAM roles for Amazon EC2](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/iam-roles-for-amazon-ec2.html)
- [Retrieve security credentials from instance metadata](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/instance-metadata-security-credentials.html)
- [Amazon EC2 billing and purchasing options](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/instance-purchasing-options.html)
- [Migrating your Elastic Beanstalk environment to launch templates (launch configuration end of support date)](https://docs.aws.amazon.com/elasticbeanstalk/latest/dg/environments-cfg-autoscaling-launch-templates.html)
