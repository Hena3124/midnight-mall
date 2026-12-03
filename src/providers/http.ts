import { classifyHttpError, ProviderError, type FetchLike } from './types';

/** POST JSON with a timeout; maps HTTP and network failures to ProviderError. */
export async function postJson(
  fetchFn: FetchLike,
  url: string,
  headers: Record<string, string>,
  body: unknown,
  opts: { timeoutMs?: number; signal?: AbortSignal } = {},
): Promise<any> {
  const ctrl = new AbortController();
  const timeoutMs = opts.timeoutMs ?? 60_000;
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    ctrl.abort();
  }, timeoutMs);
  const onAbort = () => ctrl.abort();
  opts.signal?.addEventListener('abort', onAbort);
  let res: Response;
  try {
    res = await fetchFn(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...headers },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
  } catch (e) {
    if (timedOut) throw new ProviderError('timeout', `No response after ${timeoutMs} ms`);
    if (opts.signal?.aborted) throw new ProviderError('cancelled', 'Cancelled');
    throw new ProviderError('network', `Network error: ${(e as Error).message}`);
  } finally {
    clearTimeout(timer);
    opts.signal?.removeEventListener('abort', onAbort);
  }
  const text = await res.text();
  if (!res.ok) throw classifyHttpError(res.status, text, res.headers.get('retry-after'));
  try {
    return JSON.parse(text);
  } catch {
    throw new ProviderError('bad_request', `Provider returned non-JSON: ${text.slice(0, 120)}`, res.status);
  }
}
