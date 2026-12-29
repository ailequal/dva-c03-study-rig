---
title: AWS Certificate Manager and AWS Private CA
category: security
subjects: [AWS Certificate Manager, AWS Private CA, Amazon EC2 key pairs]
outline: ["2.2.1", "2.2.2", "2.2.5"]
priority: low
last_verified: 2026-12-24
---

# AWS Certificate Manager and AWS Private CA

AWS Certificate Manager (ACM) issues, stores, and renews TLS certificates for AWS services that terminate HTTPS. AWS Private CA runs a private certificate authority for internal names. Exam questions ask where a certificate can attach, which Region it must be in, when renewal is automatic, and how a developer creates keys and certificates for testing.

## Core concepts

- **Public certificate.** Issued by Amazon's public CA and trusted by browsers. Free of charge, also when exported or issued through the ACME protocol.
- **Private certificate.** Issued by your own CA in AWS Private CA. Trusted only by clients that trust that CA.
- **Imported certificate.** A certificate from another CA that you upload to ACM. ACM stores it but does not renew it.
- **Domain validation.** Proof that you control the domain before a public certificate is issued.
- **Managed renewal.** ACM renews certificates it issued and keeps the same ARN.
- **Key pair.** A public and private key. EC2 uses key pairs for SSH. TLS certificates bind a public key to a domain name.

ACM handles encryption in transit. Encryption at rest is [AWS KMS](kms.md).

## Features and configuration

### Requesting and validating public certificates

```bash
aws acm request-certificate --domain-name example.com \
  --subject-alternative-names "*.example.com" --validation-method DNS
```

| Method | How it works                                                                                             | Renewal                                 |
| ------ | -------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| DNS    | Add the CNAME record that ACM provides. One click with Route 53                                          | Fully automatic while the record exists |
| Email  | Approve a link sent to `admin@`, `administrator@`, `hostmaster@`, `postmaster@`, `webmaster@` the domain | Someone must approve each renewal email |
| HTTP   | Serve a token through a redirect. CloudFront distribution tenants only, no wildcard names                | Automatic while the redirect exists     |

- Prefer DNS validation. Email validation is being deprecated through 2027, and WHOIS-based email lookup is already gone.
- A wildcard `*.example.com` covers one subdomain level and does not cover `example.com` itself. Request both names.
- An email validation link expires after 72 hours.

### Auto-renewal conditions

ACM renews a DNS-validated certificate automatically when both are true:

- The certificate is in use by an AWS service (or was exported).
- The validation CNAME records are still in public DNS.

Not renewed automatically: imported certificates, expired certificates, and private certificates issued directly with the AWS Private CA `IssueCertificate` API. Public certificates are now valid for 198 days and renewal starts 45 days before expiry.

### Where certificates attach

| Service                                          | Certificate Region                                                              |
| ------------------------------------------------ | ------------------------------------------------------------------------------- |
| Application Load Balancer, Network Load Balancer | Same Region as the load balancer                                                |
| Amazon CloudFront                                | `us-east-1` only                                                                |
| API Gateway edge-optimized custom domain         | `us-east-1`                                                                     |
| API Gateway Regional custom domain               | Same Region as the API                                                          |
| Cognito user pool custom domain                  | `us-east-1`                                                                     |
| Elastic Beanstalk, AppSync, OpenSearch Service   | Through their load balancer or CloudFront integration                           |
| App Runner, Amplify custom domain                | The service issues and renews the ACM certificate itself. You do not attach one |

- ACM certificates are Regional. Request one per Region where you need it.
- A standard public certificate's private key cannot be exported, so it cannot be installed on an EC2 instance. Terminate TLS on a load balancer or CloudFront instead.
- Exportable public certificates (requested with `Export` set to `ENABLED`, now at no additional charge) and ACME issuance are the newer options for servers that you run yourself. ACM renews an exported certificate, but you deploy the new one.
- Amazon N2 certificates are a newer ACM type for mutual TLS outside browsers. They chain to Amazon N2 roots that browsers do not trust, use DNS validation only, can be valid up to 395 days, and are exportable by default.

