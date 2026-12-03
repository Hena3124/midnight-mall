import { AI_RESIDENTS, byId, CAST } from '../data/cast';
import type { Town } from '../core/town';
import { drawSprite } from './sprites';
import { h } from './dom';

/** Logical pixel size of the mall; drawn 2x on screen with crisp pixels. */
export const MW = 400;
export const MH = 236;
export const SCALE = 2;

interface ShopDef {
  id: string;
  name: string;
  x: number;
  y: number;
  w: number;
  color: string;
  awning: [string, string];
  sign: string;
}

const UP = 34;
const LOW = 132;
export const SHOPS: ShopDef[] = [
  { id: 'static', name: 'STATIC RECORDS', x: 8, y: UP, w: 70, color: '#3b2a7a', awning: ['#c9a7ff', '#5b2fa8'], sign: '#3dfcff' },
  { id: 'pip', name: 'STICKER BOOTH', x: 86, y: UP, w: 70, color: '#7a2a68', awning: ['#ff9be8', '#ffffff'], sign: '#b6ff3d' },
  { id: 'glitch', name: 'ARCADE', x: 164, y: UP, w: 72, color: '#123d2a', awning: ['#5dff9b', '#1b1033'], sign: '#ff3d6e' },
  { id: 'noodle', name: 'TOY STORE', x: 244, y: UP, w: 70, color: '#6a2a4a', awning: ['#ffc2d6', '#7a5cff'], sign: '#ffc2d6' },
  { id: 'penny', name: 'TOKEN EXCHANGE', x: 322, y: UP, w: 70, color: '#2e3a52', awning: ['#ffcf3f', '#5c6b82'], sign: '#ffcf3f' },
  { id: 'chip', name: 'PAGER KIOSK', x: 8, y: LOW, w: 70, color: '#1f4a2a', awning: ['#9dff7a', '#ff5fa2'], sign: '#9dff7a' },
  { id: 'rolo', name: 'LOST + FOUND', x: 86, y: LOW, w: 70, color: '#5a3212', awning: ['#ffb36b', '#fff3a0'], sign: '#ffb36b' },
  { id: 'bea', name: 'GUEST DESK', x: 244, y: LOW, w: 70, color: '#5a4a12', awning: ['#fff07a', '#ff7ab8'], sign: '#fff07a' },
  { id: 'dash', name: 'COURIER DOCK', x: 322, y: LOW, w: 70, color: '#5a1222', awning: ['#ff6b6b', '#ffffff'], sign: '#ff9b9b' },
];
export const FOUNTAIN = { x: 200, y: 182 };

interface Walker {
  id: string;
  x: number;
  y: number;
  tx: number;
  ty: number;
  flip: boolean;
  wait: number;
  bubble: string;
  bubbleUntil: number;
}

const MOOD_ICON: Record<string, string> = { calm: '~', gasp: '!?', laugh: 'ha!', panic: '!!!', shrug: 'meh' };

export class MallView {
  canvas: HTMLCanvasElement;
  overlay: HTMLElement;
  el: HTMLElement;
  private ctx: CanvasRenderingContext2D;
  private walkers = new Map<string, Walker>();
  private bubbles = new Map<string, HTMLElement>();
  private t = 0;
  private stars: { x: number; y: number; p: number }[] = [];
  private lastFeedTs = 0;

  constructor(private town: Town, rnd: () => number) {
    this.canvas = h('canvas', { width: MW, height: MH, class: 'mall-canvas' });
    this.ctx = this.canvas.getContext('2d')!;
    this.overlay = h('div', { class: 'mall-overlay' });
    this.el = h('div', { class: 'mall-wrap', style: `width:${MW * SCALE}px;height:${MH * SCALE}px` }, this.canvas, this.overlay);
    for (let i = 0; i < 40; i++) this.stars.push({ x: rnd() * MW, y: rnd() * 22, p: rnd() * 6 });
    for (const s of SHOPS) this.overlay.append(h('div', { class: 'shop-sign', style: `left:${(s.x + s.w / 2) * SCALE}px;top:${(s.y - 9) * SCALE}px;color:${s.sign};text-shadow:0 0 6px ${s.sign}` }, s.name));
    this.overlay.append(h('div', { class: 'shop-sign court', style: `left:${FOUNTAIN.x * SCALE}px;top:${(LOW - 6) * SCALE}px` }, 'CENTER COURT'));
    for (const c of CAST) {
      const home = this.home(c.id);
      const jitter = (rnd() - 0.5) * 30;
      this.walkers.set(c.id, { id: c.id, x: home.x + jitter, y: home.y, tx: home.x, ty: home.y, flip: false, wait: rnd() * 120, bubble: '', bubbleUntil: 0 });
      const b = h('div', { class: 'bubble', style: 'display:none' });
      this.bubbles.set(c.id, b);
      this.overlay.append(b);
    }
  }

