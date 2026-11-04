import { buildApp } from './app';
import { AskService } from './ask/ask-service';
import { loadConfig } from './config';
import { CostGovernor, InMemorySpendStore } from './cost/cost-governor';
import { LearningLibrary } from './learning/library';
import { GovernedLlm } from './llm/governed-llm';
import { LiteLlmClient } from './llm/litellm-client';
import { ConfidenceScorer } from './tickets/confidence-scorer';
import { HttpJiraClient, InMemoryJira } from './tickets/jira';
import { InMemoryTicketStore, TicketEngine } from './tickets/ticket-engine';

async function main(): Promise<void> {
  const config = loadConfig();
  const governor = new CostGovernor({ monthlyBudgetUsd: config.monthlyBudgetUsd, store: new InMemorySpendStore() });
  const llm = new GovernedLlm(new LiteLlmClient(config.litellmBaseUrl, config.litellmApiKey), governor);
  const ticketStore = new InMemoryTicketStore();

  if (!config.jira) console.warn('JIRA_* not set: tickets go to an in-memory stub');
  const engine = new TicketEngine({
    scorer: new ConfidenceScorer(llm),
    jira: config.jira ? new HttpJiraClient(config.jira) : new InMemoryJira(),
    store: ticketStore,
    minConfidence: config.minConfidence,
  });

  const app = buildApp({ config, engine, ticketStore, governor, ask: new AskService(llm, new LearningLibrary()) });
  await app.listen({ port: config.port, host: '0.0.0.0' });
  console.log(JSON.stringify({ level: 'info', message: 'moat backend started', port: config.port }));

  // ECS sends SIGTERM on deploys: stop accepting requests and let in-flight ones finish
  for (const signal of ['SIGTERM', 'SIGINT'] as const) {
    process.once(signal, () => {
      console.log(JSON.stringify({ level: 'info', message: 'shutting down', signal }));
      void app.close().then(() => process.exit(0));
    });
  }
}

void main();
