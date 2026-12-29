---
title: Amazon VPC and AWS PrivateLink
category: networking
subjects: [Amazon VPC, AWS PrivateLink]
outline: ["1.2.1", "2.3.2", "4.1.1"]
priority: medium
last_verified: 2026-12-24
---

# Amazon VPC and AWS PrivateLink

Amazon VPC is a private, isolated network for your AWS resources. AWS PrivateLink gives private access from a VPC to AWS services and to services in other VPCs. The developer exam asks how a resource in a private subnet (most often a Lambda function) reaches the internet or an AWS service, which firewall layer blocks a request, and how to keep traffic to services such as Amazon Bedrock off the public internet.

## Core concepts

- **VPC.** A virtual network in one Region with one or more CIDR blocks.
- **Subnet.** A range of the VPC CIDR in one Availability Zone.
- **Route table.** Rules that decide where traffic from a subnet goes. Every route table has a `local` route for the VPC CIDR. The most specific matching route wins.
- **Public subnet.** A subnet whose route table sends `0.0.0.0/0` to an internet gateway.
- **Private subnet.** A subnet with no route to an internet gateway.
- **Internet gateway.** A VPC attachment that gives two-way internet access to resources that have a public IP address.
- **NAT gateway.** A managed service that lets private resources start outbound connections while blocking inbound connections.
- **Security group.** A stateful firewall on a network interface.
- **Network ACL.** A stateless firewall on a subnet.
- **VPC endpoint.** A private connection from a VPC to a service, with no internet gateway or NAT device.
- **AWS PrivateLink.** The technology behind interface endpoints. Traffic stays on the AWS network and uses private IP addresses.

## Features and configuration

### Subnets and route tables

```text
Public subnet route table          Private subnet route table
Destination    Target              Destination    Target
10.0.0.0/16    local               10.0.0.0/16    local
0.0.0.0/0      igw-0abc1234        0.0.0.0/0      nat-0def5678
```

- A subnet is associated with exactly one route table. Without an explicit association it uses the main route table.
- AWS reserves 5 addresses in every subnet: the first four and the last one.
- Spread subnets over at least two Availability Zones for high availability.

### Internet gateway compared with NAT gateway

| Item           | Internet gateway                              | NAT gateway                                                                                                            |
| -------------- | --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Direction      | Inbound and outbound                          | Outbound only, plus the replies                                                                                        |
| Used by        | Resources with a public IP in a public subnet | Resources in private subnets                                                                                           |
| Placement      | Attached to the VPC                           | Zonal mode: in a public subnet, with an Elastic IP. Regional mode: no subnet needed                                    |
| Availability   | Regional, managed by AWS                      | Zonal mode (default): create one per Availability Zone. Regional mode: expands across Availability Zones automatically |
| Cost           | No hourly charge                              | Hourly charge plus a charge per GB                                                                                     |
| Security group | Not applicable                                | Cannot have one                                                                                                        |

- A zonal NAT gateway's subnet must route `0.0.0.0/0` to the internet gateway. A regional NAT gateway gets its own route table with a route to the internet gateway.
- Regional NAT gateways do not support private NAT. Use zonal mode for that.
- An egress-only internet gateway gives outbound-only access for IPv6.

### Security groups compared with network ACLs

| Item                  | Security group                                    | Network ACL                                                      |
| --------------------- | ------------------------------------------------- | ---------------------------------------------------------------- |
| Level                 | Network interface (instance)                      | Subnet                                                           |
| Rules                 | Allow only                                        | Allow and deny                                                   |
| State                 | Stateful: return traffic is allowed automatically | Stateless: return traffic needs its own rule                     |
| Evaluation            | All rules are evaluated                           | Rules are evaluated in number order, first match wins            |
| Default for a new one | No inbound, all outbound                          | Custom ACL denies everything. The default ACL allows everything. |
| Source or destination | CIDR, prefix list, or another security group      | CIDR only                                                        |

