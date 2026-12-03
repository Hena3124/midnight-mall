import { AI_RESIDENTS, byId, CAST } from '../data/cast';
import type { Town } from '../core/town';
import { drawSprite } from './sprites';
import { h } from './dom';

/** Logical pixel size of the mall; drawn 2x on screen with crisp pixels. */
export const MW = 400;
export const MH = 236;
export const SCALE = 2;
const RES = 3; // canvas backing-store multiplier for crisp vector shapes
const INK = '#241b45';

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
  { id: 'static', name: 'STATIC RECORDS', x: 8, y: UP, w: 70, color: '#cdbdf0', awning: ['#8e9cf0', '#f6f1e6'], sign: '#8e9cf0' },
  { id: 'pip', name: 'STICKER BOOTH', x: 86, y: UP, w: 70, color: '#f2c6dc', awning: ['#f2a9c6', '#f6f1e6'], sign: '#d98fb3' },
  { id: 'glitch', name: 'ARCADE', x: 164, y: UP, w: 72, color: '#a9dca0', awning: ['#6fb86f', '#f6f1e6'], sign: '#5aa05a' },
  { id: 'noodle', name: 'TOY STORE', x: 244, y: UP, w: 70, color: '#f7cfe0', awning: ['#cdbdf0', '#f6f1e6'], sign: '#8e7ccf' },
  { id: 'penny', name: 'TOKEN EXCHANGE', x: 322, y: UP, w: 70, color: '#d3d6e0', awning: ['#9fd0f0', '#f6f1e6'], sign: '#5f9bd0' },
  { id: 'chip', name: 'PAGER KIOSK', x: 8, y: LOW, w: 70, color: '#cfe8a0', awning: ['#b9e07a', '#f6f1e6'], sign: '#7fae3c' },
  { id: 'rolo', name: 'LOST + FOUND', x: 86, y: LOW, w: 70, color: '#f6e1b8', awning: ['#f5de7a', '#f6f1e6'], sign: '#c9a13c' },
  { id: 'bea', name: 'GUEST DESK', x: 244, y: LOW, w: 70, color: '#f9ecb0', awning: ['#f2c6dc', '#f6f1e6'], sign: '#d9b83c' },
  { id: 'dash', name: 'COURIER DOCK', x: 322, y: LOW, w: 70, color: '#f5c4cd', awning: ['#9fd0f0', '#f6f1e6'], sign: '#c9667c' },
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
    this.canvas = h('canvas', { width: MW * RES, height: MH * RES, class: 'mall-canvas' });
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

  private box(x: number, y: number, w: number, hgt: number, fill: string, r = 1.5, lw = 1) {
    const c = this.ctx;
    c.beginPath();
    c.roundRect(x, y, w, hgt, r);
    c.fillStyle = fill;
    c.fill();
    c.lineWidth = lw;
    c.strokeStyle = INK;
    c.stroke();
  }

  private sparkle(x: number, y: number, r: number, fill: string) {
    const c = this.ctx;
    c.beginPath();
    c.moveTo(x, y - r);
    c.quadraticCurveTo(x, y, x + r, y);
    c.quadraticCurveTo(x, y, x, y + r);
    c.quadraticCurveTo(x, y, x - r, y);
    c.quadraticCurveTo(x, y, x, y - r);
    c.fillStyle = fill;
    c.fill();
  }

  private draw() {
    const c = this.ctx;
    c.setTransform(RES, 0, 0, RES, 0, 0);
    c.lineJoin = 'round';
    c.lineCap = 'round';
    const blackout = new Set(CAST.filter((r) => this.town.chaos.active(r.id).some((f) => f.type === 'outage' || f.type === 'rate_limit')).map((r) => r.id));
    c.fillStyle = '#fffdf7';
    c.fillRect(0, 0, MW, MH);
    // skylight (deep indigo with sparkles + a crescent)
    c.fillStyle = '#2b2350';
    c.fillRect(0, 0, MW, 30);
    for (const s of this.stars) {
      if (Math.floor(this.t / 40 + s.p) % 5 === 0) this.sparkle(s.x, s.y + 2, 1.6, '#f6f1e6');
      else {
        c.fillStyle = '#8e9cf0';
        c.fillRect(Math.floor(s.x), Math.floor(s.y) + 2, 1, 1);
      }
    }
    c.beginPath();
    c.arc(366, 14, 6, 0, Math.PI * 2);
    c.fillStyle = '#f6f1e6';
    c.fill();
    c.beginPath();
    c.arc(369, 12, 5.4, 0, Math.PI * 2);
    c.fillStyle = '#2b2350';
    c.fill();
    c.fillStyle = INK;
    for (let x = 0; x < MW; x += 50) c.fillRect(x, 0, 1.4, 30);
    c.fillRect(0, 29, MW, 1.6);
    // upper wall + floor
    c.fillStyle = '#cdbdf0';
    c.fillRect(0, 31, MW, 50);
    this.checker(UP + 40, 22, '#f6f1e6', '#d8ccf3', 5);
    // balcony rail
    c.fillStyle = '#8e9cf0';
    c.fillRect(0, UP + 62, MW, 2.4);
    c.fillStyle = '#fffdf7';
    c.fillRect(0, UP + 64, MW, 6);
    c.fillStyle = INK;
    for (let x = 3; x < MW; x += 9) c.fillRect(x, UP + 64, 1.2, 6);
    c.fillStyle = '#f6f1e6';
    c.fillRect(0, UP + 70, MW, 3);
    c.fillStyle = INK;
    c.fillRect(0, UP + 61.4, MW, 1);
    c.fillRect(0, UP + 72.4, MW, 1);
    // lower wall + floor
    c.fillStyle = '#b8c3a3';
    c.fillRect(0, UP + 73.4, MW, LOW - UP - 73 + 40);
    this.checker(LOW + 40, MH - LOW - 40, '#f6f1e6', '#e3d6f5', 6);
    // escalator
    c.fillStyle = '#c9ccd6';
    for (let i = 0; i < 16; i++) {
      c.beginPath();
      c.roundRect(170 + i * 3.2, LOW + 30 - i * 3.3, 6, 3, 0.8);
      c.fill();
      c.lineWidth = 0.5;
      c.strokeStyle = INK;
      c.stroke();
    }
    for (const s of SHOPS) this.shop(s, blackout.has(s.id));
    this.fountain();
    this.plant(156, LOW + 22);
    this.plant(232, LOW + 22);
    const ws = [...this.walkers.values()].sort((a, b) => a.y - b.y);
    for (const w of ws) {
      const r = byId(w.id);
      const st = this.town.status.get(w.id) ?? 'idle';
      const down = st === 'down' || st === 'rate-limited';
      const moving = Math.hypot(w.tx - w.x, w.ty - w.y) > 0.6;
      const bob = moving ? Math.abs(Math.sin(this.t / 5)) * -1.4 : 0;
      c.fillStyle = 'rgba(36,27,69,0.18)';
      c.beginPath();
      c.ellipse(w.x + 6, w.y + 16, 4.6, 1.3, 0, 0, Math.PI * 2);
      c.fill();
      drawSprite(c, w.id, r.palette, w.x, w.y - 1, 1.0, { flip: w.flip, dim: down, bob: bob * 2 });
      if (st === 'working' && this.t % 40 < 20) this.sparkle(w.x + 12.5, w.y + 1, 2.2, '#f5de7a');
    }
    this.place();
  }

  private checker(y: number, hgt: number, a: string, b: string, sz: number) {
    const c = this.ctx;
    for (let yy = 0; yy < hgt; yy += sz)
      for (let x = 0; x < MW; x += sz) {
        c.fillStyle = ((x + yy) / sz) % 2 === 0 ? a : b;
        c.fillRect(x, y + yy, sz, Math.min(sz, hgt - yy));
      }
    c.fillStyle = INK;
    c.fillRect(0, y, MW, 0.8);
  }

  private shop(s: ShopDef, dark: boolean) {
    const c = this.ctx;
    const flick = dark && this.t % 50 < 3;
    this.box(s.x, s.y, s.w, 42, dark ? '#9a97ad' : s.color, 2.5, 1.1);
    // awning: scalloped stripes
    for (let i = 0; i < s.w; i += 7) {
      c.beginPath();
      c.roundRect(s.x + i, s.y + 2, Math.min(7, s.w - i), 8, [0, 0, 3, 3]);
      c.fillStyle = dark ? '#b3b1c4' : (i / 7) % 2 === 0 ? s.awning[0] : s.awning[1];
      c.fill();
      c.lineWidth = 0.7;
      c.strokeStyle = INK;
      c.stroke();
    }
    // window
    const lit = !dark || flick;
    this.box(s.x + 5, s.y + 14, s.w - 32, 22, lit ? '#fff8e6' : '#5b5878', 1.5, 0.9);
    if (lit) {
      const goods = [s.awning[0], s.sign, '#f2c6dc', '#cdbdf0'];
      for (let row = 0; row < 2; row++)
        for (let i = 0; i < Math.floor((s.w - 40) / 6); i++) {
          c.beginPath();
          c.roundRect(s.x + 8 + i * 6, s.y + 18 + row * 9, 4, 4, 1.2);
          c.fillStyle = goods[(i + row * 2 + s.x) % goods.length];
          c.fill();
          c.lineWidth = 0.5;
          c.strokeStyle = INK;
          c.stroke();
        }
    } else {
      this.sparkle(s.x + 12, s.y + 22, 2.2, '#8a87a6');
    }
    // door
    this.box(s.x + s.w - 22, s.y + 15, 16, 27, dark ? '#4d4a6a' : '#fffdf7', 2, 0.9);
    c.fillStyle = INK;
    c.fillRect(s.x + s.w - 14.5, s.y + 15, 0.7, 27);
    c.beginPath();
    c.arc(s.x + s.w - 17, s.y + 29, 0.9, 0, Math.PI * 2);
    c.fill();
  }

  private fountain() {
    const c = this.ctx;
    const { x, y } = FOUNTAIN;
    this.box(x - 29, y + 7, 58, 13, '#f6f1e6', 5, 1.1);
    this.box(x - 25, y + 9.5, 50, 6, '#9fd0f0', 3, 0.8);
    this.box(x - 2.2, y - 8, 4.4, 17, '#cdbdf0', 1.5, 0.9);
    this.box(x - 7, y - 10, 14, 4, '#f6f1e6', 2, 0.9);
    const ph = this.t / 8;
    c.fillStyle = '#9fd0f0';
    for (let i = 0; i < 5; i++) {
      const k = (ph + i * 1.3) % 5;
      c.beginPath();
      c.arc(x + (i - 2) * 3.2, y - 8 + k * 1.4 - 2 * Math.sin((k / 5) * Math.PI) * 3, 0.9, 0, Math.PI * 2);
      c.fill();
    }
    this.sparkle(x + 18, y + 12, 1.8, '#fffdf7');
    this.sparkle(x - 16, y + 13, 1.4, '#fffdf7');
  }

  private plant(x: number, y: number) {
    const c = this.ctx;
    this.box(x - 5, y + 8, 10, 8, '#f2c6dc', 1.5, 0.9);
    c.lineWidth = 0.9;
    c.strokeStyle = INK;
    for (const [dx, dy, r] of [[-4, -4, 4], [0, -7, 4.6], [4, -4, 4]] as const) {
      c.beginPath();
      c.ellipse(x + dx, y + dy + 6, r * 0.7, r, dx * 0.12, 0, Math.PI * 2);
      c.fillStyle = '#9ccf8a';
      c.fill();
      c.stroke();
    }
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
