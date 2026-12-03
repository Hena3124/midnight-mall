import { mulberry32, SPECIAL } from '../../brain/model';
import { byId } from '../../data/cast';
import type { App } from '../ctx';
import { clear, h } from '../dom';
import { avatar } from '../sprites';

const RES = ['fountaine', 'chip', 'static', 'rolo', 'dash', 'pip', 'bea', 'noodle', 'penny', 'glitch'];
const EVENTS = ['blackout', 'flyer', 'glitch', 'sale', 'spill', 'karaoke', 'newstock', 'audit'];

function lossChart(log: any): HTMLElement {
  const W = 340, H = 150;
  const tr: number[] = log.train_loss;
  const steps: number[] = log.steps;
  const maxS = steps[steps.length - 1];
  const stepsPerEpoch = maxS / log.epochs.length;
  const all = [...tr, ...log.val_loss];
  const lo = Math.log(Math.min(...all) * 0.97), hi = Math.log(Math.max(...all));
  const X = (s: number) => 30 + (s / maxS) * (W - 40);
  const Y = (v: number) => 10 + (1 - (Math.log(v) - lo) / (hi - lo)) * (H - 30);
  const tp = tr.map((v, i) => `${i ? 'L' : 'M'}${X(steps[i]).toFixed(1)},${Y(v).toFixed(1)}`).join(' ');
  const vp = log.val_loss.map((v: number, i: number) => `${i ? 'L' : 'M'}${X((i + 1) * stepsPerEpoch).toFixed(1)},${Y(v).toFixed(1)}`).join(' ');
  const ticks = [lo, (lo + hi) / 2, hi].map(Math.exp).map((v) => `<text x="0" y="${Y(v) + 3}">${v.toFixed(2)}</text><line x1="30" x2="${W - 10}" y1="${Y(v)}" y2="${Y(v)}" class="grid"/>`).join('');
  const d = h('div', { class: 'chart-box' });
  d.innerHTML = `<svg viewBox="0 0 ${W} ${H}" class="chart"><rect x="30" y="10" width="${W - 40}" height="${H - 30}" class="plot"/>${ticks}<path d="${tp}" class="ln train"/><path d="${vp}" class="ln val"/>${log.val_loss.map((v: number, i: number) => `<rect x="${X((i + 1) * stepsPerEpoch) - 3}" y="${Y(v) - 3}" width="6" height="6" class="pt val"/>`).join('')}<text x="${W / 2 - 40}" y="${H - 3}">steps → ${maxS} (log-scale loss)</text></svg>`;
  d.append(h('div', { class: 'legend' }, h('span', { class: 'lg train' }, 'train loss (avg / 50 steps)'), h('span', { class: 'lg val' }, 'val loss (per epoch)')));
  return d;
}

