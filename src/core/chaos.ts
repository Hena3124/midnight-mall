import { ProviderError, type ChatRequest, type ChatResponse, type Provider } from '../providers/types';

/**
 * Glitch's toolbox. Wraps a provider and injects failures on purpose:
 *  - blackout: outage (HTTP 503 style) or rate limit (429) for the next N calls
 *  - gremlin: corrupts the next N responses so schema validation and repair kick in
 */
export type Fault = { type: 'outage' | 'rate_limit'; remaining: number } | { type: 'gremlin'; remaining: number };

export class ChaosController {
  private faults = new Map<string, Fault[]>();
  listeners: (() => void)[] = [];
  inject(residentId: string, f: Fault) {
    const list = this.faults.get(residentId) ?? [];
    list.push(f);
    this.faults.set(residentId, list);
    this.emit();
  }
  clear(residentId?: string) {
    if (residentId) this.faults.delete(residentId);
    else this.faults.clear();
    this.emit();
  }
  active(residentId: string): Fault[] {
    return (this.faults.get(residentId) ?? []).filter((f) => f.remaining > 0);
  }
  /** Consume one unit of the first matching fault type. */
  take(residentId: string, types: Fault['type'][]): Fault | null {
    const f = this.active(residentId).find((x) => types.includes(x.type));
    if (!f) return null;
    f.remaining--;
    this.emit();
    return f;
  }
  private emit() {
    for (const l of this.listeners) l();
  }
}

export function corrupt(text: string, seed: number): string {
  // Typical ways model output breaks: prose around JSON, code fences, single quotes,
  // trailing commas, numbers as strings, truncation.
  const variants = [
    (t: string) => `Sure!! Here you go:\n\`\`\`json\n${t}\n\`\`\`\nHope that helps!`,
    (t: string) => t.replace(/"/g, "'").replace(/}$/, ',}'),
    (t: string) => t.replace(/("confidence":\s*)([\d.]+)/, '$1"$2"').slice(0, -1),
    (t: string) => t.replace(/"(\w+)":/g, '$1:'),
  ];
  return variants[seed % variants.length](text);
}

export class ChaosProvider implements Provider {
  kind: Provider['kind'];
  label: string;
  private n = 0;
  constructor(private inner: Provider, private residentId: string, private chaos: ChaosController) {
    this.kind = inner.kind;
    this.label = inner.label;
  }
  async complete(req: ChatRequest, signal?: AbortSignal): Promise<ChatResponse> {
    const f = this.chaos.take(this.residentId, ['outage', 'rate_limit']);
    if (f?.type === 'outage') throw new ProviderError('outage', 'Blackout at this shop (simulated 503)', 503);
    if (f?.type === 'rate_limit') throw new ProviderError('rate_limit', 'Too many requests (simulated 429)', 429, 50);
    const res = await this.inner.complete(req, signal);
    if (this.chaos.take(this.residentId, ['gremlin'])) return { ...res, text: corrupt(res.text, this.n++) };
    return res;
  }
}
