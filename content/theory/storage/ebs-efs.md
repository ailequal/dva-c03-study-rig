---
title: Amazon EBS and Amazon EFS
category: storage
subjects: [Amazon EBS, Amazon EFS]
outline: ["1.3.2", "2.2.1"]
priority: low
last_verified: 2026-12-24
---

# Amazon EBS and Amazon EFS

Amazon EBS gives block volumes to one EC2 instance in one Availability Zone. Amazon EFS gives a shared NFS file system to many instances, containers, and Lambda functions. Exam questions ask you to pick block, file, or object storage (see [S3](s3.md)), and to add shared or persistent storage to Lambda and ECS.

## Core concepts

- **EBS volume.** A network-attached block device. A standard volume lives in one Availability Zone and attaches to instances in that zone only. A Multi-AZ volume keeps a synchronous standby copy in a second zone, but only one copy serves I/O at a time.
- **EBS snapshot.** An incremental point-in-time backup of a volume, stored in S3 by AWS and scoped to a Region.
- **EFS file system.** Elastic NFS storage (NFSv4.1 and NFSv4.0) that grows and shrinks with the files. Regional file systems store data across several Availability Zones. One Zone file systems use one.
- **Mount target.** An NFS endpoint (a network interface with an IP address) in a subnet. Clients mount the file system through the mount target in their own Availability Zone.
- **EFS access point.** An application-specific entry point that enforces a POSIX user and a root directory.

## Features and configuration

### EBS volume types

| Type                | Category                 | Maximum IOPS | Maximum throughput | Size              | Boot volume |
| ------------------- | ------------------------ | ------------ | ------------------ | ----------------- | ----------- |
| `gp3`               | General Purpose SSD      | 80,000       | 2,000 MiB/s        | 1 GiB to 64 TiB   | Yes         |
| `gp2`               | General Purpose SSD      | 16,000       | 250 MiB/s          | 1 GiB to 16 TiB   | Yes         |
| `io2` Block Express | Provisioned IOPS SSD     | 256,000      | 4,000 MiB/s        | 4 GiB to 64 TiB   | Yes         |
| `io1`               | Provisioned IOPS SSD     | 64,000       | 1,000 MiB/s        | 4 GiB to 16 TiB   | Yes         |
| `st1`               | Throughput Optimized HDD | 500          | 500 MiB/s          | 125 GiB to 16 TiB | No          |
| `sc1`               | Cold HDD                 | 250          | 250 MiB/s          | 125 GiB to 16 TiB | No          |

- `gp3` has a baseline of 3,000 IOPS and 125 MiB/s at any size. You provision more independently of size. `gp2` performance depends on size (3 IOPS per GiB) and uses burst credits.
- `io2` Block Express has 99.999% durability. All `io2` volumes are Block Express since April 30, 2025.
- Multi-Attach connects one `io1`, `io2`, or `io2a` volume to up to 16 Nitro instances in the same Availability Zone.
- Multi-AZ volumes (`gp3` and `io2`) replicate every write synchronously to a standby Availability Zone in the same Region. Failover is manual with the `FailoverVolumes` API and is designed to finish in under 10 seconds. You choose Multi-AZ at creation. Multi-AZ volumes do not support Multi-Attach.
- Adaptive Volumes (`gp3a` and `io2a`) bill only for the storage that you use, not for the provisioned size.
- The root volume has `DeleteOnTermination` set to true by default. Additional volumes are preserved by default, except volumes that you attach at launch with the AWS CLI, which are deleted by default.

### EBS snapshots, encryption, and AZ scope

- Snapshots are incremental. Only blocks changed since the last snapshot are saved. You cannot see them in your S3 buckets.
- A snapshot restores to a new volume in any Availability Zone of the Region. Copy a snapshot to use it in another Region or account.
- To move a volume to another Availability Zone: snapshot it, then create a volume from the snapshot in the target zone.
- EBS encryption uses AWS KMS keys. The default key is the AWS managed key `aws/ebs`. It covers data at rest, data in transit between the instance and the volume, and all snapshots of the volume.
- Encryption by default is a per-Region account setting that encrypts every new volume.
- You cannot encrypt an existing unencrypted volume in place. Snapshot it, copy the snapshot with encryption enabled, and create a new volume.

### EFS configuration

- **Mount targets.** Create one in each Availability Zone where clients run. The mount target security group must allow inbound NFS (TCP 2049) from the clients. A file system has mount targets in only one VPC at a time.
- **Performance modes.** General Purpose (default, lowest latency, recommended). Max I/O is a previous generation mode with higher latency, not available for One Zone file systems or Elastic throughput.
- **Throughput modes.** Elastic (recommended, scales automatically, pay per use). Provisioned (fixed throughput that you set). Bursting (throughput scales with stored data and uses burst credits).
- **Storage classes.** EFS Standard, EFS Infrequent Access (IA), and EFS Archive. Lifecycle management moves files to IA after 30 days without access and to Archive after 90 days by default. Archive needs Elastic throughput.
- **Security settings.** Encryption at rest with KMS is chosen at creation. Encryption in transit uses TLS through the EFS mount helper (`amazon-efs-utils`, mount option `tls`). Access is controlled by POSIX permissions, security groups, a file system policy, and the IAM actions `elasticfilesystem:ClientMount`, `elasticfilesystem:ClientWrite`, and `elasticfilesystem:ClientRootAccess`.
- EFS works with Linux clients. Windows instances are not supported.

### EFS with Lambda and ECS

