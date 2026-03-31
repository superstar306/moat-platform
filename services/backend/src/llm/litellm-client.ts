/** Aliases are LiteLLM `model_name`s defined in infra/litellm/config.yaml. */
export type ModelAlias = 'explain' | 'solve' | 'score' | 'narrate';

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface ChatOptions {
  model: ModelAlias;
  /** Billed identity; LiteLLM tracks spend per user. */
  user: string;
  maxTokens: number;
  messages: ChatMessage[];
  temperature?: number;
}

export interface ChatResult {
  text: string;
  promptTokens: number;
  completionTokens: number;
  costUsd: number;
  model: string;
}

export interface LlmClient {
  chat(opts: ChatOptions): Promise<ChatResult>;
}

export class LlmError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'LlmError';
  }
}

/** Talks to the LiteLLM proxy through its OpenAI-compatible endpoint. */
export class LiteLlmClient implements LlmClient {
  constructor(
    private readonly baseUrl: string,
    private readonly apiKey: string,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  async chat(o: ChatOptions): Promise<ChatResult> {
    const res = await this.fetchImpl(`${this.baseUrl.replace(/\/$/, '')}/v1/chat/completions`, {
      method: 'POST',
      headers: { authorization: `Bearer ${this.apiKey}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        model: o.model,
        messages: o.messages,
        max_tokens: o.maxTokens,
        temperature: o.temperature ?? 0.2,
        user: o.user,
      }),
    });
    if (!res.ok) throw new LlmError(res.status, (await res.text()).slice(0, 500));
    const data = (await res.json()) as {
      model?: string;
      choices?: { message?: { content?: string } }[];
      usage?: { prompt_tokens?: number; completion_tokens?: number };
    };
    return {
      text: data.choices?.[0]?.message?.content ?? '',
      promptTokens: data.usage?.prompt_tokens ?? 0,
      completionTokens: data.usage?.completion_tokens ?? 0,
      // LiteLLM reports the computed cost of the call in this response header
      costUsd: Number(res.headers.get('x-litellm-response-cost') ?? 0) || 0,
      model: data.model ?? o.model,
    };
  }
}
