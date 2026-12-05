import '@fontsource/bagel-fat-one';
import '@fontsource/fredoka/400.css';
import '@fontsource/fredoka/500.css';
import '@fontsource/fredoka/600.css';
import '@fontsource/silkscreen';
import './ui/styles.css';
import { loadNoodle, mulberry32 } from './brain/model';
import { Town } from './core/town';
import type { App } from './ui/ctx';
import { h } from './ui/dom';
import { MallView } from './ui/mall';
import { WindowManager, type WinSpec } from './ui/wm';
import { brainLab } from './ui/windows/brainlab';
import { buddyList } from './ui/windows/buddy';
import { centerCourt } from './ui/windows/court';
import { arenaWindow } from './ui/windows/arena';
import { atlasWindow } from './ui/windows/atlas';
import { gymWindow } from './ui/windows/gym';
import { receiptsWindow } from './ui/windows/receipts';
import { routerWindow } from './ui/windows/router';
import { evalsWindow } from './ui/windows/evals';
import { intercom } from './ui/windows/intercom';
import { ledgerWindow } from './ui/windows/ledger';
import { mallWindow } from './ui/windows/mallwin';
import { pasteInbox } from './ui/windows/paste';
import { relayWindow } from './ui/windows/relay';
import { runLog } from './ui/windows/runlog';
import { settingsWindow } from './ui/windows/settings';
import { taskBoard } from './ui/windows/tasks';
import { workflowsWindow } from './ui/windows/workflows';

const KEY = 'midnight-mall-settings-v1';
const town = new Town({ get: () => localStorage.getItem(KEY), set: (v) => localStorage.setItem(KEY, v) });

let corpusP: Promise<any> | null = null;

