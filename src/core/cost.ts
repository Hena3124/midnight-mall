import type { Usage } from '../providers/types';

/** Example rates in USD per 1M tokens. These are placeholders, not real pricing: set yours in Settings. */
export interface Rate {
  inputPerM: number;
  outputPerM: number;
}

export const EXAMPLE_RATES: Record<string, Rate> = {
  anthropic: { inputPerM: 3, outputPerM: 15 },
  openai: { inputPerM: 0.15, outputPerM: 0.6 },
  xai: { inputPerM: 3, outputPerM: 15 },
  custom: { inputPerM: 0, outputPerM: 0 },
  happenstance: { inputPerM: 0, outputPerM: 0 },
  paste: { inputPerM: 0, outputPerM: 0 },
  sim: { inputPerM: 0, outputPerM: 0 },
};

export function costUsd(u: Usage, r: Rate): number {
  return (u.inputTokens * r.inputPerM + u.outputTokens * r.outputPerM) / 1_000_000;
}

export interface LedgerRow {
  residentId: string;
  calls: number;
  failures: number;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
  credits: number;
  latencyMsTotal: number;
  estimatedCalls: number;
  simulatedCalls: number;
}

export class Ledger {
  rows = new Map<string, LedgerRow>();
  row(id: string): LedgerRow {
    let r = this.rows.get(id);
    if (!r) {
      r = { residentId: id, calls: 0, failures: 0, inputTokens: 0, outputTokens: 0, costUsd: 0, credits: 0, latencyMsTotal: 0, estimatedCalls: 0, simulatedCalls: 0 };
      this.rows.set(id, r);
    }
    return r;
  }
  record(id: string, u: Usage, rate: Rate, latencyMs: number, simulated: boolean, credits = 0) {
    const r = this.row(id);
    r.calls++;
    r.inputTokens += u.inputTokens;
    r.outputTokens += u.outputTokens;
    r.costUsd += costUsd(u, rate);
    r.credits += credits;
    r.latencyMsTotal += latencyMs;
    if (u.source === 'estimated') r.estimatedCalls++;
    if (simulated) r.simulatedCalls++;
  }
  fail(id: string) {
    this.row(id).failures++;
  }
  totals() {
    const t = { calls: 0, inputTokens: 0, outputTokens: 0, costUsd: 0, failures: 0, credits: 0 };
    for (const r of this.rows.values()) {
      t.calls += r.calls;
      t.inputTokens += r.inputTokens;
      t.outputTokens += r.outputTokens;
      t.costUsd += r.costUsd;
      t.failures += r.failures;
      t.credits += r.credits;
    }
    return t;
  }
}
