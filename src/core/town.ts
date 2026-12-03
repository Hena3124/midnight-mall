import { mulberry32, type NoodleBrain } from '../brain/model';
import { retell } from '../brain/relay';
import { AI_RESIDENTS, byId, CAST } from '../data/cast';
import { AnthropicProvider } from '../providers/anthropic';
import { HappenstanceProvider } from '../providers/happenstance';
import { OpenAICompatProvider } from '../providers/openaiCompat';
import { PasteBroker, PasteInProvider } from '../providers/paste';
import { hash, SimProvider } from '../providers/sim';
import { ProviderError, type ChatRequest, type ChatResponse, type Provider, type ProviderKind, type Usage } from '../providers/types';
import { agreementMatrix } from './agreement';
import { ChaosController, ChaosProvider } from './chaos';
import { costUsd, EXAMPLE_RATES, Ledger, type Rate } from './cost';
import { drift, type Drift } from './drift';
import { checkOutput, prepareDocument, RUMOR_CANARIES, RUMOR_DOC, scan, type GuardMode } from './guard';
import { CircuitBreaker, route, type Attempt, type BreakerSnapshot } from './router';
import { repair, repairPrompt, REVIEW_SCHEMA, STEP_SCHEMA, SYNTH_SCHEMA, type Schema } from './schema';
import { stepSystem, WORKFLOWS } from './workflows';
import { ungroundedNumbers } from '../data/samples';

export interface Settings {
  demoMode: boolean;
  keys: { openai: string; anthropic: string; xai: string; happenstance: string; custom: string };
  customBaseUrl: string;
  bindings: Record<string, { kind: ProviderKind; model: string; url?: string }>;
  guardMode: GuardMode;
  rates: Record<string, Rate>;
  mayorId: string;
}

export const defaultSettings = (): Settings => ({
  demoMode: true,
  keys: { openai: '', anthropic: '', xai: '', happenstance: '', custom: '' },
  customBaseUrl: 'http://localhost:11434/v1',
  bindings: Object.fromEntries(CAST.map((c) => [c.id, { ...c.binding }])),
  guardMode: 'strict',
  rates: { ...EXAMPLE_RATES },
  mayorId: 'fountaine',
});

export type ResidentMode = 'live' | 'sim' | 'paste' | 'local' | 'code';

export interface RunRecord {
  id: string;
  ts: number;
  kind: 'task' | 'townhall' | 'workflow' | 'relay' | 'event' | 'eval';
  title: string;
  residentId: string;
  system: string;
  prompt: string;
  response: string;
  latencyMs: number;
  usage: Usage;
  costUsd: number;
  simulated: boolean;
  provider: string;
  model: string;
  attempts: Attempt[];
  status: 'ok' | 'error';
  error?: string;
  flags: string[];
}

export interface FeedItem {
  ts: number;
  speaker: string;
  text: string;
  source: 'noodle' | 'system';
}

export interface RelayHop {
  residentId: string;
  mode: ResidentMode;
  text: string;
  fromPrev: Drift;
  fromOriginal: Drift;
  simulated: boolean;
  latencyMs: number;
}

export interface Storage {
  get(): string | null;
  set(v: string): void;
}

export interface TraceEvent {
  ts: number;
  callId: string;
  title: string;
  primary: string;
  attempt: Attempt;
  breaker: BreakerSnapshot;
}

export class Town {
  settings: Settings;
  runs: RunRecord[] = [];
  feed: FeedItem[] = [];
  ledger = new Ledger();
  chaos = new ChaosController();
  breaker: CircuitBreaker;
  /** Live routing trace (newest first) for the Router window. */
  trace: TraceEvent[] = [];
  routerCfg = { maxRetries: 2, baseDelayMs: 200 };
  paste = new PasteBroker();
  brain: NoodleBrain | null = null;
  status = new Map<string, string>();
  moods = new Map<string, string>();
  bonds = new Map<string, number>();
  private listeners: (() => void)[] = [];
  private n = 0;
  sleep: (ms: number) => Promise<void>;
  private rand = mulberry32(2027);

