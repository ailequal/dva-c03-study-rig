---
title: Amazon DynamoDB
category: database
subjects: [Amazon DynamoDB, DynamoDB Accelerator (DAX), DynamoDB Streams]
outline: ["1.1.3", "1.2.4", "1.3.1", "1.3.2", "1.3.3", "1.3.4", "2.1.2", "4.3.4"]
priority: high
last_verified: 2026-12-24
---

# Amazon DynamoDB

Amazon DynamoDB is a serverless key-value and document database with single-digit millisecond latency at any scale. The exam guide gives it a skill of its own (1.3.4): key design, capacity math, Query versus Scan, indexes, expressions, conditional writes, Streams with Lambda, DAX, TTL, and throttling.

## Core concepts

- **Table.** A collection of items. A table has no fixed schema beyond its key attributes.
- **Item.** One record, up to 400 KB including attribute names. Items in one table can have different attributes.
- **Attribute types.** Scalar (`S`, `N`, `B`, `BOOL`, `NULL`), document (`M` map, `L` list), and set (`SS`, `NS`, `BS`). Key attributes must be `S`, `N`, or `B`.
- **Partition key.** DynamoDB hashes this value to choose the partition that stores the item. Also called the hash key.
- **Sort key.** Optional second key attribute. Items with the same partition key are stored together, ordered by sort key. Also called the range key.
- **Primary key.** Either the partition key alone (simple) or partition key plus sort key (composite). It must be unique per item and cannot change after table creation.
- **Item collection.** All items that share one partition key value.
- **Partition.** A storage unit on SSDs, replicated across multiple Availability Zones in the Region. One partition delivers at most 3,000 read units and 1,000 write units per second.
- **Read capacity unit (RCU) and write capacity unit (WCU).** The throughput units for provisioned mode. On-demand mode bills the same sizes as read request units and write request units.
- **Control plane and data plane.** `CreateTable`, `UpdateTable`, and `DescribeTable` manage tables. `GetItem`, `PutItem`, `UpdateItem`, `DeleteItem`, `Query`, and `Scan` work on data.

## Features and configuration

### Partition key design and hot partitions

- Choose a partition key with high cardinality (many distinct values) and even request distribution. Good: `userId`, `orderId`, `deviceId`. Bad: `status`, `country`, a date with one value per day.
- A hot partition gets a disproportionate share of traffic and throttles while the table as a whole is under its capacity.
- Fixes: a better key, a composite key, or write sharding (add a random or calculated suffix such as `2026-11-25#7` to spread one logical key over N partition key values).
- Adaptive capacity is automatic and instant. It lets a hot partition use unused table capacity and can isolate a hot item on its own partition. It cannot exceed the table's total capacity or the per-partition maximum.
- Burst capacity keeps up to 300 seconds of unused provisioned capacity for short spikes.

### Capacity modes

| Aspect             | On-demand                                       | Provisioned                                                 |
| ------------------ | ----------------------------------------------- | ----------------------------------------------------------- |
| Billing            | Per request unit                                | Per RCU and WCU provisioned per hour                        |
| Capacity planning  | None                                            | You set RCU and WCU, optionally with auto scaling           |
| Best for           | New, spiky, or unpredictable workloads          | Steady or predictable workloads                             |
| Scaling behavior   | Instantly serves up to double the previous peak | Auto scaling follows a target usage percentage with a delay |
| Extra cost options | Optional maximum throughput cap                 | Reserved capacity discounts                                 |

- Switch from provisioned to on-demand up to four times in a 24 hour rolling window. Switch from on-demand to provisioned at any time.
- A new on-demand table sustains up to 4,000 writes and 12,000 reads per second. Traffic above double the previous peak within 30 minutes can throttle.
- Warm throughput shows what a table can serve instantly. You can raise it before a planned peak (pre-warming).
- Provisioned auto scaling uses Application Auto Scaling target tracking on consumed capacity. It reacts to sustained change, not to short spikes.

### RCU and WCU math

| Operation                  | Cost                         |
| -------------------------- | ---------------------------- |
| Strongly consistent read   | 1 RCU per 4 KB, rounded up   |
| Eventually consistent read | 0.5 RCU per 4 KB, rounded up |
| Transactional read         | 2 RCU per 4 KB, rounded up   |
| Standard write             | 1 WCU per 1 KB, rounded up   |
| Transactional write        | 2 WCU per 1 KB, rounded up   |

