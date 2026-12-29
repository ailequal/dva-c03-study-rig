---
title: Amazon Cognito
category: security
subjects: [Amazon Cognito]
outline: ["2.1.1", "2.1.2", "2.1.5"]
priority: high
last_verified: 2026-12-24
---

# Amazon Cognito

Amazon Cognito gives web and mobile applications a user directory with sign-up and sign-in (user pools) and temporary AWS credentials for those users (identity pools). Exam questions ask which of the two solves a scenario, which token goes where, which Lambda trigger customizes a flow, and how Cognito plugs into API Gateway or an Application Load Balancer.

## Core concepts

- **User pool.** A user directory and an OpenID Connect (OIDC) identity provider. It authenticates users and issues JSON Web Tokens (JWTs). API service name: `cognito-idp`.
- **Identity pool (federated identities).** Exchanges a token from an identity provider for temporary AWS credentials through an IAM role. API service name: `cognito-identity`.
- **App client.** A configuration inside a user pool for one application: allowed auth flows, OAuth grants, scopes, callback URLs, and token lifetimes.
- **Local user.** A user whose profile and password live in the user pool.
- **Federated user.** A user who signs in through a third-party identity provider (IdP). The user pool stores a linked profile.
- **Domain.** The user pool's hosted endpoint for managed login and the OAuth 2.0 authorization server.
- **Group.** A set of users in a user pool, with an optional IAM role and a precedence value.
- **Resource server and custom scopes.** An API that you register in the user pool, with scopes such as `orders/read` that appear in access tokens.
- **Identity ID.** The unique ID that an identity pool assigns to a user. It is the `sub` in identity pool policy variables.

Authentication is the user pool's job. Authorization to AWS services is the identity pool's job. They are often used together but each works alone.

## Features and configuration

### User pools and identity pools

| Aspect                                | User pool                                 | Identity pool                                                                |
| ------------------------------------- | ----------------------------------------- | ---------------------------------------------------------------------------- |
| Purpose                               | Authenticate users                        | Authorize access to AWS services                                             |
| Output                                | ID, access, and refresh tokens (JWTs)     | Temporary AWS credentials from STS                                           |
| User directory                        | Yes                                       | No, only identity IDs                                                        |
| Sign-up, sign-in, MFA, password reset | Yes                                       | No                                                                           |
| Login pages                           | Managed login or hosted UI                | None                                                                         |
| Accepted identity sources             | Local users, SAML, OIDC, social providers | User pools, SAML, OIDC, social providers, developer authenticated identities |
| Guest access                          | No                                        | Yes, unauthenticated identities                                              |
| Typical consumer                      | Your API (API Gateway, ALB, AppSync)      | AWS SDK calls from the client to S3, DynamoDB, and others                    |

### Feature plans

Since November 2024 each user pool has a feature plan, set with `UserPoolTier`. New pools default to Essentials.

| Plan       | Adds                                                                                                                                                                |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Lite       | Sign-up and sign-in, social, SAML, and OIDC federation, classic hosted UI, Lambda triggers, SMS and TOTP MFA, ID token customization, client credentials            |
| Essentials | Managed login with the branding editor, email MFA, passwordless sign-in (email or SMS one-time codes, passkeys), access token customization, refresh token rotation |
| Plus       | Everything in Essentials plus threat protection: adaptive authentication, compromised credentials detection, user activity logs                                     |

Essentials and Plus also include newer features such as passkey sign-in, session management, token exchange, point-in-time recovery, customer managed KMS keys, and multi-Region replication (a paid add-on). "Advanced security features" is the old name for threat protection. Features that were sold under that name are now in Essentials or Plus.

### Tokens

