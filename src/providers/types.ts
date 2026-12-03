/** Shared provider contract. Every resident talks to its AI through one of these. */

export type ProviderKind = 'openai' | 'anthropic' | 'xai' | 'custom' | 'happenstance' | 'paste' | 'sim';

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface ChatRequest {
  system: string;
  messages: ChatMessage[];
  model: string;
  maxTokens?: number;
  temperature?: number;
  /** Free-form tags the simulator / chaos layer can read (never sent to a real API). */
  meta?: Record<string, unknown>;
}

export interface Usage {
  inputTokens: number;
  outputTokens: number;
  /** 'api' = read from the provider's own usage fields. 'estimated' = chars/4 heuristic. */
  source: 'api' | 'estimated';
}

export interface ChatResponse {
  text: string;
  usage: Usage;
  latencyMs: number;
  provider: ProviderKind;
  model: string;
  /** true for the scripted demo provider and anything else that is not a real model. */
  simulated: boolean;
  /** Non-token billing units some tools use (Happenstance bills credits per search). */
  credits?: number;
}

export type ProviderErrorKind =
  | 'rate_limit'
  | 'outage'
  | 'timeout'
  | 'network'
  | 'auth'
  | 'bad_request'
  | 'cancelled';

export class ProviderError extends Error {
  constructor(
    public kind: ProviderErrorKind,
    message: string,
    public status?: number,
    public retryAfterMs?: number,
  ) {
    super(message);
    this.name = 'ProviderError';
  }
  get retryable(): boolean {
    return this.kind === 'rate_limit' || this.kind === 'outage' || this.kind === 'timeout' || this.kind === 'network';
  }
}

export interface Provider {
  kind: ProviderKind;
  label: string;
  complete(req: ChatRequest, signal?: AbortSignal): Promise<ChatResponse>;
}

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

/** Rough token estimate (about 4 characters per token) for providers that return no usage. */
export function estimateTokens(s: string): number {
  return Math.max(1, Math.ceil(s.length / 4));
}

export function classifyHttpError(status: number, body: string, retryAfterHeader?: string | null): ProviderError {
  const retryAfterMs = retryAfterHeader && !Number.isNaN(Number(retryAfterHeader)) ? Number(retryAfterHeader) * 1000 : undefined;
  const snippet = body.slice(0, 200);
  if (status === 429) return new ProviderError('rate_limit', `Rate limited (429): ${snippet}`, status, retryAfterMs);
  if (status === 401 || status === 403) return new ProviderError('auth', `Auth failed (${status}): check the API key`, status);
  if (status === 408) return new ProviderError('timeout', `Timed out (408)`, status);
  if (status >= 500 || status === 529) return new ProviderError('outage', `Provider error (${status}): ${snippet}`, status, retryAfterMs);
  return new ProviderError('bad_request', `Request rejected (${status}): ${snippet}`, status);
}
