import { STOP } from '../brain/relay';

/** Rumor drift metric. Mirrors ml/relay.py drift(). */
export function wordsOnly(text: string): string[] {
  return text.toLowerCase().match(/[a-z0-9']+/g) ?? [];
}

export function levenshtein<T>(a: T[], b: T[]): number {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i, ...new Array(b.length).fill(0)];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] !== b[j - 1] ? 1 : 0));
    prev = cur;
  }
  return prev[b.length];
}

export function facts(text: string): string[] {
  return [...new Set(wordsOnly(text).filter((w) => !STOP.has(w) && w.length > 1))].sort();
}

export interface Drift {
  edit: number;
  retention: number;
  drift: number;
  lost: string[];
  added: string[];
}

export function drift(original: string, retold: string): Drift {
  const a = wordsOnly(original);
  const b = wordsOnly(retold);
  const edit = levenshtein(a, b) / Math.max(1, a.length, b.length);
  const f = facts(original);
  const present = new Set(b);
  const kept = f.filter((x) => present.has(x));
  const retention = f.length ? kept.length / f.length : 1;
  const origSet = new Set(a);
  return {
    edit,
    retention,
    drift: 0.5 * edit + 0.5 * (1 - retention),
    lost: f.filter((x) => !present.has(x)),
    added: [...new Set(b.filter((w) => !origSet.has(w) && !STOP.has(w)))],
  };
}

/** Word-level diff for the drift trace view: returns ops between two retellings. */
export function wordDiff(prev: string, next: string): { op: 'same' | 'add' | 'del'; w: string }[] {
  const a = prev.split(/\s+/).filter(Boolean);
  const b = next.split(/\s+/).filter(Boolean);
  const dp: number[][] = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      dp[i][j] = a[i].toLowerCase() === b[j].toLowerCase() ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const out: { op: 'same' | 'add' | 'del'; w: string }[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i].toLowerCase() === b[j].toLowerCase()) {
      out.push({ op: 'same', w: b[j] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) out.push({ op: 'del', w: a[i++] });
    else out.push({ op: 'add', w: b[j++] });
  }
  while (i < a.length) out.push({ op: 'del', w: a[i++] });
  while (j < b.length) out.push({ op: 'add', w: b[j++] });
  return out;
}
