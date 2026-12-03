import { byId, CAST } from '../../data/cast';
import { wordDiff } from '../../core/drift';
import type { RelayHop } from '../../core/town';
import type { App } from '../ctx';
import { modeBadge } from '../badges';
import { clear, h, pct } from '../dom';
import { avatar } from '../sprites';
import { meanCI } from '../../core/stats';
import { moveItem } from '../reorder';

const PRESETS = [
  'chip said the lights died at the pager kiosk and 12 pagers went missing',
  'static swears a box of holo stickers arrived at the toy store',
  'bea heard penny ran a surprise audit and the ledger did not add up',
  'Our Q3 ad spend came in 18% over budget because of one big campaign',
];

export function relayWindow(app: App) {
  return (body: HTMLElement) => {
    let chain = ['static', 'noodle', 'chip', 'noodle', 'pip', 'noodle', 'fountaine'];
    const rumor = h('input', { class: 'field', value: PRESETS[0] });
    const temp = h('input', { type: 'range', min: '0.3', max: '1.6', step: '0.1', value: '1.1' });
    const bias = h('input', { type: 'range', min: '0.5', max: '0.95', step: '0.05', value: '0.75' });
    const seed = h('input', { class: 'mini num', type: 'number', value: '7' });
    const tl = h('span', { class: 'mono' }, temp.value);
    const bl = h('span', { class: 'mono' }, bias.value);
    temp.addEventListener('input', () => ((tl.textContent = temp.value), schedule()));
    bias.addEventListener('input', () => ((bl.textContent = bias.value), schedule()));
    seed.addEventListener('input', () => schedule());
    let dragFrom = -1;
    const auto = h('input', { type: 'checkbox', checked: true, id: 'relay-auto' });
    let timer: number | undefined;
    const changed = () => {
      renderChain();
      schedule();
    };
    const schedule = (ms = 250) => {
      if (!auto.checked) return;
      clearTimeout(timer);
      timer = window.setTimeout(() => void go(), ms);
    };
    const chainBox = h('div', { class: 'chain' });
    const out = h('div', { class: 'relay-out' });
    const hopIds = CAST.filter((c) => c.type !== 'staff' && c.id !== 'rolo').map((c) => c.id);
    const renderChain = () =>
      clear(
        chainBox,
        h('span', { class: 'chain-start' }, 'YOU'),
        chain.map((id, i) => [h('span', { class: 'wire' }, '⟶'), h('button', {
          class: `hop-chip ${id === 'noodle' ? 'noodle' : ''}`, draggable: true, title: 'Drag to reorder · click to remove',
          ondragstart: (e: DragEvent) => { dragFrom = i; e.dataTransfer?.setData('text/plain', String(i)); },
          ondragover: (e: DragEvent) => { e.preventDefault(); (e.currentTarget as HTMLElement).classList.add('over'); },
          ondragleave: (e: DragEvent) => (e.currentTarget as HTMLElement).classList.remove('over'),
          ondrop: (e: DragEvent) => { e.preventDefault(); if (dragFrom >= 0) { chain = moveItem(chain, dragFrom, i); dragFrom = -1; changed(); } },
          onclick: () => ((chain = chain.filter((_, j) => j !== i)), changed()),
        }, h('span', { class: 'grip' }, '⠿'), avatar(id, byId(id).palette, 2), byId(id).name.split(' ').pop(), h('i', {}, '×'))]),
        h('span', { class: 'chain-add' }, '+ add hop:', hopIds.map((id) => h('button', { class: 'add-btn', title: `Add ${byId(id).name}`, onclick: () => (chain.length < 10 && chain.push(id), changed()) }, avatar(id, byId(id).palette, 1)))),
      );
    const chart = (hops: RelayHop[]) => {
      const W = 300, H = 110, n = hops.length;
      const pts = [{ d: 0, r: 1 }, ...hops.map((x) => ({ d: x.fromOriginal.drift, r: x.fromOriginal.retention }))];
      const X = (i: number) => 24 + (i * (W - 34)) / Math.max(1, n);
      const Y = (v: number) => H - 18 - v * (H - 30);
      const line = (key: 'd' | 'r') => pts.map((p, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(p[key]).toFixed(1)}`).join(' ');
      const svg = `<svg viewBox="0 0 ${W} ${H}" class="chart"><rect x="24" y="12" width="${W - 34}" height="${H - 30}" class="plot"/>${[0, 0.5, 1].map((v) => `<text x="2" y="${Y(v) + 4}">${v}</text><line x1="24" x2="${W - 10}" y1="${Y(v)}" y2="${Y(v)}" class="grid"/>`).join('')}<path d="${line('r')}" class="ln ret"/><path d="${line('d')}" class="ln drift"/>${pts.map((p, i) => `<rect x="${X(i) - 2.5}" y="${Y(p.d) - 2.5}" width="5" height="5" class="pt drift"/><rect x="${X(i) - 2.5}" y="${Y(p.r) - 2.5}" width="5" height="5" class="pt ret"/><text x="${X(i) - 3}" y="${H - 4}">${i}</text>`).join('')}</svg>`;
      const d = h('div', { class: 'chart-box' });
      d.innerHTML = svg;
      d.append(h('div', { class: 'legend' }, h('span', { class: 'lg drift' }, 'drift'), h('span', { class: 'lg ret' }, 'facts kept'), h('span', { class: 'muted' }, ' by hop')));
      return d;
    };
    let runId = 0;
    const sweepBox = h('div', { class: 'sweep' });
    const sweep = async () => {
      const N = 20;
      clear(sweepBox, h('div', { class: 'empty' }, `Running ${N} seeds through this exact route…`));
      const finals: number[] = [];
      const rets: number[] = [];
      for (let s = 1; s <= N; s++) {
        const hops = await app.town.rumorRelay(rumor.value, chain, { temperature: Number(temp.value), copyBias: Number(bias.value), seed: s, quiet: true });
        const last = hops[hops.length - 1];
        finals.push(last.fromOriginal.drift);
        rets.push(last.fromOriginal.retention);
      }
      const d = meanCI(finals);
      const r = meanCI(rets);
      clear(sweepBox,
        h('div', { class: 'verdict-box' },
          h('div', {}, `Over ${N} seeds, this route`), h('div', { class: 'big' }, `drift ${d.mean.toFixed(2)}`),
          h('div', { class: 'muted small' }, `95% CI [${d.lo.toFixed(2)}, ${d.hi.toFixed(2)}] · facts kept ${pct(r.mean)} [${pct(r.lo)}–${pct(r.hi)}]`),
          h('div', { class: 'dotstrip' }, finals.map((v) => h('i', { style: `left:${Math.round(v * 100)}%`, title: v.toFixed(2) }))),
          h('div', { class: 'muted small' }, 'each dot = one seed’s final drift (0 left … 1 right). Drag the chain order and sweep again to compare routes.'),
        ));
    };
    const go = async () => {
      if (!chain.length) return;
      const mine = ++runId;
      clear(out, h('div', { class: 'empty' }, '✦ Broadcasting on the intercom…'));
      const hops = await app.town.rumorRelay(rumor.value, chain, { temperature: Number(temp.value), copyBias: Number(bias.value), seed: Number(seed.value) });
      if (mine !== runId) return;
      let prev = rumor.value;
      const cards = hops.map((hp, i) => {
        const ops = wordDiff(prev, hp.text);
        prev = hp.text;
        const card = h('div', { class: `hop ${hp.residentId === 'noodle' ? 'noodle' : ''}` },
          h('div', { class: 'hop-n' }, i + 1),
          h('div', { class: 'hop-main' },
            h('div', { class: 'task-head' }, avatar(hp.residentId, byId(hp.residentId).palette, 2), h('b', {}, byId(hp.residentId).name), modeBadge(hp.mode)),
            h('div', { class: 'hop-text' }, ops.map((o) => h('span', { class: `w-${o.op}` }, o.w, ' '))),
            h('div', { class: 'hop-metrics' },
              h('span', { class: 'meter' }, h('i', { style: `width:${Math.round(hp.fromOriginal.drift * 100)}%` })),
              h('span', {}, `drift ${hp.fromOriginal.drift.toFixed(2)}`),
              h('span', {}, `facts kept ${pct(hp.fromOriginal.retention)}`),
              hp.fromOriginal.lost.length ? h('span', { class: 'lost' }, 'lost: ', hp.fromOriginal.lost.slice(0, 5).join(', ')) : null,
            ),
          ),
        );
        return card;
      });
      const last = hops[hops.length - 1];
      const noodleHops = hops.filter((x) => x.residentId === 'noodle');
      const noodleMut = noodleHops.length ? noodleHops.reduce((a, x) => a + x.fromPrev.edit, 0) / noodleHops.length : 0;
      const otherHops = hops.filter((x) => x.residentId !== 'noodle');
      const otherMut = otherHops.length ? otherHops.reduce((a, x) => a + x.fromPrev.edit, 0) / otherHops.length : 0;
      clear(
        out,
        h('div', { class: 'relay-grid' },
          h('div', { class: 'trace' }, h('div', { class: 'hop origin' }, h('div', { class: 'hop-n' }, '0'), h('div', { class: 'hop-main' }, h('b', {}, 'Patient zero (your rumor)'), h('div', { class: 'hop-text' }, rumor.value))), cards),
          h('div', { class: 'relay-side' },
            chart(hops),
            h('div', { class: 'verdict-box' },
              h('div', { class: 'big' }, pct(last.fromOriginal.retention)),
              h('div', {}, 'of the original facts survived'),
              h('div', { class: 'muted small' }, `${hops.length} hops · final drift ${last.fromOriginal.drift.toFixed(2)}`),
              h('div', { class: 'muted small' }, `avg edit per hop: Noodle ${noodleMut.toFixed(2)} vs others ${otherMut.toFixed(2)}`),
            ),
            h('p', { class: 'note' }, 'Drift = ½·(word edit distance) + ½·(1 − share of original content words still present). Noodle hops run the from-scratch model in your browser; others follow each resident’s badge (SIM in demo mode).'),
          ),
        ),
      );
    };
    body.append(
      h('div', { class: 'form' },
        h('label', {}, 'Start a rumor (edit it: the drift re-measures)'), rumor,
        h('div', { class: 'presets' }, PRESETS.map((p) => h('button', { class: 'preset', onclick: () => ((rumor.value = p), schedule(50)) }, p.slice(0, 36) + '…'))),
        h('label', {}, 'Intercom route (drag the chips to reorder)'), chainBox,
        h('div', { class: 'sliders' },
          h('label', {}, 'Noodle temperature ', tl, temp),
          h('label', {}, 'Copy bias ', bl, bias),
          h('label', {}, 'Seed ', seed),
          h('label', { class: 'check' }, auto, 'live re-run'),
          h('button', { class: 'gloss pink', onclick: go, id: 'btn-relay' }, '✦ Broadcast'),
          h('button', { class: 'gloss aqua', onclick: () => void sweep(), id: 'btn-sweep' }, '≈ 20-seed sweep'),
        ),
      ),
      sweepBox,
      out,
    );
    rumor.addEventListener('input', () => schedule(500));
    renderChain();
    void go();
  };
}
