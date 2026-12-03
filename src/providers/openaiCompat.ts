import { postJson } from './http';
import { estimateTokens, ProviderError, type ChatRequest, type ChatResponse, type FetchLike, type Provider, type ProviderKind } from './types';

export interface OpenAICompatOptions {
  kind: ProviderKind;
  label: string;
  baseUrl: string;
  apiKey: string;
  fetchFn?: FetchLike;
  timeoutMs?: number;
  now?: () => number;
}

/**
 * Chat Completions-style adapter. Used for OpenAI, xAI (its API is OpenAI-compatible)
 * and any custom OpenAI-compatible endpoint (local servers, gateways, other vendors).
 */
export class OpenAICompatProvider implements Provider {
  kind: ProviderKind;
  label: string;
  constructor(private o: OpenAICompatOptions) {
    this.kind = o.kind;
    this.label = o.label;
  }

  async complete(req: ChatRequest, signal?: AbortSignal): Promise<ChatResponse> {
    if (!this.o.apiKey && this.o.kind !== 'custom') throw new ProviderError('auth', `No API key set for ${this.label}`);
    const now = this.o.now ?? (() => performance.now());
    const t0 = now();
    const url = `${this.o.baseUrl.replace(/\/+$/, '')}/chat/completions`;
    const headers: Record<string, string> = {};
    if (this.o.apiKey) headers.authorization = `Bearer ${this.o.apiKey}`;
    const data = await postJson(
      this.o.fetchFn ?? ((u, i) => fetch(u, i)),
      url,
      headers,
      {
        model: req.model,
        messages: [{ role: 'system', content: req.system }, ...req.messages],
        max_tokens: req.maxTokens ?? 700,
        temperature: req.temperature ?? 0.4,
      },
      { timeoutMs: this.o.timeoutMs, signal },
    );
    const text: string = data?.choices?.[0]?.message?.content ?? '';
    const u = data?.usage;
    const hasUsage = u && typeof u.prompt_tokens === 'number' && typeof u.completion_tokens === 'number';
    const inputText = req.system + req.messages.map((m) => m.content).join('\n');
    return {
      text,
      usage: hasUsage
        ? { inputTokens: u.prompt_tokens, outputTokens: u.completion_tokens, source: 'api' }
        : { inputTokens: estimateTokens(inputText), outputTokens: estimateTokens(text), source: 'estimated' },
      latencyMs: Math.round(now() - t0),
      provider: this.kind,
      model: data?.model ?? req.model,
      simulated: false,
    };
  }
}
