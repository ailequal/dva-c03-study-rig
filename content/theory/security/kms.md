---
title: AWS Key Management Service (KMS) and encryption
category: security
subjects: [AWS KMS, AWS Encryption SDK, AWS CloudHSM]
outline: ["2.2.1", "2.2.3", "2.2.4"]
priority: high
last_verified: 2026-12-24
---

# AWS Key Management Service (KMS) and encryption

AWS KMS creates and stores encryption keys, and runs cryptographic operations with them inside hardware security modules. Most AWS services use it for encryption at rest. Exam questions cover which key type to choose, how envelope encryption works, which API action fits, who can use a key (especially across accounts), rotation, and how to fix `ThrottlingException`.

## Core concepts

- **KMS key.** A logical key with an ID, an ARN, metadata, a key policy, and key material. The older name is customer master key (CMK).
- **Key material.** The secret bits used in cryptographic operations. For KMS-generated keys it never leaves KMS unencrypted.
- **Data key.** A symmetric key that KMS generates and that you use outside KMS to encrypt data. KMS does not store it.
- **Envelope encryption.** Encrypt data with a data key, encrypt the data key with a KMS key, and store the encrypted data key next to the data.
- **Key policy.** The resource-based policy on a KMS key. Every key has one, and it is the primary access control. A key that is shared through AWS RAM also gets a second key policy named `AWS_RAM`.
- **Grant.** A way to delegate a subset of key operations to a principal without editing policies.
- **Encryption context.** Non-secret key-value pairs bound to a ciphertext. The same pairs must be supplied to decrypt.
- **Alias.** A friendly name such as `alias/orders-key` that points to one KMS key in one Region.
- **Encryption at rest.** Protecting stored data (S3 objects, EBS volumes, table items). Uses KMS keys or service-owned keys.
- **Encryption in transit.** Protecting data on the network with TLS. Uses certificates, not KMS. See [ACM and AWS Private CA](acm-private-ca.md).

KMS keys are Regional. A key ARN looks like `arn:aws:kms:eu-west-1:111122223333:key/1234abcd-12ab-34cd-56ef-1234567890ab`.

## Features and configuration

### Key types by ownership

| Property              | Customer managed key       | AWS managed key                                   | AWS owned key                      |
| --------------------- | -------------------------- | ------------------------------------------------- | ---------------------------------- |
| Created by            | You                        | An AWS service, in your account                   | An AWS service, in its own account |
| Alias                 | You choose                 | `alias/aws/<service>`, for example `alias/aws/s3` | Not visible                        |
| Key policy            | You control it             | Read-only                                         | Not visible                        |
| Rotation              | Optional, configurable     | Every year, fixed                                 | Decided by the service             |
| CloudTrail visibility | Yes                        | Yes                                               | No                                 |
| Cross-account use     | Yes                        | No                                                | Not applicable                     |
| Cost                  | $1 per month plus requests | No monthly fee, requests are charged              | Free                               |

AWS managed keys are a legacy type. New services use AWS owned keys by default and offer customer managed keys as an option. Choose a customer managed key when you need to control the key policy, share across accounts, set the rotation schedule, disable the key, or audit every use.

### Symmetric, asymmetric, and HMAC keys

| Key spec                                                             | Key usage                          | Notes                                                           |
| -------------------------------------------------------------------- | ---------------------------------- | --------------------------------------------------------------- |
| `SYMMETRIC_DEFAULT` (AES-256-GCM)                                    | `ENCRYPT_DECRYPT`                  | Default. Used by AWS service integrations. Key never leaves KMS |
| `RSA_2048`, `RSA_3072`, `RSA_4096`                                   | `ENCRYPT_DECRYPT` or `SIGN_VERIFY` | Public key can be downloaded with `GetPublicKey`                |
| `ECC_NIST_P256`, `ECC_NIST_P384`, `ECC_NIST_P521`, `ECC_SECG_P256K1` | `SIGN_VERIFY` or `KEY_AGREEMENT`   | No encryption. `ECC_SECG_P256K1` is `SIGN_VERIFY` only          |
| `HMAC_224`, `HMAC_256`, `HMAC_384`, `HMAC_512`                       | `GENERATE_VERIFY_MAC`              | `GenerateMac`, `VerifyMac`                                      |

