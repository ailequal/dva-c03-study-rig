---
title: AWS Identity and Access Management (IAM)
category: security
subjects: [AWS IAM, IAM Access Analyzer, IAM Identity Center]
outline: ["2.1.2", "2.1.3", "2.1.5", "2.1.6", "2.1.7"]
priority: high
last_verified: 2026-12-24
---

# AWS Identity and Access Management (IAM)

IAM controls who can call which AWS API action on which resource. Every request to AWS is authenticated (who is calling) and then authorized (is the call allowed) against a set of JSON policies. Exam questions give a policy or an `AccessDenied` symptom and ask which statement, policy type, or role setup makes the call succeed with the least privilege.

## Core concepts

- **Principal.** The entity that makes a request: the account root user, an IAM user, an IAM role session, a federated principal, or an AWS service.
- **IAM user.** A long-lived identity inside one account. It can have a console password and up to two access keys.
- **IAM group.** A collection of IAM users. A group is not a principal. You cannot name a group in a resource-based policy or a trust policy.
- **IAM role.** An identity without long-term credentials. A principal assumes it through [AWS STS](sts.md) and receives temporary credentials.
- **Service principal.** An AWS service identifier such as `lambda.amazonaws.com`, used in trust policies and resource-based policies.
- **Policy.** A JSON document with statements that allow or deny actions on resources, optionally under conditions.
- **Identity-based policy.** A policy attached to a user, group, or role.
- **Resource-based policy.** A policy attached to a resource (S3 bucket, SQS queue, KMS key, Lambda function, IAM role trust policy). It has a `Principal` element.
- **Request context.** The principal, action, resource, and condition key values that AWS collects for each request and matches against policies.
- **Implicit deny.** The default result when no statement allows the request.
- **Explicit deny.** A statement with `"Effect": "Deny"` that matches the request. It always wins.

IAM is a global service. Changes are eventually consistent, so a new role or policy can take a few seconds to work everywhere.

## Features and configuration

### Policy types

| Policy type                        | Attached to                       | Grants permissions | Role in evaluation                                    |
| ---------------------------------- | --------------------------------- | ------------------ | ----------------------------------------------------- |
| Identity-based (managed or inline) | User, group, role                 | Yes                | Allows or denies for the identity                     |
| Resource-based                     | Resource                          | Yes                | Allows or denies for the named principal              |
| Permissions boundary               | User or role                      | No                 | Caps what identity-based policies can allow           |
| Service control policy (SCP)       | Organization root, OU, or account | No                 | Caps what principals in member accounts can do        |
| Resource control policy (RCP)      | Organization root, OU, or account | No                 | Caps what can be done to resources in member accounts |
| Session policy                     | Passed when a session is created  | No                 | Caps the session's permissions                        |

Notes that questions depend on:

- SCPs and permissions boundaries never grant access. A principal still needs an `Allow` in an identity-based or resource-based policy.
- SCPs do not apply to the management account, and they do not restrict service-linked roles. They do restrict the root user of member accounts.
- A permissions boundary is a managed policy that you set on a user or role (not on a group). The effective permissions are the intersection of the identity-based policies and the boundary.
- A session policy is passed in `AssumeRole`, `AssumeRoleWithSAML`, `AssumeRoleWithWebIdentity`, or `GetFederationToken`. The session gets the intersection of the role's policies and the session policy.
- RCPs were added in November 2024. They are an AWS Organizations feature and are unlikely to be the focus of a developer question.

### Policy evaluation logic

AWS evaluates a request inside one account in this order:

1. Start with an implicit deny.
2. Evaluate every applicable policy. If any statement is an explicit `Deny`, the result is deny. Stop.
3. If the account is in an organization, the RCPs and the SCPs must each allow the action. If not, deny.
4. If a resource-based policy allows the request, the result can be allow at this step (see the rules below).
5. An identity-based policy must allow the action. If not, deny.
6. If a permissions boundary is set, it must allow the action. If not, deny.
7. If a session policy was passed, it must allow the action. If not, deny.
8. Allow.

