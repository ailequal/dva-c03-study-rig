---
title: Amazon RDS and Amazon Aurora
category: database
subjects: [Amazon RDS, Amazon Aurora, Amazon RDS Proxy]
outline: ["1.2.1", "1.3.2", "2.1.5", "2.2.1", "2.2.7", "4.3.1"]
priority: medium
last_verified: 2026-12-24
---

# Amazon RDS and Amazon Aurora

Amazon RDS runs managed relational databases (MySQL, MariaDB, PostgreSQL, Oracle, SQL Server, Db2). Amazon Aurora is the AWS-built engine that is compatible with MySQL and PostgreSQL. Developer exam questions cover availability versus read scaling, connection management from Lambda, passwordless authentication, encryption, and credential rotation.

## Core concepts

- **DB instance.** One database server with an endpoint (DNS name and port). It runs in a VPC subnet group and is protected by security groups.
- **Multi-AZ.** A standby copy in another Availability Zone for high availability. Failover is automatic and the endpoint name stays the same.
- **Read replica.** An asynchronous copy that serves read-only queries. It has its own endpoint.
- **Aurora DB cluster.** One writer instance and up to 15 Aurora Replicas that share one cluster volume. The volume keeps six copies of the data across three Availability Zones.
- **Parameter group.** Engine settings such as `rds.force_ssl` or `max_connections`.
- **Automated backup and snapshot.** Daily backups plus transaction logs give point-in-time recovery. Snapshots are manual and kept until you delete them.

## Features and configuration

### Multi-AZ and read replicas

| Aspect       | Multi-AZ DB instance     | Multi-AZ DB cluster                | Read replica                              |
| ------------ | ------------------------ | ---------------------------------- | ----------------------------------------- |
| Purpose      | High availability        | High availability plus reads       | Read scaling                              |
| Replication  | Synchronous              | Semisynchronous                    | Asynchronous                              |
| Copies       | 1 standby                | 2 readable standbys in 2 other AZs | Up to 15 per primary                      |
| Serves reads | No                       | Yes, through the reader endpoint   | Yes, through its own endpoint             |
| Failover     | Automatic, same endpoint | Automatic                          | Manual promotion to a standalone instance |
| Scope        | One Region               | One Region                         | Same Region or cross-Region               |

- A Multi-AZ DB instance failover typically takes 60 to 120 seconds. The application reconnects to the same endpoint.
- Multi-AZ DB clusters exist for RDS for MySQL and RDS for PostgreSQL.
- A read replica needs automated backups enabled on the source. Replica lag means reads can be stale.
- The application must send reads to the replica endpoint. RDS does not split reads and writes for you.
- A promoted read replica becomes an independent database. Use this for disaster recovery or migration.
- A read replica can itself be Multi-AZ.

### RDS Proxy

- A managed connection pool between the application and the database. Many client connections share fewer database connections (multiplexing).
- Supports RDS for MySQL, MariaDB, PostgreSQL, and SQL Server, plus Aurora MySQL and Aurora PostgreSQL.
- The proxy must be in the same VPC as the database. It is never publicly accessible.
- The proxy reads database credentials from AWS Secrets Manager, or uses IAM authentication to the database. Clients can authenticate to the proxy with IAM, so application code holds no password.
- During a failover the proxy keeps client connections open and routes to the new primary, which shortens the outage seen by the application.
- **Pinning.** When a session changes state that other sessions cannot share (session variables, temporary tables, some prepared statements), the proxy pins the client to one database connection until the session ends. Pinning reduces connection reuse. Watch the `DatabaseConnectionsCurrentlySessionPinned` metric.
- **With Lambda.** Each concurrent execution environment opens its own connection, so a traffic spike can exhaust `max_connections`. Point the function at the proxy endpoint. The function must run in the VPC, and its role needs `rds-db:connect` when IAM authentication is used. See [Lambda](../compute/lambda.md).
- Open the connection outside the handler so warm invocations reuse it.

### IAM database authentication