| Token         | Purpose                                            | Notable claims                                                                                                                                      | Validity                                |
| ------------- | -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| ID token      | Proves who the user is. Carries profile attributes | `sub`, `aud` (app client ID), `email`, `cognito:username`, `cognito:groups`, `cognito:roles`, `cognito:preferred_role`, `custom:*`, `token_use: id` | 5 minutes to 1 day, default 1 hour      |
| Access token  | Authorizes API calls with scopes and groups        | `sub`, `client_id`, `scope`, `cognito:groups`, `token_use: access`                                                                                  | 5 minutes to 1 day, default 1 hour      |
| Refresh token | Gets new ID and access tokens                      | Opaque to the application                                                                                                                           | 60 minutes to 10 years, default 30 days |

- Send the ID token to an identity pool and to back ends that need user attributes.
- Send the access token to APIs that authorize by scope, and to user pool self-service API actions such as `GetUser` and `ChangePassword` (scope `aws.cognito.signin.user.admin`).
- Refresh with `GetTokensFromRefreshToken`, the `REFRESH_TOKEN_AUTH` flow of `InitiateAuth`, or the token endpoint with `grant_type=refresh_token`.
- Refresh token rotation (Essentials and Plus) returns a new refresh token on each refresh and invalidates the old one. It does not extend the original validity window, and it is not compatible with `REFRESH_TOKEN_AUTH`.
- Revoke with `RevokeToken` (one refresh token and the tokens it produced), `GlobalSignOut` (called by the user with an access token), or `AdminUserGlobalSignOut`.

To verify a token in your own code:

1. Fetch the public keys from `https://cognito-idp.<region>.amazonaws.com/<userPoolId>/.well-known/jwks.json` and match the token's `kid`.
2. Verify the signature.
3. Check `exp`, check that `iss` is the user pool URL, check `aud` (ID token) or `client_id` (access token), and check `token_use`.

The `aws-jwt-verify` library does these steps in Node.js. ID tokens and access tokens are signed with different keys.

### Managed login and the hosted UI

Adding a domain to a user pool turns on an OAuth 2.0 authorization server and hosted login pages.

- **Managed login.** The current login pages, with a visual branding editor, passkeys, and passwordless options. Needs Essentials or Plus.
- **Hosted UI (classic).** The first-generation pages with CSS and logo customization only. It is the only option in the Lite plan.
- A domain uses one or the other, not both.
- Domain types: a prefix domain `https://<prefix>.auth.<region>.amazoncognito.com`, or a custom domain. A custom domain needs an ACM certificate in `us-east-1`, because Cognito puts a CloudFront distribution in front of it.
- Endpoints: `/oauth2/authorize`, `/oauth2/token`, `/oauth2/userInfo`, `/oauth2/revoke`, `/login`, `/logout`.
- Managed login does not support custom authentication challenge triggers.

### App clients and OAuth flows

- **Public client.** Runs in a browser or on a device. No client secret.
- **Confidential client.** Runs on a server. Has a client secret. API calls must include a `SECRET_HASH`. You cannot change whether an app client has a secret after creation. Create a new app client instead. A client can hold up to two secrets at a time for rotation (`AddUserPoolClientSecret`, `DeleteUserPoolClientSecret`).

OAuth 2.0 grants of the user pool authorization server:

| Grant                                             | `response_type` or `grant_type` | Returns                                           | Use                                                                                |
| ------------------------------------------------- | ------------------------------- | ------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Authorization code (with PKCE for public clients) | `code`                          | ID, access, and refresh tokens                    | Web, single-page, and mobile applications. Recommended                             |
| Implicit                                          | `token`                         | ID and access tokens in the URL, no refresh token | Legacy. Avoid                                                                      |
| Client credentials                                | `client_credentials`            | Access token only                                 | Machine-to-machine. Needs a client secret and custom scopes from a resource server |

Client credentials cannot be enabled on the same app client as the authorization code or implicit grant. Without a user pool domain, an app client with a secret and the `ALLOW_CLIENT_TOKEN_AUTH` flow gets machine-to-machine access tokens from the `GetClientToken` API.

Authentication flows through the SDK (`InitiateAuth`, `AdminInitiateAuth`, `RespondToAuthChallenge`):

