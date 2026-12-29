---
title: Amazon Athena
category: analytics
subjects: [Amazon Athena]
outline: ["4.1.2", "4.1.3"]
priority: low
last_verified: 2026-12-24
---

# Amazon Athena

Amazon Athena is a serverless query service that runs standard SQL directly on data in Amazon S3. Exam questions use it to analyze logs stored in S3 (CloudTrail, load balancer, VPC flow logs) without loading them into a database, and to reduce query cost with partitions and columnar formats.

## Core concepts

- **Serverless.** No cluster to manage. You pay for the amount of data each query scans.
- **Schema on read.** A table is metadata that describes files in S3. Athena applies the schema when the query runs. The data stays in S3.
- **Data catalog.** Table definitions live in the AWS Glue Data Catalog. Create them with DDL (`CREATE EXTERNAL TABLE`) or with a Glue crawler.
- **Query result location.** By default, Athena writes each result as a file to an S3 location that you configure. A workgroup can use managed query results instead, where Athena stores the results itself.
- **Workgroup.** A container for queries with its own settings, history, limits, and metrics.
- **Engine.** Athena SQL is based on Trino. Athena can also run Apache Spark code in notebooks.

## Features and configuration

### Running queries from code

Queries are asynchronous. Call `StartQueryExecution`, poll `GetQueryExecution` until the state is `SUCCEEDED`, `FAILED`, or `CANCELLED`, then read rows with `GetQueryResults` or from the result file in S3.

```bash
aws athena start-query-execution \
  --work-group primary \
  --query-execution-context Database=logs \
  --result-configuration OutputLocation=s3://amzn-s3-demo-bucket/athena-results/ \
  --query-string "SELECT eventname, count(*) FROM cloudtrail_logs WHERE eventsource = 'iam.amazonaws.com' GROUP BY eventname"
```

### Querying AWS service logs

Athena has documented table definitions for CloudTrail, Application Load Balancer, Network Load Balancer, VPC flow logs, CloudFront, AWS WAF, Route 53 Resolver, GuardDuty, and S3 server access logs. The pattern is the same each time: the service delivers logs to S3, you create a table over the prefix, and you query it with SQL.

### Partitioning

A partition maps a column value to an S3 prefix. A `WHERE` clause on the partition column makes Athena read only the matching prefixes, which cuts scanned data and cost.

- **Hive-style paths** such as `s3://bucket/logs/year=2026/month=11/day=25/`. Load them with `MSCK REPAIR TABLE`.
- **Other layouts** such as `s3://bucket/AWSLogs/123456789012/CloudTrail/eu-west-1/2026/11/25/`. Add each partition with `ALTER TABLE ADD PARTITION`.
- **Partition projection.** Athena computes partition locations from table properties, so no partitions are stored in the catalog and no repair step is needed. Good for date-based log layouts.

```sql
CREATE EXTERNAL TABLE app_logs (
  request_id string,
  status int,
  latency_ms double
)
PARTITIONED BY (year string, month string, day string)
STORED AS PARQUET
LOCATION 's3://amzn-s3-demo-bucket/app-logs/';

MSCK REPAIR TABLE app_logs;

SELECT status, count(*) FROM app_logs
WHERE year = '2026' AND month = '11'
GROUP BY status;
```

### Columnar formats and compression

Apache Parquet and ORC store data by column. Athena reads only the columns in the query and skips blocks with predicate pushdown, so it scans less data. Compression (Snappy, GZIP, ZSTD) lowers the scanned bytes further. Convert existing data with `CREATE TABLE AS SELECT` (CTAS), or let [Amazon Data Firehose](../integration/kinesis.md) convert JSON to Parquet on delivery.

### Workgroups

- Separate teams or applications, each with its own query history and IAM permissions on the workgroup resource.
- Enforce the result location and result encryption for every query in the workgroup.
- **Data usage controls.** A per-query limit cancels a query that scans more than a threshold. A workgroup-wide limit triggers an SNS notification when total scanned data passes a threshold.
- Publish query metrics to CloudWatch and tag workgroups for cost allocation.
- Every account has a `primary` workgroup that cannot be deleted.

### Federated query

Athena Federated Query runs SQL against sources other than S3 through data source connectors. A connector is usually a Lambda function. Some connectors created since April 21, 2026 register as Glue Data Catalogs and need no Lambda function. Connectors exist for DynamoDB, RDS and other JDBC databases, CloudWatch Logs, Redshift, and more. One query can join S3 data with these sources.

## Integrations and patterns

- **Log analysis.** Service logs in S3, a table per log type, ad hoc SQL during an investigation. See [CloudTrail](../observability/cloudtrail.md).
- **Data lake.** Firehose or Glue jobs write partitioned Parquet to [S3](../storage/s3.md), and Athena queries it.
- **Dashboards.** Amazon Quick Sight (AWS Quick Sight in the current documentation, formerly Amazon QuickSight) reads from Athena.
- **Application queries.** A Lambda function calls `StartQueryExecution` and reads the result file. Athena is not a low-latency store for request paths.