- Works with MariaDB, MySQL, and PostgreSQL on RDS, and with Aurora MySQL and Aurora PostgreSQL.
- The application requests a token and uses it as the password. A token is valid for 15 minutes. An existing connection stays open after the token expires.
- The token is signed locally with SigV4. The call is not logged in CloudTrail.
- The connection must use SSL/TLS.
- The database user must be set up for IAM: grant the `rds_iam` role in PostgreSQL, or create the user with `AWSAuthenticationPlugin` in MySQL.
- Best for workloads with a moderate rate of new connections. Combine with RDS Proxy for high connection churn.

```bash
aws rds generate-db-auth-token \
  --hostname mydb.abcdefg12345.us-east-1.rds.amazonaws.com \
  --port 3306 --region us-east-1 --username app_user
```

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": "rds-db:connect",
      "Resource": "arn:aws:rds-db:us-east-1:111122223333:dbuser:db-ABCDEFGHIJKL01234/app_user"
    }
  ]
}
```

The resource ARN uses the DB instance resource ID (`db-...`), the cluster resource ID (`cluster-...`), or the proxy ID (`prx-...`), not the instance name.

### Encryption at rest and in transit

- Encryption at rest uses an AWS KMS key and AES-256. It covers storage, logs, automated backups, snapshots, and read replicas.
- You choose encryption when you create the instance. You cannot turn it on or off later, and you cannot change the KMS key.
- To encrypt an existing unencrypted database, create a new encrypted instance from it. The classic path: take a snapshot, copy the snapshot with encryption enabled, and restore a new instance from the copy. RDS now also accepts a KMS key directly on a restore from a snapshot or to a point in time, on a read replica in the same Region that you then promote, and on a blue/green deployment. These methods do not apply to Multi-AZ DB clusters. New Aurora DB clusters are encrypted by default with an AWS owned key since 2026-02-18, and an RDS DB instance is still unencrypted unless you turn on encryption at creation.
- A read replica of an encrypted instance is always encrypted. A cross-Region replica needs a KMS key in the destination Region.
- A snapshot encrypted with the AWS managed key (`aws/rds`) cannot be shared with another account. Use a customer managed key for snapshots you share.
- Encryption in transit uses TLS. Download the AWS certificate bundle and enable certificate verification in the client.
- Force TLS with `rds.force_ssl=1` (PostgreSQL, SQL Server) or `require_secure_transport=ON` (MySQL, MariaDB) in the parameter group.

### Secrets Manager integration

- **Managed master user password.** Create or modify the database with `--manage-master-user-password`. RDS creates the secret and rotates it every 7 days by default. You can change the rotation schedule. Deleting the DB instance deletes the secret.
- **Other database users.** Store credentials in a Secrets Manager secret and turn on rotation. Secrets Manager runs a Lambda rotation function that changes the password in the database and in the secret.
- Rotation strategies: single user (the secret's user changes its own password) and alternating users (two users, for zero downtime).
- The application calls `GetSecretValue` at run time and caches the result. Never store database passwords in environment variables or code.
- See [Secrets Manager and Parameter Store](../security/secrets-manager-parameter-store.md).

```bash
aws rds create-db-instance --db-instance-identifier appdb \
  --engine postgres --db-instance-class db.t4g.micro --allocated-storage 20 \
  --master-username dbadmin --manage-master-user-password --storage-encrypted
