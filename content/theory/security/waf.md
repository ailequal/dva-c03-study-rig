---
title: AWS WAF and sensitive data protection
category: security
subjects: [AWS WAF, Amazon CloudWatch Logs, Amazon Macie, Amazon Comprehend]
outline: ["2.2.6"]
priority: low
last_verified: 2026-12-24
---

# AWS WAF and sensitive data protection

AWS WAF is a web application firewall that inspects HTTP and HTTPS requests at layer 7 and allows, blocks, or counts them. Exam questions ask which resources it can protect and which rule type stops a given attack. This file also covers the AWS services that find and mask PII and PHI, for DVA-C03 skill 2.2.6.

## Core concepts

- **Web ACL.** The container of rules that you associate with a resource. Current documentation calls it a "protection pack (web ACL)". The API still uses `WebACL`.
- **Rule.** A statement that matches requests (IP set, country, header, query string, body, size, SQL injection, cross-site scripting, regex) plus an action.
- **Rule group.** A reusable set of rules. You write your own or use managed ones.
- **Rule action.** `Allow`, `Block`, `Count`, `CAPTCHA`, or `Challenge`.
- **Default action.** `Allow` or `Block`, applied when no rule ends the evaluation.
- **Web ACL capacity unit (WCU).** A measure of rule cost. Each rule consumes WCUs.
- **PII and PHI.** Personally identifiable information and protected health information. Data that must be found, masked, and access-limited.

## Features and configuration

### Rule evaluation

- Rules run in priority order, lowest number first.
- `Allow` and `Block` are terminating. `Count` records the match and continues, which makes it the way to test a rule on production traffic.
- A blocked request gets HTTP `403 Forbidden` by default. Custom responses are possible.
- `CAPTCHA` and `Challenge` verify that the client is a real browser.

### Managed rule groups

AWS Managed Rules cover common threats without writing rules: the core rule set (OWASP-style checks), known bad inputs, SQL database, Linux, PHP, and WordPress groups, Amazon IP reputation list, and anonymous IP list. Paid groups add Bot Control and fraud control (account takeover and account creation fraud prevention). AWS Marketplace sellers offer more.

### Rate-based rules

A rate-based rule counts requests per aggregation key and applies its action to keys that exceed the limit.

- Aggregate by source IP, by an IP in a header such as `X-Forwarded-For`, or by custom keys (header, cookie, query argument, and others).
- Evaluation window: 60, 120, 300, or 600 seconds. Default 300.
- Lowest limit: 10 requests per window.
- A scope-down statement limits which requests are counted, for example only `POST /login`.
- The rule action can be anything except `Allow`.
- The limit is approximate. Detection and release can lag by a short time.

Rate-based rules protect an origin from floods and brute-force attempts by one client. API Gateway usage plans throttle per API key and are a different tool.

### Attachable resources

| Resource                                                                                                                       | Scope                                                          |
| ------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------- |
| Amazon CloudFront distribution                                                                                                 | Global. Create the web ACL in `us-east-1` (scope `CLOUDFRONT`) |
| Application Load Balancer                                                                                                      | Regional                                                       |
| Amazon API Gateway REST API stage                                                                                              | Regional                                                       |
| AWS AppSync GraphQL API                                                                                                        | Regional                                                       |
| Amazon Cognito user pool                                                                                                       | Regional                                                       |
| AWS App Runner service, AWS Verified Access instance, Amazon Bedrock AgentCore Gateway, Elastic Load Balancing for Envoy proxy | Regional                                                       |
| AWS Amplify app                                                                                                                | Web ACL in the global CloudFront scope                         |

- A resource has at most one web ACL. A web ACL can protect many resources of its scope.
- Not attachable: Network Load Balancers, EC2 instances, API Gateway HTTP APIs, and S3 buckets directly. Put CloudFront or an ALB in front.
- A Cognito user pool cannot use the account takeover prevention managed rule group (`AWSManagedRulesATPRuleSet`). WAF cannot see PII such as user names or passwords in user pool requests, and managed login requests send no body to WAF.
- A web ACL that is associated with a CloudFront distribution cannot also be associated with another resource type.

### Shield

AWS Shield Standard (automatic, free network-layer DDoS protection) and Shield Advanced are both on the exam's out-of-scope list. Know only that WAF handles layer 7 request filtering and Shield handles DDoS.

### Identifying and masking PII and PHI

DVA-C03 skill 2.2.6 reads "identify, mask, and limit access to sensitive data by using AWS services".

