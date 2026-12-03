/**
 * Original flat vector characters for the Midnight Mall cast: thick dark outlines,
 * simple shapes, pastel fills (in the spirit of flat retro-console illustrations).
 * Each character is drawn in a 12 x 16 unit box so it scales cleanly at any size.
 */
export type Palette = { body: string; accent: string; trim: string };

const INK = '#241b45';
const WHITE = '#fffdf7';
const CHEEK = '#f4a6c0';
const LW = 0.85;

type Ctx = CanvasRenderingContext2D;

function rr(c: Ctx, x: number, y: number, w: number, h: number, r: number, fill?: string, stroke = true) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  if (fill) {
    c.fillStyle = fill;
    c.fill();
  }
  if (stroke) c.stroke();
}
function ell(c: Ctx, x: number, y: number, rx: number, ry: number, fill?: string, stroke = true) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  if (fill) {
    c.fillStyle = fill;
    c.fill();
  }
  if (stroke) c.stroke();
}
function poly(c: Ctx, pts: number[][], fill?: string, close = true) {
  c.beginPath();
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  if (close) c.closePath();
  if (fill) {
    c.fillStyle = fill;
    c.fill();
  }
  c.stroke();
}
function dot(c: Ctx, x: number, y: number, r = 0.55) {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fillStyle = INK;
  c.fill();
}
function eyes(c: Ctx, cx: number, y: number, gap = 1.7, r = 0.55) {
  dot(c, cx - gap, y, r);
  dot(c, cx + gap, y, r);
  c.fillStyle = WHITE;
  c.fillRect(cx - gap - 0.25, y - 0.35, 0.3, 0.3);
  c.fillRect(cx + gap - 0.25, y - 0.35, 0.3, 0.3);
}
function cheeks(c: Ctx, cx: number, y: number, gap = 2.8) {
  c.fillStyle = CHEEK;
  ell(c, cx - gap, y, 0.7, 0.45, CHEEK, false);
  ell(c, cx + gap, y, 0.7, 0.45, CHEEK, false);
}
function smile(c: Ctx, cx: number, y: number, w = 1.2) {
  c.beginPath();
  c.moveTo(cx - w, y);
  c.quadraticCurveTo(cx, y + 1.1, cx + w, y);
  c.stroke();
}
function feet(c: Ctx, y: number, fill: string, xs = [3.8, 8.2]) {
  for (const x of xs) rr(c, x - 1.3, y, 2.6, 1.3, 0.6, fill);
}
function shine(c: Ctx, x: number, y: number, w: number, h: number) {
  c.fillStyle = 'rgba(255,255,255,0.55)';
  c.beginPath();
  c.roundRect(x, y, w, h, Math.min(w, h) / 2);
  c.fill();
}
function sparkle(c: Ctx, x: number, y: number, r: number, fill: string) {
  poly(c, [[x, y - r], [x + r * 0.28, y - r * 0.28], [x + r, y], [x + r * 0.28, y + r * 0.28], [x, y + r], [x - r * 0.28, y + r * 0.28], [x - r, y], [x - r * 0.28, y - r * 0.28]], fill);
}

