---
title: Amazon Kinesis and Amazon Data Firehose
category: integration
subjects:
  [Amazon Kinesis Data Streams, Amazon Data Firehose, Amazon Managed Service for Apache Flink]
outline: ["1.1.6", "1.1.7", "1.2.3", "1.2.4"]
priority: high
last_verified: 2026-12-24
---

# Amazon Kinesis and Amazon Data Firehose

Amazon Kinesis Data Streams stores ordered records in a stream that many consumers can read and replay. Amazon Data Firehose loads streaming data into destinations such as S3 with no consumer code. Exam questions cover shard capacity and throttling, partition keys and ordering, consumer types, Lambda settings for stream sources, and the choice between Kinesis, Firehose, SQS, and SNS.

## Core concepts

- **Data stream.** A set of shards that holds records for a retention period. Reading a record does not delete it.
- **Shard.** The unit of capacity and of ordering. Each shard is an ordered sequence of records.
- **Data record.** A partition key, a sequence number, and a data blob (bytes).
- **Partition key.** A string that the producer sets on each record. Kinesis hashes it with MD5 to a 128-bit value and maps the value to one shard. Records with the same partition key go to the same shard and keep their order.
- **Sequence number.** A unique number that Kinesis assigns to each record inside a shard. It increases over time.
- **Producer.** Writes records with the SDK (`PutRecord`, `PutRecords`), the Kinesis Producer Library (KPL), or the Kinesis Agent.
- **Consumer.** Reads records with the SDK, the Kinesis Client Library (KCL), Lambda, Firehose, or Managed Service for Apache Flink.
- **Shard iterator.** A pointer to a position in a shard. Types: `TRIM_HORIZON` (oldest record), `LATEST` (new records only), `AT_SEQUENCE_NUMBER`, `AFTER_SEQUENCE_NUMBER`, and `AT_TIMESTAMP`.
- **Firehose stream.** The Firehose resource (formerly called a delivery stream). It buffers records and delivers them to one destination.

## Features and configuration

### Capacity modes

| Aspect   | Provisioned                                     | On-demand                                                             |
| -------- | ----------------------------------------------- | --------------------------------------------------------------------- |
| Shards   | You set the count and resize it                 | Kinesis adds and removes shards                                       |
| Scaling  | `UpdateShardCount`, `SplitShard`, `MergeShards` | Automatic, up to double the peak write throughput of the last 30 days |
| Pricing  | Per shard hour, plus PUT payload units          | Per GB written and read                                               |
| Best for | Predictable traffic, fine control over shards   | Unknown or spiky traffic                                              |

- A stream can switch between the two modes twice in 24 hours.
- A new on-demand stream starts with 4 MB per second of write and 8 MB per second of read capacity.
- **On-demand Advantage** is an account-level setting with a usage commitment, lower rates, warm throughput, and up to 50 registered consumers per stream. The default on-demand mode is called On-demand Standard.

### Shard limits

Each shard accepts 1 MB per second or 1,000 records per second for writes. Each shard serves 2 MB per second for reads, shared by all standard consumers, with a maximum of 5 `GetRecords` calls per second. Total stream capacity is the sum of its shards. To calculate shards for a provisioned stream, divide the peak write rate by 1 MB per second and the peak read rate by 2 MB per second, and take the larger result.

### Retention

The default retention period is 24 hours. Raise it with `IncreaseStreamRetentionPeriod` up to 8,760 hours (365 days). Retention above 24 hours costs extra. Consumers can re-read any record that is still inside the retention period, which is how replay works.

### Writing records: `PutRecord` vs `PutRecords`

| Aspect           | `PutRecord`                                          | `PutRecords`                                                  |
| ---------------- | ---------------------------------------------------- | ------------------------------------------------------------- |
| Records per call | 1                                                    | Up to 500                                                     |
| Failure behavior | The call fails as a whole                            | Partial failure, HTTP 200 with `FailedRecordCount` above zero |
| Ordering control | `SequenceNumberForOrdering` for strict order per key | No ordering guarantee inside the request                      |
| Throughput       | Lower, one HTTP request per record                   | Higher, fewer requests                                        |

