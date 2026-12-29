---
title: Amazon Route 53
category: networking
subjects: [Amazon Route 53]
outline: ["1.1.3", "3.3.6", "4.2.5"]
priority: low
last_verified: 2026-12-24
---

# Amazon Route 53

Amazon Route 53 is the AWS DNS service. It also registers domains and runs health checks. The developer exam asks about alias records, routing policies, and how DNS shifts traffic during deployments and failover.

## Core concepts

- **Hosted zone.** A container for the records of one domain. A public hosted zone answers queries from the internet. A private hosted zone answers queries only from associated VPCs.
- **Record.** A name, a type, a value, and a TTL, plus a routing policy.
- **Zone apex.** The domain name itself, such as `example.com`, with no subdomain.
- **TTL.** How long resolvers cache an answer. A long TTL lowers query cost and slows down changes.
- **Health check.** A monitor that Route 53 uses to stop returning unhealthy endpoints.

## Features and configuration

### Record types

| Type    | Maps a name to                                          |
| ------- | ------------------------------------------------------- |
| `A`     | An IPv4 address                                         |
| `AAAA`  | An IPv6 address                                         |
| `CNAME` | Another domain name                                     |
| `MX`    | Mail servers                                            |
| `TXT`   | Text, for example domain validation or SPF              |
| `NS`    | The name servers of the zone                            |
| `SOA`   | Administrative data of the zone                         |
| `SRV`   | A service host and port                                 |
| `CAA`   | Certificate authorities allowed to issue for the domain |

### Alias compared with CNAME

| Item                         | Alias record                                                      | CNAME record |
| ---------------------------- | ----------------------------------------------------------------- | ------------ |
| Target                       | Selected AWS resources, or another record in the same hosted zone | Any DNS name |
| Zone apex                    | Allowed                                                           | Not allowed  |
| Query charge                 | Free for AWS resource targets                                     | Charged      |
| TTL                          | Set by Route 53 for AWS resource targets                          | You set it   |
| Record type shown to clients | `A` or `AAAA`                                                     | `CNAME`      |

- Alias targets include CloudFront distributions, Elastic Load Balancing load balancers, API Gateway custom domain names, S3 static website endpoints, Elastic Beanstalk environments, VPC interface endpoints, and Global Accelerator.
- EC2 instances and RDS endpoints are not among the documented alias targets. Route to an EC2 instance with an `A` record and its IP address, and to an RDS endpoint with a `CNAME`.
- Route 53 follows IP address changes of an alias target automatically.

### Routing policies

| Policy            | Behavior                                                                                                                        | Use                                                  |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| Simple            | One record, no health checks                                                                                                    | A single resource                                    |
| Weighted          | Splits traffic by weight (0 to 255). Weight 0 stops traffic to a record, unless every record with a higher weight is unhealthy. | Canary tests, blue/green shifts, A/B tests           |
| Latency           | Returns the Region with the lowest latency for the user                                                                         | Multi-Region applications                            |
| Failover          | Primary while healthy, otherwise secondary                                                                                      | Active-passive disaster recovery                     |
| Geolocation       | By the user's continent, country, or US state                                                                                   | Localized content, legal restrictions                |
| Geoproximity      | By distance to the resource, with a bias to shift traffic                                                                       | Shifting load between Regions                        |
| IP-based          | By the client's CIDR range                                                                                                      | Routing by ISP or known networks                     |
| Multivalue answer | Up to 8 healthy records, chosen at random                                                                                       | Simple client-side load spreading with health checks |

- Route 53 also has a newer AZ-affinity policy that routes to resources in the Availability Zone the query comes from.
- Records in a weighted, latency, failover, or multivalue group share a name and type, and each has a unique set identifier.
- Multivalue answer routing is not a replacement for a load balancer.

### Health checks

- Types: an endpoint (HTTP, HTTPS, or TCP), a calculated check that combines other health checks, and a check on the state of a CloudWatch alarm.
- HTTP and HTTPS checks pass on a `2xx` or `3xx` status code. String matching can also search the response body.
- The request interval is 30 seconds, or 10 seconds at extra cost. The failure threshold defaults to 3 consecutive checks.
- Public health checkers cannot reach a private resource. The classic answer is a health check on a CloudWatch alarm. Route 53 now also has private endpoint health checks that run from inside your VPC.
- Set "evaluate target health" on an alias record to use the health of the target, such as a load balancer, without a separate health check.

