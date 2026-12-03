import { byId } from '../../data/cast';
import type { App } from '../ctx';
import { clear, h } from '../dom';
import { avatar } from '../sprites';

export function intercom(app: App) {
  return (body: HTMLElement) => {
    const box = h('div', { class: 'feed' });
    body.append(h('div', { class: 'feed-head' }, h('span', { class: 'onair' }, '● ON AIR'), ' Mall intercom · gossip lines are written live by Noodle (the local brain) from real events'), box);
    let last = -1;
    const render = () => {
      const f = app.town.feed;
      if (f.length === last) return;
      last = f.length;
      clear(
        box,
        f.length
          ? f.slice(0, 30).map((it) =>
              h('div', { class: `feed-row src-${it.source}` }, avatar(it.speaker, byId(it.speaker).palette, 2), h('div', {}, h('b', {}, byId(it.speaker).name), it.source === 'noodle' ? h('span', { class: 'tag-noodle' }, 'noodle-written') : null, h('div', {}, it.text))),
            )
          : h('div', { class: 'empty' }, 'Quiet night. Trigger an event, run a task, or start the rumor relay.'),
      );
    };
    render();
    app.town.subscribe(render);
  };
}
