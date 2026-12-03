import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../src/brain/model';
import { buildVocab, makeExamples, subsetRows, Trainer } from '../src/brain/trainer';

const corpus = JSON.parse(readFileSync('public/brain/corpus.json', 'utf8'));
const vocab = buildVocab(corpus.train);
const small = () => new Trainer({ hidden: 16, emb: 8, batch: 64, lr: 5e-3, seed: 3 }, vocab, subsetRows(corpus.train, 400), subsetRows(corpus.val, 100));

describe('live trainer (hand-written backprop in TypeScript)', () => {
  it('builds the same vocabulary size as the shipped checkpoint', () => {
    const shipped = JSON.parse(readFileSync('public/brain/noodle.json', 'utf8'));
    expect(vocab.length).toBe(shipped.vocab.length);
    expect(vocab).toEqual(shipped.vocab);
  });

  it('the corpus is shuffled so the data-size slider gives a representative subset', () => {
    const kinds = new Set((corpus.train as string[]).slice(0, 500).map((r) => r.split(' ')[0]));
    expect(kinds).toEqual(new Set(['<gossip>', '<react>', '<bond>']));
  });

  it('left-pads windows like the Python trainer', () => {
    const stoi = new Map(vocab.map((w, i) => [w, i]));
    const { X, Y } = makeExamples(['<gossip> chip static'], stoi, 6);
    expect(X.length).toBe(12);
    expect(Array.from(X.slice(0, 6))).toEqual([0, 0, 0, 0, 0, stoi.get('<gossip>')]);
    expect(Y[1]).toBe(stoi.get('static'));
  });

  it('analytic gradients match finite differences', () => {
    const t = small();
    const X = (t as any).Xtr as Int32Array;
    const Y = (t as any).Ytr as Int32Array;
    const idx = Array.from({ length: 24 }, (_, i) => i * 3);
    // run in float64-ish: perturb a handful of parameters per tensor
    const { g } = t.lossAndGrads(X, Y, idx);
    const eps = 1e-2;
    const rnd = mulberry32(5);
    for (const key of ['E', 'W1', 'b1', 'W2', 'b2'] as const) {
      const arr = t.p[key];
      let checked = 0;
      while (checked < 6) {
        const i = Math.floor(rnd() * arr.length);
        if (Math.abs(g[key][i]) < 1e-5) continue; // skip untouched embedding rows
        const old = arr[i];
        arr[i] = old + eps;
        const lp = t.lossAndGrads(X, Y, idx).loss;
        arr[i] = old - eps;
        const lm = t.lossAndGrads(X, Y, idx).loss;
        arr[i] = old;
        const num = (lp - lm) / (2 * eps);
        expect(Math.abs(num - g[key][i])).toBeLessThan(0.05 * Math.max(Math.abs(num), 1e-3) + 2e-3);
        checked++;
      }
    }
  });

  it('learns: validation loss falls well below the uniform baseline', () => {
    const t = small();
    const v0 = t.valLoss();
    expect(v0).toBeGreaterThan(Math.log(vocab.length) * 0.9); // untrained is about ln(V)
    for (let i = 0; i < 300; i++) t.train1();
    const v1 = t.valLoss();
    expect(v1).toBeLessThan(v0 * 0.6);
  });

  it('is deterministic for a fixed seed', () => {
    const a = small();
    const b = small();
    for (let i = 0; i < 20; i++) {
      expect(a.train1().loss).toBeCloseTo(b.train1().loss, 6);
    }
  });

  it('exports weights the inference engine can run', () => {
    const t = small();
    for (let i = 0; i < 60; i++) t.train1();
    const brain = t.toBrain();
    const p = brain.probs(['<react>', 'chip', 'blackout', ':']);
    expect(p.length).toBe(vocab.length);
    expect(Array.from(p).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 5);
    expect(brain.meta.trainedInBrowser).toBe(true);
  });
});
