import { CAST } from '../../data/cast';
import type { GuardMode } from '../../core/guard';
import type { ProviderKind } from '../../providers/types';
import type { App } from '../ctx';
import { h } from '../dom';

export function settingsWindow(app: App) {
  return (body: HTMLElement) => {
    const s = app.town.settings;
    const keyField = (k: keyof typeof s.keys, label: string) => {
      const inp = h('input', { class: 'field', type: 'password', autocomplete: 'off', placeholder: 'not set', value: s.keys[k] });
      inp.addEventListener('change', () => ((s.keys[k] = inp.value.trim()), app.town.save()));
      return h('label', { class: 'row' }, h('span', {}, label), inp);
    };
    const demo = h('input', { type: 'checkbox', checked: s.demoMode });
    demo.addEventListener('change', () => ((s.demoMode = demo.checked), app.town.save(), app.toast(demo.checked ? 'Demo mode on: AI residents are simulated.' : 'Live mode: residents with keys call real APIs; the rest stay simulated or paste-in.', 'info')));
    const guard = h('select', { class: 'field' }, (['strict', 'fence', 'off'] as GuardMode[]).map((g) => h('option', { value: g, selected: g === s.guardMode }, g)));
    guard.addEventListener('change', () => ((s.guardMode = guard.value as GuardMode), app.town.save()));
    const base = h('input', { class: 'field', value: s.customBaseUrl });
    base.addEventListener('change', () => ((s.customBaseUrl = base.value.trim()), app.town.save()));
    const kinds: ProviderKind[] = ['anthropic', 'openai', 'xai', 'custom', 'happenstance', 'paste'];
    const bindings = CAST.filter((c) => c.type === 'ai').map((c) => {
      const b = s.bindings[c.id];
      const kind = h('select', { class: 'mini' }, kinds.map((k) => h('option', { value: k, selected: k === b.kind }, k)));
      const model = h('input', { class: 'mini', value: b.model, title: 'Model name (or tool name for paste-in)' });
      const url = h('input', { class: 'mini', value: b.url ?? '', placeholder: 'tool link (paste-in)' });
      const save = () => ((s.bindings[c.id] = { kind: kind.value as ProviderKind, model: model.value.trim(), url: url.value.trim() || undefined }), app.town.save());
      kind.addEventListener('change', save);
      model.addEventListener('change', save);
      url.addEventListener('change', save);
      return h('div', { class: 'bind-row' }, h('b', {}, c.name), h('small', {}, c.tool), kind, model, url);
    });
    const rates = Object.entries(s.rates).filter(([k]) => !['sim', 'paste', 'happenstance'].includes(k)).map(([k, r]) => {
      const i = h('input', { class: 'mini num', type: 'number', step: '0.01', value: r.inputPerM });
      const o = h('input', { class: 'mini num', type: 'number', step: '0.01', value: r.outputPerM });
      const save = () => ((s.rates[k] = { inputPerM: Number(i.value), outputPerM: Number(o.value) }), app.town.save());
      i.addEventListener('change', save);
      o.addEventListener('change', save);
      return h('div', { class: 'bind-row' }, h('b', {}, k), h('small', {}, 'in / out USD per 1M'), i, o);
    });
    body.append(
      h('div', { class: 'settings' },
        h('label', { class: 'toggle' }, demo, h('span', {}, 'Demo mode (simulate every AI resident; no network calls)')),
        h('h4', {}, 'Your API keys'),
        h('p', { class: 'note' }, 'Bring your own keys. They are stored only in this browser (localStorage) and sent only to the provider you picked. Nothing is committed or sent anywhere else. Browser storage is not a vault: use low-limit keys.'),
        keyField('anthropic', 'Anthropic'), keyField('openai', 'OpenAI'), keyField('xai', 'xAI'), keyField('happenstance', 'Happenstance'), keyField('custom', 'Custom endpoint key'),
        h('label', { class: 'row' }, h('span', {}, 'Custom base URL'), base),
        h('h4', {}, 'Who runs on what'),
        h('p', { class: 'note' }, 'Model names are editable; use one your account can access. Tools with no public API run as paste-in.'),
        bindings,
        h('h4', {}, 'Guardrails & rates'),
        h('label', { class: 'row' }, h('span', {}, 'Injection guard'), guard),
        rates,
        h('button', { class: 'gloss ghost', onclick: () => { for (const k of Object.keys(s.keys)) (s.keys as Record<string, string>)[k] = ''; app.town.save(); app.toast('Keys cleared from this browser.', 'ok'); } }, 'Forget all keys'),
      ),
    );
  };
}
