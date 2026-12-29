---
title: Caching strategies
category: concepts
subjects: [Amazon ElastiCache, DynamoDB Accelerator (DAX), Amazon CloudFront, Amazon API Gateway]
outline: ["1.3.2", "1.3.3", "4.3.4"]
priority: medium
last_verified: 2026-12-24
---

# Caching strategies

A cache keeps a copy of data that is slow or expensive to produce, so later requests are served faster and the origin does less work. Exam questions give a symptom (stale data, slow reads, database overload) and ask for the caching strategy or the AWS cache that fits the data store.

## Core concepts

- **Cache hit.** The requested data is in the cache and not expired.
- **Cache miss.** The data is missing or expired. The request goes to the origin.
- **Hit ratio.** Hits divided by total requests. The main measure of cache value.
- **Cache key.** The identifier of an entry: a primary key, a query hash, or a URL plus selected headers and query strings.
- **TTL (time to live).** How long an entry stays valid.
- **Eviction.** The cache removes entries to free memory, even if they have not expired.
- **Invalidation.** Your code or a service removes or replaces an entry because the source changed.
- **Stale data.** The cached value no longer matches the source.
- **Cold cache.** An empty cache, for example after a new node starts. Every request is a miss.
- **Thundering herd.** Many requests miss the same key at once and all hit the origin.

## Features and configuration

### Lazy loading (cache-aside)

The application reads the cache first. On a miss it reads the database, writes the result to the cache, and returns it.

```python
def get_customer(customer_id):
    record = cache.get(customer_id)
    if record is None:                      # cache miss
        record = db.query("SELECT * FROM Customers WHERE id = %s", customer_id)
        cache.set(customer_id, record, ttl=300)
    return record
```

- Advantage: only requested data is cached, so memory is used well.
- Advantage: a cache node failure is not fatal. The cache refills through misses.
- Disadvantage: a miss costs three trips (cache read, database read, cache write).
- Disadvantage: data can be stale, because a database update does not touch the cache.

### Write-through

The application updates the cache every time it writes to the database.

```python
def save_customer(customer_id, values):
    record = db.query("UPDATE Customers SET ... WHERE id = %s", customer_id, values)
    cache.set(customer_id, record, ttl=300)
    return record
```

- Advantage: cached data is never stale.
- Disadvantage: every write costs two trips (database and cache).
- Disadvantage: a new or replaced node has missing data until each key is written again. Combine with lazy loading to fill the gaps.
- Disadvantage: cache churn. Data that is never read still fills the cache. Add a TTL.

### TTL

- A TTL on every entry bounds staleness for lazy loading and removes unused entries for write-through.
- Short TTL: fresher data, more misses. Long TTL: fewer misses, more stale data.
- Add random jitter to TTLs so that many keys do not expire together and cause a thundering herd.
- The common production answer is lazy loading plus write-through plus TTL.

### Other patterns

- **Read-through and write-through cache service.** The cache itself loads and stores data, and the application talks only to the cache. DAX works this way for DynamoDB.
- **Delete on write.** The write path deletes the cache key instead of updating it. The next read reloads it through lazy loading.
- **Write-behind.** The application writes to the cache, and the cache writes to the database later. Fast writes, with a risk of data loss.
- **Graceful degradation.** If the cache is unreachable, read from the database. If the origin is down, serve stale content when the cache supports it.

### Eviction policies

Valkey and Redis OSS choose what to evict with the `maxmemory-policy` parameter.

| Policy                                  | Evicts                                     |
| --------------------------------------- | ------------------------------------------ |
| `volatile-lru` (default in ElastiCache) | Least recently used keys that have a TTL   |
| `allkeys-lru`                           | Least recently used keys, any key          |
| `volatile-lfu`                          | Least frequently used keys that have a TTL |
| `allkeys-lfu`                           | Least frequently used keys, any key        |
| `volatile-ttl`                          | Keys with the shortest remaining TTL       |
| `volatile-random`                       | Random keys that have a TTL                |
| `allkeys-random`                        | Random keys, any key                       |
| `noeviction`                            | Nothing. Writes fail when memory is full   |

Memcached and the DAX item cache evict by least recently used (LRU).

### Cache invalidation by service

| Cache              | How to invalidate                                                      |
| ------------------ | ---------------------------------------------------------------------- |
| ElastiCache        | Delete or overwrite the key in code, or wait for the TTL               |
| DAX                | Write through DAX, or wait for the TTL (default 5 minutes)             |
| API Gateway cache  | Flush the stage cache, or send `Cache-Control: max-age=0` on a request |
| CloudFront         | Create an invalidation for paths, or deploy versioned file names       |
| Application memory | Restart or apply a local TTL                                           |

