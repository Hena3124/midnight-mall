import { postJson } from './http';
import { estimateTokens, ProviderError, type ChatRequest, type ChatResponse, type FetchLike, type Provider } from './types';

export interface AnthropicOptions {
  apiKey: string;
  baseUrl?: string;
  fetchFn?: FetchLike;
  timeoutMs?: number;
  now?: () => number;
}

/** Anthropic Messages API adapter (direct from the browser, bring-your-own key). */
export class AnthropicProvider implements Provider {
  kind = 'anthropic' as const;
  label = 'Claude (Anthropic API)';
  constructor(private o: AnthropicOptions) {}

  async complete(req: ChatRequest, signal?: AbortSignal): Promise<ChatResponse> {
    if (!this.o.apiKey) throw new ProviderError('auth', 'No API key set for Anthropic');
    const now = this.o.now ?? (() => performance.now());
    const t0 = now();
    const data = await postJson(
      this.o.fetchFn ?? ((u, i) => fetch(u, i)),
      `${(this.o.baseUrl ?? 'https://api.anthropic.com').replace(/\/+$/, '')}/v1/messages`,
      {
        'x-api-key': this.o.apiKey,
        'anthropic-version': '2023-06-01',
        // Required for CORS when calling the API straight from a browser with your own key.
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      {
        model: req.model,
        system: req.system,
        messages: req.messages,
        max_tokens: req.maxTokens ?? 700,
        temperature: req.temperature ?? 0.4,
      },
      { timeoutMs: this.o.timeoutMs, signal },
    );
    const text = Array.isArray(data?.content)
      ? data.content.filter((b: any) => b?.type === 'text').map((b: any) => b.text).join('')
      : '';
    const u = data?.usage;
    const hasUsage = u && typeof u.input_tokens === 'number' && typeof u.output_tokens === 'number';
    return {
      text,
      usage: hasUsage
        ? { inputTokens: u.input_tokens, outputTokens: u.output_tokens, source: 'api' }
        : { inputTokens: estimateTokens(req.system + req.messages.map((m) => m.content).join('\n')), outputTokens: estimateTokens(text), source: 'estimated' },
      latencyMs: Math.round(now() - t0),
      provider: 'anthropic',
      model: data?.model ?? req.model,
      simulated: false,
    };
  }
}