- A key's spec and usage cannot change after creation.
- Asymmetric and HMAC keys have no automatic rotation and do not accept an encryption context.
- Use asymmetric keys when a party outside AWS must encrypt or verify without calling KMS, or for digital signatures (`Sign`, `Verify`).
- KMS also offers post-quantum key specs (ML-DSA, ML-KEM) and Ed25519. They are not expected on the exam.

### Key material origin

| Origin               | Meaning                                                                           | Automatic rotation                                             |
| -------------------- | --------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| `AWS_KMS`            | KMS generates the material. Default                                               | Yes (symmetric)                                                |
| `EXTERNAL`           | You import the material (bring your own key). You can set an expiry and delete it | No, but on-demand rotation works after you import new material |
| `AWS_CLOUDHSM`       | Material lives in your CloudHSM cluster (custom key store)                        | No                                                             |
| `EXTERNAL_KEY_STORE` | Material lives in a key manager outside AWS (XKS)                                 | No                                                             |

### Envelope encryption step by step

`Encrypt` accepts at most 4,096 bytes, so larger data is encrypted locally with a data key.

Encrypt:

1. Call `GenerateDataKey` with a KMS key ID and `KeySpec=AES_256`.
2. KMS returns `Plaintext` (the data key) and `CiphertextBlob` (the same data key encrypted under the KMS key).
3. Encrypt the data locally with the plaintext data key.
4. Erase the plaintext data key from memory.
5. Store the encrypted data key together with the encrypted data.

Decrypt:

1. Read the encrypted data key that is stored with the data.
2. Call `Decrypt` with the encrypted data key. KMS returns the plaintext data key.
3. Decrypt the data locally, then erase the plaintext data key.

Only the small data key travels to KMS, so data size is unlimited, network cost is low, and each object can have its own data key.

```python
import boto3
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
import os

kms = boto3.client("kms")
ctx = {"tenant": "acme"}

dk = kms.generate_data_key(KeyId="alias/orders-key", KeySpec="AES_256", EncryptionContext=ctx)
nonce = os.urandom(12)
ciphertext = AESGCM(dk["Plaintext"]).encrypt(nonce, b"large payload ...", None)
stored = {"key": dk["CiphertextBlob"], "nonce": nonce, "data": ciphertext}

plain_key = kms.decrypt(CiphertextBlob=stored["key"], EncryptionContext=ctx)["Plaintext"]
data = AESGCM(plain_key).decrypt(stored["nonce"], stored["data"], None)
```

### API actions

| Action                            | Input                                | Output                                          | Use                                                                 |
| --------------------------------- | ------------------------------------ | ----------------------------------------------- | ------------------------------------------------------------------- |
| `Encrypt`                         | Up to 4,096 bytes of plaintext       | Ciphertext                                      | Small secrets such as a password or a data key                      |
| `Decrypt`                         | Ciphertext                           | Plaintext                                       | Decrypt small data or an encrypted data key                         |
| `GenerateDataKey`                 | Key ID, `KeySpec` or `NumberOfBytes` | Plaintext and encrypted data key                | Envelope encryption now                                             |
| `GenerateDataKeyWithoutPlaintext` | Same                                 | Encrypted data key only                         | Create a key now, use it later in another component                 |
| `ReEncrypt`                       | Ciphertext, destination key          | New ciphertext                                  | Change the KMS key or encryption context without exposing plaintext |
| `GenerateDataKeyPair`             | Key pair spec                        | Public key, plaintext and encrypted private key | Asymmetric envelope use cases                                       |
| `GenerateRandom`                  | Byte count                           | Random bytes                                    | Cryptographically secure random data                                |
| `Sign`, `Verify`                  | Message or digest                    | Signature, validity                             | Asymmetric signing keys                                             |

- For symmetric keys, `Decrypt` does not need `KeyId`. KMS reads it from the ciphertext metadata. Passing it is still best practice, and a mismatch returns `IncorrectKeyException`. Asymmetric decryption requires the key ID and algorithm.
- `ReEncrypt` needs `kms:ReEncryptFrom` on the source key and `kms:ReEncryptTo` on the destination key.
- `Decrypt` cannot read output of the AWS Encryption SDK or the S3 Encryption Client. Those have their own message formats.

