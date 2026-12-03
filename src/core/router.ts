import { ProviderError, type ChatRequest, type ChatResponse, type Provider } from '../providers/types';

export interface Candidate {
  residentId: string;
  provider: Provider;
  model: string;
}

export interface Attempt {
  residentId: string;
  ok: boolean;
  errorKind?: string;
  message?: string;
  waitedMs: number;
  latencyMs?: number;
  skipped?: 'circuit-open';
}

export interface RouteResult {
  response: ChatResponse;
  residentId: string;
  attempts: Attempt[];
  failedOver: boolean;
}

/** Per-resident circuit breaker: after N consecutive retryable failures, skip it for a cooldown. */
export class CircuitBreaker {
  private fails = new Map<string, number>();
  private openUntil = new Map<string, number>();
  constructor(private threshold = 3, private cooldownMs = 30_000, private now: () => number = () => Date.now()) {}
  isOpen(id: string): boolean {
    const t = this.openUntil.get(id);
    if (t === undefined) return false;
    if (this.now() >= t) {
      this.openUntil.delete(id); // half-open: allow one trial
      this.fails.set(id, this.threshold - 1);
      return false;
    }
    return true;
  }
  success(id: string) {
    this.fails.set(id, 0);
    this.openUntil.delete(id);
  }
  failure(id: string) {
    const n = (this.fails.get(id) ?? 0) + 1;
    this.fails.set(id, n);
    if (n >= this.threshold) this.openUntil.set(id, this.now() + this.cooldownMs);
  }
  /** Manual reset (e.g. the user restored power). */
  reset(id?: string) {
    if (id) {
      this.fails.delete(id);
      this.openUntil.delete(id);
    } else {
      this.fails.clear();
      this.openUntil.clear();
    }
  }
  state(id: string): 'closed' | 'open' {
    return this.isOpen(id) ? 'open' : 'closed';
  }
}

export interface RouterOptions {
  maxRetries?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  sleep?: (ms: number) => Promise<void>;
  breaker?: CircuitBreaker;
  onAttempt?: (a: Attempt) => void;
}

/**
 * Try the primary resident with exponential backoff on retryable errors (rate limits,
 * outages, timeouts, network). If it keeps failing, or fails with a non-retryable error,
 * fail over to the next resident in the list.
 */
export async function route(candidates: Candidate[], req: ChatRequest, o: RouterOptions = {}, signal?: AbortSignal): Promise<RouteResult> {
  const maxRetries = o.maxRetries ?? 2;
  const base = o.baseDelayMs ?? 250;
  const maxDelay = o.maxDelayMs ?? 4000;
  const sleep = o.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  const attempts: Attempt[] = [];
  const log = (a: Attempt) => {
    attempts.push(a);
    o.onAttempt?.(a);
  };
  let lastErr: unknown = null;
  for (let ci = 0; ci < candidates.length; ci++) {
    const c = candidates[ci];
    if (o.breaker?.isOpen(c.residentId)) {
      log({ residentId: c.residentId, ok: false, skipped: 'circuit-open', waitedMs: 0 });
      continue;
    }
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      let waited = 0;
      if (attempt > 0) {
        const prev = lastErr instanceof ProviderError ? lastErr.retryAfterMs : undefined;
        waited = Math.min(maxDelay, prev ?? base * 2 ** (attempt - 1));
        await sleep(waited);
      }
      try {
        const response = await c.provider.complete({ ...req, model: c.model, meta: { ...req.meta, attempt: req.meta?.attempt ?? 0 } }, signal);
        o.breaker?.success(c.residentId);
        log({ residentId: c.residentId, ok: true, waitedMs: waited, latencyMs: response.latencyMs });
        return { response, residentId: c.residentId, attempts, failedOver: ci > 0 };
      } catch (e) {
        lastErr = e;
        const pe = e instanceof ProviderError ? e : new ProviderError('network', String((e as Error)?.message ?? e));
        log({ residentId: c.residentId, ok: false, errorKind: pe.kind, message: pe.message, waitedMs: waited });
        if (pe.kind === 'cancelled') throw pe;
        if (!pe.retryable) break;
        o.breaker?.failure(c.residentId);
        if (o.breaker?.isOpen(c.residentId)) break;
      }
    }
  }
  const err = new ProviderError('outage', `All residents failed: ${(lastErr as Error)?.message ?? 'no candidates'}`);
  (err as any).attempts = attempts;
  throw err;
}