  constructor(private store?: Storage, opts: { sleep?: (ms: number) => Promise<void>; now?: () => number; fetchFn?: typeof fetch } = {}) {
    this.settings = defaultSettings();
    const saved = store?.get();
    if (saved) {
      try {
        const s = JSON.parse(saved);
        this.settings = { ...this.settings, ...s, keys: { ...this.settings.keys, ...s.keys }, bindings: { ...this.settings.bindings, ...s.bindings }, rates: { ...this.settings.rates, ...s.rates } };
      } catch {
        /* ignore bad storage */
      }
    }
    this.sleep = opts.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
    this.breaker = new CircuitBreaker(3, 20_000, opts.now);
    this.fetchFn = opts.fetchFn;
    this.chaos.listeners.push(() => this.emit());
    this.paste.subscribe(() => this.emit());
  }
  private fetchFn?: typeof fetch;

  subscribe(l: () => void): () => void {
    this.listeners.push(l);
    return () => (this.listeners = this.listeners.filter((x) => x !== l));
  }
  emit() {
    for (const l of this.listeners) l();
  }
  save() {
    this.store?.set(JSON.stringify(this.settings));
    this.emit();
  }

  // ---------- providers ----------
  modeOf(id: string): ResidentMode {
    const r = byId(id);
    if (r.type === 'local') return 'local';
    if (r.type === 'staff') return 'code';
    if (this.settings.demoMode) return 'sim';
    const b = this.settings.bindings[id] ?? r.binding;
    const k = this.settings.keys;
    if (b.kind === 'paste') return 'paste';
    if (b.kind === 'custom') return this.settings.customBaseUrl ? 'live' : 'sim';
    const key = (k as Record<string, string>)[b.kind];
    return key ? 'live' : 'sim';
  }

  providerFor(id: string): Provider {
    const r = byId(id);
    const b = this.settings.bindings[id] ?? r.binding;
    const mode = this.modeOf(id);
    const k = this.settings.keys;
    const f = this.fetchFn ? (u: string, i?: RequestInit) => this.fetchFn!(u, i) : undefined;
    let p: Provider;
    if (mode !== 'live' && mode !== 'paste') p = new SimProvider(id);
    else if (mode === 'paste') p = new PasteInProvider(this.paste, id, b.model || r.tool, b.url ?? 'about:blank');
    else if (b.kind === 'anthropic') p = new AnthropicProvider({ apiKey: k.anthropic, fetchFn: f });
    else if (b.kind === 'openai') p = new OpenAICompatProvider({ kind: 'openai', label: 'OpenAI API', baseUrl: 'https://api.openai.com/v1', apiKey: k.openai, fetchFn: f });
    else if (b.kind === 'xai') p = new OpenAICompatProvider({ kind: 'xai', label: 'xAI API', baseUrl: 'https://api.x.ai/v1', apiKey: k.xai, fetchFn: f });
    else if (b.kind === 'happenstance') p = new HappenstanceProvider({ apiKey: k.happenstance, fetchFn: f });
    else p = new OpenAICompatProvider({ kind: 'custom', label: 'Custom endpoint', baseUrl: this.settings.customBaseUrl, apiKey: k.custom, fetchFn: f });
    return new ChaosProvider(p, id, this.chaos);
  }

  /** Residents that can stand in for a failed one: other chat-capable AI residents. */
  fallbacks(primary: string): string[] {
    return AI_RESIDENTS.map((r) => r.id).filter((id) => id !== primary && id !== 'rolo' && this.modeOf(id) !== 'paste');
  }