### Use with deployments

- **Blue/green.** Run two environments. Move a weighted record from 100/0 to 0/100, or swap the record target. Rollback is a DNS change.
- **Canary.** Give the new environment a small weight, watch metrics, then increase it.
- **Limit.** Resolvers and clients cache answers for the TTL, so a shift is not instant and not exact. Lower the TTL before a cutover. For exact percentages, shift traffic at the load balancer or with CodeDeploy.
- See [deployment strategies](../concepts/deployment-strategies.md).

## Integrations and patterns

- Alias records for [CloudFront](cloudfront.md), [load balancers](elb-auto-scaling.md), and [API Gateway](api-gateway.md) custom domain names.
- Latency records in front of Regional API Gateway endpoints or load balancers in several Regions.
- Failover records with a static S3 website as the secondary target.
- DNS validation records for [ACM](../security/acm-private-ca.md) certificates.
- Private hosted zones for internal service names inside a [VPC](vpc-privatelink.md).

## Security

- IAM actions use the `route53:` prefix, for example `route53:ChangeResourceRecordSets`.
- A private hosted zone needs the VPC settings `enableDnsHostnames` and `enableDnsSupport`.
- DNSSEC signing is available for public hosted zones.

## Monitoring and troubleshooting

- Health check status and metrics are in CloudWatch, in `us-east-1`. Alarms on them can notify through SNS.
- Query logging sends public DNS queries to CloudWatch Logs.
- A DNS change that is not visible is usually a cached answer. Wait for the old TTL to pass.
- A health check that fails on a healthy endpoint is usually blocked by a security group or firewall that does not allow the Route 53 health checker IP ranges.

## DVA-C03 notes

No change. Route 53 is in scope for both DVA-C02 and DVA-C03. Newer features such as IP-based routing and AZ-affinity routing are unlikely to be tested at developer level.

## Facts and numbers

| Item                               | Value                    | Notes                                |
| ---------------------------------- | ------------------------ | ------------------------------------ |
| Weight range                       | 0 to 255                 | Per weighted record                  |
| Multivalue answer records returned | Up to 8                  | Healthy records only                 |
| Health check interval              | 30 s standard, 10 s fast | Fast costs extra                     |
| Failure threshold                  | 3 default                | Consecutive checks                   |
| Recommended TTL with health checks | 60 s or less             | So clients react to failover quickly |
| Hosted zones per account           | 500                      | Adjustable                           |
| Records per hosted zone            | 10,000                   | Adjustable, extra charge above       |

## Exam traps and tips

- **Point `example.com` (the zone apex) at an ALB or CloudFront distribution.** Alias record. A `CNAME` is not allowed at the apex.
- **Send 10% of users to a new version of the application.** Weighted routing with weights such as 90 and 10. Latency and geolocation do not split by percentage.
- **Users should reach the Region that answers fastest.** Latency routing. Geolocation routes by where the user is, not by measured latency.
- **Fail over to a standby Region when the primary is down.** Failover routing with a health check on the primary.
- **A blue/green DNS switch still sends some users to the old environment.** Cached answers. The TTL was too long.
- **Return several IP addresses and skip unhealthy ones without a load balancer.** Multivalue answer routing.

## Compared with

| Need                                           | Route 53                        | Alternative                                                                      |
| ---------------------------------------------- | ------------------------------- | -------------------------------------------------------------------------------- |
| Spread requests across instances in one Region | No, DNS only                    | Elastic Load Balancing                                                           |
| Exact traffic percentages during a deployment  | Approximate, depends on caching | ALB weighted target groups, CodeDeploy, API Gateway canary, Lambda alias weights |
| Cache content near users                       | No                              | CloudFront                                                                       |

## References

- [Choosing a routing policy](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/routing-policy.html)
- [Choosing between alias and non-alias records](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/resource-record-sets-choosing-alias-non-alias.html)
- [Supported DNS record types](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/ResourceRecordTypes.html)
- [Weighted routing](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/routing-policy-weighted.html)
- [Multivalue answer routing](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/routing-policy-multivalue.html)
- [Types of Amazon Route 53 health checks](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/health-checks-types.html)
- [How Route 53 determines whether a health check is healthy](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/dns-failover-determining-health-of-endpoints.html)
- [Quotas for Amazon Route 53](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/DNSLimitations.html)