Method: round the item size up to the next 4 KB (read) or 1 KB (write), divide by the unit size, multiply by the consistency factor, then multiply by operations per second.

Worked examples:

1. 10 strongly consistent reads per second of 6 KB items. 6 KB rounds to 8 KB, which is 2 units. 2 x 10 = **20 RCU**.
2. The same reads, eventually consistent. 20 / 2 = **10 RCU**.
3. 15 eventually consistent reads per second of 10 KB items. 10 KB rounds to 12 KB, which is 3 units. 3 x 15 / 2 = 22.5, so provision **23 RCU**.
4. 5 transactional reads per second of 3 KB items. 1 unit x 2 x 5 = **10 RCU**.
5. 20 writes per second of 2.5 KB items. 2.5 KB rounds to 3 KB. 3 x 20 = **60 WCU**.
6. 100 writes per second of 512 byte items. Rounds to 1 KB. **100 WCU**.
7. 10 transactional writes per second of 1.5 KB items. 2 units x 2 x 10 = **40 WCU**.
8. A table has 10 RCU. With 4 KB items it serves 10 strongly consistent or 20 eventually consistent reads per second.

Rules that questions rely on:

- `Query` and `Scan` add up the size of all items read, then round up once. A `Query` that reads 40.8 KB costs 44 KB / 4 = 11 RCU strongly consistent.
- `BatchGetItem` and `BatchWriteItem` round each item separately.
- A `ProjectionExpression` or `FilterExpression` does not reduce consumed capacity. Capacity is based on the full items read.
- `UpdateItem` is charged on the larger of the item size before and after the update, even when it changes one attribute.
- A failed conditional write still consumes write capacity. Reading a missing item still consumes read capacity.
- Writes also consume capacity on every GSI that the item is projected into.

### Read consistency

- **Eventually consistent** (default). May return data that is slightly stale. Half the cost.
- **Strongly consistent.** Set `ConsistentRead=true` on `GetItem`, `BatchGetItem`, `Query`, or `Scan`. Supported on tables and LSIs. Not supported on GSIs or Streams.
- **Transactional.** `TransactGetItems` returns a serializable snapshot across items at double the read cost.

### Query and Scan

| Aspect              | `Query`                                             | `Scan`                           |
| ------------------- | --------------------------------------------------- | -------------------------------- |
| Reads               | Items with one partition key value                  | Every item in the table or index |
| Required input      | Partition key equality                              | None                             |
| Sort key conditions | `=`, `<`, `<=`, `>`, `>=`, `BETWEEN`, `begins_with` | Not applicable                   |
| Order               | By sort key, reversed with `ScanIndexForward=false` | No guaranteed order              |
| Cost                | Only the matching item collection                   | The whole table                  |
| Parallelism         | One request per partition key                       | `Segment` and `TotalSegments`    |

```bash
aws dynamodb query \
  --table-name Orders \
  --key-condition-expression "CustomerId = :c AND begins_with(OrderDate, :y)" \
  --filter-expression "#s = :st" \
  --projection-expression "OrderId, OrderDate, Total" \
  --expression-attribute-names '{"#s":"Status"}' \
  --expression-attribute-values '{":c":{"S":"C123"},":y":{"S":"2026-"},":st":{"S":"SHIPPED"}}' \
  --no-scan-index-forward --limit 20 --return-consumed-capacity TOTAL
```

- **Pagination.** One `Query` or `Scan` call returns at most 1 MB of data. If the response has `LastEvaluatedKey`, pass it as `ExclusiveStartKey` in the next call. No `LastEvaluatedKey` means the end. An empty page with a `LastEvaluatedKey` is normal when a filter removes everything.
- **`Limit`.** The maximum number of items evaluated, applied before the filter expression.
- **Filter expressions** run after the read and before the response. They reduce payload, not cost. A filter cannot reference key attributes in a `Query`.
- **Parallel scan.** Each worker scans one `Segment` out of `TotalSegments`. It finishes faster and consumes capacity faster. Use it for large tables with spare capacity.
- **Reduce scan impact.** Smaller page size (`Limit`), eventually consistent reads, backoff between pages, or a different key or index design.
- **CLI pagination.** `--page-size` sets the service page size. `--max-items` and `--starting-token` page on the client side.
- **`Select=COUNT`** returns only the count. It costs the same as reading the items.

