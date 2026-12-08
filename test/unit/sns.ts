import { setTimeout } from "node:timers/promises";
import { test } from "tap";
import "../helpers/localtest.ts";
import { MiniSQSClient } from "@fgiova/mini-sqs-client";
import Fastify from "fastify";
import publisherPlugin, { PublisherMessage } from "../../src/index.ts";
import { type Ctx, withApp } from "../helpers/app.ts";
import {
	backends,
	region,
	topicArn,
	topicQueueArn,
} from "../helpers/backends.ts";
import { getSqsAttributes, sqsPurge } from "../helpers/sqsMessage.ts";

const attributes = {
	"test-attribute-number": 1,
	"test-attribute-string": "test",
	"test-attribute-array": ["test", "test2"],
};

const expectedAttributes = {
	"test-attribute-number": { DataType: "Number", StringValue: "1" },
	"test-attribute-string": { DataType: "String", StringValue: "test" },
	"test-attribute-array": {
		DataType: "String.Array",
		StringValue: JSON.stringify(["test", "test2"]),
	},
};

const receiveOne = async ({ reader, settle }: Ctx) => {
	await settle();
	const { Messages } = await reader.receiveMessage(topicQueueArn, {
		MessageAttributeNames: ["All"],
	});
	const message = Messages?.[0];
	if (message?.ReceiptHandle) {
		await reader.deleteMessage(topicQueueArn, message.ReceiptHandle);
	}
	return message;
};

for (const backend of backends) {
	test(`sns publisher (${backend.name})`, async (t) => {
		withApp(t, backend, topicQueueArn);

		await t.test("SNS publish message", async (t) => {
			const ctx = t.context as Ctx;
			await ctx.app.messageToSNS({ message: "test-sns" }, topicArn);
			const message = await receiveOne(ctx);
			t.equal(message?.Body, '{"message":"test-sns"}');
		});

		await t.test("SNS publish message as text", async (t) => {
			const ctx = t.context as Ctx;
			await ctx.app.messageToSNS(
				JSON.stringify({ message: "test-sns" }),
				topicArn,
			);
			const message = await receiveOne(ctx);
			t.equal(message?.Body, '{"message":"test-sns"}');
		});

		await t.test("SNS publish message w attributes", async (t) => {
			const ctx = t.context as Ctx;
			await ctx.app.messageToSNS(
				new PublisherMessage({ message: "test-sns" }, attributes),
				topicArn,
			);
			const message = await receiveOne(ctx);
			t.equal(message?.Body, '{"message":"test-sns"}');
			t.has(message?.MessageAttributes, expectedAttributes);
		});

		await t.test("SNS publish message w attributes wrong data", async (t) => {
			const { app } = t.context as Ctx;
			const publisherMessage = new PublisherMessage({ message: "test-sns" }, {
				...attributes,
				"test-attribute-wrong": { test: "test" },
				// biome-ignore lint/suspicious/noExplicitAny: it's a test
			} as any);
			await t.rejects(
				async () => app.messageToSNS(publisherMessage, topicArn),
				{
					message: "Invalid data type",
				},
			);
		});
	});
}

// ponytail: FakeSNSClient has no filter policies, so this one stays on LocalStack
test("SNS publish message w attributes and filters (localstack)", async (t) => {
	const endpoint = process.env.LOCALSTACK_ENDPOINT;
	const filteredQueueArn = `${topicQueueArn}-filtered`;
	const queueUrl = (arn: string) =>
		`${endpoint}/000000000000/${arn.split(":").pop()}`;
	const sqs = new MiniSQSClient(region, endpoint);
	const app = Fastify();
	t.teardown(async () => {
		await app.close();
		await sqsPurge(queueUrl(topicQueueArn));
		await sqsPurge(queueUrl(filteredQueueArn));
		await sqs.destroy();
	});
	await app.register(publisherPlugin, {
		sqs: { region, endpoint },
		sns: { region, endpoint },
	});
	await app.ready();

	await app.messageToSNS(
		new PublisherMessage({ message: "test-sns" }, attributes),
		topicArn,
	);
	await app.messageToSNS(
		new PublisherMessage({ message: "test-sns-2" }, { test: "test" }),
		topicArn,
	);
	await setTimeout(2000);

	const all = await getSqsAttributes(queueUrl(topicQueueArn), [
		"ApproximateNumberOfMessages",
	]);
	t.equal(all.Attributes?.ApproximateNumberOfMessages, "2");
	const filtered = await getSqsAttributes(queueUrl(filteredQueueArn), [
		"ApproximateNumberOfMessages",
	]);
	t.equal(filtered.Attributes?.ApproximateNumberOfMessages, "1");

	const { Messages } = await sqs.receiveMessage(filteredQueueArn, {
		MessageAttributeNames: ["All"],
	});
	t.equal(Messages?.[0]?.Body, '{"message":"test-sns-2"}');
	t.has(Messages?.[0]?.MessageAttributes?.test, {
		DataType: "String",
		StringValue: "test",
	});
});