After `PutRecords`, check `FailedRecordCount` and resend every entry whose result has an `ErrorCode` (`ProvisionedThroughputExceededException` or `InternalFailure`). The response array has the same order as the request array.

```bash
aws kinesis put-record \
  --stream-name clickstream \
  --partition-key user-42 \
  --cli-binary-format raw-in-base64-out \
  --data '{"page":"/cart","ts":1795600000}'
```

The data blob is binary. API responses, CLI output, and Lambda events carry it base64-encoded, so a consumer decodes base64 first and then parses the payload (for example JSON).

### Kinesis Producer Library (KPL)

The KPL is a Java library for high-throughput producers.

- **Collection.** It buffers records and sends them with `PutRecords`.
- **Aggregation.** It packs many small user records into one Kinesis record to get past the 1,000 records per second limit per shard.
- **Retries.** It retries failed records automatically.
- **Asynchronous.** A put returns at once. The record is sent later.
- **Delay.** Buffering adds latency up to `RecordMaxBufferedTime`. An application that cannot accept this delay should call the SDK directly.
- Consumers must de-aggregate KPL records. The KCL does it automatically. Lambda consumers need a de-aggregation library.

### Kinesis Client Library (KCL) and the lease table

The KCL is a library for consumer applications. Your code implements a record processor and the KCL does the rest.

- **Workers and leases.** Each shard is leased to exactly one worker at a time. A worker can hold several leases. The KCL balances leases when workers start, stop, or fail.
- **Lease table.** The KCL stores leases and checkpoints in a DynamoDB table. The table name defaults to the application name, so each KCL application needs a unique name. The partition key is `leaseKey` (the shard ID).
- **Checkpointing.** The record processor saves the last processed sequence number to the lease table. After a failure, another worker resumes from the checkpoint. Processing is at least once.
- **Resharding.** The KCL processes child shards only after the parent shard is finished, which keeps order.
- **Scaling rule.** Running more workers than shards gives no extra throughput, because one shard has one worker. To scale out, add shards and then workers.
- **Permissions.** The application needs Kinesis read permissions, DynamoDB permissions on the lease table, and CloudWatch `PutMetricData`.
- **Throttled lease table.** A `ProvisionedThroughputExceededException` from DynamoDB means the lease table is under-provisioned. Raise its capacity or use on-demand mode. KCL 3.x creates its tables in on-demand mode.
- KCL 3.x also creates a worker metrics table and a coordinator state table. KCL 1.x reached end of support on 2026-01-30.

### Shared throughput vs enhanced fan-out

| Aspect            | Shared throughput (standard)                                  | Enhanced fan-out                                                               |
| ----------------- | ------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Read throughput   | 2 MB per second per shard, shared by all consumers            | 2 MB per second per shard for each consumer                                    |
| Delivery model    | Pull with `GetRecords` over HTTP                              | Push with `SubscribeToShard` over HTTP/2                                       |
| Propagation delay | About 200 ms with one consumer, about 1 second with five      | About 70 ms                                                                    |
| Setup             | None                                                          | `RegisterStreamConsumer`, then use the consumer ARN                            |
| Cost              | Included                                                      | Extra per consumer-shard hour and per GB (no premium with On-demand Advantage) |
| Consumers         | Limited in practice by the shared 2 MB and 5 calls per second | 20 per stream (50 with On-demand Advantage)                                    |

Choose enhanced fan-out when several consumers read the same stream or when a consumer needs low latency.

### Resharding: split and merge

Resharding applies to provisioned streams.

- **Split** (`SplitShard`) divides one shard into two. Use it on a hot shard. It raises capacity and cost.
- **Merge** (`MergeShards`) combines two adjacent shards into one. Use it on cold shards. It lowers capacity and cost.
- `UpdateShardCount` changes the total shard count in one call and performs the splits and merges for you.
- After a split or merge, the parent shard is closed for writes and stays readable until its records expire. Consumers must finish the parent shard before the child shards to keep order.
- More shards do not fix a hot partition key. All records with one key still go to one shard.

