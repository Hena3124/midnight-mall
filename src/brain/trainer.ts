/**
 * Live trainer for Noodle: the same fixed-window MLP language model as ml/brain.py, with hand-written
 * backprop and Adam, running in the browser (usually inside a Web Worker). No ML library.
 *   tokens -> 6-token window -> embeddings -> tanh hidden -> softmax over the vocabulary
 */
import { mulberry32, NoodleBrain, type NoodleFile } from './model';

export const PAD = '<pad>';
export const UNK = '<unk>';

export interface TrainConfig {
  ctx: number;
  emb: number;
  hidden: number;
  lr: number;
  batch: number;
  seed: number;
}
export const DEFAULT_CONFIG: TrainConfig = { ctx: 6, emb: 24, hidden: 128, lr: 3e-3, batch: 128, seed: 0 };

export function buildVocab(rows: string[]): string[] {
  const seen = new Set<string>();
  for (const r of rows) for (const t of r.split(' ')) seen.add(t);
  seen.delete(PAD);
  seen.delete(UNK);
  return [PAD, UNK, ...[...seen].sort()];
}

/** Turn token rows into (window -> next token) examples, left-padded like ml/brain.py. */
export function makeExamples(rows: string[], stoi: Map<string, number>, ctx: number) {
  const pad = stoi.get(PAD)!;
  const unk = stoi.get(UNK)!;
  const xs: number[] = [];
  const ys: number[] = [];
  for (const r of rows) {
    const ids = r.split(' ').map((t) => stoi.get(t) ?? unk);
    for (let t = 1; t < ids.length; t++) {
      const win = ids.slice(Math.max(0, t - ctx), t);
      for (let k = 0; k < ctx - win.length; k++) xs.push(pad);
      for (const w of win) xs.push(w);
      ys.push(ids[t]);
    }
  }
  return { X: Int32Array.from(xs), Y: Int32Array.from(ys) };
}

function gauss(rnd: () => number): number {
  const u = Math.max(rnd(), 1e-12);
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rnd());
}

export type Params = { E: Float32Array; W1: Float32Array; b1: Float32Array; W2: Float32Array; b2: Float32Array };
const KEYS = ['E', 'W1', 'b1', 'W2', 'b2'] as const;

export class Trainer {
  cfg: TrainConfig;
  vocab: string[];
  stoi: Map<string, number>;
  V: number;
  p: Params;
  private m: Params;
  private v: Params;
  private t = 0;
  private Xtr: Int32Array;
  private Ytr: Int32Array;
  private Xva: Int32Array;
  private Yva: Int32Array;
  private order: Int32Array;
  private cursor = 0;
  private rnd: () => number;
  step = 0;
  epoch = 0;
  trainRows: number;

  constructor(cfg: Partial<TrainConfig>, vocab: string[], trainRows: string[], valRows: string[]) {
    this.cfg = { ...DEFAULT_CONFIG, ...cfg };
    this.vocab = vocab;
    this.stoi = new Map(vocab.map((w, i) => [w, i]));
    this.V = vocab.length;
    this.trainRows = trainRows.length;
    const { ctx, emb, hidden, seed } = this.cfg;
    const rnd = mulberry32(seed + 1);
    const init = (n: number, scale: number) => Float32Array.from({ length: n }, () => gauss(rnd) * scale);
    this.p = {
      E: init(this.V * emb, 0.1),
      W1: init(ctx * emb * hidden, 1 / Math.sqrt(ctx * emb)),
      b1: new Float32Array(hidden),
      W2: init(hidden * this.V, 1 / Math.sqrt(hidden)),
      b2: new Float32Array(this.V),
    };
    const zeros = (): Params => ({ E: new Float32Array(this.p.E.length), W1: new Float32Array(this.p.W1.length), b1: new Float32Array(hidden), W2: new Float32Array(this.p.W2.length), b2: new Float32Array(this.V) });
    this.m = zeros();
    this.v = zeros();
    const tr = makeExamples(trainRows, this.stoi, ctx);
    const va = makeExamples(valRows, this.stoi, ctx);
    this.Xtr = tr.X;
    this.Ytr = tr.Y;
    this.Xva = va.X;
    this.Yva = va.Y;
    this.order = Int32Array.from({ length: this.Ytr.length }, (_, i) => i);
    this.rnd = mulberry32(seed + 77);
    this.shuffle();
  }

