---
title: Amazon ElastiCache
category: database
subjects: [Amazon ElastiCache]
outline: ["1.3.2", "1.3.3", "2.2.1", "4.3.4"]
priority: medium
last_verified: 2026-12-24
---

# Amazon ElastiCache

Amazon ElastiCache is a managed in-memory data store with three engines: Valkey, Redis OSS, and Memcached. Exam questions ask you to pick the engine, pick ElastiCache over DAX or CloudFront, apply a caching strategy, and secure the cache.

## Core concepts

- **Engines.** Valkey is the open source fork of Redis OSS, with the same commands and data types. Redis OSS is the current name for what older material calls "ElastiCache for Redis". Memcached is a simple multi-threaded key-value cache.
- **Serverless cache.** One endpoint, automatic scaling, no node sizing. Billed for data stored (GB-hours) and ElastiCache Processing Units (ECPUs).
- **Node-based cluster.** You choose node type, node count, and placement. Billed per node-hour.
- **Node.** One cache instance with fixed memory.
- **Shard (node group).** One primary node and up to 5 read replicas that hold the same slice of the data.
- **Replication group.** The API and CLI name for a Valkey or Redis OSS cluster.
- **Cluster mode.** Decides whether the data lives in one shard (disabled) or is partitioned across many shards (enabled).
- **TTL.** Seconds until a key expires. Valkey and Redis OSS also accept milliseconds.

## Features and configuration

### Engine comparison

| Feature                      | Valkey or Redis OSS                                                                  | Memcached                     |
| ---------------------------- | ------------------------------------------------------------------------------------ | ----------------------------- |
| Data types                   | Strings, hashes, lists, sets, sorted sets, bitmaps, HyperLogLog, geospatial, streams | Strings and simple objects    |
| Threading                    | Single-threaded command execution                                                    | Multi-threaded                |
| Replication                  | Yes, up to 5 replicas per shard                                                      | No                            |
| Multi-AZ automatic failover  | Yes                                                                                  | No                            |
| Backup and restore           | Yes                                                                                  | Serverless caches only        |
| Data partitioning            | Cluster mode enabled                                                                 | Client-side across nodes      |
| Pub/sub                      | Yes                                                                                  | No                            |
| Transactions and Lua scripts | Yes                                                                                  | No                            |
| Authentication               | IAM, RBAC, AUTH token                                                                | None on node-based clusters   |
| Encryption in transit        | Yes                                                                                  | Yes, version 1.6.12 and later |
| Encryption at rest           | Yes                                                                                  | Serverless caches only        |

Choose Memcached for the simplest object cache, multi-core nodes, and easy scale out and in. Choose Valkey or Redis OSS for everything else: advanced data types, high availability, persistence, pub/sub, sorted sets.

### Cluster mode

| Aspect             | Cluster mode disabled                | Cluster mode enabled    |
| ------------------ | ------------------------------------ | ----------------------- |
| Shards             | 1                                    | 1 to 500                |
| Replicas           | 0 to 5                               | 0 to 5 per shard        |
| Write scaling      | Vertical (larger node type)          | Horizontal (add shards) |
| Endpoints          | Primary endpoint and reader endpoint | Configuration endpoint  |
| Automatic failover | Optional                             | Required                |
| Online resharding  | No                                   | Yes                     |

- With cluster mode enabled, keys map to 16,384 hash slots that are spread across the shards. The client must be cluster-aware.
- Multi-key commands need all keys in the same hash slot. Use hash tags such as `{user1}:cart` and `{user1}:profile`.
- With cluster mode disabled, send writes to the primary endpoint and reads to the reader endpoint.

### Replication and failover

- Replication is asynchronous. A read from a replica can be slightly stale.
- With Multi-AZ and automatic failover, ElastiCache promotes a replica when the primary fails and updates the primary endpoint DNS name. The application keeps the same endpoint.
- Multi-AZ needs at least one replica in a different Availability Zone.
- A shard with no replicas loses all its data when its node fails.
- Global Datastore replicates a Valkey or Redis OSS cluster to secondary clusters in other Regions. Secondaries are read-only until you promote one.
- Memcached has no replication. A lost node means lost keys for that node. With Auto Discovery, clients read the node list from the configuration endpoint.

