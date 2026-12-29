# Theory

One file per AWS service or concept that the AWS Certified Developer - Associate (DVA-C03) exam tests, grouped by category. Every file has the same sections in the same order, so that you know where to look, and so that the toolkit can build the flashcards and the cheatsheets from them.

## Sections of a file

| Section                        | What it holds                                                |
| ------------------------------ | ------------------------------------------------------------ |
| Core concepts                  | The mental model and the vocabulary                          |
| Features and configuration     | What a developer configures or calls, with API and CLI names |
| Integrations and patterns      | How the service connects to others                           |
| Security                       | IAM, resource policies, encryption, network access           |
| Monitoring and troubleshooting | Metrics, logs, and error codes with their cause and fix      |
| DVA-C03 notes                  | What changed for the topic from DVA-C02 to DVA-C03           |
| Facts and numbers              | Values that a question can depend on                         |
| Exam traps and tips            | Pairs of a scenario and its answer                           |
| Compared with                  | Differences from the services it is confused with (optional) |
| References                     | The official pages that the file was checked against         |

The last four sections give the flashcards of the application and the three [cheatsheets](../cheatsheets/).

## Accuracy

Each file was checked against the AWS documentation on the date in its `last_verified` key, and its references list the pages. `just recheck` lists the files by the date they are due for the next check: 90 days after the last one, or 30 days for the AI services.

AWS changes limits, names, and defaults often. The AWS documentation is the authority: when a file and the documentation differ, the documentation is right. Where a current value differs from what older study material says, the file states both.

The sentences that say what the exam asks, covers, or tests are a reading of the exam guide and of its skills. They are not reports from the exam, and AWS does not publish what its questions cover.

`priority` in a file is a judgment from the wording of the exam guide and the weights of the domains. AWS does not publish weights per service.

## Index

Within a category, the files are sorted by priority. The table below is generated: edit the theory files, then run `just content-build`.

<!-- index:start -->

### Concepts

| Topic                                                                                  | Subjects                                                                                                                              | Priority | Skills                     |
| -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | -------- | -------------------------- |
| [Architecture patterns for application development](concepts/architecture-patterns.md) | Amazon SQS, Amazon SNS, Amazon EventBridge, AWS Step Functions, AWS Lambda, Amazon API Gateway, Amazon Kinesis Data Streams           | medium   | 1.1.1, 1.1.2, 1.1.3, 1.1.8 |
| [Caching strategies](concepts/caching-strategies.md)                                   | Amazon ElastiCache, DynamoDB Accelerator (DAX), Amazon CloudFront, Amazon API Gateway                                                 | medium   | 1.3.2, 1.3.3, 4.3.4        |
| [Deployment strategies](concepts/deployment-strategies.md)                             | AWS Elastic Beanstalk, AWS CodeDeploy, AWS Lambda, Amazon ECS, Amazon API Gateway, Amazon Route 53, AWS CloudFormation, AWS AppConfig | medium   | 3.3.2, 3.3.6, 3.3.7        |

### Compute

| Topic                                                 | Subjects              | Priority | Skills                                                                             |
| ----------------------------------------------------- | --------------------- | -------- | ---------------------------------------------------------------------------------- |
| [AWS Elastic Beanstalk](compute/elastic-beanstalk.md) | AWS Elastic Beanstalk | high     | 3.1.1, 3.1.4, 3.3.3, 3.3.6, 3.3.7, 4.1.4, 4.1.5, 4.2.4, 4.2.5                      |
| [AWS Lambda](compute/lambda.md)                       | AWS Lambda            | high     | 1.1.2, 1.2.1, 1.2.2, 1.2.3, 1.2.4, 3.1.4, 3.2.3, 3.2.4, 3.3.1, 3.3.6, 4.3.1, 4.3.2 |
| [Amazon EC2 for developers](compute/ec2.md)           | Amazon EC2            | medium   | 2.1.3, 2.1.5, 2.1.6, 2.1.7, 2.2.5, 4.3.1                                           |

### Containers

