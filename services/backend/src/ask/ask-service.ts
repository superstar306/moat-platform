import { GUARD_SYSTEM_PROMPT, wrapUntrusted } from '../llm/injection-guard';
import { LlmClient } from '../llm/litellm-client';
import { LearningLibrary } from '../learning/library';

export interface AskResult {
  answer: string;
  source: 'library' | 'model';
  costUsd: number;
}

const SYSTEM =
  'You help a new developer understand a repository. Be concise and concrete: name files and layers. ' +
  'If the context is insufficient, say so instead of guessing.';

export class AskService {
  constructor(
    private readonly llm: LlmClient,
    private readonly library: LearningLibrary,
    private readonly maxAnswerTokens = 400,
  ) {}

  async ask(user: string, repoId: string, question: string, context = ''): Promise<AskResult> {
    const cached = this.library.get(repoId, question);
    if (cached) return { answer: cached.answer, source: 'library', costUsd: 0 };

    const result = await this.llm.chat({
      model: 'explain',
      user,
      maxTokens: this.maxAnswerTokens,
      messages: [
        { role: 'system', content: `${SYSTEM}\n${GUARD_SYSTEM_PROMPT}` },
        { role: 'user', content: `${wrapUntrusted(`repo:${repoId}`, context)}\n\nQuestion: ${question}` },
      ],
    });
    this.library.put(repoId, question, result.text);
    return { answer: result.text, source: 'model', costUsd: result.costUsd };
  }
}
