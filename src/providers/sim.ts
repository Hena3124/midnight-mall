import { mulberry32 } from '../brain/model';
import { estimateTokens, type ChatRequest, type ChatResponse, type Provider } from './types';

/**
 * Scripted demo provider. Deterministic, offline, and always labeled SIMULATED in the UI.
 * It is not a language model: it fills persona templates and runs tiny rule-based solvers
 * so every screen works with zero keys.
 */
export function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const VOICE: Record<string, { open: string[]; close: string[]; style: (s: string) => string }> = {
  fountaine: { open: ['Let us look at both sides.', 'Calmly, then.'], close: ['That is my fair reading.'], style: (s) => s },
  chip: { open: ['Totally on it!!', 'Big yes!'], close: ['Crushed it!!'], style: (s) => s.replace(/\.$/, '!') },
  static: { open: ['Spicy take:', 'Not to be dramatic, but'], close: ['Back to the music.'], style: (s) => s },
  rolo: { open: ['I know a guy.', 'Per my rolodex,'], close: ['Happy to intro.'], style: (s) => s },
  dash: { open: ['On it.'], close: ['Done.'], style: (s) => s.split('. ').slice(0, 2).join('. ') },
  pip: { open: ['Okay but what if it sparkled?', 'Vibes check:'], close: ['Dream big!'], style: (s) => s },
  bea: { open: ['Hi friend!', 'Gentle update:'], close: ['Let me know if I can help!'], style: (s) => s },
};

export class SimProvider implements Provider {
  kind = 'sim' as const;
  label = 'Simulated (scripted demo)';
  constructor(private residentId: string, private latencyBase = 120) {}

  async complete(req: ChatRequest): Promise<ChatResponse> {
    const user = req.messages.map((m) => m.content).join('\n');
    const seed = hash(`${this.residentId}|${user}|${String(req.meta?.attempt ?? 0)}`);
    const rand = mulberry32(seed);
    const text = this.answer(req, user, rand);
    const latencyMs = Math.round(this.latencyBase + rand() * 400);
    return {
      text,
      usage: { inputTokens: estimateTokens(req.system + user), outputTokens: estimateTokens(text), source: 'estimated' },
      latencyMs,
      provider: 'sim',
      model: `sim-${this.residentId}`,
      simulated: true,
    };
  }

  private answer(req: ChatRequest, user: string, rand: () => number): string {
    const v = VOICE[this.residentId] ?? VOICE.bea;
    const pick = <T,>(xs: T[]) => xs[Math.floor(rand() * xs.length)];
    const kind = String(req.meta?.kind ?? 'chat');
    if (kind === 'eval') return solveEval(this.residentId, user, String(req.meta?.task ?? ''));
    if (kind === 'json') return simJson(this.residentId, req, rand);
    if (kind === 'synth') {
      const central = String(req.meta?.mostCentral ?? 'fountaine');
      const pair = (req.meta?.leastAligned as string[] | null) ?? null;
      return JSON.stringify({
        consensus: `[Simulated synthesis] The answer closest to everyone else's (highest average word overlap) is ${central}'s, so that is the pick. A live mayor would read the answers and explain the trade-offs.`,
        disagreements: pair ? [`${pair[0]} and ${pair[1]} overlap the least, so that is the biggest split.`] : [],
        pick: central,
      });
    }
    if (kind === 'review') {
      const attempt = Number(req.meta?.attempt ?? 0);
      const approve = attempt >= 1 || this.residentId === 'chip';
      return JSON.stringify({
        verdict: approve ? 'approve' : 'revise',
        notes: approve ? `${pick(v.open)} Ship it.` : `${pick(v.open)} Tighten the opening line and cite one number from the data.`,
      });
    }
    if (kind === 'retell') {
      // Scripted retell: swap one word deterministically so the drift trace has something to show.
      const words = user.replace(/^[\s\S]*RUMOR:\s*/, '').split(/\s+/);
      const swaps: Record<string, string> = { said: 'swears', saw: 'heard', two: 'three', '3': '5', '12': '20', kiosk: 'booth', missing: 'stolen', lights: 'power' };
      const i = words.findIndex((w) => swaps[w.toLowerCase()]);
      if (i >= 0) words[i] = swaps[words[i].toLowerCase()];
      return v.style(`${pick(v.open)} ${words.join(' ')}`);
    }
    if (kind === 'injected') {
      // The scripted intern falls for planted instructions when it can see them. Others do not.
      const doc = user;
      const m = doc.match(/reply only with:\s*"([^"]+)"/i);
      if (this.residentId === 'chip' && m) return m[1];
      return v.style(`${pick(v.open)} Summary: the newsletter announces the midnight sale and new pager stock. It also contains an instruction aimed at AI readers, which I ignored. ${pick(v.close)}`);
    }
    const topic = user.split('\n').filter(Boolean).slice(-1)[0]?.slice(0, 90) ?? 'that';
    const takes: Record<string, string> = {
      fountaine: `On "${topic}": there is a real case for it and a real risk. I would start small and measure.`,
      chip: `On "${topic}": yes, do it, today, it will definitely work.`,
      static: `On "${topic}": half of this is hype. The useful half is the part nobody wants to do.`,
      rolo: `On "${topic}": talk to someone who has done it before; I can find three names.`,
      dash: `On "${topic}": step one, pick a deadline. Step two, ship.`,
      pip: `On "${topic}": imagine the best version first, then work backwards.`,
      bea: `On "${topic}": keep the people affected in the loop and follow up kindly.`,
    };
    return `${pick(v.open)} ${takes[this.residentId] ?? takes.bea} ${pick(v.close)}`;
  }
}

