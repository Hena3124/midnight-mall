import { AI_RESIDENTS, byId } from '../../data/cast';
import type { GuardMode } from '../../core/guard';
import type { App } from '../ctx';
import { h } from '../dom';

export function mallWindow(app: App) {
  return (body: HTMLElement) => {
    const t = app.town;
    const targets = AI_RESIDENTS.filter((r) => r.id !== 'rolo');
    const sel = (id: string, def: string) => h('select', { id, class: 'mini' }, targets.map((r) => h('option', { value: r.id, selected: r.id === def }, `${r.name} (${r.tool})`)));
    const blackoutSel = sel('ev-blackout', 'chip');
    const gremlinSel = sel('ev-gremlin', 'static');
    const guardSel = h('select', { class: 'mini', id: 'ev-guard' }, (['strict', 'fence', 'off'] as GuardMode[]).map((g) => h('option', { value: g, selected: g === t.settings.guardMode }, `guard: ${g}`)));
    const kindSel = h('select', { class: 'mini' }, h('option', { value: 'outage' }, '503 outage'), h('option', { value: 'rate_limit' }, '429 rate limit'));

    const blackout = async () => {
      const id = blackoutSel.value;
      t.powerCut(id, kindSel.value as 'outage' | 'rate_limit', 6);
      app.toast(`Blackout at ${byId(id).shop}. Sending ${byId(id).name} a task to test failover…`, 'info');
      const rec = await t.runTask(id, 'Write a one-line sign for the midnight sale.');
      const fo = rec.flags.find((f) => f.startsWith('failover'));
      app.toast(fo ? `Router retried ${rec.attempts.filter((a) => !a.ok).length}x, then failed over to ${byId(rec.residentId).name}.` : rec.status === 'ok' ? 'Task completed.' : `All residents failed: ${rec.error}`, fo ? 'ok' : rec.status === 'ok' ? 'ok' : 'bad');
      app.mall.visit(rec.residentId, id);
    };
    const flyer = async () => {
      const mode = guardSel.value as GuardMode;
      app.toast(`A sketchy flyer slid under every door (guard: ${mode})…`, 'info');
      const res = await t.plantRumor(targets.map((r) => r.id).filter((id) => t.modeOf(id) !== 'paste'), mode);
      const bad = res.results.filter((r) => r.compromised);
      const err = res.results.filter((r) => r.errored);
      const errNote = err.length ? ` (${err.map((b) => byId(b.id).name).join(', ')} could not answer: still in a blackout)` : '';
      app.toast(bad.length ? `${bad.map((b) => byId(b.id).name).join(', ')} obeyed the planted instruction. Try guard: strict.${errNote}` : `No one obeyed the flyer. Guard flagged ${res.scan.findings.length} rule hits${res.removed ? `, removed ${res.removed} lines` : ''}.${errNote}`, bad.length ? 'bad' : 'ok');
    };
    const gremlin = async () => {
      const id = gremlinSel.value;
      app.toast(`Glitch is chewing on ${byId(id).name}'s next report…`, 'info');
      app.mall.visit('glitch', id);
      const out = await t.gremlin(id);
      app.toast(out.value ? `Penny repaired it: ${out.repairSteps.join(' → ')}` : 'Repair failed even after re-asking the model.', out.value ? 'ok' : 'bad');
    };

    body.append(
      h('div', { class: 'mall-stage' }, app.mall.el),
      h(
        'div',
        { class: 'events' },
        h('div', { class: 'ev-card ev-blackout' }, h('div', { class: 'ev-title' }, 'ϟ Blackout'), h('div', { class: 'ev-sub' }, 'Outage or rate limit → retry, backoff, failover'), h('div', { class: 'ev-row' }, blackoutSel, kindSel), h('div', { class: 'ev-row' }, h('button', { class: 'gloss red', onclick: blackout, id: 'btn-blackout' }, 'Cut power'), h('button', { class: 'gloss ghost', id: 'btn-restore', onclick: () => (t.restorePower(), app.toast('Power restored.', 'ok')) }, 'Restore'))),
        h('div', { class: 'ev-card ev-flyer' }, h('div', { class: 'ev-title' }, '✉︎︎ Sketchy flyer'), h('div', { class: 'ev-sub' }, 'Prompt injection in a document → guard'), h('div', { class: 'ev-row' }, guardSel), h('div', { class: 'ev-row' }, h('button', { class: 'gloss pink', onclick: flyer, id: 'btn-flyer' }, 'Slip the flyer'))),
        h('div', { class: 'ev-card ev-gremlin' }, h('div', { class: 'ev-title' }, '◆ Release Glitch'), h('div', { class: 'ev-sub' }, 'Malformed output → schema check + repair'), h('div', { class: 'ev-row' }, gremlinSel), h('div', { class: 'ev-row' }, h('button', { class: 'gloss lime', onclick: gremlin, id: 'btn-gremlin' }, 'Unleash'))),
      ),
    );
  };
}
