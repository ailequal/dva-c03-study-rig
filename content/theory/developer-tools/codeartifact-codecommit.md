---
title: AWS CodeArtifact and AWS CodeCommit
category: developer-tools
subjects: [AWS CodeArtifact, AWS CodeCommit]
outline: ["3.1.1", "3.1.3", "3.3.8"]
priority: low
last_verified: 2026-12-24
---

# AWS CodeArtifact and AWS CodeCommit

AWS CodeArtifact is a managed package repository for npm, PyPI, Maven, NuGet, and other formats. AWS CodeCommit is a managed private Git service. The exam asks how a build authenticates to CodeArtifact and how packages from public registries are cached. It also asks about source control concepts: branches, tags, pull requests, and how a commit starts a pipeline.

## Core concepts

- **Domain.** The top-level CodeArtifact container. It owns the storage and the AWS KMS key. An asset is stored once per domain, however many repositories contain it. Domain names are unique per account and Region.
- **Repository.** A set of package versions inside one domain. One repository can hold several package formats. Each repository has one endpoint per format.
- **Upstream repository.** Another CodeArtifact repository that a repository searches when it does not have a package version. A client uses one endpoint and gets packages from the whole chain.
- **External connection.** A link from a repository to a public registry, for example `public:npmjs`, `public:pypi`, `public:maven-central`, or `public:nuget-org`. Fetched package versions are kept in CodeArtifact.
- **Authorization token.** A temporary token that package managers send in place of a password.
- **Branch.** A movable pointer to a line of commits. Teams deploy from a main branch and work on feature or release branches.
- **Tag (label).** A fixed name for one commit, for example `v1.4.0`. It marks a release.
- **Pull request.** A request to merge one branch into another, with review, comments, and optional approval rules.

## Features and configuration

### CodeArtifact authentication

`GetAuthorizationToken` returns a token that is valid for 12 hours by default. `--duration-seconds` accepts 900 to 43,200, or 0 to match the remaining session time of an assumed role. The caller needs both `codeartifact:GetAuthorizationToken` and `sts:GetServiceBearerToken`. The root user cannot call it. `aws codeartifact login` fetches a token and configures the package manager in one step. It supports `npm`, `pip`, `twine`, `dotnet`, `nuget`, and `swift`. For other tools, such as Maven or Gradle, fetch the token with `get-authorization-token` and pass it in an environment variable.

```bash
aws codeartifact login --tool npm --domain my-domain --domain-owner 111122223333 --repository my-repo
export CODEARTIFACT_AUTH_TOKEN=$(aws codeartifact get-authorization-token \
  --domain my-domain --domain-owner 111122223333 --query authorizationToken --output text)
```

### Upstreams and external connections

A repository has up to 10 direct upstream repositories and one external connection. The recommended layout is one repository per domain with the external connection, used as an upstream by the team repositories. A package version fetched from a public registry is retained in the repository that has the external connection and in the repository the client asked. It stays available if the public registry removes it.

### Policies

- **Domain policy.** A resource policy on the domain. It grants other accounts or an AWS Organizations organization actions such as `codeartifact:GetAuthorizationToken` and `codeartifact:CreateRepository`.
- **Repository policy.** A resource policy on one repository. It grants `codeartifact:ReadFromRepository`, `codeartifact:PublishPackageVersion`, and similar actions.

### Use from CodeBuild

Give the CodeBuild service role `codeartifact:GetAuthorizationToken`, `codeartifact:GetRepositoryEndpoint`, `codeartifact:ReadFromRepository`, and `sts:GetServiceBearerToken`. Add `codeartifact:PublishPackageVersion` to publish.

```yaml
phases:
  pre_build:
    commands:
      - aws codeartifact login --tool npm --domain my-domain --domain-owner 111122223333 --repository my-repo
      - npm ci
```

### CodeCommit status and features

CodeCommit was closed to new customers in July 2024. On 24 November 2025 AWS announced that it returned to full general availability and is open to new customers again (source: the AWS DevOps blog post in the references). CodeCommit is not in the in-scope service list of DVA-C02 or DVA-C03, so expect it only as a pipeline source in a scenario.

