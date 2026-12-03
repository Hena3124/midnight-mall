import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { mulberry32, NoodleBrain } from '../src/brain/model';
import { retell } from '../src/brain/relay';
import { drift, wordDiff } from '../src/core/drift';

const weights = JSON.parse(readFileSync(new URL('../public/brain/noodle.json', import.meta.url), 'utf8'));
const fixture = JSON.parse(readFileSync(new URL('./fixtures/parity.json', import.meta.url), 'utf8'));
const brain = new NoodleBrain(weights);

describe('Noodle inference parity (TypeScript vs Python)', () => {
  it('next-token probabilities match the numpy model', () => {
    fixture.contexts.forEach((ctx: string[], i: number) => {
      const p = brain.probs(ctx);
      const ref: number[] = fixture.probs[i];
      let maxDiff = 0;
      ref.forEach((v, j) => (maxDiff = Math.max(maxDiff, Math.abs(v - p[j]))));
      expect(maxDiff).toBeLessThan(1e-5);
    });
  });

  it('seeded copy-or-mutate retelling produces identical text and drift', () => {
    for (const r of fixture.retells) {
      const out = retell(brain, r.rumor, { temperature: r.temp, copyBias: 0.8, seed: r.seed });
      expect(out).toBe(r.out);
      const d = drift(r.rumor, out);
      expect(d.drift).toBeCloseTo(r.drift.drift, 10);
      expect(d.retention).toBeCloseTo(r.drift.retention, 10);
    }
  });

  it('shares the PRNG with Python', () => {
    const r = mulberry32(42);
    expect([r(), r(), r()].map((x) => x.toFixed(10))).toEqual(['0.6011037519', '0.4482905590', '0.8524657935']);
  });
});

describe('Noodle behaviour', () => {
  it('classifies reactions over a fixed label set and the distribution sums to 1', () => {
    const out = brain.classify(['<react>', 'glitch', 'karaoke', ':'], ['calm', 'gasp', 'laugh', 'panic', 'shrug']);
    expect(out.reduce((a, b) => a + b.p, 0)).toBeCloseTo(1, 6);
    expect(out[0].label).toBe('laugh');
  });

  it('generates gossip deterministically for a seed', () => {
    const a = brain.gossip('static', 'chip', 'blackout', mulberry32(7));
    const b = brain.gossip('static', 'chip', 'blackout', mulberry32(7));
    expect(a).toBe(b);
    expect(a.length).toBeGreaterThan(10);
  });

  it('temperature flattens the distribution', () => {
    const ctx = ['<gossip>', 'chip', 'static', 'sale', ':'];
    const cold = brain.topK(ctx, 1, 0.3)[0].p;
    const hot = brain.topK(ctx, 1, 2)[0].p;
    expect(cold).toBeGreaterThan(hot);
  });
});

describe('drift metric', () => {
  it('is zero for an unchanged rumor and grows with mutation', () => {
    expect(drift('a b c', 'a b c').drift).toBe(0);
    const d = drift('chip said 12 pagers vanished', 'static said 99 stickers vanished');
    expect(d.lost).toEqual(expect.arrayContaining(['12', 'chip', 'pagers']));
    expect(d.added).toEqual(expect.arrayContaining(['99', 'static', 'stickers']));
  });
  it('wordDiff marks swaps', () => {
    const ops = wordDiff('chip said 12 pagers', 'chip said 20 pagers');
    expect(ops.filter((o) => o.op !== 'same').map((o) => o.w)).toEqual(['12', '20']);
  });
});
