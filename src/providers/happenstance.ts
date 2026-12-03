import { postJson } from './http';
import { classifyHttpError, ProviderError, type ChatRequest, type ChatResponse, type FetchLike, type Provider } from './types';

/**
 * Happenstance people-search adapter, following the public API docs
 * (developer.happenstance.ai): POST /v1/search, then poll GET /v1/search/{id}
 * until status is COMPLETED. It is a search API, not a chat model, so the
 * resident's "answer" is a formatted list of people. Whether the API allows
 * direct browser calls (CORS) has not been verified; if it does not, use the
 * paste-in fallback for this resident.
 */
export interface HappenstanceOptions {
  apiKey: string;
  baseUrl?: string;
  fetchFn?: FetchLike;
  pollMs?: number;
  maxPolls?: number;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
}

export class HappenstanceProvider implements Provider {
  kind = 'happenstance' as const;
  label = 'Happenstance (people search API)';
  constructor(private o: HappenstanceOptions) {}

  async complete(req: ChatRequest, signal?: AbortSignal): Promise<ChatResponse> {
    if (!this.o.apiKey) throw new ProviderError('auth', 'No API key set for Happenstance');
    const fetchFn = this.o.fetchFn ?? ((u, i) => fetch(u, i));
    const base = (this.o.baseUrl ?? 'https://api.happenstance.ai').replace(/\/+$/, '');
    const now = this.o.now ?? (() => performance.now());
    const sleep = this.o.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
    const t0 = now();
    const query = String(req.meta?.searchText ?? req.messages[req.messages.length - 1]?.content ?? '').slice(0, 500);
    const auth = { authorization: `Bearer ${this.o.apiKey}` };
    const created = await postJson(fetchFn, `${base}/v1/search`, auth, { text: query, include_my_connections: true }, { signal });
    const id: string = created?.id;
    if (!id) throw new ProviderError('bad_request', 'Happenstance did not return a search id');
    let data: any = null;
    for (let i = 0; i < (this.o.maxPolls ?? 12); i++) {
      await sleep(i === 0 ? 0 : this.o.pollMs ?? 5000);
      if (signal?.aborted) throw new ProviderError('cancelled', 'Cancelled');
      let res: Response;
      try {
        res = await fetchFn(`${base}/v1/search/${encodeURIComponent(id)}`, { headers: auth, signal });
      } catch (e) {
        throw new ProviderError('network', `Network error: ${(e as Error).message}`);
      }
      const body = await res.text();
      if (!res.ok) throw classifyHttpError(res.status, body, res.headers.get('retry-after'));
      data = JSON.parse(body);
      if (data?.status === 'COMPLETED') break;
      if (data?.status === 'FAILED') throw new ProviderError('outage', 'Happenstance search failed');
    }
    if (data?.status !== 'COMPLETED') throw new ProviderError('timeout', 'Happenstance search still running; open it on happenstance.ai');
    const people: any[] = Array.isArray(data.results) ? data.results : [];
    const text = people.length
      ? people
          .slice(0, 8)
          .map((p, i) => `${i + 1}. ${p.name ?? 'Unknown'} - ${[p.current_title, p.current_company].filter(Boolean).join(' at ')}${p.summary ? `: ${String(p.summary).slice(0, 160)}` : ''}`)
          .join('\n')
      : 'No matches in your uploaded connections for that search.';
    return {
      text,
      usage: { inputTokens: 0, outputTokens: 0, source: 'api' },
      credits: 2, // per the public docs: 2 credits per completed search
      latencyMs: Math.round(now() - t0),
      provider: 'happenstance',
      model: 'happenstance-search',
      simulated: false,
    };
  }
}
