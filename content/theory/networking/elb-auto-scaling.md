---
title: Elastic Load Balancing and EC2 Auto Scaling
category: networking
subjects: [Elastic Load Balancing, Amazon EC2 Auto Scaling]
outline: ["1.1.3", "2.1.1", "2.2.1", "2.2.2", "3.3.6", "4.2.5", "4.3.1"]
priority: medium
last_verified: 2026-12-24
---

# Elastic Load Balancing and EC2 Auto Scaling

Elastic Load Balancing (ELB) spreads traffic across healthy targets, and Amazon EC2 Auto Scaling keeps the right number of instances running. The exam asks which load balancer fits a scenario, how the application sees the client, how sessions and in-flight requests survive scaling, and which scaling policy or lifecycle feature solves a problem.

## Core concepts

- **Load balancer types.** Application Load Balancer (ALB), Network Load Balancer (NLB), and Gateway Load Balancer (GWLB). The Classic Load Balancer is the previous generation.
- **Listener.** A protocol and port that the load balancer accepts, for example HTTPS on 443.
- **Rule.** A condition and an action on an ALB listener. Rules are evaluated in priority order. The default rule runs last.
- **Target group.** A set of targets plus the health check that decides which of them receive traffic. Target types are `instance`, `ip`, `lambda` (ALB only), and `alb` (NLB only).
- **Auto Scaling group (ASG).** A group of EC2 instances with a minimum, maximum, and desired capacity, spread over Availability Zones in one Region.
- **Launch template.** The instance configuration an ASG launches: AMI, instance type, key pair, security groups, user data, IAM instance profile.
- **Scaling policy.** A rule that changes the desired capacity.

### Load balancer comparison

| Item                              | ALB                                                 | NLB                                                         | GWLB                                              |
| --------------------------------- | --------------------------------------------------- | ----------------------------------------------------------- | ------------------------------------------------- |
| OSI layer                         | 7                                                   | 4                                                           | 3                                                 |
| Protocols                         | HTTP, HTTPS, gRPC, WebSocket                        | TCP, UDP, TLS                                               | All IP traffic, GENEVE on port 6081 to appliances |
| Target types                      | `instance`, `ip`, `lambda`                          | `instance`, `ip`, `alb`                                     | `instance`, `ip`                                  |
| Routing                           | Host, path, header, method, query string, source IP | Port and protocol, flow hash                                | Flow hash to an appliance                         |
| Static IP per AZ                  | No                                                  | Yes, Elastic IP optional                                    | No                                                |
| Client IP at the target           | `X-Forwarded-For` header                            | Preserved, or Proxy Protocol v2                             | Preserved                                         |
| Cross-zone load balancing default | On                                                  | Off                                                         | Off                                               |
| TLS termination                   | HTTPS listener                                      | TLS listener                                                | No                                                |
| Typical use                       | Web apps, microservices, containers                 | High throughput, static IPs, non-HTTP, PrivateLink services | Third-party firewalls and inspection appliances   |

## Features and configuration

### Target groups and health checks

- The load balancer sends requests only to targets that pass the health check.
- ALB health check defaults: protocol HTTP, path `/`, interval 30 seconds, timeout 5 seconds, healthy threshold 5, unhealthy threshold 2, success code `200`.
- Target states: `initial`, `healthy`, `unhealthy`, `draining`, `unused`, `unavailable`.
- If every target in a target group is unhealthy, the ALB routes to all of them.
- Routing algorithms on an ALB target group: round robin (default), least outstanding requests, weighted random.
- Slow start mode ramps up traffic to a new target. It works only with round robin.

### Listener rules

- Conditions: `host-header`, `path-pattern`, `http-header`, `http-request-method`, `query-string`, `source-ip`.
- Actions: `forward`, `redirect`, `fixed-response`, `authenticate-cognito`, `authenticate-oidc`, `jwt-validation`.
- A `forward` action can split traffic across target groups by weight. This supports blue/green and canary releases (see [deployment strategies](../concepts/deployment-strategies.md)).
- A `redirect` action is the standard way to send HTTP to HTTPS.

```bash
aws elbv2 create-rule \
  --listener-arn <listener-arn> \
  --priority 10 \
  --conditions Field=path-pattern,Values='/api/*' \
  --actions Type=forward,TargetGroupArn=<target-group-arn>
```

### Sticky sessions

