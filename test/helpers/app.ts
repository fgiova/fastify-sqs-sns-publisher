import Fastify, { type FastifyInstance } from "fastify";
import type { Test } from "tap";
import publisherPlugin from "../../src/index.ts";
import type { Backend, BackendContext } from "./backends.ts";

export type Ctx = { app: FastifyInstance } & BackendContext;

export const withApp = (t: Test, backend: Backend, queueArn: string) => {
	t.beforeEach(async (t) => {
		const ctx = backend.create(queueArn);
		const app = Fastify();
		await app.register(publisherPlugin, ctx.options);
		await app.ready();
		t.context = { app, ...ctx };
	});
	t.afterEach(async (t) => {
		const { app, cleanup } = t.context as Ctx;
		await app.close();
		await cleanup();
	});
};
