import { createHash } from 'node:crypto';
import { ConfidenceScorer } from './confidence-scorer';
import { renderEvidenceSvg, renderEvidenceText } from './evidence';
import { JiraClient } from './jira';
import { Incident, Score } from './types';

export interface PendingTicket {
  key: string;
  ticketKey: string;
  node: string;
  createdAt: string;
}

export interface TicketStore {
  find(key: string): PendingTicket | undefined;
  save(ticket: PendingTicket): void;
  /** Drives the "ticket already pending on this node" marker in the topology view. */
  pendingNodes(): Set<string>;
}

export class InMemoryTicketStore implements TicketStore {
  private readonly tickets = new Map<string, PendingTicket>();
  find(key: string) {
    return this.tickets.get(key);
  }
  save(ticket: PendingTicket) {
    this.tickets.set(ticket.key, ticket);
  }
  pendingNodes() {
    return new Set([...this.tickets.values()].map((t) => t.node));
  }
}

export type TicketOutcome =
  | { outcome: 'created'; ticketKey: string; score: Score }
  | { outcome: 'duplicate'; ticketKey: string }
  | { outcome: 'suppressed'; score: Score };

const PRIORITY = { low: 'Low', medium: 'Medium', high: 'High', critical: 'Highest' } as const;

export const fingerprint = (i: Incident): string =>
  createHash('sha256')
    // numbers (ids, timestamps, ports) vary between occurrences of the same error
    .update(`${i.service}|${i.node}|${i.message.replace(/\d+/g, '#')}`)
    .digest('hex')
    .slice(0, 16);

export class TicketEngine {
  constructor(
    private readonly deps: {
      scorer: ConfidenceScorer;
      jira: JiraClient;
      store: TicketStore;
      minConfidence: number;
      now?: () => Date;
    },
  ) {}

  async handle(incident: Incident): Promise<TicketOutcome> {
    const key = fingerprint(incident);

    // dedup first: a duplicate must not cost an LLM call
    const existing = this.deps.store.find(key);
    if (existing) return { outcome: 'duplicate', ticketKey: existing.ticketKey };

    const score = await this.deps.scorer.score(incident);
    if (score.verdict !== 'true_positive' || score.confidence < this.deps.minConfidence) {
      return { outcome: 'suppressed', score };
    }

    const issue = await this.deps.jira.createIssue({
      summary: `[${incident.service}/${incident.node}] ${incident.message}`.slice(0, 250),
      description: [
        `Created by AI on behalf of ${incident.owner.name} <${incident.owner.email}> while they were away.`,
        `Confidence: ${score.confidence.toFixed(2)} (${score.verdict})`,
        `Reasons: ${score.reasons.join('; ') || 'none given'}`,
        '',
        renderEvidenceText(incident),
      ].join('\n'),
      labels: ['sentinel-ai-created', `service-${incident.service}`],
      priority: PRIORITY[incident.severity],
      evidenceSvg: renderEvidenceSvg(incident),
    });

    this.deps.store.save({
      key,
      ticketKey: issue.key,
      node: incident.node,
      createdAt: (this.deps.now?.() ?? new Date()).toISOString(),
    });
    return { outcome: 'created', ticketKey: issue.key, score };
  }
}
