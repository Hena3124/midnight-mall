import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { RECEIPTS } from '../src/data/receipts';
import { checkDrift, checkFailover, checkGradients, checkGuard, checkNoodle, checkRepair } from '../src/core/checks';
import { NoodleBrain } from '../src/brain/model';
import type { Corpus } from '../src/core/stats';

describe('receipts point at real evidence', () => {
  it('every referenced file exists and every referenced test title is in that file', () => {
    for (const r of RECEIPTS) {
      expect(r.evidence.length, r.id).toBeGreaterThan(0);
      for (const e of r.evidence) {
        expect(existsSync(e.file), `${r.id}: ${e.file}`).toBe(true);
        if (e.test) expect(readFileSync(e.file, 'utf8').includes(e.test), `${r.id}: "${e.test}" in ${e.file}`).toBe(true);
      }
    }
  });
  it('receipt ids are unique', () => {
    expect(new Set(RECEIPTS.map((r) => r.id)).size).toBe(RECEIPTS.length);
  });
});

describe('live checks recompute real numbers and pass', () => {
  const corpus: Corpus = JSON.parse(readFileSync('public/brain/corpus.json', 'utf8'));
  const brain = new NoodleBrain(JSON.parse(readFileSync('public/brain/noodle.json', 'utf8')));
  it('guard + repair', () => {
    expect(checkGuard().ok).toBe(true);
    expect(checkRepair().ok).toBe(true);
  });
  it('noodle vs baselines, gradients, drift', () => {
    expect(checkNoodle(brain, corpus).ok).toBe(true);
    expect(checkGradients(corpus).ok).toBe(true);
    expect(checkDrift(brain, corpus).ok).toBe(true);
  });
  it('failover', async () => {
    const r = await checkFailover();
    expect(r.ok).toBe(true);
  });
});