| Service                                                 | What it does                                     | In-scope list                              |
| ------------------------------------------------------- | ------------------------------------------------ | ------------------------------------------ |
| CloudWatch Logs data protection policies                | Detect and mask sensitive data in log events     | Yes (CloudWatch Logs is listed in DVA-C03) |
| Amazon Bedrock Guardrails sensitive information filters | Block or mask PII in model prompts and responses | Yes (Amazon Bedrock is listed)             |
| Amazon Macie                                            | Discover sensitive data in S3 buckets            | Not listed as in scope or out of scope     |
| Amazon Comprehend and Comprehend Medical                | Detect PII or PHI in text through an API         | Not listed as in scope or out of scope     |

- **CloudWatch Logs.** A data protection policy on a log group or on the whole account selects managed data identifiers (credentials, financial data, PII, PHI) or custom ones. Matching data is masked at every egress point: Logs Insights, metric filters, and subscription filters. Only principals with `logs:Unmask` see the original. Detection happens at ingestion, so earlier events are not masked. The `LogEventsWithFindings` metric counts matches.
- **Amazon Macie.** Uses managed and custom data identifiers to scan S3 objects, through automated discovery or discovery jobs, and publishes findings to EventBridge and AWS Security Hub CSPM. It reports. It does not mask or delete.
- **Amazon Comprehend.** `DetectPiiEntities` returns entity types and character offsets, `ContainsPiiEntities` returns labels, and the asynchronous `StartPiiEntitiesDetectionJob` writes redacted copies to S3. English and Spanish only. Comprehend Medical `DetectPHI` finds PHI in clinical text.
- **Limiting access.** Use IAM conditions, KMS key policies, DynamoDB fine-grained access (`dynamodb:LeadingKeys`, `dynamodb:Attributes`), and field-level encryption in CloudFront. The best mask is not logging the value at all.
- **Closed to new customers.** S3 Object Lambda (redact on `GET`) since November 7, 2025, and Amazon SNS message data protection since April 30, 2026 (AWS suggests a Lambda function with Bedrock Guardrails instead). Do not choose them for new designs.
- CloudWatch Logs masking works in both the Standard and the Essentials (formerly Infrequent Access) log classes. An account-level policy and a log group policy can both apply to one log group.

See [AI security](../ai/ai-security.md) for guardrails and [Amazon CloudWatch](../observability/cloudwatch.md) for logging.

## Integrations and patterns

- CloudFront plus WAF at the edge, with the origin (ALB or API Gateway) restricted to CloudFront traffic.
- WAF on an API Gateway REST API stage for IP allow lists, geo blocking, and SQL injection rules, with usage plans for per-client throttling. See [Amazon API Gateway](../networking/api-gateway.md).
- WAF on a Cognito user pool to rate limit sign-in and sign-up endpoints. See [Amazon Cognito](cognito.md).
- Logs to CloudWatch Logs, S3, or Amazon Data Firehose. The destination name must start with `aws-waf-logs-`.

## Security

- Start new rules in `Count`, review the sampled requests and logs, then switch to `Block`.
- Choose how to treat oversize bodies (`Continue`, `Match`, `No match`). Attack payloads can sit beyond the inspected bytes.
- WAF does not replace input validation, parameterized queries, or authentication in the application.

## Monitoring and troubleshooting

- **Clients receive HTTP 403 with no application log entry.** A WAF rule blocked the request before it reached the origin. Check the WAF logs or sampled requests for the terminating rule.
- **Legitimate users blocked by a managed rule.** Override that rule's action to `Count`, or add a scope-down statement.
- **Web ACL not selectable for CloudFront.** It was created with Regional scope. Create it in the global scope (`us-east-1`).
- **`WAFUnavailableEntityException` on association.** The web ACL has not finished propagating. Retry.
- CloudWatch metrics: `AllowedRequests`, `BlockedRequests`, `CountedRequests` per rule and web ACL.

## DVA-C03 notes

- AWS WAF is in the in-scope list of both exams. No exam guide skill names it. It appears as a distractor or as the answer in API protection scenarios.
- Sensitive data handling moved. DVA-C02 Task 2.3 had four skills on it (data classification, sanitizing, application-level masking, multi-tenant access patterns). DVA-C03 has one skill, 2.2.6, and it is tied to AWS services.
- The DVA-C03 in-scope list names Amazon CloudWatch Logs separately. Amazon Macie and Amazon Comprehend are in neither the in-scope nor the out-of-scope list of either exam, so know them at one-sentence level.
- Naming and limits that differ from older material: "protection pack (web ACL)", rate limit minimum of 10, configurable evaluation windows, and the availability changes for S3 Object Lambda and SNS message data protection.

## Facts and numbers

