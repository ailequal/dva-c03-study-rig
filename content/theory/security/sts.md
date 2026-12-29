---
title: AWS Security Token Service (STS)
category: security
subjects: [AWS STS]
outline: ["2.1.1", "2.1.2", "2.1.5", "2.1.7"]
priority: medium
last_verified: 2026-12-24
---

# AWS Security Token Service (STS)

AWS STS issues temporary security credentials: an access key ID, a secret access key, a session token, and an expiration time. Every role assumption, federation flow, and MFA-protected API call goes through it. Exam questions ask which STS action fits a scenario, how to set up cross-account access, and why a session expires earlier than expected.

## Core concepts

- **Temporary credentials.** `AccessKeyId` (starts with `ASIA`), `SecretAccessKey`, `SessionToken`, and `Expiration`. All three values must be sent with each request. They cannot be extended. The caller requests new ones.
- **Role session.** The principal that exists after `AssumeRole`. Its ARN is `arn:aws:sts::111122223333:assumed-role/role-name/session-name`.
- **Trust policy.** The resource-based policy on a role that names who can assume it. See [AWS IAM](iam.md).
- **Session policy.** An optional policy passed in the STS call. The session gets the intersection of the role's permissions and the session policy. It can only reduce permissions.
- **Session tags.** Key-value pairs passed in the STS call. They appear as `aws:PrincipalTag/key` and support ABAC.
- **Role chaining.** Using one role's temporary credentials to assume a second role.
- **External ID.** A shared value that a third party must pass when it assumes a role in your account.

## Features and configuration

### API actions

| Action                      | Called by                                         | Lifetime (min, max, default)           | MFA | Session policy |
| --------------------------- | ------------------------------------------------- | -------------------------------------- | --- | -------------- |
| `AssumeRole`                | IAM user or role session                          | 15 min, role max session duration, 1 h | Yes | Yes            |
| `AssumeRoleWithWebIdentity` | Anyone with an OIDC token (no AWS credentials)    | 15 min, role max session duration, 1 h | No  | Yes            |
| `AssumeRoleWithSAML`        | Anyone with a SAML assertion (no AWS credentials) | 15 min, role max session duration, 1 h | No  | Yes            |
| `GetSessionToken`           | IAM user (or root user)                           | 15 min, 36 h, 12 h (root: 1 h)         | Yes | No             |
| `GetFederationToken`        | IAM user (or root user)                           | 15 min, 36 h, 12 h (root: 1 h)         | No  | Yes            |

The role maximum session duration is a role setting from 1 hour to 12 hours.

Two more actions return no credentials:

- `GetCallerIdentity` returns `UserId`, `Account`, and `Arn` for the calling credentials. It needs no permissions and works even when an explicit deny exists.
- `DecodeAuthorizationMessage` decodes the encoded message that some services (mainly EC2) return with an authorization failure. It needs the `sts:DecodeAuthorizationMessage` permission.

### When each action applies

- **`AssumeRole`.** Cross-account access, privilege separation inside an account, and services that take on a role. Parameters: `RoleArn`, `RoleSessionName`, `DurationSeconds`, `ExternalId`, `Policy`, `PolicyArns`, `Tags`, `TransitiveTagKeys`, `SerialNumber`, `TokenCode`, `SourceIdentity`.
- **`AssumeRoleWithWebIdentity`.** Federation with an OIDC provider: Login with Amazon, Facebook, Google, a Kubernetes service account (EKS), or a CI system such as GitHub Actions. The call is unsigned. For mobile and web applications AWS recommends Amazon Cognito identity pools, which call this action for you. See [Amazon Cognito](cognito.md).
- **`AssumeRoleWithSAML`.** Federation with a SAML 2.0 identity provider such as Active Directory Federation Services. The call is unsigned and takes `RoleArn`, `PrincipalArn` (the SAML provider), and `SAMLAssertion`. The session ends at `DurationSeconds` or at the assertion's `SessionNotOnOrAfter`, whichever is earlier.
- **`GetSessionToken`.** An IAM user gets temporary credentials for the same user, usually to satisfy an MFA condition. Permissions equal the user's permissions.
- **`GetFederationToken`.** A custom identity broker that holds IAM user credentials issues credentials for a named federated user. If no session policy is passed, the session has no permissions. Legacy pattern. Prefer roles.

