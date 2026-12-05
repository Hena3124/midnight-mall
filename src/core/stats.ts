/**
 * Small statistics + evaluation helpers used by the in-browser eval runner.
 * Everything here is computed from the corpus and the model weights, nothing is hard-coded.
 */
import { mulberry32, type NoodleBrain } from '../brain/model';
import { retell } from '../brain/relay';
import { drift } from './drift';

export interface Interval {
  mean: number;
  lo: number;
  hi: number;
  n: number;
}

// two-sided 97.5% Student-t quantiles for small df (used for seed-to-seed intervals)
const T975 = [0, 12.706, 4.303, 3.182, 2.776, 2.571, 2.447, 2.365, 2.306, 2.262, 2.228];
export function tCritical(df: number): number {
  return df <= 0 ? 0 : df < T975.length ? T975[df] : 1.96;
}

/** Mean with a 95% t-interval across independent runs (e.g. different training seeds). */
export function meanCI(xs: number[]): Interval {
  const n = xs.length;
  const mean = xs.reduce((a, b) => a + b, 0) / Math.max(1, n);
  if (n < 2) return { mean, lo: mean, hi: mean, n };
  const sd = Math.sqrt(xs.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1));
  const half = (tCritical(n - 1) * sd) / Math.sqrt(n);
  return { mean, lo: mean - half, hi: mean + half, n };
}

/** Percentile bootstrap over items. `stat` receives a resampled index list. */
export function bootstrapCI(n: number, stat: (idx: number[]) => number, seed: number, B = 400): Interval {
  const rnd = mulberry32(seed);
  const all = Array.from({ length: n }, (_, i) => i);
  const vals: number[] = [];
  for (let b = 0; b < B; b++) {
    const idx = all.map(() => Math.floor(rnd() * n));
    vals.push(stat(idx));
  }
  vals.sort((a, b) => a - b);
  return { mean: stat(all), lo: vals[Math.floor(0.025 * B)], hi: vals[Math.ceil(0.975 * B) - 1], n };
}

/**
 * Paired bootstrap difference of means: `a[i]` and `b[i]` must come from the same trial
 * (e.g. the same rumor and seed run through two different routes), so each resample compares
 * like with like. Mirrors the diffVsCount pattern in taskReport below.
 */
export function diffCI(a: number[], b: number[], seed: number, B = 1000): Interval {
  const n = Math.min(a.length, b.length);
  return bootstrapCI(
    n,
    (idx) => {
      let sa = 0;
      let sb = 0;
      for (const i of idx) {
        sa += a[i];
        sb += b[i];
      }
      return sa / idx.length - sb / idx.length;
    },
    seed,
    B,
  );
}

export function macroF1(y: string[], yhat: string[], labels: string[]): number {
  let tot = 0;
  for (const l of labels) {
    let tp = 0, fp = 0, fn = 0;
    for (let i = 0; i < y.length; i++) {
      if (y[i] === l && yhat[i] === l) tp++;
      else if (y[i] !== l && yhat[i] === l) fp++;
      else if (y[i] === l && yhat[i] !== l) fn++;
    }
    const p = tp + fp ? tp / (tp + fp) : 0;
    const r = tp + fn ? tp / (tp + fn) : 0;
    tot += p + r ? (2 * p * r) / (p + r) : 0;
  }
  return tot / labels.length;
}

export interface LabelRow {
  tokens: string; // prefix, e.g. "<react> chip sale :"
  label: string;
}
export interface Corpus {
  react_labels: string[];
  bond_labels: string[];
  train: string[];
  val: string[];
  test: string[];
  test_react: LabelRow[];
  test_bond: LabelRow[];
  ood_react: LabelRow[];
  rumors: string[];
}

/** Lookup baseline: most common label for the exact condition, back off to the event, then the global majority. */
export function countTable(trainRows: string[], task: 'react' | 'bond') {
  const full = new Map<string, Map<string, number>>();
  const byEvent = new Map<string, Map<string, number>>();
  const glob = new Map<string, number>();
  const bump = (m: Map<string, Map<string, number>>, k: string, l: string) => {
    const c = m.get(k) ?? new Map();
    c.set(l, (c.get(l) ?? 0) + 1);
    m.set(k, c);
  };
  const best = (c?: Map<string, number>) => (c ? [...c.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0][0] : undefined);
  for (const r of trainRows) {
    const t = r.split(' ');
    if (t[0] !== `<${task}>`) continue;
    const cond = t.slice(1, -3).join(' ');
    const label = t[t.length - 2];
    bump(full, cond, label);
    bump(byEvent, t[t.length - 4], label);
    glob.set(label, (glob.get(label) ?? 0) + 1);
  }
  const majority = best(glob)!;
  return {
    majority,
    predict: (prefix: string): string => {
      const t = prefix.split(' ');
      const cond = t.slice(1, -1).join(' ');
      return best(full.get(cond)) ?? best(byEvent.get(t[t.length - 2])) ?? majority;
    },
  };
}