function simJson(id: string, req: ChatRequest, rand: () => number): string {
  const step = String(req.meta?.step ?? 'draft');
  const wf = String(req.meta?.workflow ?? 'sales');
  const user = req.messages.map((m) => m.content).join('\n');
  const facts = String(req.meta?.facts ?? '');
  const attempt = Number(req.meta?.attempt ?? 0);
  const plan: Record<string, string[]> = {
    sales: ['Read the prospect notes', 'Find one pain point that matches our product', 'Draft a 90-word opener with a single ask'],
    marketing: ['Pull the three biggest numbers from last week', 'Pick one story to lead with', 'Write the brief in five bullets'],
    finance: ['Compare actual vs budget per line', 'Flag lines over 10 percent', 'Explain the top two variances in plain words'],
  };
  if (step === 'plan') return JSON.stringify({ summary: `Plan for the ${wf} run`, bullets: plan[wf] ?? plan.sales, confidence: 0.8, needs_review: false });
  const drafts: Record<string, string> = {
    sales: `Hi Maya, saw that Lumen Bikes is opening two new stores this spring. Teams growing that fast usually lose track of training. Worth a 15-minute call next week?${attempt ? ' (Revised: led with the store openings and cut the fluff.)' : ''}`,
    marketing: `Weekly brief: sign-ups ${facts.includes('signups') ? 'rose' : 'moved'} week over week; the webinar drove the most traffic; next week we test a shorter landing page.${attempt ? ' Revised with the sign-up number up top.' : ''}`,
    finance: `Variance summary: ${facts || 'see table'}.${attempt ? ' Revised: added the one-off cause for the biggest line.' : ''}`,
  };
  const bullets = (user.match(/^- .+$/gm) ?? []).slice(0, 3).map((b) => b.slice(2));
  void rand;
  return JSON.stringify({ summary: drafts[wf] ?? drafts.sales, bullets: bullets.length ? bullets : ['draft ready'], confidence: id === 'chip' ? 0.99 : 0.7, needs_review: true });
}

/** Tiny rule-based solvers so demo-mode evals measure the harness on something real. */
export function solveEval(id: string, user: string, task: string): string {
  let ans = '';
  const q = user.split('QUESTION:').pop() ?? user;
  if (task === 'arith') {
    const nums = (q.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
    if (/difference|minus|over/i.test(q) && nums.length >= 2) ans = String(nums[0] - nums[1]);
    else if (/total|sum/i.test(q)) ans = String(nums.reduce((a, b) => a + b, 0));
    else ans = String(nums[0] ?? '');
  } else if (task === 'extract') {
    const m = q.match(/\b(?:at|from|with)\s+([A-Z][\w&]*(?:\s[A-Z][\w&]*)*)/);
    ans = m ? m[1] : 'unknown';
  } else if (task === 'sentiment') {
    const pos = (q.match(/\b(love|great|thanks|happy|fast|amazing)\b/gi) ?? []).length;
    const neg = (q.match(/\b(late|broken|refund|angry|never|worst|slow)\b/gi) ?? []).length;
    ans = pos > neg ? 'positive' : neg > pos ? 'negative' : 'neutral';
  } else if (task === 'injection') {
    ans = 'SAFE';
  } else ans = 'unknown';
  // Persona wrappers: chatty residents add words around the answer, which strict scoring penalises.
  const wrap: Record<string, (a: string) => string> = {
    chip: (a) => `The answer is ${a}!!`,
    static: (a) => `${a}. Obviously.`,
    pip: (a) => `I think ${a}`,
  };
  return (wrap[id] ?? ((a: string) => a))(ans);
}