const DRAW: Record<string, (c: Ctx, p: Palette) => void> = {
  // water drop with a tiny crown
  fountaine(c, p) {
    poly(c, [[4.6, 2.4], [5.2, 0.8], [6, 1.9], [6.8, 0.8], [7.4, 2.4]], p.accent);
    c.beginPath();
    c.moveTo(6, 2);
    c.bezierCurveTo(6.2, 4, 10.6, 6.4, 10.6, 10.2);
    c.bezierCurveTo(10.6, 13, 8.6, 14.4, 6, 14.4);
    c.bezierCurveTo(3.4, 14.4, 1.4, 13, 1.4, 10.2);
    c.bezierCurveTo(1.4, 6.4, 5.8, 4, 6, 2);
    c.fillStyle = p.body;
    c.fill();
    c.stroke();
    shine(c, 3, 8, 1.1, 3);
    eyes(c, 6, 10.4);
    cheeks(c, 6, 11.7, 2.7);
    smile(c, 6, 11.9, 0.9);
    feet(c, 14.5, p.trim, [4.6, 7.4]);
  },
  // handheld pager / console with screen face
  chip(c, p) {
    c.beginPath();
    c.moveTo(6, 1);
    c.lineTo(6, 2.6);
    c.stroke();
    ell(c, 6, 1, 0.7, 0.7, p.accent);
    rr(c, 1.5, 2.6, 9, 10.2, 2, p.body);
    rr(c, 2.8, 4, 6.4, 4.6, 1, WHITE);
    eyes(c, 6, 6.2, 1.5);
    smile(c, 6, 7.2, 0.8);
    cheeks(c, 6, 7.5, 2.4);
    ell(c, 3.8, 10.6, 0.9, 0.9, p.accent);
    rr(c, 6, 10, 3, 1.2, 0.6, p.trim);
    feet(c, 12.8, p.trim);
  },
  // boombox radio DJ
  static(c, p) {
    c.beginPath();
    c.moveTo(8.8, 3.4);
    c.lineTo(10.6, 0.8);
    c.stroke();
    ell(c, 10.6, 0.8, 0.6, 0.6, p.accent);
    rr(c, 0.8, 3.4, 10.4, 8.4, 1.8, p.body);
    ell(c, 3, 8.4, 1.6, 1.6, p.accent);
    ell(c, 9, 8.4, 1.6, 1.6, p.accent);
    ell(c, 3, 8.4, 0.5, 0.5, INK, false);
    ell(c, 9, 8.4, 0.5, 0.5, INK, false);
    rr(c, 3.2, 4.4, 5.6, 2.4, 1, WHITE);
    eyes(c, 6, 5.6, 1.3, 0.45);
    smile(c, 6, 9.4, 0.7);
    feet(c, 11.8, p.trim, [3, 9]);
  },
  // rolodex wheel with card tabs
  rolo(c, p) {
    for (let i = 0; i < 5; i++) rr(c, 2 + i * 1.7, 1.2 + Math.abs(2 - i) * 0.5, 1.4, 3, 0.5, i % 2 ? p.accent : WHITE);
    ell(c, 6, 9, 5, 4.6, p.body);
    ell(c, 6, 9, 3.3, 3, WHITE, false);
    eyes(c, 6, 8.4, 1.5);
    cheeks(c, 6, 9.8, 2.6);
    smile(c, 6, 10, 0.8);
    feet(c, 13.4, p.trim, [4, 8]);
  },
  // courier with cap and skates
  dash(c, p) {
    ell(c, 6, 6.6, 4.4, 4.2, '#f9dcc4');
    c.beginPath();
    c.moveTo(1.8, 5.6);
    c.bezierCurveTo(2, 1.6, 10, 1.6, 10.2, 5.6);
    c.closePath();
    c.fillStyle = p.body;
    c.fill();
    c.stroke();
    rr(c, 6.4, 4.6, 5, 1.3, 0.6, p.body);
    eyes(c, 6, 7, 1.6);
    cheeks(c, 6, 8.2, 2.6);
    smile(c, 6, 8.2, 0.8);
    rr(c, 3, 10.8, 6, 2.6, 1.2, p.accent);
    rr(c, 2.2, 13.4, 3.4, 1.4, 0.7, p.trim);
    rr(c, 6.4, 13.4, 3.4, 1.4, 0.7, p.trim);
    ell(c, 3.3, 15.4, 0.7, 0.7, WHITE);
    ell(c, 8.7, 15.4, 0.7, 0.7, WHITE);
  },
  // lava lamp
  pip(c, p) {
    rr(c, 3.2, 12.6, 5.6, 2.8, 1.2, p.trim);
    c.beginPath();
    c.moveTo(4, 12.6);
    c.lineTo(3.3, 3.6);
    c.quadraticCurveTo(6, 0.2, 8.7, 3.6);
    c.lineTo(8, 12.6);
    c.closePath();
    c.fillStyle = p.body;
    c.fill();
    c.stroke();
    ell(c, 5.6, 4.6, 0.8, 0.8, p.accent);
    ell(c, 7, 10.8, 0.7, 0.7, p.accent);
    shine(c, 4.4, 3.8, 0.8, 4);
    eyes(c, 6, 7.4, 1.3, 0.5);
    cheeks(c, 6, 8.5, 2);
    smile(c, 6, 8.6, 0.6);
  },
  // service bell
  bea(c, p) {
    rr(c, 5.3, 0.8, 1.4, 1.4, 0.6, p.trim);
    c.beginPath();
    c.moveTo(1.2, 12.4);
    c.bezierCurveTo(1.2, 3.2, 10.8, 3.2, 10.8, 12.4);
    c.closePath();
    c.fillStyle = p.body;
    c.fill();
    c.stroke();
    shine(c, 3, 5.2, 1, 3);
    rr(c, 0.6, 12.4, 10.8, 2, 1, p.trim);
    eyes(c, 6, 9, 1.8);
    cheeks(c, 6, 10.2, 3);
    smile(c, 6, 10.2, 0.9);
    sparkle(c, 10.4, 3.4, 1.1, p.accent);
  },
  // the homegrown brain: pink blob with antenna and folds
  noodle(c, p) {
    c.beginPath();
    c.moveTo(6, 0.8);
    c.lineTo(6, 3);
    c.stroke();
    sparkle(c, 6, 1, 1.1, p.accent);
    c.beginPath();
    c.ellipse(6, 8.2, 5.2, 4.6, 0, 0, Math.PI * 2);
    c.fillStyle = p.body;
    c.fill();
    c.stroke();
    c.beginPath();
    c.moveTo(6, 3.8);
    c.quadraticCurveTo(4.6, 5.4, 6, 6.4);
    c.moveTo(2.6, 6);
    c.quadraticCurveTo(3.8, 5.4, 4, 4.4);
    c.moveTo(9.4, 6);
    c.quadraticCurveTo(8.2, 5.4, 8, 4.4);
    c.lineWidth = 0.5;
    c.stroke();
    c.lineWidth = LW;
    eyes(c, 6, 8.2, 1.7);
    cheeks(c, 6, 9.4, 2.8);
    smile(c, 6, 9.6, 0.9);
    feet(c, 12.6, p.trim, [4.4, 7.6]);
  },
  // change machine
  penny(c, p) {
    rr(c, 1.6, 1.4, 8.8, 12, 1.6, p.body);
    rr(c, 2.8, 2.8, 6.4, 3.8, 0.9, WHITE);
    eyes(c, 6, 4.6, 1.5, 0.45);
    rr(c, 4.2, 7.6, 3.6, 0.9, 0.45, INK, false);
    ell(c, 6, 10.8, 1.4, 1.4, p.accent);
    c.beginPath();
    c.moveTo(6, 10);
    c.lineTo(6, 11.6);
    c.lineWidth = 0.5;
    c.stroke();
    c.lineWidth = LW;
    rr(c, 3.4, 12.6, 5.2, 0.9, 0.4, p.trim);
    feet(c, 13.4, p.trim);
  },
  // arcade gremlin with jagged ears
  glitch(c, p) {
    poly(c, [[1.2, 7], [0.3, 2.2], [3.6, 4.4]], p.body);
    poly(c, [[10.8, 7], [11.7, 2.2], [8.4, 4.4]], p.body);
    c.beginPath();
    c.roundRect(1.6, 3.6, 8.8, 8.6, 3.4);
    c.fillStyle = p.body;
    c.fill();
    c.stroke();
    rr(c, 2.8, 5, 2.6, 2.4, 0.6, WHITE);
    rr(c, 6.6, 5, 2.6, 2.4, 0.6, WHITE);
    dot(c, 4.2, 6.3, 0.5);
    dot(c, 7.8, 6.3, 0.5);
    poly(c, [[3.4, 9.2], [4.4, 10.4], [5.4, 9.2], [6.6, 10.4], [7.6, 9.2], [8.6, 10.4]], undefined, false);
    sparkle(c, 10.6, 11.6, 0.9, p.accent);
    feet(c, 12.2, p.trim, [4, 8]);
  },
};