- `USER_SRP_AUTH`: Secure Remote Password. The password never leaves the client.
- `USER_PASSWORD_AUTH`: user name and password sent over TLS. The user migration trigger needs a flow that sends the password, such as this one.
- `ADMIN_USER_PASSWORD_AUTH`: server-side sign-in with IAM credentials through `AdminInitiateAuth`.
- `CUSTOM_AUTH`: custom challenge triggers.
- `USER_AUTH`: choice-based sign-in, where the user picks password, one-time code, or passkey.
- `REFRESH_TOKEN_AUTH`: token refresh.

Each flow must be enabled on the app client (`ALLOW_USER_SRP_AUTH`, `ALLOW_CUSTOM_AUTH`, and so on).

### Federation

A user pool can sign users in through:

- Social providers: Facebook, Google, Login with Amazon, Sign in with Apple.
- Any SAML 2.0 provider (for example Microsoft Entra ID or AD FS).
- Any OIDC provider.

The user pool maps the provider's attributes to user pool attributes, creates a linked user profile, and issues its own tokens. The application only ever handles user pool tokens, whatever the original provider. This is the standard answer for "add corporate or social sign-in without changing the application".

### Lambda triggers

Cognito invokes triggers synchronously (except the custom sender triggers) and waits up to 5 seconds. The limit is fixed. Cognito may retry a call that times out.

| Trigger                                   | Runs                                                         | Typical use                                                         |
| ----------------------------------------- | ------------------------------------------------------------ | ------------------------------------------------------------------- |
| Pre sign-up                               | Before a new user is stored                                  | Validate or reject sign-ups, auto-confirm users, auto-verify email  |
| Post confirmation                         | After sign-up or forgot-password confirmation                | Write the user to DynamoDB, send a welcome message                  |
| Pre authentication                        | When a user attempts to sign in                              | Block specific users or app clients                                 |
| Post authentication                       | After a successful sign-in                                   | Log sign-ins, analytics                                             |
| Pre token generation                      | Before tokens are issued                                     | Add, change, or suppress claims and group overrides                 |
| Define, create, and verify auth challenge | During `CUSTOM_AUTH`                                         | Custom challenges such as CAPTCHA or a secret question              |
| Migrate user                              | Sign-in or forgot password for a user who is not in the pool | Move users from a legacy directory one at a time, keeping passwords |
| Custom message                            | Before a verification or MFA message is sent                 | Customize email and SMS text                                        |
| Custom email sender, custom SMS sender    | Instead of the default delivery                              | Use a third-party provider                                          |
| Inbound federation                        | Before a federated user is created or updated                | Transform attributes that come from a SAML or OIDC provider         |

Details that questions use:

- Pre token generation event version `V1_0` changes the ID token, plus group overrides that also reach the `cognito:groups` claim of the access token. Versions `V2_0` and `V3_0` also change the access token (scopes and claims) and need Essentials or Plus. `V3_0` also covers machine-to-machine tokens.
- Custom authentication uses three functions in order: define auth challenge decides the next step, create auth challenge produces the challenge, verify auth challenge response checks the answer.
- The migrate user trigger receives the password with `USER_PASSWORD_AUTH`, `ADMIN_USER_PASSWORD_AUTH`, or `USER_AUTH` with a password, not with SRP or passwordless sign-in. Bulk migration uses CSV user import. By default imported users must reset their password. An import job that includes password hashes in a supported algorithm keeps the existing passwords.
- Triggers are set per user pool, not per app client. The function needs a resource-based policy that allows `cognito-idp.amazonaws.com` to invoke it.

### MFA and adaptive authentication

- User pool MFA setting: off, optional (per user), or required.
- Factors: SMS codes (needs an IAM role for Amazon SNS), TOTP authenticator apps, and email codes (Essentials or Plus, with Amazon SES).
- MFA applies to local users. Federated users get MFA from their own IdP.
- Passwordless one-time-code sign-in and required MFA cannot be combined in one user pool. A passkey with user verification can satisfy MFA on its own when the pool allows it.
- Adaptive authentication in full-function mode needs MFA set to optional, not required.
- **Threat protection (Plus plan).** Adaptive authentication assigns a risk score to each sign-in from device and location data, and can allow, require MFA, or block per risk level. Compromised credentials detection checks passwords against known leaks. Audit-only mode logs risk without acting. Full-function mode enforces the actions.

