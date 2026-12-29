---
title: Amazon OpenSearch Service
category: analytics
subjects: [Amazon OpenSearch Service]
outline: ["1.3.2", "4.1.3"]
priority: low
last_verified: 2026-12-24
---

# Amazon OpenSearch Service

Amazon OpenSearch Service is a managed search and analytics engine. It indexes JSON documents and answers full-text searches and aggregations in near real time. Exam questions use it as the answer for full-text search over data that lives in DynamoDB or S3, and for log analytics with dashboards.

## Core concepts

- **Domain.** A managed OpenSearch cluster. You choose the engine version, instance types, node count, and storage.
- **OpenSearch Serverless.** An on-demand option. You create a collection and capacity scales automatically.
- **Index and document.** A document is a JSON object. An index is a collection of documents with an inverted index that makes text search fast.
- **OpenSearch Dashboards.** The visualization tool that ships with every domain. It replaces Kibana.
- **Engines.** OpenSearch, and legacy Elasticsearch OSS up to version 7.10. The service was called Amazon Elasticsearch Service before 2021.
- **OpenSearch Ingestion.** A managed, serverless pipeline service that loads data into domains and collections.

## Features and configuration

### Use cases

- **Full-text search.** Relevance ranking, fuzzy matching, partial matches, autocomplete, and filters over any field.
- **Log analytics and observability.** Application and infrastructure logs indexed by time, explored in Dashboards.
- **Vector search.** k-NN indexes store embeddings for semantic search and for retrieval-augmented generation. See [Bedrock](../ai/bedrock.md).

### Ingestion paths

| Source                   | Path                                                                                                                 |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------- |
| Streaming producers      | [Amazon Data Firehose](../integration/kinesis.md) with OpenSearch as the destination, optional Lambda transformation |
| CloudWatch Logs          | Subscription filter on the log group that streams to the domain                                                      |
| DynamoDB                 | DynamoDB Streams to a Lambda function that indexes each change, or the zero-ETL integration                          |
| Kinesis Data Streams, S3 | A Lambda function as event handler, or an OpenSearch Ingestion pipeline                                              |
| Application code         | The REST API (`_bulk`, `_doc`) with SigV4-signed requests                                                            |

### Full-text search over DynamoDB

DynamoDB reads by key. `Query` needs the partition key, and `Scan` with a filter expression reads the whole table and offers only `contains` and `begins_with` for text matching. It has no relevance ranking, no fuzzy matching, and no search across arbitrary attributes. The standard pattern keeps both stores:

1. DynamoDB stays the source of truth for writes and key lookups.
2. Item changes are replicated to an OpenSearch index.
3. The application sends search requests to OpenSearch and, if needed, loads the full items from DynamoDB by key.

Two ways to replicate:

- **Streams and Lambda.** Enable DynamoDB Streams, and a Lambda function writes each change to the index. You own the code and the error handling.
- **Zero-ETL integration.** An OpenSearch Ingestion pipeline with the DynamoDB plugin. It loads an initial snapshot through DynamoDB export to S3 and then follows DynamoDB Streams. It needs point-in-time recovery enabled for the export and a stream with new and old images. It does not consume table read capacity.

See [DynamoDB](../database/dynamodb.md).

### Calling the domain from code

Requests go to the domain endpoint over HTTPS. With IAM-based access the client must sign requests with Signature Version 4.

```bash
curl -XGET "https://search-products-abc123.eu-west-1.es.amazonaws.com/products/_search" \
  -H 'Content-Type: application/json' \
  --aws-sigv4 "aws:amz:eu-west-1:es" --user "$AWS_ACCESS_KEY_ID:$AWS_SECRET_ACCESS_KEY" \
  -d '{"query": {"match": {"description": "wireless headphones"}}}'
```

### Storage tiers

Hot storage serves active indexes. UltraWarm and cold storage keep older, read-only data at lower cost. Index State Management moves indexes between tiers and deletes old ones.

## Integrations and patterns

- **Central logging.** CloudWatch Logs subscription filters or Firehose send logs from many accounts to one domain.
- **Search API.** API Gateway and Lambda in front of the domain. The function signs requests with its execution role.
- **AppSync.** OpenSearch is an AppSync data source.
- **Knowledge bases.** OpenSearch Serverless is a vector store for Amazon Bedrock Knowledge Bases.