| Topic                                                   | Subjects                | Priority | Skills                                                 |
| ------------------------------------------------------- | ----------------------- | -------- | ------------------------------------------------------ |
| [Amazon ECS and AWS Fargate](containers/ecs-fargate.md) | Amazon ECS, AWS Fargate | high     | 2.2.7, 3.1.4, 3.2.4, 3.3.2, 3.3.6, 3.3.7, 4.2.5, 4.3.1 |
| [Amazon ECR](containers/ecr.md)                         | Amazon ECR              | medium   | 3.1.1, 3.1.2, 3.2.4, 3.3.2                             |
| [Amazon EKS](containers/eks.md)                         | Amazon EKS              | medium   | 2.1.6, 3.3.2, 3.3.6, 4.2.5                             |
| [Docker basics](containers/docker-basics.md)            | Docker, Amazon ECR      | low      | 3.1.1, 3.1.2, 3.2.4                                    |

### Storage

| Topic                                           | Subjects                     | Priority | Skills                                          |
| ----------------------------------------------- | ---------------------------- | -------- | ----------------------------------------------- |
| [Amazon S3 and S3 Glacier](storage/s3.md)       | Amazon S3, Amazon S3 Glacier | high     | 1.1.8, 1.3.1, 1.3.2, 2.1.4, 2.1.6, 2.2.1, 2.2.3 |
| [Amazon EBS and Amazon EFS](storage/ebs-efs.md) | Amazon EBS, Amazon EFS       | low      | 1.3.2, 2.2.1                                    |

### Database

| Topic                                                  | Subjects                                                      | Priority | Skills                                                 |
| ------------------------------------------------------ | ------------------------------------------------------------- | -------- | ------------------------------------------------------ |
| [Amazon DynamoDB](database/dynamodb.md)                | Amazon DynamoDB, DynamoDB Accelerator (DAX), DynamoDB Streams | high     | 1.1.3, 1.2.4, 1.3.1, 1.3.2, 1.3.3, 1.3.4, 2.1.2, 4.3.4 |
| [Amazon ElastiCache](database/elasticache.md)          | Amazon ElastiCache                                            | medium   | 1.3.2, 1.3.3, 2.2.1, 4.3.4                             |
| [Amazon RDS and Amazon Aurora](database/rds-aurora.md) | Amazon RDS, Amazon Aurora, Amazon RDS Proxy                   | medium   | 1.2.1, 1.3.2, 2.1.5, 2.2.1, 2.2.7, 4.3.1               |

### Application integration

| Topic                                                             | Subjects                                                                                   | Priority | Skills                                                 |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------ | -------- | ------------------------------------------------------ |
| [Amazon Kinesis and Amazon Data Firehose](integration/kinesis.md) | Amazon Kinesis Data Streams, Amazon Data Firehose, Amazon Managed Service for Apache Flink | high     | 1.1.6, 1.1.7, 1.2.3, 1.2.4                             |
| [Amazon SQS](integration/sqs.md)                                  | Amazon SQS                                                                                 | high     | 1.1.1, 1.1.2, 1.1.3, 1.1.8, 1.2.3, 1.2.4, 1.3.1, 4.3.3 |
| [Amazon EventBridge](integration/eventbridge.md)                  | Amazon EventBridge, Amazon EventBridge Scheduler, Amazon EventBridge Pipes                 | medium   | 1.1.1, 1.1.2, 1.1.3, 1.1.8, 4.2.3                      |
| [Amazon SNS](integration/sns.md)                                  | Amazon SNS                                                                                 | medium   | 1.1.1, 1.1.2, 1.1.8, 4.2.3, 4.3.3                      |
| [AWS Step Functions](integration/step-functions.md)               | AWS Step Functions                                                                         | medium   | 1.1.1, 1.1.2, 1.1.3, 1.1.5, 1.1.8                      |

### Analytics

| Topic                                                | Subjects                  | Priority | Skills       |
| ---------------------------------------------------- | ------------------------- | -------- | ------------ |
| [Amazon Athena](analytics/athena.md)                 | Amazon Athena             | low      | 4.1.2, 4.1.3 |
| [Amazon OpenSearch Service](analytics/opensearch.md) | Amazon OpenSearch Service | low      | 1.3.2, 4.1.3 |

