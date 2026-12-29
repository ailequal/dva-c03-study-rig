---
title: AWS Amplify
category: developer-tools
subjects: [AWS Amplify]
outline: ["3.1.3", "3.2.4"]
priority: low
last_verified: 2026-12-24
---

# AWS Amplify

AWS Amplify hosts web applications with Git-based continuous deployment and provides libraries and a backend framework for full-stack apps. On the exam it appears mainly as one way to create application environments: each connected Git branch becomes its own deployed environment.

## Core concepts

- **Amplify Hosting.** Managed hosting for static sites, single-page apps, and server-side rendered apps (Next.js, Nuxt), served through the AWS CDN with atomic deployments.
- **App and branch.** An Amplify app connects to one repository. Each connected branch gets its own build, deployment, and URL.
- **Amplify Gen 2.** A TypeScript, code-first way to define the backend in an `amplify/` folder. It is built on the [CDK](cdk.md).
- **Amplify Gen 1.** The older Amplify CLI (`amplify init`, `amplify push`) and Amplify Studio workflow. It is in maintenance mode and reaches end of life on 2027-05-01.
- **Amplify libraries.** Client libraries (JavaScript, Swift, Android, Flutter) that call the backend: Auth, Data, Storage.
- **New AWS Amplify (Amplify Gen 3).** A separate product launched at re:Invent 2026. It has `preview` and `production` environments, a managed Postgres backend with sign-in and a Data API, and the `aws amplifygen3` CLI. Amplify Hosting and Gen 2 apps keep working.

## Features and configuration

### Git-based CI/CD

Connect a repository from GitHub, Bitbucket, GitLab, or AWS CodeCommit. Every push to a connected branch runs a build and deploys it. A deployment is atomic: the site switches to the new version only after the whole deployment finishes. Build settings live in `amplify.yml` at the repository root or in the console.

```yaml
version: 1
frontend:
  phases:
    preBuild:
      commands:
        - npm ci
    build:
      commands:
        - npm run build
  artifacts:
    baseDirectory: dist
    files:
      - "**/*"
  cache:
    paths:
      - node_modules/**/*
```

The file has `backend`, `frontend`, and `test` sections, each with `preBuild`, `build`, and `postBuild` phases (`preTest`, `test`, `postTest` for tests). Manual deployment without Git (a .zip upload or an S3 location) is also possible, but not for server-side rendered apps.

### Branches as environments

- Each connected branch deploys to `https://<branch>.<app-id>.amplifyapp.com`, for example `main` for production and `dev` for integration testing.
- Environment variables can be set for all branches or overridden per branch. Builds also receive `AWS_BRANCH` with the branch name.
- **Pattern-based branch deployments** connect branches automatically when their name matches a pattern such as `release*` or `feature*`.
- **Password protection** restricts a branch with a user name and password, per branch or for all branches. Use it for unreleased features.
- **Custom domains** map branches to subdomains, for example `dev.example.com`.
- With a Gen 2 backend, each branch also deploys its own backend stack (fullstack branch deployments), so `dev` and `main` have separate Cognito user pools, APIs, and tables. The build runs `npx ampx pipeline-deploy --branch $AWS_BRANCH --app-id $AWS_APP_ID`.

### Pull request previews

A web preview deploys each pull request to a unique URL, separate from the main site, and removes it when the pull request closes. For apps that need an IAM service role (apps with a backend, or SSR apps), previews are available only for private repositories. Each open preview counts toward the branch quota.

### Gen 2 backend (pointer)

- Resources are defined in TypeScript: `defineAuth` (Amazon Cognito), `defineData` (AWS AppSync and DynamoDB), plus `defineStorage` for Amazon S3 and `defineFunction` for Lambda.
- `npx ampx sandbox` deploys a personal cloud sandbox per developer as a CloudFormation stack and redeploys on file changes.
- The deployment generates `amplify_outputs.json`, the client configuration file with endpoints and auth metadata. In Amplify CI/CD it is created for the current app ID and branch.

### Libraries with Cognito

The frontend loads the outputs file and calls the libraries. Auth uses a [Cognito](../security/cognito.md) user pool for sign-up and sign-in. Data calls AppSync.

```typescript
import { Amplify } from "aws-amplify";
import { signIn } from "aws-amplify/auth";
import outputs from "../amplify_outputs.json";

Amplify.configure(outputs);
await signIn({ username: "user@example.com", password: "example-password" });
```

## Integrations and patterns

- **Environment per branch.** `main` is production, `dev` is integration, feature branches are short-lived test environments. Merging a pull request promotes the code.
- **Backend services.** Cognito for auth, AppSync and DynamoDB for data, S3 for storage, Lambda for functions.
- **Existing pipelines.** A custom pipeline, for example [CodePipeline](codepipeline.md), can deploy the backend and trigger the frontend build through a webhook.

## Security

- Amplify uses an IAM service role to deploy backend resources and to run SSR apps. Keep it scoped.
- Do not store secrets in environment variables. Gen 2 has secret management in the Amplify console.
- Password-protect non-production branches. Amplify throttles failed attempts.
- Public repositories cannot use pull request previews when the app needs an IAM service role, because a third party could submit code that runs with that role.

## Monitoring and troubleshooting

