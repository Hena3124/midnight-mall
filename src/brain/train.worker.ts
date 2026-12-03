/// <reference lib="webworker" />
/** Web Worker host for the live trainer, so the UI stays smooth while Noodle learns. */
import { buildVocab, subsetRows, Trainer, type TrainConfig } from './trainer';

type In =
  | { cmd: 'init'; cfg: Partial<TrainConfig>; train: string[]; val: string[]; rows: number; vocab: string[] }
  | { cmd: 'start' }
  | { cmd: 'pause' }
  | { cmd: 'lr'; lr: number }
  | { cmd: 'snapshot' };

let tr: Trainer | null = null;
let running = false;
let window_: number[] = [];
let lastPost = 0;
let lastWeightsStep = 0;

function loop() {
  if (!running || !tr) return;
  const t0 = performance.now();
  while (performance.now() - t0 < 40) {
    const { loss, epochDone } = tr.train1();
    window_.push(loss);
    if (window_.length >= 10 || epochDone) {
      const avg = window_.reduce((a, b) => a + b, 0) / window_.length;
      window_ = [];
      let val: number | undefined;
      if (epochDone || tr.step % 100 === 0) val = tr.valLoss(2500);
      (self as any).postMessage({ type: 'tick', step: tr.step, epoch: tr.epoch + (epochDone ? 1 : 0), loss: avg, val, stepsPerEpoch: tr.stepsPerEpoch });
      if (epochDone || tr.step % 150 < 10 && tr.step - lastWeightsStep >= 150) {
        lastWeightsStep = tr.step;
        (self as any).postMessage({ type: 'weights', file: tr.toFile({ epoch: tr.epoch + (epochDone ? 1 : 0) }), step: tr.step });
      }
    }
  }
  lastPost = performance.now();
  setTimeout(loop, 0);
}

self.onmessage = (ev: MessageEvent<In>) => {
  const m = ev.data;
  if (m.cmd === 'init') {
    running = false;
    window_ = [];
    lastWeightsStep = 0;
    const rows = subsetRows(m.train, m.rows);
    tr = new Trainer(m.cfg, m.vocab.length ? m.vocab : buildVocab(m.train), rows, m.val);
    (self as any).postMessage({ type: 'ready', params: tr.paramCount, examples: tr.examples, stepsPerEpoch: tr.stepsPerEpoch, vocab: tr.V, val0: tr.valLoss(2500) });
  } else if (m.cmd === 'start') {
    if (!running) {
      running = true;
      loop();
    }
  } else if (m.cmd === 'pause') {
    running = false;
    if (tr) (self as any).postMessage({ type: 'weights', file: tr.toFile() });
  } else if (m.cmd === 'lr' && tr) {
    tr.cfg.lr = m.lr;
  } else if (m.cmd === 'snapshot' && tr) {
    (self as any).postMessage({ type: 'weights', file: tr.toFile() });
  }
  void lastPost;
};