## Security

- The caller needs three sets of permissions: Athena actions (`athena:StartQueryExecution`, `athena:GetQueryResults`), read access to the source data in S3, and read and write access to the result location. Glue Data Catalog permissions (`glue:GetTable`, `glue:GetPartitions`) are also required.
- Query results can be encrypted with SSE-S3, SSE-KMS, or CSE-KMS. Athena can read encrypted source data when the caller can use the key.
- AWS Lake Formation adds table, column, and row-level permissions.

## Monitoring and troubleshooting

- **A query returns zero rows on a partitioned table.** The partitions are not loaded. Run `MSCK REPAIR TABLE`, add partitions, or use partition projection.
- **Queries are slow and expensive.** The query scans whole files. Partition the data, filter on partition columns, select only needed columns, and convert to Parquet or ORC.
- **`Access Denied` when the query starts or finishes.** Missing permission on the source bucket, the result bucket, or the KMS key.
- **`TooManyRequestsException`.** The account reached its quota of active queries. Retry with backoff or request an increase.
- **A user runs very large scans.** Set a per-query data usage control on the workgroup.

## DVA-C03 notes

No change. Athena is in the in-scope list of both exam versions. In DVA-C03 it fits skill 4.1.3 (query logs to find relevant data).

## Facts and numbers

| Item                | Value                  | Notes                                                                                                        |
| ------------------- | ---------------------- | ------------------------------------------------------------------------------------------------------------ |
| Query string length | 262,144 bytes          | Not adjustable                                                                                               |
| DML query timeout   | 30 minutes default     | Adjustable up to 240 minutes                                                                                 |
| Pricing unit        | Per TB of data scanned | 10 MB minimum per query. Failed queries and DDL are not billed. Canceled queries are billed for data scanned |

## Exam traps and tips

- **Analyze CloudTrail, ALB, or VPC flow logs in S3 with SQL and no infrastructure.** Athena. Loading the logs into RDS or Redshift is the distractor.
- **Reduce the cost of Athena queries.** Partition the data and store it as Parquet or ORC with compression. More concurrency or a bigger instance does not apply.
- **Limit how much data one team can scan and track its cost.** Separate workgroup with data usage controls and cost allocation tags.
- **Search recent application logs that live in CloudWatch Logs.** CloudWatch Logs Insights, not Athena. See [CloudWatch](../observability/cloudwatch.md).
- **Join S3 data with a DynamoDB table in one SQL query.** Athena Federated Query with a connector.

## Compared with

| Need           | Athena                              | CloudWatch Logs Insights                         | OpenSearch Service                                     |
| -------------- | ----------------------------------- | ------------------------------------------------ | ------------------------------------------------------ |
| Data location  | Files in S3                         | CloudWatch log groups                            | Indexed documents in a domain                          |
| Query language | SQL                                 | Logs Insights QL, OpenSearch PPL, OpenSearch SQL | Query DSL, SQL, PPL                                    |
| Infrastructure | Serverless                          | Serverless                                       | Domain nodes or serverless collections                 |
| Strength       | Ad hoc SQL on large historical data | Fast investigation of recent logs                | Full-text search, dashboards, near real-time analytics |
| Cost driver    | Data scanned per query              | Data scanned per query                           | Running capacity and storage                           |

See [OpenSearch](opensearch.md).

## References

- [What is Amazon Athena](https://docs.aws.amazon.com/athena/latest/ug/what-is.html)
- [Query AWS service logs](https://docs.aws.amazon.com/athena/latest/ug/querying-aws-service-logs.html)
- [Partition your data](https://docs.aws.amazon.com/athena/latest/ug/partitions.html)
- [Use partition projection with Amazon Athena](https://docs.aws.amazon.com/athena/latest/ug/partition-projection.html)
- [Use columnar storage formats](https://docs.aws.amazon.com/athena/latest/ug/columnar-storage.html)
- [Use workgroups to control query access and costs](https://docs.aws.amazon.com/athena/latest/ug/workgroups-manage-queries-control-costs.html)
- [Use Amazon Athena Federated Query](https://docs.aws.amazon.com/athena/latest/ug/federated-queries.html)
- [Service Quotas for Amazon Athena](https://docs.aws.amazon.com/athena/latest/ug/service-limits.html)
- [Amazon Athena endpoints and quotas (default DML query timeout)](https://docs.aws.amazon.com/general/latest/gr/athena.html)
- [Amazon Athena pricing (failed queries and DDL statements)](https://aws.amazon.com/athena/pricing/)