- API Gateway: a client can bypass the cache with `Cache-Control: max-age=0`, which also replaces the cached entry with the fresh response. Require authorization for this so that only callers with `execute-api:InvalidateCache` can do it. Flush everything with `aws apigateway flush-stage-cache`.
- CloudFront: `aws cloudfront create-invalidation --distribution-id E123 --paths "/images/*"`. Versioned file names (`app.v2.js`) avoid invalidation cost and also refresh browser caches.
- DAX: a write through DAX updates the item cache but not the query cache. Writes that bypass DAX leave stale entries until the TTL.

### Where each AWS cache sits

| Layer               | Cache                               | What it stores                                                           | Managed by                        |
| ------------------- | ----------------------------------- | ------------------------------------------------------------------------ | --------------------------------- |
| Edge                | Amazon CloudFront                   | HTTP responses and static files from S3, load balancers, or APIs         | TTLs and cache policies           |
| API                 | API Gateway stage cache (REST APIs) | Method responses per cache key                                           | Stage and method settings         |
| Database (DynamoDB) | DAX                                 | Items and query results                                                  | DAX cluster, same API as DynamoDB |
| Database (any)      | Amazon ElastiCache                  | Anything the application puts: query results, sessions, computed objects | Application code                  |
| Application         | In-process memory                   | Configuration, secrets, clients, small lookups                           | Your code                         |

- **CloudFront.** The cache key is the URL path plus the query strings, headers, and cookies that the cache policy includes. The origin controls lifetime with `Cache-Control: max-age` and `s-maxage`. See [CloudFront](../networking/cloudfront.md).
- **API Gateway cache.** Enabled per stage, with a cache size that you pay for by the hour. Only `GET` methods are cached by default. Choose request parameters as cache keys. Override TTL or disable caching per method. Available for REST APIs, not HTTP APIs. See [API Gateway](../networking/api-gateway.md).
- **DAX.** Serves eventually consistent reads from memory. Strongly consistent and transactional reads pass through. See [DynamoDB](../database/dynamodb.md).
- **ElastiCache.** The application implements the strategy. See [ElastiCache](../database/elasticache.md).
- **Application-level.** In Lambda, objects created outside the handler live for the life of the execution environment: SDK clients, database connections, parameters, and secrets. The AWS Parameters and Secrets Lambda Extension caches Parameter Store and Secrets Manager values locally. See [Lambda](../compute/lambda.md).

### Choosing a cache from the data store

| Data store or content                       | Cache to choose                                            | Why                                                     |
| ------------------------------------------- | ---------------------------------------------------------- | ------------------------------------------------------- |
| DynamoDB, eventually consistent reads       | DAX                                                        | No application logic, microsecond reads                 |
| DynamoDB, strongly consistent reads         | None, or ElastiCache with your own logic                   | DAX does not cache strongly consistent reads            |
| RDS or Aurora queries                       | ElastiCache                                                | DAX does not work with relational databases             |
| Static files in S3                          | CloudFront                                                 | Edge caching, private bucket with origin access control |
| Responses of a REST API with a slow backend | API Gateway cache, or CloudFront in front                  | No backend code change                                  |
| Session state                               | ElastiCache (Valkey or Redis OSS), or DynamoDB with TTL    | Shared by all application instances                     |
| Aggregations, rankings, computed results    | ElastiCache (Valkey or Redis OSS)                          | Rich data types such as sorted sets                     |
| Configuration and secrets inside a function | Application memory or the Parameters and Secrets extension | Fewer API calls                                         |

## Integrations and patterns

- **Layered caching.** CloudFront at the edge, the API Gateway cache at the API, and ElastiCache or DAX at the data layer. Each layer removes load from the one behind it.
- **Database offload.** Cache the result of read-heavy queries so that the database serves writes and misses only.
- **Session offload.** Store sessions in a shared cache so that the compute tier stays stateless and can scale. See [ELB and Auto Scaling](../networking/elb-auto-scaling.md).
- **Change-driven invalidation.** A DynamoDB stream or a database event invokes a Lambda function that deletes or updates cache keys.
- **Pre-warming.** Load hot keys before a traffic peak to avoid a cold cache.

## Security

- A cache holds a copy of the data. Apply the same encryption and access rules as the source: TLS and at-rest encryption for ElastiCache and DAX, and the encryption option for the API Gateway cache.
- Never serve one user's cached response to another user. Put the user identity or the `Authorization` header in the cache key, or do not cache per-user responses in a shared cache.
- Restrict cache invalidation. Require `execute-api:InvalidateCache` in API Gateway and `cloudfront:CreateInvalidation` in CloudFront.
- Keep ElastiCache and DAX in private subnets with security groups that admit only the application.

## Monitoring and troubleshooting