```bash
aws kms encrypt --key-id alias/orders-key \
  --plaintext fileb://secret.txt \
  --query CiphertextBlob --output text | base64 --decode > secret.enc

aws kms decrypt --ciphertext-blob fileb://secret.enc \
  --query Plaintext --output text | base64 --decode

aws kms generate-data-key --key-id alias/orders-key --key-spec AES_256
```

The CLI returns binary values as base64 text. Use `fileb://` for binary input.

### Key policies, IAM policies, and grants

A request to use a key is allowed only when the key policy allows it, directly or by delegating to IAM.

- **Key policy.** Required. If the key policy does not mention a principal or the account, IAM policies alone cannot grant access. This differs from most resource-based policies.
- **IAM policies.** Work only when the key policy contains the "enable IAM policies" statement, which names the account root as principal.
- **Grants.** Created with `CreateGrant` for one grantee principal and a list of operations. Removed with `RetireGrant` or `RevokeGrant`. AWS services create grants for you, for example EBS when a volume is attached. Use grants for temporary or programmatic delegation.

Default key policy statement that enables IAM policies:

```json
{
  "Sid": "EnableIAMUserPermissions",
  "Effect": "Allow",
  "Principal": { "AWS": "arn:aws:iam::111122223333:root" },
  "Action": "kms:*",
  "Resource": "*"
}
```

Useful condition keys: `kms:ViaService` (allow use only through a service such as `s3.eu-west-1.amazonaws.com`), `kms:EncryptionContext:<key>`, `kms:CallerAccount`, `kms:GrantIsForAWSResource`.

Typical application permissions: `kms:Decrypt` to read, `kms:GenerateDataKey` to write with envelope encryption, `kms:Encrypt` for direct encryption. `kms:DescribeKey` is often needed by services.

### Cross-account key use

Both sides must allow it:

1. The key policy in the owning account names the external account or a principal in it.
2. An IAM policy in the external account allows the KMS actions on the key ARN.

```json
{
  "Sid": "AllowUseFromAccountB",
  "Effect": "Allow",
  "Principal": { "AWS": "arn:aws:iam::444455556666:role/reader" },
  "Action": ["kms:Decrypt", "kms:DescribeKey"],
  "Resource": "*"
}
```

- The external caller must reference the key by its key ARN or alias ARN, not by key ID or alias name.
- AWS managed keys cannot be shared with other accounts. Cross-account S3 objects, EBS snapshots, RDS snapshots, and Secrets Manager secrets need a customer managed key. For an EBS snapshot already encrypted with `aws/ebs`, EBS can associate a customer managed key with the snapshot, which then makes it shareable.
- Only cryptographic and a few read operations work across accounts. Management operations do not.

### Key rotation

| Method           | Applies to                                            | Detail                                                                          |
| ---------------- | ----------------------------------------------------- | ------------------------------------------------------------------------------- |
| Automatic        | Customer managed symmetric keys with `AWS_KMS` origin | Off by default. Period from 90 to 2,560 days, default 365                       |
| On-demand        | Symmetric keys with `AWS_KMS` or `EXTERNAL` origin    | `RotateKeyOnDemand`. At most 25 per key. Does not change the automatic schedule |
| AWS managed keys | All AWS managed keys                                  | Every year. Cannot be changed or disabled                                       |
| Manual           | Asymmetric keys, HMAC keys, custom key store keys     | Create a new key and repoint the alias with `UpdateAlias`                       |

```bash
aws kms enable-key-rotation --key-id 1234abcd-12ab-34cd-56ef-1234567890ab \
  --rotation-period-in-days 180
aws kms rotate-key-on-demand --key-id 1234abcd-12ab-34cd-56ef-1234567890ab
aws kms get-key-rotation-status --key-id 1234abcd-12ab-34cd-56ef-1234567890ab
aws kms disable-key-rotation --key-id 1234abcd-12ab-34cd-56ef-1234567890ab
```

Rotation creates new key material inside the same KMS key. The key ID, ARN, alias, and policies stay the same, so applications need no change. KMS keeps all older material and picks the right one on decrypt. Rotation does not re-encrypt existing data and does not rotate data keys already issued. With manual rotation the key ID changes, so keep the old key to decrypt old data.

