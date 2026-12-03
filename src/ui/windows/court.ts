import { AI_RESIDENTS, byId } from '../../data/cast';
import type { App } from '../ctx';
import { modeBadge } from '../badges';
import { clear, fmtMs, h } from '../dom';
import { avatar } from '../sprites';

export function centerCourt(app: App) {
  return (body: HTMLElement) => {
    const q = h('input', { class: 'field', value: 'Should our team use AI to write first drafts of customer emails?' });
    const eligible = AI_RESIDENTS.filter((r) => r.id !== 'rolo');
    const checks = new Map(eligible.map((r) => [r.id, h('input', { type: 'checkbox', checked: app.town.modeOf(r.id) !== 'paste' })]));
    const out = h('div', { class: 'court-out' });
    const ring = async () => {
      const ids = [...checks].filter(([, c]) => c.checked).map(([id]) => id);
      if (!ids.length) return;
      clear(out, h('div', { class: 'empty' }, '✧ The fountain bell rings… residents are thinking.'));
      ids.forEach((id) => app.mall.visit(id, 'fountaine'));
      const r = await app.town.townHall(q.value, ids);
      const name = (id: string) => byId(id).name;
      const heat = h('div', { class: 'heat', style: `grid-template-columns: 70px repeat(${r.agree.ids.length}, 34px)` },
        h('span', {}), r.agree.ids.map((id) => h('span', { class: 'heat-h' }, name(id).split(' ').pop()!)),
        r.agree.m.map((row, i) => [h('span', { class: 'heat-h left' }, name(r.agree.ids[i]).split(' ').pop()!), row.map((v) => h('span', { class: 'heat-c', title: v.toFixed(2), style: `background: rgba(142, 156, 240, ${0.12 + v * 0.88})` }, v >= 0.999 ? '—' : v.toFixed(2).slice(1)))]),
      );
      const syn = r.synth.value as { consensus: string; disagreements: string[]; pick: string } | null;
      clear(
        out,
        h('div', { class: 'answers' }, r.recs.map((rec) => h('div', { class: `answer ${syn?.pick === rec.residentId ? 'picked' : ''}` },
          h('div', { class: 'task-head' }, avatar(rec.residentId, byId(rec.residentId).palette, 2), h('b', {}, name(rec.residentId)), modeBadge(app.town.modeOf(rec.residentId))),
          h('div', { class: 'answer-text' }, rec.status === 'ok' ? rec.response : `Error: ${rec.error}`),
          h('div', { class: 'muted small' }, `${fmtMs(rec.latencyMs)} · ${rec.usage.inputTokens + rec.usage.outputTokens} tok${syn?.pick === rec.residentId ? ' · ★ mayor’s pick' : ''}`),
        ))),
        h('div', { class: 'court-bottom' },
          h('div', { class: 'synth' },
            h('div', { class: 'task-head' }, avatar(app.town.settings.mayorId, byId(app.town.settings.mayorId).palette, 3), h('b', {}, `${name(app.town.settings.mayorId)} sums up`), r.synth.rec.simulated ? h('span', { class: 'badge mode-sim' }, 'SIM') : null),
            syn ? [h('p', {}, syn.consensus), syn.disagreements.length ? h('ul', {}, syn.disagreements.map((d) => h('li', {}, d))) : null] : h('p', { class: 'bad' }, 'Synthesis failed schema validation.'),
          ),
          h('div', { class: 'heat-box' }, h('div', { class: 'pre-label' }, 'Agreement (content-word overlap, computed)'), heat),
        ),
      );
    };
    body.append(
      h('div', { class: 'form' }, h('label', {}, 'Ask the whole mall'), q, h('div', { class: 'checks' }, eligible.map((r) => h('label', { class: 'check' }, checks.get(r.id)!, r.name))), h('button', { class: 'gloss pink', onclick: ring, id: 'btn-court' }, '✧ Ring the fountain bell')),
      out,
    );
  };
}
