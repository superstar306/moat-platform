import Fastify, { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { AskService } from './ask/ask-service';
import { authenticate, User, verifySignature } from './auth';
import { Config } from './config';
import { BudgetExceededError, CostGovernor } from './cost/cost-governor';
import { ApiError, badRequest, notFound, unauthorized } from './errors';
import { LlmError } from './llm/litellm-client';
import { planChange } from './simulation/change-plan';
import { incidentSchema } from './tickets/types';
import { TicketEngine, TicketStore } from './tickets/ticket-engine';
import { applyHealth, buildTopology } from './topology/topology-builder';
import { Incident } from './tickets/types';

declare module 'fastify' {
  interface FastifyRequest {
    rawBody?: string;
    user?: User;
  }
}

export interface AppDeps {
  config: Config;
  engine: TicketEngine;
  ticketStore: TicketStore;
  ask: AskService;
  governor: CostGovernor;
}

const askSchema = z.object({
  repoId: z.string().min(1),
  question: z.string().min(3).max(1000),
  context: z.string().max(20000).optional(),
});
const simulateSchema = z.object({ changedFiles: z.array(z.string().min(1)).min(1).max(500) });

function parse<T extends z.ZodTypeAny>(schema: T, data: unknown): z.infer<T> {
  const r = schema.safeParse(data);
  if (!r.success) {
    throw badRequest(
      'Request validation failed',
      r.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message })),
    );
  }
  return r.data;
}

export function buildApp(deps: AppDeps): FastifyInstance {
  const { config } = deps;
  // incidents and questions are small; refuse anything bigger before parsing it
  const app = Fastify({ logger: false, bodyLimit: 262_144 });
  /** Open incidents feed the topology colours until they are resolved. */
  const openIncidents: Incident[] = [];

  app.addContentTypeParser('application/json', { parseAs: 'string' }, (req, body, done) => {
    req.rawBody = body as string;
    try {
      done(null, JSON.parse(body as string));
    } catch {
      done(badRequest('Body is not valid JSON'), undefined);
    }
  });

  app.setErrorHandler((err, _req, reply) => {
    let status = 500;
    let body: { code: string; message: string; errors: unknown[] } = { code: 'INTERNAL_ERROR', message: 'Unexpected error', errors: [] };
    if (err instanceof ApiError) {
      status = err.status;
      body = { code: err.code, message: err.message, errors: err.errors };
    } else if (err instanceof BudgetExceededError) {
      status = 429;
      body = { code: 'BUDGET_EXCEEDED', message: err.message, errors: [] };
    } else if (err instanceof LlmError) {
      status = 502;
      body = { code: 'LLM_UPSTREAM_ERROR', message: 'The model gateway rejected the request', errors: [] };
    } else if ((err as { statusCode?: number }).statusCode === 413) {
      status = 413;
      body = { code: 'PAYLOAD_TOO_LARGE', message: 'Request body is too large', errors: [] };
    } else if ((err as { statusCode?: number }).statusCode === 400) {
      status = 400;
      body = { code: 'BAD_REQUEST', message: 'Malformed request', errors: [] };
    }
    void reply.status(status).send(body);
  });

  const requireUser = (authorization: string | undefined): User =>
    authenticate(authorization, {
      jwtSecret: config.jwtSecret,
      allowedEmailDomains: config.allowedEmailDomains,
      invitedEmails: config.invitedEmails,
    });

  app.get('/health', async () => ({ status: 'ok' }));

  app.post('/webhooks/datadog', async (req, reply) => {
    if (!verifySignature(config.webhookSecret, req.rawBody ?? '', req.headers['x-moat-signature'] as string | undefined)) {
      throw unauthorized('Invalid webhook signature');
    }
    const incident = parse(incidentSchema, req.body);
    const result = await deps.engine.handle(incident);
    if (result.outcome === 'created') openIncidents.push(incident);
    return reply.status(result.outcome === 'created' ? 201 : 200).send(result);
  });

  app.post('/ask', async (req) => {
    const user = requireUser(req.headers.authorization);
    const body = parse(askSchema, req.body);
    return deps.ask.ask(user.email, body.repoId, body.question, body.context);
  });

  app.get('/budget', async (req) => deps.governor.status(requireUser(req.headers.authorization).email));

  app.post('/simulate', async (req) => {
    requireUser(req.headers.authorization);
    return planChange(parse(simulateSchema, req.body).changedFiles);
  });

  app.get<{ Params: { id: string } }>('/repos/:id/topology', async (req) => {
    requireUser(req.headers.authorization);
    // only registered repos are readable: the id is never turned into a path directly
    const root = Object.prototype.hasOwnProperty.call(config.repoRoots, req.params.id) ? config.repoRoots[req.params.id] : undefined;
    if (!root) throw notFound('Repository is not registered');
    return applyHealth(buildTopology(root), openIncidents, deps.ticketStore.pendingNodes());
  });

  return app;
}
