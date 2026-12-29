---
title: Amazon EKS
category: containers
subjects: [Amazon EKS]
outline: ["2.1.6", "3.3.2", "3.3.6", "4.2.5"]
priority: medium
last_verified: 2026-12-24
---

# Amazon EKS

Amazon Elastic Kubernetes Service (Amazon EKS) runs a managed Kubernetes control plane. You deploy workloads with standard Kubernetes manifests and `kubectl`. The developer exam stays at a basic level: read a manifest, know how a rolling update and the health probes work, choose a node type, and give a pod AWS permissions.

## Core concepts

- **Cluster.** A Kubernetes control plane plus the nodes that run pods.
- **Control plane.** The API server, `etcd`, scheduler, and controllers. AWS runs it across multiple Availability Zones, patches it, and scales it. You pay a fee per cluster hour.
- **Node.** A machine that runs pods. Nodes live in your VPC.
- **Pod.** The smallest deployable unit: one or more containers that share a network namespace and volumes.
- **Deployment.** Declares a pod template and a replica count. It manages ReplicaSets and performs rolling updates.
- **Service.** A stable virtual IP address and DNS name in front of a set of pods, selected by labels.
- **Ingress.** HTTP routing rules (host and path) from outside the cluster to Services.
- **Namespace.** A logical partition inside a cluster.
- **Service account.** The Kubernetes identity of a pod. EKS maps it to an IAM role.
- **ConfigMap and Secret.** Configuration and sensitive values injected as environment variables or files.

## Features and configuration

### Node types

| Option              | Who manages the nodes                                                               | Notes                                    |
| ------------------- | ----------------------------------------------------------------------------------- | ---------------------------------------- |
| Managed node groups | EKS creates and updates EC2 instances in an Auto Scaling group. You trigger updates | Standard choice for EC2 nodes            |
| Self-managed nodes  | You manage instances, AMIs, and upgrades                                            | Most control, most work                  |
| AWS Fargate         | AWS. One pod per isolated micro VM, no nodes to manage                              | Pods are selected by a Fargate profile   |
| EKS Auto Mode       | AWS manages nodes, scaling, networking, and storage components                      | Nodes are replaced after at most 21 days |
| EKS Hybrid Nodes    | You, on premises                                                                    | Control plane stays in AWS               |

Fargate on EKS:

- A **Fargate profile** lists namespaces and optional labels. Pods that match run on Fargate. Pods that match no profile and have no nodes stay `Pending`.
- Pods run only in private subnets.
- Not supported: DaemonSets, privileged containers, `hostPort` and `hostNetwork`, GPUs, Amazon EBS volumes. Amazon EFS works with static provisioning.
- Run a daemon as a sidecar container instead of a DaemonSet.

### Manifests

A manifest is a YAML file with `apiVersion`, `kind`, `metadata`, and `spec`. Apply it with `kubectl apply -f file.yaml`. Kubernetes reconciles the cluster to the declared state.

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: web
spec:
  replicas: 3
  selector:
    matchLabels:
      app: web
  strategy:
    type: RollingUpdate
    rollingUpdate:
      maxSurge: 1
      maxUnavailable: 0
  template:
    metadata:
      labels:
        app: web
    spec:
      serviceAccountName: web-sa
      containers:
        - name: web
          image: 123456789012.dkr.ecr.us-east-1.amazonaws.com/web:1.4.2
          ports:
            - containerPort: 8080
          resources:
            requests: { cpu: 250m, memory: 256Mi }
            limits: { memory: 512Mi }
          readinessProbe:
            httpGet: { path: /ready, port: 8080 }
            periodSeconds: 5
          livenessProbe:
            httpGet: { path: /health, port: 8080 }
            initialDelaySeconds: 15
---
apiVersion: v1
kind: Service
metadata:
  name: web
spec:
  type: ClusterIP
  selector:
    app: web
  ports:
    - port: 80
      targetPort: 8080
```

Service types:

| Type           | Reachable from              | On EKS                                                                                                                                                           |
| -------------- | --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ClusterIP`    | Inside the cluster only     | Default                                                                                                                                                          |
| `NodePort`     | A static port on every node | Rarely used directly                                                                                                                                             |
| `LoadBalancer` | Outside the cluster         | Provisions a Network Load Balancer with the AWS Load Balancer Controller or Auto Mode. The legacy built-in controller creates a Classic Load Balancer by default |