- Reference a security group as the source to allow one tier to call another, for example "allow port 5432 from the application security group" on a database.
- With network ACLs, allow the ephemeral port range `1024-65535` for return traffic.
- Only a network ACL can block a specific IP address.

### VPC endpoints

| Item                                      | Gateway endpoint                                           | Interface endpoint                                                    |
| ----------------------------------------- | ---------------------------------------------------------- | --------------------------------------------------------------------- |
| Services                                  | Amazon S3 and DynamoDB only                                | Most AWS services, including S3 and DynamoDB                          |
| Implementation                            | A route in the subnet route table to a service prefix list | A network interface with a private IP in each chosen subnet           |
| Uses AWS PrivateLink                      | No                                                         | Yes                                                                   |
| Cost                                      | Free                                                       | Per hour per Availability Zone, plus per GB                           |
| Access control                            | Endpoint policy                                            | Endpoint policy and security groups                                   |
| Reachable from on-premises or peered VPCs | No                                                         | Yes                                                                   |
| DNS                                       | The public service name, unchanged                         | Private DNS for the public service name, or an endpoint-specific name |

- Interface endpoint service names look like `com.amazonaws.{region}.{service}`, for example `com.amazonaws.us-east-1.secretsmanager`.
- With private DNS enabled, SDK calls to the normal service endpoint resolve to the endpoint's private IP addresses. No code change is needed. The VPC needs DNS hostnames and DNS resolution turned on.
- The endpoint security group must allow inbound HTTPS (port 443) from the clients.
- A gateway endpoint works only for the Region it is in.

```bash
aws ec2 create-vpc-endpoint \
  --vpc-endpoint-type Interface \
  --vpc-id vpc-0abc1234 \
  --service-name com.amazonaws.us-east-1.bedrock-runtime \
  --subnet-ids subnet-0aaa1111 subnet-0bbb2222 \
  --security-group-ids sg-0ccc3333 \
  --private-dns-enabled
```

### Endpoint policies

- An endpoint policy is a resource-based policy on the endpoint. It limits which principals, actions, and resources can be used through the endpoint.
- It does not grant permissions. The caller still needs IAM permissions, and resource policies still apply.
- The default policy allows full access.
- A resource policy can require the endpoint with the condition key `aws:SourceVpce` (or `aws:SourceVpc`). `aws:SourceIp` does not work for requests that arrive through a VPC endpoint.

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "DenyUnlessFromEndpoint",
      "Effect": "Deny",
      "Principal": "*",
      "Action": "s3:*",
      "Resource": ["arn:aws:s3:::amzn-s3-demo-bucket", "arn:aws:s3:::amzn-s3-demo-bucket/*"],
      "Condition": {
        "StringNotEquals": { "aws:SourceVpce": "vpce-0abc1234def567890" }
      }
    }
  ]
}
```

### Lambda in a VPC

- By default a Lambda function runs in a Lambda-managed network with internet access and no access to your private resources.
- To reach an RDS database, an ElastiCache cluster, or an internal service, give the function a VPC configuration: subnet IDs and security group IDs. Lambda creates Hyperplane elastic network interfaces in those subnets.
- The execution role needs the managed policy `AWSLambdaVPCAccessExecutionRole` (it includes `ec2:CreateNetworkInterface`, `ec2:DescribeNetworkInterfaces`, and `ec2:DeleteNetworkInterface`).
- A VPC-connected function loses internet access. It has no public IP address, even in a public subnet.
- For internet access, put the function in private subnets that route `0.0.0.0/0` to a NAT gateway (a zonal NAT gateway sits in a public subnet).
- For AWS services, use VPC endpoints: gateway endpoints for S3 and DynamoDB, interface endpoints for the rest (Secrets Manager, SQS, SNS, KMS, Bedrock, and others). A NAT gateway also works but sends the traffic through a public endpoint.
- Allow the function's security group as the source in the database security group.
- Choose subnets in several Availability Zones.

```yaml
OrdersFunction:
  Type: AWS::Serverless::Function
  Properties:
    Handler: app.handler
    Runtime: python3.13
    Policies:
      - AWSLambdaVPCAccessExecutionRole
    VpcConfig:
      SubnetIds: [subnet-0aaa1111, subnet-0bbb2222]
      SecurityGroupIds: [sg-0ccc3333]