### Identity pools

An identity pool maps an authenticated or guest user to an IAM role and returns AWS credentials valid for 1 hour.

- **Authenticated role.** For users who present a token from a configured provider.
- **Unauthenticated role.** For guests, if guest access is enabled. Keep it minimal.
- **Enhanced flow (default).** `GetId` then `GetCredentialsForIdentity`. Cognito picks the role and calls STS for you. For guests it also applies a scope-down session policy.
- **Basic (classic) flow.** `GetId`, `GetOpenIdToken`, then your code calls `sts:AssumeRoleWithWebIdentity` and chooses the role.
- **Developer authenticated identities.** Your back end authenticates the user in its own system and calls `GetOpenIdTokenForDeveloperIdentity` with IAM credentials.

Role selection for authenticated users:

- **Default role.** One role for all authenticated users.
- **Token-based.** Uses the `cognito:preferred_role` and `cognito:roles` claims that come from user pool groups. The group with the lowest precedence value wins.
- **Rule-based mapping.** Up to 25 rules that match a claim (`Equals`, `NotEqual`, `StartsWith`, `Contains`) to a role, for example `custom:dept` equals `engineering`.
- **Attributes for access control.** Maps token claims to principal tags (session tags) for ABAC in IAM policies.

Role trust policy for an identity pool:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Principal": { "Federated": "cognito-identity.amazonaws.com" },
      "Action": "sts:AssumeRoleWithWebIdentity",
      "Condition": {
        "StringEquals": {
          "cognito-identity.amazonaws.com:aud": "eu-west-1:11111111-2222-3333-4444-555555555555"
        },
        "ForAnyValue:StringLike": {
          "cognito-identity.amazonaws.com:amr": "authenticated"
        }
      }
    }
  ]
}
```

### Fine-grained access with policy variables

One role can serve every user when its policy uses the identity ID as a variable. Each user reaches only their own data.

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": ["s3:GetObject", "s3:PutObject"],
      "Resource": "arn:aws:s3:::amzn-s3-demo-bucket/users/${cognito-identity.amazonaws.com:sub}/*"
    },
    {
      "Effect": "Allow",
      "Action": ["dynamodb:GetItem", "dynamodb:PutItem", "dynamodb:Query"],
      "Resource": "arn:aws:dynamodb:eu-west-1:111122223333:table/UserData",
      "Condition": {
        "ForAllValues:StringEquals": {
          "dynamodb:LeadingKeys": ["${cognito-identity.amazonaws.com:sub}"]
        }
      }
    }
  ]
}
```

`${cognito-identity.amazonaws.com:sub}` is the identity pool identity ID, not the `sub` of the user pool user. The DynamoDB table's partition key must hold the identity ID for `dynamodb:LeadingKeys` to work.

### Cognito Sync and AppSync

Amazon Cognito Sync (per-user key-value sync across devices) is no longer open to new customers and gets no new features. AWS points to AWS AppSync and DynamoDB instead. Treat any answer that proposes Cognito Sync for a new design as wrong.

## Integrations and patterns