### Expressions

| Expression               | Used by                                             | Purpose                                                       |
| ------------------------ | --------------------------------------------------- | ------------------------------------------------------------- |
| `KeyConditionExpression` | `Query`                                             | Select items by partition key and optional sort key condition |
| `FilterExpression`       | `Query`, `Scan`                                     | Drop items from the result after the read                     |
| `ProjectionExpression`   | Reads                                               | Return only some attributes                                   |
| `ConditionExpression`    | `PutItem`, `UpdateItem`, `DeleteItem`, transactions | Write only if the condition is true                           |
| `UpdateExpression`       | `UpdateItem`                                        | Change attributes in place                                    |

- `ExpressionAttributeNames` placeholders start with `#`. They are required for reserved words (`Status`, `Name`, `Size`, `Year`) and for names with dots or special characters.
- `ExpressionAttributeValues` placeholders start with `:`.
- Condition functions: `attribute_exists`, `attribute_not_exists`, `attribute_type`, `begins_with`, `contains`, `size`. Operators: `=`, `<>`, `<`, `<=`, `>`, `>=`, `BETWEEN`, `IN`, `AND`, `OR`, `NOT`.
- Update clauses: `SET` (assign, with `if_not_exists` and `list_append`), `REMOVE` (delete attributes), `ADD` (add to a number or a set), `DELETE` (remove elements from a set).

```bash
aws dynamodb update-item \
  --table-name Products \
  --key '{"Id":{"S":"P1"}}' \
  --update-expression "SET Price = :p, #s = :st, Tags = list_append(if_not_exists(Tags, :empty), :t) REMOVE Discount ADD ViewCount :one" \
  --condition-expression "attribute_exists(Id) AND Price > :min" \
  --expression-attribute-names '{"#s":"Status"}' \
  --expression-attribute-values '{":p":{"N":"25"},":st":{"S":"ACTIVE"},":empty":{"L":[]},":t":{"L":[{"S":"sale"}]},":one":{"N":"1"},":min":{"N":"10"}}' \
  --return-values ALL_NEW
```

`ReturnValues` accepts `NONE`, `ALL_OLD`, `UPDATED_OLD`, `ALL_NEW`, and `UPDATED_NEW`. `ReturnValuesOnConditionCheckFailure=ALL_OLD` returns the current item when a condition fails, which saves a second read.

### Secondary indexes

| Aspect                   | Local secondary index (LSI)               | Global secondary index (GSI) |
| ------------------------ | ----------------------------------------- | ---------------------------- |
| Partition key            | Same as the table                         | Any attribute                |
| Sort key                 | Different from the table                  | Optional, any attribute      |
| When created             | Only at table creation                    | Any time                     |
| Quota per table          | 5                                         | 20 (adjustable)              |
| Consistency              | Eventual or strong                        | Eventual only                |
| Capacity                 | Shares the table's capacity               | Its own capacity settings    |
| Size limit               | 10 GB per partition key value             | None                         |
| Attributes not projected | Fetched from the table at extra read cost | Not available                |
| Key uniqueness           | Not required                              | Not required                 |

- Projection types: `KEYS_ONLY`, `INCLUDE` (keys plus listed attributes), `ALL`.
- A GSI is sparse. Items without the index key attributes are not in the index. Use this to index a small subset cheaply.
- GSI updates are asynchronous. If a GSI has too little write capacity, writes to the base table are throttled. Give each GSI at least the write capacity of the table for the attributes it covers.
- A GSI added to an existing table has the status `CREATING` while DynamoDB backfills it from the table. A `Query` on it fails until its `IndexStatus` is `ACTIVE`.
- A GSI key can be built from up to four attributes for the partition key and four for the sort key (multi-attribute keys).
- To query on an attribute that is not the table key, add a GSI. Do not scan with a filter.
- Query an index with `--index-name`. You cannot write to an index directly.

### Conditional writes, optimistic locking, and atomic counters