export function noodleLabels(brain: NoodleBrain, rows: LabelRow[], labels: string[]): { pred: string[]; nll: number } {
  let nll = 0;
  const pred = rows.map((r) => {
    const c = brain.classify(r.tokens.split(' '), labels);
    const top = c[0].label;
    nll -= Math.log(Math.max(c.find((x) => x.label === r.label)!.p, 1e-12));
    return top;
  });
  return { pred, nll: nll / rows.length };
}

export interface ModelScore {
  name: string;
  accuracy: Interval;
  f1: Interval;
}
export interface TaskReport {
  task: string;
  n: number;
  models: ModelScore[];
  /** Paired bootstrap: accuracy(Noodle) - accuracy(count table). */
  diffVsCount: Interval;
  labelNll: number;
}

/** Score the model on a labelled split against two baselines, with bootstrap 95% intervals. */
export function taskReport(brain: NoodleBrain, corpus: Corpus, task: 'react' | 'bond', split: 'test' | 'ood', seed: number, B = 300): TaskReport | null {
  const rows = split === 'ood' ? corpus.ood_react : task === 'react' ? corpus.test_react : corpus.test_bond;
  if (split === 'ood' && task === 'bond') return null;
  if (!rows.length) return null;
  const labels = task === 'react' ? corpus.react_labels : corpus.bond_labels;
  const y = rows.map((r) => r.label);
  const ct = countTable(corpus.train, task);
  const preds: Record<string, string[]> = {
    'majority class': rows.map(() => ct.majority),
    'count table (backoff)': rows.map((r) => ct.predict(r.tokens)),
  };
  const nd = noodleLabels(brain, rows, labels);
  preds['Noodle'] = nd.pred;
  const models = Object.entries(preds).map(([name, p]) => ({
    name,
    accuracy: bootstrapCI(rows.length, (idx) => idx.reduce((a, i) => a + (p[i] === y[i] ? 1 : 0), 0) / idx.length, seed, B),
    f1: bootstrapCI(rows.length, (idx) => macroF1(idx.map((i) => y[i]), idx.map((i) => p[i]), labels), seed, B),
  }));
  const diffVsCount = bootstrapCI(rows.length, (idx) => idx.reduce((a, i) => a + (preds['Noodle'][i] === y[i] ? 1 : 0) - (preds['count table (backoff)'][i] === y[i] ? 1 : 0), 0) / idx.length, seed, B);
  return { task: `${task}/${split === 'ood' ? 'held-out pairs' : 'test'}`, n: rows.length, models, diffVsCount, labelNll: nd.nll };
}

/** Perplexity on the first `maxRows` test rows. */
export function perplexity(brain: NoodleBrain, rows: string[], maxRows = 400): number {
  let nll = 0;
  let n = 0;
  for (const r of rows.slice(0, maxRows)) {
    const t = r.split(' ');
    for (let i = 1; i < t.length; i++) {
      const p = brain.probs(t.slice(Math.max(0, i - brain.ctx), i));
      nll -= Math.log(Math.max(p[brain.id(t[i])], 1e-12));
      n++;
    }
  }
  return Math.exp(nll / n);
}

/** Rumor drift after `hops` Noodle retellings, over `rumors` and one seed per rumor. Returns a per-rumor final drift list. */
export function driftSweep(brain: NoodleBrain, rumors: string[], seed: number, o: { hops: number; temperature: number; copyBias: number }): number[] {
  return rumors.map((rumor, i) => {
    let cur = rumor;
    for (let h = 0; h < o.hops; h++) cur = retell(brain, cur, { temperature: o.temperature, copyBias: o.copyBias, seed: seed * 100003 + i * 31 + h + 1 });
    return drift(rumor, cur).drift;
  });
}

/** Point scores on the reaction test split plus a test-slice perplexity (used by the seed study). */
export function quickScores(brain: NoodleBrain, corpus: Corpus, pplRows = 300): { accuracy: number; f1: number; labelNll: number; ppl: number } {
  const rows = corpus.test_react;
  const nd = noodleLabels(brain, rows, corpus.react_labels);
  const y = rows.map((r) => r.label);
  return {
    accuracy: nd.pred.reduce((a, p, i) => a + (p === y[i] ? 1 : 0), 0) / rows.length,
    f1: macroF1(y, nd.pred, corpus.react_labels),
    labelNll: nd.nll,
    ppl: perplexity(brain, corpus.test, pplRows),
  };
}
