import { createHmac } from 'node:crypto';
import { FastifyInstance } from 'fastify';
import { AskService } from '../src/ask/ask-service';
import { signToken } from '../src/auth';
import { buildApp } from '../src/app';
import { loadConfig } from '../src/config';
import { CostGovernor, InMemorySpendStore } from '../src/cost/cost-governor';
import { LearningLibrary } from '../src/learning/library';
import { GovernedLlm } from '../src/llm/governed-llm';
import { ConfidenceScorer } from '../src/tickets/confidence-scorer';
import { InMemoryJira } from '../src/tickets/jira';
import { InMemoryTicketStore, TicketEngine } from '../src/tickets/ticket-engine';
import { FakeLlm, incident, truePositive } from './helpers';

const config = loadConfig({
  NODE_ENV: 'test',
  WEBHOOK_SECRET: 'webhook-secret-123456',
  JWT_SECRET: 'jwt-secret-1234567890',
  ALLOWED_EMAIL_DOMAINS: 'example.com',
  INVITED_EMAILS: 'guest@partner.io',
});

const sign = (body: string) => createHmac('sha256', config.webhookSecret).update(body).digest('hex');
const token = (email: string, exp = Math.floor(Date.now() / 1000) + 600, secret = config.jwtSecret) => signToken({ sub: 'u1', email, exp }, secret);

describe('sentinel backend API', () => {
  let app: FastifyInstance;
  let jira: InMemoryJira;
  let llm: FakeLlm;

  beforeEach(() => {
    llm = new FakeLlm((o) => (o.model === 'score' ? truePositive : 'It is a NestJS service.'), 0.5);
    const governor = new CostGovernor({ monthlyBudgetUsd: 50, store: new InMemorySpendStore() });
    const governed = new GovernedLlm(llm, governor);
    const ticketStore = new InMemoryTicketStore();
    jira = new InMemoryJira();
    const engine = new TicketEngine({ scorer: new ConfidenceScorer(governed), jira, store: ticketStore, minConfidence: config.minConfidence });
    app = buildApp({ config, engine, ticketStore, governor, ask: new AskService(governed, new LearningLibrary()) });
  });

  afterEach(() => app.close());

  const webhook = (payload: object, signature?: string) => {
    const body = JSON.stringify(payload);
    return app.inject({ method: 'POST', url: '/webhooks/datadog', headers: { 'content-type': 'application/json', 'x-sentinel-signature': signature ?? sign(body) }, payload: body });
  };

  it('serves health publicly', async () => {
    expect((await app.inject('/health')).json()).toEqual({ status: 'ok' });
  });

  it('rejects webhooks with a missing or wrong signature', async () => {
    const res = await webhook(incident(), 'deadbeef');
    expect(res.statusCode).toBe(401);
    expect(res.json()).toMatchObject({ code: 'UNAUTHORIZED', errors: [] });
    expect(jira.issues).toHaveLength(0);
  });

  it('turns a signed Datadog incident into a Jira ticket, then reports a duplicate', async () => {
    const first = await webhook(incident());
    expect(first.statusCode).toBe(201);
    expect(first.json()).toMatchObject({ outcome: 'created', ticketKey: 'SENTINEL-1' });
    const second = await webhook(incident({ id: 'evt-2' }));
    expect(second.statusCode).toBe(200);
    expect(second.json().outcome).toBe('duplicate');
    expect(jira.issues).toHaveLength(1);
  });

  it('validates the incident payload with field errors', async () => {
    const res = await webhook({ ...incident(), severity: 'catastrophic' });
    expect(res.statusCode).toBe(400);
    expect(res.json().errors[0].field).toBe('severity');
  });

  it('requires a valid token for user routes', async () => {
    expect((await app.inject('/budget')).statusCode).toBe(401);
    expect((await app.inject({ url: '/budget', headers: { authorization: `Bearer ${token('a@example.com', undefined, 'another-secret-value')}` } })).statusCode).toBe(401);
    const expired = token('a@example.com', Math.floor(Date.now() / 1000) - 10);
    expect((await app.inject({ url: '/budget', headers: { authorization: `Bearer ${expired}` } })).statusCode).toBe(401);
  });

  it('enforces invitation-only access by email', async () => {
    const outsider = await app.inject({ url: '/budget', headers: { authorization: `Bearer ${token('mallory@evil.com')}` } });
    expect(outsider.statusCode).toBe(403);
    const invited = await app.inject({ url: '/budget', headers: { authorization: `Bearer ${token('guest@partner.io')}` } });
    expect(invited.statusCode).toBe(200);
  });

  it('answers questions, bills the caller and replays repeats from the library', async () => {
    const headers = { authorization: `Bearer ${token('dev@example.com')}`, 'content-type': 'application/json' };
    const payload = JSON.stringify({ repoId: 'api', question: 'What is this repo?', context: 'README' });
    const first = await app.inject({ method: 'POST', url: '/ask', headers, payload });
    expect(first.json()).toMatchObject({ source: 'model', costUsd: 0.5 });
    const second = await app.inject({ method: 'POST', url: '/ask', headers, payload });
    expect(second.json()).toMatchObject({ source: 'library', costUsd: 0 });
    const budget = await app.inject({ url: '/budget', headers });
    expect(budget.json()).toMatchObject({ spentUsd: 0.5, remainingUsd: 49.5 });
  });

  it('returns 429 once the user budget is spent', async () => {
    const headers = { authorization: `Bearer ${token('dev@example.com')}`, 'content-type': 'application/json' };
    for (let i = 0; i < 120; i++) {
      const res = await app.inject({ method: 'POST', url: '/ask', headers, payload: JSON.stringify({ repoId: 'r', question: `question number ${i} please` }) });
      if (res.statusCode === 429) {
        expect(res.json().code).toBe('BUDGET_EXCEEDED');
        return;
      }
    }
    throw new Error('budget was never enforced');
  });

  it('produces a change plan and refuses unregistered repos for topology', async () => {
    const headers = { authorization: `Bearer ${token('dev@example.com')}`, 'content-type': 'application/json' };
    const plan = await app.inject({ method: 'POST', url: '/simulate', headers, payload: JSON.stringify({ changedFiles: ['prisma/schema.prisma'] }) });
    expect(plan.json().riskLevel).toBe('medium');
    const topo = await app.inject({ url: '/repos/..%2F..%2Fetc/topology', headers });
    expect(topo.statusCode).toBe(404);
  });
});
