---
title: Docker basics
category: containers
subjects: [Docker, Amazon ECR]
outline: ["3.1.1", "3.1.2", "3.2.4"]
priority: low
last_verified: 2026-12-24
---

# Docker basics

Docker packages an application and its dependencies into an image that runs the same way on a laptop, in CodeBuild, and on ECS, EKS, or Lambda. The exam does not test Docker in depth. It expects you to read a Dockerfile, know how images are tagged and pushed to Amazon ECR, and pick the option that produces a small, reproducible image.

## Core concepts

- **Image.** A read-only, layered template: file system contents plus metadata (entry point, environment, exposed ports). Identified by a tag (mutable name) and a digest (immutable `sha256` hash of the content).
- **Container.** A running instance of an image, with a thin writable layer on top. The writable layer is lost when the container is removed.
- **Dockerfile.** A text file of instructions that `docker build` runs in order to produce an image.
- **Layer.** The result of one file system instruction. Layers are cached and shared between images.
- **Registry and repository.** A registry (Amazon ECR, Docker Hub) hosts repositories. A repository holds the versions of one image.
- **Build context.** The directory sent to the builder. `.dockerignore` excludes files from it.

## Features and configuration

### Dockerfile instructions

| Instruction   | Purpose                                                                                                        |
| ------------- | -------------------------------------------------------------------------------------------------------------- |
| `FROM`        | Base image. Starts a build stage. `AS <name>` names the stage                                                  |
| `WORKDIR`     | Working directory for the following instructions and for the container                                         |
| `COPY`        | Copy files from the build context, or from another stage with `--from=<stage>`                                 |
| `ADD`         | Like `COPY`, plus remote URLs, Git repositories, and automatic extraction of local tar archives. Prefer `COPY` |
| `RUN`         | Run a command at build time and commit the result as a layer                                                   |
| `ENV`         | Environment variable available at build time and at run time                                                   |
| `ARG`         | Build-time variable, set with `--build-arg`. Not present in the running container                              |
| `EXPOSE`      | Document the port the container listens on. It does not publish the port                                       |
| `USER`        | User for the following instructions and for the container process                                              |
| `ENTRYPOINT`  | The executable that always runs                                                                                |
| `CMD`         | Default command, or default arguments to `ENTRYPOINT`. Overridden by arguments to `docker run`                 |
| `HEALTHCHECK` | Command that reports container health                                                                          |
| `VOLUME`      | Declare a mount point for external storage                                                                     |
| `LABEL`       | Metadata key-value pairs                                                                                       |

- Use the exec form (`CMD ["node", "server.js"]`) so the process receives signals such as `SIGTERM` directly. ECS sends `SIGTERM` and waits `stopTimeout` before `SIGKILL`.
- `ENTRYPOINT` and `CMD` map to `entryPoint` and `command` in an ECS container definition, and to `command` and `args` in a Kubernetes container spec.
- Do not put secrets in `ENV`, `ARG`, or copied files. They stay in the image layers and history (`docker history` shows build arguments). Inject secrets at run time. For a secret needed only during the build, use `RUN --mount=type=secret`. See [ECS and Fargate](ecs-fargate.md).

### Layer caching

- Each instruction is cached. A change invalidates that layer and every layer after it.
- Order instructions from least to most frequently changed: copy the dependency manifest and install dependencies before copying the application source.
- Combine related `RUN` commands and clean package caches in the same instruction to keep layers small.

### Multi-stage builds

A multi-stage build uses several `FROM` instructions. Build tools stay in an early stage. The final stage copies only the artifacts it needs. The result is a smaller image with a smaller attack surface and faster pulls.

```dockerfile
# Build stage
FROM public.ecr.aws/docker/library/node:22 AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

# Runtime stage
FROM public.ecr.aws/docker/library/node:22-slim
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/dist ./dist
COPY --from=build /app/node_modules ./node_modules
USER node
EXPOSE 8080
CMD ["node", "dist/server.js"]
```

### Tagging

- A full image reference is `registry/repository:tag` or `registry/repository@sha256:<digest>`. For ECR: `123456789012.dkr.ecr.us-east-1.amazonaws.com/web:1.4.2`.
- A tag is a pointer that can move. `latest` is only the default tag name. It is not guaranteed to be the newest image.
- For deployments, use unique tags (Git commit SHA, build number, semantic version) or the digest. Turn on tag immutability in ECR so a tag cannot be overwritten.
- Tags separate environments and approved versions (for example `staging-<sha>` and `prod-<sha>`), which is what skill 3.2.4 means by "container image tags".

### Build, tag, push, run

```bash
docker build -t web:1.4.2 .
docker tag web:1.4.2 123456789012.dkr.ecr.us-east-1.amazonaws.com/web:1.4.2
aws ecr get-login-password --region us-east-1 | docker login --username AWS \
  --password-stdin 123456789012.dkr.ecr.us-east-1.amazonaws.com
docker push 123456789012.dkr.ecr.us-east-1.amazonaws.com/web:1.4.2
docker run -d -p 8080:8080 -e LOG_LEVEL=debug web:1.4.2
```

- `-p host:container` publishes a port. `-e` sets an environment variable. `-v` mounts a volume.
- `docker buildx build --platform linux/amd64,linux/arm64` builds a multi-architecture image. The image architecture must match the compute: `ARM64` for Graviton on ECS, `arm64` for Lambda. Lambda needs a single-architecture image.
- In CodeBuild, building images needs privileged mode on the build project. See [CodeBuild](../developer-tools/codebuild.md).

