import { AI_RESIDENTS, byId } from '../../data/cast';
import type { TraceEvent } from '../../core/town';
import type { App } from '../ctx';
import { clear, fmtMs, h } from '../dom';
import { avatar } from '../sprites';

/** Router: watch retries, backoff, the circuit breaker and failover happen live. */
export function routerWindow(app: App) {
  return (body: HTMLElement) => {
    const town = app.town;
    const ids = AI_RESIDENTS.filter((r) => r.id !== 'rolo').map((r) => r.id);
    const target = h('select', { class: 'mini', id: 'rt-target' }, ids.map((id) => h('option', { value: id, selected: id === 'chip' }, byId(id).name)));
    const kind = h('select', { class: 'mini' }, h('option', { value: 'outage' }, '503 outage'), h('option', { value: 'rate_limit' }, '429 rate limit'));
    const retries = h('input', { type: 'range', min: '0', max: '4', step: '1', value: String(town.routerCfg.maxRetries) });
    const backoff = h('input', { type: 'range', min: '100', max: '800', step: '50', value: String(town.routerCfg.baseDelayMs) });
    const rl = h('b', {}, retries.value);
    const bl = h('b', {}, `${backoff.value}ms`);
    retries.addEventListener('input', () => ((town.routerCfg.maxRetries = Number(retries.value)), (rl.textContent = retries.value)));
    backoff.addEventListener('input', () => ((town.routerCfg.baseDelayMs = Number(backoff.value)), (bl.textContent = `${backoff.value}ms`)));
    const lanes = h('div', { class: 'rt-lanes' });
    const flow = h('div', { class: 'rt-flow' });
    let busy = 0;

    const send = async (n = 1) => {
      busy += n;
      const id = target.value;
      for (let i = 0; i < n; i++) {
        await town.call(id, { system: `You are ${byId(id).name}.`, messages: [{ role: 'user', content: 'Router probe: reply with one short sentence.' }], model: '', meta: { kind: 'probe' } }, { title: `Probe #${town.runs.length + 1}`, kind: 'task' });
        busy--;
      }
    };

    const renderLanes = () => {
      clear(lanes, ids.map((id) => {
        const b = town.breaker.snapshot(id);
        const faults = town.chaos.active(id);
        const st = town.status.get(id) ?? 'idle';
        const pips = Array.from({ length: b.threshold }, (_, i) => h('i', { class: i < b.fails ? 'on' : '' }));
        const left = b.state === 'open' ? h('div', { class: 'rt-cool' }, h('i', { style: `width:${Math.round((b.remainingMs / b.cooldownMs) * 100)}%` }), h('span', {}, `cooldown ${fmtMs(b.remainingMs)}`)) : null;
        return h('div', { class: `rt-lane ${b.state} ${st}` },
          avatar(id, byId(id).palette, 2, st === 'down' || st === 'rate-limited'),
          h('div', { class: 'rt-lane-main' },
            h('b', {}, byId(id).name.split(' ').pop()),
            h('div', { class: 'rt-pills' }, h('span', { class: `rt-state ${b.state}` }, b.state.toUpperCase()), faults.length ? h('span', { class: 'rt-fault' }, `fault: ${faults[0].type} ×${faults[0].remaining}`) : null),
            h('div', { class: 'rt-pips', title: `${b.fails} consecutive failures of ${b.threshold}` }, pips),
            left,
          ),
        );
      }));
    };

    const group = (events: TraceEvent[]) => {
      const calls = new Map<string, TraceEvent[]>();
      for (const e of [...events].reverse()) calls.set(e.callId, [...(calls.get(e.callId) ?? []), e]);
      return [...calls.values()].reverse();
    };

    const renderFlow = () => {
      const calls = group(town.trace).slice(0, 8);
      if (!calls.length) return clear(flow, h('div', { class: 'empty' }, 'No requests yet. Cut power on a resident, then send a request and watch the route.'));
      clear(flow, calls.map((evs) => {
        const primary = evs[0].primary;
        const final = evs[evs.length - 1];
        const ok = final.attempt.ok;
        const steps: (Node | string)[] = [];
        evs.forEach((e, i) => {
          const a = e.attempt;
          if (i > 0) steps.push(h('span', { class: 'rt-arrow' }, a.residentId !== evs[i - 1].attempt.residentId ? '⟿ failover' : a.waitedMs ? `⟶ wait ${fmtMs(a.waitedMs)}` : '⟶'));
          const cls = a.skipped ? 'skip' : a.ok ? 'ok' : 'bad';
          const label = a.skipped ? 'breaker open, skipped' : a.ok ? `answered ${a.latencyMs ?? ''}ms`.trim() : a.errorKind === 'rate_limit' ? '429' : a.errorKind === 'outage' ? '503' : a.errorKind ?? 'error';
          steps.push(h('span', { class: `rt-hop ${cls}` }, avatar(a.residentId, byId(a.residentId).palette, 1), h('b', {}, byId(a.residentId).name.split(' ').pop()), h('em', {}, label)));
          if (!a.ok && !a.skipped && e.breaker.state === 'open' && (!evs[i + 1] || evs[i + 1].attempt.residentId !== a.residentId)) steps.push(h('span', { class: 'rt-trip' }, '⚡ breaker opened'));
        });
        return h('div', { class: `rt-call ${ok ? 'ok' : 'bad'}` },
          h('div', { class: 'rt-call-head' }, h('b', {}, evs[0].title), h('span', { class: 'muted small' }, `asked ${byId(primary).name}`), h('span', { class: `chip-status ${ok ? 'done' : 'failed'}` }, ok ? `served by ${byId(final.attempt.residentId).name.split(' ').pop()}` : 'all failed')),
          h('div', { class: 'rt-path' }, steps),
        );
      }));
    };

    const render = () => {
      renderLanes();
      renderFlow();
    };
    town.subscribe(render);
    const timer = setInterval(() => {
      if (!body.isConnected) return clearInterval(timer);
      if (ids.some((id) => town.breaker.snapshot(id).state !== 'closed')) renderLanes();
    }, 250);

    body.append(
      h('div', { class: 'rt-top' },
        h('div', { class: 'form' },
          h('div', { class: 'pre-label' }, '1 · break something'),
          h('div', { class: 'ev-row' }, target, kind,
            h('button', { class: 'gloss red', id: 'btn-rt-cut', onclick: () => town.powerCut(target.value, kind.value as 'outage' | 'rate_limit', 12) }, 'ϟ Cut power'),
            h('button', { class: 'gloss ghost', onclick: () => town.restorePower() }, 'Restore all')),
          h('div', { class: 'pre-label' }, '2 · send traffic'),
          h('div', { class: 'ev-row' },
            h('button', { class: 'gloss aqua', id: 'btn-rt-send', onclick: () => void send(1) }, '▶ Send 1 request'),
            h('button', { class: 'gloss aqua', id: 'btn-rt-burst', onclick: () => void send(4) }, '▶▶ Send 4 in a row')),
          h('div', { class: 'pre-label' }, '3 · tune the router (live)'),
          h('div', { class: 'sliders' }, h('label', {}, 'Max retries ', rl, retries), h('label', {}, 'Base backoff ', bl, backoff)),
        ),
        h('p', { class: 'note' }, 'Retries wait base × 2ⁿ (a real timer, so you can watch it). After 3 consecutive failures the circuit opens and that resident is skipped for 20s, then gets one half-open trial. The faults are simulated (fault injection); the retry, breaker and failover code is the same code path that protects live API calls. Attempt lists also appear in the Run Log.'),
      ),
      h('div', { class: 'pre-label' }, 'Residents: circuit breaker state'),
      lanes,
      h('div', { class: 'pre-label' }, 'Live routing: last requests'),
      flow,
    );
    render();
  };
}