### ElastiCache Serverless

- Supports Valkey 7.2 and later, Redis OSS 7.1, and Memcached 1.6.22 and later.
- Creates a cache in under a minute and stores data redundantly across three Availability Zones automatically.
- Scales memory, compute, and network without downtime. No node types, shards, or replica counts to set.
- Always encrypts in transit and at rest. Clients must use TLS.
- Runs in cluster mode. Use a cluster-aware client.
- Authentication for Valkey and Redis OSS serverless caches uses RBAC users or IAM. The legacy AUTH token is for node-based clusters only.
- Connection type is a VPC endpoint (default) or a public endpoint. Public endpoints need Valkey 9.0 or later, IAM authentication, and TLS 1.3.

```bash
aws elasticache create-serverless-cache \
  --serverless-cache-name sessions --engine valkey \
  --subnet-ids subnet-0abc subnet-0def --security-group-ids sg-0123
```

### Authentication and encryption

- **Network.** Node-based clusters and VPC-type serverless caches are reachable only inside the VPC. Open the port (6379 for Valkey and Redis OSS, 11211 for Memcached) to the application security group.
- **IAM authentication.** Valkey 7.2 and later, Redis OSS 7.0 and later. Create an ElastiCache user with authentication mode IAM, and grant the IAM identity `elasticache:Connect`. The token is valid for 15 minutes. A connection is closed after 12 hours unless the client sends `AUTH` or `HELLO` with a new token. Requires in-transit encryption.
- **RBAC.** ElastiCache users with an access string (allowed commands and key patterns) grouped into user groups, attached to a cache. Passwords can rotate through Secrets Manager.
- **AUTH token.** One shared password for a node-based cluster (`--auth-token`). Requires in-transit encryption. Superseded by RBAC.
- **In-transit encryption.** `TransitEncryptionEnabled` (TLS). Set at creation. You can change it later only on Valkey 7.2 and later or Redis OSS 7 and later. On Memcached it is set at creation only.
- **At-rest encryption.** `AtRestEncryptionEnabled`. Set only at creation, and on by default for Valkey. Covers disk during sync, swap, and backups in S3. Uses a service managed key or a customer managed KMS key.

```bash
aws elasticache create-replication-group \
  --replication-group-id app-cache --replication-group-description "app cache" \
  --engine valkey --cache-node-type cache.t4g.small \
  --num-node-groups 1 --replicas-per-node-group 2 \
  --multi-az-enabled --automatic-failover-enabled \
  --transit-encryption-enabled --at-rest-encryption-enabled
```

### Eviction and memory

- When memory is full, the engine evicts keys according to `maxmemory-policy` in the parameter group. The default is `volatile-lru`, which evicts only keys that have a TTL.
- With `noeviction`, writes fail with an out-of-memory error when the node is full.
- A rising `Evictions` metric means the cache is too small or TTLs are too long. Scale up, scale out, or shorten TTLs.
- Eviction policies are listed in [Caching strategies](../concepts/caching-strategies.md).

## Integrations and patterns

- **Database query cache.** Cache the results of expensive RDS or Aurora queries with lazy loading and a TTL. See [RDS and Aurora](rds-aurora.md).
- **Session store.** Keep web session data in Valkey or Redis OSS with a TTL so that any application server or container can serve any user. Use replicas and Multi-AZ so sessions survive a node failure.
- **Leaderboard.** Sorted sets keep members ordered by score. `ZADD` updates a score, `ZREVRANGE` returns the top N, and `ZRANK` returns a member's position.
- **Rate limiting and counters.** `INCR` with `EXPIRE` gives an atomic counter per time window.
- **Pub/sub and queues.** Lightweight messaging with `PUBLISH` and `SUBSCRIBE`, lists, or streams. Messages are not durable. Use SQS or SNS when delivery must be guaranteed.
- **Lambda.** The function must be attached to the VPC of the cache. Create the client outside the handler to reuse connections.
- **Monitoring events.** ElastiCache sends events to Amazon EventBridge and SNS.