### Networking and content delivery

| Topic                                                                         | Subjects                                        | Priority | Skills                                                                                           |
| ----------------------------------------------------------------------------- | ----------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------ |
| [Amazon API Gateway](networking/api-gateway.md)                               | Amazon API Gateway                              | high     | 1.1.2, 1.1.4, 1.2.4, 2.1.2, 2.1.5, 3.1.4, 3.1.5, 3.2.2, 3.2.3, 3.2.4, 3.3.6, 4.1.1, 4.2.4, 4.3.4 |
| [Amazon CloudFront](networking/cloudfront.md)                                 | Amazon CloudFront                               | medium   | 1.3.3, 2.1.4, 2.2.1, 2.2.2, 2.2.6, 4.3.4                                                         |
| [Amazon VPC and AWS PrivateLink](networking/vpc-privatelink.md)               | Amazon VPC, AWS PrivateLink                     | medium   | 1.2.1, 2.3.2, 4.1.1                                                                              |
| [Elastic Load Balancing and EC2 Auto Scaling](networking/elb-auto-scaling.md) | Elastic Load Balancing, Amazon EC2 Auto Scaling | medium   | 1.1.3, 2.1.1, 2.2.1, 2.2.2, 3.3.6, 4.2.5, 4.3.1                                                  |
| [Amazon Route 53](networking/route-53.md)                                     | Amazon Route 53                                 | low      | 1.1.3, 3.3.6, 4.2.5                                                                              |

### Security, identity, and compliance

| Topic                                                                                                  | Subjects                                                         | Priority | Skills                            |
| ------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------- | -------- | --------------------------------- |
| [Amazon Cognito](security/cognito.md)                                                                  | Amazon Cognito                                                   | high     | 2.1.1, 2.1.2, 2.1.5               |
| [AWS Identity and Access Management (IAM)](security/iam.md)                                            | AWS IAM, IAM Access Analyzer, IAM Identity Center                | high     | 2.1.2, 2.1.3, 2.1.5, 2.1.6, 2.1.7 |
| [AWS Key Management Service (KMS) and encryption](security/kms.md)                                     | AWS KMS, AWS Encryption SDK, AWS CloudHSM                        | high     | 2.2.1, 2.2.3, 2.2.4               |
| [AWS Secrets Manager and Systems Manager Parameter Store](security/secrets-manager-parameter-store.md) | AWS Secrets Manager, AWS Systems Manager Parameter Store         | high     | 2.2.7, 3.1.4, 1.2.2               |
| [AWS Security Token Service (STS)](security/sts.md)                                                    | AWS STS                                                          | medium   | 2.1.1, 2.1.2, 2.1.5, 2.1.7        |
| [AWS Certificate Manager and AWS Private CA](security/acm-private-ca.md)                               | AWS Certificate Manager, AWS Private CA, Amazon EC2 key pairs    | low      | 2.2.1, 2.2.2, 2.2.5               |
| [AWS WAF and sensitive data protection](security/waf.md)                                               | AWS WAF, Amazon CloudWatch Logs, Amazon Macie, Amazon Comprehend | low      | 2.2.6                             |

### Developer tools and management