### `ProvisionedThroughputExceededException`

The request exceeds the capacity of a shard.

- **On writes.** More than 1 MB per second or 1,000 records per second went to one shard. Causes: too few shards, or a hot partition key. Fixes: retry with exponential backoff, batch with `PutRecords` or the KPL, use a partition key with many distinct values, split the hot shard, or switch to on-demand.
- **On reads.** Consumers exceeded 2 MB per second or 5 `GetRecords` calls per second on a shard. Fixes: fewer polling consumers, backoff, more shards, or enhanced fan-out.

### Lambda as a consumer

Lambda reads the stream through an event source mapping and invokes the function synchronously with a batch from one shard. See [Lambda](../compute/lambda.md).

| Setting                          | Default       | Notes                                                              |
| -------------------------------- | ------------- | ------------------------------------------------------------------ |
| `BatchSize`                      | 100           | Maximum 10,000                                                     |
| `MaximumBatchingWindowInSeconds` | 0             | Up to 300 seconds                                                  |
| `StartingPosition`               | Required      | `TRIM_HORIZON`, `LATEST`, or `AT_TIMESTAMP`                        |
| `ParallelizationFactor`          | 1             | 1 to 10 concurrent batches per shard, order kept per partition key |
| `MaximumRetryAttempts`           | -1 (infinite) | Up to 10,000                                                       |
| `MaximumRecordAgeInSeconds`      | -1 (infinite) | Discard records older than this                                    |
| `BisectBatchOnFunctionError`     | false         | Split a failed batch in two and retry each half                    |
| `FunctionResponseTypes`          | None          | `ReportBatchItemFailures` for partial batch responses              |
| `DestinationConfig` (on-failure) | None          | SQS queue, SNS topic, or S3 bucket for discarded batch metadata    |
| `TumblingWindowInSeconds`        | None          | Up to 900 seconds, for stateful aggregation                        |

- **Order and blocking.** Lambda processes each shard in order. When the function returns an error, Lambda retries the same batch and the shard is blocked until the batch succeeds, expires, or reaches the retry limit. One bad record (a poison pill) can stall a shard.
- **Handling a poison pill.** Set `MaximumRetryAttempts` or `MaximumRecordAgeInSeconds`, enable `BisectBatchOnFunctionError`, return `batchItemFailures`, and add an on-failure destination.
- **Partial batch response.** With `ReportBatchItemFailures`, the function returns the sequence number of the first failed record. Lambda retries from that record.
- **Concurrency.** One concurrent invocation per shard by default. Concurrency equals shards multiplied by `ParallelizationFactor`.
- **Polling.** With a standard iterator, Lambda polls each shard about once per second and shares the 2 MB per second. With an enhanced fan-out consumer ARN as the event source, Kinesis pushes records over HTTP/2.
- **The function DLQ does not apply.** Stream invocations are synchronous. Use the on-failure destination on the mapping.
- **Permissions.** The execution role needs `kinesis:GetRecords`, `kinesis:GetShardIterator`, `kinesis:DescribeStream`, `kinesis:DescribeStreamSummary`, and `kinesis:ListShards`, plus `kinesis:SubscribeToShard` for enhanced fan-out. The managed policy `AWSLambdaKinesisExecutionRole` grants all of them, and also `kinesis:ListStreams`, which only the console stream picker uses.

```json
{
  "Records": [
    {
      "kinesis": {
        "partitionKey": "user-42",
        "sequenceNumber": "49590338271490256608559692538361571095921575989136588898",
        "data": "eyJwYWdlIjoiL2NhcnQifQ==",
        "approximateArrivalTimestamp": 1795600000.123
      },
      "eventSource": "aws:kinesis",
      "eventSourceARN": "arn:aws:kinesis:eu-west-1:123456789012:stream/clickstream"
    }
  ]
}
```

