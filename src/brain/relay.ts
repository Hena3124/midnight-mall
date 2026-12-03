import { mulberry32, SPECIAL, type NoodleBrain } from './model';

/** Must match ml/lexicon.py and ml/relay.py. */
export const RESIDENT_IDS = ['fountaine', 'chip', 'static', 'rolo', 'dash', 'pip', 'bea', 'noodle', 'penny', 'glitch'];
export const EVENT_WORDS: Record<string, string[]> = {
  blackout: ['the lights died', 'the power cut out', 'the whole mall went dark'],
  flyer: ['a sketchy flyer showed up', 'someone slid a weird flyer under the door', 'a fake memo got passed around'],
  glitch: ['the arcade glitch scrambled a report', 'a report came out as garbage', 'the gremlin chewed up the output'],
  sale: ['the midnight sale started', 'the pager kiosk closed a big deal', 'a huge order came in'],
  spill: ['a smoothie spilled by the fountain', 'someone dropped a slushie on the escalator', 'the food court flooded with soda'],
  karaoke: ['karaoke night took over center court', 'the record store blasted a duet', 'everyone sang at the fountain'],
  newstock: ['new stock arrived at the toy store', 'a box of holo stickers arrived', 'fresh pagers came in'],
  audit: ['penny ran a surprise audit', 'the token count was off', 'the ledger did not add up'],
};
export const STOP = new Set(
  'a an the and or but at of to in on is was were be been it that this with for as by i you he she they we me my your our their its so like just not no yes'.split(' '),
);

export function tokenize(text: string): string[] {
  return text.toLowerCase().match(/[a-z0-9']+|[!?.,:]/g) ?? [];
}

export function detectPrefix(words: string[]): string[] {
  const target = words.find((w) => RESIDENT_IDS.includes(w) && w !== 'noodle') ?? 'bea';
  let event = 'sale';
  let best = 0;
  for (const [e, phrases] of Object.entries(EVENT_WORDS)) {
    const vocab = new Set(phrases.join(' ').split(' ').filter((w) => !STOP.has(w)));
    const hits = words.filter((w) => vocab.has(w)).length + (words.includes(e) ? 3 : 0);
    if (hits > best) {
      best = hits;
      event = e;
    }
  }
  return ['<gossip>', 'noodle', target, event, ':'];
}

export interface RetellOptions {
  temperature?: number;
  copyBias?: number;
  seed?: number;
  k?: number;
}

/**
 * Copy-or-mutate decoding: walk the rumor word by word; at each step either copy the
 * original word or swap in one of Noodle's top-k next-word guesses. Higher temperature
 * and lower copy bias mean more mutation. Mirrors ml/relay.py.
 */
export function retell(brain: NoodleBrain, text: string, o: RetellOptions = {}): string {
  const temperature = o.temperature ?? 0.9;
  const copyBias = o.copyBias ?? 0.8;
  const k = o.k ?? 8;
  const rand = mulberry32(o.seed ?? 1);
  const words = tokenize(text);
  const ctx = detectPrefix(words);
  const out: string[] = [];
  for (const w of words) {
    const p = brain.probs(ctx);
    for (let i = 0; i < p.length; i++) if (SPECIAL.has(brain.vocab[i])) p[i] = 0;
    const order = [...p.keys()].sort((a, b) => p[b] - p[a] || a - b).slice(0, k);
    const cands = [w];
    const wid = brain.stoi.get(w);
    const scores = [copyBias + (1 - copyBias) * (wid !== undefined ? p[wid] : 0)];
    for (const i of order) {
      if (brain.vocab[i] === w) continue;
      cands.push(brain.vocab[i]);
      scores.push((1 - copyBias) * p[i]);
    }
    const t = Math.max(temperature, 1e-3);
    const s = scores.map((x) => Math.pow(x, 1 / t));
    const tot = s.reduce((a, b) => a + b, 0);
    const r = rand();
    let acc = 0;
    let pick = cands[cands.length - 1];
    for (let i = 0; i < cands.length; i++) {
      acc += s[i] / tot;
      if (r <= acc) {
        pick = cands[i];
        break;
      }
    }
    out.push(pick);
    ctx.push(pick);
  }
  return out.join(' ');
}