- Stickiness binds a client to one target. Configure it on the target group.
- **Duration-based.** The ALB creates the cookie `AWSALB`. Set `stickiness.type` to `lb_cookie` and `stickiness.lb_cookie.duration_seconds` from 1 second to 7 days.
- **Application-based.** The application sets its own cookie. Set `stickiness.type` to `app_cookie` and name the cookie. The ALB adds the cookie `AWSALBAPP`.
- The ALB also sends `AWSALBCORS` for cross-origin requests.
- An NLB uses source IP stickiness, not cookies.
- Stickiness can overload some targets and loses sessions when a target is terminated. A shared session store such as [ElastiCache](../database/elasticache.md) or [DynamoDB](../database/dynamodb.md) is the stateless alternative.

### Cross-zone load balancing

- On: each load balancer node spreads traffic over all registered targets in all enabled zones.
- Off: each node sends traffic only to targets in its own zone. Zones with fewer targets get more load per target.
- ALB: always on at the load balancer level. You can turn it off for a target group.
- NLB and GWLB: off by default.

### Connection draining (deregistration delay)

- When a target deregisters, the load balancer stops sending new requests and lets in-flight requests finish. The target state is `draining`.
- The default is 300 seconds. The attribute is `deregistration_delay.timeout_seconds`, from 0 to 3600.
- Set it to at least the longest request time. Lower it for short requests to make deployments and scale-in faster.

### Forwarded headers

| Header              | Content                                       |
| ------------------- | --------------------------------------------- |
| `X-Forwarded-For`   | Client IP address, with any proxies appended  |
| `X-Forwarded-Proto` | Protocol the client used (`http` or `https`)  |
| `X-Forwarded-Port`  | Port the client connected to                  |
| `X-Amzn-Trace-Id`   | Trace identifier that the ALB adds or updates |

- An ALB terminates the client connection, so the target sees the load balancer's private IP as the source. Read the client IP from `X-Forwarded-For`.
- An NLB adds no headers. It preserves the client IP, or passes it in Proxy Protocol v2.

### TLS termination and SNI

- An ALB HTTPS listener or NLB TLS listener decrypts traffic with a certificate from [ACM](../security/acm-private-ca.md) (in the same Region as the load balancer) or IAM.
- A listener has one default certificate and an optional certificate list. With Server Name Indication (SNI), the load balancer picks the certificate that matches the host name, so one listener serves many domains.
- For encryption to the target, use an HTTPS target group on an ALB, or a TCP listener on an NLB to pass TLS through to the target.
- A security policy sets the allowed TLS versions and ciphers.

### ALB with Lambda targets

- Register one function in a target group of type `lambda`. Grant `lambda:InvokeFunction` to the principal `elasticloadbalancing.amazonaws.com`.
- The request body and the response are each limited to 1 MB.
- Turn on `lambda.multi_value_headers.enabled` to receive and return repeated headers and query parameters as arrays.
- Health checks are off by default for Lambda targets.

```json
{
  "statusCode": 200,
  "statusDescription": "200 OK",
  "isBase64Encoded": false,
  "headers": { "Content-Type": "application/json" },
  "body": "{\"message\":\"ok\"}"
}
```

### ALB authentication with Cognito or OIDC

- The `authenticate-cognito` and `authenticate-oidc` actions sign users in before the request reaches the target. They work only on HTTPS listeners.
- `OnUnauthenticatedRequest` is `authenticate` (redirect to the identity provider), `allow`, or `deny` (return `401`).
- The ALB keeps the session in the cookie `AWSELBAuthSessionCookie`. The default session timeout is 7 days.
- The target receives `x-amzn-oidc-data` (user claims as a JWT signed by the ALB), `x-amzn-oidc-accesstoken`, and `x-amzn-oidc-identity`. Verify the signature of `x-amzn-oidc-data` before trusting the claims.
- The [Cognito](../security/cognito.md) app client needs a client secret, the authorization code grant, and the callback URL `https://<domain>/oauth2/idpresponse`.
- The `jwt-validation` action checks a bearer JWT for service-to-service calls, with no user redirect.

### Auto Scaling groups and launch templates

- The ASG replaces unhealthy instances and balances instances across zones.
- Health check sources: EC2 status checks (always on), Elastic Load Balancing (opt-in), EBS, and custom checks.
- The health check grace period delays health checks on a new instance. It is 300 seconds by default in the console and 0 with the CLI or SDK.
- Launch templates are versioned. An ASG can reference `$Latest`, `$Default`, or a version number. Mixed instance types and Spot with On-Demand need a launch template.
- Launch configurations are legacy and immutable. Accounts created on or after October 1, 2024 cannot create them.
- Attach target groups to the ASG. It registers new instances and deregisters terminating ones.

