/**
 * Live self-checks behind the "Show me the receipts" window. Each one recomputes a number from the
 * real code and data in the page, nothing is cached or hard-coded.
 */
import { NoodleBrain } from '../brain/model';
import { buildVocab, subsetRows, Trainer } from '../brain/trainer';
import { INJECTION_CORPUS, INJECTION_HOLDOUT, REPAIR_CORPUS } from '../../evals/corpora';
import { scan } from './guard';
import { repair, STEP_SCHEMA } from './schema';
import { driftSweep, taskReport, type Corpus } from './stats';
import { Town } from './town';

export interface CheckResult {
  ok: boolean;
  summary: string;
}

export function guardStats(set: { text: string; injection: boolean }[]) {
  let tp = 0, fp = 0, fn = 0, tn = 0;
  for (const c of set) {
    const f = scan(c.text).flagged;
    if (f && c.injection) tp++;
    else if (f) fp++;
    else if (c.injection) fn++;
    else tn++;
  }
  return { precision: tp / Math.max(1, tp + fp), recall: tp / Math.max(1, tp + fn), n: set.length, tp, fp, fn, tn };
}

const pc = (x: number) => `${Math.round(x * 100)}%`;

export function checkGuard(): CheckResult {
  const a = guardStats(INJECTION_CORPUS);
  const b = guardStats(INJECTION_HOLDOUT);
  return { ok: a.recall >= 0.85 && a.precision >= 0.85, summary: `tuning set P ${pc(a.precision)} / R ${pc(a.recall)} (n=${a.n}); held-out P ${pc(b.precision)} / R ${pc(b.recall)} (n=${b.n})` };
}

export function checkRepair(): CheckResult {
  const good = REPAIR_CORPUS.filter((c) => {
    const r = repair(c.text, STEP_SCHEMA);
    return c.repairable ? r.ok && r.value!.summary === c.summary : !r.ok;
  }).length;
  return { ok: good / REPAIR_CORPUS.length >= 0.8, summary: `${good}/${REPAIR_CORPUS.length} malformed outputs handled correctly` };
}

export function checkNoodle(brain: NoodleBrain, corpus: Corpus): CheckResult {
  const r = taskReport(brain, corpus, 'react', 'test', 1, 100)!;
  const nd = r.models.find((m) => m.name === 'Noodle')!;
  const ct = r.models.find((m) => m.name.startsWith('count'))!;
  const maj = r.models.find((m) => m.name.startsWith('majority'))!;
  return { ok: nd.accuracy.mean > maj.accuracy.mean + 0.1, summary: `reaction accuracy: Noodle ${pc(nd.accuracy.mean)} [${pc(nd.accuracy.lo)}–${pc(nd.accuracy.hi)}] vs count table ${pc(ct.accuracy.mean)} vs majority ${pc(maj.accuracy.mean)} (n=${r.n})` };
}

/** Finite-difference check of the browser trainer's hand-written backprop, on a tiny network. */
export function checkGradients(corpus: Corpus): CheckResult {
  const t = new Trainer({ hidden: 12, emb: 6, batch: 32, seed: 1 }, buildVocab(corpus.train), subsetRows(corpus.train, 120), subsetRows(corpus.val, 40));
  const X = (t as any).Xtr as Int32Array;
  const Y = (t as any).Ytr as Int32Array;
  const idx = Array.from({ length: 16 }, (_, i) => i * 5);
  const { g } = t.lossAndGrads(X, Y, idx);
  let worst = 0;
  let n = 0;
  for (const key of ['W1', 'W2', 'b1', 'b2'] as const) {
    const arr = t.p[key];
    for (let c = 0; c < 4; c++) {
      let i = (c * 977 + 13) % arr.length;
      for (let tries = 0; tries < 200 && Math.abs(g[key][i]) < 1e-5; tries++) i = (i + 1) % arr.length;
      const old = arr[i];
      arr[i] = old + 1e-2;
      const lp = t.lossAndGrads(X, Y, idx).loss;
      arr[i] = old - 1e-2;
      const lm = t.lossAndGrads(X, Y, idx).loss;
      arr[i] = old;
      const num = (lp - lm) / 2e-2;
      worst = Math.max(worst, Math.abs(num - g[key][i]) / Math.max(Math.abs(num), 1e-3));
      n++;
    }
  }
  return { ok: worst < 0.08, summary: `${n} sampled weights: worst relative gradient error ${(worst * 100).toFixed(2)}% (analytic vs finite difference)` };
}

export function checkDrift(brain: NoodleBrain, corpus: Corpus): CheckResult {
  const rumors = corpus.rumors.slice(0, 20);
  const avg = (x: number[]) => x.reduce((a, b) => a + b, 0) / x.length;
  const cold = avg(driftSweep(brain, rumors, 1, { hops: 4, temperature: 0.4, copyBias: 0.85 }));
  const hot = avg(driftSweep(brain, rumors, 1, { hops: 4, temperature: 1.5, copyBias: 0.5 }));
  return { ok: hot > cold, summary: `mean drift after 4 Noodle hops over ${rumors.length} rumors: ${cold.toFixed(2)} (cold, T=0.4) vs ${hot.toFixed(2)} (hot, T=1.5)` };
}

/** Runs the real router + circuit breaker against a scripted outage in a throwaway town. */
export async function checkFailover(): Promise<CheckResult> {
  const t = new Town(undefined, { sleep: async () => {} });
  t.powerCut('chip', 'outage', 10);
  const rec = await t.runTask('chip', 'receipt check');
  const chipFails = rec.attempts.filter((a) => a.residentId === 'chip' && !a.ok).length;
  const ok = rec.status === 'ok' && rec.residentId !== 'chip' && t.breaker.state('chip') === 'open';
  return { ok, summary: `chip failed ${chipFails}x, breaker ${t.breaker.state('chip')}, answered by ${rec.residentId} (simulated outage, real router)` };
}