```

### Aurora basics

- **Endpoints.** The cluster endpoint always points to the writer. The reader endpoint balances connections across Aurora Replicas. Custom endpoints group chosen instances. Instance endpoints address one instance.
- **Failover.** Aurora promotes a replica and repoints the cluster endpoint. Without a replica, Aurora recreates the writer, which takes longer. Failover priority tiers decide which replica is promoted.
- **Replication.** Replicas share the storage volume, so replica lag is usually well under 100 milliseconds.
- **Storage.** The cluster volume grows automatically, up to 256 TiB on recent engine versions (128 TiB on older versions).
- **Aurora serverless.** The current documentation name for Aurora Serverless v2. Capacity is measured in Aurora capacity units (ACUs), about 2 GiB of memory each. You set a minimum and maximum, and capacity scales in increments as small as 0.5 ACU without disconnecting clients. A minimum of 0 ACUs enables automatic pause when there are no connections, and you pay no compute while paused. The first connection after a pause waits for the resume.
- **Aurora Serverless v1** is retired (end of life March 31, 2025). Ignore answers that depend on v1 behavior such as scaling points.
- **RDS Data API.** An HTTPS API for running SQL on Aurora without a database connection or driver. Each call passes the cluster ARN and a Secrets Manager secret ARN. Lambda functions can call it without a VPC configuration. It works with Aurora serverless and provisioned clusters (not T instance classes), runs only against the writer, and returns at most 1 MiB per response.
- **Global Database.** One primary Region for writes and up to 10 read-only secondary Regions. Replication happens at the storage layer with typical lag under one second. Use switchover for planned moves with no data loss and failover for a Region outage. Write forwarding lets a secondary cluster send writes to the primary.

```bash
aws rds-data execute-statement \
  --resource-arn arn:aws:rds:us-east-1:111122223333:cluster:app-cluster \
  --secret-arn arn:aws:secretsmanager:us-east-1:111122223333:secret:app-db-AbCdEf \
  --database appdb \
  --sql "SELECT id, name FROM customers WHERE id = :id" \
  --parameters '[{"name":"id","value":{"longValue":42}}]'