  get paramCount(): number {
    return KEYS.reduce((a, k) => a + this.p[k].length, 0);
  }
  get examples(): number {
    return this.Ytr.length;
  }
  get stepsPerEpoch(): number {
    return Math.ceil(this.Ytr.length / this.cfg.batch);
  }

  private shuffle() {
    const o = this.order;
    for (let i = o.length - 1; i > 0; i--) {
      const j = Math.floor(this.rnd() * (i + 1));
      const t = o[i];
      o[i] = o[j];
      o[j] = t;
    }
    this.cursor = 0;
  }

  /** Forward + backward on an explicit batch of example indices. Returns the mean cross-entropy and gradients. */
  lossAndGrads(X: Int32Array, Y: Int32Array, idx: ArrayLike<number>): { loss: number; g: Params } {
    const { ctx, emb, hidden } = this.cfg;
    const V = this.V;
    const B = idx.length;
    const D = ctx * emb;
    const { E, W1, b1, W2, b2 } = this.p;
    const x = new Float32Array(B * D);
    const h = new Float32Array(B * hidden);
    const dz = new Float32Array(B * V);
    for (let b = 0; b < B; b++) {
      const e = idx[b];
      for (let c = 0; c < ctx; c++) {
        const tok = X[e * ctx + c];
        for (let j = 0; j < emb; j++) x[b * D + c * emb + j] = E[tok * emb + j];
      }
    }
    // hidden = tanh(x W1 + b1)
    for (let b = 0; b < B; b++) {
      const hb = b * hidden;
      for (let k = 0; k < hidden; k++) h[hb + k] = b1[k];
      for (let i = 0; i < D; i++) {
        const xv = x[b * D + i];
        const row = i * hidden;
        for (let k = 0; k < hidden; k++) h[hb + k] += xv * W1[row + k];
      }
      for (let k = 0; k < hidden; k++) h[hb + k] = Math.tanh(h[hb + k]);
    }
    // logits, softmax, loss
    let loss = 0;
    for (let b = 0; b < B; b++) {
      const zb = b * V;
      for (let v = 0; v < V; v++) dz[zb + v] = b2[v];
      for (let k = 0; k < hidden; k++) {
        const hk = h[b * hidden + k];
        const row = k * V;
        for (let v = 0; v < V; v++) dz[zb + v] += hk * W2[row + v];
      }
      let mx = -Infinity;
      for (let v = 0; v < V; v++) mx = Math.max(mx, dz[zb + v]);
      let s = 0;
      for (let v = 0; v < V; v++) {
        dz[zb + v] = Math.exp(dz[zb + v] - mx);
        s += dz[zb + v];
      }
      const y = Y[idx[b]];
      for (let v = 0; v < V; v++) dz[zb + v] /= s;
      loss -= Math.log(dz[zb + y] + 1e-12);
      dz[zb + y] -= 1;
      for (let v = 0; v < V; v++) dz[zb + v] /= B;
    }
    loss /= B;
    // backward
    const g: Params = { E: new Float32Array(E.length), W1: new Float32Array(W1.length), b1: new Float32Array(hidden), W2: new Float32Array(W2.length), b2: new Float32Array(V) };
    const dh = new Float32Array(hidden);
    const dx = new Float32Array(D);
    for (let b = 0; b < B; b++) {
      const zb = b * V;
      for (let v = 0; v < V; v++) g.b2[v] += dz[zb + v];
      for (let k = 0; k < hidden; k++) {
        const hk = h[b * hidden + k];
        const row = k * V;
        let s = 0;
        for (let v = 0; v < V; v++) {
          const d = dz[zb + v];
          g.W2[row + v] += hk * d;
          s += d * W2[row + v];
        }
        dh[k] = s * (1 - hk * hk);
        g.b1[k] += dh[k];
      }
      dx.fill(0);
      for (let i = 0; i < D; i++) {
        const xv = x[b * D + i];
        const row = i * hidden;
        let s = 0;
        for (let k = 0; k < hidden; k++) {
          g.W1[row + k] += xv * dh[k];
          s += dh[k] * W1[row + k];
        }
        dx[i] = s;
      }
      const e = idx[b];
      for (let c = 0; c < ctx; c++) {
        const tok = X[e * ctx + c];
        for (let j = 0; j < emb; j++) g.E[tok * emb + j] += dx[c * emb + j];
      }
    }
    return { loss, g };
  }