### Imported certificates

```bash
aws acm import-certificate --certificate fileb://cert.pem \
  --private-key fileb://key.pem --certificate-chain fileb://chain.pem
```

You track the expiry and reimport before it. ACM sends `ACM Certificate Approaching Expiration` events to EventBridge every day before expiry (45 days ahead for imported and private certificates, 30 for public by default). In a Region without ACM, upload the certificate to IAM with `aws iam upload-server-certificate`.

### AWS Private CA

- Creates root and subordinate CAs without running your own CA servers.
- Use cases: TLS between internal microservices, mutual TLS (client certificates) for API Gateway or ALB, IoT device identity, code signing, internal host names that a public CA cannot validate.
- ACM can request private certificates from your CA and renews them like public ones when they are in use or exported, starting 60 days before expiry. Private certificates can be exported with their private key.
- Short-lived certificate mode issues certificates valid for at most 7 days and costs less. ACM cannot issue certificates from a short-lived mode CA. A third mode, service-affiliated, ties a CA to one AWS service.

### Certificates and SSH keys for development

Self-signed certificate for local HTTPS testing:

```bash
openssl req -x509 -newkey rsa:2048 -nodes -days 30 \
  -keyout dev.key -out dev.crt -subj "/CN=localhost"
```

Browsers and SDKs do not trust it by default. Use it only for development. It can be imported into ACM for a test load balancer.

EC2 key pair for SSH:

```bash
aws ec2 create-key-pair --key-name dev-key --key-type ed25519 --key-format pem \
  --query KeyMaterial --output text > dev-key.pem
chmod 400 dev-key.pem

ssh-keygen -t ed25519 -f ~/.ssh/dev-key
aws ec2 import-key-pair --key-name dev-key --public-key-material fileb://~/.ssh/dev-key.pub
```

- EC2 keeps only the public key. The private key is returned once and cannot be recovered.
- Supported types: 2048-bit RSA (Linux and Windows) and ED25519 (Linux only). Imported RSA public keys can also be 1024 or 4096 bits. DSA keys are not accepted.
- SSH refuses a private key file with open permissions. Set `chmod 400`.
- EC2 Instance Connect and Systems Manager Session Manager give shell access without long-lived keys. See [Amazon EC2](../compute/ec2.md).

## Integrations and patterns

- HTTPS on an ALB listener or CloudFront distribution with an ACM certificate, and plain HTTP or re-encrypted HTTPS to the targets.
- Custom domain names for [Amazon API Gateway](../networking/api-gateway.md) and [Amazon CloudFront](../networking/cloudfront.md), with [Amazon Route 53](../networking/route-53.md) alias records and DNS validation.
- Mutual TLS: a trust store with a Private CA certificate on API Gateway or an ALB, and client certificates issued by that CA.

## Security

- IAM controls who can request, import, export, and delete certificates.
- ACM protects private keys with KMS. Services use them without exposing them to you.
- Keep SSH private keys out of repositories and AMIs. Prefer Session Manager or EC2 Instance Connect.

## Monitoring and troubleshooting

- **Certificate stuck in `Pending validation`.** The CNAME record is missing or wrong, or nobody approved the email. A request times out after 72 hours.
- **Certificate not listed in CloudFront.** It was requested in a Region other than `us-east-1`.
- **Renewal failed.** The CNAME was deleted or the certificate is not in use. ACM sends AWS Health and EventBridge events before expiry.
- **`Permission denied (publickey)` or "unprotected private key file".** Wrong key or user name, or key file permissions are too open.
- **Clients fail after renewal.** The application pins the certificate. Pin the CA or do not pin.

## DVA-C03 notes

- ACM and AWS Private CA are new entries in the DVA-C03 in-scope service list. DVA-C02 did not list them as services but named AWS Private CA in skill 2.2.2.
- The skill changed from "describe certificate management" to "manage certificates by using AWS services (for example, AWS Certificate Manager, AWS Private CA)". Skill 2.2.5, "generate certificates and SSH keys for development purposes", is unchanged.
- Facts that differ from older study material: 198-day validity and 45-day renewal (not 13 months and 60 days), exportable public certificates, HTTP validation for CloudFront, ACME issuance, Amazon N2 certificates for mutual TLS, and the planned end of email validation.

