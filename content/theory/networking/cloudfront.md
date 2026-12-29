---
title: Amazon CloudFront
category: networking
subjects: [Amazon CloudFront]
outline: ["1.3.3", "2.1.4", "2.2.1", "2.2.2", "2.2.6", "4.3.4"]
priority: medium
last_verified: 2026-12-24
---

# Amazon CloudFront

Amazon CloudFront is a content delivery network (CDN) that caches and serves content from edge locations close to viewers. The exam asks how to control the cache key and TTLs, how to keep an S3 origin private, how signed URLs and signed cookies work, and when to run code at the edge.

## Core concepts

- **Distribution.** The CloudFront resource. It has a domain name such as `d111111abcdef8.cloudfront.net` and optional alternate domain names (CNAMEs).
- **Origin.** The source of the content: an S3 bucket, a load balancer, an API Gateway API, a Lambda function URL, or any HTTP server.
- **Cache behavior.** Settings for requests that match a path pattern such as `/images/*`. CloudFront uses the first behavior that matches, in listed order. The default behavior has the pattern `*`.
- **Viewer request and origin request.** The viewer request goes from the client to CloudFront. On a cache miss, CloudFront sends an origin request to the origin.
- **Cache key.** The identifier of a cached object. By default it is the distribution domain name plus the URL path. Fewer values in the cache key give a higher cache hit ratio.
- **TTL.** How long an object stays in the edge cache before CloudFront checks the origin again.
- **Invalidation.** A request to remove objects from edge caches before they expire.

## Features and configuration

### Origins

- **S3 bucket (REST endpoint).** Keep the bucket private and grant access with origin access control (OAC).
- **S3 static website endpoint.** Treated as a custom origin. It supports HTTP only, and OAC does not work with it.
- **Custom origin.** An ALB, an EC2 instance, an API Gateway API, or an external HTTP server. The origin protocol policy is `http-only`, `https-only`, or `match-viewer`. A VPC origin is an ALB, NLB, or EC2 instance in a private subnet.
- **Custom origin headers.** CloudFront adds a secret header to origin requests so that a public origin can reject requests that did not come through the distribution.

### Origin access control for S3