```

See [Lambda](../compute/lambda.md) and [RDS and Aurora](../database/rds-aurora.md).

### Private connectivity to AI services

DVA-C03 Skill 2.3.2 names VPC endpoints as a data privacy control for AI services.

- Amazon Bedrock supports interface endpoints. Service names: `com.amazonaws.{region}.bedrock` (control plane), `bedrock-runtime` (model invocation), `bedrock-mantle` (Mantle API), `bedrock-agent` (agents build time), `bedrock-agent-runtime` (agents and knowledge bases at runtime).
- An application that calls `InvokeModel` or `Converse` needs the `bedrock-runtime` endpoint.
- With private DNS, the SDK keeps using `bedrock-runtime.{region}.amazonaws.com`. Without it, pass the endpoint URL (`--endpoint-url` in the CLI, `endpoint_url` in boto3).
- Attach an endpoint policy to limit the actions or models that can be used through the endpoint.
- Amazon Bedrock AgentCore has its own endpoints: `com.amazonaws.{region}.bedrock-agentcore` (data plane), `bedrock-agentcore-control` (control plane), and `bedrock-agentcore.gateway` (AgentCore Gateway).
- The endpoint keeps prompts and responses off the public internet. It is one control among several. See [Bedrock](../ai/bedrock.md) and [AI security](../ai/ai-security.md) for encryption, logging, and data use.

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Principal": "*",
      "Action": ["bedrock:InvokeModel", "bedrock:InvokeModelWithResponseStream"],
      "Resource": "*"
    }
  ]
}
```

### PrivateLink endpoint services

- A provider puts a service behind a Network Load Balancer and creates an endpoint service. Consumers in other VPCs or accounts create interface endpoints to it.
- Only the consumer can start connections. The VPCs are not joined, so overlapping CIDR blocks are not a problem.
- Private API Gateway REST APIs are reached the same way, through an interface endpoint for `execute-api` (see [API Gateway](api-gateway.md)).

### VPC flow logs

- A flow log records metadata about IP traffic for a VPC, a subnet, or one network interface. It does not capture packet contents.
- Destinations: CloudWatch Logs, Amazon S3, or Amazon Data Firehose.
- Each record has the source and destination address and port, the protocol, packet and byte counts, and the action `ACCEPT` or `REJECT`.
- Records are aggregated over 10 minutes by default, or 1 minute.
- Flow logs do not affect network throughput or latency.

```text
2 123456789012 eni-0a1b2c3d 10.0.1.25 10.0.2.40 49152 5432 6 10 840 1700000000 1700000060 REJECT OK
```

### VPC peering

- A peering connection routes traffic between two VPCs with private IP addresses. It works across accounts and Regions.
- The CIDR blocks must not overlap. Both sides need routes, and security groups must allow the traffic.
- Peering is not transitive. If A peers with B and B peers with C, A cannot reach C through B.
- For many VPCs, a transit gateway is the hub-and-spoke alternative. Design of these networks is outside the developer exam.

## Integrations and patterns

- **Three-tier application.** Load balancer in public subnets, application in private subnets, database in private subnets, each tier allowing only the security group of the tier in front (see [ELB and Auto Scaling](elb-auto-scaling.md)).
- **Serverless with a relational database.** Lambda in private subnets, RDS Proxy for connection pooling, interface endpoint for Secrets Manager.
- **Private data path.** Gateway endpoints for [S3](../storage/s3.md) and [DynamoDB](../database/dynamodb.md), with bucket policies that require `aws:SourceVpce`.
- **Containers.** [ECS and Fargate](../containers/ecs-fargate.md) tasks in private subnets need a NAT gateway, or interface endpoints for ECR (`ecr.api` and `ecr.dkr`), CloudWatch Logs, and Secrets Manager plus the S3 gateway endpoint (ECR stores image layers in S3), to pull images and start.

