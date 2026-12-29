# Exam strategy

How to answer, how to use the time, how to book, and how to plan the study for the AWS Certified Developer - Associate (DVA-C03) exam.

The exam facts and the policies were checked on 2026-11-25 and again on 2026-12-09. They come from pages of AWS and Pearson VUE, linked in each section. Both change their policies without notice: the linked pages are the authority. The advice on technique is a heuristic of this kit, not a statement of AWS.

## Exam facts that drive the strategy

- 65 questions in 130 minutes. 50 are scored and 15 are unscored. The unscored ones are not marked.
- Two question types. Multiple choice has one correct answer and three distractors. Multiple response has two or more correct answers out of five or more options.
- A multiple-response question gives credit only when all correct options are selected. There is no partial credit.
- Unanswered questions count as wrong. There is no penalty for guessing.
- The result is a scaled score from 100 to 1000. 720 passes. Scoring is compensatory: only the total counts, not each domain.
- Domain weights for scored content: Development with AWS Services 30%, Security 26%, Testing and Deployment 22%, Troubleshooting and Optimization 22%.

Source: [DVA-C03 exam guide](https://docs.aws.amazon.com/aws-certification/latest/developer-associate-03/developer-associate-03.html).

## How AWS questions are built

Most questions have four parts. Reading them in a fixed order saves time.

1. **Scenario.** One to four sentences about a system: the services in use, the current behavior, and sometimes numbers (request rate, item size, timeout).
2. **Requirement.** What must change or what is broken. For example, "the function times out when it calls the database" or "users must upload files directly to the bucket".
3. **Constraint keyword.** One phrase that ranks the technically valid options. For example, "with the least operational overhead". This phrase usually decides the answer.
4. **Options.** One best answer and distractors. Distractors are rarely absurd. They fall into a few types:
   - A real solution that works but violates the constraint (more servers to manage, more cost, more code).
   - A real service used for the wrong job (SNS where ordering is required, Scan where Query fits).
   - A real feature with one wrong detail (wrong API name, wrong policy element, wrong default).
   - A solution to a different problem than the one asked (fixes latency when the issue is throttling).
   - A feature that does not exist or a setting on the wrong service.

Heuristic reading order: read the last sentence first to find the requirement and the constraint. Then read the scenario and underline, in your head, the facts that an option could conflict with. Then read the options.

## Constraint keywords

These pairings are heuristics, not rules published by AWS. Use them to rank options, then confirm against the scenario facts.

| Keyword in the question                          | Usually points to                                                     | Usually rules out                                         |
| ------------------------------------------------ | --------------------------------------------------------------------- | --------------------------------------------------------- |
| Least operational overhead                       | Managed or serverless feature, built-in integration                   | Self-managed EC2, custom scripts, cron jobs               |
| Most cost-effective                              | Pay-per-use, right-sized capacity, lifecycle rules, caching           | Over-provisioned or always-on capacity                    |
| Least privilege                                  | Scoped actions and resource ARNs, IAM roles, conditions               | Wildcards, long-lived access keys, managed admin policies |
| Without managing servers                         | Lambda, Fargate, DynamoDB, API Gateway, Step Functions                | EC2, self-run clusters                                    |
| Near real time                                   | Kinesis Data Streams, DynamoDB Streams, Amazon Data Firehose          | Scheduled batch jobs, polling on long intervals           |
| Real time, ordered, replayable                   | Kinesis Data Streams with shards and partition keys                   | SQS standard queues, SNS                                  |
| Decouple                                         | SQS, SNS, EventBridge between components                              | Direct synchronous calls between services                 |
| Minimal code changes                             | Configuration change, environment variable, layer, managed feature    | Rewrites, new SDK integrations, new architecture          |
| Most secure                                      | Encryption with KMS, roles with temporary credentials, private access | Public access, credentials in code or environment files   |
| Highly available, fault tolerant                 | Multi-AZ, retries with backoff, dead-letter queues                    | Single instance, single AZ                                |
| Fastest, lowest latency                          | Cache (DAX, ElastiCache, CloudFront), provisioned concurrency         | Scaling up the database only                              |
| Temporary, time-limited access                   | Presigned URLs, STS credentials, CloudFront signed URLs               | Public buckets, IAM users per customer                    |
| Rotate automatically                             | Secrets Manager                                                       | Parameter Store alone, hardcoded values                   |
| Gradually shift traffic, roll back automatically | CodeDeploy canary or linear, Lambda alias weights, alarms             | All-at-once deployment                                    |
| Exactly once, in order                           | SQS FIFO with deduplication and message group ID                      | SQS standard                                              |
| Private connectivity, no internet                | VPC endpoints through AWS PrivateLink                                 | NAT gateway, public endpoints                             |
| Block harmful or sensitive model output          | Amazon Bedrock Guardrails                                             | Application-side string filters only                      |

## Elimination technique

Aim to remove two options fast, then decide between the last two with the constraint keyword.

1. Remove options that do not meet the stated requirement at all.
2. Remove options with a factual error: a feature the service does not have, a wrong API, a limit that is exceeded by a number in the scenario.
3. Compare the survivors against the constraint keyword. The one that adds the least of what the keyword penalizes wins.
4. If two options still look equal, look for the scenario fact you have not used yet. Question writers rarely include a number or an adjective without a reason.
5. If nothing separates them, pick the option that uses a native feature of a service already in the scenario. Answer, flag, and move on.

Two more checks help on this exam in particular:

- **Who is acting.** Developer exams ask what the developer changes: code, SDK call, configuration, IAM policy, template. An option that redesigns the network or the account structure is usually out of role. The exam guide lists designing architectures and networking as out of scope for the candidate.
- **Which layer fails.** For troubleshooting questions, name the failing layer first (permission, throttle, timeout, cold start, serialization, missing index) from the error code or symptom. Then pick the option that acts on that layer.

## Multiple-response questions

- All correct options must be selected to get credit. One wrong pick loses the whole question.
- The stem tells you how many to choose, for example "Select TWO". This comes from the sample questions of AWS. The policy pages do not describe it.
- Treat each option as a true or false statement against the scenario. Do not look for a pair that "goes together" first.
- The correct options are often independent parts of one solution, for example one permission change plus one configuration change. Two options that do the same job in different ways are rarely both correct.
- If you are sure of one and unsure of the rest, still select the full required number. A blank or partial selection scores the same as a wrong one.
- They take longer than a multiple-choice question. AWS does not publish how many of them an exam has.

## Time budget

130 minutes for 65 questions is 2 minutes per question. With the 30-minute extension it is 160 minutes, or about 2 minutes 28 seconds per question.

A workable plan, with and without the extension (the split is a suggestion, not an AWS rule):

| Phase                                | Standard, 130 min | With ESL +30, 160 min |
| ------------------------------------ | ----------------- | --------------------- |
| First pass, answer every question    | 95 min            | 115 min               |
| Review flagged questions             | 25 min            | 35 min                |
| Final check for unanswered questions | 10 min            | 10 min                |

- First-pass pace: about 90 seconds per question on average (105 seconds with the extension). Short questions take 30 to 45 seconds, which pays for the long ones.
- Checkpoints for the standard time: question 22 by minute 32, question 44 by minute 64, question 65 by minute 95. Check the clock only at those points.
- Hard cap: when a question passes 3 minutes, choose the best remaining option, flag it, and go on.
- The interface shows a timer and a question counter in the upper right and warns when 5 minutes remain. Source: [AWS during testing page](https://aws.amazon.com/certification/policies/during-testing/).
- The Comment button uses exam time. AWS recommends leaving comments for the end.

## Flag and review

- Every question has a Flag for Review button. After the last question a review screen lists all, incomplete, and flagged questions.
- Always select an answer before flagging. A flagged blank becomes a wrong answer if time runs out.
- Use two mental categories: "50/50" (two options left) and "no idea". Review the 50/50 questions first. They have the best return on time.
- Change an answer only for a reason you can state: a fact you misread, a constraint you missed, or a later question that reminded you of a detail. A vague feeling is not a reason.
- Later questions sometimes contain a fact that settles an earlier one. That is a legitimate reason to go back.

## The 15 unscored questions

- They look the same as scored ones and are spread through the exam. You cannot identify them.
- Answer every question as if it counts.
- When a question seems far outside the exam guide, or badly worded, it may be an unscored trial item. Spend normal time, pick the best option, and do not let it shake your pacing.
- Because of the unscored items and scaled scoring, you cannot convert a count of "questions I think I got right" into a score. 720 is not 72% of 65.

## Reading the score report

- AWS states that final results are posted to the AWS Certification Account within five business days, under Exam History, with a downloadable score report. Source: [AWS after testing page](https://aws.amazon.com/certification/policies/after-testing/).
- The report shows the scaled score and pass or fail. It can include a table that classifies performance per domain.
- The domain table is coarse. The exam guide says to "use caution when you interpret section-level feedback", because domains have different numbers of questions.
- On a fail, use the table to order your review by domain weight times weakness. A weak result in a 30% domain matters more than in a 22% domain.
- The exam guide says that scaled scoring helps to equate scores across exam forms of slightly different difficulty. Two forms can therefore need a different number of right answers to reach 720.

## Logistics

### Price and the 50% voucher

- The exam costs 150 USD. In some countries AWS bills in the local currency, and taxes may apply. Source: [AWS before testing page](https://aws.amazon.com/certification/policies/before-testing/).
- Holding any active AWS Certification gives a 50% discount voucher for the next exam. Sign in to the AWS Certification Account to get the voucher, and apply it when you pay. Sources: [exam page FAQ](https://aws.amazon.com/certification/certified-developer-associate/), [benefits page](https://aws.amazon.com/certification/benefits/).
- A 50% voucher takes 50% off the price at the time of purchase. Voucher expiration dates cannot be extended, so check the date before choosing an exam day.

### Scheduling

1. Sign in at [aws.training/certification](https://www.aws.training/certification) with an AWS Builder ID. The AWS Certification Account is separate from an AWS account.
2. Choose "Go to your Account", then "Schedule New Exam".
3. Pick the Developer - Associate exam and choose "Schedule with Pearson VUE".
4. On the Pearson VUE site choose test center or online, then date and time, then pay.
5. Read the confirmation email. It contains the check-in rules for your delivery mode.

Since 2026-12-01 the only version delivered is DVA-C03. Languages offered: English, Japanese, Korean, Portuguese (Brazil), Simplified Chinese, and Spanish (Latin America).

Request the ESL extension before step 2. See below.

### Extra 30 minutes for non-native English speakers

AWS grants a 30-minute extension, named "ESL +30", to non-native English speakers who take an exam in English. It must be requested before registering for the exam. It is requested once and then applies to all future registrations.

1. Sign in at aws.training/certification.
2. Choose "Go to your Account".
3. Choose "Request Exam Accommodations", then "Request Accommodation".
4. In the "Accommodation Type" list choose "ESL +30 MINUTES".
5. Choose "Create".

Then schedule the exam and confirm that the appointment length shows the extra time. If the exam is already booked, cancel and rebook after the accommodation is in place, at least 24 hours before the appointment. That last step is a common recommendation, not an AWS statement. Source for the procedure: [AWS before testing page](https://aws.amazon.com/certification/policies/before-testing/).

### Online proctoring requirements

Source: [Pearson VUE OnVUE page for AWS](https://www.pearsonvue.com/us/en/aws/onvue.html) and the AWS during testing page.

- **Computer.** Windows 10 or macOS 14 or later. Working webcam, microphone, and speaker. No headphones or headsets. One display only. No virtual machines.
- **Network.** At least 6 Mbps download and 2 Mbps upload. No VPN, no corporate network, no public or shared network. A work laptop that needs the company VPN does not qualify.
- **System test.** Run the OnVUE system test on the same device and network before exam day. If the computer fails the test on the day, the fee is lost.
- **Room.** Alone, quiet, door closed. Not a public space or an office shared with others.
- **Desk.** Empty except for the computer and a drink in an unmarked container. No phone, watch, notes, paper, or pens within reach.
- **Notes.** A digital whiteboard inside the exam software is allowed. Physical paper or whiteboards are not.
- **Check-in.** Starts 30 minutes before the appointment: equipment check, photos of you and your ID, and a room scan. More than 15 minutes late means the exam cannot start and the fee is lost.
- **Breaks.** None. You may not leave the camera view for any reason, including the restroom.
- **Behavior.** No reading aloud, no talking, no one else in the room. The session is recorded.
- **Proctor language.** English proctoring is available 24 hours a day, 7 days a week.

At a test center the rules differ: arrive 15 to 30 minutes early, belongings go in a locker, and unscheduled breaks are allowed while the clock keeps running.

### ID rules

Source: [AWS during testing page](https://aws.amazon.com/certification/policies/during-testing/).

- The first and last name on the ID must be identical to the name in the AWS Certification Account. Only Roman characters are supported in the account. Middle names are not required to match.
- **Online exam:** one primary ID.
- **Test center:** two primary IDs, or one primary and one secondary.
- **Primary ID:** original, unexpired, government issued, with name in Roman characters, a recent photo, and a signature. A passport or a driver's license qualifies.
- **Secondary ID:** any ID with your name and either a signature or a recent photo.
- **Not accepted:** expired or damaged IDs, photocopies, digital IDs, and paper IDs in most countries.
- **EU exception:** candidates testing in the EU can use an EU identity card.
- If you do not have a primary ID from the country where you test, bring a passport.
- Fix a name mismatch in the account at least two business days before the exam.

### Rescheduling and cancellation

Source: [AWS before testing page](https://aws.amazon.com/certification/policies/before-testing/).

- Reschedule or cancel up to 24 hours before the appointment, through "Manage Pearson VUE Exams" in the AWS Certification Account.
- Each appointment can be rescheduled twice. A third change means cancel and book again.
- Cancelling more than 24 hours before gives a refund of the fee paid.
- Inside the last 24 hours no change is possible. A late cancellation or a no-show loses the fee.
- For illness or an emergency, Pearson VUE can waive the fee with documentation.

### Retake policy

Source: [AWS after testing page](https://aws.amazon.com/certification/policies/after-testing/).

- After a fail, wait 14 calendar days before the next attempt.
- There is no limit on attempts. Each attempt costs the full fee.
- After a pass, the same exam cannot be retaken for two years, unless a new exam version with a new code replaces it.
- The certification is valid for three years.

### On the day

- You get 5 minutes to accept the Candidate Code of Conduct on screen. Not accepting ends the exam without a refund.
- A survey section with its own 5-minute limit follows the exam section.
- The agreement forbids any use of AI tools, language models, or automated tools during the exam. Source: [AWS Certification Program Agreement](https://aws.amazon.com/certification/certification-agreement/).
- Try the free [AWS Exam Demo](https://www.pearsonvue.com/us/en/aws.html) in the days before, so the interface is familiar.

## Study plan with this kit

The plan has no dates. The phases are ordered by what depends on what, and the durations are estimates for part-time study.

### Phase 1: theory in outline order (estimate: 6 to 10 weeks)

- Follow the study path "Outline order" of the application. It lists the theory files in the order of [the outline](../exam/outline.md).
- Read one theory file, then start its topic recap: a short mix of the cards and the questions of that topic.
- Open the AWS page behind a fact that is new to you. Every theory file lists the pages it was checked against.
- Spend the most time on the files with a high priority. They cover messaging, monitoring, Lambda, DynamoDB, API Gateway, CI/CD, SAM, Cognito, STS, and KMS, which carry the largest share of the skill list.
- Do "Study now" every day. It brings back the cards and the questions that are due.
- If you know DVA-C02, read [Changes from DVA-C02](../exam/changes-from-dva-c02.md) first, and start with the topics it marks as new.

### Phase 2: hands-on practice (in parallel with phase 1)

- Practice in your own AWS account, inside the Free Tier, with a budget alarm.
- Prefer the CLI and the SDK over the console. The exam asks about API names, CLI flags, and template syntax.
- Build one small project that touches the core: API Gateway, Lambda, DynamoDB, SQS or EventBridge, and Cognito, deployed with SAM or CDK through CodePipeline, with X-Ray and structured logs. Break it on purpose (remove a permission, lower a timeout, throttle a table) and read the error.
- Add one container deployment: build an image, push it to ECR, run it on ECS with Fargate, and do a rolling update. DVA-C03 added the container skills 3.1.2 and 3.3.2.
- Workshops that fit are listed in [resources](resources.md#hands-on-practice).

### Phase 3: practice per domain (estimate: 2 to 3 weeks)

- Take the free Official Practice Question Set of AWS (20 questions) to get used to the style.
- Go through the four free Domain Review courses for DVA-C03 on AWS Skill Builder.
- In the application, practice the questions of one task at a time, until its tile on the home page reaches the level "Strong". Use the exercises for the sequences, the settings, and the services that are easy to confuse.
- For each domain, read the skills of the outline one by one and say out loud how you would do each on AWS. Put every skill you cannot explain on a list.
- Review in the order 1, 2, 3, 4, then mix (see interleaving below).

### Phase 4: the AI content of DVA-C03 (estimate: 1 to 2 weeks)

- Scope: Amazon Bedrock, Amazon Bedrock AgentCore, Kiro, Amazon Quick, and task 2.3. Use the theory files of the category "Machine learning and AI" and the official documents listed in [resources](resources.md#documentation-for-the-dva-c03-ai-content).
- Depth: the exam guide puts selecting foundation models, prompt engineering, RAG design, and designing AI safety frameworks out of scope. What stays in scope is use and integration: call a managed AI service from code, control access with IAM, keep traffic private with VPC endpoints, apply guardrail filters, secure the tool use and the sessions of an agent, keep sensitive data out of logs, and use AI tools in the development loop.
- Hands-on: call a model with the SDK, attach a guardrail and watch it block a prompt, turn on model invocation logging, and call Amazon Bedrock through an interface endpoint. Then use Kiro on a small task from a spec to code, and have it generate tests.

### Phase 5: exam simulations and booking (estimate: 2 to 3 weeks)

- Use the exam simulation of the application: 65 questions in 130 minutes, split over the domains by their weights, with no feedback until the end.
- The questions of this kit were written from the exam guide and the AWS documentation, not from the exam. A score here shows what you know. It is not a forecast of your exam score.
- Take a simulation without pauses. Afterwards, review every question, also the ones you answered correctly. For each option, be able to say why it is right or wrong.
- This kit has 308 questions, so a simulation repeats questions after a few runs. A repeated question measures memory. Add the Official Practice Exam of AWS, and see [resources](resources.md#practice-exams) for practice exams of other providers.
- Target before booking (a suggestion): 80% or more in two simulations in a row, no domain under 70%, and a pass in the Official Practice Exam of AWS with a margin above 720.
- Book the exam one to two weeks ahead once you meet the target. Booking earlier is a low risk, because you can reschedule up to 24 hours before, twice.
- In the last week: the mistakes review, the cheatsheets, and your weak skills only. No new sources.

## Evidence-based study methods

Each method below is rated in the research review by Dunlosky and others (2013), [Improving Students' Learning With Effective Learning Techniques](https://doi.org/10.1177/1529100612453266). Practice testing and distributed practice received the highest rating. Interleaved practice received a moderate rating. Rereading and highlighting received a low rating.

### Active recall

- **What it is.** Retrieving an answer from memory instead of rereading it. Testing yourself improves later retention more than extra study time does ([Roediger and Karpicke, 2006](https://doi.org/10.1111/j.1467-9280.2006.01693.x)).
- **Applied here.** After you read a theory file, close it and write down what you remember. Turn each entry of "Exam traps and tips" into a question. Before a lab, write the CLI command or the policy from memory, then check it.
- **Good targets on this exam.** DynamoDB capacity arithmetic, the Lambda invocation types and their retry behavior, CodeDeploy hook order, API Gateway integration types, KMS API names, and the IAM policy evaluation order.

### Spaced repetition

- **What it is.** Reviewing an item several times with growing gaps, instead of once in one block ([Cepeda and others, 2006](https://doi.org/10.1037/0033-2909.132.3.354)).
- **Applied here.** Keep flashcards for facts that questions hinge on: limits, defaults, error codes, API names. Review daily in short sessions. Let the tool schedule the gaps. Write cards as questions with one answer.
- **Limit.** Flashcards hold facts, not judgment. Scenario skill comes from practice questions and labs.

### Interleaving

- **What it is.** Mixing topics within a session instead of finishing one topic before the next. It trains choosing between similar options ([Rohrer, 2012](https://doi.org/10.1007/s10648-012-9201-3)).
- **Applied here.** The real exam mixes all domains, and its hardest questions compare similar services. After the first pass through the theory, study in mixed sets: SQS against SNS against EventBridge against Kinesis, Secrets Manager against Parameter Store against AppConfig, Cognito user pools against identity pools, DAX against ElastiCache against CloudFront. Once you have seen each domain, practice with all skills mixed more often than with one skill at a time.
- **Expect it to feel worse.** Mixed practice lowers scores during practice and raises them later. Do not switch back because a mixed set felt hard.

### Error log

- **What it is.** A record of every missed or guessed practice question with the cause. It combines feedback on tests with self-explanation, which the same review rates as moderately effective.
- **Applied here.** One row per question: date, source, skill ID from the exam guide, what you chose, the correct answer, why your choice was wrong, the rule in one sentence, and the cause.
- **Cause categories.** Knowledge gap, misread constraint, confused two similar services, changed a correct answer, ran out of time. The category decides the fix: study, slower reading, a comparison table, or pacing.
- **Use it.** Turn each rule into a flashcard. Re-answer logged questions after one week without looking at the old answer. Before booking, the log should show no repeated cause in the last two sets.

### In the application

The application of this kit applies these methods. [The study model](../../docs/study-model.md) has the rules.

| Method            | Where                                                                                                                                                                                    |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Active recall     | Every card, question, recap, and exercise asks before it shows the answer                                                                                                                |
| Spaced repetition | Flashcards come back after 1, 3, 7, 16, 35, and 75 days, one step for each day you knew them. Questions come back after 3, 7, 16, 35, and 75 days, and the next day after a wrong answer |
| Interleaving      | "Study now" mixes the due cards and questions of every topic, and the exam simulation mixes all domains                                                                                  |
| Error log         | "Mistakes review" repeats every question whose last answer was wrong, and each question has a personal note                                                                              |

## What to expect from the AI questions

DVA-C03 is new, and AWS does not publish how many questions each skill gets. This section says what the official sources allow you to expect.

- **There was no beta.** The AWS announcement of 2026-09-01 lists a beta only for another exam. For DVA-C03 it lists the registration on 2026-10-27 and general availability on 2026-12-01. So no feedback from a beta exists.
- **What the official sources state.** The 11 AI skills are spread over all four domains, with the largest block in Security (task 2.3). The AI services in scope are Amazon Bedrock, Amazon Bedrock AgentCore, Amazon Quick, and Kiro. Amazon SageMaker AI, Amazon Rekognition, Amazon Polly, and Strands Agents are on the out-of-scope list.
- **Likely question shapes.** This is a reading of the skill wording, not a report from the exam. Which control keeps prompts private (VPC endpoint, no training on customer data). Which guardrail policy blocks a given kind of content (content filter, denied topic, sensitive information filter, prompt attack). How to limit what an agent tool can do (authorization, session isolation, human approval). How to keep PII out of invocation logs. Which feature of an AI tool fits a development task (generation from a spec, code review, test generation, error analysis).
- **Unscored items.** A new exam version needs to try out new questions, so some AI questions may sit among the 15 unscored ones. You cannot know this in advance, and it changes nothing about how to answer.

When you read a report of a candidate, trust it only if it names DVA-C03 and describes topics in general terms. A report that quotes real questions breaks the AWS agreement.