## Integrations and patterns

- **Amazon ECR** stores the images. See [Amazon ECR](ecr.md).
- **Amazon ECS and AWS Fargate** run images through task definitions. See [ECS and Fargate](ecs-fargate.md).
- **Amazon EKS** runs images through Kubernetes manifests. See [Amazon EKS](eks.md).
- **AWS Lambda** runs images that implement the Lambda Runtime API. See [AWS Lambda](../compute/lambda.md).
- **Elastic Beanstalk** runs a `Dockerfile`, a `Dockerrun.aws.json`, or a Compose file. See [Elastic Beanstalk](../compute/elastic-beanstalk.md).
- **CI/CD.** CodeBuild builds and pushes the image, then writes `imagedefinitions.json` for the ECS deploy action in CodePipeline. See [CodePipeline](../developer-tools/codepipeline.md).

## Security

- Run as a non-root user with `USER`.
- Start from a minimal, trusted base image and rebuild regularly to pick up patches.
- Keep secrets out of the image. Use Secrets Manager or Parameter Store at run time.
- Scan images in ECR (basic or enhanced scanning).
- Pull base images from Amazon ECR Public or through an ECR pull through cache to avoid Docker Hub rate limits.

## Monitoring and troubleshooting

| Symptom                                           | Cause                                                                              | Fix                                    |
| ------------------------------------------------- | ---------------------------------------------------------------------------------- | -------------------------------------- |
| `exec format error` at container start            | Image architecture does not match the host (for example `arm64` image on `x86_64`) | Build for the right platform           |
| `no basic auth credentials` or `denied` on push   | Not logged in to ECR, or the token expired after 12 hours                          | Run `aws ecr get-login-password` again |
| `name unknown: The repository ... does not exist` | Repository not created                                                             | Create the repository first            |
| Every build reinstalls dependencies               | Source is copied before the dependency install                                     | Copy the manifest and install first    |
| Container exits immediately                       | Main process ended or crashed                                                      | Check the container logs and the `CMD` |
| Image is very large                               | Build tools and caches in the final image                                          | Multi-stage build, slim base image     |

## DVA-C03 notes

- New in DVA-C03: skill 3.1.2, "Build and manage container images for deployment (for example, by using Amazon ECR, Docker files, container image tagging, lifecycle policies)". DVA-C02 mentioned container images only as one example of a dependency (skill 3.1.1) and as image tags for test environments (skill 3.3.3).
- New in DVA-C03: skill 3.3.2 on deploying containerized applications (ECS task definitions, EKS manifests, Fargate launch types, rolling updates).
- "Containers" stays in the list of technologies and concepts for both versions. Docker is not an AWS service, so it is not in the in-scope service list.

## Facts and numbers

| Item                        | Value      | Notes                          |
| --------------------------- | ---------- | ------------------------------ |
| Lambda container image size | 10 GB      | Uncompressed, all layers       |
| ECR tags per image          | 1,000      | Hard limit                     |
| ECR maximum layer size      | 52,000 MiB | Hard limit                     |
| ECS default `stopTimeout`   | 30 seconds | Maximum 120 seconds on Fargate |

## Exam traps and tips

- **Reduce image size and build time.** Multi-stage build, and order instructions so dependency layers are cached. Adding more CPU to the build is the distractor.
- **Deployments must always run the exact tested image.** Reference a unique tag or a digest and enable ECR tag immutability. `latest` can change between test and production.
- **A database password is needed by the container.** Inject it at run time from Secrets Manager or Parameter Store. `ENV` or `ARG` in the Dockerfile leaks it in the image.
- **`EXPOSE 80` is present but the application is unreachable.** `EXPOSE` only documents the port. Publish it with `-p`, or with `portMappings` in the ECS task definition.
- **`ARG` versus `ENV`.** `ARG` exists only during the build. `ENV` persists in the running container.
- **The container ignores the stop signal and is killed after the timeout.** The shell form of `CMD` wraps the process in `/bin/sh`. Use the exec form.

## Compared with

| Topic         | Image                       | Container                             |
| ------------- | --------------------------- | ------------------------------------- |
| State         | Immutable, read-only layers | Running process with a writable layer |
| Stored in     | Registry                    | Host or task                          |
| Identified by | Tag or digest               | Container ID or name                  |

| Topic    | `CMD`                                          | `ENTRYPOINT`        |
| -------- | ---------------------------------------------- | ------------------- |
| Role     | Default command or default arguments           | Fixed executable    |
| Override | Arguments after the image name in `docker run` | `--entrypoint` flag |

## References

- [Pushing a Docker image to an Amazon ECR private repository](https://docs.aws.amazon.com/AmazonECR/latest/userguide/docker-push-ecr-image.html)
- [Private registry authentication in Amazon ECR](https://docs.aws.amazon.com/AmazonECR/latest/userguide/registry_auth.html)
- [Amazon ECR service quotas](https://docs.aws.amazon.com/AmazonECR/latest/userguide/service-quotas.html)
- [Create a Lambda function using a container image](https://docs.aws.amazon.com/lambda/latest/dg/images-create.html)
- [Amazon ECS task definition parameters](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/task_definition_parameters.html)
- [Dockerfile reference (Docker documentation)](https://docs.docker.com/reference/dockerfile/)