Restrictions on the returned credentials:

- `AssumeRole*` credentials cannot call `GetSessionToken` or `GetFederationToken`.
- `GetSessionToken` credentials cannot call IAM API actions unless MFA was included. Among STS actions they can call only `AssumeRole` and `GetCallerIdentity` (plus the newer `GetDelegatedAccessToken`, `GetScopedCredentials`, and `GetWebIdentityToken`).
- `GetFederationToken` credentials cannot call IAM API actions and cannot call STS except `GetCallerIdentity` (and the newer `GetDelegatedAccessToken` and `GetScopedCredentials`).

### Assume a role from the CLI and SDK

```bash
aws sts assume-role \
  --role-arn arn:aws:iam::222222222222:role/OrdersReadOnly \
  --role-session-name ci-build-417 \
  --duration-seconds 3600
```

```python
import boto3

sts = boto3.client("sts")
creds = sts.assume_role(
    RoleArn="arn:aws:iam::222222222222:role/OrdersReadOnly",
    RoleSessionName="ci-build-417",
)["Credentials"]

ddb = boto3.client(
    "dynamodb",
    aws_access_key_id=creds["AccessKeyId"],
    aws_secret_access_key=creds["SecretAccessKey"],
    aws_session_token=creds["SessionToken"],
)
```

A named CLI profile does the same without code. The SDK and CLI call `AssumeRole` and refresh the credentials automatically:

```ini
[profile orders-ro]
role_arn = arn:aws:iam::222222222222:role/OrdersReadOnly
source_profile = default
; on EC2 or ECS use credential_source = Ec2InstanceMetadata or EcsContainer
```

### Cross-account access walkthrough

Account A (111111111111) holds the caller. Account B (222222222222) holds the resource.

1. In account B, create a role with a trust policy that names account A or a specific principal in it.
2. In account B, attach a permissions policy to the role for the resource.
3. In account A, allow the caller to call `sts:AssumeRole` on the role ARN.
4. The caller calls `AssumeRole` and uses the returned credentials for requests to account B.

Trust policy in account B:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Principal": { "AWS": "arn:aws:iam::111111111111:role/ci-deployer" },
      "Action": "sts:AssumeRole"
    }
  ]
}
```

Identity policy in account A:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": "sts:AssumeRole",
      "Resource": "arn:aws:iam::222222222222:role/OrdersReadOnly"
    }
  ]
}
```

Both sides are required. While the role is assumed, the caller has only the role's permissions, not the original ones.

### External ID and the confused deputy problem

A third-party service (the deputy) assumes roles in many customer accounts. Without a check, customer X could give the service the role ARN of customer Y and make the service act on Y's account. The fix is an external ID that the third party generates per customer and passes on each call.

```json
{
  "Effect": "Allow",
  "Principal": { "AWS": "arn:aws:iam::999999999999:root" },
  "Action": "sts:AssumeRole",
  "Condition": {
    "StringEquals": { "sts:ExternalId": "c1a7e0f2-unique-per-customer" }
  }
}
```

- The external ID is not a secret. It works because only the third party controls which value it sends for which customer.
- For AWS services acting as the deputy (cross-service), use `aws:SourceArn` and `aws:SourceAccount` in the trust or resource policy instead.

### Role chaining

A role session that assumes another role is limited to 1 hour, whatever the maximum session duration of the second role. A `DurationSeconds` above 3,600 makes the call fail. To get a longer session, assume the target role directly from long-term or federated credentials.

### Session tags and source identity

- Pass tags with `--tags Key=project,Value=blue`. With SAML they come from the `https://aws.amazon.com/SAML/Attributes/PrincipalTag:<key>` attribute. With OIDC they come from the `https://aws.amazon.com/tags` claim (nested format) or from claims prefixed with `https://aws.amazon.com/tags/principal_tags/` (flattened format).
- The role's trust policy must allow `sts:TagSession`, or the call fails.
- Tags marked with `TransitiveTagKeys` carry through a role chain.
- A session tag overrides a tag with the same key on the role.
- `SourceIdentity` records the original user in CloudTrail across a role chain. The trust policy must allow `sts:SetSourceIdentity`.