async function boot() {
  const [brain, trainLog, evalData] = await Promise.all([
    loadNoodle('./brain/noodle.json').catch(() => null),
    fetch('./brain/train_log.json').then((r) => (r.ok ? r.json() : null)).catch(() => null),
    fetch('./brain/eval.json').then((r) => (r.ok ? r.json() : null)).catch(() => null),
  ]);
  town.brain = brain;

  const root = document.getElementById('app')!;
  const desk = h('main', { class: 'desk' });
  const taskSlot = h('div', { class: 'task-slot' });
  const clock = h('div', { class: 'pager' });
  const modeChip = h('button', { class: 'mode-chip', onclick: () => wm.open('settings') });
  const toasts = h('div', { class: 'toasts' });
  const icons = h('nav', { class: 'icons' });
  root.append(
    h('header', { class: 'topbar' },
      h('div', { class: 'logo' }, h('span', { class: 'logo-star' }, '✦'), h('span', { class: 'logo-text' }, 'MIDNIGHT MALL'), h('span', { class: 'logo-exe' }, '.exe')),
      h('div', { class: 'tagline' }, 'your AIs work the night shift'),
      modeChip,
    ),
    desk,
    h('footer', { class: 'taskbar' }, h('button', { class: 'start', onclick: () => icons.classList.toggle('hide') }, '✦ Open'), taskSlot, clock),
    toasts,
  );
  desk.append(icons);
  for (const [l, t, sz] of [['47%', '9%', 30], ['62%', '86%', 22], ['3%', '78%', 26], ['93%', '48%', 24]] as const)
    root.append(h('span', { class: 'spark', style: `left:${l};top:${t};font-size:${sz}px` }, '✦'));

  const wm = new WindowManager(desk, taskSlot);
  const app: App = {
    town,
    wm,
    mall: new MallView(town, mulberry32(7)),
    evalData,
    trainLog,
    corpus: () => (corpusP ??= fetch('./brain/corpus.json').then((r) => r.json())),
    shippedBrain: brain,
    liveBrain: null,
    useBrain: (b, source) => {
      town.brain = b;
      town.emit();
      app.toast(source === 'live' ? 'The town now thinks with your live-trained Noodle.' : 'Back to the shipped Noodle checkpoint.', 'ok');
    },
    toast: (msg, kind = 'info') => {
      const t = h('div', { class: `toast ${kind}` }, msg);
      toasts.prepend(t);
      while (toasts.childElementCount > 2) toasts.lastElementChild!.remove();
      setTimeout(() => t.classList.add('out'), 4800);
      setTimeout(() => t.remove(), 5400);
    },
  };

  const specs: (WinSpec & { label: string })[] = [
    { id: 'mall', label: 'Mall Map', title: 'Galleria Nova · Night Shift', icon: '◈', theme: 'bubblegum', x: 104, y: 14, w: 836, render: mallWindow(app) },
    { id: 'buddy', label: 'Buddy List', title: 'Buddy List', icon: '☻', theme: 'aqua', x: 956, y: 14, w: 470, h: 488, render: buddyList(app) },
    { id: 'intercom', label: 'Intercom', title: 'Intercom', icon: '♪', theme: 'grape', x: 956, y: 516, w: 470, h: 300, render: intercom(app) },
    { id: 'tasks', label: 'Task Board', title: 'Task Board', icon: '▤', theme: 'tangerine', x: 300, y: 40, w: 560, h: 600, render: taskBoard(app) },
    { id: 'court', label: 'Center Court', title: 'Center Court · Town Hall', icon: '◍', theme: 'aqua', x: 160, y: 30, w: 1000, h: 740, render: centerCourt(app) },
    { id: 'workflows', label: 'Workflows', title: 'Workflow Cartridges', icon: '▣', theme: 'lime', x: 200, y: 30, w: 960, h: 760, render: workflowsWindow(app) },
    { id: 'relay', label: 'Rumor Relay', title: 'Rumor Relay · watch a rumor drift', icon: '✦', theme: 'bubblegum', x: 130, y: 20, w: 1150, h: 780, render: relayWindow(app) },
    { id: 'atlas', label: 'Drift Atlas', title: 'Drift Atlas · which routes keep the story straight', icon: '◇', theme: 'grape', x: 150, y: 24, w: 1150, h: 800, render: atlasWindow(app) },
    { id: 'brain', label: 'Brain Lab', title: 'Brain Lab · Noodle', icon: '❂', theme: 'grape', x: 170, y: 24, w: 1060, h: 770, render: brainLab(app) },
    { id: 'gym', label: 'Training Gym', title: 'Training Gym · train Noodle live', icon: '▲', theme: 'lime', x: 150, y: 20, w: 1140, h: 790, render: gymWindow(app) },
    { id: 'router', label: 'Router', title: 'Router · retries, breaker, failover', icon: 'ϟ', theme: 'tangerine', x: 190, y: 24, w: 1040, h: 780, render: routerWindow(app) },
    { id: 'arena', label: 'Injection Arena', title: 'Injection Arena · beat the guard', icon: '⚑', theme: 'bubblegum', x: 170, y: 24, w: 1100, h: 780, render: arenaWindow(app) },
    { id: 'receipts', label: 'Receipts', title: 'Show me the receipts', icon: '✔', theme: 'aqua', x: 230, y: 30, w: 920, h: 760, render: receiptsWindow(app) },
    { id: 'evals', label: 'Evals', title: 'Evals Arcade', icon: '★', theme: 'lime', x: 180, y: 40, w: 980, h: 700, render: evalsWindow(app) },
    { id: 'log', label: 'Run Log', title: 'Run Log · traces', icon: '☰', theme: 'chrome', x: 150, y: 40, w: 1080, h: 720, render: runLog(app) },
    { id: 'ledger', label: 'Token Exchange', title: 'Token Exchange · cost & tokens', icon: '●', theme: 'tangerine', x: 220, y: 60, w: 900, h: 520, render: ledgerWindow(app) },
    { id: 'settings', label: 'Settings', title: 'Settings · keys stay local', icon: '⚙', theme: 'chrome', x: 330, y: 30, w: 760, h: 760, render: settingsWindow(app) },
    { id: 'paste', label: 'Paste Inbox', title: 'Paste Inbox', icon: '✂', theme: 'aqua', x: 420, y: 80, w: 560, h: 560, render: pasteInbox(app) },
  ];
  for (const s of specs) {
    wm.register(s);
    icons.append(h('button', { class: 'icon', id: `icon-${s.id}`, onclick: () => wm.open(s.id) }, h('span', { class: 'icon-img' }, s.icon), h('span', { class: 'icon-label' }, s.label)));
  }
  const params = new URLSearchParams(location.search);
  const show = params.get('show');
  wm.open('mall');
  wm.open('buddy');
  wm.open('intercom');
  if (show) for (const id of show.split(',')) wm.open(id);

  const updateChrome = () => {
    const live = town.settings.demoMode ? 0 : ['fountaine', 'chip', 'static', 'rolo'].filter((id) => town.modeOf(id) === 'live').length;
    modeChip.className = `mode-chip ${town.settings.demoMode ? 'demo' : 'live'}`;
    modeChip.textContent = town.settings.demoMode ? '◉ DEMO MODE · AI residents simulated · Noodle live' : `◉ LIVE · ${live} resident${live === 1 ? '' : 's'} on real APIs`;
  };
  town.subscribe(updateChrome);
  updateChrome();
  const tick = () => {
    const d = new Date();
    clock.textContent = d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
  };
  tick();
  setInterval(tick, 10_000);
  app.mall.start();
  if (brain) {
    town.socialEvent('static', 'chip', 'newstock');
    setTimeout(() => town.socialEvent('noodle', 'pip', 'karaoke'), 2500);
  } else app.toast('Could not load Noodle’s weights; gossip is off.', 'bad');
  (window as any).__town = town;
  (window as any).__app = app;
}

boot();
