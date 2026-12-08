import { randomUUID } from "node:crypto";
import { Signer, type SignerOptions } from "@fgiova/aws-signature";
import {
	MiniSNSClient,
	type PublishBatchMessage,
	type PublishMessage,
	type SNSClientLike,
} from "@fgiova/mini-sns-client";
import {
	MiniSQSClient,
	type SendMessage,
	type SQSClientLike,
} from "@fgiova/mini-sqs-client";
import type { FastifyInstance } from "fastify";
import fp from "fastify-plugin";
import type { Pool } from "undici";

export class PublisherMessage {
	private readonly message: string;
	private readonly attributes:
		| Record<string, string | number | string[]>
		| undefined;
	private delaySeconds: number | undefined;
	constructor(
		message: string | Record<string, unknown>,
		attributes?: Record<string, string | number | string[]>,
		delaySeconds?: number,
	) {
		this.message =
			message.constructor === String ? message : JSON.stringify(message);
		this.attributes = attributes;
		this.delaySeconds = delaySeconds;
	}

	public getMessage(): string {
		return this.message;
	}

	public getDelaySeconds(): number | undefined {
		return this.delaySeconds;
	}

	public setDelaySeconds(_seconds: number | undefined) {
		this.delaySeconds = _seconds;
	}

	private getSNSDataType(value: unknown): string {
		if (value) {
			if (value.constructor === String) {
				return "String";
			} else if (value.constructor === Array) {
				return "String.Array";
			} else if (!Number.isNaN(Number(value))) {
				return "Number";
			}
		}

		throw new Error("Invalid data type");
	}

	/* c8 ignore start */
	private getSNSValue(value: unknown): string {
		if (value) {
			if (value.constructor === String) {
				return value;
			} else if (value.constructor === Array) {
				return JSON.stringify(value);
			} else if (!Number.isNaN(Number(value))) {
				return value.toString();
			}
		}
		throw new Error("Invalid data type");
	}
	/* c8 ignore stop */

	public getAttributesSNS(): PublishMessage["MessageAttributes"] | undefined {
		const attributes: PublishMessage["MessageAttributes"] = {};
		if (!this.attributes) return undefined;
		for (const property in this.attributes) {
			if (Object.hasOwn(this.attributes, property)) {
				const value = this.attributes[property];
				attributes[property] = {
					DataType: this.getSNSDataType(value),
					StringValue: this.getSNSValue(value),
				};
			}
		}
		return attributes;
	}

	private getSQSDataType(value: unknown): string {
		if (value) {
			if (value.constructor === String) {
				return "String";
			} else if (!Number.isNaN(Number(value))) {
				return "Number";
			}
		}

		throw new Error("Invalid data type");
	}

	/* c8 ignore start */
	private getSQSValue(value: unknown): string {
		if (value) {
			if (value.constructor === String) {
				return value;
			} else if (!Number.isNaN(Number(value))) {
				return value.toString();
			}
		}

		throw new Error("Invalid data type");
	}
	/* c8 ignore stop */

	public getAttributesSQS(): SendMessage["MessageAttributes"] | undefined {
		const attributes: SendMessage["MessageAttributes"] = {};
		if (!this.attributes) return undefined;
		for (const property in this.attributes) {
			if (Object.hasOwn(this.attributes, property)) {
				const value = this.attributes[property];
				attributes[property] = {
					DataType: this.getSQSDataType(value) as
						| "String"
						| "Number"
						| "Binary",
					StringValue: this.getSQSValue(value),
				};
			}
		}
		return attributes;
	}
}

type PublisherMessageType = string | Record<string, unknown> | PublisherMessage;

declare module "fastify" {
	export interface FastifyInstance {
		sqs: SQSClientLike;
		sns: SNSClientLike;
		messageToSQS(
			message: PublisherMessageType,
			queueArn: string,
		): sendMessageType;
		delayedMessageToSQS(
			message: PublisherMessageType,
			queueArn: string,
			delaySeconds: number,
		): sendMessageType;
		messagesBatchToSQS(
			message: PublisherMessageType[],
			queueArn: string,
		): sendMessagesType;
		delayedBatchToSQS(
			message: PublisherMessageType[],
			queueArn: string,
			delaySeconds: number,
		): sendMessagesType;
		messageToSNS(
			message: PublisherMessageType,
			topicArn: string,
		): sendTopicMessageType;
		messagesBatchToSNS(
			message: PublisherMessageType[],
			topicArn: string,
		): sendTopicMessagesType;
	}
}

type sendMessageType = ReturnType<typeof publishSQSMessage>;
type sendMessagesType = ReturnType<typeof publishSQSBatch>;
type sendTopicMessageType = ReturnType<typeof publishSNSMessage>;
type sendTopicMessagesType = ReturnType<typeof publishSNSBatch>;

const SQSMessageData = (
	message: PublisherMessage,
): Pick<SendMessage, "MessageBody" | "MessageAttributes" | "DelaySeconds"> => {
	const MessageBody = message.getMessage();
	const DelaySeconds = message.getDelaySeconds();
	const MessageAttributes = message.getAttributesSQS();
	return {
		MessageBody,
		MessageAttributes,
		DelaySeconds,
	};
};

const SNSMessageData = (
	message: PublisherMessage,
): Pick<PublishMessage, "Message" | "MessageAttributes"> => {
	const Message = message.getMessage();
	const MessageAttributes = message.getAttributesSNS();
	return {
		Message,
		MessageAttributes,
	};
};

const publishSQSMessage = (
	message: PublisherMessage,
	queueArn: string,
	sqs: SQSClientLike,
) => {
	const MessageData = SQSMessageData(message);
	return sqs.sendMessage(queueArn, MessageData);
};