### MFA with GetSessionToken

Long-term access keys carry no MFA information. To call an API protected by an `aws:MultiFactorAuthPresent` condition from the CLI:

```bash
aws sts get-session-token \
  --serial-number arn:aws:iam::111111111111:mfa/alice \
  --token-code 123456 \
  --duration-seconds 3600
```

Use the returned credentials for the protected calls. For a cross-account role that requires MFA, pass `SerialNumber` and `TokenCode` to `AssumeRole` and put the MFA condition in the role's trust policy.

### Regional endpoints

- The global endpoint is `https://sts.amazonaws.com`. Regional endpoints are `https://sts.<region>.amazonaws.com`.
- AWS recommends Regional endpoints: lower latency, fault isolation, and session tokens that are valid in all Regions.
- Tokens from the global endpoint are valid only in Regions enabled by default, unless you change the account setting for global endpoint tokens.
- Requests to the global endpoint from Regions enabled by default are now served in the Region where they originate (when resolved through the Amazon DNS server), not always in `us-east-1`. CloudTrail still logs them in `us-east-1`.
- Current major versions (AWS CLI v2, SDK for Java 2.x, JavaScript v3, Go v2, .NET 4.x) use the Regional endpoint by default. Older ones (AWS CLI v1, Java 1.x, JavaScript v2) default to the global endpoint and are switched with `sts_regional_endpoints = regional` in the config file or `AWS_STS_REGIONAL_ENDPOINTS=regional`.
- STS in a Region that is enabled by default can be deactivated per account, except US East (N. Virginia). A call to a deactivated Region returns `RegionDisabledException`.

### Newer actions

These exist in the current API but are unlikely exam topics: `AssumeRoot` (short privileged sessions on member accounts, maximum 900 seconds), `GetWebIdentityToken` (a signed JWT for outbound federation to external services), `GetScopedCredentials`, and `GetDelegatedAccessToken`.

## Integrations and patterns

- **Compute roles.** Lambda, ECS, and EC2 call STS for you and place the temporary credentials in the environment or metadata service. Application code only uses the default credential provider chain.
- **Cognito identity pools.** Exchange a user pool or social token for AWS credentials through `AssumeRoleWithWebIdentity`.
- **EKS.** IAM roles for service accounts use `AssumeRoleWithWebIdentity` with the cluster's OIDC provider. See [Amazon EKS](../containers/eks.md).
- **CI/CD from outside AWS.** An OIDC provider in IAM plus `AssumeRoleWithWebIdentity` removes stored access keys.
- **Workforce federation.** SAML identity provider plus `AssumeRoleWithSAML`, or IAM Identity Center on top of it.
- **Private access.** STS has interface VPC endpoints for calls from private subnets. See [Amazon VPC and AWS PrivateLink](../networking/vpc-privatelink.md).

## Security

