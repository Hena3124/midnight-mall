import { RECEIPTS, type Receipt } from '../../data/receipts';
import { checkDrift, checkFailover, checkGradients, checkGuard, checkNoodle, checkRepair, type CheckResult } from '../../core/checks';
import type { App } from '../ctx';
import { clear, h } from '../dom';

/** Show me the receipts: each claim links to its test or eval, and many can be recomputed live. */
export function receiptsWindow(app: App) {
  return (body: HTMLElement) => {
    const results = new Map<string, CheckResult>();
    const list = h('div', { class: 'receipts' });
    const summary = h('div', { class: 'note' });

    const run = async (r: Receipt): Promise<CheckResult | null> => {
      if (!r.live) return null;
      const corpus = await app.corpus();
      const brain = app.town.brain ?? app.shippedBrain;
      switch (r.live) {
        case 'guard': return checkGuard();
        case 'repair': return checkRepair();
        case 'noodle': return brain ? checkNoodle(brain, corpus) : null;
        case 'gradients': return checkGradients(corpus);
        case 'drift': return brain ? checkDrift(brain, corpus) : null;
        case 'failover': return checkFailover();
      }
    };

    const card = (r: Receipt) => {
      const res = results.get(r.id);
      const btn = r.live ? h('button', { class: 'gloss aqua', id: `btn-rcpt-${r.id}`, onclick: async () => {
        const out = await run(r);
        if (out) results.set(r.id, out);
        render();
      } }, '↻ Re-run live') : null;
      return h('div', { class: `receipt ${res ? (res.ok ? 'ok' : 'bad') : ''}`, id: `rcpt-${r.id}` },
        h('div', { class: 'receipt-claim' }, h('b', {}, r.claim), h('span', { class: 'muted small' }, ` Shown in: ${r.where}`)),
        h('div', { class: 'receipt-ev' }, r.evidence.map((e) => h('span', { class: 'ev-chip' }, h('code', {}, e.file), e.test ? h('em', {}, ` ▸ ${e.test}`) : null))),
        r.caveat ? h('div', { class: 'receipt-cav' }, `Caveat: ${r.caveat}`) : null,
        res ? h('div', { class: `receipt-live ${res.ok ? 'ok' : 'bad'}` }, res.ok ? '✓ ' : '✗ ', res.summary) : null,
        btn,
      );
    };
    const render = () => {
      const live = RECEIPTS.filter((r) => r.live);
      const done = live.filter((r) => results.has(r.id));
      const pass = done.filter((r) => results.get(r.id)!.ok).length;
      clear(summary, `${RECEIPTS.length} claims, ${live.length} can be recomputed right here in your browser. ${done.length ? `${pass}/${done.length} live checks passing now.` : 'Press “Re-run all” to recompute them.'} The rest link to tests that run with npm test (${RECEIPTS.reduce((a, r) => a + r.evidence.filter((e) => e.test).length, 0)} named tests).`);
      clear(list, RECEIPTS.map(card));
    };
    body.append(
      h('div', { class: 'lab-hero' }, h('span', { class: 'receipt-seal' }, '✦'),
        h('div', {}, h('b', {}, 'Show me the receipts'), h('div', { class: 'muted' }, 'Every claim this app makes, with the test or eval file behind it. A CI-style test fails if a link here points at something that does not exist.'))),
      h('div', { class: 'ev-row' }, h('button', { class: 'gloss lime', id: 'btn-rcpt-all', onclick: async () => {
        for (const r of RECEIPTS.filter((x) => x.live)) {
          const out = await run(r);
          if (out) results.set(r.id, out);
          render();
        }
      } }, '▶ Re-run all live checks')),
      summary,
      list,
    );
    render();
  };
}
