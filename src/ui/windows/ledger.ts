import { byId, CAST } from '../../data/cast';
import type { App } from '../ctx';
import { clear, fmtMs, fmtUsd, h } from '../dom';
import { avatar } from '../sprites';

export function ledgerWindow(app: App) {
  return (body: HTMLElement) => {
    const box = h('div', {});
    const render = () => {
      const L = app.town.ledger;
      const rows = CAST.filter((c) => c.type === 'ai').map((c) => L.row(c.id));
      const tot = L.totals();
      clear(
        box,
        h('div', { class: 'penny-head' }, avatar('penny', byId('penny').palette, 3), h('div', {}, h('b', {}, 'Penny’s Token Exchange'), h('div', { class: 'muted' }, 'Every token and cent, per resident. Token counts come from the API usage fields when live; simulated and paste-in calls are estimated (≈4 chars/token).'))),
        h('table', { class: 'tbl' },
          h('thead', {}, h('tr', {}, ['Resident', 'Calls', 'Fails', 'Tokens in', 'Tokens out', 'Cost', 'Credits', 'Avg latency', 'Source'].map((x) => h('th', {}, x)))),
          h('tbody', {}, rows.map((r) => h('tr', {},
            h('td', {}, byId(r.residentId).name, h('small', {}, ` ${byId(r.residentId).tool}`)),
            h('td', {}, r.calls), h('td', { class: r.failures ? 'bad' : '' }, r.failures),
            h('td', {}, r.inputTokens.toLocaleString()), h('td', {}, r.outputTokens.toLocaleString()),
            h('td', {}, fmtUsd(r.costUsd)), h('td', {}, r.credits || '-'),
            h('td', {}, r.calls ? fmtMs(r.latencyMsTotal / r.calls) : '-'),
            h('td', {}, r.calls ? (r.simulatedCalls === r.calls ? 'simulated' : r.estimatedCalls ? `${r.calls - r.estimatedCalls} api / ${r.estimatedCalls} est.` : 'api') : '-'),
          ))),
          h('tfoot', {}, h('tr', {}, h('td', {}, 'Total'), h('td', {}, tot.calls), h('td', {}, tot.failures), h('td', {}, tot.inputTokens.toLocaleString()), h('td', {}, tot.outputTokens.toLocaleString()), h('td', {}, fmtUsd(tot.costUsd)), h('td', {}, tot.credits || '-'), h('td', {}), h('td', {}))),
        ),
        h('p', { class: 'note' }, 'Rates are editable example placeholders, not real pricing. Set your own per-provider rates in Settings. Simulated calls are always $0.'),
      );
    };
    body.append(box);
    render();
    app.town.subscribe(render);
  };
}