Ingress on EKS: the AWS Load Balancer Controller watches Ingress resources and creates an Application Load Balancer. Annotations select the scheme (`alb.ingress.kubernetes.io/scheme: internet-facing`) and the target type (`ip` sends traffic straight to pods, `instance` goes through a NodePort and is the default). Fargate pods require `ip`. EKS Auto Mode includes this capability.

Tools: `kubectl` talks to the Kubernetes API. `eksctl` creates clusters and node groups. `aws eks update-kubeconfig --name my-cluster` writes the cluster entry to `~/.kube/config`.

### Rolling updates

- `RollingUpdate` is the default Deployment strategy. Changing the pod template (for example a new image tag) starts a rollout.
- `maxSurge`: extra pods allowed above the replica count. `maxUnavailable`: pods allowed to be unavailable. Both default to 25%.
- `maxUnavailable: 0` with `maxSurge: 1` keeps full capacity and replaces one pod at a time.
- A new pod receives traffic only when its readiness probe passes. A failing rollout stalls instead of taking the old pods down.
- `Recreate` is the other strategy: stop all old pods, then start new ones (downtime).
- Commands: `kubectl set image deployment/web web=<image>`, `kubectl rollout status deployment/web`, `kubectl rollout undo deployment/web`, `kubectl rollout history deployment/web`.
- Kubernetes has no native canary or blue/green. Those need two Deployments and Service or load balancer changes, or an add-on.

### Liveness, readiness, and startup probes

| Probe     | Question                               | Action on failure                                                                   |
| --------- | -------------------------------------- | ----------------------------------------------------------------------------------- |
| Liveness  | Is the container still working?        | The kubelet restarts the container                                                  |
| Readiness | Can the container accept traffic now?  | The pod is removed from Service endpoints. No restart                               |
| Startup   | Has the application finished starting? | Liveness and readiness checks wait. The container is restarted if it never succeeds |

- Probe mechanisms: `httpGet`, `tcpSocket`, `exec`, `grpc`.
- Settings and defaults: `initialDelaySeconds` 0, `periodSeconds` 10, `timeoutSeconds` 1, `failureThreshold` 3, `successThreshold` 1.
- A liveness probe that checks a downstream dependency causes restart loops when the dependency is down. Check dependencies in the readiness probe only.

### IAM for pods: IRSA and EKS Pod Identity

| Property                     | IAM roles for service accounts (IRSA)                                                                         | EKS Pod Identity                                                                                  |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Mechanism                    | Cluster OIDC provider registered in IAM. The SDK calls `sts:AssumeRoleWithWebIdentity` with a projected token | Pod Identity association in the EKS API. The Pod Identity Agent on the node hands out credentials |
| Role trust policy            | Federated principal: the cluster's OIDC provider, with conditions on the service account                      | Service principal `pods.eks.amazonaws.com`, with `sts:AssumeRole` and `sts:TagSession`            |
| Link to the service account  | Annotation `eks.amazonaws.com/role-arn` on the service account                                                | `aws eks create-pod-identity-association` (cluster, namespace, service account, role)             |
| Setup per cluster            | Create an IAM OIDC provider                                                                                   | Install the EKS Pod Identity Agent add-on (built in with Auto Mode)                               |
| Reuse a role across clusters | Trust policy must list each cluster's OIDC provider                                                           | Same trust policy works for every cluster                                                         |
| Fargate and Windows pods     | Supported                                                                                                     | Not supported. Linux EC2 nodes only                                                               |

- Both give credentials to one service account, so pods get least-privilege roles instead of sharing the node role.
- Without either, the SDK falls back to the node's instance profile through IMDS. Restrict IMDS access from pods (hop limit 1).
- AWS SDKs pick up both mechanisms through the default credential chain. No code change is needed. See [Amazon EC2](../compute/ec2.md) for the chain order.

```yaml
apiVersion: v1
kind: ServiceAccount
metadata:
  name: web-sa
  annotations:
    eks.amazonaws.com/role-arn: arn:aws:iam::123456789012:role/web-pod-role
```

### ECR integration

- Reference the image by its ECR URI in the pod spec.
- The kubelet pulls with the node IAM role, which needs ECR read permissions (`AmazonEC2ContainerRegistryReadOnly` or the pull-only policy). No `imagePullSecrets` is needed for ECR in the same account.
- For Fargate pods, the pod execution role pulls the image.
- Cross-account pulls need a repository policy in the owning account.
- Private clusters need the ECR interface endpoints and the S3 gateway endpoint. See [Amazon ECR](ecr.md).

### Logging