### Amazon Data Firehose

Amazon Data Firehose is the current name of Amazon Kinesis Data Firehose (renamed in February 2024). It is a managed delivery service: no shards, no consumer code, automatic scaling.

- **Sources.** Direct PUT (`PutRecord`, `PutRecordBatch`, the Kinesis Agent, AWS services such as CloudWatch Logs, EventBridge, SNS, and IoT), a Kinesis data stream, or Amazon MSK.
- **Destinations.** Amazon S3, Amazon Redshift (loaded through S3 with `COPY`), Amazon OpenSearch Service and OpenSearch Serverless, Apache Iceberg tables, Splunk, Snowflake, a custom HTTP endpoint, and partner endpoints such as Datadog, New Relic, Dynatrace, and MongoDB.
- **Buffering.** Firehose delivers when the buffer size or the buffer interval is reached, whichever comes first. For S3 the size is 1 to 128 MB (default 5) and the interval is 0 to 900 seconds (default 300). This buffering makes Firehose **near real time**. A zero-second interval delivers within a few seconds.
- **Transformation with Lambda.** Firehose invokes a function with a batch of records. The function returns every record with the same `recordId`, a `result` (`Ok`, `Dropped`, or `ProcessingFailed`), and base64-encoded `data`. Failed records go to a `processing-failed` prefix in the S3 bucket.
- **Record format conversion.** JSON to Apache Parquet or ORC, with the schema from an AWS Glue table. Useful before querying with [Athena](../analytics/athena.md).
- **Dynamic partitioning.** Writes records to S3 prefixes built from keys inside the data.
- **Compression and backup.** GZIP, Snappy, or ZIP for S3. Optional backup of source records to S3.
- **No replay and no custom consumers.** Firehose is not a store. When the source is a Kinesis data stream, other consumers can still read that stream.

```json
{
  "records": [
    {
      "recordId": "49546986683135544286507457936321625675700192471156785154",
      "result": "Ok",
      "data": "eyJwYWdlIjoiL2NhcnQiLCJjb3VudHJ5IjoiVVMifQo="
    }
  ]
}
```

### Amazon Managed Service for Apache Flink

Formerly Amazon Kinesis Data Analytics. It runs Apache Flink applications (Java, Scala, Python, SQL) for real-time analytics on streams: windowed aggregations, joins, anomaly detection. Sources include Kinesis Data Streams and Amazon MSK. For the exam, know it as the managed choice for complex stream analytics. The older Kinesis Data Analytics for SQL applications is discontinued: no new applications since 2025-10-15, and AWS deletes existing ones from 2026-01-27.

## Integrations and patterns

- **Stream to data lake.** Producers to Kinesis Data Streams to Firehose to S3, then [Athena](../analytics/athena.md) for queries.
- **Log analytics.** CloudWatch Logs subscription filter to Firehose to [OpenSearch](../analytics/opensearch.md) or S3.
- **Real-time processing.** Kinesis Data Streams to Lambda, with enhanced fan-out when several functions read the same stream.
- **Change data capture.** DynamoDB can stream item changes to a Kinesis data stream as an alternative to DynamoDB Streams. See [DynamoDB](../database/dynamodb.md).
- **Point-to-point delivery.** [EventBridge Pipes](eventbridge.md) takes a Kinesis stream as a source and adds filtering and enrichment.
- **Ordering per entity.** Use the entity ID as the partition key. Order holds per shard, not across the stream.

## Security