## Facts and numbers

| Item                              | Value                                                | Notes                                                               |
| --------------------------------- | ---------------------------------------------------- | ------------------------------------------------------------------- |
| Public certificate validity       | 198 days                                             | Was 395 days (13 months)                                            |
| Renewal start                     | 45 days before expiry                                | 60 days for private certificates and for older 395-day certificates |
| Email validation link             | 72 hours                                             |                                                                     |
| ACM certificates per Region       | 2,500                                                | Adjustable                                                          |
| Domain names per certificate      | 10                                                   | Adjustable to 100                                                   |
| Private CA price                  | $400 per month general-purpose, $50 short-lived mode | Plus a fee per certificate                                          |
| Short-lived certificate validity  | 7 days maximum                                       |                                                                     |
| EC2 Instance Connect key lifetime | 60 seconds                                           |                                                                     |

## Exam traps and tips

- **CloudFront needs HTTPS on a custom domain.** Request or import the certificate in `us-east-1`.
- **A certificate must renew with no manual work.** ACM public certificate with DNS validation. An imported certificate is the distractor.
- **Internal services need TLS for private domain names.** AWS Private CA. A public ACM certificate cannot validate private names.
- **TLS must terminate on the EC2 instance itself.** A standard ACM certificate is not exportable. Use a load balancer, or an exportable or third-party certificate.
- **A developer needs HTTPS in a local test environment quickly.** Self-signed certificate with `openssl`.
- **The private key of an EC2 key pair is lost.** It cannot be downloaded again. Create a new key pair and replace the public key on the instance.

## Compared with

| Need                                                             | Use                     |
| ---------------------------------------------------------------- | ----------------------- |
| Public TLS certificate on AWS endpoints                          | ACM public certificate  |
| Certificates for internal names or client authentication         | AWS Private CA          |
| Encryption keys for data at rest                                 | AWS KMS                 |
| Store a third-party certificate's private key for an application | Secrets Manager         |
| Certificates in a Region without ACM                             | IAM server certificates |

## References

- [ACM certificate characteristics and limitations](https://docs.aws.amazon.com/acm/latest/userguide/acm-certificate-characteristics.html)
- [Managed certificate renewal in ACM](https://docs.aws.amazon.com/acm/latest/userguide/managed-renewal.html)
- [Renewal for domains validated by DNS](https://docs.aws.amazon.com/acm/latest/userguide/dns-renewal-validation.html)
- [ACM DNS validation](https://docs.aws.amazon.com/acm/latest/userguide/dns-validation.html)
- [ACM email validation](https://docs.aws.amazon.com/acm/latest/userguide/email-validation.html)
- [ACM HTTP validation](https://docs.aws.amazon.com/acm/latest/userguide/http-validation.html)
- [Services integrated with ACM](https://docs.aws.amazon.com/acm/latest/userguide/acm-services.html)
- [ACM exportable public certificates](https://docs.aws.amazon.com/acm/latest/userguide/acm-exportable-certificates.html)
- [Import certificates into ACM](https://docs.aws.amazon.com/acm/latest/userguide/import-certificate.html)
- [Amazon EventBridge support for ACM](https://docs.aws.amazon.com/acm/latest/userguide/supported-events.html)
- [ACM quotas](https://docs.aws.amazon.com/acm/latest/userguide/acm-limits.html)
- [What is AWS Private CA?](https://docs.aws.amazon.com/privateca/latest/userguide/PcaWelcome.html)
- [AWS Private CA modes](https://docs.aws.amazon.com/privateca/latest/userguide/ca-usage-mode.html)
- [Requirements for using SSL/TLS certificates with CloudFront](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/cnames-and-https-requirements.html)
- [Create a key pair for your Amazon EC2 instance](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/create-key-pairs.html)
