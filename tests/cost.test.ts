import { describe, expect, it } from 'vitest';
import { costUsd, Ledger } from '../src/core/cost';
import { SAMPLE_FINANCE, ungroundedNumbers, variances } from '../src/data/samples';

describe('token and cost accounting', () => {
  it('computes cost per million tokens', () => {
    expect(costUsd({ inputTokens: 1_000_000, outputTokens: 500_000, source: 'api' }, { inputPerM: 3, outputPerM: 15 })).toBeCloseTo(10.5);
  });
  it('ledger aggregates per resident and tracks estimated/simulated calls', () => {
    const l = new Ledger();
    l.record('chip', { inputTokens: 100, outputTokens: 50, source: 'api' }, { inputPerM: 1, outputPerM: 2 }, 300, false);
    l.record('chip', { inputTokens: 10, outputTokens: 5, source: 'estimated' }, { inputPerM: 1, outputPerM: 2 }, 100, true);
    l.record('rolo', { inputTokens: 0, outputTokens: 0, source: 'api' }, { inputPerM: 0, outputPerM: 0 }, 900, false, 2);
    l.fail('chip');
    const c = l.row('chip');
    expect([c.calls, c.inputTokens, c.outputTokens, c.estimatedCalls, c.simulatedCalls, c.failures]).toEqual([2, 110, 55, 1, 1, 1]);
    expect(c.costUsd).toBeCloseTo((110 * 1 + 55 * 2) / 1e6, 12);
    expect(l.totals()).toMatchObject({ calls: 3, credits: 2, failures: 1 });
  });
});

describe('finance sample: variances in code, grounding check', () => {
  it('computes variances and flags lines over 10%', () => {
    const v = variances(SAMPLE_FINANCE);
    expect(v.find((x) => x.line === 'Paid ads')).toMatchObject({ diff: 7200, pct: 18, flag: true });
    expect(v.find((x) => x.line === 'Software')!.flag).toBe(false);
    expect(v.filter((x) => x.flag).map((x) => x.line)).toEqual(['Paid ads', 'Events', 'Contractors']);
  });
  it('flags numbers that are not in the data', () => {
    expect(ungroundedNumbers('Paid ads over by 7,200 (18%), events under by 5200', [7200, 18, -5200])).toEqual([]);
    expect(ungroundedNumbers('Paid ads over by 9,000', [7200])).toEqual(['9,000']);
  });
});