- Temporary credentials cannot be revoked one by one. To cut off sessions, attach a deny policy to the role with a `DateLessThan` condition on `aws:TokenIssueTime` (the console's "Revoke active sessions" action adds the `AWSRevokeOlderSessions` inline policy).
- Changing a role's permissions policy affects existing sessions at once, because permissions are evaluated on each request.
- Keep sessions short and scope them down with session policies when one role serves several tenants.
- Name specific principals in trust policies. Add `sts:ExternalId` for third parties and MFA conditions for sensitive roles.
- Use `RoleSessionName` and `SourceIdentity` so that CloudTrail shows who acted.

## Monitoring and troubleshooting

- **`AccessDenied` on `AssumeRole`.** The trust policy does not name the caller, the caller's identity policy lacks `sts:AssumeRole` on the role ARN, the external ID is missing or wrong, or an MFA condition is not met.
- **`ExpiredToken` or `ExpiredTokenException`.** The session passed its expiration. Request new credentials. SDK credential providers refresh automatically. Hard-coded copies do not.
- **`InvalidClientTokenId` or "security token included in the request is invalid".** The session token is missing or does not belong to the access key. A session token from the global STS endpoint is valid only in Regions that are enabled by default, so an opt-in Region rejects it. The STS documentation does not state which error code that request returns.
- **`ValidationError` on `DurationSeconds`.** The value exceeds the role's maximum session duration, or exceeds 1 hour in a role chain.
- **`PackedPolicyTooLarge`.** Session policies plus session tags exceed the token size limit. The `SessionTokenUtilization` response field shows the percentage used (`PackedPolicySize` is deprecated).
- **`RegionDisabledException`.** STS is deactivated in that Region for the account.
- **`ExpiredTokenException`, `InvalidIdentityToken`, `IDPRejectedClaim`.** The OIDC or SAML token is expired (`ExpiredTokenException`), cannot be validated, for example because of a wrong audience (`InvalidIdentityToken`), or was rejected or revoked by the identity provider (`IDPRejectedClaim`). A token that does not meet the conditions of the role's trust policy (for example the `sub` claim) returns `AccessDenied`.
- **Which identity is my code using?** Run `aws sts get-caller-identity`.
- **Encoded authorization failure message.** Run `aws sts decode-authorization-message --encoded-message <value>` to see the denied action, resource, and matching policy statements.
- **CloudTrail.** Logs `AssumeRole` calls with the session name, source identity, and the issuing principal. See [AWS CloudTrail](../observability/cloudtrail.md).

## DVA-C03 notes

- "Assume an IAM role" stays a named skill (2.1.5 in DVA-C02, 2.1.7 in DVA-C03). Identity federation is skill 2.1.1 in both.
- DVA-C03 skill 2.1.2 names "security tokens" and MFA as examples of access control, which covers `GetSessionToken`, session policies, and session tags.
- Changes since most DVA-C02 material was written: the global endpoint now serves requests locally in Regions enabled by default, `PackedPolicySize` is replaced by `SessionTokenUtilization`, and new actions exist (`AssumeRoot`, `GetWebIdentityToken`, `GetScopedCredentials`, `GetDelegatedAccessToken`).

## Facts and numbers

| Item                                                | Value                    | Notes                                                                                                                                                                                                                                                                                        |
| --------------------------------------------------- | ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Minimum session duration                            | 900 seconds (15 minutes) | `AssumeRole*`, `GetSessionToken`, `GetFederationToken`. `AssumeRoot` and `GetScopedCredentials` allow shorter sessions                                                                                                                                                                       |
| `AssumeRole*` default duration                      | 1 hour                   | Up to the role's maximum session duration                                                                                                                                                                                                                                                    |
| Role maximum session duration                       | 1 to 12 hours            | Default 1 hour                                                                                                                                                                                                                                                                               |
| Role chaining session                               | 1 hour maximum           | Cannot be raised                                                                                                                                                                                                                                                                             |
| `GetSessionToken`, `GetFederationToken` (IAM user)  | 15 minutes to 36 hours   | Default 12 hours                                                                                                                                                                                                                                                                             |
| `GetSessionToken`, `GetFederationToken` (root user) | 1 hour maximum           | Not recommended                                                                                                                                                                                                                                                                              |
| Session tags                                        | 50                       | Key 128, value 256 characters                                                                                                                                                                                                                                                                |
| Session policy size                                 | 2,048 characters         | One inline policy plus up to 10 managed policy ARNs                                                                                                                                                                                                                                          |
| Role session name                                   | 64 characters            |                                                                                                                                                                                                                                                                                              |
| External ID                                         | 2 to 1,224 characters    |                                                                                                                                                                                                                                                                                              |
| Request rate                                        | 600 requests per second  | Per account per Region, shared by `AssumeRole`, `GetCallerIdentity`, `GetSessionToken`, `GetFederationToken`, `DecodeAuthorizationMessage`, `GetAccessKeyInfo`. `GetScopedCredentials` and `GetWebIdentityToken` have their own 200 per second. Calls by AWS service principals do not count |

## Exam traps and tips

- **A Lambda function in account A must write to a DynamoDB table in account B.** Create a role in B that trusts the function's execution role, allow `sts:AssumeRole` in A, and call `AssumeRole` in code. DynamoDB access keys for a user in B are the distractor.
- **A session must last 4 hours but the credentials expire after 1 hour.** Either `DurationSeconds` was not set (default 1 hour), the role's maximum session duration is 1 hour, or the role was assumed through role chaining.
- **A SaaS vendor needs access to customer accounts.** Cross-account role with an `sts:ExternalId` condition. It prevents the confused deputy problem.
- **A CLI user must call an API that requires MFA.** Call `GetSessionToken` with `--serial-number` and `--token-code`, then use the temporary credentials.
- **A mobile application signs in with Google and needs AWS credentials.** Cognito identity pool, or `AssumeRoleWithWebIdentity` directly. `GetFederationToken` with embedded IAM user keys is the distractor.
- **A corporate SAML identity provider must grant console and API access.** `AssumeRoleWithSAML`.
- **An EC2 API call fails with a long encoded message.** `DecodeAuthorizationMessage`.
- **Find the account ID and ARN behind the current credentials.** `GetCallerIdentity`. It needs no permissions.
- **Reduce a role's permissions for one tenant without creating new roles.** Pass a session policy, or pass session tags and use ABAC conditions.
- **Leaked temporary credentials must stop working now.** Revoke active sessions on the role (deny by `aws:TokenIssueTime`). Deleting the role's access keys is not possible because a role has none.

## Compared with

| Action                      | Needs AWS credentials to call | Identity source  | Typical use                  |
| --------------------------- | ----------------------------- | ---------------- | ---------------------------- |
| `AssumeRole`                | Yes                           | IAM user or role | Cross-account, service roles |
| `AssumeRoleWithWebIdentity` | No                            | OIDC token       | Mobile, web, EKS, CI systems |
| `AssumeRoleWithSAML`        | No                            | SAML assertion   | Corporate federation         |
| `GetSessionToken`           | Yes (IAM user)                | Same IAM user    | MFA for API and CLI calls    |
| `GetFederationToken`        | Yes (IAM user)                | Custom broker    | Legacy custom federation     |

## References

- [Compare AWS STS credentials](https://docs.aws.amazon.com/IAM/latest/UserGuide/id_credentials_sts-comparison.html)
- [AssumeRole API reference](https://docs.aws.amazon.com/STS/latest/APIReference/API_AssumeRole.html)
- [AssumeRoleWithWebIdentity API reference](https://docs.aws.amazon.com/STS/latest/APIReference/API_AssumeRoleWithWebIdentity.html)
- [AssumeRoleWithSAML API reference](https://docs.aws.amazon.com/STS/latest/APIReference/API_AssumeRoleWithSAML.html)
- [GetSessionToken API reference](https://docs.aws.amazon.com/STS/latest/APIReference/API_GetSessionToken.html)
- [GetFederationToken API reference](https://docs.aws.amazon.com/STS/latest/APIReference/API_GetFederationToken.html)
- [GetCallerIdentity API reference](https://docs.aws.amazon.com/STS/latest/APIReference/API_GetCallerIdentity.html)
- [DecodeAuthorizationMessage API reference](https://docs.aws.amazon.com/STS/latest/APIReference/API_DecodeAuthorizationMessage.html)
- [The confused deputy problem](https://docs.aws.amazon.com/IAM/latest/UserGuide/confused-deputy.html)
- [IAM roles terms and concepts, including role chaining](https://docs.aws.amazon.com/IAM/latest/UserGuide/id_roles.html)
- [Pass session tags in AWS STS](https://docs.aws.amazon.com/IAM/latest/UserGuide/id_session-tags.html)
- [Secure API access with MFA](https://docs.aws.amazon.com/IAM/latest/UserGuide/id_credentials_mfa_configure-api-require.html)
- [AWS STS Regions and endpoints](https://docs.aws.amazon.com/IAM/latest/UserGuide/id_credentials_temp_region-endpoints.html)
- [Manage AWS STS in an AWS Region](https://docs.aws.amazon.com/IAM/latest/UserGuide/id_credentials_temp_enable-regions.html)
- [IAM and AWS STS quotas](https://docs.aws.amazon.com/IAM/latest/UserGuide/reference_iam-quotas.html)