- **Control plane logs.** Five types, each enabled per cluster: `api`, `audit`, `authenticator`, `controllerManager`, `scheduler`. They go to CloudWatch Logs in the log group `/aws/eks/<cluster-name>/cluster`. They are off by default.
- **Application logs.** Containers write to stdout and stderr. A node agent (Fluent Bit as a DaemonSet, or the CloudWatch Observability add-on with Container Insights) ships them to CloudWatch Logs.
- **Fargate pods.** A built-in Fluent Bit log router is configured by a ConfigMap named `aws-logging` in the namespace `aws-observability`. The pod execution role needs permission to write to the destination.
- `kubectl logs <pod>` and `kubectl describe pod <pod>` are the first debugging commands.
- See [CloudWatch](../observability/cloudwatch.md).

## Integrations and patterns

- **Load balancing.** AWS Load Balancer Controller creates Application Load Balancers for Ingress and Network Load Balancers for Services. See [ELB and Auto Scaling](../networking/elb-auto-scaling.md).
- **Scaling.** Horizontal Pod Autoscaler changes the replica count. Karpenter or Cluster Autoscaler adds nodes. Auto Mode does node scaling for you.
- **Secrets.** The Secrets Store CSI Driver with the AWS provider mounts Secrets Manager and Parameter Store values as files. Kubernetes Secrets can be envelope-encrypted with a KMS key. See [Secrets Manager and Parameter Store](../security/secrets-manager-parameter-store.md).
- **CI/CD.** CodeBuild builds and pushes the image, then runs `kubectl apply` or `helm upgrade`. CodePipeline has an EKS deploy action (V2 pipelines only) that applies manifests with `kubectl` or a Helm chart. Its role needs an access entry on the cluster.
- **Tracing and metrics.** The ADOT collector or CloudWatch agent runs as a DaemonSet or sidecar. See [X-Ray](../observability/x-ray.md).

## Security

- Two layers of authorization: IAM decides who can call the EKS API and authenticate to the cluster. Kubernetes RBAC decides what they can do inside it. EKS access entries map IAM principals to Kubernetes permissions (the older mechanism is the `aws-auth` ConfigMap).
- The node IAM role is for the kubelet (join the cluster, pull images, networking). Application permissions belong in IRSA or Pod Identity roles.
- The Amazon VPC CNI gives each pod an IP address from the VPC subnets. Security groups for pods are available.
- The API server endpoint can be public, private, or both.

## Monitoring and troubleshooting

| Symptom                                  | Cause                                                                           | Fix                                                                              |
| ---------------------------------------- | ------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Pod `Pending`                            | No node has enough CPU or memory, or no Fargate profile matches                 | Add capacity, fix the namespace or labels                                        |
| `ImagePullBackOff` or `ErrImagePull`     | Wrong image URI or tag, node role lacks ECR permissions, no network path to ECR | Fix the URI, the role, or the endpoints                                          |
| `CrashLoopBackOff`                       | The container starts and exits repeatedly, or the liveness probe keeps failing  | Read `kubectl logs --previous`, fix the app or the probe timing                  |
| Pod `Running` but receives no traffic    | Readiness probe fails, or Service selector does not match pod labels            | Fix the probe or the labels                                                      |
| `OOMKilled`                              | Container exceeded its memory limit                                             | Raise the limit or fix the leak                                                  |
| `AccessDenied` from the AWS SDK in a pod | Pod uses the node role, or the IRSA or Pod Identity role lacks the permission   | Set `serviceAccountName`, fix the annotation or association, fix the role policy |
| Rollout stuck                            | New pods never become ready                                                     | `kubectl rollout undo`, then fix the image or probe                              |
| `kubectl` returns `Unauthorized`         | The IAM principal has no access entry for the cluster                           | Add an access entry and run `aws eks update-kubeconfig`                          |

## DVA-C03 notes

- New in DVA-C03: skill 3.3.2 names "Amazon EKS manifests" and "rolling updates" as examples, and skill 4.2.5 names "liveness and readiness probes". DVA-C02 Version 2.1 already named readiness probes (skill 4.2.8), so only liveness probes are new. EKS was in the DVA-C02 in-scope list, but no DVA-C02 skill named Kubernetes manifests or rolling updates.
- Features that postdate most DVA-C02 material: EKS Pod Identity, EKS Auto Mode, EKS Hybrid Nodes, access entries as the replacement for the `aws-auth` ConfigMap, and extended support for Kubernetes versions.

## Facts and numbers

