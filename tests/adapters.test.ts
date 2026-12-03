import { describe, expect, it, vi } from 'vitest';
import { AnthropicProvider } from '../src/providers/anthropic';
import { HappenstanceProvider } from '../src/providers/happenstance';
import { OpenAICompatProvider } from '../src/providers/openaiCompat';
import { PasteBroker, PasteInProvider } from '../src/providers/paste';
import { ProviderError } from '../src/providers/types';

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) => new Response(JSON.stringify(body), { status, headers });
const req = { system: 'sys', messages: [{ role: 'user' as const, content: 'hi' }], model: 'm-1' };

describe('OpenAI-compatible adapter (OpenAI, xAI, custom)', () => {
  it('sends a chat completions request and reads API usage', async () => {
    const fetchFn = vi.fn(async (_u: string, _i?: RequestInit) => json({ model: 'm-1', choices: [{ message: { content: 'hello' } }], usage: { prompt_tokens: 11, completion_tokens: 3 } }));
    const p = new OpenAICompatProvider({ kind: 'xai', label: 'xAI', baseUrl: 'https://api.x.ai/v1/', apiKey: 'k', fetchFn });
    const r = await p.complete(req);
    const [url, init] = fetchFn.mock.calls[0];
    expect(url).toBe('https://api.x.ai/v1/chat/completions');
    expect((init!.headers as Record<string, string>).authorization).toBe('Bearer k');
    const body = JSON.parse(String(init!.body));
    expect(body.messages[0]).toEqual({ role: 'system', content: 'sys' });
    expect(r).toMatchObject({ text: 'hello', usage: { inputTokens: 11, outputTokens: 3, source: 'api' }, simulated: false, provider: 'xai' });
  });

  it('falls back to estimated usage when the API returns none', async () => {
    const p = new OpenAICompatProvider({ kind: 'custom', label: 'c', baseUrl: 'http://x/v1', apiKey: '', fetchFn: async () => json({ choices: [{ message: { content: 'abcd' } }] }) });
    expect((await p.complete(req)).usage.source).toBe('estimated');
  });

  it('maps 429 with retry-after to a retryable rate_limit error', async () => {
    const p = new OpenAICompatProvider({ kind: 'openai', label: 'o', baseUrl: 'http://x', apiKey: 'k', fetchFn: async () => new Response('slow down', { status: 429, headers: { 'retry-after': '2' } }) });
    const e = await p.complete(req).catch((x) => x);
    expect(e).toBeInstanceOf(ProviderError);
    expect(e.kind).toBe('rate_limit');
    expect(e.retryable).toBe(true);
    expect(e.retryAfterMs).toBe(2000);
  });

  it('maps 401 to a non-retryable auth error and 503 to outage', async () => {
    const mk = (s: number) => new OpenAICompatProvider({ kind: 'openai', label: 'o', baseUrl: 'http://x', apiKey: 'k', fetchFn: async () => new Response('x', { status: s }) });
    const a = await mk(401).complete(req).catch((x) => x);
    const b = await mk(503).complete(req).catch((x) => x);
    expect([a.kind, a.retryable]).toEqual(['auth', false]);
    expect([b.kind, b.retryable]).toEqual(['outage', true]);
  });

  it('refuses to call without a key', async () => {
    const fetchFn = vi.fn();
    const p = new OpenAICompatProvider({ kind: 'openai', label: 'o', baseUrl: 'http://x', apiKey: '', fetchFn });
    await expect(p.complete(req)).rejects.toMatchObject({ kind: 'auth' });
    expect(fetchFn).not.toHaveBeenCalled();
  });
});

describe('Anthropic adapter', () => {
  it('sends the browser-access header, system field, and reads usage', async () => {
    const fetchFn = vi.fn(async (_u: string, _i?: RequestInit) => json({ model: 'claude-x', content: [{ type: 'text', text: 'a' }, { type: 'text', text: 'b' }], usage: { input_tokens: 9, output_tokens: 2 } }));
    const r = await new AnthropicProvider({ apiKey: 'sk', fetchFn }).complete(req);
    const [url, init] = fetchFn.mock.calls[0];
    const h = init!.headers as Record<string, string>;
    expect(url).toBe('https://api.anthropic.com/v1/messages');
    expect(h['anthropic-dangerous-direct-browser-access']).toBe('true');
    expect(h['x-api-key']).toBe('sk');
    expect(h['anthropic-version']).toBe('2023-06-01');
    expect(JSON.parse(String(init!.body)).system).toBe('sys');
    expect(r).toMatchObject({ text: 'ab', usage: { inputTokens: 9, outputTokens: 2, source: 'api' }, model: 'claude-x' });
  });
});

describe('Happenstance adapter', () => {
  it('creates a search, polls until COMPLETED, and formats people', async () => {
    const calls: string[] = [];
    const fetchFn = vi.fn(async (u: string, i?: RequestInit) => {
      calls.push(`${i?.method ?? 'GET'} ${u}`);
      if (i?.method === 'POST') return json({ id: 's1', url: 'https://happenstance.ai/search/s1' });
      return calls.length < 4 ? json({ id: 's1', status: 'RUNNING' }) : json({ id: 's1', status: 'COMPLETED', results: [{ name: 'Ada', current_title: 'Head of L&D', current_company: 'Lumen', summary: 'Runs training.' }] });
    });
    const r = await new HappenstanceProvider({ apiKey: 'h', fetchFn, sleep: async () => {} }).complete(req);
    expect(calls[0]).toBe('POST https://api.happenstance.ai/v1/search');
    expect(calls.slice(1).every((c) => c === 'GET https://api.happenstance.ai/v1/search/s1')).toBe(true);
    expect(r.text).toContain('Ada - Head of L&D at Lumen');
    expect(r.credits).toBe(2);
  });
});

describe('Paste-in adapter', () => {
  it('waits for the pasted answer and estimates usage', async () => {
    const broker = new PasteBroker();
    const p = new PasteInProvider(broker, 'dash', 'Instinct', 'https://app.instinct.com');
    const pending = p.complete(req);
    const [t] = broker.pending();
    expect(t.toolUrl).toBe('https://app.instinct.com');
    expect(t.prompt).toContain('hi');
    t.resolve('Booked it.');
    const r = await pending;
    expect(r).toMatchObject({ text: 'Booked it.', provider: 'paste', simulated: false, usage: { source: 'estimated' } });
    expect(broker.pending()).toHaveLength(0);
  });
});
