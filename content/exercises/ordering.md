# Ordering puzzles

20 ordering puzzles for the DVA-C03 exam. Each puzzle lists the steps of one AWS sequence in the correct order. The application shuffles the steps, and you put them back in order. The answer block explains the order, and links the theory file and the AWS documentation page that documents it.

## ORD-001

Put the lifecycle events of an AWS CodeDeploy in-place deployment to an EC2 instance in the order in which they run. The deployment group has no load balancer, and an earlier revision is already installed on the instance.

1. `ApplicationStop`
2. `DownloadBundle`
3. `BeforeInstall`
4. `Install`
5. `AfterInstall`
6. `ApplicationStart`
7. `ValidateService`

<details>
<summary>Answer</summary>

- **Explanation:** `ApplicationStop` runs even before the new revision is downloaded, and it uses the scripts of the previous revision, so it does not run on the first deployment to an instance. The CodeDeploy agent then copies the bundle to a temporary folder (`DownloadBundle`) and later to its destination (`Install`); you cannot attach scripts to these two events. `ValidateService` is the last event of this sequence. The step most often misplaced is `ApplicationStop`, which learners put after `DownloadBundle`. With a load balancer, the traffic events (`BeforeBlockTraffic` to `AfterAllowTraffic`) wrap this sequence, so the puzzle leaves them out.
- **Outline:** 3.3.4
- **Topic:** [AWS CodeDeploy](../theory/developer-tools/codedeploy.md)
- **Reference:** [AppSpec 'hooks' section](https://docs.aws.amazon.com/codedeploy/latest/userguide/reference-appspec-file-structure-hooks.html)

</details>

## ORD-002

A Lambda function is deployed with AWS SAM. It uses `AutoPublishAlias`, the `Canary10Percent10Minutes` deployment preference, and `PreTraffic` and `PostTraffic` hooks. Put the events of a successful deployment in order.

1. AWS SAM publishes a new function version
2. CodeDeploy invokes the `PreTraffic` hook function
3. The `PreTraffic` function reports success to CodeDeploy
4. 10 percent of the alias traffic shifts to the new version
5. All alias traffic shifts to the new version
6. CodeDeploy invokes the `PostTraffic` hook function

<details>
<summary>Answer</summary>

- **Explanation:** CodeDeploy needs a published version to shift traffic to, so the version comes first. The `PreTraffic` hook runs before any traffic moves, and it must call back to CodeDeploy with success or failure; only success lets traffic shifting start. A canary shifts traffic in two increments: 10 percent at once, then all traffic after 10 minutes. The `PostTraffic` hook runs after shifting completes. In CodeDeploy terms, `PreTraffic` is the `BeforeAllowTraffic` hook, the shift is the `AllowTraffic` event, and `PostTraffic` is the `AfterAllowTraffic` hook. A Lambda deployment has only these three events between `Start` and `End`, so the puzzle uses the SAM view of the same deployment to get more than three steps. The step most often misplaced is the `PreTraffic` hook, which learners put after the first traffic increment.
- **Outline:** 3.3.4
- **Topic:** [AWS CodeDeploy](../theory/developer-tools/codedeploy.md)
- **Reference:** [Deploying serverless applications gradually with AWS SAM](https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/automating-updates-to-serverless-apps.html)

</details>

## ORD-003

Put the lifecycle events of an AWS CodeDeploy blue/green deployment to an Amazon ECS service in the order in which they run. The deployment group has a test listener.

1. `BeforeInstall`
2. `Install`
3. `AfterInstall`
4. `AllowTestTraffic`
5. `AfterAllowTestTraffic`
6. `BeforeAllowTraffic`
7. `AllowTraffic`
8. `AfterAllowTraffic`

<details>
<summary>Answer</summary>

- **Explanation:** `Install` creates the replacement task set and associates the second target group with it. `AllowTestTraffic` then routes the test listener to the replacement tasks, and `AfterAllowTestTraffic` is where a Lambda hook validates the new version with test traffic. Only after that does production traffic move in `AllowTraffic`. `Install`, `AllowTestTraffic`, and `AllowTraffic` cannot run hooks; the other five events run Lambda functions. The step most often misplaced is `AfterAllowTestTraffic`, which learners put after `BeforeAllowTraffic`. ECS has no `ApplicationStop` or `ValidateService` events; those belong to EC2 deployments.
- **Outline:** 3.3.6
- **Topic:** [AWS CodeDeploy](../theory/developer-tools/codedeploy.md)
- **Reference:** [Deployments on an Amazon ECS compute platform](https://docs.aws.amazon.com/codedeploy/latest/userguide/deployment-steps-ecs.html)

</details>

## ORD-004

Put the steps of envelope encryption with AWS KMS in order, from the request for a data key to the stored ciphertext.

1. Call `GenerateDataKey` with a symmetric KMS key
2. KMS generates a data key
3. KMS encrypts a copy of the data key under the KMS key
4. KMS returns the plaintext and the encrypted data key
5. Encrypt the data locally with the plaintext data key
6. Erase the plaintext key and store the encrypted key with the data

<details>
<summary>Answer</summary>

- **Explanation:** KMS generates the data key, encrypts a copy under the KMS key, and returns both copies. KMS never encrypts your data with a data key; you do that outside KMS. After use, remove the plaintext key from memory and keep only the encrypted copy next to the ciphertext. AWS does not fix the order of erasing and storing, so the puzzle joins them in one step. The step most often misplaced is the local encryption, which learners think happens inside KMS before the keys are returned.
- **Outline:** 2.2.4
- **Topic:** [AWS Key Management Service (KMS) and encryption](../theory/security/kms.md)
- **Reference:** [Generate data keys](https://docs.aws.amazon.com/kms/latest/developerguide/data-keys.html)

</details>

## ORD-005

Put the steps of envelope decryption with AWS KMS in order, from the stored ciphertext to the readable data.

1. Read the encrypted data key stored with the ciphertext
2. Pass the encrypted data key to the KMS `Decrypt` operation
3. KMS decrypts the data key with the KMS key
4. KMS returns the plaintext data key
5. Decrypt the data locally with the plaintext data key
6. Remove the plaintext data key from memory

<details>
<summary>Answer</summary>

- **Explanation:** You send only the small encrypted data key to KMS, never the data itself. KMS decrypts it with the KMS key and returns the plaintext data key. You decrypt the data outside KMS and then remove the plaintext key from memory as soon as possible. The step most often misplaced is the data decryption, which learners put before the `Decrypt` call, as if KMS decrypted the data.
- **Outline:** 2.2.4
- **Topic:** [AWS Key Management Service (KMS) and encryption](../theory/security/kms.md)
- **Reference:** [Generate data keys](https://docs.aws.amazon.com/kms/latest/developerguide/data-keys.html)

</details>

## ORD-006

A client calls a REST API in Amazon API Gateway that uses a non-proxy integration. Put the parts of the request and response path in the order in which the call passes through them.

1. Method request: API Gateway checks the client request
2. Integration request: a mapping template transforms the request
3. Integration endpoint: the backend processes the request
4. Integration response: a mapping template transforms the backend response
5. Method response: API Gateway returns the status and headers to the client

<details>
<summary>Answer</summary>

- **Explanation:** The method request is the client side of the call, where API Gateway applies authorization and request validation. The integration request transforms the request into what the backend expects and sends it. The integration response transforms what the backend returns, and the method response defines what the client receives. In a non-proxy integration you can read the body in the method request but you transform it only in the integration request, and you cannot change the body in the method response. The step most often misplaced is the integration response, which learners put after the method response.
- **Outline:** 1.1.4
- **Topic:** [Amazon API Gateway](../theory/networking/api-gateway.md)
- **Reference:** [Develop REST APIs in API Gateway](https://docs.aws.amazon.com/apigateway/latest/developerguide/rest-api-develop.html)

</details>

## ORD-007

Put these credential sources in the order of precedence that the AWS CLI uses, from the source that wins to the source that the CLI checks last.

1. Command line options
2. Environment variables
3. The `credentials` file
4. The `config` file
5. Container credentials (ECS task role)
6. EC2 instance profile credentials

<details>
<summary>Answer</summary>

- **Explanation:** Command line options override everything, and environment variables come next. The shared `credentials` file wins over the `config` file. The container and the EC2 instance metadata providers come last, so a stray access key in an environment variable or in `~/.aws/credentials` silently replaces the role of the task or instance. AWS documents more sources between these (assume role, web identity, IAM Identity Center, custom process); the puzzle leaves them out to keep one clear order. The step most often misplaced is the instance profile, which learners put before the local files.
- **Outline:** 2.1.3
- **Topic:** [AWS CLI and SDKs](../theory/developer-tools/cli-sdk.md)
- **Reference:** [Authentication and access credentials for the AWS CLI](https://docs.aws.amazon.com/cli/latest/userguide/cli-chap-authentication.html)

</details>

## ORD-008

A web app signs users in with an Amazon Cognito user pool and gets AWS credentials from an identity pool with the enhanced flow. Put the steps in order, from sign-in to a signed AWS API call.

1. User signs in to the user pool, which issues an ID token
2. App sends the ID token in a `GetId` request
3. Identity pool returns an identity ID
4. App sends the identity ID and the ID token in `GetCredentialsForIdentity`
5. Identity pool returns temporary AWS credentials
6. App signs the AWS API request with the temporary credentials

<details>
<summary>Answer</summary>

- **Explanation:** The user pool authenticates the user; the identity pool turns that proof into AWS credentials. In the enhanced flow, `GetId` comes first and returns the identity ID, and `GetCredentialsForIdentity` combines that ID with the same token to return credentials. The identity pool chooses the IAM role, so the app never calls AWS STS. The step most often misplaced is `GetId`, which learners skip or put after the credentials request. The basic flow adds `GetOpenIdToken` and `AssumeRoleWithWebIdentity` instead of `GetCredentialsForIdentity`.
- **Outline:** 2.1.1
- **Topic:** [Amazon Cognito](../theory/security/cognito.md)
- **Reference:** [Identity pools authentication flow](https://docs.aws.amazon.com/cognito/latest/developerguide/authentication-flow.html)

</details>

## ORD-009

An IAM role in one account makes a request. Put the checks of the AWS policy evaluation logic in the order in which the enforcement code runs them.

1. Explicit deny in any applicable policy
2. AWS Organizations resource control policies (RCPs)
3. AWS Organizations service control policies (SCPs)
4. Resource-based policies
5. Identity-based policies
6. IAM permissions boundaries
7. Session policies

<details>
<summary>Answer</summary>

- **Explanation:** The enforcement code first looks for an explicit `Deny` in every policy type, and one match ends the evaluation with Deny. It then checks RCPs and SCPs, which must allow the action. Next come resource-based policies, which in the same account can grant access even when an identity-based policy is silent. Identity-based policies, permissions boundaries, and session policies follow. The step most often misplaced is the explicit deny check, which learners put at the end; it always comes first. Learners also swap RCPs and SCPs: RCPs come first in the AWS list.
- **Outline:** 2.1.6
- **Topic:** [AWS Identity and Access Management (IAM)](../theory/security/iam.md)
- **Reference:** [How AWS enforcement code logic evaluates requests to allow or deny access](https://docs.aws.amazon.com/IAM/latest/UserGuide/reference_policies_evaluation-logic_policy-eval-denyallow.html)

</details>

## ORD-010

A Lambda function has an external extension and does not use SnapStart. Put the parts of its execution environment lifecycle in order, from a cold start to the end of the environment.

1. `Extension init`
2. `Runtime init`
3. `Function init`
4. `Invoke`
5. `Shutdown`

<details>
<summary>Answer</summary>

- **Explanation:** The `Init` phase has three tasks in a fixed order: Lambda starts all extensions, bootstraps the runtime, and then runs the static code of the function outside the handler. The `Invoke` phase runs the handler, and a warm environment repeats only this phase. The `Shutdown` phase sends a `Shutdown` event to the extensions for cleanup. The step most often misplaced is `Extension init`, which learners put after `Runtime init`. With SnapStart, a `Restore` phase replaces `Init` on new environments, so the puzzle excludes SnapStart.
- **Outline:** 1.2.2
- **Topic:** [AWS Lambda](../theory/compute/lambda.md)
- **Reference:** [Understanding the Lambda execution environment lifecycle](https://docs.aws.amazon.com/lambda/latest/dg/lambda-runtime-environment.html)

</details>

## ORD-011

A Lambda function is invoked asynchronously and its code throws an error on every attempt. Retry settings are the defaults. Put the life of the event in order.

1. The event waits in the function's asynchronous event queue
2. Lambda sends the event to the function
3. The function returns an error
4. Lambda retries the event twice
5. Lambda sends the failed event to the on-failure destination or the DLQ

<details>
<summary>Answer</summary>

- **Explanation:** For an asynchronous call, Lambda puts the event in a queue and answers the caller at once with a success response. A separate process reads the event and invokes the function. After a function error, Lambda retries twice by default, waiting about one minute and then about two minutes. When all attempts fail, Lambda discards the event unless you configured an on-failure destination, which gets an invocation record, or a dead-letter queue, which gets the event. The step most often misplaced is the queue, because learners think the caller waits for the function result.
- **Outline:** 1.2.3
- **Topic:** [AWS Lambda](../theory/compute/lambda.md)
- **Reference:** [How Lambda handles errors and retries with asynchronous invocation](https://docs.aws.amazon.com/lambda/latest/dg/invocation-async-error-handling.html)

</details>

## ORD-012

An Amazon SQS standard queue has a redrive policy to a dead-letter queue. The consumer fails on one message every time. Put the life of that message in order.

1. A producer sends the message to the source queue
2. A consumer receives the message and the visibility timeout starts
3. Processing fails and the consumer does not delete the message
4. The visibility timeout expires and the message is visible again
5. On the next receive attempt, the receive count exceeds `maxReceiveCount`
6. SQS moves the message to the dead-letter queue

<details>
<summary>Answer</summary>

- **Explanation:** Receiving a message does not remove it; it only hides it for the visibility timeout. If the consumer does not delete it in time, the message becomes visible again and another receive can pick it up. Each receive increases the receive count. When a receive attempt finds that the count exceeds `maxReceiveCount` in the redrive policy, SQS moves the message to the dead-letter queue instead of returning it. Steps 2 to 4 repeat `maxReceiveCount` times before that point. The step most often misplaced is the visibility timeout expiry, which learners put after the move to the dead-letter queue.
- **Outline:** 1.1.3
- **Topic:** [Amazon SQS](../theory/integration/sqs.md)
- **Reference:** [Using dead-letter queues in Amazon SQS](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-dead-letter-queues.html)

</details>

## ORD-013

Put the steps of updating an AWS CloudFormation stack with a change set in order.

1. Edit the template or the parameter values
2. Create a change set from the changes
3. View the change set to see what will change
4. Execute the change set
5. CloudFormation updates the stack

<details>
<summary>Answer</summary>

- **Explanation:** You submit a modified template or modified parameter values, and CloudFormation compares them with the stack to build the change set without touching any resource. You review which resources CloudFormation will add, modify, replace, or delete. CloudFormation changes the stack only when you execute the change set, and then it removes the other change sets of the stack. The step most often misplaced is the stack update, which learners put right after creating the change set.
- **Outline:** 3.3.3
- **Topic:** [AWS CloudFormation](../theory/developer-tools/cloudformation.md)
- **Reference:** [Update CloudFormation stacks using change sets](https://docs.aws.amazon.com/AWSCloudFormation/latest/UserGuide/using-cfn-updating-stacks-changesets.html)

</details>

## ORD-014

Put these AWS SAM CLI commands in order, from a new project to a tested and then removed application in the AWS Cloud.

1. `sam init`
2. `sam build`
3. `sam deploy --guided`
4. `sam remote invoke`
5. `sam delete`

<details>
<summary>Answer</summary>

- **Explanation:** `sam init` creates the project and its `template.yaml`. `sam build` puts the code and dependencies in `.aws-sam`, which `sam deploy` uploads to Amazon S3 before CloudFormation creates the stack. `sam remote invoke` tests the deployed function in the cloud, so it needs the stack. `sam delete` removes the stack and its artifacts. Local tests with `sam local invoke` can run any time after `sam build`, so the puzzle leaves them out to keep one correct order. The step most often misplaced is `sam build`, which learners put after `sam deploy`.
- **Outline:** 3.2.1
- **Topic:** [AWS Serverless Application Model (AWS SAM)](../theory/developer-tools/sam.md)
- **Reference:** [Tutorial: Deploy a Hello World application with AWS SAM](https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/serverless-getting-started-hello-world.html)

</details>

## ORD-015

Put the phases of an AWS CodeBuild build in order, from the setup of the build environment to the end of the build.

1. `PROVISIONING`
2. `DOWNLOAD_SOURCE`
3. `INSTALL`
4. `PRE_BUILD`
5. `BUILD`
6. `POST_BUILD`
7. `UPLOAD_ARTIFACTS`
8. `FINALIZING`

<details>
<summary>Answer</summary>

- **Explanation:** CodeBuild first sets up the build environment and downloads the source. The buildspec phases `install`, `pre_build`, `build`, and `post_build` run next. CodeBuild then uploads the artifacts and finalizes the build. `UPLOAD_ARTIFACTS` is always attempted, even when the `BUILD` phase fails. Before `PROVISIONING`, the build is `SUBMITTED` and `QUEUED`, and after `FINALIZING` it is `COMPLETED`; the puzzle leaves these out. The step most often misplaced is `UPLOAD_ARTIFACTS`, which learners put before `POST_BUILD`.
- **Outline:** 3.3.5
- **Topic:** [AWS CodeBuild](../theory/developer-tools/codebuild.md)
- **Reference:** [BuildPhase (AWS CodeBuild API Reference)](https://docs.aws.amazon.com/codebuild/latest/APIReference/API_BuildPhase.html)

</details>

## ORD-016

Put the steps of an Amazon S3 multipart upload in order.

1. `CreateMultipartUpload` returns an upload ID
2. `UploadPart` for each part, recording each part number and ETag
3. `CompleteMultipartUpload` with the part numbers and ETags
4. S3 joins the parts in ascending part number order

<details>
<summary>Answer</summary>

- **Explanation:** The initiate request returns the upload ID that every later call needs, and object metadata must be set in this request. Parts can be uploaded in parallel and in any order, but all of them sit between the initiate and the complete calls. The complete request lists the part numbers with their ETags, and only then does S3 build the object by concatenating the parts by part number. Until you complete or abort the upload, you pay for the stored parts. The step most often misplaced is the assembly, which learners think happens as each part arrives.
- **Outline:** 1.1.5
- **Topic:** [Amazon S3 and S3 Glacier](../theory/storage/s3.md)
- **Reference:** [Uploading and copying objects using multipart upload in Amazon S3](https://docs.aws.amazon.com/AmazonS3/latest/userguide/mpuoverview.html)

</details>

## ORD-017

Put the steps of signing an AWS API request with Signature Version 4 (SigV4) in order.

1. Create the canonical request
2. Hash the canonical request
3. Create the string to sign
4. Calculate the signature with the derived signing key
5. Add the signature to the request

<details>
<summary>Answer</summary>

- **Explanation:** The canonical request puts the method, path, query string, headers, and payload hash in a standard form. Its hash goes into the string to sign together with the algorithm, the request date, and the credential scope. The signature is a keyed hash of the string to sign with a signing key derived from the secret access key, the date, the Region, and the service. The signature then goes in the `Authorization` header or in the query string, as in a presigned URL. AWS lists the signing key derivation as a separate step, but it does not depend on the string to sign, so the puzzle keeps it inside the signature step. The step most often misplaced is the hash of the canonical request, which learners put after the string to sign.
- **Outline:** 2.1.5
- **Topic:** [AWS CLI and SDKs](../theory/developer-tools/cli-sdk.md)
- **Reference:** [Create a signed AWS API request](https://docs.aws.amazon.com/IAM/latest/UserGuide/reference_sigv-create-signed-request.html)

</details>

## ORD-018

An S3 Lifecycle configuration moves one object through all of these storage classes. Put them in the only order that the supported Lifecycle transitions allow.

1. S3 Standard
2. S3 Standard-IA
3. S3 Intelligent-Tiering
4. S3 One Zone-IA
5. S3 Glacier Flexible Retrieval
6. S3 Glacier Deep Archive

<details>
<summary>Answer</summary>

- **Explanation:** S3 Lifecycle follows a waterfall model: transitions only go down, never back up. Nothing transitions into S3 Standard, so it is the start. S3 Standard-IA can transition to S3 Intelligent-Tiering, but not the other way. S3 One Zone-IA can only go on to S3 Glacier Flexible Retrieval or S3 Glacier Deep Archive, and Deep Archive is the end. S3 Intelligent-Tiering moves objects to S3 One Zone-IA only from its Frequent or Infrequent Access tier, and by default objects smaller than 128 KB do not transition at all. S3 Glacier Instant Retrieval is left out because no transition connects it with S3 One Zone-IA in either direction. The step most often misplaced is S3 Intelligent-Tiering, which learners put before S3 Standard-IA.
- **Outline:** 1.3.1
- **Topic:** [Amazon S3 and S3 Glacier](../theory/storage/s3.md)
- **Reference:** [Transitioning objects using Amazon S3 Lifecycle](https://docs.aws.amazon.com/AmazonS3/latest/userguide/lifecycle-transition-general-considerations.html)

</details>

## ORD-019

A browser app uploads a file straight to Amazon S3 with a presigned URL that its backend creates. Put the steps in order, from the upload request to the stored object.

1. Backend checks that the signed-in user may upload the object
2. Backend creates a `PUT` presigned URL with its credentials and an expiration time
3. Backend returns the presigned URL to the browser
4. Browser sends an HTTP `PUT` with the file to the URL
5. S3 checks the signature and the expiration time
6. S3 creates the object in the bucket

<details>
<summary>Answer</summary>

- **Explanation:** The backend authorizes the user before it signs anything, because a presigned URL is a bearer token. The URL carries the permissions of the principal that signed it and is valid until its expiration time or until those credentials expire, whichever comes first. Creating the URL happens locally and makes no call to S3. S3 checks the expiration at the time of the HTTP request, and on success it creates the object, replacing any object with the same key. The step most often misplaced is the signature and expiration check, which learners put at URL creation time.
- **Outline:** 2.1.4
- **Topic:** [Amazon S3 and S3 Glacier](../theory/storage/s3.md)
- **Reference:** [Download and upload objects with presigned URLs](https://docs.aws.amazon.com/AmazonS3/latest/userguide/using-presigned-url.html)

</details>

## ORD-020

An app sends a user question to an Amazon Bedrock knowledge base with `RetrieveAndGenerate` and a guardrail. The question has passed the guardrail's input check. Put the steps in order, from the question to the guarded answer.

1. App sends the question to the knowledge base
2. An embedding model converts the question to a vector
3. The vector index returns chunks similar to the question
4. The prompt is augmented with the retrieved chunks
5. The foundation model generates a response
6. The guardrail evaluates the model response
7. App receives the answer or the blocked message

<details>
<summary>Answer</summary>

- **Explanation:** At runtime, the knowledge base embeds the question, searches the vector index for semantically similar chunks, and adds them to the prompt as context. Only then does the foundation model generate a response. The guardrail evaluates the response against its policies and replaces it with the blocked message or masks sensitive information when a policy intervenes. The guardrail evaluates the input first, and when it intervenes there, the blocked message is returned and the model inference is discarded. The puzzle starts after that check, because the AWS pages do not state where the input check sits relative to retrieval. The step most often misplaced is the embedding of the question, which learners skip or put after the vector search.
- **Outline:** 1.1.10
- **Topic:** [Amazon Bedrock](../theory/ai/bedrock.md)
- **Reference:** [How Amazon Bedrock knowledge bases work](https://docs.aws.amazon.com/bedrock/latest/userguide/kb-how-it-works.html)

</details>
