import { h } from './dom';

export interface WinSpec {
  id: string;
  title: string;
  icon: string;
  theme: 'bubblegum' | 'aqua' | 'lime' | 'tangerine' | 'grape' | 'chrome';
  x: number;
  y: number;
  w: number;
  h?: number;
  render: (body: HTMLElement) => void;
}

interface Win {
  spec: WinSpec;
  el: HTMLElement;
  body: HTMLElement;
  open: boolean;
}

export class WindowManager {
  private wins = new Map<string, Win>();
  private z = 10;
  private taskbar: HTMLElement;
  constructor(private desk: HTMLElement, taskbarSlot: HTMLElement) {
    this.taskbar = taskbarSlot;
  }

  register(spec: WinSpec) {
    const body = h('div', { class: 'win-body' });
    const title = h(
      'div',
      { class: 'win-title' },
      h('span', { class: 'win-icon' }, spec.icon),
      h('span', { class: 'win-name' }, spec.title),
      h(
        'span',
        { class: 'win-btns' },
        h('button', { class: 'candy min', title: 'Minimize', 'aria-label': 'Minimize', onclick: () => this.close(spec.id) }, ''),
        h('button', { class: 'candy max', title: 'Bring to front', 'aria-label': 'Focus', onclick: () => this.focus(spec.id) }, ''),
        h('button', { class: 'candy x', title: 'Close', 'aria-label': 'Close', onclick: () => this.close(spec.id) }, ''),
      ),
    );
    const el = h('section', { class: `win theme-${spec.theme}`, id: `win-${spec.id}`, style: `left:${spec.x}px;top:${spec.y}px;width:${spec.w}px;${spec.h ? `height:${spec.h}px;` : ''}display:none` }, title, body);
    el.addEventListener('mousedown', () => this.focus(spec.id));
    this.drag(el, title);
    this.desk.append(el);
    this.wins.set(spec.id, { spec, el, body, open: false });
    spec.render(body);
  }

  private drag(el: HTMLElement, handle: HTMLElement) {
    handle.addEventListener('mousedown', (e) => {
      if ((e.target as HTMLElement).closest('button')) return;
      const sx = e.clientX - el.offsetLeft;
      const sy = e.clientY - el.offsetTop;
      const move = (ev: MouseEvent) => {
        el.style.left = `${Math.max(0, ev.clientX - sx)}px`;
        el.style.top = `${Math.max(0, ev.clientY - sy)}px`;
      };
      const up = () => {
        window.removeEventListener('mousemove', move);
        window.removeEventListener('mouseup', up);
      };
      window.addEventListener('mousemove', move);
      window.addEventListener('mouseup', up);
    });
  }

  open(id: string, pos?: { x?: number; y?: number; w?: number; h?: number }) {
    const w = this.wins.get(id);
    if (!w) return;
    w.open = true;
    w.el.style.display = 'flex';
    if (pos?.x !== undefined) w.el.style.left = `${pos.x}px`;
    if (pos?.y !== undefined) w.el.style.top = `${pos.y}px`;
    if (pos?.w !== undefined) w.el.style.width = `${pos.w}px`;
    if (pos?.h !== undefined) w.el.style.height = `${pos.h}px`;
    w.el.classList.remove('pop');
    void w.el.offsetWidth;
    w.el.classList.add('pop');
    this.focus(id);
  }
  close(id: string) {
    const w = this.wins.get(id);
    if (!w) return;
    w.open = false;
    w.el.style.display = 'none';
    this.renderTaskbar();
  }
  closeAll() {
    for (const id of this.wins.keys()) this.close(id);
  }
  toggle(id: string) {
    const w = this.wins.get(id);
    if (w?.open) this.close(id);
    else this.open(id);
  }
  focus(id: string) {
    const w = this.wins.get(id);
    if (!w) return;
    w.el.style.zIndex = String(++this.z);
    for (const o of this.wins.values()) o.el.classList.toggle('focused', o === w);
    this.renderTaskbar();
  }
  isOpen(id: string) {
    return !!this.wins.get(id)?.open;
  }
  private renderTaskbar() {
    this.taskbar.replaceChildren(
      ...[...this.wins.values()]
        .filter((w) => w.open)
        .map((w) => h('button', { class: `task-btn ${w.el.classList.contains('focused') ? 'on' : ''}`, onclick: () => this.focus(w.spec.id) }, h('span', {}, w.spec.icon), ` ${w.spec.title}`)),
    );
  }
}
