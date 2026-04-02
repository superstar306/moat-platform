import { z } from 'zod';

const csv = z
  .string()
  .default('')
  .transform((s) => s.split(',').map((v) => v.trim().toLowerCase()).filter(Boolean));

const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().default(3100),
    LITELLM_BASE_URL: z.string().url().default('http://localhost:4000'),
    LITELLM_API_KEY: z.string().min(1).default('sk-local-dev'),
    MONTHLY_BUDGET_USD: z.coerce.number().positive().default(50),
    MIN_CONFIDENCE: z.coerce.number().min(0).max(1).default(0.7),
    WEBHOOK_SECRET: z.string().min(16).optional(),
    JWT_SECRET: z.string().min(16).optional(),
    ALLOWED_EMAIL_DOMAINS: csv,
    INVITED_EMAILS: csv,
    JIRA_BASE_URL: z.string().url().optional(),
    JIRA_EMAIL: z.string().optional(),
    JIRA_API_TOKEN: z.string().optional(),
    JIRA_PROJECT_KEY: z.string().default('SENTINEL'),
    REPO_ROOTS: z.string().default(''),
  })
  .superRefine((e, ctx) => {
    if (e.NODE_ENV !== 'production') return;
    for (const key of ['WEBHOOK_SECRET', 'JWT_SECRET'] as const) {
      if (!e[key]) ctx.addIssue({ code: 'custom', path: [key], message: 'required in production' });
    }
    if (e.ALLOWED_EMAIL_DOMAINS.length === 0 && e.INVITED_EMAILS.length === 0) {
      ctx.addIssue({ code: 'custom', path: ['ALLOWED_EMAIL_DOMAINS'], message: 'set a domain or invite list in production' });
    }
  });

export interface Config {
  nodeEnv: 'development' | 'test' | 'production';
  port: number;
  litellmBaseUrl: string;
  litellmApiKey: string;
  monthlyBudgetUsd: number;
  minConfidence: number;
  webhookSecret: string;
  jwtSecret: string;
  allowedEmailDomains: string[];
  invitedEmails: string[];
  jira?: { baseUrl: string; email: string; apiToken: string; projectKey: string };
  /** repoId -> absolute path of a local clone, from REPO_ROOTS="id=/path,id2=/path2" */
  repoRoots: Record<string, string>;
}

export function loadConfig(source: Record<string, string | undefined> = process.env): Config {
  const parsed = schema.safeParse(source);
  if (!parsed.success) {
    const problems = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`);
    throw new Error(`Invalid configuration:\n - ${problems.join('\n - ')}`);
  }
  const e = parsed.data;
  const repoRoots = Object.fromEntries(
    e.REPO_ROOTS.split(',')
      .map((p) => p.trim().split('='))
      .filter((p) => p.length === 2 && p[0] && p[1]),
  );
  return {
    nodeEnv: e.NODE_ENV,
    port: e.PORT,
    litellmBaseUrl: e.LITELLM_BASE_URL,
    litellmApiKey: e.LITELLM_API_KEY,
    monthlyBudgetUsd: e.MONTHLY_BUDGET_USD,
    minConfidence: e.MIN_CONFIDENCE,
    webhookSecret: e.WEBHOOK_SECRET ?? 'dev-webhook-secret-change-me',
    jwtSecret: e.JWT_SECRET ?? 'dev-jwt-secret-change-me-please',
    allowedEmailDomains: e.ALLOWED_EMAIL_DOMAINS,
    invitedEmails: e.INVITED_EMAILS,
    jira:
      e.JIRA_BASE_URL && e.JIRA_EMAIL && e.JIRA_API_TOKEN
        ? { baseUrl: e.JIRA_BASE_URL, email: e.JIRA_EMAIL, apiToken: e.JIRA_API_TOKEN, projectKey: e.JIRA_PROJECT_KEY }
        : undefined,
    repoRoots,
  };
}