- **API Gateway REST API.** Create an authorizer of type `COGNITO_USER_POOLS` and send the token in the configured header (usually `Authorization`). With no OAuth scopes on the method, pass the ID token. With scopes on the method, pass the access token, and the token must contain one of the scopes. No Lambda code is needed.
- **API Gateway JWT authorizer (HTTP APIs, and now REST APIs too).** Use a JWT authorizer with the issuer `https://cognito-idp.<region>.amazonaws.com/<userPoolId>` and the app client ID as audience. See [Amazon API Gateway](../networking/api-gateway.md).
- **API Gateway with IAM authorization.** The client gets AWS credentials from an identity pool and signs requests with SigV4. The method uses `AWS_IAM`.
- **Application Load Balancer.** A listener rule with the `authenticate-cognito` action sends unauthenticated users to the user pool, then forwards requests with the `x-amzn-oidc-data`, `x-amzn-oidc-identity`, and `x-amzn-oidc-accesstoken` headers. Needs an HTTPS listener, a user pool domain, and an app client with a client secret and the authorization code grant. See [Elastic Load Balancing](../networking/elb-auto-scaling.md).
- **AppSync.** `AMAZON_COGNITO_USER_POOLS` authorization mode, with group-based rules in the schema.
- **Direct AWS access from a client.** User pool sign-in, then identity pool credentials, then S3 or DynamoDB calls with per-user policy variables.
- **Amplify.** The Amplify libraries wrap user pool and identity pool calls. See [AWS Amplify](../developer-tools/amplify.md).
- **AWS WAF.** A web ACL can be associated with a user pool to rate limit or block requests to its endpoints. See [AWS WAF](waf.md).

## Security

- Use the authorization code grant with PKCE for public clients. Do not use the implicit grant.
- Keep client secrets on servers only. Cognito can store a generated app client secret in AWS Secrets Manager and rotate it (every 7 days by default).
- Give the unauthenticated role the smallest possible permissions, or turn guest access off.
- Scope roles with `${cognito-identity.amazonaws.com:sub}` so that users reach only their own objects and items.
- Always verify the signature, expiry, issuer, audience, and `token_use` of a JWT on the server.
- Keep access and ID tokens short-lived. Enable refresh token rotation and token revocation.
- Turn on "prevent user existence errors" so that sign-in responses do not reveal whether a user name exists.
- Use Amazon SES for email in production. The default Cognito email sender has a low daily quota.

## Monitoring and troubleshooting

- **`NotAuthorizedException`.** Wrong user name or password, an expired or revoked token, or a missing or wrong `SECRET_HASH` for a client with a secret.
- **`UserNotConfirmedException`.** The user has not confirmed the sign-up code. Call `ConfirmSignUp` or `ResendConfirmationCode`, or auto-confirm in a pre sign-up trigger.
- **`UserNotFoundException`.** No such user. With user existence protection on, Cognito returns `NotAuthorizedException` instead.
- **`PasswordResetRequiredException`.** An administrator reset the password. Run the forgot-password flow.
- **`CodeMismatchException`, `ExpiredCodeException`.** Wrong or expired confirmation code.
- **`UserLambdaValidationException`, `InvalidLambdaResponseException`, `UnexpectedLambdaException`.** A trigger threw an error, returned a malformed response, or could not be invoked (missing permission or 5-second timeout).
- **`TooManyRequestsException`, `LimitExceededException`.** API rate quota or a per-user limit was exceeded. Retry with backoff.
- **API Gateway returns 401 `Unauthorized`.** The token is missing, expired, from another user pool, or the wrong type (ID token sent where scopes require an access token).
- **Identity pool returns `NotAuthorizedException` or `InvalidIdentityPoolConfigurationException`.** The role's trust policy does not match the identity pool ID or the `amr` value, or guest access is off.
- **`AccessDenied` from S3 or DynamoDB after sign-in.** The role chosen by the identity pool lacks the permission, or the policy variable does not match the key or prefix used.
- CloudTrail logs user pool and identity pool management calls. Threat protection (Plus) adds user activity logs and CloudWatch metrics.

## DVA-C03 notes

- Identity federation stays skill 2.1.1. DVA-C02 named "Amazon Cognito, IAM" as examples and had a separate bearer token skill (2.1.2). DVA-C03 folds tokens into skill 2.1.2, "implement access control (for example, fine-grained permissions, security tokens, MFA)".
- AWS AppSync is in the DVA-C02 in-scope list but not in the DVA-C03 list. Know it only as the Cognito Sync replacement and as a user pool consumer.
- Changes since most DVA-C02 material was written: feature plans (Lite, Essentials, Plus) replaced the advanced security add-on, "managed login" is the new name for the current hosted login pages and "hosted UI (classic)" is the old one, "threat protection" replaced "advanced security features", refresh token rotation and passwordless sign-in were added, and Cognito Sync is closed to new customers.

