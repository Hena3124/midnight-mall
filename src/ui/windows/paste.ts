import { byId } from '../../data/cast';
import type { App } from '../ctx';
import { clear, h } from '../dom';
import { avatar } from '../sprites';

export function pasteInbox(app: App) {
  return (body: HTMLElement) => {
    const box = h('div', {});
    const render = () => {
      const tickets = app.town.paste.pending();
      clear(
        box,
        h('p', { class: 'note' }, 'For tools with no public API (Instinct, Muse, Broadly AI): copy the prompt, open the tool, paste its answer here. It then joins the run log, ledger and workflows like any other resident.'),
        tickets.length
          ? tickets.map((t) => {
              const ta = h('textarea', { class: 'field', rows: 3, placeholder: `Paste ${t.toolName}'s answer…` });
              return h('div', { class: 'ticket' },
                h('div', { class: 'task-head' }, avatar(t.residentId, byId(t.residentId).palette, 2), h('b', {}, `${byId(t.residentId).name} needs ${t.toolName}`)),
                h('pre', {}, t.prompt.slice(0, 900)),
                h('div', { class: 'ev-row' },
                  h('button', { class: 'gloss ghost', onclick: () => navigator.clipboard?.writeText(t.prompt).then(() => app.toast('Prompt copied.', 'ok')) }, 'Copy prompt'),
                  h('a', { class: 'gloss ghost', href: t.toolUrl, target: '_blank', rel: 'noopener' }, `Open ${t.toolName} ↗`),
                ),
                ta,
                h('div', { class: 'ev-row' }, h('button', { class: 'gloss aqua', onclick: () => ta.value.trim() && t.resolve(ta.value.trim()) }, 'Send answer'), h('button', { class: 'gloss ghost', onclick: () => t.reject(new Error('Skipped by you')) }, 'Skip')),
              );
            })
          : h('div', { class: 'empty' }, 'Nothing waiting. In live mode, paste-in residents queue their prompts here.'),
      );
    };
    body.append(box);
    render();
    app.town.paste.subscribe(() => {
      render();
      if (app.town.paste.pending().length) app.wm.open('paste');
    });
  };
}