Short form: explicit deny, then allow, otherwise implicit deny.

Same account, identity-based plus resource-based policy:

- An `Allow` in either the identity-based policy or the resource-based policy is enough.
- Exceptions: IAM role trust policies and KMS key policies must allow the principal explicitly. An IAM policy alone is not enough for those two.
- A resource-based policy that names an IAM user ARN or a role session ARN directly is not limited by an implicit deny in a permissions boundary or session policy. A resource-based policy that names the role ARN is limited by them.

Cross-account:

- AWS evaluates the request twice, once in each account. Both must allow.
- The resource-based policy in the trusting account must allow the external principal, and an identity-based policy in the trusted account must allow the action on that resource.
- Naming the other account as principal (`arn:aws:iam::111122223333:root`) delegates the decision to that account. Its administrators must still grant the permission to a specific user or role.
- Services whose resources have no resource-based policy need a role in the resource account that the caller assumes.

### Policy document structure

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "ReadOrdersTable",
      "Effect": "Allow",
      "Action": ["dynamodb:GetItem", "dynamodb:Query"],
      "Resource": [
        "arn:aws:dynamodb:eu-west-1:111122223333:table/Orders",
        "arn:aws:dynamodb:eu-west-1:111122223333:table/Orders/index/*"
      ]
    },
    {
      "Sid": "DenyUnencryptedTransport",
      "Effect": "Deny",
      "Action": "s3:*",
      "Resource": "arn:aws:s3:::amzn-s3-demo-bucket/*",
      "Condition": { "Bool": { "aws:SecureTransport": "false" } }
    }
  ]
}
```

- `Version`: use `2012-10-17`. Policy variables work only with this version.
- `Sid`: optional statement ID.
- `Effect`: `Allow` or `Deny`.
- `Principal`: only in resource-based policies and trust policies. Never in identity-based policies.
- `Action` or `NotAction`: service prefix plus API action, with wildcards (`s3:Get*`).
- `Resource` or `NotResource`: ARNs. Format is `arn:partition:service:region:account-id:resource`.
- `Condition`: optional tests on context keys.

Bucket-level actions (`s3:ListBucket`) need the bucket ARN. Object-level actions (`s3:GetObject`) need `bucket/*`. A policy with only one of the two is a common wrong answer.

### Conditions and common condition keys

A condition block is `"Condition": { "<operator>": { "<key>": "<value>" } }`.

- Operators: `StringEquals`, `StringLike`, `ArnLike`, `IpAddress`, `NotIpAddress`, `Bool`, `NumericLessThan`, `DateGreaterThan`, `Null`.
- Add `IfExists` to an operator (`BoolIfExists`) so that the test passes when the key is absent.
- `ForAllValues:` and `ForAnyValue:` prefix operators for multivalued keys such as `aws:TagKeys`.
- Several values for one key are combined with OR. Several keys or several operators are combined with AND.

| Condition key                                          | Use                                                                           |
| ------------------------------------------------------ | ----------------------------------------------------------------------------- |
| `aws:SourceIp`                                         | Restrict to public IP ranges. Not present for requests through a VPC endpoint |
| `aws:SourceVpce`, `aws:SourceVpc`                      | Restrict to a VPC endpoint or VPC                                             |
| `aws:SecureTransport`                                  | Require HTTPS (TLS)                                                           |
| `aws:MultiFactorAuthPresent`, `aws:MultiFactorAuthAge` | Require MFA, or recent MFA                                                    |
| `aws:RequestedRegion`                                  | Restrict the Region of the call                                               |
| `aws:PrincipalOrgID`                                   | Allow only principals from your organization                                  |
| `aws:PrincipalArn`, `aws:PrincipalAccount`             | Match the calling principal                                                   |
| `aws:PrincipalTag/key`                                 | Tag on the calling principal or session                                       |
| `aws:ResourceTag/key`                                  | Tag on the target resource                                                    |
| `aws:RequestTag/key`, `aws:TagKeys`                    | Tags passed in the request                                                    |
| `aws:SourceArn`, `aws:SourceAccount`                   | Limit which resource a service acts for (confused deputy protection)          |
| `aws:CurrentTime`                                      | Time window                                                                   |

Services add their own keys, for example `s3:prefix`, `dynamodb:LeadingKeys`, `kms:ViaService`, `iam:PassedToService`, `sts:ExternalId`.

### Policy variables

Variables are replaced with request context values at evaluation time. They let one policy serve many principals.

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": "s3:ListBucket",
      "Resource": "arn:aws:s3:::amzn-s3-demo-bucket",
      "Condition": { "StringLike": { "s3:prefix": ["home/${aws:username}/*"] } }
    },
    {
      "Effect": "Allow",
      "Action": ["s3:GetObject", "s3:PutObject"],
      "Resource": "arn:aws:s3:::amzn-s3-demo-bucket/home/${aws:username}/*"
    }
  ]
}
```

- `${aws:username}`: the IAM user name. It is not set for role sessions.
- `${aws:userid}`: the unique ID. For a role session it is `role-id:session-name`.
- `${aws:PrincipalTag/team}`: a tag on the principal.
- `${cognito-identity.amazonaws.com:sub}`: the identity ID from a Cognito identity pool (see [Amazon Cognito](cognito.md)).
- Variables work in the `Resource` element and in condition values, and only with `"Version": "2012-10-17"`.

### Managed and inline policies

| Property                   | AWS managed    | Customer managed              | Inline                       |
| -------------------------- | -------------- | ----------------------------- | ---------------------------- |
| Created by                 | AWS            | You                           | You                          |
| Reusable across identities | Yes            | Yes                           | No, embedded in one identity |
| Editable                   | No             | Yes                           | Yes                          |
| Versioning                 | AWS updates it | Up to 5 versions, one default | None                         |
| Deleted with the identity  | No             | No                            | Yes                          |

Use customer managed policies by default. Use an inline policy when the policy must never be attached to another identity by mistake. AWS managed policies are a starting point and are usually broader than least privilege.

### Roles and trust policies

A role has two policies: a trust policy (who can assume it) and one or more permissions policies (what the session can do).

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Principal": { "Service": "lambda.amazonaws.com" },
      "Action": "sts:AssumeRole"
    }
  ]
}
```

- For a cross-account role the principal is `{ "AWS": "arn:aws:iam::111122223333:role/ci-deployer" }` or the account root ARN.
- For OIDC or SAML federation the principal is `{ "Federated": "<provider ARN>" }` and the action is `sts:AssumeRoleWithWebIdentity` or `sts:AssumeRoleWithSAML`.
- A role session has a maximum session duration from 1 hour to 12 hours. The default is 1 hour.
- A user who switches to a role gives up the original permissions for the length of the session.

Role types:

- **Service role.** A role that a service assumes for you, for example a Lambda execution role or a CodeBuild service role. You create and edit it.
- **Service-linked role.** A role predefined by a service, named `AWSServiceRoleFor<Service>`. You cannot edit its permissions. Creating one needs `iam:CreateServiceLinkedRole`. You can delete it only after you delete the resources that use it.

### iam:PassRole

To give a role to a service (set a Lambda execution role, an ECS task role, an EC2 instance profile, a CloudFormation service role), the caller needs `iam:PassRole` on that role. It is a permission, not an API call, so it does not appear in CloudTrail as an event.

```json
{
  "Effect": "Allow",
  "Action": "iam:PassRole",
  "Resource": "arn:aws:iam::111122223333:role/app-lambda-*",
  "Condition": {
    "StringEquals": { "iam:PassedToService": "lambda.amazonaws.com" }
  }
}
```

Without this restriction, a user with `lambda:CreateFunction` and `iam:PassRole` on `*` could attach an administrator role to a function and escalate privileges. A role can be passed only to a service in the same account.

### Instance profiles

An instance profile is the container that hands a role to an EC2 instance. It holds exactly one role. The console creates it with the same name as the role. With the CLI you create it yourself:

```bash
aws iam create-instance-profile --instance-profile-name app-profile
aws iam add-role-to-instance-profile --instance-profile-name app-profile --role-name app-role
aws ec2 associate-iam-instance-profile --instance-id i-0abc1234 \
  --iam-instance-profile Name=app-profile
```

The SDK reads the temporary credentials from the instance metadata service (IMDS) and refreshes them automatically. See [Amazon EC2](../compute/ec2.md).

### Access keys and rotation

- An access key is an access key ID (starts with `AKIA`) plus a secret access key. Temporary keys from STS start with `ASIA` and come with a session token.
- The secret access key is shown only at creation. If it is lost, create a new key.
- A user can have at most two access keys, which makes rotation without downtime possible.

```bash
aws iam create-access-key --user-name deploy-bot
aws iam get-access-key-last-used --access-key-id AKIAIOSFODNN7EXAMPLE
aws iam update-access-key --user-name deploy-bot \
  --access-key-id AKIAIOSFODNN7EXAMPLE --status Inactive
aws iam delete-access-key --user-name deploy-bot --access-key-id AKIAIOSFODNN7EXAMPLE
```

Rotation order: create the second key, update the applications, confirm the old key is unused, set it to `Inactive`, then delete it.

Prefer roles to access keys: instance profiles on EC2, execution roles on Lambda, task roles on ECS, IAM Roles Anywhere or OIDC federation outside AWS. The SDK and CLI sign each request with Signature Version 4. See [AWS CLI and SDKs](../developer-tools/cli-sdk.md) for the credential provider chain.

### MFA

- IAM users and the root user can register up to 8 MFA devices: passkeys or security keys (FIDO), virtual authenticator apps (TOTP), and hardware TOTP tokens.
- MFA is now required for the root user of every account type.
- To require MFA for API calls, add a condition. Long-term access keys never carry the MFA key, so the caller must first get temporary credentials with `sts:GetSessionToken` or `sts:AssumeRole` and pass `SerialNumber` and `TokenCode`. Only TOTP devices (virtual or hardware) work here. A passkey or security key cannot be passed to STS API operations.

```json
{
  "Effect": "Deny",
  "Action": "ec2:TerminateInstances",
  "Resource": "*",
  "Condition": { "BoolIfExists": { "aws:MultiFactorAuthPresent": "false" } }
}
```

Use `BoolIfExists` in a `Deny`. With plain `Bool`, a request signed with long-term access keys has no such key, the condition does not match, and the deny is skipped.

### ABAC with tags

Attribute-based access control (ABAC) grants access when a tag on the principal matches a tag on the resource. One policy then covers new projects without edits.

```json
{
  "Effect": "Allow",
  "Action": ["ec2:StartInstances", "ec2:StopInstances"],
  "Resource": "*",
  "Condition": {
    "StringEquals": { "aws:ResourceTag/project": "${aws:PrincipalTag/project}" }
  }
}
```

Principal tags come from the IAM user or role, or from session tags passed through STS or an identity provider. Role-based access control (RBAC) needs a new policy or role per team. ABAC needs only correct tags.

### Access analysis tools

| Tool                                      | What it answers                                                | How to call it                                                              |
| ----------------------------------------- | -------------------------------------------------------------- | --------------------------------------------------------------------------- |
| IAM Access Analyzer, external access      | Which resources are shared outside the account or organization | Analyzer findings                                                           |
| IAM Access Analyzer, unused access        | Which roles, keys, and permissions are unused                  | Analyzer findings (paid)                                                    |
| IAM Access Analyzer, policy validation    | Does this policy have errors or security warnings              | `aws accessanalyzer validate-policy`                                        |
| IAM Access Analyzer, custom policy checks | Does a new policy grant new or forbidden access                | `check-no-new-access`, `check-access-not-granted`, `check-no-public-access` |
| IAM Access Analyzer, policy generation    | A least-privilege policy from CloudTrail activity              | Console or `start-policy-generation`                                        |
| IAM policy simulator                      | Would this action be allowed, without running it               | `aws iam simulate-principal-policy`, `simulate-custom-policy`               |
| Last accessed information                 | Which services and actions an identity used, and when          | `aws iam generate-service-last-accessed-details`                            |
| Credential report                         | Password, access key, and MFA status of every user             | `aws iam generate-credential-report`, `get-credential-report`               |

The credential report is a CSV file for the whole account. IAM generates a new one at most every 4 hours. Access Analyzer also has internal access analyzers (2025) that report which principals inside the organization can reach selected resources.

### IAM Identity Center

IAM Identity Center (formerly AWS Single Sign-On) gives workforce users single sign-on to many accounts through permission sets, which become roles in each account. It is the recommended way to give people access, including `aws sso login` for the CLI. It is not in the exam's in-scope service list. Know only that it replaces IAM users for human access.

## Integrations and patterns

- **Compute roles.** Lambda execution role, ECS task role (application permissions) and task execution role (pull image, read secrets), EC2 instance profile, Elastic Beanstalk instance profile. Application code never holds access keys.
- **Cross-account access.** Either a role in the target account that the caller assumes, or a resource-based policy on the target resource. See [AWS STS](sts.md) for the walkthrough.
- **Resource-based policies instead of roles.** S3 bucket policies, SQS queue policies, SNS topic policies, Lambda function policies, KMS key policies, Secrets Manager resource policies, API Gateway resource policies. The caller keeps its own permissions.
- **Service-to-service calls.** A service needs permission to invoke your resource, for example a Lambda resource-based policy that allows `s3.amazonaws.com` with `aws:SourceArn` set to the bucket.
- **Web and mobile users.** Use [Amazon Cognito](cognito.md), not IAM users.
- **API authorization.** API Gateway `AWS_IAM` authorization needs SigV4-signed requests and `execute-api:Invoke`. See [Amazon API Gateway](../networking/api-gateway.md).

## Security

- Grant least privilege: specific actions, specific resource ARNs, and conditions. Start from Access Analyzer policy generation or last accessed data, then remove what is unused.
- Use roles and temporary credentials for workloads. Use IAM Identity Center or federation for people.
- Do not use the root user for daily work. Protect it with MFA and do not create root access keys.
- Never put access keys in source code, AMIs, container images, or Lambda environment variables.
- Use permissions boundaries when developers are allowed to create roles, so that the roles they create cannot exceed the boundary.
- Restrict `iam:PassRole` to named roles and services.
- Add `aws:SourceArn` or `aws:SourceAccount` to policies that trust a service principal.

## Monitoring and troubleshooting

- **`AccessDenied` or `AccessDeniedException`.** The message names the policy type, for example "because no identity-based policy allows the s3:GetObject action" (implicit deny) or "with an explicit deny in a service control policy". Fix the named policy type.
- **`UnauthorizedOperation` with an encoded message (EC2).** Decode it with `aws sts decode-authorization-message --encoded-message <value>`. The caller needs `sts:DecodeAuthorizationMessage`. See [AWS STS](sts.md).
- **`InvalidClientTokenId` or `SignatureDoesNotMatch`.** Wrong, deleted, or inactive access key, a wrong secret key, or a missing session token for temporary credentials.
- **`ExpiredToken`.** Temporary credentials passed their expiry. Refresh them.
- **"is not authorized to perform: iam:PassRole".** Add `iam:PassRole` for the role to the caller's policy.
- **"is not authorized to perform: sts:AssumeRole".** Either the caller's identity policy or the role's trust policy does not allow it. Cross-account needs both.
- **Works from the console, fails from code.** Check which principal the code uses with `aws sts get-caller-identity`.
- **CloudTrail.** Records every IAM and STS API call with the principal, source IP, and error code. See [AWS CloudTrail](../observability/cloudtrail.md).
- **Policy simulator.** Test a policy against an action and resource before deploying it.

## DVA-C03 notes

- Skill wording changed. DVA-C03 skill 2.1.2 groups fine-grained permissions, security tokens, and MFA under "implement access control". Skill 2.1.6 now reads "define permissions for IAM principals (for example, users, roles, services) and resources", which makes resource-based policies explicit.
- DVA-C02 skills 2.1.7 (application-level authorization) and 2.1.8 (cross-service authentication in microservices) no longer appear as separate skills in DVA-C03. Their content fits under skills 2.1.2 and 2.1.6.
- Presigned URLs are a new named skill (2.1.4) in DVA-C03. They are covered in [Amazon S3](../storage/s3.md) and [Amazon CloudFront](../networking/cloudfront.md). A presigned URL carries the permissions of the principal that signed it.
- Content that changed since most DVA-C02 material was written: managed policies per role default is now 20, the trust policy size is adjustable to 8,192 characters, RCPs exist as a policy type, root user MFA is mandatory, and passkeys are a supported MFA type.

## Facts and numbers

| Item                          | Value                                                 | Notes                                      |
| ----------------------------- | ----------------------------------------------------- | ------------------------------------------ |
| Access keys per user          | 2                                                     | Fixed                                      |
| IAM users per account         | 5,000                                                 | Fixed                                      |
| Groups per user               | 10                                                    | Fixed                                      |
| Groups per account            | 300                                                   | Adjustable to 500                          |
| Roles per account             | 1,000                                                 | Adjustable to 10,000                       |
| Managed policies per user     | 10                                                    | Adjustable to 20                           |
| Managed policies per role     | 20                                                    | Adjustable to 25                           |
| Managed policies per group    | 10                                                    | Fixed                                      |
| Managed policy size           | 6,144 characters                                      | White space not counted                    |
| Inline policy total size      | 2,048 (user), 5,120 (group), 10,240 (role) characters | Sum of all inline policies on the identity |
| Role trust policy size        | 2,048 characters                                      | Adjustable to 8,192                        |
| Versions per managed policy   | 5                                                     | Fixed                                      |
| MFA devices per user          | 8                                                     | Fixed                                      |
| Tags per user or role         | 50                                                    | Fixed                                      |
| Role maximum session duration | 1 to 12 hours                                         | Default 1 hour                             |
| Roles per instance profile    | 1                                                     | Fixed                                      |
| Credential report refresh     | Once every 4 hours                                    | Fixed                                      |

## Exam traps and tips

- **An identity policy allows `s3:*`, a bucket policy has an explicit `Deny`.** The request is denied. An explicit deny beats every allow.
- **An application on EC2 needs to read DynamoDB.** Attach a role through an instance profile. Storing access keys in a config file or user data is the distractor.
- **A developer can create a Lambda function but gets an error when setting the execution role.** Missing `iam:PassRole` on that role.
- **A user in account A must read a bucket in account B.** The bucket policy in B must allow the principal and the user's identity policy in A must allow the action. One side alone is not enough.
- **A user in the same account has no identity policy for a bucket, but the bucket policy names the user.** Access is allowed. Within one account either policy is enough (except KMS keys and role trust policies).
- **Developers must be able to create roles but must not create administrators.** Require a permissions boundary on every role they create. An SCP would limit the whole account.
- **An SCP allows all actions but the user still gets `AccessDenied`.** SCPs do not grant permissions. The user needs an identity-based allow.
- **One policy must give each IAM user access to a personal S3 prefix.** Use `${aws:username}` in the resource ARN. Creating one policy per user is the distractor.
- **Access must be based on a project tag for many teams.** Use ABAC with `aws:PrincipalTag` and `aws:ResourceTag`.
- **A deny statement on missing MFA does not block access key calls.** Use `BoolIfExists` on `aws:MultiFactorAuthPresent`.
- **Find which permissions a role never uses.** Last accessed information or an Access Analyzer unused access analyzer. The credential report covers users' credentials only.
- **Find S3 buckets or roles shared with external accounts.** IAM Access Analyzer external access findings.
- **An `aws:SourceIp` condition fails for traffic through a VPC endpoint.** Use `aws:SourceVpce` or `aws:SourceVpc` instead.
- **A group is named as `Principal` in a bucket policy.** Invalid. Groups are not principals.

## Compared with

| Need                                            | Use                   | Not                      |
| ----------------------------------------------- | --------------------- | ------------------------ |
| Permissions for an AWS workload                 | IAM role              | IAM user access keys     |
| Sign-up and sign-in for application users       | Cognito user pool     | IAM users                |
| Temporary AWS credentials for application users | Cognito identity pool | Shared IAM user keys     |
| Workforce access to many accounts               | IAM Identity Center   | One IAM user per account |
| Limit what a role creator can grant             | Permissions boundary  | SCP                      |
| Limit a whole account or OU                     | SCP                   | Permissions boundary     |
| Limit one session below the role's permissions  | Session policy        | New role                 |

## References

- [Policies and permissions in IAM](https://docs.aws.amazon.com/IAM/latest/UserGuide/access_policies.html)
- [How AWS enforcement code logic evaluates requests to allow or deny access](https://docs.aws.amazon.com/IAM/latest/UserGuide/reference_policies_evaluation-logic_policy-eval-denyallow.html)
- [Cross-account policy evaluation logic](https://docs.aws.amazon.com/IAM/latest/UserGuide/reference_policies_evaluation-logic-cross-account.html)
- [IAM policy elements: variables and tags](https://docs.aws.amazon.com/IAM/latest/UserGuide/reference_policies_variables.html)
- [AWS global condition context keys](https://docs.aws.amazon.com/IAM/latest/UserGuide/reference_policies_condition-keys.html)
- [Managed policies and inline policies](https://docs.aws.amazon.com/IAM/latest/UserGuide/access_policies_managed-vs-inline.html)
- [Permissions boundaries for IAM entities](https://docs.aws.amazon.com/IAM/latest/UserGuide/access_policies_boundaries.html)
- [Grant a user permissions to pass a role to an AWS service](https://docs.aws.amazon.com/IAM/latest/UserGuide/id_roles_use_passrole.html)
- [Create a service-linked role](https://docs.aws.amazon.com/IAM/latest/UserGuide/id_roles_create-service-linked-role.html)
- [Use instance profiles](https://docs.aws.amazon.com/IAM/latest/UserGuide/id_roles_use_switch-role-ec2_instance-profiles.html)
- [Update access keys](https://docs.aws.amazon.com/IAM/latest/UserGuide/id-credentials-access-keys-update.html)
- [AWS multi-factor authentication in IAM](https://docs.aws.amazon.com/IAM/latest/UserGuide/id_credentials_mfa.html)
- [Secure API access with MFA](https://docs.aws.amazon.com/IAM/latest/UserGuide/id_credentials_mfa_configure-api-require.html)
- [Define permissions based on attributes with ABAC authorization](https://docs.aws.amazon.com/IAM/latest/UserGuide/introduction_attribute-based-access-control.html)
- [Using IAM Access Analyzer](https://docs.aws.amazon.com/IAM/latest/UserGuide/what-is-access-analyzer.html)
- [IAM policy testing with the IAM policy simulator](https://docs.aws.amazon.com/IAM/latest/UserGuide/access_policies_testing-policies.html)
- [Refine permissions using last accessed information](https://docs.aws.amazon.com/IAM/latest/UserGuide/access_policies_last-accessed.html)
- [Generate credential reports for your AWS account](https://docs.aws.amazon.com/IAM/latest/UserGuide/id_credentials_getting-report.html)
- [IAM and AWS STS quotas](https://docs.aws.amazon.com/IAM/latest/UserGuide/reference_iam-quotas.html)
- [IAM endpoints and quotas](https://docs.aws.amazon.com/general/latest/gr/iam-service.html)
- [Security best practices in IAM](https://docs.aws.amazon.com/IAM/latest/UserGuide/best-practices.html)