- **IAM.** Producers need `kinesis:PutRecord` and `kinesis:PutRecords`. Consumers need `kinesis:GetRecords`, `kinesis:GetShardIterator`, `kinesis:DescribeStream`, and `kinesis:ListShards`. Firehose needs an IAM role with access to the source, the destination, the transformation function, and the KMS key.
- **Resource policies.** Data streams and registered consumers support resource-based policies for cross-account access.
- **Encryption at rest.** Server-side encryption with a KMS key, either the AWS managed key `alias/aws/kinesis` or a customer managed key. Producers need `kms:GenerateDataKey` and consumers need `kms:Decrypt`. Data written before encryption was enabled stays unencrypted.
- **Encryption in transit.** HTTPS endpoints.
- **Private access.** Interface VPC endpoints for Kinesis Data Streams and Firehose. See [VPC and PrivateLink](../networking/vpc-privatelink.md).

## Monitoring and troubleshooting

- **`WriteProvisionedThroughputExceeded` and `ReadProvisionedThroughputExceeded`.** Counts of throttled writes and reads. Above zero means a shard limit was hit.
- **`GetRecords.IteratorAgeMilliseconds`.** Age of the last record read. A growing value means consumers are falling behind. If it reaches the retention period, data is lost.
- **`IteratorAge` (Lambda metric).** The same signal for a Lambda consumer. Causes: slow function, too few shards, errors that block a shard. Fixes: more memory, larger batches, higher `ParallelizationFactor`, more shards, enhanced fan-out.
- **`IncomingBytes` and `IncomingRecords`.** Write volume. Enable shard-level (enhanced) metrics to find a hot shard.
- **Throttled writes while the stream is under total capacity.** A hot partition key sends too much to one shard. Choose a key with higher cardinality.
- **Duplicate records in the consumer.** Producer retries and consumer restarts cause duplicates. Kinesis is at least once. Make processing idempotent, for example with a unique ID in the record.
- **A Lambda consumer stops making progress.** A failing batch blocks the shard. Configure retries, bisect, and an on-failure destination.
- **A KCL application does not read all shards.** Workers share an application name with another application, or the lease table is throttled.
- **Firehose data arrives late.** Buffer hints are high. Lower the interval or size.
- **Firehose delivery failures.** Check the `DeliveryToS3.Success` metric and the error logs in CloudWatch Logs. Failed records go to the error prefix in S3.

## DVA-C03 notes

- DVA-C03 lists **Amazon Data Firehose** as its own in-scope service next to Amazon Kinesis. DVA-C02 listed only Amazon Kinesis. Skill 1.1.6 (manage streaming data) is the main home for this topic.
- Renames: Kinesis Data Firehose is Amazon Data Firehose, and a "delivery stream" is a "Firehose stream". Kinesis Data Analytics is Amazon Managed Service for Apache Flink. Older questions and study material use the old names.
- The maximum record size in Kinesis Data Streams can now be raised to 10 MiB per stream. The default stays 1 MiB, which is the only value in older material. The per-shard throughput of 1 MB per second is unchanged.
- On-demand mode now has two variants, On-demand Standard and On-demand Advantage.
- Kinesis Data Streams now also offers queues and Amazon S3 delivery on on-demand streams. Treat these as out of exam depth.
- Firehose supports a zero-second buffer interval, Snowflake, and Apache Iceberg tables. Older material gives 60 seconds as the minimum interval. The Snowflake destination closes to new customers on 2027-01-14 and ends on 2027-12-15.

## Facts and numbers