### Aliases

- Format `alias/<name>`. The prefix `alias/aws/` is reserved for AWS managed keys.
- An alias is Regional and points to one key. The same alias name can exist in each Region and point to a different key there, which keeps code portable across Regions.
- `UpdateAlias` repoints an alias to another key.
- An alias works as `KeyId` in cryptographic operations. An alias ARN in the `Resource` element of an IAM policy refers to the alias itself (for alias operations such as `kms:UpdateAlias`), not to the key. To control access to the key, use the key ARN there, or the `kms:RequestAlias` and `kms:ResourceAliases` condition keys.

### Multi-Region keys

- A set of keys in different Regions with the same key ID (prefix `mrk-`) and the same key material. Data encrypted in one Region can be decrypted in another without a cross-Region call.
- One primary key and replica keys created with `ReplicateKey`. Each has its own key policy, aliases, and grants. Rotation is set on the primary and copied to replicas.
- They are not global and are never replicated automatically. A single-Region key cannot be converted to a multi-Region key.
- Use them for client-side encryption in multi-Region applications, disaster recovery, and DynamoDB global tables with client-side encryption. Most service integrations still treat them like single-Region keys. S3 Cross-Region Replication still decrypts and re-encrypts.

### Encryption context

- Optional key-value pairs passed to `Encrypt`, `GenerateDataKey`, and `Decrypt` for symmetric keys.
- Used as additional authenticated data. Decryption fails with `InvalidCiphertextException` unless the exact same pairs (case-sensitive) are supplied.
- Not secret. It appears in plaintext in CloudTrail, which makes it useful for auditing. Do not put sensitive data in it.
- Can be required in policies and grants with `kms:EncryptionContext:<key>`.
- Services set it for you. S3 uses the object ARN, or the bucket ARN when S3 Bucket Keys are on.

### Deleting and disabling keys

- `ScheduleKeyDeletion` sets a waiting period of 7 to 30 days (default 30). The key state is `PendingDeletion` and the key cannot be used. `CancelKeyDeletion` restores it.
- After deletion, all data encrypted under the key is unrecoverable.
- `DisableKey` blocks use at once and is reversible. Prefer it when unsure.

### Request quotas and throttling

- `Encrypt`, `Decrypt`, `GenerateDataKey`, `GenerateDataKeyWithoutPlaintext`, `ReEncrypt`, and `GenerateRandom` share one request quota per account and Region for symmetric keys. `GenerateMac` and `VerifyMac` on HMAC keys count against the same quota.
- Calls that AWS services make on your behalf (S3 with SSE-KMS, for example) count against the same quota.
- Above the quota KMS returns `ThrottlingException` (HTTP 400).
- For cross-account requests, KMS throttles the calling account, not the account that owns the key.

Fixes, in the order the exam prefers:

1. Retry with exponential backoff and jitter. The SDKs do this automatically.
2. Cache data keys. Use data key caching in the AWS Encryption SDK, S3 Bucket Keys for SSE-KMS, and a longer data key reuse period in SQS.
3. Request a quota increase in Service Quotas.

### S3 Bucket Keys

Without a bucket key, S3 calls KMS for every object written or read with SSE-KMS. With S3 Bucket Keys, S3 gets a short-lived bucket-level key from KMS and derives per-object data keys from it.

- Cuts KMS request cost by up to 99 percent and removes most `ThrottlingException` errors on busy buckets.
- No change to client code. Enable it in the bucket's default encryption or per request with `x-amz-server-side-encryption-bucket-key-enabled`.
- The encryption context becomes the bucket ARN, so CloudTrail shows fewer KMS events and they reference the bucket, not the object. Update key policies that match on the object ARN.
- Applies to new objects. Existing objects need a copy.
- Not supported for DSSE-KMS.

### AWS Encryption SDK

A client-side encryption library (Java, Python, JavaScript, .NET, C, Go, Rust, and a CLI) that implements envelope encryption for you.

- You configure a keyring (or master key provider) that names the wrapping keys, for example one or more KMS keys.
- It generates a unique data key per message, encrypts the data, and stores the encrypted data keys with the ciphertext in one portable encrypted message.
- A message can be wrapped under several keys, for example KMS keys in two Regions.
- **Data key caching** reuses data keys for several messages to cut KMS calls and latency. You bound the reuse with a maximum age, maximum messages, and maximum bytes. It trades some security for performance, so use it only when needed.
- It is not compatible with the S3 Encryption Client or the AWS Database Encryption SDK (the renamed DynamoDB Encryption Client).