  home(id: string): { x: number; y: number } {
    if (id === 'fountaine') return { x: FOUNTAIN.x - 6, y: FOUNTAIN.y - 2 };
    const s = SHOPS.find((x) => x.id === id)!;
    const floorY = s.y === UP ? UP + 46 : LOW + 46;
    return { x: s.x + s.w / 2 - 6, y: floorY };
  }

  say(id: string, text: string, ms = 4200) {
    const w = this.walkers.get(id);
    if (!w) return;
    w.bubble = text;
    w.bubbleUntil = performance.now() + ms;
  }

  /** Send a resident to another shop (e.g. a workflow step) then back home. */
  visit(id: string, shopOf: string) {
    const w = this.walkers.get(id);
    if (!w) return;
    const d = shopOf === 'fountaine' ? { x: FOUNTAIN.x + 14, y: FOUNTAIN.y } : this.home(shopOf);
    w.tx = d.x + 10;
    w.ty = d.y;
    w.wait = 200;
  }

  start() {
    const loop = () => {
      this.tick();
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  tick() {
    this.t++;
    const feed = this.town.feed[0];
    if (feed && feed.ts !== this.lastFeedTs) {
      this.lastFeedTs = feed.ts;
      this.say(feed.speaker, feed.text.length > 70 ? `${feed.text.slice(0, 68)}…` : feed.text);
    }
    for (const w of this.walkers.values()) this.step(w);
    this.draw();
  }

  private step(w: Walker) {
    const st = this.town.status.get(w.id) ?? 'idle';
    if (st === 'down' || st === 'rate-limited') return;
    const dx = w.tx - w.x;
    const dy = w.ty - w.y;
    const d = Math.hypot(dx, dy);
    if (d > 0.6) {
      const sp = st === 'working' ? 0.9 : 0.35;
      w.x += (dx / d) * sp;
      w.y += (dy / d) * sp;
      w.flip = dx < 0;
    } else if (--w.wait <= 0) {
      const home = this.home(w.id);
      const roam = Math.random() < 0.15 && w.id !== 'fountaine';
      const floor = home.y;
      w.tx = roam ? FOUNTAIN.x - 30 + Math.random() * 60 : home.x + (Math.random() - 0.5) * 36;
      w.ty = roam ? FOUNTAIN.y + 4 + Math.random() * 10 : floor + (Math.random() - 0.5) * 6;
      w.wait = 90 + Math.random() * 240;
    }
  }

  private draw() {
    const c = this.ctx;
    const blackout = new Set(CAST.filter((r) => this.town.chaos.active(r.id).some((f) => f.type === 'outage' || f.type === 'rate_limit')).map((r) => r.id));
    // skylight
    const g = c.createLinearGradient(0, 0, 0, 30);
    g.addColorStop(0, '#120a3a');
    g.addColorStop(1, '#3a1a6a');
    c.fillStyle = g;
    c.fillRect(0, 0, MW, 30);
    for (const s of this.stars) {
      c.fillStyle = (Math.floor(this.t / 20 + s.p) % 6 === 0) ? '#ffffff' : '#9a8cff';
      c.fillRect(Math.floor(s.x), Math.floor(s.y), 1, 1);
    }
    c.fillStyle = '#fff6b0';
    for (const [dx, dy, w] of [[3, 0, 4], [1, 1, 7], [0, 2, 9], [0, 3, 9], [0, 4, 9], [0, 5, 9], [0, 6, 9], [1, 7, 7], [3, 8, 4]]) c.fillRect(358 + dx, 4 + dy, w, 1);
    c.fillStyle = '#1a0e44';
    for (const [dx, dy, w] of [[5, 1, 4], [4, 2, 6], [4, 3, 6], [4, 4, 6], [4, 5, 6], [4, 6, 6], [5, 7, 4]]) c.fillRect(358 + dx, 4 + dy, w, 1);
    // skylight frame
    c.fillStyle = '#c9c3e8';
    for (let x = 0; x < MW; x += 50) c.fillRect(x, 0, 2, 30);
    c.fillRect(0, 28, MW, 3);
    // upper wall + floor
    c.fillStyle = '#2a1a55';
    c.fillRect(0, 31, MW, 50);
    this.floor(UP + 40, 22, '#e9e4ff', '#b9b0ea');
    // balcony rail with glow
    c.fillStyle = '#ff7ad9';
    c.fillRect(0, UP + 62, MW, 2);
    c.fillStyle = '#8affff';
    for (let x = 4; x < MW; x += 8) c.fillRect(x, UP + 64, 2, 6);
    c.fillStyle = '#d7d2f5';
    c.fillRect(0, UP + 70, MW, 3);
    // lower wall + floor
    c.fillStyle = '#1e1442';
    c.fillRect(0, UP + 73, MW, LOW - UP - 73 + 40);
    this.floor(LOW + 40, MH - LOW - 40, '#ffffff', '#ffb8e6');
    // escalator
    c.fillStyle = '#9aa3c7';
    for (let i = 0; i < 18; i++) c.fillRect(170 + i * 3, LOW + 30 - i * 3.3, 6, 3);
    c.fillStyle = '#5b2fa8';
    c.fillRect(168, LOW + 30, 4, 10);
    for (const s of SHOPS) this.shop(s, blackout.has(s.id));
    this.fountain();
    this.palm(156, LOW + 22);
    this.palm(232, LOW + 22);
    // residents sorted by y
    const ws = [...this.walkers.values()].sort((a, b) => a.y - b.y);
    for (const w of ws) {
      const r = byId(w.id);
      const st = this.town.status.get(w.id) ?? 'idle';
      const down = st === 'down' || st === 'rate-limited';
      const moving = Math.hypot(w.tx - w.x, w.ty - w.y) > 0.6;
      const bob = moving ? (Math.floor(this.t / 8) % 2) * -1 : 0;
      c.fillStyle = 'rgba(27,16,51,0.25)';
      c.fillRect(Math.round(w.x + 2), Math.round(w.y + 15), 8, 2);
      drawSprite(c, w.id, r.palette, w.x, w.y, 1, { flip: w.flip, dim: down, bob });
      if (st === 'working' && this.t % 30 < 15) {
        c.fillStyle = '#fff36b';
        c.fillRect(Math.round(w.x + 12), Math.round(w.y - 1), 2, 2);
      }
    }
    this.place();
  }

  private floor(y: number, hgt: number, a: string, b: string) {
    const c = this.ctx;
    for (let yy = 0; yy < hgt; yy += 6)
      for (let x = 0; x < MW; x += 6) {
        c.fillStyle = ((x + yy) / 6) % 2 === 0 ? a : b;
        c.fillRect(x, y + yy, 6, Math.min(6, hgt - yy));
      }
  }

  private shop(s: ShopDef, dark: boolean) {
    const c = this.ctx;
    const flick = dark && this.t % 50 < 3;
    c.fillStyle = '#1b1033';
    c.fillRect(s.x - 1, s.y - 1, s.w + 2, 42);
    c.fillStyle = s.color;
    c.fillRect(s.x, s.y, s.w, 40);
    // awning stripes
    for (let i = 0; i < s.w; i += 6) {
      c.fillStyle = (i / 6) % 2 === 0 ? s.awning[0] : s.awning[1];
      c.fillRect(s.x + i, s.y + 2, Math.min(6, s.w - i), 6);
    }
    c.fillStyle = '#1b1033';
    for (let i = 0; i < s.w; i += 6) c.fillRect(s.x + i + 2, s.y + 8, 2, 1);
    // window glow
    const glow = dark && !flick ? '#120a24' : s.sign;
    c.fillStyle = glow;
    c.globalAlpha = dark && !flick ? 1 : 0.35;
    c.fillRect(s.x + 4, s.y + 12, s.w - 30, 22);
    c.globalAlpha = 1;
    c.fillStyle = '#1b1033';
    c.fillRect(s.x + 4, s.y + 22, s.w - 30, 1);
    if (!dark) {
      const goods = [s.awning[0], s.sign, '#ffffff', s.awning[1]];
      for (let row = 0; row < 2; row++)
        for (let i = 0; i < Math.floor((s.w - 34) / 5); i++) {
          c.fillStyle = goods[(i + row * 2 + s.x) % goods.length];
          c.fillRect(s.x + 7 + i * 5, s.y + 18 + row * 10, 3, 3);
        }
      c.fillStyle = '#ffffff';
      c.fillRect(s.x + 6, s.y + 13, 6, 1);
    }
    // door
    c.fillStyle = dark ? '#0d0820' : '#ffe9fb';
    c.fillRect(s.x + s.w - 22, s.y + 14, 16, 26);
    c.fillStyle = '#1b1033';
    c.fillRect(s.x + s.w - 15, s.y + 14, 1, 26);
    if (dark) {
      c.fillStyle = '#ff3d6e';
      c.fillRect(s.x + 8, s.y + 26, 2, 2);
    }
  }

  private fountain() {
    const c = this.ctx;
    const { x, y } = FOUNTAIN;
    c.fillStyle = '#1b1033';
    c.fillRect(x - 28, y + 8, 56, 12);
    c.fillStyle = '#c9c3e8';
    c.fillRect(x - 27, y + 9, 54, 10);
    c.fillStyle = '#5ad7ff';
    c.fillRect(x - 24, y + 10, 48, 5);
    c.fillStyle = '#c9c3e8';
    c.fillRect(x - 2, y - 8, 4, 18);
    const ph = this.t / 6;
    c.fillStyle = '#bff3ff';
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + ph * 0.2;
      const r = 4 + ((ph + i) % 5) * 2;
      c.fillRect(Math.round(x + Math.cos(a) * r), Math.round(y - 8 + Math.sin(a) * 2 - ((ph + i) % 5)), 1, 2);
    }
    c.fillStyle = '#ffd84a';
    c.fillRect(x - 12, y + 12, 2, 1);
    c.fillRect(x + 9, y + 13, 2, 1);
  }

  private palm(x: number, y: number) {
    const c = this.ctx;
    c.fillStyle = '#ff7ad9';
    c.fillRect(x - 5, y + 8, 10, 8);
    c.fillStyle = '#7a4a22';
    c.fillRect(x - 1, y - 6, 2, 14);
    c.fillStyle = '#3dd68c';
    for (const [dx, dy] of [[-7, -7], [-4, -9], [0, -10], [4, -9], [7, -7], [-8, -5], [8, -5]]) c.fillRect(x + dx - 2, y + dy, 4, 2);
  }

  private place() {
    const now = performance.now();
    for (const [id, b] of this.bubbles) {
      const w = this.walkers.get(id)!;
      const st = this.town.status.get(id) ?? 'idle';
      let text = '';
      let cls = 'bubble';
      if (st === 'down') {
        text = 'zzz… power out';
        cls += ' bad';
      } else if (st === 'rate-limited') {
        text = '429 slow down';
        cls += ' bad';
      } else if (st === 'working') {
        text = 'working…';
        cls += ' busy';
      } else if (this.town.paste.pending().some((p) => p.residentId === id)) {
        text = 'paste my answer!';
        cls += ' busy';
      } else if (w.bubbleUntil > now) text = w.bubble;
      const mood = this.town.moods.get(id);
      if (!text && mood && this.t % 600 < 140 && AI_RESIDENTS.some((r) => r.id === id)) {
        text = MOOD_ICON[mood] ?? '';
        cls += ' mood';
      }
      if (!text) {
        b.style.display = 'none';
        continue;
      }
      b.className = cls;
      b.textContent = text;
      b.style.display = 'block';
      b.style.left = `${(w.x + 6) * SCALE}px`;
      b.style.top = `${(w.y - 2) * SCALE}px`;
    }
  }
}