### Scaling policies

| Policy          | Trigger                                                                   | Use                                                |
| --------------- | ------------------------------------------------------------------------- | -------------------------------------------------- |
| Target tracking | Keeps a metric at a target value. Creates its own CloudWatch alarms.      | Default choice. Example: average CPU at 50%.       |
| Step scaling    | Your CloudWatch alarm, with adjustments sized by the breach               | Different reactions to small and large breaches    |
| Simple scaling  | Your CloudWatch alarm, one adjustment, then a cooldown                    | Legacy. AWS recommends against it.                 |
| Scheduled       | A time or cron expression that sets minimum, maximum, or desired capacity | Known peaks                                        |
| Predictive      | A forecast from up to 14 days of metric history                           | Daily or weekly cycles, slow-starting applications |

- Predefined target tracking metrics: `ASGAverageCPUUtilization`, `ASGAverageNetworkIn`, `ASGAverageNetworkOut`, `ALBRequestCountPerTarget`.
- To scale on something else, such as SQS queue backlog per instance, publish a custom CloudWatch metric.
- Predictive scaling needs at least 24 hours of data, forecasts 48 hours ahead, and starts in forecast-only mode.
- With several target tracking policies, the ASG scales out if any policy asks for it and scales in only when all of them agree.

```bash
aws autoscaling put-scaling-policy \
  --auto-scaling-group-name web-asg \
  --policy-name cpu50 \
  --policy-type TargetTrackingScaling \
  --target-tracking-configuration '{"PredefinedMetricSpecification":{"PredefinedMetricType":"ASGAverageCPUUtilization"},"TargetValue":50.0}'
```

### Cooldown and instance warmup

- The default cooldown is 300 seconds. It applies to simple scaling policies: after a scaling activity, the ASG waits before the next one.
- Target tracking and step scaling do not wait for the cooldown. They use the instance warmup, the time before a new instance's metrics count toward the group.
- Set the default instance warmup on the group. It is not enabled by default.

### Lifecycle hooks

- A lifecycle hook pauses an instance in `Pending:Wait` (launch) or `Terminating:Wait` (terminate) so that you can run a custom action.
- Transitions are `autoscaling:EC2_INSTANCE_LAUNCHING` and `autoscaling:EC2_INSTANCE_TERMINATING`.
- Uses: install software or register with a service before traffic arrives, upload logs or drain work before termination.
- The ASG sends an event to [EventBridge](../integration/eventbridge.md). A hook can also notify SNS or SQS.
- Finish with `CompleteLifecycleAction` and the result `CONTINUE` or `ABANDON`. Extend the wait with `RecordLifecycleActionHeartbeat`.
- The default timeout is 1 hour. The maximum wait is 48 hours or 100 times the heartbeat timeout, whichever is smaller.

```bash
aws autoscaling complete-lifecycle-action \
  --auto-scaling-group-name web-asg \
  --lifecycle-hook-name install-agent \
  --instance-id i-0123456789abcdef0 \
  --lifecycle-action-result CONTINUE
```

### Instance refresh

- An instance refresh replaces the instances in an ASG in batches after you change the launch template, for example to a new AMI.
- Start it with `StartInstanceRefresh` (`aws autoscaling start-instance-refresh`).
- `MinHealthyPercentage` defaults to 90. At 100, the ASG launches new instances before it terminates old ones.
- Options: checkpoints (pause at a percentage), skip matching (leave instances that already match), bake time, and auto rollback (off by default).

## Integrations and patterns

- **Web tier.** An ALB in public subnets, instances in private subnets in an ASG, with the ASG health check type set to ELB.
- **Containers.** An ALB in front of [ECS and Fargate](../containers/ecs-fargate.md) services: `ip` targets for tasks in `awsvpc` network mode (always the case on Fargate), or `instance` targets with dynamic host port mapping for EC2 tasks in bridge mode.
- **Deployments.** [CodeDeploy](../developer-tools/codedeploy.md) blue/green shifts an ALB or NLB between target groups. [Elastic Beanstalk](../compute/elastic-beanstalk.md) manages the load balancer and ASG for you.
- **Queue workers.** An ASG scales on SQS backlog per instance with a custom metric and target tracking (see [SQS](../integration/sqs.md)).
- **DNS.** A [Route 53](route-53.md) alias record points a domain, including the zone apex, at the load balancer.
- **Private services.** An NLB is the front end of a PrivateLink endpoint service (see [VPC and PrivateLink](vpc-privatelink.md)).