| Symptom                                  | Cause                                              | Fix                                              |
| ---------------------------------------- | -------------------------------------------------- | ------------------------------------------------ |
| Build fails                              | Wrong commands or `baseDirectory` in `amplify.yml` | Read the build log per phase in the console      |
| New branch does not deploy               | Branch not connected and no matching pattern       | Add the branch or a branch autodetection pattern |
| Cannot add a branch or preview           | 50 branches per app reached                        | Close pull requests or disconnect branches       |
| Frontend calls the wrong backend         | Stale or wrong `amplify_outputs.json`              | Regenerate it for the correct branch             |
| Access control not applied to an SSR app | Settings changed without a new build               | Redeploy the branch                              |

## DVA-C03 notes

- No change in scope. Amplify is in the Developer Tools list of both versions. "AWS Amplify branches" as an environment example moved from DVA-C02 skill 3.3.3 to DVA-C03 skill 3.2.4.
- Skill 3.2.4 also still names AWS Copilot environments. The AWS Copilot CLI reached end of support on 2026-06-12, so expect it only as a legacy term.
- Older study material describes the Gen 1 Amplify CLI and Amplify Studio. Gen 2 is the current model, and Gen 1 is in maintenance mode.
- AWS launched a new AWS Amplify (called Amplify Gen 3 in its guide) at re:Invent 2026, after the DVA-C03 guide was written. Its user guide now sits at the old Amplify docs address, and the Amplify Hosting guide moved to `docs.aws.amazon.com/amplify/hosting/userguide/`. The exam example "Amplify branches" still refers to Amplify Hosting branches.

## Facts and numbers

| Item                    | Value | Notes                                       |
| ----------------------- | ----- | ------------------------------------------- |
| Branches per app        | 50    | Not adjustable. Pull request previews count |
| Apps per Region         | 25    | Adjustable                                  |
| Build artifact size     | 5 GB  | Not adjustable                              |
| Manual deploy .zip size | 5 GB  | Not adjustable                              |
| Concurrent jobs         | 5     | Adjustable                                  |
| Domains per app         | 5     | Adjustable                                  |

## Exam traps and tips

- **Separate dev, test, and prod environments for a web app with the least setup.** Connect one Git branch per environment in Amplify Hosting. Building separate pipelines and S3 buckets by hand is the distractor.
- **Reviewers must see a change before it merges.** Pull request previews.
- **A feature branch must not be publicly reachable.** Branch password protection.
- **Deploy every `release*` branch automatically.** Pattern-based branch deployments.
- **Add sign-up and sign-in to a frontend quickly.** Amplify Auth, which provisions and calls Cognito.
- **Which service fits which environment example.** Amplify branches for full-stack web apps, Lambda aliases for function versions, API Gateway stages for APIs, container image tags for containers.

## Compared with

| Need                                  | Amplify Hosting              | S3 plus CloudFront                    | Elastic Beanstalk                      |
| ------------------------------------- | ---------------------------- | ------------------------------------- | -------------------------------------- |
| Static or SSR web frontend with CI/CD | Built in, Git push to deploy | Hosting only, build your own pipeline | Not the target                         |
| Environment per Git branch            | Built in                     | Manual                                | Manual, one environment per deployment |
| Long-running server application       | No                           | No                                    | Yes                                    |

## References

- [Welcome to AWS Amplify Hosting](https://docs.aws.amazon.com/amplify/hosting/userguide/welcome.html)
- [Feature branch deployments and team workflows](https://docs.aws.amazon.com/amplify/hosting/userguide/multi-environments.html)
- [Pattern-based feature branch deployments](https://docs.aws.amazon.com/amplify/hosting/userguide/pattern-based-feature-branch-deployments.html)
- [Web previews for pull requests](https://docs.aws.amazon.com/amplify/hosting/userguide/pr-previews.html)
- [Build specification reference](https://docs.aws.amazon.com/amplify/hosting/userguide/yml-specification-syntax.html)
- [Environment variables in Amplify Hosting](https://docs.aws.amazon.com/amplify/hosting/userguide/environment-variables.html)
- [Restricting access to an Amplify app's branches](https://docs.aws.amazon.com/amplify/hosting/userguide/access-control.html)
- [Deploying an application without a Git repository](https://docs.aws.amazon.com/amplify/hosting/userguide/manual-deploys.html)
- [AWS Amplify (Gen 3) user guide: getting started](https://docs.aws.amazon.com/amplify/latest/userguide/welcome.html)
- [AWS Amplify endpoints and quotas](https://docs.aws.amazon.com/general/latest/gr/amplify.html)
- [Amplify Gen 2: about amplify_outputs.json](https://docs.amplify.aws/react/reference/amplify_outputs/)
- [Amplify Gen 2: cloud sandbox environments](https://docs.amplify.aws/react/deploy-and-host/sandbox-environments/setup/)
- [Amplify Gen 2: CLI commands (`ampx pipeline-deploy`)](https://docs.amplify.aws/react/reference/cli-commands/)
- [Amplify Gen 2: separate frontend and backend teams (build specification with `ampx pipeline-deploy`)](https://docs.amplify.aws/react/deploy-and-host/amplify-hosting/mono-and-multi-repos/)
- [Amplify Gen 2: set up Storage (`defineStorage`)](https://docs.amplify.aws/react/build-a-backend/storage/set-up-storage/)
- [Amplify Gen 2: set up a Function (`defineFunction`)](https://docs.amplify.aws/react/build-a-backend/functions/set-up-function/)
- [Amplify Gen 1 documentation (maintenance mode notice)](https://docs.amplify.aws/gen1/react/start/)
- [Announcing the end-of-support for the AWS Copilot CLI](https://aws.amazon.com/blogs/containers/announcing-the-end-of-support-for-the-aws-copilot-cli/)