## Security

- Use security groups as the main control and network ACLs for explicit denies.
- Combine three policy layers for private access to a service: the caller's IAM policy, the endpoint policy, and the resource policy with `aws:SourceVpce` or `aws:SourceVpc`.
- IAM condition keys `lambda:VpcIds`, `lambda:SubnetIds`, and `lambda:SecurityGroupIds` can force functions to be created with approved VPC settings.
- Interface endpoints use TLS to the service. They add network isolation, not a new encryption layer.
- VPC endpoints do not replace IAM. A principal without permission is still denied.

## Monitoring and troubleshooting

- **Connection timeout.** A network block: no route, a security group without an allow rule, or a network ACL deny. A "connection refused" error means the network path works and nothing is listening on the port.
- **Lambda in a VPC times out calling an AWS API or an external URL.** No NAT gateway and no VPC endpoint. This is the most common cause.
- **Lambda fails to attach to the VPC.** The execution role lacks the network interface permissions.
- **Flow log shows `REJECT` inbound.** A security group or network ACL blocks the request.
- **Flow log shows inbound `ACCEPT` and outbound `REJECT` for the reply.** A network ACL, because security groups are stateful.
- **SDK calls still go to the public endpoint after you create an interface endpoint.** Private DNS is off, or the VPC has DNS resolution or DNS hostnames turned off.
- Query flow logs with CloudWatch Logs Insights or [Athena](../analytics/athena.md). API calls that change the network are in [CloudTrail](../observability/cloudtrail.md), not in flow logs.

## DVA-C03 notes

- Amazon VPC is in scope for both exams. AWS PrivateLink is a new entry in the DVA-C03 in-scope service list. It was not listed for DVA-C02.
- DVA-C03 adds Task 2.3 on AI security. Skill 2.3.2 names VPC endpoints for private connectivity to AI services, which makes interface endpoints for Amazon Bedrock and Amazon Bedrock AgentCore testable.
- Skill 1.2.1, "Grant Lambda functions access to private resources in VPCs", carries over from DVA-C02.

## Facts and numbers

| Item                                  | Value                           | Notes                   |
| ------------------------------------- | ------------------------------- | ----------------------- |
| VPCs per Region                       | 5                               | Adjustable              |
| Subnets per VPC                       | 200                             | Adjustable              |
| Subnet size (IPv4)                    | `/16` to `/28`                  | Hard limit              |
| Reserved addresses per subnet         | 5                               | First four and the last |
| Internet gateways per VPC             | 1                               | Hard limit              |
| Rules per security group              | 60 inbound and 60 outbound      | Adjustable              |
| Security groups per network interface | 5                               | Adjustable up to 16     |
| Rules per network ACL                 | 20 per direction                | Adjustable up to 40     |
| NAT gateways per Availability Zone    | 5                               | Adjustable              |
| Gateway endpoints per Region          | 20                              | Adjustable              |
| Interface endpoints per VPC           | 50                              | Adjustable              |
| Endpoint policy size                  | 20,480 characters               | Hard limit              |
| Flow log aggregation interval         | 10 minutes default, or 1 minute | Per flow log            |

## Exam traps and tips