| Item                                                                           | Value                         | Notes                                                                 |
| ------------------------------------------------------------------------------ | ----------------------------- | --------------------------------------------------------------------- |
| Rate-based rule minimum limit                                                  | 10 requests                   | Was 100 in older material                                             |
| Rate-based evaluation window                                                   | 60, 120, 300, or 600 seconds  | Default 300                                                           |
| Rate-based rules per web ACL                                                   | 10                            |                                                                       |
| WCUs per web ACL                                                               | 1,500 included, 5,000 maximum | Extra fee above 1,500. From 2027-02-01, 2,500 included and no WCU fee |
| Body inspection, ALB and AppSync                                               | First 8 KB                    | Default. Fixed for AppSync, configurable up to 64 KB for ALB          |
| Body inspection, CloudFront, API Gateway, Cognito, App Runner, Verified Access | First 16 KB                   | Configurable up to 64 KB                                              |
| Web ACLs per resource                                                          | 1                             |                                                                       |
| Block response                                                                 | HTTP 403                      | Customizable                                                          |
| CloudWatch Logs data protection policy size                                    | 30,720 characters             | One policy per log group                                              |

## Exam traps and tips

- **Block SQL injection or cross-site scripting against an API Gateway REST API or ALB.** AWS WAF with managed rules. Security groups and network ACLs work on IP and port only.
- **One IP address floods a login endpoint.** WAF rate-based rule with a scope-down statement on the path.
- **Block requests from specific countries.** WAF geo match rule, or CloudFront geo restriction.
- **Protect an API behind a Network Load Balancer.** WAF cannot attach to an NLB. Put an ALB or CloudFront in front.
- **Application logs contain email addresses and card numbers.** CloudWatch Logs data protection policy to mask them, and fix the code to stop logging them.
- **Find which S3 buckets hold PII.** Amazon Macie.
- **Redact PII from free text before storing it.** Amazon Comprehend PII detection.

## Compared with

| Need                                                   | Use                              |
| ------------------------------------------------------ | -------------------------------- |
| Filter HTTP requests by content, rate, IP, or country  | AWS WAF                          |
| Allow or deny by IP and port at the instance or subnet | Security groups, network ACLs    |
| Per-client API quotas and throttling with API keys     | API Gateway usage plans          |
| DDoS protection at the network layer                   | AWS Shield (out of scope)        |
| Authenticate callers                                   | Cognito, IAM, Lambda authorizers |

## References

- [What is AWS WAF?](https://docs.aws.amazon.com/waf/latest/developerguide/what-is-aws-waf.html)
- [Resources that you can protect with AWS WAF](https://docs.aws.amazon.com/waf/latest/developerguide/how-aws-waf-works-resources.html)
- [Using rule actions in AWS WAF](https://docs.aws.amazon.com/waf/latest/developerguide/waf-rule-action.html)
- [Using rate-based rule statements in AWS WAF](https://docs.aws.amazon.com/waf/latest/developerguide/waf-rule-statement-type-rate-based.html)
- [Rate-based rule high-level settings](https://docs.aws.amazon.com/waf/latest/developerguide/waf-rule-statement-type-rate-based-high-level-settings.html)
- [AWS Managed Rules rule groups list](https://docs.aws.amazon.com/waf/latest/developerguide/aws-managed-rule-groups-list.html)
- [Oversize web request components in AWS WAF](https://docs.aws.amazon.com/waf/latest/developerguide/waf-oversize-request-components.html)
- [AWS WAF quotas](https://docs.aws.amazon.com/waf/latest/developerguide/limits.html)
- [Associate an AWS WAF web ACL with a Cognito user pool](https://docs.aws.amazon.com/cognito/latest/developerguide/user-pool-waf.html)
- [Help protect sensitive log data with masking (CloudWatch Logs)](https://docs.aws.amazon.com/AmazonCloudWatch/latest/logs/mask-sensitive-log-data.html)
- [What is Amazon Macie?](https://docs.aws.amazon.com/macie/latest/user/what-is-macie.html)
- [Amazon Comprehend PII detection](https://docs.aws.amazon.com/comprehend/latest/dg/how-pii.html)
- [Amazon Comprehend Medical: detect PHI](https://docs.aws.amazon.com/comprehend-medical/latest/dev/textanalysis-phi.html)
- [Amazon Bedrock Guardrails sensitive information filters](https://docs.aws.amazon.com/bedrock/latest/userguide/guardrails-sensitive-filters.html)
- [Transforming objects with S3 Object Lambda (availability change)](https://docs.aws.amazon.com/AmazonS3/latest/userguide/transforming-objects.html)
- [AWS WAF pricing](https://aws.amazon.com/waf/pricing/)
