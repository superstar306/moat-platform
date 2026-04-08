import { CostGovernor } from '../cost/cost-governor';
import { ChatOptions, ChatResult, LlmClient } from './litellm-client';

/** Wraps any LlmClient with the budget check, token cap and spend recording. */
export class GovernedLlm implements LlmClient {
  constructor(
    private readonly inner: LlmClient,
    private readonly governor: CostGovernor,
  ) {}

  async chat(opts: ChatOptions): Promise<ChatResult> {
    this.governor.assertCanSpend(opts.user);
    const result = await this.inner.chat({
      ...opts,
      maxTokens: this.governor.maxTokens(opts.user, opts.maxTokens),
    });
    this.governor.record(opts.user, result.costUsd);
    return result;
  }
}
