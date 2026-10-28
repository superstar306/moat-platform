import { buildApp } from '../src/app';
import { AskService } from '../src/ask/ask-service';
import { loadConfig } from '../src/config';
import { CostGovernor, InMemorySpendStore } from '../src/cost/cost-governor';
import { LearningLibrary } from '../src/learning/library';
import { ConfidenceScorer } from '../src/tickets/confidence-scorer';
import { InMemoryJira } from '../src/tickets/jira';
import { InMemoryTicketStore, TicketEngine } from '../src/tickets/ticket-engine';
import { FakeLlm } from './helpers';

describe('request size limit', () => {
  it('rejects oversized bodies before they are parsed', async () => {
    const llm = new FakeLlm('ok');
    const ticketStore = new InMemoryTicketStore();
    const governor = new CostGovernor({ monthlyBudgetUsd: 50, store: new InMemorySpendStore() });
    const app = buildApp({
      config: loadConfig({ NODE_ENV: 'test' }),
      engine: new TicketEngine({ scorer: new ConfidenceScorer(llm), jira: new InMemoryJira(), store: ticketStore, minConfidence: 0.7 }),
      ticketStore,
      governor,
      ask: new AskService(llm, new LearningLibrary()),
    });
    const res = await app.inject({
      method: 'POST',
      url: '/webhooks/datadog',
      headers: { 'content-type': 'application/json' },
      payload: JSON.stringify({ filler: 'x'.repeat(300_000) }),
    });
    expect(res.statusCode).toBe(413);
    expect(res.json()).toMatchObject({ code: 'PAYLOAD_TOO_LARGE', errors: [] });
    expect(llm.calls).toHaveLength(0);
    await app.close();
  });
});