- **Conditional write.** A write with a `ConditionExpression`. If the condition is false, DynamoDB returns `ConditionalCheckFailedException` and changes nothing. The check and the write are atomic.
- **Create only if absent.** `PutItem` with `attribute_not_exists(pk)`. Without it, `PutItem` silently replaces an existing item.
- **Optimistic locking.** Keep a `version` attribute. Read the item, then write with `ConditionExpression: version = :expected` and `SET version = :expected + 1`. A concurrent writer gets `ConditionalCheckFailedException` and must read again and retry. The Java SDK supports it with `@DynamoDBVersionAttribute` (v1) and `@DynamoDbVersionAttribute` (v2 enhanced client).
- **Atomic counter.** `UpdateItem` with `SET hits = hits + :inc` or `ADD hits :inc`. No read is needed and concurrent updates all apply. It is not idempotent, so a retry can count twice. Use a conditional write when exact counts matter.

```bash
aws dynamodb put-item --table-name Users \
  --item '{"UserId":{"S":"u1"},"Email":{"S":"a@example.com"}}' \
  --condition-expression "attribute_not_exists(UserId)"
```

### Batch operations

- `BatchGetItem`: up to 100 items and 16 MB across one or more tables. Unread keys come back in `UnprocessedKeys`.
- `BatchWriteItem`: up to 25 `PutRequest` or `DeleteRequest` entries and 16 MB. No updates and no condition expressions. Failed entries come back in `UnprocessedItems`.
- A batch is not atomic. Some items can succeed while others fail. The call returns HTTP 200 with unprocessed entries when part of it is throttled.
- Retry only the unprocessed entries, with exponential backoff. The whole call fails with `ProvisionedThroughputExceededException` only when every item is throttled.

### Transactions

- `TransactWriteItems` groups up to 100 `Put`, `Update`, `Delete`, and `ConditionCheck` actions, 4 MB total, across tables in one account and Region. All succeed or none do.
- `TransactGetItems` reads up to 100 items, 4 MB total, as one consistent snapshot.
- Each transactional read or write costs double the standard capacity.
- One transaction cannot contain two actions on the same item.
- `ClientRequestToken` makes `TransactWriteItems` idempotent for 10 minutes.
- Failures raise `TransactionCanceledException` with a `CancellationReasons` list. A normal write that collides with a running transaction gets `TransactionConflictException`.

### Time to Live (TTL)

- Enable TTL on one attribute. The value is a `Number` holding a Unix epoch timestamp in seconds.
- DynamoDB deletes expired items in the background, typically within a few days of expiry (older material says 48 hours). Deletes consume no write capacity.
- Expired items that are not yet deleted still appear in reads. Add a filter such as `expiresAt > :now`.
- TTL deletes go to Streams as service deletes, with `userIdentity.principalId` set to `dynamodb.amazonaws.com`. A Lambda function can archive them to S3.
- Typical uses: session data, temporary tokens, event logs with a retention period.

```bash
aws dynamodb update-time-to-live --table-name Sessions \
  --time-to-live-specification "Enabled=true, AttributeName=expiresAt"
```

### Streams and Lambda triggers

- A stream is an ordered log of item changes, kept for 24 hours. Each change appears exactly once. Changes to one item arrive in order.
- `StreamViewType`: `KEYS_ONLY`, `NEW_IMAGE`, `OLD_IMAGE`, `NEW_AND_OLD_IMAGES`.
- Lambda reads a stream through an event source mapping. Lambda polls each shard 4 times per second and invokes the function synchronously with a batch.
- Event source mapping settings: `BatchSize` (default 100, maximum 10,000), `MaximumBatchingWindowInSeconds`, `StartingPosition` (`TRIM_HORIZON` or `LATEST`), `ParallelizationFactor` (1 to 10), `MaximumRetryAttempts`, `MaximumRecordAgeInSeconds`, `BisectBatchOnFunctionError`, an on-failure destination, and `FilterCriteria`.
- By default a failed batch is retried until it succeeds or the records expire, which blocks the shard. Return `batchItemFailures` (with `FunctionResponseTypes=ReportBatchItemFailures`) to retry only the failed records.
- The function's execution role needs `dynamodb:DescribeStream`, `dynamodb:GetRecords`, `dynamodb:GetShardIterator`, and `dynamodb:ListStreams`.
- At most two consumers should read one shard. For more consumers, longer retention, or Firehose delivery, use Kinesis Data Streams for DynamoDB instead.
- See [Lambda](../compute/lambda.md) and [Kinesis](../integration/kinesis.md).

