import { ATLAS_RUMORS, ROUTE_PRESETS, runDriftAtlas, type AtlasResult } from '../../core/driftAtlas';
import type { App } from '../ctx';
import { clear, h, pct } from '../dom';

export function atlasWindow(app: App) {
  return (body: HTMLElement) => {
    const routeChecks = new Map(ROUTE_PRESETS.map((r) => [r.id, h('input', { type: 'checkbox', checked: true })]));
    const rumorChecks = new Map(ATLAS_RUMORS.map((_, i) => [i, h('input', { type: 'checkbox', checked: i < 4 })]));
    const seeds = h('input', { class: 'mini num', type: 'number', min: '2', max: '30', value: '6' });
    const temp = h('input', { type: 'range', min: '0.3', max: '1.6', step: '0.1', value: '0.9' });
    const bias = h('input', { type: 'range', min: '0.5', max: '0.95', step: '0.05', value: '0.8' });
    const tl = h('span', { class: 'mono' }, temp.value);
    const bl = h('span', { class: 'mono' }, bias.value);
    temp.addEventListener('input', () => (tl.textContent = temp.value));
    bias.addEventListener('input', () => (bl.textContent = bias.value));
    const out = h('div', {});

    const barChart = (res: AtlasResult) => {
      const W = 560;
      const rowH = 32;
      const pad = 168;
      const top = 10;
      const H = top + res.routes.length * rowH + 16;
      const maxD = Math.max(0.05, ...res.routes.map((r) => r.drift.hi));
      const X = (v: number) => pad + (v / maxD) * (W - pad - 24);
      const rows = res.routes
        .map((r, i) => {
          const y = top + i * rowH + rowH / 2;
          const x0 = X(r.drift.lo);
          const x1 = X(r.drift.hi);
          const xm = X(r.drift.mean);
          const label = `${i + 1}. ${r.route.name}`.slice(0, 26);
          return `<text x="${(pad - 8).toFixed(1)}" y="${(y + 3).toFixed(1)}" text-anchor="end" class="bar-label">${label}</text>` +
            `<line x1="${x0.toFixed(1)}" x2="${x1.toFixed(1)}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}" class="ci-line"/>` +
            `<circle cx="${xm.toFixed(1)}" cy="${y.toFixed(1)}" r="5" class="ci-dot${i === 0 ? ' best' : ''}"/>`;
        })
        .join('');
      const d = h('div', { class: 'chart-box' });
      d.innerHTML = `<svg viewBox="0 0 ${W} ${H}" class="chart atlas-chart">${rows}</svg>`;
      d.append(
        h(
          'div',
          { class: 'legend' },
          h('span', {}, `dot = mean final drift, line = 95% interval, over ${res.routes[0]?.trials ?? 0} trials · ranked best (top) to worst (bottom)`),
        ),
      );
      return d;
    };

    const run = async () => {
      const routes = ROUTE_PRESETS.filter((r) => routeChecks.get(r.id)!.checked);
      const rumors = ATLAS_RUMORS.filter((_, i) => rumorChecks.get(i)!.checked);
      if (!routes.length || !rumors.length) {
        clear(out, h('div', { class: 'empty' }, 'Pick at least one route and one rumor.'));
        return;
      }
      const n = Math.max(2, Math.min(30, Number(seeds.value) || 6));
      const seedList = Array.from({ length: n }, (_, i) => i + 1);
      clear(out, h('div', { class: 'empty' }, `Running ${routes.length} routes × ${rumors.length} rumors × ${n} seeds = ${routes.length * rumors.length * n} relays…`));
      const res = await runDriftAtlas(app.town, routes, rumors, seedList, { temperature: Number(temp.value), copyBias: Number(bias.value) });
      clear(
        out,
        barChart(res),
        h(
          'table',
          { class: 'tbl' },
          h('thead', {}, h('tr', {}, ['#', 'Route', 'Hops', 'Trials', 'Mean drift [95% CI]', 'Drift / hop [95% CI]', 'Facts kept [95% CI]'].map((x) => h('th', {}, x)))),
          h(
            'tbody',
            {},
            res.routes.map((r, i) =>
              h(
                'tr',
                { class: i === 0 ? 'hl' : '' },
                h('td', {}, String(i + 1)),
                h('td', {}, r.route.name),
                h('td', {}, String(r.hops)),
                h('td', {}, String(r.trials)),
                h('td', {}, `${r.drift.mean.toFixed(3)} [${r.drift.lo.toFixed(3)}, ${r.drift.hi.toFixed(3)}]`),
                h('td', {}, `${r.driftPerHop.mean.toFixed(3)} [${r.driftPerHop.lo.toFixed(3)}, ${r.driftPerHop.hi.toFixed(3)}]`),
                h('td', {}, `${pct(r.retention.mean)} [${pct(r.retention.lo)}–${pct(r.retention.hi)}]`),
              ),
            ),
          ),
        ),
        h('div', { class: 'pre-label' }, 'Is the ranking real, or just noise?'),
        h(
          'div',
          { class: 'gap-list' },
          res.adjacentGaps.map((g) =>
            h(
              'div',
              { class: `gap-row ${g.significant ? 'sig' : 'nosig'}` },
              h('span', {}, `${g.betterName} vs ${g.worseName}: `),
              h('b', {}, `${g.gap.mean >= 0 ? '+' : ''}${g.gap.mean.toFixed(3)} drift`),
              h('span', { class: 'muted small' }, ` [${g.gap.lo.toFixed(3)}, ${g.gap.hi.toFixed(3)}] — ${g.significant ? 'distinguishable at this sample size' : 'not distinguishable from noise yet'}`),
            ),
          ),
        ),
        h(
          'p',
          { class: 'note' },
          `Ranked by mean final drift after each route's last hop (lower = the original story survived better), averaged over every selected rumor and seed. Intervals are 95% t-intervals across ${res.routes[0]?.trials ?? 0} trials per route. "Distinguishable" means the 95% interval on the gap between neighbors in the ranking does not cross zero — unlikely to be noise, not proof the effect is large. Add more rumors or seeds to tighten these.`,
        ),
        h(
          'p',
          { class: 'note' },
          "Noodle hops run the real from-scratch model in your browser. API-persona hops follow each resident's current mode (SIM in demo mode). This measures how chain shape and Noodle's own mutation behavior interact — it is not a measurement of how any live frontier model would retell a rumor.",
        ),
      );
    };

    body.append(
      h(
        'p',
        { class: 'note' },
        'Rumor Relay shows one route drifting once. Drift Atlas runs many routes over many rumors and seeds and asks the real question: which chain shapes actually protect a story, and is that ranking real or just sampling noise?',
      ),
      h('div', { class: 'pre-label' }, 'Routes to compare'),
      h('div', { class: 'checks' }, ROUTE_PRESETS.map((r) => h('label', { class: 'check', title: r.note }, routeChecks.get(r.id)!, `${r.name} (${r.chain.length} hops)`))),
      h('div', { class: 'pre-label' }, 'Rumors to test'),
      h('div', { class: 'checks' }, ATLAS_RUMORS.map((r, i) => h('label', { class: 'check', title: r }, rumorChecks.get(i)!, r.slice(0, 54) + (r.length > 54 ? '…' : '')))),
      h(
        'div',
        { class: 'sliders' },
        h('label', {}, 'Seeds per (route, rumor) ', seeds),
        h('label', {}, 'Noodle temperature ', tl, temp),
        h('label', {}, 'Copy bias ', bl, bias),
        h('button', { class: 'gloss pink', onclick: () => void run(), id: 'btn-atlas' }, '◇ Run the Atlas'),
      ),
      out,
    );
  };
}