export function brainLab(app: App) {
  return (body: HTMLElement) => {
    const left = h('div', { class: 'lab-left' });
    const right = h('div', { class: 'lab-right' });
    body.append(h('div', { class: 'lab' }, left, right));
    const log = app.trainLog;
    const ev = app.evalData;
    const pick = (opts: string[], def: string) => h('select', { class: 'mini' }, opts.map((o) => h('option', { value: o, selected: o === def }, o)));
    const mode = pick(['gossip', 'react', 'bond'], 'react');
    const a = pick(RES, 'glitch');
    const b = pick(RES, 'chip');
    const e = pick(EVENTS, 'karaoke');
    const temp = h('input', { type: 'range', min: '0.2', max: '2', step: '0.1', value: '1' });
    const tl = h('span', { class: 'mono' }, '1.0');
    const ctxBox = h('div', { class: 'tokens' });
    const bars = h('div', { class: 'bars' });
    const sample = h('div', { class: 'sample-line' });
    let extra: string[] = [];
    let rng = mulberry32(99);
    const prefix = () => {
      const m = mode.value;
      if (m === 'gossip') return ['<gossip>', a.value, b.value, e.value, ':'];
      if (m === 'react') return ['<react>', a.value, e.value, ':'];
      return ['<bond>', a.value, b.value, e.value, ':'];
    };
    const draw = () => {
      const brain = app.town.brain;
      tl.textContent = Number(temp.value).toFixed(1);
      b.style.display = mode.value === 'react' ? 'none' : '';
      if (!brain) return clear(bars, h('div', { class: 'empty' }, 'Loading Noodle…'));
      const toks = [...prefix(), ...extra];
      clear(ctxBox, toks.slice(-brain.ctx).map((t, i, arr) => h('span', { class: `tok ${SPECIAL.has(t) ? 'special' : ''} ${i === arr.length - 1 ? 'last' : ''}` }, t)), h('span', { class: 'tok next' }, '?'));
      const top = brain.topK(toks, 12, Number(temp.value));
      clear(bars, top.map((t) => h('button', { class: 'bar', title: 'Append this token', onclick: () => (extra.push(t.token), draw()) }, h('span', { class: 'bar-tok' }, t.token), h('span', { class: 'bar-track' }, h('i', { style: `width:${Math.max(1, t.p * 100)}%` })), h('span', { class: 'bar-p' }, `${(t.p * 100).toFixed(1)}%`))));
    };
    const step = () => {
      const brain = app.town.brain;
      if (!brain) return;
      const p = brain.probs([...prefix(), ...extra], Number(temp.value));
      let r = rng();
      let k = 0;
      for (; k < p.length - 1; k++) if ((r -= p[k]) <= 0) break;
      extra.push(brain.vocab[k]);
      draw();
      return brain.vocab[k];
    };
    const line = () => {
      const brain = app.town.brain;
      if (!brain) return;
      clear(sample, avatar(a.value, byId(a.value).palette, 2), h('span', {}, brain.gossip(a.value, b.value, e.value, rng, Number(temp.value))));
    };
    for (const el of [mode, a, b, e]) el.addEventListener('change', () => ((extra = []), draw()));
    temp.addEventListener('input', draw);

    clear(
      left,
      h('div', { class: 'lab-hero' }, avatar('noodle', byId('noodle').palette, 4), h('div', {}, h('b', {}, 'Noodle’s Brain Lab'), h('div', { class: 'muted' }, 'A 55k-parameter neural language model trained from scratch (numpy, hand-written backprop) on a documented synthetic mall corpus. Runs in your browser with hand-rolled inference.'))),
      log ? [lossChart(log), h('div', { class: 'stat-grid' },
        h('div', {}, h('b', {}, log.param_count.toLocaleString()), 'parameters'),
        h('div', {}, h('b', {}, log.sizes.vocab), 'vocab'),
        h('div', {}, h('b', {}, `${Math.round(log.sizes.train_tokens / 1000)}k`), 'train tokens'),
        h('div', {}, h('b', {}, Math.exp(log.best_val_loss).toFixed(2)), 'val perplexity'),
        h('div', {}, h('b', {}, `seed ${log.config.seed}`), `${log.train_seconds}s on CPU`),
      )] : h('div', { class: 'empty' }, 'Training log not found.'),
      ev ? h('div', { class: 'report' },
        h('div', { class: 'pre-label' }, 'Report card (held-out test, from ml/evaluate.py)'),
        h('table', { class: 'tbl small' },
          h('thead', {}, h('tr', {}, h('th', {}, 'Model'), h('th', {}, 'Test PPL ↓'), h('th', {}, 'Reactions, unseen pairs ↑'))),
          h('tbody', {},
            [['1-gram (abs. discounting)', null], ['2-gram (abs. discounting)', null], ['3-gram (abs. discounting)', '3-gram LM'], ['count table', 'count table (backoff)'], ['Noodle (MLP, from scratch)', 'Noodle (MLP, from scratch)'], ['Bayes-optimal ceiling', 'Bayes-optimal (knows true rules)']].map(([lm, cls]) => {
              const p = ev.lm[lm as string]?.test_ppl;
              const acc = cls ? ev.tasks['react/test_ood_pairs'][cls]?.accuracy : undefined;
              return h('tr', { class: String(lm).startsWith('Noodle') ? 'hl' : '' }, h('td', {}, String(lm).replace(' (abs. discounting)', '')), h('td', {}, p ? p.toFixed(2) : '-'), h('td', {}, acc !== undefined ? `${(acc * 100).toFixed(1)}%` : '-'));
            }),
          ),
        ),
        h('p', { class: 'note' }, 'Accuracy is capped by label noise the generator adds on purpose; the Bayes row is the best any model can do. Full numbers and caveats in docs/EVALS.md.'),
      ) : null,
    );
    clear(
      right,
      h('div', { class: 'pre-label' }, 'Poke the brain'),
      h('div', { class: 'ev-row' }, mode, a, b, e),
      h('div', { class: 'sliders' }, h('label', {}, 'Temperature ', tl, temp)),
      h('div', { class: 'pre-label' }, 'Context window (last 6 tokens)'),
      ctxBox,
      h('div', { class: 'pre-label' }, 'Next-token probabilities (click to append)'),
      bars,
      h('div', { class: 'ev-row' }, h('button', { class: 'gloss aqua', onclick: step }, 'Sample next'), h('button', { class: 'gloss ghost', onclick: () => ((extra = []), draw()) }, 'Reset'), h('button', { class: 'gloss pink', onclick: () => ((rng = mulberry32(Date.now() >>> 0)), line()) }, 'Write a gossip line')),
      sample,
    );
    draw();
    line();
    app.town.subscribe(() => {
      if (!bars.childElementCount || bars.querySelector('.empty')) draw();
    });
  };
}