### AWS CloudHSM

CloudHSM gives you single-tenant hardware security modules in your VPC that you manage yourself, with keys that AWS cannot access. Choose it only when a requirement demands dedicated HSMs or direct HSM APIs (PKCS #11, JCE). KMS can use a CloudHSM cluster as a custom key store. CloudHSM is not in the exam's in-scope list. Know it as the "dedicated, single-tenant HSM" answer.

### Client-side and server-side encryption

- **Server-side encryption (SSE).** The service encrypts after it receives the data and decrypts before it returns it. The data travels under TLS. The application code does not change.
- **Client-side encryption (CSE).** The application encrypts before sending. The service stores ciphertext and never sees plaintext or keys. The application must manage the envelope encryption, usually with the AWS Encryption SDK or the S3 Encryption Client.

| Service                          | Server-side options                                            | Default                                                                                                        | Client-side option                                     |
| -------------------------------- | -------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| Amazon S3                        | SSE-S3, SSE-KMS, DSSE-KMS, SSE-C                               | SSE-S3 on every new object                                                                                     | S3 Encryption Client                                   |
| Amazon DynamoDB                  | AWS owned key, AWS managed key, customer managed key           | AWS owned key, always encrypted                                                                                | AWS Database Encryption SDK                            |
| Amazon SQS                       | SSE-SQS, SSE-KMS                                               | SSE-SQS on new queues                                                                                          | Encrypt the message body in code                       |
| Amazon SNS                       | SSE-KMS                                                        | Off                                                                                                            | Encrypt the message in code                            |
| Amazon EBS                       | KMS key per volume                                             | Off unless "encryption by default" is set for the Region                                                       | Encrypt in the operating system                        |
| Amazon RDS and Aurora            | KMS key, set at creation. Aurora can also use an AWS owned key | RDS: off unless enabled at creation. Aurora: new clusters are encrypted with an AWS owned key since 2026-02-18 | Encrypt columns in code                                |
| AWS Lambda environment variables | AWS managed key or customer managed key                        | AWS managed key                                                                                                | Encrypt values with KMS before deploy, decrypt in code |
| Kinesis Data Streams             | SSE-KMS                                                        | Off                                                                                                            | Encrypt records in the producer                        |
| Secrets Manager                  | `aws/secretsmanager` or customer managed key                   | Always encrypted                                                                                               | Not applicable                                         |
| CloudWatch Logs                  | Service key or customer managed key                            | Always encrypted                                                                                               | Not applicable                                         |

S3 details that questions use:

- SSE-S3: header `x-amz-server-side-encryption: AES256`. Keys fully managed by S3.
- SSE-KMS: header value `aws:kms`, optional `x-amz-server-side-encryption-aws-kms-key-id`. Uploads need `kms:GenerateDataKey`. Downloads need `kms:Decrypt`. Multipart uploads need both.
- DSSE-KMS: header value `aws:kms:dsse`. Two layers of encryption for compliance.
- SSE-C: you send the key in `x-amz-server-side-encryption-customer-*` headers on every request, over HTTPS only. S3 does not store the key. Since April 2026 SSE-C is disabled by default on new buckets and must be enabled with `PutBucketEncryption`.
- To encrypt an existing unencrypted RDS instance or EBS volume, create a snapshot, copy it with encryption, and restore from the copy. RDS also has newer routes, listed in [RDS and Aurora](../database/rds-aurora.md).

See [Amazon S3](../storage/s3.md), [Amazon DynamoDB](../database/dynamodb.md), and [Amazon SQS](../integration/sqs.md).

## Integrations and patterns

- **Lambda.** Environment variables are encrypted at rest with an AWS managed key by default. For a customer managed key, the user who configures the function needs `kms:CreateGrant` and `kms:Encrypt`, and Lambda creates a grant on the key. The execution role needs `kms:Decrypt` when the code decrypts values that were encrypted client-side with the encryption helpers. See [Secrets Manager and Parameter Store](secrets-manager-parameter-store.md) and [AWS Lambda](../compute/lambda.md).
- **Secrets Manager and Parameter Store.** Both encrypt values with KMS. Callers need `kms:Decrypt` when a customer managed key is used.
- **S3.** SSE-KMS with S3 Bucket Keys for cost. A bucket policy can deny uploads without the `s3:x-amz-server-side-encryption` header value `aws:kms`.
- **SQS and SNS.** A producer needs `kms:GenerateDataKey` and `kms:Decrypt`. A consumer needs `kms:Decrypt`. An SNS topic or S3 event source that sends to an encrypted queue needs the service principal in the key policy, which is not possible with the AWS managed key.
- **CloudWatch Logs, Kinesis, EBS, RDS, DynamoDB.** All take a KMS key ID in their configuration.
- **Private access.** KMS has an interface VPC endpoint. Add `aws:SourceVpce` conditions in the key policy when needed.

## Security

- Give applications only the operations they use, on specific key ARNs. Separate key administrators from key users in the key policy.
- Use `kms:ViaService` to allow a key only through a given service, and encryption context conditions to bind keys to tenants or resources.
- Use one key per data classification or per tenant when isolation matters.
- Enforce encryption in transit separately, for example with a bucket policy that denies requests where `aws:SecureTransport` is `false`.
- KMS HSMs are validated under FIPS 140-3 Level 3. Key material generated in KMS cannot be exported.

## Monitoring and troubleshooting

- **`ThrottlingException`.** Request rate above the quota. Use backoff, data key caching, or S3 Bucket Keys, or raise the quota.
- **`AccessDeniedException`.** The key policy does not allow the principal, IAM is not enabled in the key policy, the IAM policy lacks the action, or a cross-account caller used a key ID in place of the ARN.
- **`InvalidCiphertextException`.** Wrong or missing encryption context, corrupted ciphertext, or ciphertext not produced by KMS.
- **`IncorrectKeyException`.** The `KeyId` passed to `Decrypt` is not the key that encrypted the data.
- **`KMSInvalidStateException`, `DisabledException`.** The key is disabled or pending deletion.
- **`NotFoundException`.** Wrong key ID, alias, or Region. Keys and aliases are Regional.
- **`ValidationException` on `Encrypt`.** Plaintext larger than 4,096 bytes. Use envelope encryption.
- **Lambda `KMSAccessDeniedException` or `KMSDisabledException`.** The function cannot decrypt its environment variables. Fix the key state, the grant (assign the key to the function again to recreate it), or the `kms:Decrypt` permission of the execution role when the encryption helpers are used.
- **S3 `AccessDenied` on `GetObject` with a valid S3 policy.** Missing `kms:Decrypt` on the object's KMS key.
- CloudTrail records every KMS API call, including calls made by services, with the encryption context. Create a CloudWatch alarm on use of a key that is pending deletion.

## DVA-C03 notes

- DVA-C03 merges the DVA-C02 encryption task (2.2) and sensitive data task (2.3) into one Task 2.2 with 7 skills. KMS maps to 2.2.1 (apply encryption at rest and in transit), 2.2.3 (select and apply client-side or server-side encryption), and 2.2.4 (use encryption keys to encrypt and decrypt data).
- DVA-C02 had separate skills for "use encryption across account boundaries" (2.2.6) and "enable and disable key rotation" (2.2.7). They are not listed separately in DVA-C03. The exam guide states that the consolidation does not reduce emphasis on these topics.
- The verbs changed from "define" and "describe" to "apply" and "select and apply", so expect scenario questions rather than definitions.
- Changes since most DVA-C02 material was written: the rotation period is configurable (90 to 2,560 days), on-demand rotation exists (25 per key), the symmetric request quotas are 10,000, 20,000, or 100,000 per second (older material says 5,500, 10,000, or 50,000), S3 encrypts all new objects with SSE-S3 by default, SSE-C is disabled by default on new buckets, and the DynamoDB Encryption Client is now the AWS Database Encryption SDK.

## Facts and numbers

| Item                                                      | Value                                | Notes                                                                                           |
| --------------------------------------------------------- | ------------------------------------ | ----------------------------------------------------------------------------------------------- |
| `Encrypt` plaintext, symmetric key                        | 4,096 bytes                          | Hard limit                                                                                      |
| `Encrypt` plaintext, `RSA_2048` with `RSAES_OAEP_SHA_256` | 190 bytes                            | 318 for `RSA_3072`, 446 for `RSA_4096`                                                          |
| `GenerateDataKey` size                                    | 1 to 1,024 bytes                     | `AES_256` and `AES_128` through `KeySpec`                                                       |
| Symmetric cryptographic operations quota                  | 10,000 requests per second           | 20,000 in some Regions, 100,000 in `us-east-1`, `us-west-2`, `eu-west-1`. Shared and adjustable |
| RSA cryptographic operations quota                        | 1,000 requests per second            | Shared and adjustable                                                                           |
| Automatic rotation period                                 | 90 to 2,560 days                     | Default 365                                                                                     |
| On-demand rotations per key                               | 25                                   | Not adjustable                                                                                  |
| AWS managed key rotation                                  | Every year                           | Was every 3 years before May 2022                                                               |
| Key deletion waiting period                               | 7 to 30 days                         | Default 30                                                                                      |
| Key policy size                                           | 32 KB                                | 32,768 bytes. `PutKeyPolicy` returns `LimitExceededException` above it                          |
| Customer managed keys per Region                          | 100,000                              | Adjustable                                                                                      |
| Aliases per key                                           | 50                                   | Adjustable                                                                                      |
| Grants per key                                            | 50,000                               | Adjustable                                                                                      |
| Customer managed key price                                | $1 per month                         | Each of the first two rotations adds $1 per month                                               |
| Request price                                             | $0.03 per 10,000 requests            | 20,000 free requests per month                                                                  |
| S3 Bucket Keys saving                                     | Up to 99 percent of KMS request cost | New objects only. Not supported for DSSE-KMS                                                    |
| SQS data key reuse period                                 | 1 minute to 24 hours                 | Default 5 minutes                                                                               |

## Exam traps and tips

- **Encrypt a 1 MB file with KMS.** Call `GenerateDataKey` and encrypt locally (envelope encryption). `Encrypt` is limited to 4 KB.
- **High-volume S3 uploads with SSE-KMS return `ThrottlingException`.** Enable S3 Bucket Keys. For your own client-side encryption, enable data key caching in the AWS Encryption SDK.
- **Rotate a customer managed key without changing application code.** Enable automatic rotation. The key ID and alias stay the same. Creating a new key and re-encrypting everything is the distractor.
- **A compliance rule requires rotation every 90 days.** Set `RotationPeriodInDays` to 90, or use `RotateKeyOnDemand`. Rotation is no longer fixed at one year.
- **Share an encrypted snapshot or S3 objects with another account.** Use a customer managed key, allow the other account in the key policy, and allow the key in the other account's IAM policy. AWS managed keys cannot be shared.
- **Move ciphertext to a new KMS key without the application seeing plaintext.** `ReEncrypt`.
- **A component creates data keys for another component to use later.** `GenerateDataKeyWithoutPlaintext`.
- **`Decrypt` fails after the code was changed to add tenant information.** The encryption context must match the one used to encrypt.
- **An IAM policy allows `kms:Decrypt` but access is denied in the same account.** The key policy does not delegate to IAM or does not name the principal.
- **Data encrypted client-side in one Region must be decrypted in another.** Multi-Region keys.
- **Audit every use of the key.** Customer managed key (or AWS managed key) with CloudTrail. AWS owned keys are not visible.
- **Data must be encrypted before it leaves the application, and AWS must never see plaintext.** Client-side encryption. SSE-KMS is the distractor.
- **The company keeps its own keys outside AWS but wants S3 to do the encryption work.** SSE-C, which must be enabled on new buckets.
- **A key was deleted by mistake last week.** If still inside the 7 to 30 day waiting period, call `CancelKeyDeletion`. After that the data is lost.
- **A regulation requires a dedicated single-tenant HSM.** AWS CloudHSM, optionally as a KMS custom key store.

## Compared with

| Need                                                  | Use                              | Not                          |
| ----------------------------------------------------- | -------------------------------- | ---------------------------- |
| Managed keys integrated with AWS services             | AWS KMS                          | CloudHSM                     |
| Dedicated single-tenant HSM under your control        | AWS CloudHSM                     | KMS standard key store       |
| Store and rotate a database password                  | Secrets Manager (which uses KMS) | KMS alone                    |
| TLS certificates for encryption in transit            | ACM                              | KMS                          |
| Client-side envelope encryption library               | AWS Encryption SDK               | Calling `Encrypt` per record |
| Lowest effort S3 encryption                           | SSE-S3                           | SSE-KMS                      |
| S3 encryption with audit trail and key policy control | SSE-KMS                          | SSE-S3                       |

## References

- [AWS KMS keys: key types and concepts](https://docs.aws.amazon.com/kms/latest/developerguide/concepts.html)
- [Key spec reference](https://docs.aws.amazon.com/kms/latest/developerguide/symm-asymm-choose-key-spec.html)
- [Data keys](https://docs.aws.amazon.com/kms/latest/developerguide/data-keys.html)
- [Encrypt API reference](https://docs.aws.amazon.com/kms/latest/APIReference/API_Encrypt.html)
- [GenerateDataKey API reference](https://docs.aws.amazon.com/kms/latest/APIReference/API_GenerateDataKey.html)
- [ReEncrypt API reference](https://docs.aws.amazon.com/kms/latest/APIReference/API_ReEncrypt.html)
- [Decrypt API reference](https://docs.aws.amazon.com/kms/latest/APIReference/API_Decrypt.html)
- [Default key policy](https://docs.aws.amazon.com/kms/latest/developerguide/key-policy-default.html)
- [Grants in AWS KMS](https://docs.aws.amazon.com/kms/latest/developerguide/grants.html)
- [Allowing users in other accounts to use a KMS key](https://docs.aws.amazon.com/kms/latest/developerguide/key-policy-modifying-external-accounts.html)
- [Rotate AWS KMS keys](https://docs.aws.amazon.com/kms/latest/developerguide/rotate-keys.html)
- [Perform on-demand key rotation](https://docs.aws.amazon.com/kms/latest/developerguide/rotating-keys-on-demand.html)
- [Aliases in AWS KMS](https://docs.aws.amazon.com/kms/latest/developerguide/kms-alias.html)
- [Multi-Region keys in AWS KMS](https://docs.aws.amazon.com/kms/latest/developerguide/multi-region-keys-overview.html)
- [Encryption context](https://docs.aws.amazon.com/kms/latest/developerguide/encrypt_context.html)
- [Delete an AWS KMS key](https://docs.aws.amazon.com/kms/latest/developerguide/deleting-keys.html)
- [AWS KMS request quotas](https://docs.aws.amazon.com/kms/latest/developerguide/requests-per-second.html)
- [AWS KMS resource quotas](https://docs.aws.amazon.com/kms/latest/developerguide/resource-limits.html)
- [Throttling AWS KMS requests](https://docs.aws.amazon.com/kms/latest/developerguide/throttling.html)
- [Key stores, including AWS CloudHSM key stores](https://docs.aws.amazon.com/kms/latest/developerguide/key-store-overview.html)
- [Reducing the cost of SSE-KMS with Amazon S3 Bucket Keys](https://docs.aws.amazon.com/AmazonS3/latest/userguide/bucket-key.html)
- [Using server-side encryption with AWS KMS keys (SSE-KMS)](https://docs.aws.amazon.com/AmazonS3/latest/userguide/UsingKMSEncryption.html)
- [Using server-side encryption with customer-provided keys (SSE-C)](https://docs.aws.amazon.com/AmazonS3/latest/userguide/ServerSideEncryptionCustomerKeys.html)
- [Configuring default encryption for S3 buckets](https://docs.aws.amazon.com/AmazonS3/latest/userguide/default-bucket-encryption.html)
- [What is the AWS Encryption SDK?](https://docs.aws.amazon.com/encryption-sdk/latest/developer-guide/introduction.html)
- [Data key caching in the AWS Encryption SDK](https://docs.aws.amazon.com/encryption-sdk/latest/developer-guide/data-key-caching.html)
- [Securing Lambda environment variables](https://docs.aws.amazon.com/lambda/latest/dg/configuration-envvars-encryption.html)
- [AWS KMS pricing](https://aws.amazon.com/kms/pricing/)
