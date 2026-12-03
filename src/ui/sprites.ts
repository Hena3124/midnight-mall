/**
 * Original pixel sprites for the Midnight Mall cast (12x16). Hand-drawn as text maps.
 * k outline, b body, a accent, t trim, w white, e eye, p blush, s shine
 */
export const SPRITES: Record<string, string[]> = {
  fountaine: [
    '....aaaa....',
    '...a.aa.a...',
    '....aaaa....',
    '.....kk.....',
    '....kbbk....',
    '...kbsbbk...',
    '..kbsbbbbk..',
    '..kbbbbbbk..',
    '.kbwebbwebk.',
    '.kbbbbbbbbk.',
    '.kbpbkkbpbk.',
    '.kbbbbbbbbk.',
    '..kbbbbbbk..',
    '...kkbbkk...',
    '..ttkkkktt..',
    '..tttttttt..',
  ],
  chip: [
    '............',
    '..kkkkkkkk..',
    '.kbbbbbbbbk.',
    '.kbwwwwwwbk.',
    '.kbwekwekbk.',
    '.kbwwwwwwbk.',
    '.kbwwkkwwbk.',
    '.kbbbbbbbbk.',
    '.kbtbtbtbbk.',
    '.kbbbbbbbbk.',
    '.kkaaaaaakk.',
    '...a.aa.a...',
    '...a.aa.a...',
    '....kaak....',
    '...kk..kk...',
    '...kk..kk...',
  ],
  static: [
    '..k......k..',
    '...k....k...',
    '....k..k....',
    '.kkkkkkkkkk.',
    '.kttttttttk.',
    '.ktawaawatk.',
    '.ktekaaketk.',
    '.ktaaawaatk.',
    '.ktawkkwatk.',
    '.kttttttttk.',
    '.kkkkkkkkkk.',
    '...kbbbbk...',
    '..kbbbbbbk..',
    '..kbbkkbbk..',
    '..kbk..kbk..',
    '..kk....kk..',
  ],
  rolo: [
    '....kkkk....',
    '..kkaaaakk..',
    '.kaakaakaak.',
    '.kaaaaaaaak.',
    'kbbbbbbbbbbk',
    'kbwebbbbwebk',
    'kbbbbbbbbbbk',
    'kbbbpkkpbbbk',
    '.kbbbbbbbbk.',
    '..kbbbbbbk..',
    '...kttttk...',
    '..kt.tt.tk..',
    '..kt.tt.tk..',
    '....kttk....',
    '...kk..kk...',
    '..kkk..kkk..',
  ],
  dash: [
    '............',
    '...kkkkkk...',
    '..kaaaaaakk.',
    '.kaaaaaaaaak',
    '.kbbbbbbbk..',
    '.kbwebwebk..',
    '.kbbbbbbbk..',
    '.kbpbkkbpk..',
    '..kbbbbbk...',
    '.kbbbbbbbk..',
    'kbbkbbbkbbk.',
    '..kbbbbbk...',
    '..kbk.kbk...',
    '.kttk.kttk..',
    '.kwwk.kwwk..',
    '.k.k...k.k..',
  ],
  pip: [
    '....kkkk....',
    '...kbbbbk...',
    '..kbsbbbbk..',
    '..kbbbaabk..',
    '..kbwebwek..',
    '..kbbbbbbk..',
    '..kbaabbbk..',
    '..kbpkkpbk..',
    '..kbbbbabk..',
    '..kbbaabbk..',
    '...kbbbbk...',
    '...kttttk...',
    '..kttttttk..',
    '.kttttttttk.',
    '.kkkkkkkkkk.',
    '............',
  ],
  bea: [
    '.....kk.....',
    '.....aa.....',
    '...kkkkkk...',
    '..ksbbbbbk..',
    '.kbsbbbbbbk.',
    '.kbwebbwebk.',
    '.kbbbbbbbbk.',
    '.kbpbkkbpbk.',
    'kttttttttttk',
    '.kkkkkkkkkk.',
    '..aakbbkaa..',
    '..aakbbkaa..',
    '...kbbbbk...',
    '...kbkkbk...',
    '...kk..kk...',
    '............',
  ],
  noodle: [
    '.....a......',
    '.....a......',
    '....kak.....',
    '..kkbbbkk...',
    '.kbbtbbtbbk.',
    'kbtbbbtbbtbk',
    'kbbwebbwebbk',
    'kbtbbbbbbtbk',
    'kbbpbkkbpbbk',
    '.kbbtbbbtbk.',
    '..kkbbbbkk..',
    '....kbbk....',
    '...kb..bk...',
    '...k....k...',
    '..kk....kk..',
    '............',
  ],
  penny: [
    '.kkkkkkkkkk.',
    '.kbbbbbbbbk.',
    '.kbttttttbk.',
    '.kbtwetwetk.',
    '.kbttttttbk.',
    '.kbbbbbbbbk.',
    '.kbkkkkkkbk.',
    '.kbbbbbbbbk.',
    '.kbbbaabbbk.',
    '.kbbaaaabbk.',
    '.kbbbaabbbk.',
    '.kbbbbbbbbk.',
    '.kttttttttk.',
    '.kkkkkkkkkk.',
    '..kk....kk..',
    '............',
  ],
  glitch: [
    'k..........k',
    'kbk......kbk',
    'kbbk....kbbk',
    '.kbbkkkkbbk.',
    '..kbbbbbbk..',
    '.kbaebbaebk.',
    '.kbbbbbbbbk.',
    '.kbwkwkwkbk.',
    '..kbbbbbbk..',
    '.kbbbbbbbbk.',
    'kbkbbbbbbkbk',
    '...kbbbbk...',
    '...kbkkbk...',
    '..kbk..kbk..',
    '..kk....kk..',
    '............',
  ],
};

export function drawSprite(
  ctx: CanvasRenderingContext2D,
  id: string,
  pal: { body: string; accent: string; trim: string },
  x: number,
  y: number,
  scale = 1,
  opts: { flip?: boolean; dim?: boolean; bob?: number } = {},
) {
  const map = SPRITES[id];
  if (!map) return;
  const colors: Record<string, string> = { k: '#1b1033', b: pal.body, a: pal.accent, t: pal.trim, w: '#ffffff', e: '#1b1033', p: '#ff7aa8', s: '#ffffffcc' };
  const by = opts.bob ?? 0;
  for (let r = 0; r < map.length; r++) {
    const row = map[r];
    for (let c = 0; c < row.length; c++) {
      const ch = row[c];
      if (ch === '.') continue;
      let col = colors[ch] ?? '#f0f';
      if (opts.dim && ch !== 'k') col = '#8a86a8';
      const cx = opts.flip ? row.length - 1 - c : c;
      ctx.fillStyle = col;
      ctx.fillRect(Math.round(x + cx * scale), Math.round(y + (r + by) * scale), scale, scale);
    }
  }
}

/** Small standalone canvas avatar for lists and cards. */
export function avatar(id: string, pal: { body: string; accent: string; trim: string }, scale = 3, dim = false): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 12 * scale;
  c.height = 16 * scale;
  c.className = 'avatar';
  const ctx = c.getContext('2d')!;
  drawSprite(ctx, id, pal, 0, 0, scale, { dim });
  return c;
}
