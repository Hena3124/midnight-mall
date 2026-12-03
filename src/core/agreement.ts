import { STOP } from '../brain/relay';

/** Content-word Jaccard similarity: a cheap, transparent agreement signal for Center Court. */
export function contentWords(s: string): Set<string> {
  return new Set((s.toLowerCase().match(/[a-z0-9']+/g) ?? []).filter((w) => w.length > 2 && !STOP.has(w)));
}

export function jaccard(a: string, b: string): number {
  const A = contentWords(a);
  const B = contentWords(b);
  if (!A.size && !B.size) return 1;
  let inter = 0;
  for (const w of A) if (B.has(w)) inter++;
  return inter / (A.size + B.size - inter);
}

export function agreementMatrix(answers: { id: string; text: string }[]): { ids: string[]; m: number[][]; mostCentral: string; leastAligned: [string, string] | null } {
  const ids = answers.map((a) => a.id);
  const m = answers.map((a) => answers.map((b) => (a === b ? 1 : jaccard(a.text, b.text))));
  let best = -1;
  let mostCentral = ids[0];
  m.forEach((row, i) => {
    const avg = row.reduce((x, y, j) => x + (i === j ? 0 : y), 0) / Math.max(1, row.length - 1);
    if (avg > best) {
      best = avg;
      mostCentral = ids[i];
    }
  });
  let low = 2;
  let leastAligned: [string, string] | null = null;
  for (let i = 0; i < ids.length; i++)
    for (let j = i + 1; j < ids.length; j++)
      if (m[i][j] < low) {
        low = m[i][j];
        leastAligned = [ids[i], ids[j]];
      }
  return { ids, m, mostCentral, leastAligned };
}
