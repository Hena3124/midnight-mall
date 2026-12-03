import { byId } from '../../data/cast';
import type { RunRecord } from '../../core/town';
import type { App } from '../ctx';
import { clear, fmtMs, fmtUsd, h } from '../dom';
import { avatar } from '../sprites';

export function runLog(app: App) {
  return (body: HTMLElement) => {
    const list = h('div', { class: 'log-list' });
    const detail = h('div', { class: 'log-detail' });
    let sel: string | null = null;
    const show = (r: RunRecord | undefined) => {
      if (!r) return clear(detail, h('div', { class: 'empty' }, 'Every call lands here: prompt, response, latency, tokens, cost, and each retry or failover attempt.'));
      clear(
        detail,
        h('div', { class: 'log-title' }, avatar(r.residentId, byId(r.residentId).palette, 2), h('b', {}, r.title)),
        h('div', { class: 'stats' },
          h('span', {}, `${byId(r.residentId).name}`),
          h('span', {}, r.simulated ? 'SIMULATED' : r.provider),
          h('span', {}, r.model),
          h('span', {}, fmtMs(r.latencyMs)),
          h('span', {}, `${r.usage.inputTokens} in / ${r.usage.outputTokens} out (${r.usage.source})`),
          h('span', {}, fmtUsd(r.costUsd)),
        ),
        h('div', { class: 'attempts' }, h('b', {}, 'Attempts '), r.attempts.map((a) => h('span', { class: `att ${a.ok ? 'ok' : 'bad'}` }, `${byId(a.residentId).name} ${a.ok ? '✓' : a.skipped ? '⊘ circuit open' : `✕ ${a.errorKind}`}${a.waitedMs ? ` (+${a.waitedMs}ms backoff)` : ''}`))),
        r.flags.length ? h('div', { class: 'flags' }, r.flags.map((f) => h('span', { class: `flag ${/INJECTED|fail|ungrounded/.test(f) ? 'bad' : ''}` }, f))) : null,
        h('div', { class: 'pre-label' }, 'System'), h('pre', {}, r.system || '(none)'),
        h('div', { class: 'pre-label' }, 'Prompt'), h('pre', {}, r.prompt),
        h('div', { class: 'pre-label' }, r.status === 'ok' ? 'Response' : 'Error'), h('pre', { class: r.status === 'ok' ? '' : 'err' }, r.status === 'ok' ? r.response : r.error ?? ''),
      );
    };
    const render = () => {
      const runs = app.town.runs;
      clear(
        list,
        runs.length
          ? runs.slice(0, 80).map((r) =>
              h('button', { class: `log-row ${sel === r.id ? 'sel' : ''} ${r.status}`, onclick: () => ((sel = r.id), render()) },
                h('span', { class: 'log-kind' }, r.kind),
                h('span', { class: 'log-name' }, `${byId(r.residentId).name}: ${r.title}`),
                h('span', { class: 'log-meta' }, `${fmtMs(r.latencyMs)}${r.attempts.length > 1 ? ` · ${r.attempts.length} tries` : ''}`),
              ),
            )
          : h('div', { class: 'empty' }, 'No runs yet.'),
      );
      show(runs.find((r) => r.id === sel) ?? runs[0]);
    };
    body.append(h('div', { class: 'log-wrap' }, list, detail));
    render();
    app.town.subscribe(render);
  };
}