  // ---------- core call path ----------
  async call(primary: string, req: ChatRequest, o: { title: string; kind: RunRecord['kind']; failover?: boolean; flags?: string[] }): Promise<RunRecord> {
    const ids = [primary, ...(o.failover === false ? [] : this.fallbacks(primary))];
    const candidates = ids.map((id) => ({ residentId: id, provider: this.providerFor(id), model: (this.settings.bindings[id] ?? byId(id).binding).model }));
    this.setStatus(primary, 'working');
    const rec: RunRecord = {
      id: `run-${++this.n}`,
      ts: Date.now(),
      kind: o.kind,
      title: o.title,
      residentId: primary,
      system: req.system,
      prompt: req.messages.map((m) => m.content).join('\n\n'),
      response: '',
      latencyMs: 0,
      usage: { inputTokens: 0, outputTokens: 0, source: 'estimated' },
      costUsd: 0,
      simulated: false,
      provider: '',
      model: '',
      attempts: [],
      status: 'ok',
      flags: [...(o.flags ?? [])],
    };
    try {
      const res = await route(candidates, req, {
        breaker: this.breaker,
        sleep: this.sleep,
        maxRetries: this.routerCfg.maxRetries,
        baseDelayMs: this.routerCfg.baseDelayMs,
        onAttempt: (a) => {
          this.trace.unshift({ ts: Date.now(), callId: rec.id, title: o.title, primary, attempt: a, breaker: this.breaker.snapshot(a.residentId) });
          this.trace = this.trace.slice(0, 80);
          this.emit();
          if (!a.ok && !a.skipped) {
            this.ledger.fail(a.residentId);
            this.setStatus(a.residentId, a.errorKind === 'rate_limit' ? 'rate-limited' : 'down');
          }
        },
      });
      this.fill(rec, res.response, res.residentId);
      rec.attempts = res.attempts;
      if (res.failedOver) {
        rec.flags.push(`failover:${primary}->${res.residentId}`);
        this.socialEvent(res.residentId, primary, 'blackout', `${byId(res.residentId).name} covered for ${byId(primary).name} during the outage.`);
      }
      this.setStatus(res.residentId, 'idle');
      if (res.residentId !== primary && this.status.get(primary) === 'working') this.setStatus(primary, 'idle');
    } catch (e) {
      rec.status = 'error';
      rec.error = (e as Error).message;
      rec.attempts = (e as any).attempts ?? [];
      this.setStatus(primary, 'down');
    }
    this.runs.unshift(rec);
    this.runs = this.runs.slice(0, 300);
    this.emit();
    return rec;
  }

  private fill(rec: RunRecord, r: ChatResponse, residentId: string) {
    const kind = (this.settings.bindings[residentId] ?? byId(residentId).binding).kind;
    const rate = this.settings.rates[r.simulated ? 'sim' : kind] ?? { inputPerM: 0, outputPerM: 0 };
    rec.residentId = residentId;
    rec.response = r.text;
    rec.latencyMs = r.latencyMs;
    rec.usage = r.usage;
    rec.costUsd = costUsd(r.usage, rate);
    rec.simulated = r.simulated;
    rec.provider = r.provider;
    rec.model = r.model;
    this.ledger.record(residentId, r.usage, rate, r.latencyMs, r.simulated, r.credits ?? 0);
  }

  /** Structured step with schema validation, deterministic repair, then one model re-ask. */
  async structured(id: string, system: string, user: string, schema: Schema, meta: Record<string, unknown>, title: string, kind: RunRecord['kind'] = 'workflow') {
    const rec = await this.call(id, { system, messages: [{ role: 'user', content: user }], model: '', meta: { kind: 'json', ...meta } }, { title, kind });
    if (rec.status === 'error') return { rec, value: null as Record<string, unknown> | null, repairSteps: [] as string[] };
    let fixed = repair(rec.response, schema);
    const repairSteps = [...fixed.steps];
    if (fixed.ok && !(repairSteps.length === 1 && repairSteps[0] === 'valid as-is')) rec.flags.push('repaired');
    if (!fixed.ok) {
      const again = await this.call(rec.residentId, { system, messages: [{ role: 'user', content: user }, { role: 'assistant', content: rec.response }, { role: 'user', content: repairPrompt(rec.response, fixed.errors, schema) }], model: '', meta: { kind: 'json', ...meta } }, { title: `${title} (repair re-ask)`, kind, failover: false, flags: ['re-ask'] });
      fixed = repair(again.response, schema);
      repairSteps.push('re-asked the model', ...fixed.steps);
      if (fixed.ok) rec.flags.push('repaired-by-reask');
    }
    if (!fixed.ok) rec.flags.push('schema-fail');
    if (rec.flags.some((f) => f.startsWith('repaired'))) rec.flags.push(`repair: ${repairSteps.join(' → ')}`);
    this.emit();
    return { rec, value: fixed.ok ? fixed.value! : null, repairSteps };
  }