| Item                            | Value                                            | Notes                                                                                   |
| ------------------------------- | ------------------------------------------------ | --------------------------------------------------------------------------------------- |
| Shard write capacity            | 1 MB per second or 1,000 records per second      | Per shard                                                                               |
| Shard read capacity, shared     | 2 MB per second, 5 `GetRecords` calls per second | Per shard, across all standard consumers                                                |
| Enhanced fan-out read capacity  | 2 MB per second per shard per consumer           |                                                                                         |
| Record payload                  | 1 MiB default, up to 10 MiB                      | Raise the limit per stream with `UpdateMaxRecordSize`. Large records use burst capacity |
| Partition key length            | 256 characters                                   |                                                                                         |
| `PutRecords`                    | 500 records, 10 MiB per request                  |                                                                                         |
| `GetRecords`                    | 10,000 records, 10 MB per call                   |                                                                                         |
| Retention                       | 24 hours default                                 | Up to 8,760 hours (365 days)                                                            |
| Registered consumers per stream | 20                                               | 50 with On-demand Advantage, in supported Regions                                       |
| On-demand default capacity      | 4 MB per second write, 8 MB per second read      | Scales up automatically                                                                 |
| Capacity mode switches          | 2 per 24 hours                                   | Per stream                                                                              |
| Lambda `BatchSize`              | 100 default, 10,000 maximum                      |                                                                                         |
| Lambda `ParallelizationFactor`  | 1 to 10                                          |                                                                                         |
| Firehose record size            | 1,000 KiB                                        | Before base64 encoding                                                                  |
| Firehose `PutRecordBatch`       | 500 records or 4 MiB                             | Whichever is smaller                                                                    |
| Firehose S3 buffer              | 1 to 128 MB, 0 to 900 seconds                    | Defaults 5 MB and 300 seconds                                                           |
| Firehose Lambda transformation  | 6 MB payload, 5 minutes invocation               | 3 retries by default                                                                    |
| Firehose Direct PUT retention   | 24 hours                                         | While the destination is unavailable                                                    |

## Exam traps and tips

- **Several applications must each read the same records, and replay them later.** Kinesis Data Streams. SQS deletes a message after one consumer processes it.
- **Load streaming data into S3, Redshift, or OpenSearch with the least code.** Amazon Data Firehose. Writing a KCL or Lambda consumer is the distractor.
- **"Real time" vs "near real time".** Kinesis Data Streams is real time (sub-second). Firehose is near real time because it buffers.
- **Records for the same user must stay in order.** Use the user ID as the partition key. Order is per shard.
- **`ProvisionedThroughputExceededException` on writes with spare stream capacity.** Hot partition key. Use a key with more distinct values, then add shards if needed. Retry with exponential backoff.
- **Producer sends many small records and hits the records-per-second limit.** KPL aggregation, or batching with `PutRecords`.
- **Several consumers compete for read throughput or need lower latency.** Enhanced fan-out, which gives each consumer 2 MB per second per shard.
- **A Lambda function on a stream keeps retrying one bad record and newer records wait.** Set `MaximumRetryAttempts`, `BisectBatchOnFunctionError`, `ReportBatchItemFailures`, and an on-failure destination.
- **Lambda processing lags behind and the shard count cannot change.** Raise `ParallelizationFactor` (up to 10) or the batch size.
- **A KCL application has more instances than shards and throughput does not grow.** One shard is read by one worker. Add shards.
- **KCL workers throw throughput exceptions from DynamoDB.** The lease table needs more capacity.
- **Transform or convert records before they land in S3.** Firehose with a Lambda transformation, or record format conversion to Parquet.
- **Unpredictable traffic with no capacity planning.** On-demand capacity mode.
- **Windowed aggregations or joins over a stream.** Managed Service for Apache Flink.

## Compared with

| Aspect                 | Kinesis Data Streams                             | Amazon Data Firehose                       | SQS                               | SNS                            |
| ---------------------- | ------------------------------------------------ | ------------------------------------------ | --------------------------------- | ------------------------------ |
| Model                  | Stream, consumers read and re-read               | Managed delivery to a destination          | Queue, consumer polls and deletes | Pub/sub, push to subscribers   |
| Latency                | Real time, about 70 to 200 ms                    | Near real time, buffered                   | Milliseconds                      | Milliseconds                   |
| Persistence            | 24 hours to 365 days                             | None (buffer only)                         | Up to 14 days, until deleted      | None                           |
| Replay                 | Yes                                              | No                                         | No                                | No                             |
| Ordering               | Per shard (partition key)                        | Not guaranteed                             | FIFO queues only                  | FIFO topics only               |
| Consumers per record   | Many                                             | One destination                            | One                               | Many subscribers               |
| Scaling                | Shards or on-demand                              | Automatic                                  | Automatic                         | Automatic                      |
| Consumer code          | SDK, KCL, Lambda, Flink                          | None                                       | SDK or Lambda                     | Subscriber endpoints           |
| Typical use            | Clickstream, telemetry, ordered event processing | Load into S3, Redshift, OpenSearch, Splunk | Decouple work, buffer jobs        | Fan-out and notifications      |
| Record or message size | Up to 10 MiB                                     | 1,000 KiB                                  | 1 MiB                             | 256 KiB default, 1 MiB maximum |

