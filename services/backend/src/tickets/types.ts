import { z } from 'zod';

export const incidentSchema = z.object({
  id: z.string().min(1),
  monitor: z.string().min(1),
  service: z.string().min(1),
  /** Topology node the error belongs to (module or service directory). */
  node: z.string().min(1),
  severity: z.enum(['low', 'medium', 'high', 'critical']),
  message: z.string().min(1).max(2000),
  logs: z.array(z.string().max(2000)).max(200).default([]),
  occurredAt: z.string().datetime(),
  /** The absent developer the ticket is raised on behalf of. */
  owner: z.object({ name: z.string().min(1), email: z.string().email() }),
});

export type Incident = z.infer<typeof incidentSchema>;

export interface Score {
  verdict: 'true_positive' | 'false_positive';
  confidence: number;
  reasons: string[];
}
