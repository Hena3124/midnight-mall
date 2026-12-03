import { byId, CAST, type Resident } from '../../data/cast';
import type { App } from '../ctx';
import { modeBadge } from '../badges';
import { clear, h } from '../dom';
import { avatar } from '../sprites';

const STATUS_DOT: Record<string, string> = { idle: 'dot-on', working: 'dot-busy', down: 'dot-off', 'rate-limited': 'dot-off' };

export function buddyList(app: App) {
  return (body: HTMLElement) => {
    const list = h('div', { class: 'buddy' });
    const card = h('div', { class: 'buddy-card' });
    let selected = 'chip';
    const groups: [string, Resident[]][] = [
      ['AI Residents', CAST.filter((c) => c.type === 'ai')],
      ['Homegrown', CAST.filter((c) => c.type === 'local')],
      ['Mall Staff', CAST.filter((c) => c.type === 'staff')],
    ];
    const render = () => {
      const t = app.town;
      clear(
        list,
        h('div', { class: 'buddy-head' }, h('span', { class: 'aim-logo' }, '✦'), h('b', {}, 'Night Shift'), h('span', { class: 'muted' }, ` ${CAST.length}/${CAST.length} clocked in`)),
        groups.map(([g, rs]) =>
          h(
            'div',
            { class: 'buddy-group' },
            h('div', { class: 'buddy-gname' }, `▾ ${g} (${rs.length})`),
            rs.map((r) => {
              const st = t.status.get(r.id) ?? 'idle';
              return h(
                'button',
                { class: `buddy-row ${selected === r.id ? 'sel' : ''}`, onclick: () => ((selected = r.id), render()) },
                avatar(r.id, r.palette, 2, st === 'down'),
                h('span', { class: `dot ${STATUS_DOT[st] ?? 'dot-on'}` }),
                h('span', { class: 'buddy-name' }, r.name, h('small', {}, r.tool)),
                modeBadge(t.modeOf(r.id)),
              );
            }),
          ),
        ),
      );
      const r = byId(selected);
      const mood = t.moods.get(r.id);
      const bonds = [...t.bonds.entries()].filter(([k]) => k.split('|').includes(r.id)).sort((a, b) => b[1] - a[1]);
      const binding = t.settings.bindings[r.id] ?? r.binding;
      clear(
        card,
        h('div', { class: 'card-top' }, avatar(r.id, r.palette, 4), h('div', {}, h('div', { class: 'card-name' }, r.name), h('div', { class: 'card-title' }, `${r.title} · ${r.shop}`), modeBadge(t.modeOf(r.id)))),
        h('p', { class: 'quote' }, `“${r.catchphrase}”`),
        h('p', {}, r.persona),
        h('dl', { class: 'kv' },
          h('dt', {}, 'Runs on'), h('dd', {}, r.tool),
          r.type === 'ai' ? [h('dt', {}, 'Binding'), h('dd', {}, `${binding.kind} · ${binding.model}`)] : null,
          h('dt', {}, 'Status'), h('dd', {}, t.status.get(r.id) ?? 'idle'),
          h('dt', {}, 'Mood'), h('dd', {}, mood ? `${mood} (picked by Noodle)` : '-'),
          h('dt', {}, 'Bonds'), h('dd', {}, bonds.length ? bonds.slice(0, 3).map(([k, v]) => `${byId(k.split('|').find((x) => x !== r.id)!).name} ${v > 0 ? '+' : ''}${v}`).join(', ') : 'none yet'),
        ),
        h('p', { class: 'note' }, r.connectNote),
      );
    };
    body.append(h('div', { class: 'buddy-wrap' }, list, card));
    render();
    app.town.subscribe(render);
  };
}