## Facts and numbers

| Item                                      | Value                  | Notes                          |
| ----------------------------------------- | ---------------------- | ------------------------------ |
| ID token and access token validity        | 5 minutes to 1 day     | Default 1 hour, per app client |
| Refresh token validity                    | 60 minutes to 10 years | Default 30 days                |
| Lambda trigger timeout                    | 5 seconds              | Fixed                          |
| Identity pool credentials (enhanced flow) | 1 hour                 |                                |
| User pools per Region                     | 1,000                  | Adjustable to 10,000           |
| App clients per user pool                 | 1,000                  | Adjustable to 10,000           |
| Identity providers per user pool          | 300                    | Adjustable to 1,000            |
| Resource servers per user pool            | 100                    | Adjustable to 300              |
| Custom attributes per user pool           | 50                     | Fixed. Prefix `custom:`        |
| Groups per user pool                      | 10,000                 | Fixed                          |
| Sign-up confirmation code validity        | 24 hours               | Fixed                          |
| Identity pools per account                | 1,000                  | Adjustable                     |
| Role mapping rules per identity pool      | 25                     | Fixed                          |
| ALB authentication session timeout        | 7 days default         | Configurable down to 1 second  |

## Exam traps and tips

- **Users must sign up and sign in to a web application.** User pool. An identity pool has no directory or login pages.
- **Signed-in users must upload directly to S3 from the browser.** Identity pool with an authenticated role (or presigned URLs from the back end). A user pool token alone cannot sign S3 requests.
- **Guests must read public data from DynamoDB before signing in.** Identity pool with unauthenticated identities.
- **Each user may access only objects under a personal S3 prefix.** One role with `${cognito-identity.amazonaws.com:sub}` in the resource ARN. One role per user is the distractor.
- **Add a custom claim to the ID token at sign-in.** Pre token generation trigger.
- **Reject sign-ups from outside the company email domain.** Pre sign-up trigger.
- **Store a profile record in DynamoDB when a user confirms their account.** Post confirmation trigger.
- **Move users from a legacy database without forcing password resets.** Migrate user trigger, with `USER_PASSWORD_AUTH`, for one-at-a-time migration at sign-in. A CSV import with password hashes is the bulk alternative when the legacy hashes use a supported algorithm.
- **Protect an API Gateway REST API with user pool tokens and no custom code.** `COGNITO_USER_POOLS` authorizer, or a JWT authorizer that trusts the user pool issuer. A Lambda authorizer is needed only for custom logic or tokens that are not JWTs.
- **Authenticate users before requests reach containers behind a load balancer.** ALB `authenticate-cognito` action on an HTTPS listener.
- **Require MFA only for risky sign-ins.** Adaptive authentication, which needs the Plus plan. Required MFA for everyone is the distractor.
- **Admins and regular users need different AWS permissions.** User pool groups with IAM roles, used by the identity pool through `cognito:preferred_role`, or rule-based role mapping.
- **A back-end service must call an API without a user.** Client credentials grant with a confidential app client and resource server scopes.
- **Sync user preferences across devices in a new application.** AppSync with DynamoDB. Cognito Sync is closed to new customers.

## Compared with

| Need                                                      | Use                                                                                          | Why not the other                                                                           |
| --------------------------------------------------------- | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Application user directory and JWTs                       | Cognito user pool                                                                            | IAM users are for AWS operators, limited to 5,000 per account                               |
| AWS credentials for application users                     | Cognito identity pool                                                                        | Calling `AssumeRoleWithWebIdentity` yourself means handling each IdP and the token exchange |
| Workforce single sign-on to AWS accounts                  | IAM Identity Center                                                                          | Cognito is for customer identities                                                          |
| Custom token formats or third-party tokens at API Gateway | Lambda authorizer (custom logic or non-JWT tokens), JWT authorizer (third-party OIDC tokens) | The Cognito authorizer validates only user pool tokens                                      |
| Request-level authorization with SigV4                    | IAM authorization                                                                            | Cognito authorizers check JWTs, not signatures                                              |

