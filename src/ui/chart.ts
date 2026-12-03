/** Tiny SVG line chart with a log-scale y axis, used by the Training Gym. */
export interface Series {
  cls: string;
  pts: { x: number; y: number }[];
  marks?: boolean;
}
export interface HLine {
  y: number;
  label: string;
  cls?: string;
}

export function logChart(series: Series[], o: { xMax: number; yMin: number; yMax: number; hlines?: HLine[]; xLabel?: string; W?: number; H?: number }): string {
  const W = o.W ?? 460, H = o.H ?? 210;
  const L = 38, R = 8, T = 10, B = 26;
  const lo = Math.log(o.yMin), hi = Math.log(o.yMax);
  const X = (x: number) => L + (Math.min(x, o.xMax) / Math.max(1, o.xMax)) * (W - L - R);
  const Y = (y: number) => T + (1 - (Math.log(Math.min(Math.max(y, o.yMin), o.yMax)) - lo) / (hi - lo)) * (H - T - B);
  const ticks = [o.yMin, Math.exp((lo + hi) / 2), o.yMax].map((v) => `<text x="0" y="${Y(v) + 3}">${v.toFixed(2)}</text><line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" class="grid"/>`).join('');
  const hl = (o.hlines ?? []).map((l) => `<line x1="${L}" x2="${W - R}" y1="${Y(l.y)}" y2="${Y(l.y)}" class="ref ${l.cls ?? ''}"/><text x="${W - R - 2}" y="${Y(l.y) - 3}" text-anchor="end" class="reftext">${l.label}</text>`).join('');
  const lines = series
    .map((s) => {
      if (!s.pts.length) return '';
      const d = s.pts.map((p, i) => `${i ? 'L' : 'M'}${X(p.x).toFixed(1)},${Y(p.y).toFixed(1)}`).join(' ');
      const dots = s.marks ? s.pts.map((p) => `<rect x="${X(p.x) - 3}" y="${Y(p.y) - 3}" width="6" height="6" class="pt ${s.cls}"/>`).join('') : '';
      return `<path d="${d}" class="ln ${s.cls}"/>${dots}`;
    })
    .join('');
  return `<svg viewBox="0 0 ${W} ${H}" class="chart"><rect x="${L}" y="${T}" width="${W - L - R}" height="${H - T - B}" class="plot"/>${ticks}${hl}${lines}<text x="${L}" y="${H - 6}">0</text><text x="${W - R}" y="${H - 6}" text-anchor="end">${o.xLabel ?? ''} ${o.xMax}</text></svg>`;
}