See [SQS](sqs.md) and [SNS](sns.md).

## References

- [Kinesis Data Streams quotas and limits](https://docs.aws.amazon.com/streams/latest/dev/service-sizes-and-limits.html)
- [Amazon Kinesis Data Streams terminology and concepts](https://docs.aws.amazon.com/streams/latest/dev/key-concepts.html)
- [Handle large records (default and maximum record size)](https://docs.aws.amazon.com/streams/latest/dev/large-records.html)
- [Choose the data stream capacity mode](https://docs.aws.amazon.com/streams/latest/dev/how-do-i-size-a-stream.html)
- [Change the data retention period](https://docs.aws.amazon.com/streams/latest/dev/kinesis-extended-retention.html)
- [Develop producers using the Kinesis Data Streams API](https://docs.aws.amazon.com/streams/latest/dev/developing-producers-with-sdk.html)
- [Develop producers using the Kinesis Producer Library](https://docs.aws.amazon.com/streams/latest/dev/developing-producers-with-kpl.html)
- [Use Kinesis Client Library](https://docs.aws.amazon.com/streams/latest/dev/kcl.html)
- [DynamoDB metadata tables and load balancing in KCL](https://docs.aws.amazon.com/streams/latest/dev/kcl-dynamoDB.html)
- [KCL version lifecycle policy](https://docs.aws.amazon.com/streams/latest/dev/kcl-version-lifecycle-policy.html)
- [Develop enhanced fan-out consumers with dedicated throughput](https://docs.aws.amazon.com/streams/latest/dev/enhanced-consumers.html)
- [Resharding a stream](https://docs.aws.amazon.com/streams/latest/dev/kinesis-using-sdk-java-resharding.html)
- [Troubleshoot Kinesis Data Streams consumers](https://docs.aws.amazon.com/streams/latest/dev/troubleshooting-consumers.html)
- [PutRecord API reference](https://docs.aws.amazon.com/kinesis/latest/APIReference/API_PutRecord.html)
- [How Lambda processes records from Amazon Kinesis Data Streams](https://docs.aws.amazon.com/lambda/latest/dg/with-kinesis.html)
- [Lambda parameters for Kinesis Data Streams event source mappings](https://docs.aws.amazon.com/lambda/latest/dg/services-kinesis-parameters.html)
- [Retain discarded batch records for a Kinesis event source in Lambda](https://docs.aws.amazon.com/lambda/latest/dg/kinesis-on-failure-destination.html)
- [What is Amazon Data Firehose](https://docs.aws.amazon.com/firehose/latest/dev/what-is-this-service.html)
- [Amazon Data Firehose quota](https://docs.aws.amazon.com/firehose/latest/dev/limits.html)
- [Configure backup and advanced settings, including buffering hints](https://docs.aws.amazon.com/firehose/latest/dev/create-configure-backup.html)
- [Transform source data in Amazon Data Firehose](https://docs.aws.amazon.com/firehose/latest/dev/data-transformation.html)
- [Convert input data format in Amazon Data Firehose](https://docs.aws.amazon.com/firehose/latest/dev/record-format-conversion.html)
- [What is Amazon Managed Service for Apache Flink](https://docs.aws.amazon.com/managed-flink/latest/java/what-is.html)
- [Amazon Kinesis Data Analytics for SQL applications discontinuation](https://docs.aws.amazon.com/kinesisanalytics/latest/dev/discontinuation.html)
- [Amazon Data Firehose document history](https://docs.aws.amazon.com/firehose/latest/dev/history.html)
