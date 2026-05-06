import { ChatOptions, ChatResult, LlmClient } from '../src/llm/litellm-client';
import { Incident } from '../src/tickets/types';

/** Scripted stand-in for the LiteLLM proxy. */
export class FakeLlm implements LlmClient {
  readonly calls: ChatOptions[] = [];
  constructor(
    private readonly reply: string | ((o: ChatOptions) => string),
    private readonly costUsd = 0.01,
  ) {}

  async chat(o: ChatOptions): Promise<ChatResult> {
    this.calls.push(o);
    const text = typeof this.reply === 'function' ? this.reply(o) : this.reply;
    return { text, promptTokens: 10, completionTokens: 10, costUsd: this.costUsd, model: o.model };
  }
}

export const incident = (over: Partial<Incident> = {}): Incident => ({
  id: 'evt-1',
  monitor: 'payments-5xx',
  service: 'payments',
  node: 'services',
  severity: 'high',
  message: 'TypeError: cannot read properties of undefined (reading "amount") order 4821',
  logs: ['ERROR payment handler failed', 'at charge (payments/charge.ts:42)'],
  occurredAt: '2026-10-02T08:00:00.000Z',
  owner: { name: 'Earl', email: 'earl@example.com' },
  ...over,
});

export const truePositive = JSON.stringify({ verdict: 'true_positive', confidence: 0.92, reasons: ['stack trace in payment path'] });
