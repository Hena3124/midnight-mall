import { describe, expect, it } from 'vitest';
import { CircuitBreaker, route, type Candidate } from '../src/core/router';
import { ProviderError, type ChatResponse, type Provider } from '../src/providers/types';

const ok = (text: string): ChatResponse => ({ text, usage: { inputTokens: 1, outputTokens: 1, source: 'api' }, latencyMs: 5, provider: 'openai', model: 'm', simulated: false });
function scripted(steps: (string | ProviderError)[]): Provider & { calls: number } {
  return {
    kind: 'openai',
    label: 'x',
    calls: 0,
    async complete() {
      const s = steps[Math.min(this.calls++, steps.length - 1)];
      if (s instanceof ProviderError) throw s;
      return ok(s);
    },
  };
}
const req = { system: '', messages: [], model: '' };
const noSleep = async () => {};

describe('router: retry, backoff, failover', () => {
  it('retries a rate-limited resident with backoff and succeeds', async () => {
    const p = scripted([new ProviderError('rate_limit', '429'), new ProviderError('rate_limit', '429'), 'done']);
    const waits: number[] = [];
    const r = await route([{ residentId: 'a', provider: p, model: 'm' }], req, { sleep: async (ms) => void waits.push(ms), baseDelayMs: 100 });
    expect(r.response.text).toBe('done');
    expect(waits).toEqual([100, 200]);
    expect(r.failedOver).toBe(false);
  });

  it('honours retry-after over the backoff schedule', async () => {
    const p = scripted([new ProviderError('rate_limit', '429', 429, 1500), 'done']);
    const waits: number[] = [];
    await route([{ residentId: 'a', provider: p, model: 'm' }], req, { sleep: async (ms) => void waits.push(ms) });
    expect(waits).toEqual([1500]);
  });

  it('fails over to the next resident after retries are exhausted', async () => {
    const a = scripted([new ProviderError('outage', '503')]);
    const b = scripted(['backup answer']);
    const r = await route([{ residentId: 'a', provider: a, model: 'm' }, { residentId: 'b', provider: b, model: 'm' }], req, { sleep: noSleep, maxRetries: 2 });
    expect(a.calls).toBe(3);
    expect(r.residentId).toBe('b');
    expect(r.failedOver).toBe(true);
    expect(r.attempts.map((x) => [x.residentId, x.ok])).toEqual([['a', false], ['a', false], ['a', false], ['b', true]]);
  });

  it('does not retry non-retryable errors (bad key) and fails over at once', async () => {
    const a = scripted([new ProviderError('auth', '401')]);
    const b = scripted(['ok']);
    const r = await route([{ residentId: 'a', provider: a, model: 'm' }, { residentId: 'b', provider: b, model: 'm' }], req, { sleep: noSleep });
    expect(a.calls).toBe(1);
    expect(r.residentId).toBe('b');
  });

  it('throws with the full attempt trace when everyone is down', async () => {
    const c: Candidate[] = ['a', 'b'].map((id) => ({ residentId: id, provider: scripted([new ProviderError('outage', '503')]), model: 'm' }));
    const e = await route(c, req, { sleep: noSleep, maxRetries: 1 }).catch((x) => x);
    expect(e.kind).toBe('outage');
    expect(e.attempts).toHaveLength(4);
  });

  it('circuit breaker opens after repeated failures, skips the resident, then half-opens', async () => {
    let now = 0;
    const br = new CircuitBreaker(3, 1000, () => now);
    const a = scripted([new ProviderError('outage', '503')]);
    const b = scripted(['ok']);
    const cands = [{ residentId: 'a', provider: a, model: 'm' }, { residentId: 'b', provider: b, model: 'm' }];
    await route(cands, req, { sleep: noSleep, breaker: br, maxRetries: 5 });
    expect(a.calls).toBe(3); // stopped retrying once the breaker opened
    expect(br.state('a')).toBe('open');
    const r2 = await route(cands, req, { sleep: noSleep, breaker: br });
    expect(r2.attempts[0]).toMatchObject({ residentId: 'a', skipped: 'circuit-open' });
    expect(a.calls).toBe(3);
    now = 1001;
    expect(br.state('a')).toBe('closed');
  });

  it('breaker snapshot reports closed -> open (with cooldown left) -> half-open -> closed', async () => {
    let now = 0;
    const br = new CircuitBreaker(3, 1000, () => now);
    expect(br.snapshot('a')).toMatchObject({ state: 'closed', fails: 0 });
    br.failure('a');
    br.failure('a');
    expect(br.snapshot('a')).toMatchObject({ state: 'closed', fails: 2, threshold: 3 });
    br.failure('a');
    expect(br.snapshot('a')).toMatchObject({ state: 'open', remainingMs: 1000 });
    now = 400;
    expect(br.snapshot('a').remainingMs).toBe(600);
    now = 1001;
    expect(br.snapshot('a').state).toBe('half-open');
    br.success('a');
    expect(br.snapshot('a')).toMatchObject({ state: 'closed', fails: 0 });
  });
});
