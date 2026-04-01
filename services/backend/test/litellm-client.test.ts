import { LiteLlmClient, LlmError } from '../src/llm/litellm-client';

const okResponse = () =>
  new Response(
    JSON.stringify({ model: 'claude', choices: [{ message: { content: 'hi' } }], usage: { prompt_tokens: 5, completion_tokens: 7 } }),
    { status: 200, headers: { 'x-litellm-response-cost': '0.0042' } },
  );

describe('LiteLlmClient', () => {
  it('sends an OpenAI-style request with the billed user and parses cost from the header', async () => {
    let captured: { url: string; init: RequestInit } | undefined;
    const fetchImpl = (async (url: string, init: RequestInit) => {
      captured = { url, init };
      return okResponse();
    }) as unknown as typeof fetch;
    const client = new LiteLlmClient('http://litellm:4000/', 'sk-test', fetchImpl);

    const result = await client.chat({ model: 'solve', user: 'dev@x.com', maxTokens: 123, messages: [{ role: 'user', content: 'hello' }] });

    expect(captured?.url).toBe('http://litellm:4000/v1/chat/completions');
    expect((captured?.init.headers as Record<string, string>).authorization).toBe('Bearer sk-test');
    expect(JSON.parse(captured?.init.body as string)).toMatchObject({ model: 'solve', user: 'dev@x.com', max_tokens: 123 });
    expect(result).toMatchObject({ text: 'hi', promptTokens: 5, completionTokens: 7, costUsd: 0.0042 });
  });

  it('raises LlmError with the upstream status', async () => {
    const fetchImpl = (async () => new Response('ExceededBudget', { status: 400 })) as unknown as typeof fetch;
    await expect(new LiteLlmClient('http://x', 'k', fetchImpl).chat({ model: 'explain', user: 'u', maxTokens: 1, messages: [] })).rejects.toMatchObject({
      name: 'LlmError',
      status: 400,
    });
    expect(LlmError).toBeDefined();
  });
});