OAC signs origin requests with SigV4. The bucket policy allows the CloudFront service principal for one distribution only:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Principal": { "Service": "cloudfront.amazonaws.com" },
      "Action": "s3:GetObject",
      "Resource": "arn:aws:s3:::amzn-s3-demo-bucket/*",
      "Condition": {
        "StringEquals": {
          "AWS:SourceArn": "arn:aws:cloudfront::111122223333:distribution/EDFDVBD6EXAMPLE"
        }
      }
    }
  ]
}
```

- Origin access identity (OAI) is the legacy mechanism. AWS recommends OAC.
- OAC supports S3 objects encrypted with SSE-KMS. Add a statement for `cloudfront.amazonaws.com` to the KMS key policy.
- OAC also protects a Lambda function URL origin.

### Cache key, cache policies, and origin request policies

| Policy type             | Controls                                                                                   | Effect on cache key |
| ----------------------- | ------------------------------------------------------------------------------------------ | ------------------- |
| Cache policy            | Headers, cookies, and query strings in the cache key, the TTLs, and Gzip or Brotli support | Defines it          |
| Origin request policy   | Extra headers, cookies, and query strings sent to the origin                               | None                |
| Response headers policy | Headers that CloudFront adds to responses, such as CORS and security headers               | None                |

- Everything in the cache key is also forwarded to the origin.
- Use an origin request policy when the origin needs a value (for example a `User-Agent` header for analytics) that must not split the cache.
- Each option for cookies and query strings is `none`, `all`, an allow list, or an "all except" list. Headers are `none` or an allow list.
- Caching on a high-cardinality value such as a session cookie or the `Authorization` header gives nearly one cached copy per user.
- Managed policies cover common cases: `CachingOptimized`, `CachingDisabled`, `AllViewer`, `AllViewerExceptHostHeader`, `CORS-S3Origin`.
- The older "forward headers, cookies, query strings" settings on a behavior are legacy cache settings.

### TTLs

- A cache policy has a minimum TTL, a default TTL, and a maximum TTL.
- The origin sets the lifetime per object with `Cache-Control: max-age=<seconds>`, `Cache-Control: s-maxage=<seconds>` (CDN only), or `Expires`. CloudFront keeps the result between the minimum and the maximum TTL.
- CloudFront uses the default TTL only when the origin sends no `Cache-Control` or `Expires` header. Without a cache policy, the default TTL is 24 hours.
- If the minimum TTL is greater than 0, CloudFront caches for at least that long even when the origin sends `Cache-Control: no-cache`, `no-store`, or `private`.

### Invalidation and versioned file names

| Approach             | How                                                                                        | Cost and effect                                                                                             |
| -------------------- | ------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------- |
| Invalidation         | `aws cloudfront create-invalidation --distribution-id <id> --paths "/index.html" "/img/*"` | First 1,000 paths per month are free. A wildcard path counts as one path. Browser caches keep the old copy. |
| Versioned file names | Deploy `app.3f2a.js` and update the references                                             | No invalidation charge. New names bypass browser and proxy caches. Rollback is a reference change.          |

AWS recommends versioned file names for frequent updates. Use invalidation for files whose name cannot change, such as `/index.html`.

### Signed URLs and signed cookies

Both restrict access to private content served through CloudFront. Turn on "restrict viewer access" on the cache behavior and choose the signer.

- **Signer.** A trusted key group (recommended) holds public keys that you upload with the CloudFront API. The legacy signer is a CloudFront key pair, which only the account root user can create. Keys are RSA 2048 or ECDSA 256.
- **Flow.** Your application authenticates the user, signs the policy with the private key, and returns the URL or sets the cookies. CloudFront verifies the signature with the public key.
- **Signed URL.** Use for one file, or for clients that do not support cookies. Query parameters: `Expires` or `Policy`, `Signature`, `Key-Pair-Id`.
- **Signed cookies.** Use for many files (for example all segments of an HLS video) or when URLs must not change. Cookies: `CloudFront-Expires` or `CloudFront-Policy`, `CloudFront-Signature`, `CloudFront-Key-Pair-Id`.
- **Canned policy.** One file and an expiry time only.
- **Custom policy.** Wildcards in the resource, an optional start time, and an optional client IP range.
- A signed URL takes precedence over signed cookies on the same request.

```json
{
  "Statement": [
    {
      "Resource": "https://d111111abcdef8.cloudfront.net/videos/*",
      "Condition": {
        "DateLessThan": { "AWS:EpochTime": 1798761600 },
        "DateGreaterThan": { "AWS:EpochTime": 1798675200 },
        "IpAddress": { "AWS:SourceIp": "203.0.113.0/24" }
      }
    }
  ]
}
```

### HTTPS and certificates

- Viewer protocol policy per behavior: `allow-all`, `redirect-to-https`, or `https-only`.
- A custom domain needs a certificate. An ACM certificate for CloudFront must be requested or imported in `us-east-1`, whatever Region the origin is in. A certificate on an ALB origin stays in the Region of the load balancer.
- `sni-only` is the standard way to serve the certificate. Dedicated IP addresses (`vip`) support old clients without SNI and cost extra.
- See [ACM and Private CA](../security/acm-private-ca.md).

### Geo restriction

- An allow list or a block list of countries. It applies to the whole distribution.
- A blocked viewer receives `403`.
- For rules on part of a distribution or finer than a country, use [AWS WAF](../security/waf.md) or a third-party geolocation service with signed URLs.

### Edge functions

| Item                     | CloudFront Functions                                          | Lambda@Edge                                                      |
| ------------------------ | ------------------------------------------------------------- | ---------------------------------------------------------------- |
| Language                 | JavaScript                                                    | Node.js and Python                                               |
| Triggers                 | Viewer request, viewer response                               | Viewer request, viewer response, origin request, origin response |
| Duration                 | Under 1 millisecond                                           | Up to 30 seconds                                                 |
| Memory                   | 2 MB                                                          | 128 MB for viewer events, up to 10 GB for origin events          |
| Code size                | 10 KB                                                         | 50 MB                                                            |
| Network access           | One call per invocation to an origin on the same distribution | Any destination                                                  |
| Request body access      | No                                                            | Yes                                                              |
| File system access       | No                                                            | Yes                                                              |
| CloudFront KeyValueStore | Yes                                                           | No                                                               |
| Scale                    | Millions of requests per second                               | 10,000 requests per second per Region                            |
| Where you author it      | In CloudFront                                                 | In Lambda, in `us-east-1`                                        |

- CloudFront Functions fit header changes, URL rewrites and redirects, cache key normalization, and simple token checks.
- Lambda@Edge fits work that needs the request body, the AWS SDK, third-party libraries, or more time.
- Lambda@Edge needs a numbered function version. It does not support `$LATEST`, aliases, environment variables, layers, VPC access, container images, or arm64.

### Field-level encryption

- CloudFront encrypts up to 10 named fields of a `POST` request at the edge with an RSA public key that you provide.
- The fields stay encrypted through the whole application stack. Only a component with the private key can read them.
- It adds to HTTPS. It does not replace it.

### Origin failover

- An origin group has a primary and a secondary origin.
- CloudFront retries on the secondary when the primary returns a status code you chose (for example `500`, `502`, `503`, `504`, `403`, `404`), cannot be reached, or times out.
- Failover happens only for `GET`, `HEAD`, and `OPTIONS` requests.

### Other settings

- **Price class.** `PriceClass_All` uses every edge location. `PriceClass_200` and `PriceClass_100` exclude the more expensive locations to lower cost.
- **Custom error responses.** Map an origin error to a page and a status code, for example `403` or `404` to `/index.html` with `200` for a single-page application.
- **Default root object.** The object returned for a request to `/`, usually `index.html`.

## Integrations and patterns

- **Static website.** A private [S3](../storage/s3.md) bucket with OAC, a default root object, and an ACM certificate in `us-east-1`.
- **Single-page application plus API.** One distribution with a default behavior to S3 and a `/api/*` behavior to [API Gateway](api-gateway.md) or an ALB, with `CachingDisabled` on the API behavior.
- **Private media.** Signed cookies for a logged-in user, with the application signing after [Cognito](../security/cognito.md) authentication.
- **Caching layer.** CloudFront caches HTTP responses at the edge. For data caching inside the application, see [caching strategies](../concepts/caching-strategies.md) and [ElastiCache](../database/elasticache.md).

## Security

- Keep S3 origins private with OAC. Block direct access to custom origins with a custom origin header, a VPC origin, or the CloudFront managed prefix list in a security group.
- Attach an AWS WAF web ACL to the distribution. The web ACL must have the `CLOUDFRONT` scope and is created in `us-east-1`.
- Use `redirect-to-https` or `https-only` for viewers and `https-only` to the origin for encryption in transit end to end.
- Signed URLs and signed cookies authorize viewers. IAM permissions such as `cloudfront:CreateInvalidation` authorize management calls.

## Monitoring and troubleshooting

- **`X-Cache` response header.** `Hit from cloudfront` or `Miss from cloudfront` shows whether the edge served the object.
- **Metrics.** Requests, bytes, `4xxErrorRate`, `5xxErrorRate`, and optional cache hit rate and origin latency. CloudFront metrics are in CloudWatch in `us-east-1`.
- **Logs.** Standard (access) logs for analysis, and real-time logs delivered to Kinesis Data Streams.
- **Low cache hit ratio.** Too many values in the cache key. Remove unneeded headers, cookies, and query strings, or move them to an origin request policy.
- **Viewers still see old content after a deploy.** The object has not expired. Invalidate it or use a versioned file name.
- **`403` from an S3 origin.** The bucket policy does not allow the distribution, or the object does not exist.
- **`403` with restricted viewer access.** The signed URL or cookie is missing, expired, or signed with a key that is not in a trusted key group.
- **`502` and `504`.** `502` means CloudFront could not connect to the origin, often a TLS certificate that does not match the origin domain name. `504` means the origin did not answer within the response timeout.

## DVA-C03 notes

- CloudFront is in scope for both DVA-C02 and DVA-C03.
- DVA-C03 adds Skill 2.1.4, "Use presigned URLs to provide secure, time-limited access (for example, by using Amazon S3 and Amazon CloudFront)". Expect questions that separate S3 presigned URLs from CloudFront signed URLs and signed cookies.
- DVA-C03 Skill 4.3.4 names CloudFront as a caching service next to ElastiCache and DAX.
- Changes from older study material: OAC replaces OAI as the recommended S3 origin protection. Lambda@Edge now has a 30 second timeout and a 50 MB package limit for all four triggers in the CloudFront Developer Guide (older material says 5 seconds and 1 MB for viewer triggers). The AWS General Reference quota table still lists 5 seconds for viewer triggers, so a question can still use that value. Trusted key groups replace root-user CloudFront key pairs.

## Facts and numbers

| Item                                         | Value                                | Notes                                                                              |
| -------------------------------------------- | ------------------------------------ | ---------------------------------------------------------------------------------- |
| Default TTL without a cache policy           | 24 hours                             | Overridden by origin headers within minimum and maximum TTL                        |
| Free invalidation paths                      | 1,000 per month                      | Per account. A wildcard path counts as one.                                        |
| ACM certificate Region                       | `us-east-1`                          | Required for viewer certificates                                                   |
| Origin response timeout                      | 30 seconds default, 1 to 120 seconds | Higher on request                                                                  |
| Cache behaviors per distribution             | 75                                   | Adjustable                                                                         |
| Origins per distribution                     | 100                                  | Adjustable                                                                         |
| Fields per request in field-level encryption | 10                                   | Hard limit                                                                         |
| CloudFront Functions size and memory         | 10 KB and 2 MB                       | Hard limits                                                                        |
| Lambda@Edge timeout                          | 30 seconds                           | All four triggers. The General Reference still lists 5 seconds for viewer triggers |
| Lambda@Edge generated response size          | 40 KB viewer, 1 MB origin            | Hard limits                                                                        |

## Exam traps and tips

- **Users must not reach S3 objects directly, only through CloudFront.** OAC plus a bucket policy for the `cloudfront.amazonaws.com` principal. OAI is the legacy answer. Making the bucket public is wrong.
- **Paid users get access to a whole folder of video segments without changing URLs.** Signed cookies. Signed URLs suit single files.
- **Limit a download link to one client IP range and a start time.** Signed URL with a custom policy. A canned policy has only an expiry.
- **Give a user a time-limited link to upload one object straight to S3.** S3 presigned URL. A CloudFront signed URL is for content served through the distribution.
- **Custom domain on CloudFront, application in `eu-west-1`.** The ACM certificate still goes in `us-east-1`.
- **Add a security header or rewrite a URL on every request at the lowest cost and latency.** CloudFront Functions. Lambda@Edge is for work that needs the body, network calls, or more than a millisecond.
- **Origin needs the `User-Agent` header but the cache hit ratio must stay high.** Origin request policy. Adding the header to the cache policy would split the cache.
- **New JavaScript bundle is deployed many times a day.** Versioned file names. Invalidation costs money after 1,000 paths and does not clear browser caches.
- **Only the payment service may read the card number submitted in a form.** Field-level encryption.
- **Block all viewers from specific countries.** Geo restriction on the distribution.

## Compared with

| Item         | CloudFront signed URL                            | CloudFront signed cookies                   | S3 presigned URL                        |
| ------------ | ------------------------------------------------ | ------------------------------------------- | --------------------------------------- |
| Signed with  | Private key of a key in a trusted key group      | Private key of a key in a trusted key group | IAM credentials of the creator (SigV4)  |
| Scope        | One file, or a path pattern with a custom policy | Many files                                  | One object and one operation            |
| Request path | Edge location, cached                            | Edge location, cached                       | Directly to S3, not cached              |
| Restrictions | Expiry, optional start time and IP range         | Expiry, optional start time and IP range    | Expiry (up to 7 days with SigV4)        |
| URL changes  | Yes                                              | No                                          | Yes                                     |
| Typical use  | Paid download through the CDN                    | Streaming or a members area                 | Direct upload or download of one object |

## References

- [Differences between CloudFront Functions and Lambda@Edge](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/edge-functions-choosing.html)
- [Quotas for CloudFront](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/cloudfront-limits.html)
- [Restrict access to an Amazon S3 origin](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/private-content-restricting-access-to-s3.html)
- [Control the cache key with a policy](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/controlling-the-cache-key.html)
- [Manage how long content stays in the cache](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/Expiration.html)
- [Pay for file invalidation](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/PayingForInvalidation.html)
- [Decide to use signed URLs or signed cookies](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/private-content-choosing-signed-urls-cookies.html)
- [Specify signers that can create signed URLs and signed cookies](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/private-content-trusted-signers.html)
- [Requirements for using SSL/TLS certificates with CloudFront](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/cnames-and-https-requirements.html)
- [Use field-level encryption to help protect sensitive data](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/field-level-encryption.html)
- [Optimize high availability with CloudFront origin failover](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/high_availability_origin_failover.html)
- [Restrictions on Lambda@Edge](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/lambda-at-edge-function-restrictions.html)
