import { NoodleBrain, SPECIAL, mulberry32, type NoodleFile } from '../../brain/model';
import { TrainClient } from '../../brain/trainClient';
import { logChart } from '../chart';
import type { App } from '../ctx';
import { clear, h } from '../dom';
import { avatar } from '../sprites';

function slider(min: number, max: number, step: number, value: number) {
  return h('input', { type: 'range', min: String(min), max: String(max), step: String(step), value: String(value) });
}

/** Training Gym: train a brand-new Noodle in your browser, watch the loss fall, then plug it into the town. */
export function gymWindow(app: App) {
  return (body: HTMLElement) => {
    let client: TrainClient | null = null;
    let running = false;
    let ready = false;
    let corpus: Awaited<ReturnType<App['corpus']>> | null = null;
    const train: { x: number; y: number }[] = [];
    const val: { x: number; y: number }[] = [];
    let liveBrain: NoodleBrain | null = null;
    let lnV = Math.log(241);
    let t0 = 0;
    let steps0 = 0;
    let info = { params: 0, examples: 0, stepsPerEpoch: 0 };
    let last = { step: 0, epoch: 0, loss: NaN, val: NaN };

    // ---- controls
    const hidden = slider(16, 256, 16, 64);
    const rows = slider(500, 21959, 500, 6000);
    const lr = slider(-4, -1.7, 0.05, Math.log10(3e-3));
    const batch = h('select', { class: 'mini' }, [32, 64, 128, 256].map((b) => h('option', { value: b, selected: b === 128 }, b)));
    const seed = h('input', { class: 'mini num', type: 'number', value: '0' });
    const temp = slider(0.2, 1.6, 0.1, 0.8);
    const hl = h('b', {}, '64');
    const rl = h('b', {}, '6000');
    const ll = h('b', {}, '0.0030');
    const tl = h('b', {}, '0.8');
    const sync = () => {
      hl.textContent = hidden.value;
      rl.textContent = rows.value;
      ll.textContent = (10 ** Number(lr.value)).toFixed(4);
      tl.textContent = Number(temp.value).toFixed(1);
    };
    for (const s of [hidden, rows, lr, temp]) s.addEventListener('input', sync);
    lr.addEventListener('input', () => client && ready && client.setLr(10 ** Number(lr.value)));
    temp.addEventListener('input', () => sample());

    const chart = h('div', { class: 'chart-box' });
    const stats = h('div', { class: 'stat-grid gym-stats' });
    const startBtn = h('button', { class: 'gloss lime', id: 'btn-gym-start' }, '▶ Start training');
    const resetBtn = h('button', { class: 'gloss ghost', id: 'btn-gym-reset' }, '↺ New model');
    const useBtn = h('button', { class: 'gloss pink', id: 'btn-gym-use' }, '✦ Use in the town');
    const shipBtn = h('button', { class: 'gloss ghost' }, 'Restore shipped Noodle');
    const samples = h('div', { class: 'gym-samples' });
    const status = h('div', { class: 'note' }, 'Loading the synthetic corpus (about 2.6 MB)…');

    const draw = () => {
      const shippedVal = app.trainLog?.best_val_loss as number | undefined;
      const yMax = Math.max(lnV * 1.05, ...train.map((p) => p.y), ...val.map((p) => p.y), 1);
      const yMin = Math.max(0.4, Math.min(shippedVal ?? 0.9, ...train.map((p) => p.y), ...val.map((p) => p.y)) * 0.85);
      const xMax = Math.max(400, last.step);
      chart.innerHTML =
        logChart(
          [
            { cls: 'train', pts: train },
            { cls: 'val', pts: val, marks: true },
          ],
          { xMax, yMin, yMax, xLabel: 'steps →', hlines: [{ y: lnV, label: `random guess ln(${Math.round(Math.exp(lnV))}) = ${lnV.toFixed(2)}`, cls: 'bad' }, ...(shippedVal ? [{ y: shippedVal, label: `shipped checkpoint ${shippedVal.toFixed(2)}`, cls: 'good' }] : [])] },
        ) +
        '<div class="legend"><span class="lg train">train loss (avg of 10 steps)</span><span class="lg val">validation loss</span></div>';
      const sps = running || last.step > steps0 ? ((last.step - steps0) / Math.max(0.001, (performance.now() - t0) / 1000)).toFixed(0) : '–';
      const cell = (v: string, k: string) => h('div', {}, h('b', {}, v), k);
      clear(stats,
        cell(String(last.step), 'steps'),
        cell((last.step / Math.max(1, info.stepsPerEpoch)).toFixed(2), 'epochs'),
        cell(Number.isFinite(last.loss) ? last.loss.toFixed(3) : '–', 'train loss'),
        cell(Number.isFinite(last.val) ? last.val.toFixed(3) : '–', 'val loss'),
        cell(Number.isFinite(last.val) ? Math.exp(last.val).toFixed(2) : '–', 'perplexity'),
        cell(info.params ? info.params.toLocaleString() : '–', 'parameters'),
        cell(info.examples ? info.examples.toLocaleString() : '–', 'training windows'),
        cell(sps, 'steps / sec'),
        cell(running ? 'training' : ready ? 'paused' : 'idle', 'state'),
      );
      useBtn.disabled = !liveBrain;
    };

    const sample = () => {
      if (!liveBrain) return clear(samples, h('div', { class: 'empty' }, 'Start training: sample lines from the model appear here and get better as it learns.'));
      const rnd = mulberry32(2027);
      const t = Number(temp.value);
      const lines = [
        ['gossip', 'chip', 'pip', 'blackout'],
        ['gossip', 'static', 'bea', 'karaoke'],
        ['gossip', 'penny', 'glitch', 'audit'],
      ].map(([, a, b, e]) => liveBrain!.gossip(a, b, e, rnd, t));
      const top = liveBrain.topK(['<react>', 'chip', 'blackout', ':'], 5).filter((x) => !SPECIAL.has(x.token));
      clear(samples,
        h('div', { class: 'pre-label' }, `Live samples (temperature ${t.toFixed(1)}, fixed seed, step ${(liveBrain.meta as any).steps ?? '?'})`),
        lines.map((l, i) => h('div', { class: 'sample-line' }, h('span', { class: 'mono' }, ['chip→pip·blackout', 'static→bea·karaoke', 'penny→glitch·audit'][i]), l || '…')),
        h('div', { class: 'pre-label' }, 'How would Chip react to a blackout?'),
        h('div', { class: 'tokens' }, top.map((x) => h('span', { class: 'tok' }, `${x.token} ${(x.p * 100).toFixed(0)}%`))),
      );
    };

    const setBrain = (f: NoodleFile) => {
      liveBrain = new NoodleBrain(f);
      app.liveBrain = liveBrain;
      sample();
      draw();
    };

    const boot = async (fresh: boolean) => {
      if (!corpus) corpus = await app.corpus();
      lnV = Math.log(new Set(corpus.train.join(' ').split(' ')).size + 2);
      client?.terminate();
      client = new TrainClient();
      running = false;
      ready = false;
      train.length = 0;
      val.length = 0;
      liveBrain = null;
      last = { step: 0, epoch: 0, loss: NaN, val: NaN };
      steps0 = 0;
      startBtn.textContent = '▶ Start training';
      client.onTick = (t) => {
        last = { step: t.step, epoch: t.epoch, loss: t.loss, val: t.val ?? last.val };
        info.stepsPerEpoch = t.stepsPerEpoch;
        train.push({ x: t.step, y: t.loss });
        if (t.val !== undefined) val.push({ x: t.step, y: t.val });
        if (!pending) {
          pending = true;
          requestAnimationFrame(() => ((pending = false), draw()));
        }
      };
      client.onWeights = (f) => setBrain(f);
      status.textContent = 'Initialising a fresh random network…';
      const r = await client.init({ hidden: Number(hidden.value), batch: Number(batch.value), lr: 10 ** Number(lr.value), seed: Number(seed.value) }, corpus.train, corpus.val, Number(rows.value));
      info = { params: r.params, examples: r.examples, stepsPerEpoch: r.stepsPerEpoch };
      ready = true;
      last.val = r.val0;
      val.push({ x: 0, y: r.val0 });
      status.textContent = `Fresh network: ${r.params.toLocaleString()} parameters, ${r.examples.toLocaleString()} training windows from ${Number(rows.value).toLocaleString()} rows. Validation loss starts near ln(vocab): it knows nothing yet.`;
      client.snapshot();
      draw();
      if (fresh) app.toast('New random Noodle ready. Press Start.', 'info');
    };
    let pending = false;

    startBtn.addEventListener('click', async () => {
      if (!ready) await boot(false);
      if (running) {
        client!.pause();
        running = false;
        startBtn.textContent = '▶ Resume';
      } else {
        client!.start();
        running = true;
        t0 = performance.now();
        steps0 = last.step;
        startBtn.textContent = '❚❚ Pause';
      }
      draw();
    });
    resetBtn.addEventListener('click', () => boot(true));
    useBtn.addEventListener('click', () => liveBrain && app.useBrain(liveBrain, 'live'));
    shipBtn.addEventListener('click', () => app.shippedBrain && app.useBrain(app.shippedBrain, 'shipped'));

    body.append(
      h('div', { class: 'lab-hero' }, avatar('noodle', { body: '#f7cfe0', accent: '#8e9cf0', trim: '#d98fb3' }, 3),
        h('div', {}, h('b', {}, 'Training Gym'), h('div', { class: 'muted' }, 'Train a brand-new Noodle right here. The math (forward pass, hand-written backprop, Adam) runs in a Web Worker in your browser: no server, no ML library. Drag the sliders, press Start, and watch the loss curve.'))),
      h('div', { class: 'gym' },
        h('div', { class: 'gym-left' },
          h('div', { class: 'pre-label' }, 'Hyperparameters'),
          h('div', { class: 'param' }, h('label', {}, 'Hidden size ', hl), hidden, h('small', {}, 'applies on “New model”')),
          h('div', { class: 'param' }, h('label', {}, 'Training rows ', rl), rows, h('small', {}, 'data size, applies on “New model”')),
          h('div', { class: 'param' }, h('label', {}, 'Learning rate ', ll), lr, h('small', {}, 'live: changes the running optimiser')),
          h('div', { class: 'param inline' }, h('label', {}, 'Batch'), batch, h('label', {}, 'Seed'), seed),
          h('div', { class: 'param' }, h('label', {}, 'Sampling temperature ', tl), temp, h('small', {}, 'live: affects the sample lines')),
          h('div', { class: 'ev-row' }, startBtn, resetBtn),
          h('div', { class: 'ev-row' }, useBtn, shipBtn),
          status,
          h('p', { class: 'note' }, 'Reference lines: “random guess” is the loss of a model that knows nothing; “shipped checkpoint” is the validation loss of the model trained by ml/train.py on all 21,959 rows for 6 epochs.'),
        ),
        h('div', { class: 'gym-right' }, chart, stats, samples),
      ),
    );
    sync();
    sample();
    draw();
    app.corpus().then(() => boot(false)).catch(() => (status.textContent = 'Could not load the corpus (public/brain/corpus.json).'));
  };
}
