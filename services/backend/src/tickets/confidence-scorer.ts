import { z } from 'zod';
import { GUARD_SYSTEM_PROMPT, inspectUntrusted, wrapUntrusted } from '../llm/injection-guard';
import { LlmClient } from '../llm/litellm-client';
import { renderEvidenceText } from './evidence';
import { Incident, Score } from './types';

/** Patterns of known noise. Matching low-severity incidents skips the LLM call entirely. */
const KNOWN_FALSE_POSITIVES: [string, RegExp][] = [
  ['health-check probe', /health[ -]?check|\/healthz?\b|load balancer probe/i],
  ['deploy in progress', /deploy(ment)? in progress|rolling (update|restart)/i],
  ['synthetic traffic', /synthetic|canary check/i],
];

const answerSchema = z.object({
  verdict: z.enum(['true_positive', 'false_positive']),
  confidence: z.number().min(0).max(1),
  reasons: z.array(z.string()).default([]),
});

const INSTRUCTIONS =
  'You triage production error incidents. Decide whether the incident is a real defect needing a ticket ' +
  '(true_positive) or noise (false_positive). Reply with JSON only: ' +
  '{"verdict":"true_positive|false_positive","confidence":0..1,"reasons":["..."]}.';

export class ConfidenceScorer {
  constructor(
    private readonly llm: LlmClient,
    private readonly billedUser = 'system:ticket-engine',
  ) {}

  async score(incident: Incident): Promise<Score> {
    const evidence = renderEvidenceText(incident);

    const noise = KNOWN_FALSE_POSITIVES.find(([, re]) => re.test(evidence));
    if (noise && (incident.severity === 'low' || incident.severity === 'medium')) {
      return { verdict: 'false_positive', confidence: 0.95, reasons: [`matches known pattern: ${noise[0]}`] };
    }

    const result = await this.llm.chat({
      model: 'score',
      user: this.billedUser,
      maxTokens: 300,
      temperature: 0,
      messages: [
        { role: 'system', content: `${INSTRUCTIONS}\n${GUARD_SYSTEM_PROMPT}` },
        { role: 'user', content: wrapUntrusted('incident', evidence) },
      ],
    });

    const parsed = parseAnswer(result.text);
    if (!parsed) {
      // never raise a ticket on output we cannot interpret
      return { verdict: 'false_positive', confidence: 0, reasons: ['unparseable model output'] };
    }
    const injected = inspectUntrusted(evidence);
    if (injected.length > 0) {
      // evidence that tries to steer the model is not trusted to self-certify
      return {
        verdict: parsed.verdict,
        confidence: Math.min(parsed.confidence, 0.5),
        reasons: [...parsed.reasons, `possible prompt injection in evidence: ${injected.join(', ')}`],
      };
    }
    return parsed;
  }
}

function parseAnswer(text: string): Score | null {
  const match = /\{[\s\S]*\}/.exec(text);
  if (!match) return null;
  try {
    const result = answerSchema.safeParse(JSON.parse(match[0]));
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}