## References

- [What is Amazon Cognito?](https://docs.aws.amazon.com/cognito/latest/developerguide/what-is-amazon-cognito.html)
- [User pool feature plans](https://docs.aws.amazon.com/cognito/latest/developerguide/cognito-sign-in-feature-plans.html)
- [User pool managed login](https://docs.aws.amazon.com/cognito/latest/developerguide/cognito-user-pools-managed-login.html)
- [Understanding user pool JSON web tokens](https://docs.aws.amazon.com/cognito/latest/developerguide/amazon-cognito-user-pools-using-tokens-with-identity-providers.html)
- [Verifying JSON web tokens](https://docs.aws.amazon.com/cognito/latest/developerguide/amazon-cognito-user-pools-using-tokens-verifying-a-jwt.html)
- [Refresh tokens](https://docs.aws.amazon.com/cognito/latest/developerguide/amazon-cognito-user-pools-using-the-refresh-token.html)
- [Ending user sessions with token revocation](https://docs.aws.amazon.com/cognito/latest/developerguide/token-revocation.html)
- [Application-specific settings with app clients](https://docs.aws.amazon.com/cognito/latest/developerguide/user-pool-settings-client-apps.html)
- [OAuth 2.0 grants](https://docs.aws.amazon.com/cognito/latest/developerguide/federation-endpoints-oauth-grants.html)
- [Customizing user pool workflows with Lambda triggers](https://docs.aws.amazon.com/cognito/latest/developerguide/cognito-user-pools-working-with-lambda-triggers.html)
- [Pre token generation Lambda trigger](https://docs.aws.amazon.com/cognito/latest/developerguide/user-pool-lambda-pre-token-generation.html)
- [Migrate user Lambda trigger](https://docs.aws.amazon.com/cognito/latest/developerguide/user-pool-lambda-migrate-user.html)
- [Custom authentication challenge Lambda triggers](https://docs.aws.amazon.com/cognito/latest/developerguide/user-pool-lambda-challenge.html)
- [Adding MFA to a user pool](https://docs.aws.amazon.com/cognito/latest/developerguide/user-pool-settings-mfa.html)
- [Advanced security with threat protection](https://docs.aws.amazon.com/cognito/latest/developerguide/cognito-user-pool-settings-threat-protection.html)
- [Identity pools authentication flow](https://docs.aws.amazon.com/cognito/latest/developerguide/authentication-flow.html)
- [Using role-based access control](https://docs.aws.amazon.com/cognito/latest/developerguide/role-based-access-control.html)
- [IAM roles for identity pools](https://docs.aws.amazon.com/cognito/latest/developerguide/iam-roles.html)
- [Using attributes for access control](https://docs.aws.amazon.com/cognito/latest/developerguide/attributes-for-access-control.html)
- [IAM policy example: Cognito users access their own S3 objects](https://docs.aws.amazon.com/IAM/latest/UserGuide/reference_policies_examples_s3_cognito-bucket.html)
- [Control access to REST APIs using Amazon Cognito user pools as an authorizer](https://docs.aws.amazon.com/apigateway/latest/developerguide/apigateway-integrate-with-cognito.html)
- [Control access to HTTP APIs with JWT authorizers](https://docs.aws.amazon.com/apigateway/latest/developerguide/http-api-jwt-authorizer.html)
- [Control access to REST APIs using JWT authorizers](https://docs.aws.amazon.com/apigateway/latest/developerguide/rest-api-jwt-authorizer.html)
- [Authenticate users using an Application Load Balancer](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/listener-authenticate-users.html)
- [Amazon Cognito Sync availability change](https://docs.aws.amazon.com/cognito/latest/developerguide/cognito-sync-availability-change.html)
- [Quotas in Amazon Cognito](https://docs.aws.amazon.com/cognito/latest/developerguide/quotas.html)