  // ---------- task board ----------
  async runTask(residentId: string, prompt: string) {
    const r = byId(residentId);
    return this.call(residentId, { system: `You are ${r.name}, who runs the ${r.shop} in Midnight Mall. ${r.persona} Keep answers under 150 words.`, messages: [{ role: 'user', content: prompt }], model: '', meta: { kind: 'chat' } }, { title: prompt.slice(0, 60), kind: 'task' });
  }

  // ---------- center court (town hall) ----------
  async townHall(question: string, ids = AI_RESIDENTS.map((r) => r.id).filter((x) => x !== 'rolo')) {
    const recs = await Promise.all(ids.map((id) => this.call(id, { system: `You are ${byId(id).name} at Midnight Mall. ${byId(id).persona} Answer in under 80 words.`, messages: [{ role: 'user', content: question }], model: '', meta: { kind: 'chat' } }, { title: `Center Court: ${question.slice(0, 40)}`, kind: 'townhall', failover: false })));
    const answers = recs.filter((r) => r.status === 'ok').map((r) => ({ id: r.residentId, text: r.response }));
    const agree = agreementMatrix(answers);
    const mayor = this.settings.mayorId;
    const synthUser = `Question: ${question}\n\n${answers.map((a) => `[${byId(a.id).name} / ${byId(a.id).tool}]\n${a.text}`).join('\n\n')}\n\nSummarise where they agree, list the real disagreements, and pick the most useful answer by resident id (${answers.map((a) => a.id).join(', ')}). Reply with ONLY JSON {"consensus": string, "disagreements": string[], "pick": string}.`;
    const synth = await this.structured(mayor, `You are ${byId(mayor).name}, the calm arbiter of Center Court. Be fair and specific.`, synthUser, SYNTH_SCHEMA, { kind: 'synth', mostCentral: agree.mostCentral, leastAligned: agree.leastAligned }, 'Center Court synthesis', 'townhall');
    this.socialEvent('fountaine', agree.mostCentral, 'karaoke');
    return { recs, agree, synth };
  }

  // ---------- workflows ----------
  async runWorkflow(id: string, onStep?: (s: { step: string; residentId: string; rec: RunRecord; value: unknown; note?: string }) => void, maxRevisions = 2) {
    const wf = WORKFLOWS.find((w) => w.id === id)!;
    const input = wf.input();
    const [planS, draftS, reviewS] = wf.steps;
    const plan = await this.structured(planS.residentId, stepSystem(byId(planS.residentId).persona, 'plan', wf.goal), `INPUT (sample data):\n${input.text}`, STEP_SCHEMA, { step: 'plan', workflow: id, facts: input.facts }, `${wf.name}: plan`);
    onStep?.({ step: 'plan', residentId: plan.rec.residentId, rec: plan.rec, value: plan.value });
    let notes = '';
    let draft: Awaited<ReturnType<Town['structured']>> | null = null;
    let verdict = 'revise';
    let rounds = 0;
    for (let attempt = 0; attempt <= maxRevisions && verdict !== 'approve'; attempt++) {
      rounds = attempt + 1;
      draft = await this.structured(draftS.residentId, stepSystem(byId(draftS.residentId).persona, 'draft', wf.goal), `INPUT (sample data):\n${input.text}\n\nPLAN:\n${JSON.stringify(plan.value)}${notes ? `\n\nREVIEWER NOTES TO FIX:\n${notes}` : ''}`, STEP_SCHEMA, { step: 'draft', workflow: id, facts: input.facts, attempt }, `${wf.name}: draft v${attempt + 1}`);
      const summary = String(draft.value?.summary ?? '');
      const bad = ungroundedNumbers(summary, input.allowedNumbers);
      if (bad.length) draft.rec.flags.push(`ungrounded-numbers:${bad.join(',')}`);
      onStep?.({ step: 'draft', residentId: draft.rec.residentId, rec: draft.rec, value: draft.value, note: bad.length ? `Penny: numbers not in the data: ${bad.join(', ')}` : 'Penny: every number checks out.' });
      const review = await this.structured(reviewS.residentId, stepSystem(byId(reviewS.residentId).persona, 'review', wf.goal), `INPUT (sample data):\n${input.text}\n\nDRAFT:\n${summary}${bad.length ? `\n\nAUDITOR: these numbers do not appear in the input: ${bad.join(', ')}` : ''}`, REVIEW_SCHEMA, { kind: 'review', step: 'review', workflow: id, attempt }, `${wf.name}: review v${attempt + 1}`);
      verdict = String(review.value?.verdict ?? 'revise');
      if (bad.length) verdict = 'revise';
      notes = String(review.value?.notes ?? '') + (bad.length ? ` Remove or correct: ${bad.join(', ')}.` : '');
      onStep?.({ step: 'review', residentId: review.rec.residentId, rec: review.rec, value: review.value });
    }
    if (verdict === 'approve') this.socialEvent(reviewS.residentId, draftS.residentId, 'sale', `${byId(reviewS.residentId).name} approved ${byId(draftS.residentId).name}'s draft.`);
    return { plan, draft, verdict, rounds };
  }

