import { NoodleBrain, type NoodleFile } from './model';
import { buildVocab, type TrainConfig } from './trainer';

export interface Tick {
  step: number;
  epoch: number;
  loss: number;
  val?: number;
  stepsPerEpoch: number;
}
export interface Ready {
  params: number;
  examples: number;
  stepsPerEpoch: number;
  vocab: number;
  val0: number;
}

/** Thin promise/callback wrapper around the training Web Worker. */
export class TrainClient {
  private w: Worker;
  onTick: (t: Tick) => void = () => {};
  onWeights: (f: NoodleFile, step?: number) => void = () => {};
  private readyRes: ((r: Ready) => void) | null = null;
  constructor() {
    this.w = new Worker(new URL('./train.worker.ts', import.meta.url), { type: 'module' });
    this.w.onmessage = (ev: MessageEvent<any>) => {
      const m = ev.data;
      if (m.type === 'tick') this.onTick(m);
      else if (m.type === 'weights') this.onWeights(m.file, m.step);
      else if (m.type === 'ready') this.readyRes?.(m);
    };
  }
  init(cfg: Partial<TrainConfig>, train: string[], val: string[], rows: number): Promise<Ready> {
    return new Promise((res) => {
      this.readyRes = res;
      this.w.postMessage({ cmd: 'init', cfg, train, val, rows, vocab: buildVocab(train) });
    });
  }
  start() {
    this.w.postMessage({ cmd: 'start' });
  }
  pause() {
    this.w.postMessage({ cmd: 'pause' });
  }
  snapshot() {
    this.w.postMessage({ cmd: 'snapshot' });
  }
  setLr(lr: number) {
    this.w.postMessage({ cmd: 'lr', lr });
  }
  terminate() {
    this.w.terminate();
  }
}

/** Train a fresh Noodle headlessly for `steps` steps; resolves with the final weights as a brain. */
export async function trainFor(cfg: Partial<TrainConfig>, train: string[], val: string[], rows: number, steps: number, onTick?: (t: Tick) => void): Promise<{ brain: NoodleBrain; val: number }> {
  const c = new TrainClient();
  await c.init(cfg, train, val, rows);
  return new Promise((resolve) => {
    let lastVal = NaN;
    c.onTick = (t) => {
      onTick?.(t);
      if (t.val !== undefined) lastVal = t.val;
      if (t.step >= steps) {
        c.pause();
      }
    };
    c.onWeights = (f) => {
      // `pause` replies with a final snapshot at the stopping step
      if ((f.meta as any).steps >= steps) {
        c.terminate();
        resolve({ brain: new NoodleBrain(f), val: lastVal });
      }
    };
    c.start();
  });
}
