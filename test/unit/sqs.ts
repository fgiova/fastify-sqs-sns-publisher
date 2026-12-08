import { test } from "tap";
import "../helpers/localtest.ts";
import { PublisherMessage } from "../../src/index.ts";
import { type Ctx, withApp } from "../helpers/app.ts";
import { backends, queueArn } from "../helpers/backends.ts";

const attributes = {
	"test-attribute-number": 1,
	"test-attribute-string": "test",
};

const expectedAttributes = {
	"test-attribute-number": { DataType: "Number", StringValue: "1" },
	"test-attribute-string": { DataType: "String", StringValue: "test" },
};

for (const backend of backends) {
	test(`sqs publisher (${backend.name})`, async (t) => {
		withApp(t, backend, queueArn);

		const receiveOne = async (
			{ reader }: Ctx,
			options: Parameters<Ctx["reader"]["receiveMessage"]>[1] = {},
		) => {
			const { Messages } = await reader.receiveMessage(queueArn, {
				MessageAttributeNames: ["All"],
				WaitTimeSeconds: 10,
				...options,
			});
			const message = Messages?.[0];
			if (message?.ReceiptHandle) {
				await reader.deleteMessage(queueArn, message.ReceiptHandle);
			}
			return message;
		};

		await t.test("SQS publish message", async (t) => {
			const ctx = t.context as Ctx;
			await ctx.app.messageToSQS({ message: "test-sqs" }, queueArn);
			const message = await receiveOne(ctx);
			t.equal(message?.Body, '{"message":"test-sqs"}');
		});

		await t.test("SQS publish message as text", async (t) => {
			const ctx = t.context as Ctx;
			await ctx.app.messageToSQS(
				JSON.stringify({ message: "test-sqs" }),
				queueArn,
			);
			const message = await receiveOne(ctx);
			t.equal(message?.Body, '{"message":"test-sqs"}');
		});

		await t.test("SQS publish message w attributes", async (t) => {
			const ctx = t.context as Ctx;
			await ctx.app.messageToSQS(
				new PublisherMessage({ message: "test-sqs" }, attributes),
				queueArn,
			);
			const message = await receiveOne(ctx);
			t.equal(message?.Body, '{"message":"test-sqs"}');
			t.has(message?.MessageAttributes, expectedAttributes);
		});

		await t.test("SQS publish message w attributes wrong data", async (t) => {
			const { app } = t.context as Ctx;
			const publisherMessage = new PublisherMessage({ message: "test-sqs" }, {
				"test-attribute-array": [1, 2],
				// biome-ignore lint/suspicious/noExplicitAny: is a test
			} as any);
			await t.rejects(
				async () => app.messageToSQS(publisherMessage, queueArn),
				{
					message: "Invalid data type",
				},
			);
		});

		await t.test("SQS publish delayed message", async (t) => {
			const ctx = t.context as Ctx;
			await ctx.app.delayedMessageToSQS(
				{ message: "test-sqs", date: Date.now() },
				queueArn,
				1,
			);
			const body = JSON.parse((await receiveOne(ctx))?.Body ?? "{}");
			t.equal(body.message, "test-sqs");
			t.ok(Date.now() - body.date >= 1000);
		});

		await t.test("SQS publish delayed message as text", async (t) => {
			const ctx = t.context as Ctx;
			await ctx.app.delayedMessageToSQS(
				JSON.stringify({ message: "test-sqs", date: Date.now() }),
				queueArn,
				1,
			);
			const body = JSON.parse((await receiveOne(ctx))?.Body ?? "{}");
			t.equal(body.message, "test-sqs");
			t.ok(Date.now() - body.date >= 1000);
		});

		await t.test("SQS publish delayed message w attributes", async (t) => {
			const ctx = t.context as Ctx;
			await ctx.app.delayedMessageToSQS(
				new PublisherMessage(
					{ message: "test-sqs", date: Date.now() },
					attributes,
				),
				queueArn,
				1,
			);
			const message = await receiveOne(ctx);
			const body = JSON.parse(message?.Body ?? "{}");
			t.equal(body.message, "test-sqs");
			t.has(message?.MessageAttributes, expectedAttributes);
			t.ok(Date.now() - body.date >= 1000);
		});

		await t.test("SQS publish messages", async (t) => {
			const ctx = t.context as Ctx;
			const messages = Array.from({ length: 11 }, () => ({
				message: "test-sqs-batch",
			}));
			await ctx.app.messagesBatchToSQS(messages, queueArn);
			t.equal((await ctx.counts(queueArn)).visible, 11);
		});

		await t.test("SQS publish messages as text", async (t) => {
			const ctx = t.context as Ctx;
			const messages = Array.from({ length: 11 }, () =>
				JSON.stringify({ message: "test-sqs-batch" }),
			);
			await ctx.app.messagesBatchToSQS(messages, queueArn);
			t.equal((await ctx.counts(queueArn)).visible, 11);
		});

		await t.test("SQS publish messages w attributes", async (t) => {
			const ctx = t.context as Ctx;
			const messages = Array.from(
				{ length: 11 },
				() => new PublisherMessage({ message: "test-sqs-batch" }, attributes),
			);
			await ctx.app.messagesBatchToSQS(messages, queueArn);
			t.equal((await ctx.counts(queueArn)).visible, 11);
			const message = await receiveOne(ctx);
			t.equal(JSON.parse(message?.Body ?? "{}").message, "test-sqs-batch");
			t.has(message?.MessageAttributes, expectedAttributes);
		});

		await t.test("SQS publish messages delayed", async (t) => {
			const ctx = t.context as Ctx;
			const messages = Array.from({ length: 11 }, () =>
				JSON.stringify({ message: "test-sqs-batch", date: Date.now() }),
			);
			await ctx.app.delayedBatchToSQS(messages, queueArn, 1);
			t.equal((await ctx.counts(queueArn)).delayed, 11);
			const body = JSON.parse((await receiveOne(ctx))?.Body ?? "{}");
			t.equal(body.message, "test-sqs-batch");
			t.ok(Date.now() - body.date >= 1000);
		});

		await t.test("SQS publish delayed messages w attributes", async (t) => {
			const ctx = t.context as Ctx;
			const messages = Array.from(
				{ length: 11 },
				() =>
					new PublisherMessage(
						{ message: "test-sqs-batch", date: Date.now() },
						attributes,
					),
			);
			await ctx.app.delayedBatchToSQS(messages, queueArn, 1);
			t.equal((await ctx.counts(queueArn)).delayed, 11);
			const message = await receiveOne(ctx);
			const body = JSON.parse(message?.Body ?? "{}");
			t.equal(body.message, "test-sqs-batch");
			t.has(message?.MessageAttributes, expectedAttributes);
			t.ok(Date.now() - body.date >= 1000);
		});
	});
}