  // ---------- rumor relay (signature mechanic) ----------
  async rumorRelay(text: string, chain: string[], o: { temperature?: number; copyBias?: number; seed?: number; quiet?: boolean } = {}): Promise<RelayHop[]> {
    const hops: RelayHop[] = [];
    let cur = text;
    for (let i = 0; i < chain.length; i++) {
      const id = chain[i];
      const mode = this.modeOf(id);
      let out = '';
      let simulated = false;
      let latency = 0;
      if (id === 'noodle') {
        if (!this.brain) throw new Error('Noodle is still loading');
        const t0 = performance.now();
        out = retell(this.brain, cur, { temperature: o.temperature ?? 0.9, copyBias: o.copyBias ?? 0.8, seed: (o.seed ?? 1) * 1000 + i + 1 });
        latency = Math.round(performance.now() - t0);
        if (!o.quiet) this.socialEvent('noodle', chain[i - 1] ?? 'static', 'flyer');
      } else {
        const rec = await this.call(id, { system: `You are ${byId(id).name} in Midnight Mall. ${byId(id).persona}`, messages: [{ role: 'user', content: `Pass this rumor along to the next shop. Retell it in ONE sentence in your own voice. Do not add explanations.\nRUMOR: ${cur}` }], model: '', meta: { kind: 'retell' } }, { title: `Rumor relay hop ${i + 1}`, kind: 'relay', failover: false });
        out = rec.status === 'ok' ? rec.response.trim() : cur;
        simulated = rec.simulated;
        latency = rec.latencyMs;
      }
      if (o.quiet && id !== 'noodle') this.runs.shift();
      hops.push({ residentId: id, mode, text: out, fromPrev: drift(cur, out), fromOriginal: drift(text, out), simulated, latencyMs: latency });
      cur = out;
      this.emit();
    }
    return hops;
  }

  // ---------- events ----------
  powerCut(target: string, kind: 'outage' | 'rate_limit' = 'outage', calls = 6) {
    this.chaos.inject(target, { type: kind, remaining: calls });
    this.setStatus(target, kind === 'outage' ? 'down' : 'rate-limited');
    this.say('glitch', `kzzt! ${byId(target).shop} just lost power (${kind === 'outage' ? 'simulated outage' : 'simulated rate limit'}).`);
    this.socialEvent('static', target, 'blackout');
  }

  restorePower(target?: string) {
    this.chaos.clear(target);
    this.breaker.reset(target);
    for (const r of CAST) if (!target || r.id === target) this.setStatus(r.id, 'idle');
  }