| Item                                | Value                                                    | Notes                                            |
| ----------------------------------- | -------------------------------------------------------- | ------------------------------------------------ |
| Kubernetes version standard support | 14 months                                                | Then 12 months of extended support at extra cost |
| Rolling update defaults             | `maxSurge` 25%, `maxUnavailable` 25%                     | Kubernetes defaults                              |
| Probe defaults                      | Period 10 seconds, timeout 1 second, failure threshold 3 | Kubernetes defaults                              |
| EKS Pod Identity associations       | 5,000 per cluster                                        | Hard limit                                       |
| EKS Auto Mode node lifetime         | 21 days maximum                                          | Can be reduced                                   |
| Control plane log types             | 5                                                        | Disabled by default                              |

## Exam traps and tips

- **A pod must read from S3 with least privilege.** Create an IAM role and bind it to the pod's service account with IRSA or EKS Pod Identity. Adding the permission to the node role gives it to every pod on the node.
- **The pod runs on Fargate and needs AWS permissions.** IRSA. EKS Pod Identity does not support Fargate pods.
- **A container hangs but the process stays alive.** Liveness probe, which restarts it. A readiness probe only removes it from traffic.
- **An application needs 60 seconds to warm up and must not receive requests before.** Readiness probe (and a startup probe for slow starts). A liveness probe with a short delay would restart it in a loop.
- **Deploy a new image with no downtime.** Deployment with `RollingUpdate`, `maxUnavailable: 0`, and a readiness probe. Roll back with `kubectl rollout undo`.
- **Run Kubernetes pods without managing EC2 nodes.** Fargate profile, or EKS Auto Mode.
- **Expose an HTTP application with path-based routing.** Ingress with the AWS Load Balancer Controller, which creates an Application Load Balancer. A Service of type `LoadBalancer` creates a layer 4 load balancer (a Network Load Balancer with the AWS Load Balancer Controller).
- **The team already uses Kubernetes and wants portability.** EKS. With no Kubernetes requirement, ECS on Fargate is the simpler answer.

## Compared with

| Topic                   | Amazon ECS                                           | Amazon EKS                              |
| ----------------------- | ---------------------------------------------------- | --------------------------------------- |
| Workload definition     | Task definition (JSON)                               | Manifest (YAML): Deployment, Pod        |
| Unit                    | Task                                                 | Pod                                     |
| Long-running controller | Service                                              | Deployment plus Service                 |
| Workload IAM            | Task role                                            | IRSA or EKS Pod Identity                |
| Image pull identity     | Task execution role                                  | Node role or Fargate pod execution role |
| Health checks           | Container `healthCheck`, load balancer health checks | Liveness, readiness, startup probes     |
| Rolling update knobs    | `minimumHealthyPercent`, `maximumPercent`            | `maxUnavailable`, `maxSurge`            |
| Control plane cost      | None                                                 | Per cluster hour                        |

See [ECS and Fargate](ecs-fargate.md) and [Docker basics](docker-basics.md).

## References

- [What is Amazon EKS?](https://docs.aws.amazon.com/eks/latest/userguide/what-is-eks.html)
- [Manage compute resources by using nodes](https://docs.aws.amazon.com/eks/latest/userguide/eks-compute.html)
- [Simplify compute management with AWS Fargate](https://docs.aws.amazon.com/eks/latest/userguide/fargate.html)
- [Automate cluster infrastructure with EKS Auto Mode](https://docs.aws.amazon.com/eks/latest/userguide/automode.html)
- [IAM roles for service accounts](https://docs.aws.amazon.com/eks/latest/userguide/iam-roles-for-service-accounts.html)
- [Learn how EKS Pod Identity grants pods access to AWS services](https://docs.aws.amazon.com/eks/latest/userguide/pod-identities.html)
- [Route application and HTTP traffic with Application Load Balancers](https://docs.aws.amazon.com/eks/latest/userguide/alb-ingress.html)
- [Route TCP and UDP traffic with Network Load Balancers](https://docs.aws.amazon.com/eks/latest/userguide/network-load-balancing.html)
- [Send control plane logs to CloudWatch Logs](https://docs.aws.amazon.com/eks/latest/userguide/control-plane-logs.html)
- [Start AWS Fargate logging for your cluster](https://docs.aws.amazon.com/eks/latest/userguide/fargate-logging.html)
- [Understand the Kubernetes version lifecycle on EKS](https://docs.aws.amazon.com/eks/latest/userguide/kubernetes-versions.html)
- [Configure liveness, readiness and startup probes (Kubernetes documentation)](https://kubernetes.io/docs/tasks/configure-pod-container/configure-liveness-readiness-startup-probes/)
