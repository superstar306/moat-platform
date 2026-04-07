export interface SpendStore {
  get(user: string, period: string): number;
  add(user: string, period: string, usd: number): void;
}

export class InMemorySpendStore implements SpendStore {
  private readonly spend = new Map<string, number>();
  get(user: string, period: string): number {
    return this.spend.get(`${user}|${period}`) ?? 0;
  }
  add(user: string, period: string, usd: number): void {
    this.spend.set(`${user}|${period}`, this.get(user, period) + usd);
  }
}

export class BudgetExceededError extends Error {
  constructor(readonly user: string) {
    super(`Monthly LLM budget exhausted for ${user}`);
    this.name = 'BudgetExceededError';
  }
}

export interface BudgetStatus {
  period: string;
  budgetUsd: number;
  spentUsd: number;
  remainingUsd: number;
}

export interface CostGovernorOptions {
  monthlyBudgetUsd: number;
  store: SpendStore;
  now?: () => Date;
}

/** Per-user monthly cap. LiteLLM enforces the hard limit; this adds early token capping. */
export class CostGovernor {
  private readonly now: () => Date;

  constructor(private readonly opts: CostGovernorOptions) {
    this.now = opts.now ?? (() => new Date());
  }

  private period(): string {
    return this.now().toISOString().slice(0, 7);
  }

  status(user: string): BudgetStatus {
    const period = this.period();
    const spentUsd = this.opts.store.get(user, period);
    return {
      period,
      budgetUsd: this.opts.monthlyBudgetUsd,
      spentUsd: round(spentUsd),
      remainingUsd: round(Math.max(0, this.opts.monthlyBudgetUsd - spentUsd)),
    };
  }

  assertCanSpend(user: string): void {
    if (this.status(user).remainingUsd <= 0) throw new BudgetExceededError(user);
  }

  /** Shrinks the response cap as the budget runs low so the user is never cut off abruptly. */
  maxTokens(user: string, requested: number): number {
    const { remainingUsd, budgetUsd } = this.status(user);
    const ratio = remainingUsd / budgetUsd;
    const scaled = ratio < 0.1 ? requested * 0.25 : ratio < 0.25 ? requested * 0.5 : requested;
    return Math.max(64, Math.floor(scaled));
  }

  record(user: string, costUsd: number): void {
    if (costUsd > 0) this.opts.store.add(user, this.period(), costUsd);
  }
}

const round = (n: number) => Math.round(n * 1e6) / 1e6;