const publishSNSMessage = (
	message: PublisherMessage,
	topic: string,
	sns: SNSClientLike,
) => {
	const MessageData = SNSMessageData(message);
	return sns.publishMessage({
		...MessageData,
		TopicArn: topic,
	});
};

const publishSQSBatch = async (
	messages: PublisherMessage[],
	queueArn: string,
	sqs: SQSClientLike,
) => {
	const entries = messages.map((message) => {
		const MessageData = SQSMessageData(message);
		return {
			Id: randomUUID(),
			...MessageData,
		};
	});

	return sqs.sendMessageBatch(queueArn, entries);
};

/* c8 ignore start */
const publishSNSBatch = async (
	messages: PublisherMessage[],
	topicArn: string,
	sns: SNSClientLike,
) => {
	const entries = messages.map((message) => {
		const MessageData = SNSMessageData(message);
		return {
			Id: randomUUID(),
			...MessageData,
		};
	}) as PublishBatchMessage["PublishBatchRequestEntries"];

	return sns.publishMessageBatch({
		TopicArn: topicArn,
		PublishBatchRequestEntries: entries,
	});
};
/* c8 ignore stop */

type ClientOptions = {
	region: string;
	endpoint?: string;
};

export type PublisherOptions = {
	sns: SNSClientLike | ClientOptions;
	sqs: SQSClientLike | ClientOptions;
	undiciOptions?: Pool.Options;
	signer?: Signer | SignerOptions;
	destroySigner?: boolean;
};

const isSQSClient = (sqs: PublisherOptions["sqs"]): sqs is SQSClientLike =>
	typeof (sqs as SQSClientLike).sendMessage === "function";

const isSNSClient = (sns: PublisherOptions["sns"]): sns is SNSClientLike =>
	typeof (sns as SNSClientLike).publishMessage === "function";

const publisherSqsSns = (
	fastify: FastifyInstance,
	options: PublisherOptions,
	done: (e?: Error) => void,
) => {
	const sqsOptions = isSQSClient(options.sqs) ? undefined : options.sqs;
	const snsOptions = isSNSClient(options.sns) ? undefined : options.sns;
	/* c8 ignore next 6 */
	const signer =
		sqsOptions || snsOptions
			? options.signer instanceof Signer
				? options.signer
				: new Signer({ ...(options.signer || {}) })
			: undefined;
	const ownedSqs =
		sqsOptions &&
		new MiniSQSClient(
			sqsOptions.region,
			sqsOptions.endpoint,
			options.undiciOptions,
			signer,
		);
	const ownedSns =
		snsOptions &&
		new MiniSNSClient(
			snsOptions.region,
			snsOptions.endpoint,
			options.undiciOptions,
			signer,
		);
	const sqs = ownedSqs ?? (options.sqs as SQSClientLike);
	const sns = ownedSns ?? (options.sns as SNSClientLike);
	fastify.decorate("sqs", sqs);
	fastify.decorate("sns", sns);
	fastify.decorate(
		"messageToSQS",
		(message: PublisherMessageType, queueArn: string) => {
			const publisherMessage =
				message instanceof PublisherMessage
					? message
					: new PublisherMessage(message);
			return publishSQSMessage(publisherMessage, queueArn, sqs);
		},
	);
	fastify.decorate(
		"delayedMessageToSQS",
		(message: PublisherMessageType, queueArn: string, delaySeconds: number) => {
			const publisherMessage =
				message instanceof PublisherMessage
					? message
					: new PublisherMessage(message);
			publisherMessage.setDelaySeconds(delaySeconds);
			return publishSQSMessage(publisherMessage, queueArn, sqs);
		},
	);
	fastify.decorate(
		"messagesBatchToSQS",
		(messages: PublisherMessageType[], queueArn: string) => {
			const publisherMessages = messages.map((message) =>
				message instanceof PublisherMessage
					? message
					: new PublisherMessage(message),
			);
			return publishSQSBatch(publisherMessages, queueArn, sqs);
		},
	);
	fastify.decorate(
		"delayedBatchToSQS",
		(
			messages: PublisherMessageType[],
			queueArn: string,
			delaySeconds: number,
		) => {
			const publisherMessages = messages.map((message) => {
				const publisherMessage =
					message instanceof PublisherMessage
						? message
						: new PublisherMessage(message);
				publisherMessage.setDelaySeconds(delaySeconds);
				return publisherMessage;
			});

			return publishSQSBatch(publisherMessages, queueArn, sqs);
		},
	);
	fastify.decorate(
		"messageToSNS",
		(message: string | Record<string, unknown>, topic: string) => {
			const publisherMessage =
				message instanceof PublisherMessage
					? message
					: new PublisherMessage(message);
			return publishSNSMessage(publisherMessage, topic, sns);
		},
	);
	/* c8 ignore start */
	fastify.decorate(
		"messagesBatchToSNS",
		(messages: PublisherMessageType[], topic: string) => {
			const publisherMessages = messages.map((message) =>
				message instanceof PublisherMessage
					? message
					: new PublisherMessage(message),
			);
			return publishSNSBatch(publisherMessages, topic, sns);
		},
	);
	/* c8 ignore stop */
	fastify.addHook("onClose", async () => {
		await Promise.allSettled([
			ownedSqs?.destroy(false),
			ownedSns?.destroy(false),
		]);
		/* c8 ignore next 8 */
		try {
			return signer &&
				(options.destroySigner || options.destroySigner === undefined)
				? await signer.destroy()
				: null;
		} catch (_error) {
			return null;
		}
	});
	done();
};

export const fastifyPlugin = fp(publisherSqsSns, {
	name: "fastify-sqs-sns-publisher",
	fastify: ">=5.x",
});

export default fastifyPlugin;
