import { trainFor } from '../../brain/trainClient';
import { driftSweep, meanCI, quickScores, taskReport, type Interval } from '../../core/stats';
import type { App } from '../ctx';
import { clear, h } from '../dom';

const pc = (i: Interval, d = 1) => `${(i.mean * 100).toFixed(d)}% [${(i.lo * 100).toFixed(d)}–${(i.hi * 100).toFixed(d)}]`;
const nf = (i: Interval, d = 2) => `${i.mean.toFixed(d)} [${i.lo.toFixed(d)}–${i.hi.toFixed(d)}]`;

/** Eval runner with seeds and confidence intervals. Everything is computed in the browser, now. */
export function statsRunner(app: App): HTMLElement {
  const root = h('div', { class: 'stats-runner' });
  const model = h('select', { class: 'mini' }, h('option', { value: 'shipped' }, 'Shipped checkpoint (ml/train.py)'), h('option', { value: 'live' }, 'Live-trained model (Training Gym)'));
  const bseed = h('input', { class: 'mini num', type: 'number', value: '1' });
  const B = h('select', { class: 'mini' }, [200, 500, 1000].map((b) => h('option', { value: b, selected: b === 500 }, `${b} resamples`)));
  const seeds = h('input', { class: 'field', value: '1,2,3,4,5', style: 'max-width:200px' });
  const temp = h('input', { type: 'range', min: '0.3', max: '1.6', step: '0.1', value: '1.0' });
  const tl = h('b', {}, '1.0');
  temp.addEventListener('input', () => (tl.textContent = temp.value));
  const out1 = h('div', {});
  const out2 = h('div', {});
  const out3 = h('div', {});
  const k = h('select', { class: 'mini' }, [2, 3, 4, 5].map((n) => h('option', { value: n, selected: n === 3 }, `${n} seeds`)));
  const steps = h('select', { class: 'mini' }, [600, 1200, 2400].map((n) => h('option', { value: n, selected: n === 1200 }, `${n} steps`)));
  const progress = h('div', { class: 'muted small' });

  const pick = () => (model.value === 'live' ? app.liveBrain : app.shippedBrain) ?? app.town.brain;

  const run1 = async () => {
    const brain = pick();
    if (!brain) return clear(out1, h('div', { class: 'empty' }, 'No model available yet. Train one in the Training Gym first.'));
    clear(out1, h('div', { class: 'empty' }, 'Scoring…'));
    const corpus = await app.corpus();
    await new Promise((r) => setTimeout(r, 20));
    const reps = [taskReport(brain, corpus, 'react', 'test', Number(bseed.value), Number(B.value)), taskReport(brain, corpus, 'react', 'ood', Number(bseed.value), Number(B.value)), taskReport(brain, corpus, 'bond', 'test', Number(bseed.value), Number(B.value))].filter(Boolean);
    clear(out1, reps.map((r) => h('div', { class: 'stat-block' },
      h('div', { class: 'pre-label' }, `${r!.task} · n=${r!.n}`),
      h('table', { class: 'tbl small' },
        h('thead', {}, h('tr', {}, ['model', 'accuracy (95% CI)', 'macro-F1 (95% CI)'].map((x) => h('th', {}, x)))),
        h('tbody', {}, r!.models.map((m) => h('tr', { class: m.name === 'Noodle' ? 'hl' : '' }, h('td', {}, m.name), h('td', {}, pc(m.accuracy)), h('td', {}, pc(m.f1)))))),
      h('div', { class: 'muted small' }, `Paired difference, Noodle minus count table: ${(r!.diffVsCount.mean * 100).toFixed(1)} pts [${(r!.diffVsCount.lo * 100).toFixed(1)}, ${(r!.diffVsCount.hi * 100).toFixed(1)}] → `, h('b', {}, r!.diffVsCount.lo > 0 ? 'Noodle is better (CI excludes 0)' : r!.diffVsCount.hi < 0 ? 'count table is better (CI excludes 0)' : 'no significant difference (CI includes 0)'), `. Label NLL ${r!.labelNll.toFixed(3)}.`),
    )));
  };

  const run2 = async () => {
    const brain = pick();
    if (!brain) return;
    const corpus = await app.corpus();
    const list = seeds.value.split(',').map((s) => Number(s.trim())).filter((n) => Number.isFinite(n));
    if (list.length < 2) return clear(out2, h('div', { class: 'empty' }, 'Give at least two seeds, e.g. 1,2,3.'));
    const rows: { seed: number; mean: number }[] = [];
    const settings = [{ name: 'copy-heavy (bias 0.9)', bias: 0.9 }, { name: 'balanced (bias 0.7)', bias: 0.7 }, { name: 'wild (bias 0.4)', bias: 0.4 }];
    const T = Number(temp.value);
    const res = settings.map((s) => {
      const per = list.map((sd) => {
        const d = driftSweep(brain, corpus.rumors.slice(0, 40), sd, { hops: 5, temperature: T, copyBias: s.bias });
        return d.reduce((a, b) => a + b, 0) / d.length;
      });
      rows.push(...per.map((m, i) => ({ seed: list[i], mean: m })));
      return { s, ci: meanCI(per), per };
    });
    clear(out2, h('table', { class: 'tbl small' },
      h('thead', {}, h('tr', {}, ['Noodle copy bias', `mean drift after 5 hops (T=${T.toFixed(1)}), 95% CI over ${list.length} seeds`, 'per seed'].map((x) => h('th', {}, x)))),
      h('tbody', {}, res.map((r) => h('tr', {}, h('td', {}, r.s.name), h('td', {}, nf(r.ci, 3)), h('td', { class: 'mono' }, r.per.map((p) => p.toFixed(2)).join(' · ')))))),
      h('div', { class: 'muted small' }, 'Each seed retells 40 held-out rumors through 5 Noodle hops (the mean per seed is one sample; the interval is across seeds). Lower copy bias means more mutation, so drift should rise.'));
  };

  const run3 = async () => {
    const corpus = await app.corpus();
    const n = Number(k.value);
    const st = Number(steps.value);
    const per: { seed: number; accuracy: number; f1: number; ppl: number }[] = [];
    clear(out3);
    for (let s = 0; s < n; s++) {
      progress.textContent = `Training model ${s + 1} of ${n} (seed ${s}) from scratch… 0/${st} steps`;
      const { brain } = await trainFor({ seed: s, hidden: 64, batch: 128 }, corpus.train, corpus.val, 6000, st, (t) => (progress.textContent = `Training model ${s + 1} of ${n} (seed ${s}) from scratch… ${Math.min(t.step, st)}/${st} steps`));
      await new Promise((r) => setTimeout(r, 10));
      per.push({ seed: s, ...quickScores(brain, corpus) });
    }
    progress.textContent = '';
    const acc = meanCI(per.map((p) => p.accuracy));
    const f1 = meanCI(per.map((p) => p.f1));
    const ppl = meanCI(per.map((p) => p.ppl));
    clear(out3,
      h('table', { class: 'tbl small' },
        h('thead', {}, h('tr', {}, ['training seed', 'reaction accuracy', 'macro-F1', 'test perplexity'].map((x) => h('th', {}, x)))),
        h('tbody', {}, per.map((p) => h('tr', {}, h('td', {}, p.seed), h('td', {}, `${(p.accuracy * 100).toFixed(1)}%`), h('td', {}, `${(p.f1 * 100).toFixed(1)}%`), h('td', {}, p.ppl.toFixed(2)))) ),
        h('tfoot', {}, h('tr', {}, h('td', {}, `mean ± 95% t-CI (n=${n})`), h('td', {}, pc(acc)), h('td', {}, pc(f1)), h('td', {}, nf(ppl))))),
      h('div', { class: 'muted small' }, `${n} independent networks (hidden 64, 6,000 rows, ${st} steps each) trained now, in your browser. The interval is the seed-to-seed spread; with only ${n} seeds t-intervals are wide, which is the honest point.`));
  };

  root.append(
    h('div', { class: 'pre-label' }, 'Statistical eval runner (computed live, with seeds and confidence intervals)'),
    h('div', { class: 'form' },
      h('label', {}, '1 · Held-out scores with bootstrap intervals'),
      h('div', { class: 'ev-row' }, model, h('label', { class: 'mono' }, 'bootstrap seed'), bseed, B, h('button', { class: 'gloss lime', id: 'btn-stats1', onclick: () => void run1() }, '▶ Score')),
      out1,
      h('label', {}, '2 · Rumor drift across seeds'),
      h('div', { class: 'ev-row' }, h('label', { class: 'mono' }, 'seeds'), seeds, h('label', { class: 'sliders' }, 'temperature ', tl, temp), h('button', { class: 'gloss lime', id: 'btn-stats2', onclick: () => void run2() }, '▶ Run drift study')),
      out2,
      h('label', {}, '3 · Seed study: train fresh networks and compare'),
      h('div', { class: 'ev-row' }, k, steps, h('button', { class: 'gloss pink', id: 'btn-stats3', onclick: () => void run3() }, '▶ Train & evaluate')),
      progress,
      out3,
    ),
  );
  return root;
}
