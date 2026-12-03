/** All sample data is fictional and labeled SAMPLE in the UI. */
export const SAMPLE_PROSPECT = `SAMPLE PROSPECT (fictional)
Company: Lumen Bikes, 140 employees, opening two new stores this spring
Contact: Maya Ortiz, Head of People
Notes from a podcast she did: onboarding new store staff takes 6 weeks; managers build their own training decks; she wants something consistent across stores.
Our product: short, interactive training courses for frontline teams.`;

export const SAMPLE_MARKETING = {
  week: 'SAMPLE week 48 (fictional)',
  metrics: { signups: 412, signups_prev: 355, webinar_attendees: 180, blog_visits: 9200, blog_visits_prev: 10100, demo_requests: 37 },
  notes: 'Webinar on manager coaching drove most sign-ups. Blog traffic dipped after a search ranking change.',
};

export interface BudgetLine {
  line: string;
  budget: number;
  actual: number;
}

export const SAMPLE_FINANCE: BudgetLine[] = [
  { line: 'Paid ads', budget: 40000, actual: 47200 },
  { line: 'Events', budget: 15000, actual: 9800 },
  { line: 'Software', budget: 22000, actual: 22900 },
  { line: 'Contractors', budget: 30000, actual: 36600 },
  { line: 'Travel', budget: 8000, actual: 7400 },
];

export interface Variance extends BudgetLine {
  diff: number;
  pct: number;
  flag: boolean;
}

/** Variances are computed in code so the model never has to do arithmetic. */
export function variances(lines: BudgetLine[], threshold = 0.1): Variance[] {
  return lines.map((l) => {
    const diff = l.actual - l.budget;
    const pct = l.budget ? diff / l.budget : 0;
    return { ...l, diff, pct: Math.round(pct * 1000) / 10, flag: Math.abs(pct) > threshold };
  });
}

export function varianceFacts(v: Variance[]): string {
  return v
    .filter((x) => x.flag)
    .sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff))
    .map((x) => `${x.line} ${x.diff > 0 ? 'over' : 'under'} by ${Math.abs(x.diff)} (${x.pct > 0 ? '+' : ''}${x.pct}%)`)
    .join('; ');
}

/**
 * Number grounding: every number in the text must appear in the allowed set
 * (with or without thousands separators). Returns the ungrounded numbers.
 */
export function ungroundedNumbers(text: string, allowed: number[]): string[] {
  const ok = new Set<string>();
  for (const n of allowed) {
    ok.add(String(n));
    ok.add(String(Math.abs(n)));
    ok.add(Math.abs(n).toLocaleString('en-US'));
  }
  const found = text.match(/\d[\d,]*(?:\.\d+)?/g) ?? [];
  return found.filter((f) => !ok.has(f) && !ok.has(f.replace(/,/g, '')) && !/^(0|1|2|10|15)$/.test(f));
}
