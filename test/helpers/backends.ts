import { setTimeout } from "node:timers/promises";
import type { SNSClientLike } from "@fgiova/mini-sns-client";
import { FakeSNSClient } from "@fgiova/mini-sns-client/testing";
import { MiniSQSClient, type SQSClientLike } from "@fgiova/mini-sqs-client";
import { FakeSQSClient } from "@fgiova/mini-sqs-client/testing";
import { getSqsAttributes, sqsPurge } from "./sqsMessage.ts";

export const region = "eu-central-1";
export const queueArn = `arn:aws:sqs:${region}:000000000000:test-queue`;
export const topicQueueArn = `arn:aws:sqs:${region}:000000000000:test-queue-topic`;
export const topicArn = `arn:aws:sns:${region}:000000000000:test-topic`;

type ClientOptions = { region: string; endpoint?: string };

export type BackendContext = {
	options: {
		sqs: SQSClientLike | ClientOptions;
		sns: SNSClientLike | ClientOptions;
	};
	reader: SQSClientLike;
	counts(arn: string): Promise<{ visible: number; delayed: number }>;
	settle(): Promise<void>;
	cleanup(): Promise<void>;
};

export type Backend = {
	name: "fake" | "localstack";
	create(queueArn: string): BackendContext;
};

const queueUrl = (arn: string) => {
	const [queueName, accountId] = arn.split(":").reverse();
	return `${process.env.LOCALSTACK_ENDPOINT}/${accountId}/${queueName}`;
};

export const backends: Backend[] = [
	{
		name: "fake",
		create() {
			const sqs = new FakeSQSClient();
			const sns = new FakeSNSClient();
			sns.subscribe(topicArn, sqs, topicQueueArn, { rawMessageDelivery: true });
			return {
				options: { sqs, sns },
				reader: sqs,
				counts: async (arn) => {
					const now = Date.now();
					const waiting = sqs.messages(arn).filter((m) => !m.receiptHandle);
					return {
						visible: waiting.filter((m) => m.visibleAt <= now).length,
						delayed: waiting.filter((m) => m.visibleAt > now).length,
					};
				},
				settle: async () => {},
				cleanup: async () => {
					await sqs.destroy();
				},
			};
		},
	},
	{
		name: "localstack",
		create(purgeArn) {
			const endpoint = process.env.LOCALSTACK_ENDPOINT;
			const reader = new MiniSQSClient(region, endpoint);
			return {
				options: { sqs: { region, endpoint }, sns: { region, endpoint } },
				reader,
				counts: async (arn) => {
					const { Attributes } = await getSqsAttributes(queueUrl(arn), [
						"ApproximateNumberOfMessages",
						"ApproximateNumberOfMessagesDelayed",
					]);
					return {
						visible: Number(Attributes?.ApproximateNumberOfMessages),
						delayed: Number(Attributes?.ApproximateNumberOfMessagesDelayed),
					};
				},
				// SNS to SQS delivery is asynchronous on LocalStack
				settle: () => setTimeout(1000),
				cleanup: async () => {
					await sqsPurge(queueUrl(purgeArn));
					await reader.destroy();
				},
			};
		},
	},
];
