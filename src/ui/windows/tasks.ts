import { AI_RESIDENTS, byId } from '../../data/cast';
import type { RunRecord } from '../../core/town';
import type { App } from '../ctx';
import { modeBadge } from '../badges';
import { clear, fmtMs, h } from '../dom';
import { avatar } from '../sprites';

interface Task {
  id: number;
  residentId: string;
  prompt: string;
  status: 'running' | 'done' | 'failed';
  rec?: RunRecord;
}

const IDEAS: Record<string, string> = {
  chip: 'Write three subject lines for a cold email to a bike shop chain.',
  fountaine: 'Give me the pros and cons of a four-day work week for a 20-person team.',
  static: 'Roast this tagline: "Learning that sticks."',
  rolo: 'heads of learning and development at retail companies in New York',
  dash: 'Find a time next week for a 30-minute call with Maya and book it.',
  pip: 'Plan a 4-week launch campaign for a new onboarding course.',
  bea: 'Draft a kind reply to a customer whose invoice was late.',
};

export function taskBoard(app: App) {
  return (body: HTMLElement) => {
    const tasks: Task[] = [];
    let n = 0;
    const who = h('select', { class: 'field' }, AI_RESIDENTS.map((r) => h('option', { value: r.id }, `${r.name} · ${r.shop} (${r.tool})`)));
    const prompt = h('textarea', { class: 'field', rows: 3, placeholder: 'What should they do tonight?' });
    prompt.value = IDEAS[who.value] ?? '';
    who.addEventListener('change', () => (prompt.value = IDEAS[who.value] ?? ''));
    const list = h('div', { class: 'tasks' });
    const render = () =>
      clear(
        list,
        tasks.length
          ? tasks.map((t) => {
              const r = byId(t.rec?.residentId ?? t.residentId);
              return h(
                'div',
                { class: `task ${t.status}` },
                h('div', { class: 'task-head' }, avatar(r.id, r.palette, 2), h('b', {}, r.name), modeBadge(app.town.modeOf(r.id)), h('span', { class: `chip-status ${t.status}` }, t.status), t.rec ? h('span', { class: 'muted' }, ` ${fmtMs(t.rec.latencyMs)} · ${t.rec.usage.inputTokens + t.rec.usage.outputTokens} tok`) : null),
                h('div', { class: 'task-q' }, t.prompt),
                t.rec ? h('div', { class: 'task-a' }, t.rec.status === 'ok' ? t.rec.response : `Error: ${t.rec.error}`) : h('div', { class: 'task-a muted' }, app.town.modeOf(t.residentId) === 'paste' ? 'Waiting for you to paste the answer (Paste Inbox)…' : '…'),
                t.rec?.flags.length ? h('div', { class: 'flags' }, t.rec.flags.map((f) => h('span', { class: 'flag' }, f))) : null,
              );
            })
          : h('div', { class: 'empty' }, 'No tasks yet. Hand one to a resident.'),
      );
    const assign = async () => {
      if (!prompt.value.trim()) return;
      const t: Task = { id: ++n, residentId: who.value, prompt: prompt.value.trim(), status: 'running' };
      tasks.unshift(t);
      render();
      if (app.town.modeOf(t.residentId) === 'paste') app.wm.open('paste');
      app.mall.say(t.residentId, byId(t.residentId).catchphrase);
      t.rec = await app.town.runTask(t.residentId, t.prompt);
      t.status = t.rec.status === 'ok' ? 'done' : 'failed';
      render();
    };
    body.append(h('div', { class: 'form' }, h('label', {}, 'Assign to'), who, h('label', {}, 'Task'), prompt, h('button', { class: 'gloss aqua', onclick: assign, id: 'btn-assign' }, 'Assign task ➜')), list);
    render();
  };
}