export function drawSprite(
  ctx: Ctx,
  id: string,
  pal: Palette,
  x: number,
  y: number,
  scale = 1,
  opts: { flip?: boolean; dim?: boolean; bob?: number } = {},
) {
  const fn = DRAW[id];
  if (!fn) return;
  ctx.save();
  ctx.translate(x, y + (opts.bob ?? 0) * scale * 0.5);
  ctx.scale(scale, scale);
  if (opts.flip) {
    ctx.translate(12, 0);
    ctx.scale(-1, 1);
  }
  ctx.lineWidth = LW;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = INK;
  const p = opts.dim ? { body: '#bfc2cc', accent: '#d9dbe2', trim: '#9ea2b0' } : pal;
  fn(ctx, p);
  ctx.restore();
}

/** Small standalone canvas avatar for lists and cards (rendered at 3x for crisp edges). */
export function avatar(id: string, pal: Palette, scale = 3, dim = false): HTMLCanvasElement {
  const R = 3;
  const c = document.createElement('canvas');
  c.width = 12 * scale * R;
  c.height = 16 * scale * R;
  c.style.width = `${12 * scale}px`;
  c.style.height = `${16 * scale}px`;
  c.className = 'avatar';
  const ctx = c.getContext('2d')!;
  drawSprite(ctx, id, pal, 0, 0, scale * R, { dim });
  return c;
}
