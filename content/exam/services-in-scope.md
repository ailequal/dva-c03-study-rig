# Services in scope

The AWS services that the DVA-C03 exam guide lists as in scope and as out of scope. Each service in scope links to its theory file.

## Source and license

The two lists come from the official pages [In-scope AWS services](https://docs.aws.amazon.com/aws-certification/latest/developer-associate-03/dva-03-in-scope-services.html) and [Out-of-scope AWS services](https://docs.aws.amazon.com/aws-certification/latest/developer-associate-03/dva-03-out-of-scope-services.html) of the exam guide, copyright Amazon Web Services, Inc. or its affiliates. The [AWS Site Terms](https://aws.amazon.com/terms/) license the documentation on `docs.aws.amazon.com` under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).

The lists were read on 2026-11-25. On 2026-12-29 they were compared with the official pages again, and they match. Changed here: the layout, the short forms of two names, and the column with the theory files, which was added.

AWS calls both lists non-exhaustive and subject to change. A service that is missing from a list can still appear in a question as context. The official pages are the authority.

## In scope

### Analytics

| Service                   | Theory                                          |
| ------------------------- | ----------------------------------------------- |
| Amazon Athena             | [Athena](../theory/analytics/athena.md)         |
| Amazon Data Firehose      | [Kinesis](../theory/integration/kinesis.md)     |
| Amazon Kinesis            | [Kinesis](../theory/integration/kinesis.md)     |
| Amazon OpenSearch Service | [OpenSearch](../theory/analytics/opensearch.md) |

### Application integration

| Service            | Theory                                                    |
| ------------------ | --------------------------------------------------------- |
| Amazon EventBridge | [EventBridge](../theory/integration/eventbridge.md)       |
| Amazon SNS         | [SNS](../theory/integration/sns.md)                       |
| Amazon SQS         | [SQS](../theory/integration/sqs.md)                       |
| AWS Step Functions | [Step Functions](../theory/integration/step-functions.md) |

### Compute

| Service               | Theory                                                      |
| --------------------- | ----------------------------------------------------------- |
| Amazon EC2            | [EC2](../theory/compute/ec2.md)                             |
| AWS Elastic Beanstalk | [Elastic Beanstalk](../theory/compute/elastic-beanstalk.md) |
| AWS Lambda            | [Lambda](../theory/compute/lambda.md)                       |

### Containers

| Service    | Theory                                                 |
| ---------- | ------------------------------------------------------ |
| Amazon ECR | [ECR](../theory/containers/ecr.md)                     |
| Amazon ECS | [ECS and Fargate](../theory/containers/ecs-fargate.md) |
| Amazon EKS | [EKS](../theory/containers/eks.md)                     |

Docker image basics for skill 3.1.2 are in [Docker basics](../theory/containers/docker-basics.md).

### Database

| Service            | Theory                                             |
| ------------------ | -------------------------------------------------- |
| Amazon Aurora      | [RDS and Aurora](../theory/database/rds-aurora.md) |
| Amazon DynamoDB    | [DynamoDB](../theory/database/dynamodb.md)         |
| Amazon ElastiCache | [ElastiCache](../theory/database/elasticache.md)   |
| Amazon RDS         | [RDS and Aurora](../theory/database/rds-aurora.md) |

### Developer tools

| Service          | Theory                                                                              |
| ---------------- | ----------------------------------------------------------------------------------- |
| AWS Amplify      | [Amplify](../theory/developer-tools/amplify.md)                                     |
| AWS CloudShell   | [CLI and SDK](../theory/developer-tools/cli-sdk.md)                                 |
| AWS CodeArtifact | [CodeArtifact and CodeCommit](../theory/developer-tools/codeartifact-codecommit.md) |
| AWS CodeBuild    | [CodeBuild](../theory/developer-tools/codebuild.md)                                 |
| AWS CodeDeploy   | [CodeDeploy](../theory/developer-tools/codedeploy.md)                               |
| AWS CodePipeline | [CodePipeline](../theory/developer-tools/codepipeline.md)                           |
| AWS X-Ray        | [X-Ray](../theory/observability/x-ray.md)                                           |

### Machine learning and artificial intelligence

| Service                  | Theory                                                                 |
| ------------------------ | ---------------------------------------------------------------------- |
| Amazon Bedrock           | [Bedrock](../theory/ai/bedrock.md)                                     |
| Amazon Bedrock AgentCore | [Bedrock AgentCore](../theory/ai/bedrock-agentcore.md)                 |
| Amazon Quick             | [Amazon Quick](../theory/ai/amazon-quick.md)                           |
| Kiro                     | [Kiro and Amazon Q Developer](../theory/ai/kiro-amazon-q-developer.md) |

Cross-service AI topics are in [AI security](../theory/ai/ai-security.md) and [AI-assisted development](../theory/ai/ai-assisted-development.md).

### Management and governance

| Service                | Theory                                                          |
| ---------------------- | --------------------------------------------------------------- |
| AWS AppConfig          | [AppConfig](../theory/developer-tools/appconfig.md)             |
| AWS CDK                | [CDK](../theory/developer-tools/cdk.md)                         |
| AWS CloudFormation     | [CloudFormation](../theory/developer-tools/cloudformation.md)   |
| AWS CloudTrail         | [CloudTrail](../theory/observability/cloudtrail.md)             |
| Amazon CloudWatch      | [CloudWatch](../theory/observability/cloudwatch.md)             |
| Amazon CloudWatch Logs | [CloudWatch](../theory/observability/cloudwatch.md)             |
| AWS CLI                | [CLI and SDK](../theory/developer-tools/cli-sdk.md)             |
| AWS SAM                | [SAM](../theory/developer-tools/sam.md)                         |
| AWS Systems Manager    | [Systems Manager](../theory/developer-tools/systems-manager.md) |

### Networking and content delivery

| Service                | Theory                                                           |
| ---------------------- | ---------------------------------------------------------------- |
| Amazon API Gateway     | [API Gateway](../theory/networking/api-gateway.md)               |
| Amazon CloudFront      | [CloudFront](../theory/networking/cloudfront.md)                 |
| Elastic Load Balancing | [ELB and Auto Scaling](../theory/networking/elb-auto-scaling.md) |
| AWS PrivateLink        | [VPC and PrivateLink](../theory/networking/vpc-privatelink.md)   |
| Amazon Route 53        | [Route 53](../theory/networking/route-53.md)                     |
| Amazon VPC             | [VPC and PrivateLink](../theory/networking/vpc-privatelink.md)   |

### Security, identity, and compliance

| Service                 | Theory                                                                                       |
| ----------------------- | -------------------------------------------------------------------------------------------- |
| AWS Certificate Manager | [ACM and Private CA](../theory/security/acm-private-ca.md)                                   |
| Amazon Cognito          | [Cognito](../theory/security/cognito.md)                                                     |
| AWS IAM                 | [IAM](../theory/security/iam.md)                                                             |
| AWS KMS                 | [KMS](../theory/security/kms.md)                                                             |
| AWS Private CA          | [ACM and Private CA](../theory/security/acm-private-ca.md)                                   |
| AWS Secrets Manager     | [Secrets Manager and Parameter Store](../theory/security/secrets-manager-parameter-store.md) |
| AWS STS                 | [STS](../theory/security/sts.md)                                                             |
| AWS WAF                 | [WAF](../theory/security/waf.md)                                                             |

### Storage

| Service           | Theory                                      |
| ----------------- | ------------------------------------------- |
| Amazon EBS        | [EBS and EFS](../theory/storage/ebs-efs.md) |
| Amazon EFS        | [EBS and EFS](../theory/storage/ebs-efs.md) |
| Amazon S3         | [S3](../theory/storage/s3.md)               |
| Amazon S3 Glacier | [S3](../theory/storage/s3.md)               |

AWS Copilot is not on the list, but skill 3.2.4 names "AWS Copilot environments" as an example. Know what a Copilot environment is.

## Out of scope

Services that AWS excludes. A question does not ask how to use them. When one of them shows up as an option, it is not the answer.

| Category                  | Service                           |
| ------------------------- | --------------------------------- |
| Analytics                 | Amazon Quick Sight                |
| Business applications     | Amazon Connect                    |
| Business applications     | Amazon WorkMail                   |
| End user computing        | Amazon AppStream 2.0              |
| End user computing        | Amazon WorkSpaces                 |
| Game tech                 | Amazon GameLift                   |
| Machine learning and AI   | Amazon Polly                      |
| Machine learning and AI   | Amazon Rekognition                |
| Machine learning and AI   | Amazon SageMaker AI               |
| Machine learning and AI   | Strands Agents                    |
| Management and governance | AWS Managed Services (AMS)        |
| Media                     | Amazon Elastic Transcoder         |
| Migration and transfer    | AWS Application Discovery Service |
| Migration and transfer    | AWS Application Migration Service |
| Migration and transfer    | AWS Transfer Family               |
| Security                  | AWS Shield Advanced               |
| Security                  | AWS Shield Standard               |
| Storage                   | AWS Snow Family                   |
| Storage                   | AWS Storage Gateway               |