  private adam(g: Params) {
    this.t++;
    const { lr } = this.cfg;
    const b1 = 0.9, b2 = 0.999, eps = 1e-8;
    const c1 = 1 - b1 ** this.t;
    const c2 = 1 - b2 ** this.t;
    for (const k of KEYS) {
      const p = this.p[k], m = this.m[k], v = this.v[k], gk = g[k];
      for (let i = 0; i < p.length; i++) {
        m[i] = b1 * m[i] + (1 - b1) * gk[i];
        v[i] = b2 * v[i] + (1 - b2) * gk[i] * gk[i];
        p[i] -= (lr * (m[i] / c1)) / (Math.sqrt(v[i] / c2) + eps);
      }
    }
  }

  /** One optimiser step on the next mini-batch. Returns the batch loss; `epochDone` flips when a pass ends. */
  train1(): { loss: number; epochDone: boolean } {
    const B = this.cfg.batch;
    if (this.cursor >= this.order.length) {
      this.epoch++;
      this.shuffle();
    }
    const idx = this.order.subarray(this.cursor, Math.min(this.cursor + B, this.order.length));
    this.cursor += idx.length;
    const { loss, g } = this.lossAndGrads(this.Xtr, this.Ytr, idx);
    this.adam(g);
    this.step++;
    return { loss, epochDone: this.cursor >= this.order.length };
  }

  /** Mean negative log-likelihood on (a sample of) the validation rows. */
  valLoss(maxExamples = 6000): number {
    const n = Math.min(this.Yva.length, maxExamples);
    const stride = Math.max(1, Math.floor(this.Yva.length / n));
    let tot = 0;
    let cnt = 0;
    for (let s = 0; s < this.Yva.length; s += stride * 256) {
      const idx: number[] = [];
      for (let i = s; i < Math.min(this.Yva.length, s + stride * 256); i += stride) idx.push(i);
      const { loss } = this.lossAndGrads(this.Xva, this.Yva, idx);
      tot += loss * idx.length;
      cnt += idx.length;
    }
    return tot / cnt;
  }

  /** Snapshot as a NoodleFile so the live-trained weights can drive the rest of the town. */
  toFile(extraMeta: Record<string, unknown> = {}): NoodleFile {
    const enc = (a: Float32Array) => {
      const bytes = new Uint8Array(a.buffer.slice(a.byteOffset, a.byteOffset + a.byteLength));
      let s = '';
      for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192));
      return typeof btoa === 'function' ? btoa(s) : Buffer.from(bytes).toString('base64');
    };
    const { ctx, emb, hidden } = this.cfg;
    const t = (shape: number[], a: Float32Array) => ({ shape, b64: enc(a) });
    return {
      format: 'noodle-mlp-lm-v1',
      vocab: this.vocab,
      ctx,
      emb,
      hidden,
      meta: { trainedInBrowser: true, steps: this.step, param_count: this.paramCount, ...extraMeta },
      tensors: {
        E: t([this.V, emb], this.p.E),
        W1: t([ctx * emb, hidden], this.p.W1),
        b1: t([hidden], this.p.b1),
        W2: t([hidden, this.V], this.p.W2),
        b2: t([this.V], this.p.b2),
      },
    };
  }
  toBrain(extraMeta: Record<string, unknown> = {}): NoodleBrain {
    return new NoodleBrain(this.toFile(extraMeta));
  }
}

/** Choose the first n rows (the corpus is already shuffled by the generator). */
export function subsetRows(rows: string[], n: number): string[] {
  return rows.slice(0, Math.max(1, Math.min(n, rows.length)));
}
