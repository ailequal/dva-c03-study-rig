---
title: Amazon ECR
category: containers
subjects: [Amazon ECR]
outline: ["3.1.1", "3.1.2", "3.2.4", "3.3.2"]
priority: medium
last_verified: 2026-12-24
---

# Amazon ECR

Amazon Elastic Container Registry (Amazon ECR) is a managed registry for container images and OCI artifacts. Exam questions cover the login and push flow, the permissions needed to pull an image from ECS, EKS, or Lambda, lifecycle policies that clean up old images, tag immutability, image scanning, and replication.

## Core concepts

- **Registry.** One private registry per account and Region, at `<account-id>.dkr.ecr.<region>.amazonaws.com`.
- **Repository.** Holds the versions of one image. Its URI is `<registry>/<repository-name>`.
- **Image.** Identified by a tag (mutable unless immutability is on) and by a digest (`sha256:...`, always immutable).
- **Authorization token.** A temporary credential for the Docker client, obtained with IAM credentials.
- **Repository policy.** A resource-based policy on one repository.
- **Registry policy.** A resource-based policy on the whole registry, used for replication and pull through cache.
- **Lifecycle policy.** Rules that expire or archive images automatically.
- **Amazon ECR Public.** A separate public registry at `public.ecr.aws`, with the public gallery.

## Features and configuration

### Authentication

```bash
aws ecr get-login-password --region us-east-1 | docker login --username AWS \
  --password-stdin 123456789012.dkr.ecr.us-east-1.amazonaws.com
```

- `get-login-password` calls `ecr:GetAuthorizationToken` and prints the password. The user name is always `AWS`.
- The token is valid for 12 hours and only for the Region that issued it. It grants what the IAM principal is allowed to do.
- The old `aws ecr get-login` command exists only in AWS CLI version 1. AWS CLI version 2 has `get-login-password` only.
- The Amazon ECR credential helper (`docker-credential-ecr-login`) fetches tokens automatically, which suits CI servers.
- A newer global token, requested with `aws signin create-bearer-token`, works in all Regions of a partition and has a configurable lifetime (12 hours by default, as short as 5 minutes). It needs the `signin:CreateBearerToken` permission.
- ECR Public uses `aws ecr-public get-login-password --region us-east-1`.

### Push and pull flow

```bash
aws ecr create-repository --repository-name web \
  --image-tag-mutability IMMUTABLE \
  --image-scanning-configuration scanOnPush=true
docker build -t web:1.4.2 .
docker tag web:1.4.2 123456789012.dkr.ecr.us-east-1.amazonaws.com/web:1.4.2
docker push 123456789012.dkr.ecr.us-east-1.amazonaws.com/web:1.4.2
docker pull 123456789012.dkr.ecr.us-east-1.amazonaws.com/web:1.4.2
```

- The repository must exist before the push, unless a repository creation template with a matching prefix creates it on push.
- The image name must include the full registry URI, so `docker tag` comes before `docker push`.
- To add a tag to an image that is already in the repository, read its manifest with `aws ecr batch-get-image` and write it back with `aws ecr put-image --image-tag <new-tag>`. No Docker pull or push is needed. Use it to promote a tested image, for example with a `prod-approved` tag, without a rebuild.

| Operation | IAM actions                                                                                                   |
| --------- | ------------------------------------------------------------------------------------------------------------- |
| Log in    | `ecr:GetAuthorizationToken` (resource `*`, identity policy only)                                              |
| Pull      | `ecr:BatchCheckLayerAvailability`, `ecr:GetDownloadUrlForLayer`, `ecr:BatchGetImage`                          |
| Push      | Pull actions plus `ecr:InitiateLayerUpload`, `ecr:UploadLayerPart`, `ecr:CompleteLayerUpload`, `ecr:PutImage` |

Managed policies: `AmazonEC2ContainerRegistryPullOnly` (pull only, including pull through cache imports), `AmazonEC2ContainerRegistryReadOnly` (list, describe, and pull), `AmazonEC2ContainerRegistryPowerUser` (push and pull, but no repository deletion or policy changes), `AmazonEC2ContainerRegistryFullAccess`.