| Symptom                                                    | Cause                                                                      | Fix                                                                         |
| ---------------------------------------------------------- | -------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| Users see old data after an update                         | Lazy loading with a long TTL and no invalidation                           | Add write-through or delete on write, shorten the TTL                       |
| Slow first requests after a deployment or node replacement | Cold cache                                                                 | Pre-warm, or accept lazy refill                                             |
| Low hit ratio                                              | TTL too short, or the cache key includes values that vary on every request | Raise the TTL, remove unneeded headers and query strings from the cache key |
| Rising evictions                                           | Cache memory is full                                                       | Add memory or nodes, shorten TTLs                                           |
| Database load spikes at regular intervals                  | Many keys expire together                                                  | Add jitter to TTLs                                                          |
| Wrong user's data returned                                 | Cache key lacks the user identity                                          | Add identity to the cache key or stop caching the response                  |
| Updated file still served by CloudFront                    | Object cached at the edge                                                  | Invalidate the path or use a versioned file name                            |

Metrics to check: CloudFront `CacheHitRate`, API Gateway `CacheHitCount` and `CacheMissCount`, ElastiCache `CacheHits`, `CacheMisses`, and `Evictions`, and DAX `ItemCacheHits`, `ItemCacheMisses`, `QueryCacheHits`, and `QueryCacheMisses`.

## DVA-C03 notes

No change in substance. DVA-C02 covered caching under data stores and optimization. DVA-C03 keeps skill 1.3.3 (choose the caching solution based on the data store) and skill 4.3.4 (implement caching with ElastiCache, DAX, and CloudFront). DAX and CloudFront are now named in the skill text. ElastiCache questions use the engine names Valkey and Redis OSS.

## Facts and numbers

| Item                                | Value            | Notes                                                       |
| ----------------------------------- | ---------------- | ----------------------------------------------------------- |
| API Gateway cache TTL default       | 300 seconds      | Per stage, overridable per method                           |
| API Gateway cache TTL maximum       | 3,600 seconds    | TTL 0 disables caching                                      |
| API Gateway cache size              | 0.5 GB to 237 GB | Eight fixed sizes, billed hourly                            |
| API Gateway maximum cached response | 1,048,576 bytes  | Measured after compression. Larger responses are not cached |
| CloudFront default TTL              | 24 hours         | When no cache policy or origin header sets one              |
| CloudFront free invalidation paths  | 1,000 per month  | A wildcard path counts as one path                          |
| DAX item cache and query cache TTL  | 5 minutes        | Default, set per cluster                                    |
| ElastiCache default eviction policy | `volatile-lru`   | Valkey and Redis OSS                                        |

## Exam traps and tips

- **Cache only what is requested and tolerate a cache node failure.** Lazy loading.
- **Cached data must never be stale.** Write-through. Add lazy loading for missing keys after a node replacement.
- **Cache fills with data nobody reads.** Add a TTL to write-through.
- **Read-heavy DynamoDB table needs faster reads with the least code change.** DAX. ElastiCache needs cache logic in the application.
- **Slow, repeated SQL queries on RDS.** ElastiCache with lazy loading and a TTL.
- **Reduce calls to a backend behind API Gateway without changing the backend.** Enable the stage cache and set cache keys.
- **One client must get a fresh response from a cached API method.** `Cache-Control: max-age=0` with `execute-api:InvalidateCache` permission.
- **Serve static assets worldwide with low latency.** CloudFront. ElastiCache is Regional and is not an HTTP cache.
- **New version of a file must reach users immediately.** Versioned file names, or a CloudFront invalidation.
- **Strongly consistent reads through DAX.** They are not cached. They pass through to DynamoDB at normal latency and cost.

## Compared with

| Aspect                     | Lazy loading           | Write-through                |
| -------------------------- | ---------------------- | ---------------------------- |
| When data enters the cache | On the first read miss | On every write               |
| Stale data                 | Possible               | No                           |
| Cache size                 | Only requested data    | All written data             |
| Read miss penalty          | Three trips            | None for written keys        |
| Write penalty              | None                   | Two trips                    |
| After node failure         | Refills on demand      | Missing data until rewritten |

## References

- [Caching strategies for ElastiCache](https://docs.aws.amazon.com/AmazonElastiCache/latest/dg/Strategies.html)
- [ElastiCache engine specific parameters (maxmemory-policy)](https://docs.aws.amazon.com/AmazonElastiCache/latest/dg/ParameterGroups.Engine.html)
- [DAX: how it works](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/DAX.concepts.html)
- [DAX and DynamoDB consistency models](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/DAX.consistency.html)
- [Cache settings for REST APIs in API Gateway](https://docs.aws.amazon.com/apigateway/latest/developerguide/api-gateway-caching.html)
- [API Gateway CreateStage API reference (cache sizes)](https://docs.aws.amazon.com/apigateway/latest/api/API_CreateStage.html)
- [Manage how long content stays in the CloudFront cache](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/Expiration.html)
- [Invalidate files to remove content from CloudFront](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/Invalidation.html)
- [Pay for file invalidation in CloudFront](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/PayingForInvalidation.html)
