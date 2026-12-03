import { estimateTokens, ProviderError, type ChatRequest, type ChatResponse, type Provider } from './types';

/**
 * For tools with no public API we have verified. The resident shows the prompt,
 * opens the tool's own site, and waits for you to paste its answer back.
 * Nothing is automated against the tool itself.
 */
export interface PasteTicket {
  id: string;
  residentId: string;
  toolName: string;
  toolUrl: string;
  prompt: string;
  resolve: (text: string) => void;
  reject: (err: Error) => void;
}

type Listener = (tickets: PasteTicket[]) => void;

export class PasteBroker {
  private tickets: PasteTicket[] = [];
  private listeners: Listener[] = [];
  private n = 0;

  open(t: Omit<PasteTicket, 'id' | 'resolve' | 'reject'>): Promise<string> {
    return new Promise((resolve, reject) => {
      const ticket: PasteTicket = {
        ...t,
        id: `paste-${++this.n}`,
        resolve: (text) => {
          this.remove(ticket.id);
          resolve(text);
        },
        reject: (err) => {
          this.remove(ticket.id);
          reject(err);
        },
      };
      this.tickets.push(ticket);
      this.emit();
    });
  }
  pending(): PasteTicket[] {
    return [...this.tickets];
  }
  subscribe(l: Listener): () => void {
    this.listeners.push(l);
    return () => (this.listeners = this.listeners.filter((x) => x !== l));
  }
  private remove(id: string) {
    this.tickets = this.tickets.filter((t) => t.id !== id);
    this.emit();
  }
  private emit() {
    for (const l of this.listeners) l(this.pending());
  }
}

export class PasteInProvider implements Provider {
  kind = 'paste' as const;
  label: string;
  constructor(
    private broker: PasteBroker,
    private residentId: string,
    private toolName: string,
    private toolUrl: string,
    private now: () => number = () => performance.now(),
  ) {
    this.label = `${toolName} (paste-in)`;
  }

  async complete(req: ChatRequest, signal?: AbortSignal): Promise<ChatResponse> {
    const t0 = this.now();
    const prompt = `${req.system}\n\n${req.messages.map((m) => m.content).join('\n\n')}`;
    const p = this.broker.open({ residentId: this.residentId, toolName: this.toolName, toolUrl: this.toolUrl, prompt });
    const text = await new Promise<string>((resolve, reject) => {
      signal?.addEventListener('abort', () => reject(new ProviderError('cancelled', 'Cancelled')));
      p.then(resolve, reject);
    });
    if (!text.trim()) throw new ProviderError('bad_request', 'Empty paste');
    return {
      text,
      usage: { inputTokens: estimateTokens(prompt), outputTokens: estimateTokens(text), source: 'estimated' },
      latencyMs: Math.round(this.now() - t0),
      provider: 'paste',
      model: this.toolName,
      simulated: false,
    };
  }
}