### Repository policies

- By default only the account that owns the repository has access.
- In the same account, an allow in either the identity policy or the repository policy is enough. An explicit deny in either one wins.
- For cross-account access, the repository policy must allow the other account, and the principal in that account needs an identity policy that allows the ECR actions, including `ecr:GetAuthorizationToken`.
- Set with `aws ecr set-repository-policy --repository-name web --policy-text file://policy.json`.

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "AllowPullFromOtherAccount",
      "Effect": "Allow",
      "Principal": { "AWS": "arn:aws:iam::111122223333:root" },
      "Action": [
        "ecr:BatchCheckLayerAvailability",
        "ecr:GetDownloadUrlForLayer",
        "ecr:BatchGetImage"
      ]
    }
  ]
}
```

### Lifecycle policies

A lifecycle policy is a JSON document of rules attached to a repository. Each rule selects images and applies an action.

| Parameter                           | Values                                                                                 |
| ----------------------------------- | -------------------------------------------------------------------------------------- |
| `rulePriority`                      | Unique integer. Lower numbers are applied first                                        |
| `tagStatus`                         | `tagged`, `untagged`, `any`                                                            |
| `tagPatternList` or `tagPrefixList` | Required with `tagged`. Patterns accept the `*` wildcard                               |
| `countType`                         | `imageCountMoreThan`, `sinceImagePushed`, `sinceImagePulled`, `sinceImageTransitioned` |
| `countUnit`                         | `days`, for the time-based count types                                                 |
| `countNumber`                       | The count or the number of days                                                        |
| `action.type`                       | `expire` (delete) or `transition` (move to archive storage)                            |

```json
{
  "rules": [
    {
      "rulePriority": 1,
      "description": "Expire untagged images after 14 days",
      "selection": {
        "tagStatus": "untagged",
        "countType": "sinceImagePushed",
        "countUnit": "days",
        "countNumber": 14
      },
      "action": { "type": "expire" }
    },
    {
      "rulePriority": 2,
      "description": "Keep the 30 most recent prod images",
      "selection": {
        "tagStatus": "tagged",
        "tagPatternList": ["prod*"],
        "countType": "imageCountMoreThan",
        "countNumber": 30
      },
      "action": { "type": "expire" }
    }
  ]
}
```

- All rules are evaluated together, then applied in priority order. An image is acted on by at most one rule.
- A rule with `tagStatus: any` must have the highest `rulePriority` number, so it is applied last.
- With several tags in one rule, an image must carry all of them to match.
- Images are expired or archived within 24 hours after they meet the criteria. Deletion is permanent.
- Test a policy first with the lifecycle policy preview (`aws ecr start-lifecycle-policy-preview`). Apply it with `aws ecr put-lifecycle-policy`.
- Archived images cannot be pulled (a pull fails with a 404 error) or scanned until they are restored. A restore usually completes within 20 minutes. Archived images have a minimum storage duration of 90 days.

### Image scanning

| Property     | Basic scanning                            | Enhanced scanning                                                 |
| ------------ | ----------------------------------------- | ----------------------------------------------------------------- |
| Engine       | AWS native technology with CVE data feeds | Amazon Inspector                                                  |
| Finds        | Operating system package vulnerabilities  | Operating system and programming language package vulnerabilities |
| Frequency    | Scan on push, or manual                   | Scan on push, or continuous                                       |
| Cost         | No additional charge                      | Amazon Inspector pricing                                          |
| Notification | EventBridge event when a scan completes   | Amazon Inspector findings sent to EventBridge                     |

- Configure scanning for the whole registry with `aws ecr put-registry-scanning-configuration` and repository filters. The per-repository `scanOnPush` flag still works for basic scanning.
- Start a manual basic scan with `aws ecr start-image-scan`. Read results with `aws ecr describe-image-scan-findings`.
- Basic scanning allows one scan per image per 24 hours.
- Scanning reports findings. It does not block a push or a pull. To block deployments, react to the EventBridge event in the pipeline.

### Tag immutability

- `imageTagMutability` is `MUTABLE` (default) or `IMMUTABLE`. Variants with exclusion filters (`IMMUTABLE_WITH_EXCLUSION`, `MUTABLE_WITH_EXCLUSION`) exempt tags that match a wildcard filter.
- With immutability on, pushing an existing tag fails with `ImageTagAlreadyExistsException`.
- Change it with `aws ecr put-image-tag-mutability`.
- Immutability guarantees that a tag always resolves to the same image, which makes rollbacks and audits reliable. It also means a floating tag such as `latest` cannot be updated.

### Pull through cache

- A pull through cache rule maps a repository prefix in your private registry to an upstream registry. The first pull through the ECR URI fetches the image upstream and stores it in a new private repository.
- Upstreams without authentication: Amazon ECR Public, the Kubernetes registry, Quay. Upstreams with credentials in Secrets Manager: Docker Hub, GitHub Container Registry, GitLab Container Registry, Azure Container Registry, Chainguard. Another ECR private registry can also be an upstream.
- The secret name must start with `ecr-pullthroughcache/` and be in the same account and Region as the rule.
- ECR checks the upstream for a newer image at most once every 24 hours for a given tag.
- Pull URI: `<account-id>.dkr.ecr.<region>.amazonaws.com/<prefix>/<upstream-repository>:<tag>`.
- Benefits: no Docker Hub rate limits at run time, images stay available if the upstream is down, scanning and lifecycle policies apply to cached images.
- The first pull needs a route to the internet (a NAT gateway), even when interface VPC endpoints for ECR are in place.

### Replication

- Replication is configured once per registry with `aws ecr put-replication-configuration`. Rules name destination Regions and accounts, and optional repository prefix filters.
- **Cross-Region replication** copies images to the same account in other Regions. **Cross-account replication** copies to another account's registry.
- For cross-account replication, only the destination registry needs a policy. Its registry permissions policy must allow the source account `ecr:ReplicateImage` and `ecr:CreateRepository`.
- Only images pushed or restored after replication is configured are copied. Existing images need a replication backfill.
- Deletions are not replicated by default. A rule can turn on replication of deletes, which also needs `ecr:ReplicateImageDelete` in the destination registry policy for cross-account replication.
- Repository policies and lifecycle policies are not replicated. Repository creation templates apply settings to the repositories that replication creates.
- Most images replicate in under 30 minutes.
- Use replication to place images near the compute for faster pulls and for disaster recovery. Lambda in particular needs the image in the same Region as the function.

### Encryption and signing

- Images are encrypted at rest with Amazon S3 managed keys (AES-256) by default. A repository can use AWS KMS instead, with the AWS managed key or a customer managed key. The encryption setting is chosen at repository creation and cannot be changed later.
- Transfers use HTTPS.
- ECR integrates with AWS Signer for image signing: managed signing on push, or manual signing with the Notation CLI.

## Integrations and patterns

- **Amazon ECS.** The task execution role pulls the image. See [ECS and Fargate](ecs-fargate.md).
- **Amazon EKS.** The node IAM role pulls the image, with no image pull secret needed for same-account repositories. See [Amazon EKS](eks.md).
- **AWS Lambda.** The function's image must be in a private ECR repository in the same Region. For a repository in another account, the repository policy must allow both the function's account and the `lambda.amazonaws.com` service principal (`ecr:BatchGetImage`, `ecr:GetDownloadUrlForLayer`). Lambda cannot pull images through a pull through cache rule. See [AWS Lambda](../compute/lambda.md).
- **CodeBuild and CodePipeline.** CodeBuild logs in, builds, and pushes. Its service role needs the push actions. ECR can be a CodePipeline source that starts the pipeline on a new image. See [CodeBuild](../developer-tools/codebuild.md) and [CodePipeline](../developer-tools/codepipeline.md).
- **EventBridge.** ECR emits events for image push, image delete, scan completion, and replication. See [EventBridge](../integration/eventbridge.md).
- **Private networking.** Pulling without internet access needs two interface endpoints (`com.amazonaws.<region>.ecr.api` and `com.amazonaws.<region>.ecr.dkr`) and the S3 gateway endpoint, because image layers are stored in S3. See [VPC and PrivateLink](../networking/vpc-privatelink.md).

## Security

- IAM identity policies, repository policies, and registry policies control access. `ecr:GetAuthorizationToken` cannot be scoped to a repository.
- Use tag immutability and deploy by digest for supply chain integrity.
- Turn on scanning and act on critical findings.
- Use a customer managed KMS key when you need control over key policy and rotation. See [KMS](../security/kms.md).
- CloudTrail records ECR API calls, including lifecycle policy actions.

## Monitoring and troubleshooting

| Symptom or error                                                         | Cause                                                                        | Fix                                                       |
| ------------------------------------------------------------------------ | ---------------------------------------------------------------------------- | --------------------------------------------------------- |
| `no basic auth credentials`                                              | Docker is not logged in to this registry, or the token expired               | Run `aws ecr get-login-password` and `docker login` again |
| `denied: User ... is not authorized to perform: ecr:InitiateLayerUpload` | Missing push permissions                                                     | Add the push actions to the identity or repository policy |
| `name unknown: The repository with name ... does not exist`              | Repository missing or wrong Region or account in the URI                     | Create the repository, fix the URI                        |
| `ImageTagAlreadyExistsException` (`tag invalid` in Docker)               | Tag immutability is on and the tag exists                                    | Push with a new tag                                       |
| `CannotPullContainerError` in ECS                                        | Task execution role lacks pull permissions, or no network path to ECR and S3 | Fix the role, add a NAT gateway or VPC endpoints          |
| `ImagePullBackOff` in EKS                                                | Node role lacks pull permissions, wrong image URI, or no network path        | Fix the role, the URI, or the endpoints                   |
| Cross-account pull denied                                                | Repository policy does not allow the other account                           | Add the account or role as principal                      |
| Images disappear unexpectedly                                            | A lifecycle rule matched more than intended                                  | Run the lifecycle policy preview before applying          |
| `toomanyrequests` from Docker Hub in builds                              | Anonymous pull rate limit                                                    | Use ECR Public or a pull through cache rule               |

## DVA-C03 notes

- New in DVA-C03: skill 3.1.2 names Amazon ECR, Dockerfiles, container image tagging, and lifecycle policies explicitly. In DVA-C02, ECR was in the in-scope list but no skill named it.
- Changes since most DVA-C02 material was written: basic scanning no longer uses the open-source Clair engine and now runs on AWS native technology. Images per repository rose from 10,000 to 20,000 and then to 100,000. Lifecycle policies gained `sinceImagePulled` and an archive storage class with the `transition` action. Tag immutability gained exclusion filters. Replication gained backfill and optional replication of deletes. Managed signing and global login tokens were added.

## Facts and numbers

| Item                         | Value             | Notes                                    |
| ---------------------------- | ----------------- | ---------------------------------------- |
| Authorization token validity | 12 hours          | Regional token                           |
| Repositories per Region      | 100,000           | Adjustable                               |
| Images per repository        | 100,000           | Adjustable. Was 10,000 in older material |
| Tags per image               | 1,000             | Hard limit                               |
| Maximum layer size           | 52,000 MiB        | Hard limit                               |
| Rules per lifecycle policy   | 50                | Hard limit                               |
| Lifecycle action delay       | Within 24 hours   | After the criteria are met               |
| Basic scans per image        | 1 per 24 hours    | Includes scan on push                    |
| Pull through cache rules     | 50 per registry   | Hard limit                               |
| Pull through cache refresh   | Once per 24 hours | Per image tag                            |
| Replication rules            | 25 per registry   | 25 unique destinations                   |

## Exam traps and tips

- **Authenticate Docker to ECR in a build script.** `aws ecr get-login-password | docker login --username AWS --password-stdin <registry>`. Options that use IAM access keys as the Docker password, or `aws ecr get-login` with AWS CLI v2, are wrong.
- **Storage cost grows because CI pushes an image on every commit.** Add a lifecycle policy that expires untagged images and keeps the last N tagged images. A scheduled Lambda cleanup is the distractor.
- **Make sure a released tag can never be overwritten.** Tag immutability. Scanning or a repository policy does not prevent overwrites.
- **Find vulnerabilities in language libraries, continuously.** Enhanced scanning with Amazon Inspector. Basic scanning covers operating system packages only.
- **ECS tasks in another account must pull the image.** Repository policy that allows that account, plus ECR permissions on the task execution role in that account.
- **A build fails 12 hours into a long pipeline with an authentication error.** The token expired. Log in again.
- **Tasks in private subnets cannot pull images.** Add the `ecr.api` and `ecr.dkr` interface endpoints and the S3 gateway endpoint, or a NAT gateway.
- **Deploy the same image in several Regions with low pull latency.** Cross-Region replication. Pushing to each Region by hand is the distractor.
- **Builds hit Docker Hub pull limits.** Pull through cache rule, or base images from ECR Public.

## Compared with

| Property                 | ECR private                                | ECR Public                                                     | Docker Hub                                  |
| ------------------------ | ------------------------------------------ | -------------------------------------------------------------- | ------------------------------------------- |
| Endpoint                 | `<account>.dkr.ecr.<region>.amazonaws.com` | `public.ecr.aws`                                               | `docker.io`                                 |
| Access control           | IAM and repository policies                | Anyone can pull                                                | Docker accounts                             |
| Pull limits              | Service quotas on API rates                | 1 pull per second unauthenticated, 10 per second authenticated | Rate limits for anonymous and free accounts |
| Works with VPC endpoints | Yes                                        | API calls only, through the `us-east-1` endpoint               | No                                          |

## References

- [Private registry authentication in Amazon ECR](https://docs.aws.amazon.com/AmazonECR/latest/userguide/registry_auth.html)
- [Pushing a Docker image to an Amazon ECR private repository](https://docs.aws.amazon.com/AmazonECR/latest/userguide/docker-push-ecr-image.html)
- [Retagging an image in Amazon ECR](https://docs.aws.amazon.com/AmazonECR/latest/userguide/image-retag.html)
- [Private repository policies in Amazon ECR](https://docs.aws.amazon.com/AmazonECR/latest/userguide/repository-policies.html)
- [Automate the cleanup of images by using lifecycle policies](https://docs.aws.amazon.com/AmazonECR/latest/userguide/LifecyclePolicies.html)
- [Lifecycle policy properties](https://docs.aws.amazon.com/AmazonECR/latest/userguide/lifecycle_policy_parameters.html)
- [Scan images for software vulnerabilities in Amazon ECR](https://docs.aws.amazon.com/AmazonECR/latest/userguide/image-scanning.html)
- [Preventing image tags from being overwritten](https://docs.aws.amazon.com/AmazonECR/latest/userguide/image-tag-mutability.html)
- [Sync an upstream registry with an Amazon ECR private registry (pull through cache)](https://docs.aws.amazon.com/AmazonECR/latest/userguide/pull-through-cache.html)
- [Private image replication in Amazon ECR](https://docs.aws.amazon.com/AmazonECR/latest/userguide/replication.html)
- [Encryption at rest in Amazon ECR](https://docs.aws.amazon.com/AmazonECR/latest/userguide/encryption-at-rest.html)
- [Amazon ECR interface VPC endpoints](https://docs.aws.amazon.com/AmazonECR/latest/userguide/vpc-endpoints.html)
- [Amazon ECR service quotas](https://docs.aws.amazon.com/AmazonECR/latest/userguide/service-quotas.html)