## Security

- An ALB has security groups. Allow the ALB security group as the source in the target security group, so that targets accept traffic only from the load balancer.
- An NLB can have security groups. A GWLB cannot.
- Attach an [AWS WAF](../security/waf.md) web ACL to an ALB. WAF does not attach to an NLB.
- Use ACM certificates for HTTPS and TLS listeners. ACM renews the certificates it issues.
- Instances get AWS permissions from the IAM instance profile in the launch template (see [IAM](../security/iam.md)).
- ALB mutual TLS verifies client certificates against a trust store.

## Monitoring and troubleshooting

- **ALB metrics.** `RequestCount`, `TargetResponseTime`, `HealthyHostCount`, `UnHealthyHostCount`, `HTTPCode_ELB_5XX_Count` (generated by the load balancer), `HTTPCode_Target_5XX_Count` (generated by the target).
- **Access logs.** Off by default. Delivered to S3. Each entry has the client IP, latencies, request path, and status codes.
- **ASG activity.** `aws autoscaling describe-scaling-activities` shows why an instance launched, failed, or terminated.

| ALB code | Cause                                                                                                                          | Fix                                                                                 |
| -------- | ------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------- |
| `502`    | Target closed the connection, sent a malformed response, or a Lambda target returned an error, a bad format, or more than 1 MB | Check target logs, keep-alive settings, and the Lambda response format              |
| `503`    | The target group has no registered targets                                                                                     | Register targets, check the ASG                                                     |
| `504`    | The target did not answer before the idle timeout, or the connection could not be made                                         | Speed up the target, raise the idle timeout, check security groups and network ACLs |
| `460`    | The client closed the connection before the idle timeout                                                                       | Raise the client timeout                                                            |
| `561`    | Authentication failed with the identity provider                                                                               | Check the IdP configuration                                                         |

- **Instances launch and are terminated in a loop.** The health check fails before the application is ready. Raise the health check grace period or fix the health check path.
- **Unhealthy at the ALB but not replaced.** The ASG uses only EC2 status checks. Turn on the ELB health check type.

## DVA-C03 notes

- Elastic Load Balancing is in scope for both DVA-C02 and DVA-C03. No change in scope.
- DVA-C03 Skill 4.3.1 names Amazon EC2 Auto Scaling as a concurrency concept. Skill 4.2.5 covers application health checks.
- Changes from older study material: launch configurations are closed to new accounts, NLBs support security groups and a configurable TCP idle timeout, and ALBs have a `jwt-validation` action.

## Facts and numbers

| Item                                        | Value                            | Notes                                          |
| ------------------------------------------- | -------------------------------- | ---------------------------------------------- |
| Deregistration delay                        | 300 s default, 0 to 3600 s       | Per target group                               |
| ALB idle timeout                            | 60 s default                     | Configurable                                   |
| NLB TCP idle timeout                        | 350 s default, 60 to 6000 s      | Fixed at 350 s for TLS listeners               |
| ALB health check interval                   | 30 s default, 5 to 300 s         | Timeout 5 s default, 2 to 120 s                |
| ALB health check thresholds                 | Healthy 5, unhealthy 2           | Each 2 to 10                                   |
| Sticky session duration                     | 1 second to 7 days               | Duration-based cookie                          |
| ALB Lambda target payload                   | 1 MB request body, 1 MB response | Hard limit                                     |
| Rules per ALB                               | 100                              | Adjustable, default rules excluded             |
| Certificates per ALB                        | 25                               | Adjustable, default certificate excluded       |
| ALB authentication session timeout          | 7 days default                   | As low as 1 second                             |
| Default cooldown                            | 300 s                            | Simple scaling                                 |
| Health check grace period                   | 300 s console, 0 s CLI and SDK   | Per ASG                                        |
| Lifecycle hook timeout                      | 1 hour default                   | Global maximum 48 hours                        |
| Instance refresh minimum healthy percentage | 90                               | Default without an instance maintenance policy |
| Lifecycle hooks per ASG                     | 50                               | Hard limit                                     |
| Scaling policies per ASG                    | 50                               | Hard limit                                     |

## Exam traps and tips