- **Access.** HTTPS with Git credentials, SSH keys, or `git-remote-codecommit` with IAM roles and federated identities.
- **Authorization.** IAM policies. Deny `codecommit:GitPush` with the condition key `codecommit:References` to protect a branch.
- **Automation and review.** Repository triggers invoke Amazon SNS or AWS Lambda, and repository events go to Amazon EventBridge. Approval rule templates require a number of approvals before a pull request merges.

### Source control and pipelines

- A push to a branch starts the pipeline through a connection (GitHub, GitLab, Bitbucket) or an EventBridge rule (CodeCommit). See [CodePipeline](codepipeline.md).
- V2 pipelines can start on a Git tag, on a pull request, or only when files under a path change.
- Common mapping: feature branches run build and tests, the main branch deploys to staging, and a release tag deploys to production.

## Integrations and patterns

- **CodeBuild.** Pull dependencies and publish packages during a build. See [CodeBuild](codebuild.md).
- **EventBridge.** The `CodeArtifact Package Version State Change` event can start a pipeline when a new package version is published.

## Security

All assets in a domain are encrypted with one KMS key, AWS managed by default or customer managed. Access needs an identity policy and, for cross-account use, a domain or repository policy. Tokens expire, so store none in source code. CodeCommit encrypts repositories at rest with KMS and in transit.

## Monitoring and troubleshooting

- **Authentication errors from npm, pip, or Maven after hours of working builds.** The token expired (12 hours by default). Run `aws codeartifact login` again, or fetch a new token with `get-authorization-token`.
- **`AccessDeniedException` on `GetAuthorizationToken`.** The role lacks `sts:GetServiceBearerToken`, or the domain policy does not include the account.

## DVA-C03 notes

CodeArtifact is in scope for both versions. CodeCommit is in neither in-scope list. Older DVA-C02 study material treats CodeCommit as a core service, and material from 2024 to 2025 says it is closed to new customers. Both are out of date. DVA-C03 keeps the source control skills 3.1.3 and 3.3.8 without naming a Git provider.

## Facts and numbers

| Item                                        | Value            | Notes                  |
| ------------------------------------------- | ---------------- | ---------------------- |
| Authorization token lifetime                | 12 hours default | 15 minutes to 12 hours |
| Direct upstream repositories per repository | 10               | Not adjustable         |
| External connections per repository         | 1                | Hard limit             |
| Repositories per domain                     | 1,000            | Adjustable             |

## Exam traps and tips

- **Builds must use approved copies of public npm packages, even if the registry is down.** CodeArtifact repository with an external connection to `public:npmjs`, used as an upstream.
- **CodeBuild fails to install private packages.** Add `aws codeartifact login` to `pre_build` and the token permissions to the service role. Long-lived credentials in the buildspec are the distractor.
- **Share packages across accounts.** Domain policy and repository policy. Copying packages between accounts is the distractor.
- **Deploy to production only for a release.** Trigger the pipeline on a Git tag, or use a release branch with a manual approval.

## Compared with

- **CodeArtifact vs [Amazon ECR](../containers/ecr.md).** CodeArtifact stores language packages (npm, PyPI, Maven, NuGet, Cargo, Ruby, Swift, generic). ECR stores container images.
- **CodeArtifact vs [Amazon S3](../storage/s3.md).** S3 stores build artifacts and revisions as plain objects, with no package manager protocol.

## References

- [AWS CodeArtifact authentication and tokens](https://docs.aws.amazon.com/codeartifact/latest/ug/tokens-authentication.html)
- [Working with upstream repositories in CodeArtifact](https://docs.aws.amazon.com/codeartifact/latest/ug/repos-upstream.html)
- [Connect a CodeArtifact repository to a public repository](https://docs.aws.amazon.com/codeartifact/latest/ug/external-connection.html)
- [Using npm packages in CodeBuild](https://docs.aws.amazon.com/codeartifact/latest/ug/using-npm-packages-in-codebuild.html)
- [Monitoring CodeArtifact events (EventBridge event format)](https://docs.aws.amazon.com/codeartifact/latest/ug/monitoring-events.html)
- [Quotas in AWS CodeArtifact](https://docs.aws.amazon.com/codeartifact/latest/ug/service-limits.html)
- [The Future of AWS CodeCommit (AWS DevOps blog, 24 November 2025)](https://aws.amazon.com/blogs/devops/aws-codecommit-returns-to-general-availability/)
- [What is AWS CodeCommit?](https://docs.aws.amazon.com/codecommit/latest/userguide/welcome.html)
