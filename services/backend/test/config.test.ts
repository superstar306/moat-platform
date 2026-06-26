import { loadConfig } from '../src/config';

describe('loadConfig', () => {
  it('provides safe local defaults outside production', () => {
    const c = loadConfig({});
    expect(c).toMatchObject({ port: 3100, monthlyBudgetUsd: 50, minConfidence: 0.7, litellmBaseUrl: 'http://localhost:4000' });
    expect(c.jira).toBeUndefined();
  });

  it('refuses to start in production without secrets or an access policy', () => {
    expect(() => loadConfig({ NODE_ENV: 'production' })).toThrow(/WEBHOOK_SECRET.*required in production/s);
  });

  it('accepts a complete production configuration', () => {
    const c = loadConfig({
      NODE_ENV: 'production',
      WEBHOOK_SECRET: 'a'.repeat(20),
      JWT_SECRET: 'b'.repeat(20),
      ALLOWED_EMAIL_DOMAINS: 'Example.com, corp.io',
      JIRA_BASE_URL: 'https://x.atlassian.net',
      JIRA_EMAIL: 'bot@example.com',
      JIRA_API_TOKEN: 'tok',
      REPO_ROOTS: 'api=/srv/api, web=/srv/web',
    });
    expect(c.allowedEmailDomains).toEqual(['example.com', 'corp.io']);
    expect(c.jira?.projectKey).toBe('SENTINEL');
    expect(c.repoRoots).toEqual({ api: '/srv/api', web: '/srv/web' });
  });
});
