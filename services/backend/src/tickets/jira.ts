export interface JiraIssueInput {
  summary: string;
  description: string;
  labels: string[];
  priority: 'Lowest' | 'Low' | 'Medium' | 'High' | 'Highest';
  /** SVG evidence image attached to the issue. */
  evidenceSvg?: string;
}

export interface JiraIssue {
  key: string;
  url: string;
}

export interface JiraClient {
  createIssue(input: JiraIssueInput): Promise<JiraIssue>;
}

export class InMemoryJira implements JiraClient {
  readonly issues: (JiraIssueInput & JiraIssue)[] = [];
  async createIssue(input: JiraIssueInput): Promise<JiraIssue> {
    const key = `SENTINEL-${this.issues.length + 1}`;
    const issue = { key, url: `https://jira.invalid/browse/${key}` };
    this.issues.push({ ...input, ...issue });
    return issue;
  }
}

export class HttpJiraClient implements JiraClient {
  constructor(
    private readonly cfg: { baseUrl: string; email: string; apiToken: string; projectKey: string },
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  private get auth(): string {
    return `Basic ${Buffer.from(`${this.cfg.email}:${this.cfg.apiToken}`).toString('base64')}`;
  }

  async createIssue(input: JiraIssueInput): Promise<JiraIssue> {
    const base = this.cfg.baseUrl.replace(/\/$/, '');
    const res = await this.fetchImpl(`${base}/rest/api/3/issue`, {
      method: 'POST',
      headers: { authorization: this.auth, 'content-type': 'application/json' },
      body: JSON.stringify({
        fields: {
          project: { key: this.cfg.projectKey },
          issuetype: { name: 'Bug' },
          summary: input.summary,
          labels: input.labels,
          priority: { name: input.priority },
          description: {
            type: 'doc',
            version: 1,
            content: [{ type: 'codeBlock', content: [{ type: 'text', text: input.description }] }],
          },
        },
      }),
    });
    if (!res.ok) throw new Error(`Jira create failed: ${res.status}`);
    const { key } = (await res.json()) as { key: string };

    if (input.evidenceSvg) {
      const form = new FormData();
      form.append('file', new Blob([input.evidenceSvg], { type: 'image/svg+xml' }), 'evidence.svg');
      await this.fetchImpl(`${base}/rest/api/3/issue/${key}/attachments`, {
        method: 'POST',
        headers: { authorization: this.auth, 'x-atlassian-token': 'no-check' },
        body: form,
      });
    }
    return { key, url: `${base}/browse/${key}` };
  }
}
