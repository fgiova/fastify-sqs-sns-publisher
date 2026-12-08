import { test } from "tap";
import "../helpers/localtest.ts";
import { FakeSNSClient } from "@fgiova/mini-sns-client/testing";
import { FakeSQSClient } from "@fgiova/mini-sqs-client/testing";
import Fastify, { type FastifyInstance } from "fastify";
import fp from "fastify-plugin";
import publisherPlugin from "../../src/index.ts";
import { queueArn } from "../helpers/backends.ts";

test("plugin definition", async (t) => {
	const app = Fastify();
	t.teardown(async () => {
		await app.close();
	});
	app.register(publisherPlugin, {
		sqs: {
			region: "eu-central-1",
			endpoint: process.env.LOCALSTACK_ENDPOINT,
		},
		sns: {
			region: "eu-central-1",
			endpoint: process.env.LOCALSTACK_ENDPOINT,
		},
	});
	app.register(
		fp(async (_app, _opts) => {}, {
			dependencies: ["fastify-sqs-sns-publisher"],
		}),
	);
	await t.resolves(app.ready() as unknown as Promise<FastifyInstance>);
});

test("injected clients are exposed and never destroyed", async (t) => {
	const sqs = new FakeSQSClient();
	const sns = new FakeSNSClient();
	t.teardown(() => sqs.destroy());
	const app = Fastify();
	await app.register(publisherPlugin, { sqs, sns });
	await app.ready();
	t.equal(app.sqs, sqs);
	t.equal(app.sns, sns);
	await app.close();
	await t.resolves(sqs.sendMessage(queueArn, { MessageBody: "still open" }));
});