```python
# Leaderboard with a sorted set
cache.zadd("game:scores", {"alice": 4200, "bob": 3100})
top_ten = cache.zrevrange("game:scores", 0, 9, withscores=True)
alice_rank = cache.zrevrank("game:scores", "alice")
```

## Security

- IAM identity policies control the ElastiCache management API (`elasticache:CreateReplicationGroup`). They do not control commands sent to the cache, except `elasticache:Connect` for IAM authentication.
- Use RBAC or IAM authentication plus TLS for any cache that holds session or personal data.
- Enable at-rest encryption at creation. To add it later you must back up, create a new encrypted replication group from the backup, and switch over.
- Do not expose a cache to the internet. Applications outside the VPC connect through VPN, Direct Connect, or a serverless public endpoint with IAM and TLS.
- A cache holds copies of your data. Apply the same data classification as the source database.

## Monitoring and troubleshooting

| Symptom                                 | Cause                                                                      | Fix                                                 |
| --------------------------------------- | -------------------------------------------------------------------------- | --------------------------------------------------- |
| Low `CacheHitRate` (many `CacheMisses`) | Short TTLs, cold cache, or keys that do not repeat                         | Longer TTLs, pre-warm, review key design            |
| High `Evictions`                        | Memory is full                                                             | Larger nodes, more shards, shorter TTLs             |
| Out-of-memory errors on write           | `noeviction` policy with a full node                                       | Change `maxmemory-policy` or add memory             |
| High `EngineCPUUtilization`             | Single-threaded engine is saturated, often by slow commands such as `KEYS` | Add shards, use `SCAN`, add replicas for reads      |
| Connection timeout from Lambda          | Function not in the VPC or security group closed                           | Attach the VPC configuration and open the port      |
| `CROSSSLOT` error                       | Multi-key command across hash slots                                        | Use hash tags                                       |
| `MOVED` errors                          | Client is not cluster-aware                                                | Use a cluster client and the configuration endpoint |
| Stale data                              | Lazy loading without invalidation, or replica lag                          | Add write-through or delete on write, shorten TTL   |

Other useful metrics: `CurrConnections`, `ReplicationLag`, `DatabaseMemoryUsagePercentage`, `SwapUsage`.

## DVA-C03 notes

No change in exam scope. Amazon ElastiCache is in scope for both versions, and skills 1.3.3 and 4.3.4 cover caching. Naming changed since most DVA-C02 material was written: "ElastiCache for Redis" is now "ElastiCache for Redis OSS", Valkey was added as a third engine, and ElastiCache Serverless exists for all three engines. Expect questions to say "Valkey or Redis OSS". Since June 2026, node-based ElastiCache for Valkey 9.0 and later can enable durability: a Multi-AZ transactional log with cluster mode enabled and at least one replica per shard. Serverless caches do not support it.

## Facts and numbers

| Item                                     | Value          | Notes                                  |
| ---------------------------------------- | -------------- | -------------------------------------- |
| Read replicas per shard                  | 5              | Valkey and Redis OSS                   |
| Shards per cluster                       | 500            | Cluster mode enabled                   |
| Nodes per cluster (cluster mode enabled) | 90             | Default quota, adjustable              |
| Nodes per Memcached cluster              | 60             | Default quota                          |
| Hash slots                               | 16,384         | Cluster mode enabled                   |
| IAM authentication token lifetime        | 15 minutes     | New token needed to authenticate again |
| IAM authenticated connection lifetime    | 12 hours       | Extend with `AUTH` or `HELLO`          |
| Serverless caches per Region             | 40             | Default quota                          |
| Default `maxmemory-policy`               | `volatile-lru` | Valkey and Redis OSS                   |
| Default ports                            | 6379 and 11211 | Valkey or Redis OSS, and Memcached     |

## Exam traps and tips