- **Application logs show the load balancer IP for every request.** Read `X-Forwarded-For` behind an ALB. Behind an NLB, use client IP preservation or Proxy Protocol.
- **Users are logged out when instances scale in.** Move session state to ElastiCache or DynamoDB. Sticky sessions are the weaker answer because the target can still disappear.
- **Requests fail during deployments or scale-in.** Set the deregistration delay to cover the longest request.
- **Clients must allow-list fixed IP addresses.** NLB with Elastic IPs. An ALB has no static IP.
- **Several HTTPS domains on one load balancer.** One ALB listener with several certificates and SNI.
- **Authenticate users with a corporate OIDC provider with no application code.** ALB `authenticate-oidc` on an HTTPS listener. The application reads `x-amzn-oidc-data`.
- **Keep average CPU near 60%.** Target tracking. Step scaling needs you to manage alarms.
- **Load rises every weekday at 9:00.** Scheduled scaling, or predictive scaling for a learned pattern.
- **Run a script before a new instance takes traffic, or save logs before termination.** Lifecycle hook. User data alone cannot hold the instance out of service.
- **Roll out a new AMI to a running group.** New launch template version, then an instance refresh.
- **ALB in front of Lambda returns `502`.** The function response is not in the ALB format or is over 1 MB.
- **`503` from the ALB.** No registered targets. `504` is a slow target or a blocked connection.

## Compared with

| Item                                               | ALB with Lambda target                                                          | API Gateway with Lambda              |
| -------------------------------------------------- | ------------------------------------------------------------------------------- | ------------------------------------ |
| Payload limit                                      | 1 MB                                                                            | 10 MB                                |
| Timeout                                            | Lambda function timeout. The ALB waits until the function responds or times out | 29 s integration timeout by default  |
| Request validation, usage plans, API keys, caching | No                                                                              | Yes (REST API)                       |
| Authentication                                     | Cognito, OIDC, JWT validation                                                   | IAM, Cognito, Lambda authorizer, JWT |
| Pricing basis                                      | Per hour plus capacity units                                                    | Per request                          |

See [API Gateway](api-gateway.md) for the API side.

## References

- [How Elastic Load Balancing works](https://docs.aws.amazon.com/elasticloadbalancing/latest/userguide/how-elastic-load-balancing-works.html)
- [Quotas for Application Load Balancers](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/load-balancer-limits.html)
- [Health checks for Application Load Balancer target groups](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/target-group-health-checks.html)
- [Edit target group attributes for an Application Load Balancer](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/edit-target-group-attributes.html)
- [Condition types for listener rules](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/rule-condition-types.html)
- [Action types for listener rules](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/rule-action-types.html)
- [HTTP headers and Application Load Balancers](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/x-forwarded-headers.html)
- [Use Lambda functions as targets of an Application Load Balancer](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/lambda-functions.html)
- [Authenticate users using an Application Load Balancer](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/listener-authenticate-users.html)
- [SSL certificates for your Application Load Balancer](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/https-listener-certificates.html)
- [Troubleshoot your Application Load Balancers](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/load-balancer-troubleshooting.html)
- [Network Load Balancers](https://docs.aws.amazon.com/elasticloadbalancing/latest/network/network-load-balancers.html)
- [What is a Gateway Load Balancer](https://docs.aws.amazon.com/elasticloadbalancing/latest/gateway/introduction.html)
- [Target tracking scaling policies for Amazon EC2 Auto Scaling](https://docs.aws.amazon.com/autoscaling/ec2/userguide/as-scaling-target-tracking.html)
- [Scaling cooldowns for Amazon EC2 Auto Scaling](https://docs.aws.amazon.com/autoscaling/ec2/userguide/ec2-auto-scaling-scaling-cooldowns.html)
- [Amazon EC2 Auto Scaling lifecycle hooks](https://docs.aws.amazon.com/autoscaling/ec2/userguide/lifecycle-hooks.html)
- [How an instance refresh works](https://docs.aws.amazon.com/autoscaling/ec2/userguide/instance-refresh-overview.html)
- [How predictive scaling works](https://docs.aws.amazon.com/autoscaling/ec2/userguide/predictive-scaling-policy-overview.html)
- [Auto Scaling launch configurations](https://docs.aws.amazon.com/autoscaling/ec2/userguide/launch-configurations.html)
- [Quotas for Amazon EC2 Auto Scaling](https://docs.aws.amazon.com/autoscaling/ec2/userguide/ec2-auto-scaling-quotas.html)