- **A Lambda function in a VPC must call a third-party API.** Private subnets with a route to a NAT gateway. Moving the function to a public subnet does not work.
- **A Lambda function in a VPC must read DynamoDB or S3 with no internet path and no extra cost.** Gateway endpoint.
- **A Lambda function in a VPC must call Secrets Manager, SQS, or KMS privately.** Interface endpoint with private DNS.
- **Calls to Amazon Bedrock must not cross the public internet.** Interface endpoint for `bedrock-runtime`, with an endpoint policy. A NAT gateway still uses the public endpoint.
- **Block one malicious IP address.** Network ACL deny rule. Security groups cannot deny.
- **Requests reach the instance but replies never arrive.** A network ACL without an outbound rule for ephemeral ports.
- **An S3 bucket must accept requests only from one VPC.** Bucket policy with `aws:SourceVpce` or `aws:SourceVpc`. `aws:SourceIp` with private addresses does not work.
- **Expose a service to another account whose VPC has an overlapping CIDR.** PrivateLink endpoint service. Peering needs non-overlapping CIDRs.
- **Find out why traffic to an instance is dropped.** VPC flow logs. CloudTrail records API calls, not packets.

## Compared with

| Item              | VPC peering                      | AWS PrivateLink                                       |
| ----------------- | -------------------------------- | ----------------------------------------------------- |
| Connects          | Two whole VPCs                   | One service or endpoint                               |
| Direction         | Both sides can start connections | Consumer to provider only                             |
| Overlapping CIDRs | Not allowed                      | Allowed                                               |
| Access control    | Route tables and security groups | Endpoint policy, security groups, provider acceptance |
| Cost              | Data transfer only               | Hourly per endpoint plus per GB                       |

## References

- [Subnet CIDR blocks and reserved addresses](https://docs.aws.amazon.com/vpc/latest/userguide/subnet-sizing.html)
- [NAT gateways](https://docs.aws.amazon.com/vpc/latest/userguide/vpc-nat-gateway.html)
- [NAT gateway basics](https://docs.aws.amazon.com/vpc/latest/userguide/nat-gateway-basics.html)
- [Regional NAT gateways for automatic multi-AZ expansion](https://docs.aws.amazon.com/vpc/latest/userguide/nat-gateways-regional.html)
- [Compare security groups and network ACLs](https://docs.aws.amazon.com/vpc/latest/userguide/infrastructure-security.html)
- [Amazon VPC quotas](https://docs.aws.amazon.com/vpc/latest/userguide/amazon-vpc-limits.html)
- [Logging IP traffic using VPC Flow Logs](https://docs.aws.amazon.com/vpc/latest/userguide/flow-logs.html)
- [Flow log records](https://docs.aws.amazon.com/vpc/latest/userguide/flow-log-records.html)
- [AWS PrivateLink concepts](https://docs.aws.amazon.com/vpc/latest/privatelink/concepts.html)
- [Gateway endpoints](https://docs.aws.amazon.com/vpc/latest/privatelink/gateway-endpoints.html)
- [Access AWS services through AWS PrivateLink](https://docs.aws.amazon.com/vpc/latest/privatelink/privatelink-access-aws-services.html)
- [Control access to VPC endpoints using endpoint policies](https://docs.aws.amazon.com/vpc/latest/privatelink/vpc-endpoints-access.html)
- [AWS PrivateLink quotas](https://docs.aws.amazon.com/vpc/latest/privatelink/vpc-limits-endpoints.html)
- [Gateway endpoints for Amazon S3](https://docs.aws.amazon.com/vpc/latest/privatelink/vpc-endpoints-s3.html)
- [VPC peering basics](https://docs.aws.amazon.com/vpc/latest/peering/vpc-peering-basics.html)
- [Giving Lambda functions access to resources in an Amazon VPC](https://docs.aws.amazon.com/lambda/latest/dg/configuration-vpc.html)
- [Enable internet access for VPC-connected Lambda functions](https://docs.aws.amazon.com/lambda/latest/dg/configuration-vpc-internet.html)
- [Use interface VPC endpoints with Amazon Bedrock](https://docs.aws.amazon.com/bedrock/latest/userguide/vpc-interface-endpoints.html)
- [Use interface VPC endpoints with Amazon Bedrock AgentCore](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/vpc-interface-endpoints.html)
