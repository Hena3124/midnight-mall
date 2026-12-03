import { SAMPLE_FINANCE, SAMPLE_MARKETING, SAMPLE_PROSPECT, varianceFacts, variances } from '../data/samples';

export interface WorkflowStep {
  key: 'plan' | 'draft' | 'review';
  residentId: string;
  label: string;
}

export interface WorkflowDef {
  id: 'sales' | 'marketing' | 'finance';
  name: string;
  shop: string;
  blurb: string;
  steps: WorkflowStep[];
  input: () => { text: string; facts: string; allowedNumbers: number[] };
  goal: string;
}

export const WORKFLOWS: WorkflowDef[] = [
  {
    id: 'sales',
    name: 'Prospect to outreach',
    shop: 'Pager Kiosk',
    blurb: 'Research a (sample) prospect, draft a short outreach email, get it reviewed.',
    steps: [
      { key: 'plan', residentId: 'fountaine', label: 'Plan the angle' },
      { key: 'draft', residentId: 'chip', label: 'Draft the email' },
      { key: 'review', residentId: 'static', label: 'Critique' },
    ],
    input: () => ({ text: SAMPLE_PROSPECT, facts: '', allowedNumbers: [140, 6, 15, 90] }),
    goal: 'A first-touch outreach email under 100 words with one clear ask.',
  },
  {
    id: 'marketing',
    name: 'Weekly brief',
    shop: 'Sticker Booth',
    blurb: 'Turn last week\'s (sample) numbers into a five-bullet brief.',
    steps: [
      { key: 'plan', residentId: 'pip', label: 'Pick the story' },
      { key: 'draft', residentId: 'chip', label: 'Write the brief' },
      { key: 'review', residentId: 'fountaine', label: 'Fact check' },
    ],
    input: () => {
      const m = SAMPLE_MARKETING.metrics;
      const text = `${SAMPLE_MARKETING.week}\n${Object.entries(m).map(([k, v]) => `- ${k}: ${v}`).join('\n')}\nNotes: ${SAMPLE_MARKETING.notes}`;
      return { text, facts: `signups ${m.signups} vs ${m.signups_prev}`, allowedNumbers: [...Object.values(m), m.signups - m.signups_prev, m.blog_visits_prev - m.blog_visits, 48] };
    },
    goal: 'A five-bullet weekly marketing brief that leads with the most important change.',
  },
  {
    id: 'finance',
    name: 'Budget variance summary',
    shop: 'Token Exchange',
    blurb: 'Code computes the variances; residents explain them; Penny checks every number.',
    steps: [
      { key: 'plan', residentId: 'fountaine', label: 'Outline' },
      { key: 'draft', residentId: 'chip', label: 'Explain the variances' },
      { key: 'review', residentId: 'static', label: 'Review' },
    ],
    input: () => {
      const v = variances(SAMPLE_FINANCE);
      const text = `SAMPLE budget vs actual, Q3 (fictional)\n${v.map((x) => `- ${x.line}: budget ${x.budget}, actual ${x.actual}, diff ${x.diff} (${x.pct}%)${x.flag ? ' FLAG' : ''}`).join('\n')}`;
      const allowed = v.flatMap((x) => [x.budget, x.actual, x.diff, x.pct, Math.abs(x.pct)]);
      return { text, facts: varianceFacts(v), allowedNumbers: [...allowed, 3] };
    },
    goal: 'A plain-English variance summary of the flagged lines. Use only numbers from the table.',
  },
];

export const stepSystem = (persona: string, step: WorkflowStep['key'], goal: string) =>
  `You work a shop in Midnight Mall. Personality: ${persona}\nTask goal: ${goal}\nStep: ${step}.\n` +
  (step === 'review'
    ? 'Reply with ONLY JSON: {"verdict": "approve" | "revise", "notes": string}. Approve only if the draft meets the goal and uses only facts from the input.'
    : 'Reply with ONLY JSON: {"summary": string, "bullets": string[], "confidence": number between 0 and 1, "needs_review": boolean}. Put the main deliverable in "summary".');
