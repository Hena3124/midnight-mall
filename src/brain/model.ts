/**
 * Hand-rolled browser inference for Noodle, the from-scratch MLP language model
 * trained by ml/train.py. No ML runtime: just embeddings, one tanh layer and a softmax.
 */
export interface Tensor {
  shape: number[];
  b64: string;
}
export interface NoodleFile {
  format: string;
  vocab: string[];
  ctx: number;
  emb: number;
  hidden: number;
  meta: Record<string, unknown>;
  tensors: Record<'E' | 'W1' | 'b1' | 'W2' | 'b2', Tensor>;
}

function decodeF32(b64: string): Float32Array {
  const bin = typeof atob === 'function' ? atob(b64) : Buffer.from(b64, 'base64').toString('binary');
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Float32Array(bytes.buffer);
}

export const SPECIAL = new Set(['<pad>', '<unk>', '<eos>', '<gossip>', '<react>', '<bond>']);

export class NoodleBrain {
  vocab: string[];
  stoi: Map<string, number>;
  ctx: number;
  emb: number;
  hidden: number;
  meta: Record<string, unknown>;
  private E: Float32Array;
  private W1: Float32Array;
  private b1: Float32Array;
  private W2: Float32Array;
  private b2: Float32Array;

  constructor(f: NoodleFile) {
    this.vocab = f.vocab;
    this.stoi = new Map(f.vocab.map((w, i) => [w, i]));
    this.ctx = f.ctx;
    this.emb = f.emb;
    this.hidden = f.hidden;
    this.meta = f.meta;
    this.E = decodeF32(f.tensors.E.b64);
    this.W1 = decodeF32(f.tensors.W1.b64);
    this.b1 = decodeF32(f.tensors.b1.b64);
    this.W2 = decodeF32(f.tensors.W2.b64);
    this.b2 = decodeF32(f.tensors.b2.b64);
  }

  id(tok: string): number {
    return this.stoi.get(tok) ?? this.stoi.get('<unk>')!;
  }

  /** Left-pad / truncate a token list into a context window of ids. */
  window(tokens: string[]): number[] {
    const ids = tokens.slice(-this.ctx).map((t) => this.id(t));
    while (ids.length < this.ctx) ids.unshift(this.id('<pad>'));
    return ids;
  }

  logits(ids: number[]): Float64Array {
    const { emb, hidden, ctx } = this;
    const V = this.vocab.length;
    const x = new Float64Array(ctx * emb);
    for (let c = 0; c < ctx; c++) for (let j = 0; j < emb; j++) x[c * emb + j] = this.E[ids[c] * emb + j];
    const h = new Float64Array(hidden);
    for (let k = 0; k < hidden; k++) {
      let s = this.b1[k];
      for (let i = 0; i < x.length; i++) s += x[i] * this.W1[i * hidden + k];
      h[k] = Math.tanh(s);
    }
    const z = new Float64Array(V);
    for (let v = 0; v < V; v++) z[v] = this.b2[v];
    for (let k = 0; k < hidden; k++) {
      const hk = h[k];
      const row = k * V;
      for (let v = 0; v < V; v++) z[v] += hk * this.W2[row + v];
    }
    return z;
  }

  /** Next-token distribution, optionally with temperature. */
  probs(tokens: string[] | number[], temperature = 1): Float64Array {
    const ids = typeof tokens[0] === 'number' ? (tokens as number[]) : this.window(tokens as string[]);
    const z = this.logits(ids);
    const t = Math.max(temperature, 1e-3);
    let m = -Infinity;
    for (const v of z) m = Math.max(m, v / t);
    let s = 0;
    const p = new Float64Array(z.length);
    for (let i = 0; i < z.length; i++) {
      p[i] = Math.exp(z[i] / t - m);
      s += p[i];
    }
    for (let i = 0; i < p.length; i++) p[i] /= s;
    return p;
  }

  topK(tokens: string[], k = 10, temperature = 1): { token: string; p: number }[] {
    const p = this.probs(tokens, temperature);
    return [...p]
      .map((v, i) => ({ token: this.vocab[i], p: v }))
      .sort((a, b) => b.p - a.p)
      .slice(0, k);
  }

  /** Probability over a fixed label set (used for reactions and friendship changes). */
  classify(prefix: string[], labels: string[]): { label: string; p: number }[] {
    const p = this.probs(prefix);
    const raw = labels.map((l) => p[this.id(l)]);
    const s = raw.reduce((a, b) => a + b, 0) || 1;
    return labels.map((l, i) => ({ label: l, p: raw[i] / s })).sort((a, b) => b.p - a.p);
  }

  /** Sample a full gossip line: "<gossip> speaker target event :" ... "<eos>". */
  gossip(speaker: string, target: string, event: string, rand: () => number, temperature = 0.8, maxLen = 28): string {
    const toks = ['<gossip>', speaker, target, event, ':'];
    const out: string[] = [];
    for (let i = 0; i < maxLen; i++) {
      const p = this.probs(toks, temperature);
      let r = rand();
      let pick = p.length - 1;
      for (let j = 0; j < p.length; j++) {
        r -= p[j];
        if (r <= 0) {
          pick = j;
          break;
        }
      }
      const w = this.vocab[pick];
      if (w === '<eos>') break;
      if (SPECIAL.has(w)) continue;
      out.push(w);
      toks.push(w);
    }
    return detok(out);
  }
}

export function detok(words: string[]): string {
  return words.join(' ').replace(/ ([!?.,:])/g, '$1');
}

/** Same PRNG as ml/relay.py so seeded decoding matches across Python and TypeScript. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1) >>> 0;
    t = (t ^ (t + (Math.imul(t ^ (t >>> 7), t | 61) >>> 0))) >>> 0;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export async function loadNoodle(url = './brain/noodle.json'): Promise<NoodleBrain> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Could not load Noodle weights (${res.status})`);
  return new NoodleBrain(await res.json());
}