| Topic                                                                             | Subjects                                       | Priority | Skills                                   |
| --------------------------------------------------------------------------------- | ---------------------------------------------- | -------- | ---------------------------------------- |
| [AWS CloudFormation](developer-tools/cloudformation.md)                           | AWS CloudFormation                             | high     | 3.2.1, 3.3.3, 3.3.7, 4.1.4               |
| [AWS CodeDeploy](developer-tools/codedeploy.md)                                   | AWS CodeDeploy                                 | high     | 3.3.4, 3.3.6, 3.3.7, 4.1.4, 4.2.3        |
| [AWS Serverless Application Model (AWS SAM)](developer-tools/sam.md)              | AWS SAM, AWS Serverless Application Repository | high     | 3.2.1, 3.2.3, 3.2.4, 3.3.3, 3.3.6, 3.3.7 |
| [AWS AppConfig](developer-tools/appconfig.md)                                     | AWS AppConfig                                  | medium   | 3.1.4, 3.3.6, 3.3.7                      |
| [AWS CLI and SDKs](developer-tools/cli-sdk.md)                                    | AWS CLI, AWS SDKs, AWS CloudShell              | medium   | 1.1.3, 1.1.5, 1.1.7, 2.1.3, 2.1.5, 4.3.1 |
| [AWS Cloud Development Kit (AWS CDK)](developer-tools/cdk.md)                     | AWS CDK                                        | medium   | 3.2.1, 3.3.3                             |
| [AWS CodeBuild](developer-tools/codebuild.md)                                     | AWS CodeBuild                                  | medium   | 3.1.1, 3.1.2, 3.2.1, 3.3.5, 4.1.4        |
| [AWS CodePipeline](developer-tools/codepipeline.md)                               | AWS CodePipeline                               | medium   | 3.1.3, 3.3.5, 3.3.7, 3.3.8, 4.1.4, 4.2.3 |
| [AWS Amplify](developer-tools/amplify.md)                                         | AWS Amplify                                    | low      | 3.1.3, 3.2.4                             |
| [AWS CodeArtifact and AWS CodeCommit](developer-tools/codeartifact-codecommit.md) | AWS CodeArtifact, AWS CodeCommit               | low      | 3.1.1, 3.1.3, 3.3.8                      |
| [AWS Systems Manager](developer-tools/systems-manager.md)                         | AWS Systems Manager                            | low      | 3.1.4                                    |

### Observability

| Topic                                            | Subjects                                  | Priority | Skills                                                               |
| ------------------------------------------------ | ----------------------------------------- | -------- | -------------------------------------------------------------------- |
| [Amazon CloudWatch](observability/cloudwatch.md) | Amazon CloudWatch, Amazon CloudWatch Logs | high     | 2.2.6, 2.3.5, 4.1.2, 4.1.3, 4.1.5, 4.2.1, 4.2.2, 4.2.3, 4.2.5, 4.3.5 |
| [AWS X-Ray](observability/x-ray.md)              | AWS X-Ray                                 | high     | 4.1.2, 4.2.4, 4.3.5                                                  |
| [AWS CloudTrail](observability/cloudtrail.md)    | AWS CloudTrail                            | low      | 4.1.1, 4.1.2, 4.2.3                                                  |

### Machine learning and AI

| Topic                                                        | Subjects                                                                                                                       | Priority | Skills                                    |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------ | -------- | ----------------------------------------- |
| [AI security (task 2.3)](ai/ai-security.md)                  | Amazon Bedrock, Amazon Bedrock Guardrails, Amazon Bedrock AgentCore, AWS PrivateLink, Amazon CloudWatch Logs, AWS IAM, AWS KMS | high     | 2.3.1, 2.3.2, 2.3.3, 2.3.4, 2.3.5         |
| [AI-assisted development](ai/ai-assisted-development.md)     | Kiro, Amazon Q Developer, AWS assistant, AWS Ops Agent, Amazon CloudWatch                                                      | high     | 1.1.9, 3.2.5, 3.3.9, 4.1.5, 4.3.6         |
| [Amazon Bedrock](ai/bedrock.md)                              | Amazon Bedrock, Amazon Bedrock Guardrails, Amazon Bedrock Knowledge Bases, Amazon Bedrock Agents Classic                       | high     | 1.1.10, 1.1.5, 2.3.1, 2.3.2, 2.3.3, 2.3.5 |
| [Amazon Bedrock AgentCore](ai/bedrock-agentcore.md)          | Amazon Bedrock AgentCore                                                                                                       | high     | 1.1.10, 2.3.1, 2.3.4, 2.3.5               |
| [Kiro and Amazon Q Developer](ai/kiro-amazon-q-developer.md) | Kiro, Amazon Q Developer, AWS assistant                                                                                        | high     | 1.1.9, 3.2.5, 3.3.9, 4.1.5, 4.3.6         |
| [Amazon Quick (AWS Quick)](ai/amazon-quick.md)               | Amazon Quick, AWS Quick                                                                                                        | medium   | 1.1.10, 2.3.1, 2.3.2, 2.3.4               |

<!-- index:end -->