### Global tables

- Multi-Region, multi-active replication. Every replica accepts reads and writes. The current version is 2019.11.21.
- Multi-Region eventual consistency (MREC) is the default. Replication is asynchronous, typically within a second. Conflicts resolve as last writer wins.
- Multi-Region strong consistency (MRSC) replicates synchronously. It needs exactly three Regions (three replicas, or two replicas and a witness), and it does not support TTL, LSIs, or transactions.
- A strongly consistent read on an MREC replica reflects only writes made in that Region.

### DynamoDB Accelerator (DAX)

- An in-memory, write-through cache cluster for DynamoDB that runs in your VPC. It is API-compatible: swap the DynamoDB client for the DAX client, with only minimal other changes.
- Lowers eventually consistent read latency from milliseconds to microseconds.
- Item cache holds `GetItem` and `BatchGetItem` results. Query cache holds `Query` and `Scan` result sets. Default TTL is 5 minutes for each.
- Strongly consistent reads and `TransactGetItems` pass through to DynamoDB and are not cached.
- Writes through DAX go to DynamoDB first, then update the item cache. They do not invalidate the query cache.
- Writes that bypass DAX leave stale items in the cache until the TTL expires.
- A cluster has one primary node and up to ten read replicas. Use three or more nodes across Availability Zones for production.
- Good for read-heavy or bursty reads of the same keys. Not useful for write-heavy tables or for strongly consistent reads.
- See [Caching strategies](../concepts/caching-strategies.md).

### Backups and point-in-time recovery

- On-demand backups are full, manual, kept until deleted, and do not affect table performance.
- Point-in-time recovery (PITR) gives continuous backups. Restore to any second in the recovery period, which you set from 1 to 35 days. The latest restorable time is about 5 minutes ago.
- Every restore creates a new table. Auto scaling policies, IAM policies, CloudWatch alarms, tags, stream settings, TTL settings, deletion protection, and PITR settings are not copied and must be set again.
- Export to S3 and import from S3 move data without consuming table capacity.

### PartiQL

SQL-compatible statements over the same tables: `ExecuteStatement`, `BatchExecuteStatement`, and `ExecuteTransaction`. A `SELECT` without the partition key in the `WHERE` clause runs a full scan.

```sql
SELECT OrderId, Total FROM "Orders" WHERE CustomerId = 'C123' AND OrderDate >= '2026-01-01'
```

## Integrations and patterns

- **Session state.** Table keyed by `sessionId`, with a TTL attribute for expiry. It works for stateless web tiers behind a load balancer and for Lambda. ElastiCache is the alternative when sub-millisecond access matters more than durability.
- **Large objects.** Store the object in S3 and keep the bucket, key, and metadata in the item. Compressing a large attribute into a `Binary` value is the other option. See [S3](../storage/s3.md).
- **Change data capture.** Streams to Lambda for aggregation, search indexing in OpenSearch, cache invalidation, or notifications.
- **API Gateway direct integration.** An AWS service integration calls `PutItem` or `Query` with a mapping template and no Lambda function.
- **Single-table design.** Several entity types share one table. Generic `PK` and `SK` attributes and overloaded GSIs serve each access pattern.
- **Idempotent consumers.** A conditional `PutItem` with `attribute_not_exists(messageId)` rejects duplicate SQS or stream deliveries.
- **Choosing DynamoDB.** Known access patterns, key-based lookups, very high scale, and serverless operation. Choose a relational database for joins, ad hoc SQL, and complex transactions. See [RDS and Aurora](rds-aurora.md).

## Security

