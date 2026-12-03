import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { NoodleBrain } from '../src/brain/model';
import { bootstrapCI, driftSweep, macroF1, meanCI, perplexity, taskReport, type Corpus } from '../src/core/stats';

const corpus: Corpus = JSON.parse(readFileSync('public/brain/corpus.json', 'utf8'));
const brain = new NoodleBrain(JSON.parse(readFileSync('public/brain/noodle.json', 'utf8')));
const pyEval = JSON.parse(readFileSync('ml/results/eval.json', 'utf8'));

describe('stats helpers', () => {
  it('bootstrap interval brackets the mean and shrinks with n', () => {
    const mk = (n: number) => {
      const v = Array.from({ length: n }, (_, i) => (i % 2 ? 1 : 0));
      return bootstrapCI(n, (idx) => idx.reduce((a, i) => a + v[i], 0) / idx.length, 1, 300);
    };
    const small = mk(40);
    const big = mk(4000);
    expect(small.lo).toBeLessThanOrEqual(small.mean);
    expect(small.hi).toBeGreaterThanOrEqual(small.mean);
    expect(big.hi - big.lo).toBeLessThan((small.hi - small.lo) / 4);
  });
  it('bootstrap is reproducible per seed and differs across seeds', () => {
    const v = Array.from({ length: 200 }, (_, i) => (i * 7) % 3 === 0 ? 1 : 0);
    const f = (s: number) => bootstrapCI(200, (idx) => idx.reduce((a, i) => a + v[i], 0) / idx.length, s, 200);
    expect(f(4)).toEqual(f(4));
    expect(f(4).lo).not.toBe(f(5).lo);
  });
  it('t-interval across runs', () => {
    const ci = meanCI([0.5, 0.6, 0.55]);
    expect(ci.mean).toBeCloseTo(0.55, 6);
    expect(ci.hi - ci.mean).toBeCloseTo((4.303 * 0.05) / Math.sqrt(3), 4);
  });
  it('macro F1 of perfect predictions is 1', () => {
    expect(macroF1(['a', 'b', 'a'], ['a', 'b', 'a'], ['a', 'b'])).toBe(1);
  });
});

describe('browser eval of the shipped Noodle matches the Python evaluation', () => {
  it('baselines reproduce ml/evaluate.py exactly', () => {
    const r = taskReport(brain, corpus, 'react', 'test', 1, 50)!;
    const py = pyEval.tasks['react/test'];
    const m = Object.fromEntries(r.models.map((x) => [x.name, x]));
    expect(m['majority class'].accuracy.mean).toBeCloseTo(py['majority class'].accuracy, 3);
    expect(m['count table (backoff)'].accuracy.mean).toBeCloseTo(py['count table (backoff)'].accuracy, 3);
    expect(r.n).toBe(py['majority class'].n);
  });
  it('shipped Noodle accuracy is in the range Python reported across seeds', () => {
    const r = taskReport(brain, corpus, 'react', 'test', 1, 50)!;
    const nd = r.models.find((x) => x.name === 'Noodle')!;
    const py = pyEval.tasks['react/test']['Noodle (MLP, from scratch)'];
    expect(Math.abs(nd.accuracy.mean - py.accuracy)).toBeLessThan(0.04);
  });
  it('perplexity on a test slice is near the reported test perplexity', () => {
    const ppl = perplexity(brain, corpus.test, 150);
    expect(ppl).toBeGreaterThan(1.5);
    expect(ppl).toBeLessThan(pyEval.lm['Noodle (MLP, from scratch)'].test_ppl * 1.4);
  });
  it('drift sweep is deterministic and higher at high temperature', () => {
    const rumors = corpus.rumors.slice(0, 12);
    const a = driftSweep(brain, rumors, 3, { hops: 4, temperature: 0.4, copyBias: 0.8 });
    expect(driftSweep(brain, rumors, 3, { hops: 4, temperature: 0.4, copyBias: 0.8 })).toEqual(a);
    const hot = driftSweep(brain, rumors, 3, { hops: 4, temperature: 1.5, copyBias: 0.5 });
    const avg = (x: number[]) => x.reduce((p, q) => p + q, 0) / x.length;
    expect(avg(hot)).toBeGreaterThan(avg(a));
  });
});
