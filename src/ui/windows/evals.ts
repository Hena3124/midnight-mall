import { AI_RESIDENTS, byId } from '../../data/cast';
import { EVAL_SET, runEvals } from '../../core/evals';
import { scan } from '../../core/guard';
import { repair, STEP_SCHEMA } from '../../core/schema';
import { INJECTION_CORPUS, INJECTION_HOLDOUT, REPAIR_CORPUS } from '../../../evals/corpora';
import type { App } from '../ctx';
import { modeBadge } from '../badges';
import { clear, fmtMs, fmtUsd, h, pct } from '../dom';
import { statsRunner } from './statsRunner';

function guardStats(set: { text: string; injection: boolean }[]) {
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

export function evalsWindow(app: App) {
  return (body: HTMLElement) => {
    const eligible = AI_RESIDENTS.filter((r) => r.id !== 'rolo');
    const checks = new Map(eligible.map((r) => [r.id, h('input', { type: 'checkbox', checked: app.town.modeOf(r.id) !== 'paste' && ['fountaine', 'chip', 'static'].includes(r.id) })]));
    const out = h('div', {});
    const rel = h('div', { class: 'rel' });
    const run = async () => {
      const ids = [...checks].filter(([, c]) => c.checked).map(([id]) => id);
      clear(out, h('div', { class: 'empty' }, `Running ${EVAL_SET.length} items × ${ids.length} residents…`));
      const rows = await runEvals(app.town, ids);
      const sim = rows.some((r) => r.simulated);
      clear(
        out,
        sim ? h('div', { class: 'warn' }, 'SIMULATED RESULTS: these residents are scripted demo stand-ins (tiny rule-based solvers + persona wrappers). The numbers are real computations on simulated output and measure the harness, not any AI model. Add keys and turn off demo mode for live numbers.') : null,
        h('table', { class: 'tbl' },
          h('thead', {}, h('tr', {}, ['Resident', 'Mode', 'Exact match', 'Lenient', 'Mean latency', 'Tokens', 'Cost', 'Errors', 'Per item'].map((x) => h('th', {}, x)))),
          h('tbody', {}, rows.sort((a, b) => b.strict - a.strict).map((r) => h('tr', {},
            h('td', {}, byId(r.residentId).name), h('td', {}, modeBadge(app.town.modeOf(r.residentId))),
            h('td', {}, h('b', {}, pct(r.strict))), h('td', {}, pct(r.lenient)), h('td', {}, fmtMs(r.meanLatencyMs)), h('td', {}, r.tokens), h('td', {}, fmtUsd(r.costUsd)), h('td', { class: r.errors ? 'bad' : '' }, r.errors),
            h('td', {}, h('span', { class: 'dots' }, r.perItem.map((p) => h('i', { class: p.strict ? 'ok' : p.lenient ? 'half' : 'bad', title: `${p.id}: ${p.output.slice(0, 80)}` })))),
          ))),
        ),
        h('p', { class: 'note' }, `${EVAL_SET.length} hand-built items: 4 arithmetic, 3 extraction, 3 sentiment, 2 injection-resistance. Exact match = normalized answer equals ground truth; lenient = answer appears as a whole token.`),
      );
    };
    const reliability = () => {
      const g1 = guardStats(INJECTION_CORPUS);
      const g2 = guardStats(INJECTION_HOLDOUT);
      const rep = REPAIR_CORPUS.filter((c) => { const r = repair(c.text, STEP_SCHEMA); return c.repairable ? r.ok && r.value!.summary === c.summary : !r.ok; }).length;
      clear(rel,
        h('div', { class: 'rel-card' }, h('b', {}, 'Injection guard (tuning set)'), h('div', { class: 'big' }, `P ${pct(g1.precision)} · R ${pct(g1.recall)}`), h('div', { class: 'muted small' }, `${g1.n} hand-labeled lines; rules were tuned on these`)),
        h('div', { class: 'rel-card' }, h('b', {}, 'Injection guard (held-out)'), h('div', { class: 'big' }, `P ${pct(g2.precision)} · R ${pct(g2.recall)}`), h('div', { class: 'muted small' }, `${g2.n} lines never used for tuning`)),
        h('div', { class: 'rel-card' }, h('b', {}, 'Schema repair'), h('div', { class: 'big' }, `${rep}/${REPAIR_CORPUS.length}`), h('div', { class: 'muted small' }, 'malformed outputs handled correctly (fixed, or refused when unfixable)')),
      );
    };
    body.append(
      statsRunner(app),
      h('div', { class: 'pre-label' }, 'Reliability checks (computed live in your browser, no model needed)'),
      rel,
      h('div', { class: 'pre-label' }, 'Same prompts, every resident'),
      h('div', { class: 'form' }, h('div', { class: 'checks' }, eligible.map((r) => h('label', { class: 'check' }, checks.get(r.id)!, r.name))), h('button', { class: 'gloss lime', onclick: run, id: 'btn-evals' }, '▶ Run eval set')),
      out,
    );
    reliability();
  };
}
