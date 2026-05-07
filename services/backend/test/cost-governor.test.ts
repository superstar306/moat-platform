import { BudgetExceededError, CostGovernor, InMemorySpendStore } from '../src/cost/cost-governor';
import { GovernedLlm } from '../src/llm/governed-llm';
import { FakeLlm } from './helpers';

const make = (budget = 50, now = new Date('2026-10-05T00:00:00Z')) =>
  new CostGovernor({ monthlyBudgetUsd: budget, store: new InMemorySpendStore(), now: () => now });

describe('CostGovernor', () => {
  it('tracks spend and remaining budget per user', () => {
    const g = make();
    g.record('a@x.com', 37);
    expect(g.status('a@x.com')).toMatchObject({ spentUsd: 37, remainingUsd: 13, period: '2026-10' });
    expect(g.status('b@x.com').spentUsd).toBe(0);
  });

  it('blocks spending once the budget is gone', () => {
    const g = make(10);
    g.record('a', 10);
    expect(() => g.assertCanSpend('a')).toThrow(BudgetExceededError);
  });

  it('shrinks response caps as the budget runs low, never below the floor', () => {
    const g = make(100);
    expect(g.maxTokens('a', 400)).toBe(400);
    g.record('a', 80);
    expect(g.maxTokens('a', 400)).toBe(200);
    g.record('a', 15);
    expect(g.maxTokens('a', 400)).toBe(100);
    expect(g.maxTokens('a', 100)).toBe(64);
  });

  it('starts a fresh period each month', () => {
    const store = new InMemorySpendStore();
    let now = new Date('2026-10-31T23:00:00Z');
    const g = new CostGovernor({ monthlyBudgetUsd: 50, store, now: () => now });
    g.record('a', 50);
    now = new Date('2026-11-01T00:00:00Z');
    expect(g.status('a').remainingUsd).toBe(50);
  });
});

describe('GovernedLlm', () => {
  it('caps tokens, records cost and refuses when exhausted', async () => {
    const g = make(0.1);
    const fake = new FakeLlm('ok', 0.08);
    const llm = new GovernedLlm(fake, g);
    await llm.chat({ model: 'explain', user: 'a', maxTokens: 1000, messages: [] });
    expect(fake.calls[0].maxTokens).toBe(1000);
    await llm.chat({ model: 'explain', user: 'a', maxTokens: 1000, messages: [] });
    expect(fake.calls[1].maxTokens).toBe(500);
    await expect(llm.chat({ model: 'explain', user: 'a', maxTokens: 1000, messages: [] })).rejects.toBeInstanceOf(BudgetExceededError);
    expect(fake.calls).toHaveLength(2);
  });
});