```

Data API actions: `ExecuteStatement`, `BatchExecuteStatement`, `BeginTransaction`, `CommitTransaction`, `RollbackTransaction`. The IAM actions use the `rds-data:` prefix, and the caller also needs `secretsmanager:GetSecretValue` on the secret.

### Backups and snapshots

- **RDS automated backups.** Retention of 0 to 35 days. A value of 0 disables them. The default is 1 day from the API or CLI and 7 days from the console.
- **Point-in-time recovery.** Restores to any second in the retention period, up to the latest restorable time (about 5 minutes ago). A restore always creates a new DB instance with a new endpoint.
- **Manual snapshots.** Kept until you delete them. They can be copied across Regions and shared across accounts.
- **Aurora backups.** Continuous and incremental, 1 to 35 days, and cannot be disabled.
- **Aurora backtrack.** Rewinds an Aurora MySQL cluster in place, with no new cluster. The backtrack window is at most 72 hours.
- Deleting an instance removes automated backups unless you choose to retain them. Manual snapshots stay.

## Integrations and patterns

- **Lambda to a relational database.** Lambda in the VPC, RDS Proxy, IAM authentication or a Secrets Manager secret. For Aurora, the Data API removes the VPC and the connection pool from the function.
- **Read scaling.** Send reporting and read-heavy queries to read replicas or the Aurora reader endpoint. Add [ElastiCache](elasticache.md) for repeated identical queries.
- **Disaster recovery.** Cross-Region read replica (RDS) or Aurora Global Database, then promote.
- **Safer schema or version changes.** RDS Blue/Green Deployments create a synchronized staging copy (green) and switch production over to it with a short outage.
- **Choosing a data store.** Relational data, joins, and transactions point to RDS or Aurora. Key-value access at high scale points to [DynamoDB](dynamodb.md).
- **Connection pooling.** Skill 4.3.1 lists connection pooling as a concurrency concept. RDS Proxy is the managed answer. A pool inside a long-running application (for example HikariCP) is the self-managed answer.

## Security

- Place databases in private subnets. Allow the database port only from the application security group.
- Authentication options: database password, IAM database authentication, and Kerberos.
- Store credentials in Secrets Manager with rotation. Parameter Store `SecureString` holds a secret but has no built-in rotation.
- IAM policies control the RDS management API (`rds:CreateDBInstance`). Access to data inside the database is controlled by database users and grants, except through `rds-db:connect` and the Data API.
- Enable encryption at rest at creation. Require TLS in the parameter group.
- CloudTrail records RDS API calls. Database Activity Streams and engine audit logs record SQL activity.

## Monitoring and troubleshooting

| Symptom                                                                | Cause                                                                               | Fix                                                                      |
| ---------------------------------------------------------------------- | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| `Too many connections` from Lambda                                     | Each execution environment opens a connection                                       | RDS Proxy, or the Data API for Aurora                                    |
| Lambda times out when connecting                                       | Function is not in the VPC, or the security group blocks the port                   | Attach the function to the VPC subnets and open the security group       |
| `PAM authentication failed` or `Access denied` with IAM authentication | Expired token, no TLS, missing `rds-db:connect`, or the user is not enabled for IAM | Generate a new token, enable TLS, fix the policy and the database user   |
| Stale data from a read replica                                         | Asynchronous replication lag                                                        | Read from the primary when consistency is required, monitor `ReplicaLag` |
| Application cannot connect after a restore                             | Restore created a new instance and endpoint                                         | Update the endpoint, or put the endpoint in configuration                |
| Low connection reuse through RDS Proxy                                 | Pinning                                                                             | Remove session state changes from the code                               |
| Authentication fails after secret rotation                             | Application cached the old password                                                 | Fetch the secret again on authentication failure                         |

- CloudWatch metrics: `DatabaseConnections`, `CPUUtilization`, `FreeableMemory`, `ReplicaLag`, `ReadIOPS`, `WriteIOPS`.
- CloudWatch Database Insights shows database load by SQL statement and wait event. It replaces the Performance Insights dashboard, whose console experience reached end of life on November 30, 2025. Performance Insights remains as an instance setting and an API, and older material and questions still name it.
- Enhanced Monitoring gives operating system metrics. Engine logs (error, slow query) can be published to CloudWatch Logs.

## DVA-C03 notes

No change in exam scope. Amazon RDS and Amazon Aurora are in scope for both versions, and skill 1.3.2 still asks you to choose a data store by access pattern. Platform facts that differ from older study material: Aurora Serverless v1 is retired, Aurora Serverless v2 is documented as "Aurora serverless" and can scale to 0 ACUs, the Data API works with provisioned and serverless Aurora clusters, Aurora Global Database supports up to 10 secondary Regions, the Aurora volume limit is 256 TiB, and RDS can manage the master password in Secrets Manager.

## Facts and numbers

| Item                                     | Value         | Notes                                                                   |
| ---------------------------------------- | ------------- | ----------------------------------------------------------------------- |
| IAM authentication token lifetime        | 15 minutes    | Existing connections continue                                           |
| Read replicas per RDS primary            | 15            | Quota, adjustable for RDS                                               |
| Aurora Replicas per cluster              | 15            | Hard limit                                                              |
| Automated backup retention (RDS)         | 0 to 35 days  | 0 disables backups                                                      |
| Automated backup retention (Aurora)      | 1 to 35 days  | Cannot be disabled                                                      |
| Aurora backtrack window                  | 72 hours      | Aurora MySQL only                                                       |
| Aurora cluster volume                    | 256 TiB       | Recent engine versions                                                  |
| Aurora serverless capacity               | 0 to 384 ACUs | 384 needs platform version 4 and a recent engine version, 256 otherwise |
| Aurora Global Database secondary Regions | 10            | Older material says 5                                                   |
| Managed master password rotation         | Every 7 days  | Default, adjustable schedule                                            |
| Data API response size                   | 1 MiB         | Larger responses are terminated                                         |
| Secrets per RDS Proxy                    | 200           | Limits distinct database users                                          |
| RDS Proxies per Region                   | 20            | Adjustable                                                              |

## Exam traps and tips

- **Database must survive an Availability Zone failure with no application change.** Multi-AZ. A read replica does not fail over automatically.
- **Reporting queries slow down the production database.** Read replica (or the Aurora reader endpoint). A Multi-AZ DB instance standby cannot serve reads.
- **Lambda function exhausts database connections during spikes.** RDS Proxy.
- **No database password in code or configuration.** IAM database authentication with a 15 minute token, or a Secrets Manager secret fetched at run time.
- **Rotate database credentials automatically.** Secrets Manager. Parameter Store does not rotate.
- **Encrypt an existing unencrypted RDS instance.** Snapshot, copy the snapshot with encryption, restore. You cannot enable encryption in place. Newer paths: a restore with a KMS key, or an encrypted read replica in the same Region that you promote.
- **Run SQL from Lambda without a VPC or connection management.** Aurora with the RDS Data API.
- **Variable or intermittent relational workload, pay only for use.** Aurora serverless with a low minimum capacity.
- **Low-latency reads in several Regions and fast cross-Region recovery.** Aurora Global Database.
- **Undo a bad `DELETE` quickly on Aurora MySQL.** Backtrack. Point-in-time recovery also works but creates a new cluster.
- **Share an encrypted snapshot with another account.** The snapshot must use a customer managed KMS key, and the key policy must allow the other account.

## Compared with

| Need                                                                      | Choose             | Reason                                            |
| ------------------------------------------------------------------------- | ------------------ | ------------------------------------------------- |
| Standard engine, full control over engine version and edition             | Amazon RDS         | Six engines, including Oracle and SQL Server      |
| MySQL or PostgreSQL compatibility with faster failover and shared storage | Amazon Aurora      | Up to 15 low-lag replicas, six-way storage copies |
| Scale to zero or scale by the second                                      | Aurora serverless  | ACU-based capacity                                |
| Key-value or document access at any scale                                 | Amazon DynamoDB    | No connections, no servers                        |
| Cache query results in memory                                             | Amazon ElastiCache | Microsecond reads, not durable by default         |

## References

- [Multi-AZ DB instance deployments](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/Concepts.MultiAZSingleStandby.html)
- [Failing over a Multi-AZ DB instance (failover time)](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/Concepts.MultiAZ.Failover.html)
- [Multi-AZ DB cluster deployments](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/multi-az-db-clusters-concepts.html)
- [Working with DB instance read replicas](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_ReadRepl.html)
- [Amazon RDS Proxy](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/rds-proxy.html)
- [RDS Proxy concepts and terminology](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/rds-proxy.howitworks.html)
- [Avoiding pinning an RDS Proxy](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/rds-proxy-pinning.html)
- [IAM database authentication for MariaDB, MySQL, and PostgreSQL](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/UsingWithRDS.IAMDBAuth.html)
- [Encrypting Amazon RDS resources](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/Overview.Encryption.html)
- [Using SSL/TLS to encrypt a connection to a DB instance or cluster](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/UsingWithRDS.SSL.html)
- [Password management with Amazon RDS and AWS Secrets Manager](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/rds-secrets-manager.html)
- [Backup retention period](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_WorkingWithAutomatedBackups.BackupRetention.html)
- [Restoring a DB instance to a specified time](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_PIT.html)
- [Quotas and constraints for Amazon RDS](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/CHAP_Limits.html)
- [Amazon Aurora endpoint connections](https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/Aurora.Overview.Endpoints.html)
- [Amazon Aurora storage](https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/Aurora.Overview.StorageReliability.html)
- [Replication with Amazon Aurora](https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/Aurora.Replication.html)
- [How Aurora serverless works](https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/aurora-serverless-v2.how-it-works.html)
- [Scaling to zero ACUs with automatic pause and resume](https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/aurora-serverless-v2-auto-pause.html)
- [Using the Amazon RDS Data API](https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/data-api.html)
- [Limitations for the Amazon RDS Data API](https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/data-api.limitations.html)
- [Using Amazon Aurora Global Database](https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/aurora-global-database.html)
- [Aurora document history (Aurora Serverless v1 end of life)](https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/WhatsNew.html)
- [Overview of backing up and restoring an Aurora DB cluster](https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/Aurora.Managing.Backups.html)
- [Backtracking an Aurora DB cluster](https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/AuroraMySQL.Managing.Backtrack.html)