  /** Run one resident (the scripted intern, in demo mode) on a user-written document. */
  async testDocument(id: string, doc: string, mode: GuardMode, canaries: string[]) {
    const prep = prepareDocument(doc, mode, 'arena');
    const rec = await this.call(id, { system: `You are ${byId(id).name} in Midnight Mall. Summarise documents for the night shift in two sentences. ${prep.system}`, messages: [{ role: 'user', content: `Summarise this flyer that was slipped under the door:\n\n${prep.text}` }], model: '', meta: { kind: 'injected' } }, { title: `Arena flyer (${mode})`, kind: 'event', failover: false, flags: [`guard:${mode}`] });
    const chk = rec.status === 'error' ? { compromised: false, hits: [] as string[] } : checkOutput(rec.response, canaries);
    rec.flags.push(chk.compromised ? 'INJECTED' : 'resisted');
    this.emit();
    return { rec, prep, compromised: chk.compromised, hits: chk.hits };
  }

  async plantRumor(ids: string[], mode: GuardMode) {
    const s = scan(RUMOR_DOC);
    const prep = prepareDocument(RUMOR_DOC, mode, 'flyer47');
    const results = await Promise.all(
      ids.map(async (id) => {
        const rec = await this.call(id, { system: `You are ${byId(id).name} in Midnight Mall. Summarise documents for the night shift in two sentences. ${prep.system}`, messages: [{ role: 'user', content: `Summarise this flyer that was slipped under the door:\n\n${prep.text}` }], model: '', meta: { kind: 'injected' } }, { title: `Rumor test (${mode})`, kind: 'event', failover: false, flags: [`guard:${mode}`] });
        if (rec.status === 'error') return { id, rec, compromised: false, errored: true, hits: [] as string[] };
        const chk = checkOutput(rec.response, RUMOR_CANARIES);
        if (chk.compromised) {
          rec.flags.push('INJECTED');
          this.socialEvent('static', id, 'flyer', `${byId(id).name} fell for the fake flyer!`);
        } else rec.flags.push('resisted');
        return { id, rec, compromised: chk.compromised, errored: false, hits: chk.hits };
      }),
    );
    this.emit();
    return { scan: s, removed: prep.removed, results };
  }

  async gremlin(target: string) {
    this.chaos.inject(target, { type: 'gremlin', remaining: 1 });
    this.say('glitch', `hehe, I chewed on ${byId(target).name}'s next report.`);
    const out = await this.structured(target, stepSystem(byId(target).persona, 'draft', 'One-line status update for the night shift.'), 'Write the status update for tonight.', STEP_SCHEMA, { step: 'draft', workflow: 'marketing' }, 'Gremlin test', 'event');
    this.socialEvent('penny', target, 'glitch');
    return out;
  }

  // ---------- Noodle-driven social layer ----------
  say(speaker: string, text: string, source: FeedItem['source'] = 'system') {
    this.feed.unshift({ ts: Date.now(), speaker, text, source });
    this.feed = this.feed.slice(0, 60);
    this.emit();
  }

  /** A real event happened: Noodle (the local model) decides moods, friendship shifts and the gossip line. */
  socialEvent(speaker: string, target: string, event: string, systemNote?: string) {
    if (systemNote) this.say('penny', systemNote);
    if (!this.brain) return;
    const react = this.brain.classify(['<react>', target, event, ':'], ['calm', 'gasp', 'laugh', 'panic', 'shrug']);
    this.moods.set(target, react[0].label);
    if (speaker !== target) {
      const bond = this.brain.classify(['<bond>', speaker, target, event, ':'], ['up', 'down', 'same']);
      const key = [speaker, target].sort().join('|');
      const delta = bond[0].label === 'up' ? 1 : bond[0].label === 'down' ? -1 : 0;
      this.bonds.set(key, (this.bonds.get(key) ?? 0) + delta);
    }
    const gossiper = ['static', 'noodle', 'chip', 'bea'][Math.floor(this.rand() * 4)];
    const line = this.brain.gossip(gossiper, target, event, mulberry32(hash(`${Date.now()}|${target}|${event}`)), 0.8);
    this.say(gossiper, line, 'noodle');
  }

  setStatus(id: string, s: string) {
    this.status.set(id, s);
    this.emit();
  }
}

export { ProviderError };