- IAM identity policies control every API action. Resource ARNs cover tables, indexes (`table/Name/index/*`), and streams (`table/Name/stream/*`). Resource-based policies on tables and streams support cross-account access.
- Fine-grained access control uses condition keys: `dynamodb:LeadingKeys` (partition key values), `dynamodb:Attributes` (attribute names), `dynamodb:Select`, and `dynamodb:ReturnValues`.

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": ["dynamodb:GetItem", "dynamodb:Query", "dynamodb:PutItem", "dynamodb:UpdateItem"],
      "Resource": "arn:aws:dynamodb:us-east-1:111122223333:table/GameScores",
      "Condition": {
        "ForAllValues:StringEquals": {
          "dynamodb:LeadingKeys": ["${cognito-identity.amazonaws.com:sub}"],
          "dynamodb:Attributes": ["UserId", "GameTitle", "TopScore"]
        },
        "StringEqualsIfExists": { "dynamodb:Select": "SPECIFIC_ATTRIBUTES" }
      }
    }
  ]
}
```

- This policy lets each Amazon Cognito identity read and write only items whose partition key equals its own identity ID. See [Cognito](../security/cognito.md).
- Encryption at rest is always on. Key choices: AWS owned key (default, free), AWS managed key `aws/dynamodb`, or a customer managed KMS key.
- Encryption in transit uses HTTPS endpoints. DAX supports TLS between the client and the cluster.
- A gateway VPC endpoint (free) or an interface endpoint keeps traffic to DynamoDB off the internet. Lambda functions in a VPC need one of these or a NAT gateway.
- Client-side attribute encryption is available through the AWS Database Encryption SDK.

## Monitoring and troubleshooting

| Error or symptom                           | Cause                                                                                                 | Fix                                                                                                             |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `ProvisionedThroughputExceededException`   | Requests exceed provisioned capacity of a table or GSI, or a partition is hot                         | Retry with exponential backoff and jitter, raise capacity, enable auto scaling or on-demand, fix the key design |
| `ThrottlingException`                      | On-demand table exceeded its scaling rate or maximum throughput, or control plane calls came too fast | Backoff, pre-warm, slow down table management calls                                                             |
| `RequestLimitExceeded`                     | Account-level throughput quota reached                                                                | Request a quota increase                                                                                        |
| `ConditionalCheckFailedException`          | A condition expression was false                                                                      | Expected. Read again and retry if using optimistic locking                                                      |
| `TransactionCanceledException`             | A condition failed or an item conflicted inside a transaction                                         | Inspect `CancellationReasons`                                                                                   |
| `ItemCollectionSizeLimitExceededException` | An LSI item collection passed 10 GB                                                                   | Redesign the partition key or use a GSI                                                                         |
| `ValidationException`                      | Bad request: wrong key schema, item over 400 KB, reserved word without a placeholder, empty key value | Fix the request. Do not retry                                                                                   |
| `ResourceNotFoundException`                | Wrong table name or Region, or the table is still `CREATING`                                          | Check name, Region, and table status                                                                            |
| Throttling with low average consumption    | Hot partition or hot key                                                                              | Use CloudWatch Contributor Insights to find the key                                                             |
| Writes throttled after adding a GSI        | GSI write capacity too low                                                                            | Raise GSI capacity                                                                                              |

- The AWS SDKs retry throttling errors and `5xx` errors automatically with exponential backoff. Client errors (`4xx` other than throttling) are not retried.
- CloudWatch metrics: `ConsumedReadCapacityUnits`, `ConsumedWriteCapacityUnits`, `ReadThrottleEvents`, `WriteThrottleEvents`, `ThrottledRequests`, `SystemErrors`, `UserErrors`, `SuccessfulRequestLatency`.
- `ReturnConsumedCapacity` (`TOTAL` or `INDEXES`) returns the capacity used by a request.
- Throttling exceptions now include a `ThrottlingReason` list that names the resource and the limit.
- For a Lambda stream consumer, watch `IteratorAge`. A rising value means the function falls behind or a bad record blocks the shard.

## DVA-C03 notes

- DVA-C02 had four separate DynamoDB skills (partition keys, consistency models, query and scan, keys and indexing). DVA-C03 merges them into skill 1.3.4. The scope is the same.
- Skill 1.3.1 names TTL as a data lifecycle tool. Skill 4.3.4 names DAX as a caching service.
- Facts that differ from older study material: TTL deletion is "within a few days" (not 48 hours), the PITR window is configurable from 1 to 35 days, transactions allow 100 items (not 25), the GSI default quota is 20, global tables offer a strong consistency mode (MRSC), tables support resource-based policies, warm throughput and an on-demand maximum throughput setting exist, and throttling errors carry `ThrottlingReason` details.

## Facts and numbers

| Item                                     | Value                                             | Notes                               |
| ---------------------------------------- | ------------------------------------------------- | ----------------------------------- |
| Item size                                | 400 KB                                            | Includes attribute names            |
| Partition key value length               | 2,048 bytes                                       | Minimum 1 byte                      |
| Sort key value length                    | 1,024 bytes                                       | Minimum 1 byte                      |
| `Query` or `Scan` response               | 1 MB per call                                     | Before filter expression            |
| `BatchGetItem`                           | 100 items, 16 MB                                  | Check `UnprocessedKeys`             |
| `BatchWriteItem`                         | 25 requests, 16 MB                                | Check `UnprocessedItems`            |
| `TransactWriteItems`, `TransactGetItems` | 100 items, 4 MB                                   | Double capacity cost                |
| Transaction idempotency token            | 10 minutes                                        | `ClientRequestToken`                |
| LSIs per table                           | 5                                                 | Not adjustable, table creation only |
| GSIs per table                           | 20                                                | Adjustable                          |
| LSI item collection size                 | 10 GB                                             | Per partition key value             |
| Partition throughput                     | 3,000 read units and 1,000 write units per second | Hard limit per partition            |
| Burst capacity                           | 300 seconds                                       | Unused provisioned capacity         |
| Default table throughput quota           | 40,000 read and 40,000 write units                | Both modes, adjustable              |
| Default account quota (provisioned)      | 80,000 RCU and 80,000 WCU                         | Per Region, adjustable              |
| New on-demand table                      | 4,000 writes and 12,000 reads per second          | Then double the previous peak       |
| Provisioned to on-demand switches        | 4 per 24 hours                                    | On-demand to provisioned any time   |
| Stream record retention                  | 24 hours                                          | Fixed                               |
| PITR recovery period                     | 1 to 35 days                                      | Configurable                        |
| TTL deletion delay                       | Within a few days                                 | Not guaranteed                      |
| DAX default cache TTL                    | 5 minutes                                         | Item cache and query cache          |
| DAX cluster size                         | 1 primary plus up to 10 read replicas             | Per cluster                         |
| Expression length                        | 4 KB                                              | 300 operators or functions          |
| Nested attribute depth                   | 32 levels                                         | Hard limit                          |
| Tables per account per Region            | 2,500                                             | Initial quota                       |

## Exam traps and tips

- **Find items by a non-key attribute without scanning.** Create a GSI on that attribute and `Query` the index.
- **Need a different sort order with strong consistency on an existing partition key.** LSI. It must be defined when the table is created. If the table already exists, the answer is a GSI (eventual consistency) or a new table.
- **A `Scan` with a filter is slow and expensive.** The filter runs after the read. Replace it with a `Query` on a table key or index.
- **Scan a large table faster.** Parallel scan with `Segment` and `TotalSegments`. To lower its impact instead, reduce `Limit` and add backoff.
- **Two users edit the same item and one update is lost.** Optimistic locking with a version attribute and a condition expression.
- **Prevent overwriting an existing item on create.** `attribute_not_exists` on the partition key.
- **Count page views under high concurrency.** Atomic counter with `UpdateItem` and `ADD` or `SET x = x + :n`.
- **Transfer between two items must be all or nothing.** `TransactWriteItems`. `BatchWriteItem` is not atomic.
- **`BatchWriteItem` returns 200 but items are missing.** Check `UnprocessedItems` and retry them with exponential backoff.
- **Throttling while consumed capacity is far below provisioned.** Hot partition. Choose a higher-cardinality key or shard the key.
- **Unpredictable traffic or a brand-new application.** On-demand mode. Steady, predictable traffic costs less in provisioned mode with auto scaling.
- **Delete old items automatically at no cost.** TTL. Not a scheduled Lambda function that scans and deletes.
- **React to every item change.** Streams with a Lambda event source mapping. Choose `NEW_AND_OLD_IMAGES` when the function compares values.
- **Read-heavy table needs microsecond reads with no application rewrite.** DAX. Strongly consistent reads still go to the table.
- **Item is larger than 400 KB.** Store the payload in S3 and a pointer in DynamoDB.
- **Each user may read only their own items.** IAM policy with `dynamodb:LeadingKeys` and Cognito identity variables.
- **Read the latest value right after a write.** `ConsistentRead=true` on the table or an LSI. A GSI cannot do it.
- **Halve read cost.** Eventually consistent reads, when stale data is acceptable.
- **Restore a table to its state from yesterday.** PITR. It restores to a new table, so the application must switch table names.
- **`Limit=10` returns fewer than 10 matching items.** `Limit` counts items evaluated before the filter.

## Compared with

| Need                                                             | Choose                            | Not                                                                                                                                                         |
| ---------------------------------------------------------------- | --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Microsecond reads of DynamoDB items with the same API            | DAX                               | ElastiCache with your own cache code. Since November 2026 ElastiCache Serverless for Valkey also has a DynamoDB caching feature, with sub-millisecond reads |
| Cache for a relational database, sessions, leaderboards, pub/sub | ElastiCache                       | DAX, which only fronts DynamoDB                                                                                                                             |
| Joins, ad hoc SQL, complex relational transactions               | RDS or Aurora                     | DynamoDB                                                                                                                                                    |
| Key-value access at any scale with no servers                    | DynamoDB                          | RDS                                                                                                                                                         |
| Item change log for Lambda, 24 hour retention, two consumers     | DynamoDB Streams                  | Kinesis Data Streams                                                                                                                                        |
| Many consumers, up to 365 day retention, Firehose delivery       | Kinesis Data Streams for DynamoDB | DynamoDB Streams                                                                                                                                            |
| Objects larger than 400 KB                                       | S3 with a pointer in DynamoDB     | A DynamoDB item                                                                                                                                             |

## References

- [Quotas in Amazon DynamoDB](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/ServiceQuotas.html)
- [Constraints in Amazon DynamoDB](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/Constraints.html)
- [Partitions and data distribution](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/HowItWorks.Partitions.html)
- [DynamoDB on-demand capacity mode](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/on-demand-capacity-mode.html)
- [DynamoDB provisioned capacity mode](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/provisioned-capacity-mode.html)
- [Considerations when switching capacity modes](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/bp-switching-capacity-modes.html)
- [DynamoDB read and write operations (capacity consumption)](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/read-write-operations.html)
- [DynamoDB burst and adaptive capacity](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/burst-adaptive-capacity.html)
- [Understanding DynamoDB warm throughput](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/warm-throughput.html)
- [DynamoDB read consistency](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/HowItWorks.ReadConsistency.html)
- [Scanning tables in DynamoDB](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/Scan.html)
- [Condition expressions](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/Expressions.ConditionExpressions.html)
- [Update expressions](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/Expressions.UpdateExpressions.html)
- [Local secondary indexes](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/LSI.html)
- [Global secondary indexes](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/GSI.html)
- [Managing global secondary indexes](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/GSI.OnlineOps.html)
- [Optimistic locking with version number](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/DynamoDBMapper.OptimisticLocking.html)
- [Amazon DynamoDB Transactions: how it works](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/transaction-apis.html)
- [Using time to live (TTL) in DynamoDB](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/TTL.html)
- [Change data capture for DynamoDB Streams](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/Streams.html)
- [DynamoDB Streams and AWS Lambda triggers](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/Streams.Lambda.html)
- [Using AWS Lambda with Amazon DynamoDB](https://docs.aws.amazon.com/lambda/latest/dg/with-ddb.html)
- [Global tables: how they work](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/V2globaltables_HowItWorks.html)
- [DAX: how it works](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/DAX.concepts.html)
- [DAX and DynamoDB consistency models](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/DAX.consistency.html)
- [Point-in-time recovery: how it works](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/PointInTimeRecovery_Howitworks.html)
- [PartiQL for DynamoDB](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/ql-reference.html)
- [Using IAM policy conditions for fine-grained access control](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/specifying-conditions.html)
- [DynamoDB encryption at rest](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/EncryptionAtRest.html)
- [Error handling with DynamoDB](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/Programming.Errors.html)
- [Best practices for storing large items and attributes](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/bp-use-s3-too.html)