## Security

- **Domain access policy.** A resource-based policy on the domain that allows IAM principals or IP ranges.
- **Fine-grained access control.** Roles at index, document, and field level, mapped to IAM roles or to an internal user database.
- **Network.** A domain is either public or inside a VPC. A VPC domain has no public endpoint.
- **Encryption.** At rest with KMS, node-to-node with TLS, and HTTPS enforced on the endpoint. Serverless collections are always encrypted.
- **Dashboards sign-in.** Amazon Cognito, SAML, or HTTP basic authentication.

## Monitoring and troubleshooting

- **Cluster health.** `ClusterStatus.green`, `ClusterStatus.yellow` (replica shards unassigned), `ClusterStatus.red` (primary shards unassigned).
- **`FreeStorageSpace` low or `ClusterIndexWritesBlocked`.** The domain is out of disk and rejects writes. Add storage or delete old indexes.
- **`403 Forbidden`.** The request is unsigned, or the access policy or fine-grained role does not allow the principal.
- **`429 Too Many Requests` on bulk indexing.** OpenSearch Service throttles a request when its payload would push memory use over the Java heap limit. Retry with exponential backoff and use smaller bulk batches. If the errors persist, scale the data nodes up.
- **`JVMMemoryPressure` high.** Too many shards or heavy queries for the instance size.

## DVA-C03 notes

No change. Amazon OpenSearch Service is in the in-scope list of both exam versions. The zero-ETL integration with DynamoDB and OpenSearch Ingestion are newer than most DVA-C02 material, which describes only the Streams and Lambda path.

## Facts and numbers

| Item                           | Value              | Notes                                                                            |
| ------------------------------ | ------------------ | -------------------------------------------------------------------------------- |
| Legacy Elasticsearch support   | Up to version 7.10 | Last open source version                                                         |
| Zero-ETL pipeline interruption | 24 hours           | A longer outage can lose stream updates, which is the DynamoDB Streams retention |

## Exam traps and tips

- **Users must search item descriptions stored in DynamoDB with free text or fuzzy matching.** Replicate to OpenSearch Service with DynamoDB Streams and Lambda, or with the zero-ETL integration. A `Scan` with a filter or a new global secondary index is the distractor.
- **Near real-time dashboards over application logs.** CloudWatch Logs subscription filter or Firehose to OpenSearch, viewed in OpenSearch Dashboards.
- **Occasional SQL queries over years of logs in S3.** [Athena](athena.md). An always-on OpenSearch domain costs more for rare queries.
- **Deliver a stream into OpenSearch with no consumer code.** Firehose with OpenSearch as the destination.
- **OpenSearch is not a system of record.** Keep the primary copy in DynamoDB, RDS, or S3 and rebuild the index from it.

## Compared with

| Need           | OpenSearch Service                       | DynamoDB                                | Athena                    |
| -------------- | ---------------------------------------- | --------------------------------------- | ------------------------- |
| Access pattern | Full-text search and aggregations        | Key-value lookups and key-range queries | Ad hoc SQL on files in S3 |
| Latency        | Milliseconds                             | Single-digit milliseconds               | Seconds                   |
| Capacity       | Domain nodes, or serverless collections  | On-demand or provisioned                | Serverless                |
| Role           | Secondary index for search and analytics | Source of truth                         | Analysis of stored data   |

## References

- [What is Amazon OpenSearch Service](https://docs.aws.amazon.com/opensearch-service/latest/developerguide/what-is.html)
- [Loading streaming data into Amazon OpenSearch Service](https://docs.aws.amazon.com/opensearch-service/latest/developerguide/integrations.html)
- [Amazon OpenSearch Serverless](https://docs.aws.amazon.com/opensearch-service/latest/developerguide/serverless.html)
- [DynamoDB zero-ETL integration with Amazon OpenSearch Service](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/OpenSearchIngestionForDynamoDB.html)
- [Real-time processing of log data with subscriptions](https://docs.aws.amazon.com/AmazonCloudWatch/latest/logs/SubscriptionFilters.html)
- [Fine-grained access control in Amazon OpenSearch Service](https://docs.aws.amazon.com/opensearch-service/latest/developerguide/fgac.html)