- **Leaderboard, ranking, or sorted data in memory.** Valkey or Redis OSS sorted sets. Memcached has no sorted sets.
- **Cache must survive a node failure or needs Multi-AZ, backups, or replication.** Valkey or Redis OSS. Memcached has none of these on node-based clusters.
- **Simplest cache, multi-threaded, scale by adding nodes.** Memcached.
- **Application servers behind a load balancer lose user sessions.** Store sessions in ElastiCache (or DynamoDB). Sticky sessions are the weaker answer.
- **Speed up repeated reads from RDS or Aurora.** ElastiCache with lazy loading. DAX works only with DynamoDB.
- **Cache without capacity planning or node management.** ElastiCache Serverless.
- **Require a password or per-user permissions on the cache.** RBAC or IAM authentication with in-transit encryption. Security groups alone give no authentication.
- **Encrypt an existing unencrypted cluster at rest.** Create a new cluster from a backup with encryption enabled. At-rest encryption cannot be switched on in place.
- **Question says "Redis".** Treat it as Valkey or Redis OSS. The features are the same for exam purposes.
- **Need durable, guaranteed message delivery.** SQS or SNS, not pub/sub in a cache.

## Compared with

| Need                                                     | Choose            | Reason                                                                                                                                 |
| -------------------------------------------------------- | ----------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Cache in front of DynamoDB with no code change           | DAX               | Same API as DynamoDB. Since November 2026 ElastiCache Serverless for Valkey also offers DynamoDB caching through an integration client |
| Cache for relational queries, sessions, computed results | ElastiCache       | General-purpose, application-managed                                                                                                   |
| Cache HTTP responses close to users                      | CloudFront        | Edge locations                                                                                                                         |
| Cache REST API responses per stage                       | API Gateway cache | No application code                                                                                                                    |
| Durable key-value store                                  | DynamoDB          | Data survives without replicas or backups                                                                                              |
| Durable, Redis-compatible primary database               | Amazon MemoryDB   | Not on the exam's in-scope service list. ElastiCache for Valkey 9.0 and later also offers durability                                   |

## References

- [What is Amazon ElastiCache](https://docs.aws.amazon.com/AmazonElastiCache/latest/dg/WhatIs.html)
- [Comparing node-based Valkey, Memcached, and Redis OSS clusters](https://docs.aws.amazon.com/AmazonElastiCache/latest/dg/SelectEngine.html)
- [Choosing between deployment options](https://docs.aws.amazon.com/AmazonElastiCache/latest/dg/WhatIs.deployment.html)
- [Replication: cluster mode disabled vs. enabled](https://docs.aws.amazon.com/AmazonElastiCache/latest/dg/Replication.Redis-RedisCluster.html)
- [Minimizing downtime by using Multi-AZ](https://docs.aws.amazon.com/AmazonElastiCache/latest/dg/AutoFailover.html)
- [Authenticating with IAM](https://docs.aws.amazon.com/AmazonElastiCache/latest/dg/auth-iam.html)
- [Role-based access control (RBAC)](https://docs.aws.amazon.com/AmazonElastiCache/latest/dg/Clusters.RBAC.html)
- [Authenticating with the AUTH command](https://docs.aws.amazon.com/AmazonElastiCache/latest/dg/auth.html)
- [ElastiCache in-transit encryption (TLS)](https://docs.aws.amazon.com/AmazonElastiCache/latest/dg/in-transit-encryption.html)
- [At-rest encryption in ElastiCache](https://docs.aws.amazon.com/AmazonElastiCache/latest/dg/at-rest-encryption.html)
- [Engine specific parameters](https://docs.aws.amazon.com/AmazonElastiCache/latest/dg/ParameterGroups.Engine.html)
- [Finding connection endpoints](https://docs.aws.amazon.com/AmazonElastiCache/latest/dg/Endpoints.html)
- [Common ElastiCache use cases](https://docs.aws.amazon.com/AmazonElastiCache/latest/dg/elasticache-use-cases.html)
- [Replication across AWS Regions using global datastores](https://docs.aws.amazon.com/AmazonElastiCache/latest/dg/Redis-Global-Datastore.html)
- [Snapshot and restore](https://docs.aws.amazon.com/AmazonElastiCache/latest/dg/backups.html)
- [Quotas for ElastiCache](https://docs.aws.amazon.com/AmazonElastiCache/latest/dg/quota-limits.html)
- [Durability in ElastiCache for Valkey](https://docs.aws.amazon.com/AmazonElastiCache/latest/dg/durability.html)
- [Connecting to a serverless cache through a public endpoint](https://docs.aws.amazon.com/AmazonElastiCache/latest/dg/connecting-public-endpoint.html)
