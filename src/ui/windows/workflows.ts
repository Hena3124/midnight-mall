import { byId } from '../../data/cast';
import { WORKFLOWS } from '../../core/workflows';
import type { App } from '../ctx';
import { clear, h } from '../dom';
import { avatar } from '../sprites';

export function workflowsWindow(app: App) {
  return (body: HTMLElement) => {
    const out = h('div', { class: 'wf-out' });
    const run = async (id: string) => {
      const wf = WORKFLOWS.find((w) => w.id === id)!;
      const lane = h('div', { class: 'lane' });
      const input = wf.input();
      clear(out, h('div', { class: 'wf-title' }, h('b', {}, wf.name), h('span', { class: 'badge sample' }, 'SAMPLE DATA')), h('pre', { class: 'sample-box' }, input.text), lane);
      const r = await app.town.runWorkflow(id, (s) => {
        app.mall.visit(s.residentId, wf.steps[0].residentId === s.residentId ? s.residentId : wf.steps[1].residentId);
        const v = s.value as Record<string, unknown> | null;
        lane.append(
          h('div', { class: `step step-${s.step}` },
            h('div', { class: 'task-head' }, avatar(s.residentId, byId(s.residentId).palette, 2), h('b', {}, `${s.step.toUpperCase()} · ${byId(s.residentId).name}`), s.rec.simulated ? h('span', { class: 'badge mode-sim' }, 'SIM') : null),
            v ? (s.step === 'review'
              ? h('div', { class: `verdict ${v.verdict}` }, `${v.verdict === 'approve' ? '✓ approved' : '↩ sent back'}: ${v.notes}`)
              : h('div', {}, h('div', { class: 'answer-text' }, String(v.summary)), Array.isArray(v.bullets) && s.step === 'plan' ? h('ol', {}, (v.bullets as string[]).map((b) => h('li', {}, b))) : null))
              : h('div', { class: 'bad' }, `Failed: ${s.rec.error ?? 'schema'}`),
            s.note ? h('div', { class: `penny-note ${s.note.includes('not in') ? 'bad' : ''}` }, s.note) : null,
            s.rec.flags.length ? h('div', { class: 'flags' }, s.rec.flags.map((f) => h('span', { class: 'flag' }, f))) : null,
          ),
        );
      });
      lane.append(h('div', { class: `wf-done ${r.verdict}` }, r.verdict === 'approve' ? `Shipped after ${r.rounds} draft round${r.rounds > 1 ? 's' : ''}.` : `Not approved after ${r.rounds} rounds. Needs a human.`));
    };
    body.append(
      h('div', { class: 'carts' }, WORKFLOWS.map((w) => h('div', { class: `cart cart-${w.id}` },
        h('div', { class: 'cart-label' }, w.name),
        h('div', { class: 'cart-shop' }, w.shop),
        h('div', { class: 'cart-blurb' }, w.blurb),
        h('div', { class: 'cart-cast' }, w.steps.map((s) => h('span', { title: `${s.key}: ${byId(s.residentId).name}` }, avatar(s.residentId, byId(s.residentId).palette, 2)))),
        h('button', { class: 'gloss aqua', onclick: () => run(w.id), id: `btn-wf-${w.id}` }, '▶ Run'),
      ))),
      out,
    );
  };
}
