# fastify SQS/SNS publisher plugin

[![NPM version](https://img.shields.io/npm/v/@fgiova/fastify-sqs-sns-publisher.svg?style=flat)](https://www.npmjs.com/package/@fgiova/fastify-sqs-sns-publisher)
![CI workflow](https://github.com/fgiova/fastify-sqs-sns-publisher/actions/workflows/node.js.yml/badge.svg)
[![TypeScript](https://img.shields.io/badge/%3C%2F%3E-TypeScript-%230074c1.svg)](http://www.typescriptlang.org/)
[![Linted with Biome](https://img.shields.io/badge/Linted_with-Biome-60a5fa?style=flat&logo=biome)](https://biomejs.dev)
[![Maintainability](https://qlty.sh/gh/fgiova/projects/fastify-sqs-sns-publisher/maintainability.svg)](https://qlty.sh/gh/fgiova/projects/fastify-sqs-sns-publisher)
[![Code Coverage](https://qlty.sh/gh/fgiova/projects/fastify-sqs-sns-publisher/coverage.svg)](https://qlty.sh/gh/fgiova/projects/fastify-sqs-sns-publisher)

## Description
This plugin for fastify 5.x (for fastify 4.x use ver 2.x) allows you to publish messages to AWS SQS queues and SNS topics, using a simple interface.

**Warning**<br>
To use this plugin, you must have correctly configured your [AWS credentials](https://docs.aws.amazon.com/sdk-for-javascript/v3/developer-guide/setting-credentials-node.html).
This plugin uses [@fgiova/mini-sqs-client](https://www.npmjs.com/package/@fgiova/mini-sqs-client) and [@fgiova/mini-sns-client](https://www.npmjs.com/package/@fgiova/mini-sns-client) to interact with SQS and SNS services.

## Install
```bash
npm i @fgiova/fastify-sqs-sns-publisher
```

### Usage
```js
const fastify = require("fastify")()
const fastifySqsSnsPublisher = require("@fgiova/fastify-sqs-sns-publisher");
app.register(fastifySqsSnsPublisher, {
    sqs: {
        region: "eu-central-1",
    },
    sns: {
        region: "eu-central-1",
    },
});

// publish simple message to SQS
app.messageToSQS({message:"test-sqs"}, "arn:aws:sqs:eu-central-1:000000000000:test-queue");

// publish batch message to SQS (not limited to 10 messages)
app.messagesBatchToSQS([{message:"test-sqs-1"}, {message:"test-sqs-2"}], "arn:aws:sqs:eu-central-1:000000000000:test-queue");

// publish delayed message to SQS (delay in seconds)
app.delayedMessageToSQS({message:"test-sqs"}, "test-queue", 10);

// publish batch delayed message to SQS (delay in seconds and not limited to 10 messages)
app.delayedBatchToSQS([{message:"test-sqs-1"}, {message:"test-sqs-2"}], "arn:aws:sqs:eu-central-1:000000000000:test-queue", 10);

// publish simple message to SNS
app.messageToSNS({message:"test-sns"}, "arn:aws:sns:eu-central-1:000000000000:test-topic");

// publish batch message to SNS (not limited to 10 messages)
app.messagesBatchToSNS([{message:"test-sns-1"}, {message:"test-sns-2"}], "arn:aws:sns:eu-central-1:000000000000:test-topic");

```

You can also send messages with attributes using the message creation class PublisherMessage:

```js
const fastify = require("fastify")()
const fastifySqsSnsPublisher = require("@fgiova/fastify-sqs-sns-publisher");
const {PublisherMessage} = require("@fgiova/fastify-sqs-sns-publisher");
app.register(fastifySqsSnsPublisher, {
    sqs: {
        region: "eu-central-1",
    },
    sns: {
        region: "eu-central-1",
    },
});

// publish simple message to SQS
app.messageToSQS(new PublisherMessage({message:"test-sqs"}, {attr1: "value1"}), "arn:aws:sqs:eu-central-1:000000000000:test-queue");

// publish batch message to SQS (not limited to 10 messages)
app.messagesBatchToSQS([new PublisherMessage({message:"test-sqs-1"}, {attr1: "value1"}), new PublisherMessage({message:"test-sqs-2"}, {attr1: "value1"})], "arn:aws:sqs:eu-central-1:000000000000:test-queue");

// publish delayed message to SQS (delay in seconds)
app.messageToSQS(new PublisherMessage({message:"test-sqs"}, {attr1: "value1"}, 10),"arn:aws:sqs:eu-central-1:000000000000:test-queue");

// publish batch delayed message to SQS (delay in seconds and not limited to 10 messages)
app.messagesBatchToSQS([new PublisherMessage({message:"test-sqs-1"}, {attr1: "value1"}, 5), new PublisherMessage({message:"test-sqs-2"}, {attr1: "value1"}, 10)], "arn:aws:sqs:eu-central-1:000000000000:test-queue");

// publish simple message to SNS
app.messageToSNS(new PublisherMessage({message:"test-sns"}, {attr1: "value1"}), "arn:aws:sns:eu-central-1:000000000000:test-topic");

// publish batch message to SNS (not limited to 10 messages)
app.messagesBatchToSNS([new PublisherMessage({message:"test-sns-1"}, {attr1: "value1"}), new PublisherMessage({message:"test-sns-2"}, {attr1: "value1"})], "arn:aws:sns:eu-central-1:000000000000:test-topic");

```

The PublisherMessage support the following attributes:

| Attribute type | Message Type | 
|----------------|--------------|
| string         | SQS or SNS   |
| number         | SQS or SNS   |
| string[]       | SNS          |

### Options

| Option        | Type                   | Description                                                                                                                                                                                                                                       |
|---------------|------------------------|---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| sqs           | SQSClientLike \| object | Either an SQS client implementing `SQSClientLike` from [@fgiova/mini-sqs-client](https://www.npmjs.com/package/@fgiova/mini-sqs-client) (a `MiniSQSClient`, or a `FakeSQSClient` in tests: see [Testing](#testing)) or the SQS configuration below |
| sqs.region    | string                 | AWS Region (mandatory)                                                                                                                                                                                                                            |
| sqs.endpoint  | string                 | The SQS endpoint to use.                                                                                                                                                                                                                          |
| sns           | SNSClientLike \| object | Either an SNS client implementing `SNSClientLike` from [@fgiova/mini-sns-client](https://www.npmjs.com/package/@fgiova/mini-sns-client) (a `MiniSNSClient`, or a `FakeSNSClient` in tests) or the SNS configuration below                        |
| sns.region    | string                 | AWS Region (mandatory)                                                                                                                                                                                                                            |
| sns.endpoint  | string                 | The SNS endpoint to use.                                                                                                                                                                                                                          |
| undiciOptions | object                 | Undici Pool configuration options, for the clients the plugin builds                                                                                                                                                                             |
| signer        | object                 | [Signer](https://github.com/fgiova/aws-signature) instance configuration or Signer options, for the clients the plugin builds                                                                                                                    |

The plugin never destroys a client you pass in.

## Testing

Pass a `FakeSQSClient` from `@fgiova/mini-sqs-client/testing` and a `FakeSNSClient` from `@fgiova/mini-sns-client/testing` to test your code in memory, without AWS or LocalStack:

```typescript
import Fastify from "fastify";
import { FakeSNSClient } from "@fgiova/mini-sns-client/testing";
import { FakeSQSClient } from "@fgiova/mini-sqs-client/testing";
import fastifySqsSnsPublisher from "@fgiova/fastify-sqs-sns-publisher";

const queueArn = "arn:aws:sqs:eu-central-1:000000000000:MyQueue";
const topicArn = "arn:aws:sns:eu-central-1:000000000000:MyTopic";
const sqs = new FakeSQSClient();
const sns = new FakeSNSClient();
// optional: deliver what is published on the topic to a fake queue
sns.subscribe(topicArn, sqs, queueArn, { rawMessageDelivery: true });

const app = Fastify();
app.register(fastifySqsSnsPublisher, { sqs, sns });
await app.ready();

await app.messageToSQS({ hello: "world" }, queueArn);
sqs.assertSent(queueArn, (message) => message.MessageBody === '{"hello":"world"}');

await app.messageToSNS({ hello: "topic" }, topicArn);
sns.assertPublishedTimes(topicArn, 1);

await app.close();
await sqs.destroy(); // the plugin does not destroy clients you pass in
```

The fakes also expose `sent(arn)`, `messages(arn)`, `published(arn)`, `assertNothingSent`, `assertNothingPublished` and `failNext(method, error)` to simulate an AWS error on the next call. `FakeSNSClient` does not apply subscription filter policies. See the [mini-sqs-client](https://www.npmjs.com/package/@fgiova/mini-sqs-client) and [mini-sns-client](https://www.npmjs.com/package/@fgiova/mini-sns-client) docs for the full API.

The plugin's own test suite runs every publishing test against both the fakes and LocalStack (see `test/helpers/backends.ts`).

## License
Licensed under [MIT](./LICENSE).