- **Lambda.** The function must be attached to the VPC and connects through an EFS access point. The local mount path starts with `/mnt/`. The execution role needs `elasticfilesystem:ClientMount` (and `ClientWrite` for writes) plus the VPC access permissions. Use it for large libraries or models, and for files shared across invocations and functions. `/tmp` is the alternative for scratch data: 512 MB to 10,240 MB, private to one execution environment. A function can mount either EFS or Amazon S3 Files, not both. See [Lambda](../compute/lambda.md).
- **ECS.** Add a volume with `efsVolumeConfiguration` (`fileSystemId`, `transitEncryption`, `authorizationConfig` with `accessPointId` and `iam`) to the task definition and reference it in `mountPoints`. It works on EC2 and on Fargate platform version 1.4.0 or later. All tasks that mount it share the same files, and the data outlives the tasks. See [ECS and Fargate](../containers/ecs-fargate.md).

## Integrations and patterns

- **Shared content for a fleet.** Web servers in an Auto Scaling group across Availability Zones, ECS tasks, or EKS pods mount one EFS file system.
- **Stateful single instance.** A database on [EC2](../compute/ec2.md) uses an EBS volume, with snapshots for backup. AWS Backup covers both EBS and EFS.

## Security

- Encrypt EBS volumes by default at the account level. Encrypt EFS at creation, and enforce TLS with a file system policy that denies requests where `aws:SecureTransport` is false.
- Sharing an encrypted EBS snapshot with another account requires a customer managed KMS key that the other account can use. A snapshot encrypted with `aws/ebs` becomes shareable once you associate such a customer managed key with it.

## Monitoring and troubleshooting

- **EFS mount hangs or times out.** No mount target in the client's Availability Zone, or the security group blocks TCP 2049. An EBS attach fails when the volume and instance are in different Availability Zones.
- **Lambda cannot mount EFS.** The function is not in the VPC, the mount path does not start with `/mnt/`, or the role lacks `elasticfilesystem:ClientMount`.
- **EFS throughput drops on a Bursting file system.** Burst credits are used up (`BurstCreditBalance`). Switch to Elastic throughput.

## DVA-C03 notes

No change. Amazon EBS and Amazon EFS are in scope for both versions at the same depth. Platform numbers that differ from older study material: `gp3` now reaches 80,000 IOPS, 2,000 MiB/s, and 64 TiB, all `io2` volumes are Block Express, EBS added Multi-AZ volumes and Adaptive Volumes, EFS added the Archive storage class, and Elastic is the recommended EFS throughput mode.

## Facts and numbers

| Item                   | Value                             | Notes                                                |
| ---------------------- | --------------------------------- | ---------------------------------------------------- |
| `gp3` baseline         | 3,000 IOPS and 125 MiB/s          | Included at any size                                 |
| `gp3` maximum          | 80,000 IOPS, 2,000 MiB/s, 64 TiB  | Older material says 16,000 IOPS, 1,000 MiB/s, 16 TiB |
| Multi-Attach instances | 16                                | `io1`, `io2`, and `io2a`, same Availability Zone     |
| EFS lifecycle defaults | 30 days to IA, 90 days to Archive | Based on last access                                 |
| Lambda `/tmp` size     | 512 MB to 10,240 MB               | Ephemeral, per execution environment                 |

## Exam traps and tips

- **Several instances or containers in different Availability Zones need the same files.** EFS. An EBS volume serves I/O in one Availability Zone at a time, even a Multi-AZ volume.
- **Lambda needs more storage than `/tmp`, or storage shared between invocations.** EFS through an access point, with the function in a VPC.
- **Fargate tasks need persistent shared storage.** EFS volume in the task definition. Fargate ephemeral storage is deleted with the task.
- **Move an EBS volume to another Availability Zone, or encrypt an unencrypted volume.** Snapshot, copy (with encryption if needed), then create a new volume.
- **Data disappeared after an instance stop.** It was on instance store, not EBS.

## Compared with

| Aspect             | Amazon EBS                                                    | Amazon EFS           | Amazon S3            |
| ------------------ | ------------------------------------------------------------- | -------------------- | -------------------- |
| Storage type       | Block                                                         | File (NFS)           | Object               |
| Scope              | One Availability Zone (a Multi-AZ volume adds a standby zone) | Region (or One Zone) | Region               |
| Concurrent clients | One instance (16 with Multi-Attach)                           | Thousands            | Unlimited, over HTTP |
| Capacity           | Provisioned size                                              | Elastic              | Unlimited            |

## References

- [Amazon EBS volume types](https://docs.aws.amazon.com/ebs/latest/userguide/ebs-volume-types.html)
- [Amazon EBS Multi-AZ volumes](https://docs.aws.amazon.com/ebs/latest/userguide/ebs-multi-az-volumes.html)
- [Amazon EBS snapshots](https://docs.aws.amazon.com/ebs/latest/userguide/ebs-snapshots.html)
- [Amazon EBS encryption](https://docs.aws.amazon.com/ebs/latest/userguide/ebs-encryption.html)
- [How Amazon EFS works](https://docs.aws.amazon.com/efs/latest/ug/how-it-works.html)
- [Amazon EFS performance specifications](https://docs.aws.amazon.com/efs/latest/ug/performance.html)
- [Managing storage lifecycle for EFS file systems](https://docs.aws.amazon.com/efs/latest/ug/lifecycle-management-efs.html)
- [Configuring Amazon EFS file system access for Lambda functions](https://docs.aws.amazon.com/lambda/latest/dg/configuration-filesystem-efs.html)
- [Configuring file system access for Lambda functions](https://docs.aws.amazon.com/lambda/latest/dg/configuration-filesystem.html)
- [Use Amazon EFS volumes with Amazon ECS](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/efs-volumes.html)
- [Associated KMS keys for Amazon EBS snapshots](https://docs.aws.amazon.com/ebs/latest/userguide/associated-kms-keys.html)
