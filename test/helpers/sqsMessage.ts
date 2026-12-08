import {
	GetQueueAttributesCommand,
	PurgeQueueCommand,
	type QueueAttributeName,
	SQSClient,
} from "@aws-sdk/client-sqs";

const client = () =>
	new SQSClient({
		region: "eu-central-1",
		endpoint: process.env.LOCALSTACK_ENDPOINT,
	});

const getSqsAttributes = (
	queueUrl: string,
	attributeNames: QueueAttributeName[],
) =>
	client().send(
		new GetQueueAttributesCommand({
			AttributeNames: attributeNames,
			QueueUrl: queueUrl,
		}),
	);

const sqsPurge = async (queueUrl: string) => {
	const sqs = client();
	await sqs.send(new PurgeQueueCommand({ QueueUrl: queueUrl }));
	while (true) {
		const { Attributes } = await sqs.send(
			new GetQueueAttributesCommand({
				AttributeNames: [
					"ApproximateNumberOfMessages",
					"ApproximateNumberOfMessagesDelayed",
					"ApproximateNumberOfMessagesNotVisible",
				],
				QueueUrl: queueUrl,
			}),
		);
		if (
			Attributes?.ApproximateNumberOfMessages === "0" &&
			Attributes?.ApproximateNumberOfMessagesDelayed === "0" &&
			Attributes?.ApproximateNumberOfMessagesNotVisible === "0"
		) {
			break;
		}
		await new Promise((resolve) => setTimeout(resolve, 1000));
	}
};

export { getSqsAttributes, sqsPurge };
