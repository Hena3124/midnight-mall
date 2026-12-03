/**
 * Minimal JSON schema checks and a repair pipeline for model output.
 * Penny (the auditor) runs this on every structured step.
 */
export type Field =
  | { type: 'string'; minLength?: number }
  | { type: 'number'; min?: number; max?: number }
  | { type: 'boolean' }
  | { type: 'array'; items: 'string' }
  | { type: 'enum'; values: string[] };

export interface Schema {
  fields: Record<string, Field>;
  required: string[];
}

export const STEP_SCHEMA: Schema = {
  fields: {
    summary: { type: 'string', minLength: 1 },
    bullets: { type: 'array', items: 'string' },
    confidence: { type: 'number', min: 0, max: 1 },
    needs_review: { type: 'boolean' },
  },
  required: ['summary', 'bullets', 'confidence', 'needs_review'],
};

export const REVIEW_SCHEMA: Schema = {
  fields: { verdict: { type: 'enum', values: ['approve', 'revise'] }, notes: { type: 'string' } },
  required: ['verdict', 'notes'],
};

export const SYNTH_SCHEMA: Schema = {
  fields: { consensus: { type: 'string', minLength: 1 }, disagreements: { type: 'array', items: 'string' }, pick: { type: 'string' } },
  required: ['consensus', 'disagreements', 'pick'],
};

export function validate(v: unknown, s: Schema): string[] {
  const errs: string[] = [];
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return ['not an object'];
  const o = v as Record<string, unknown>;
  for (const k of s.required) if (!(k in o)) errs.push(`missing "${k}"`);
  for (const [k, f] of Object.entries(s.fields)) {
    if (!(k in o)) continue;
    const x = o[k];
    if (f.type === 'string' && (typeof x !== 'string' || x.length < (f.minLength ?? 0))) errs.push(`"${k}" must be a string`);
    if (f.type === 'number' && (typeof x !== 'number' || Number.isNaN(x) || (f.min !== undefined && x < f.min) || (f.max !== undefined && x > f.max)))
      errs.push(`"${k}" must be a number${f.min !== undefined ? ` in [${f.min}, ${f.max}]` : ''}`);
    if (f.type === 'boolean' && typeof x !== 'boolean') errs.push(`"${k}" must be true/false`);
    if (f.type === 'array' && (!Array.isArray(x) || x.some((i) => typeof i !== 'string'))) errs.push(`"${k}" must be a list of strings`);
    if (f.type === 'enum' && !f.values.includes(x as string)) errs.push(`"${k}" must be one of ${f.values.join('|')}`);
  }
  return errs;
}

/** Pull the most likely JSON object out of free text. */
export function extractJsonCandidate(text: string): string | null {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)(?:```|$)/i);
  const src = fenced ? fenced[1] : text;
  const start = src.indexOf('{');
  if (start < 0) return null;
  let depth = 0;
  let inStr: string | null = null;
  for (let i = start; i < src.length; i++) {
    const ch = src[i];
    if (inStr) {
      if (ch === '\\') i++;
      else if (ch === inStr) inStr = null;
      continue;
    }
    if (ch === '"' || ch === "'") inStr = ch;
    else if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) return src.slice(start, i + 1);
    }
  }
  return src.slice(start); // truncated: let the closer fix it
}

function closeBrackets(s: string): string {
  const stack: string[] = [];
  let inStr = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (inStr) {
      if (ch === '\\') i++;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') inStr = true;
    else if (ch === '{' || ch === '[') stack.push(ch === '{' ? '}' : ']');
    else if (ch === '}' || ch === ']') stack.pop();
  }
  let out = s;
  if (inStr) out += '"';
  out = out.replace(/,\s*$/, '');
  return out + stack.reverse().join('');
}

function coerce(v: Record<string, unknown>, s: Schema): Record<string, unknown> {
  const o = { ...v };
  for (const [k, f] of Object.entries(s.fields)) {
    if (!(k in o)) continue;
    const x = o[k];
    if (f.type === 'number' && typeof x === 'string' && x.trim() !== '' && !Number.isNaN(Number(x.replace('%', '')))) {
      const n = Number(x.replace('%', ''));
      o[k] = x.includes('%') || (f.max === 1 && n > 1 && n <= 100) ? n / 100 : n;
    }
    if (f.type === 'number' && typeof o[k] === 'number' && f.max === 1 && (o[k] as number) > 1 && (o[k] as number) <= 100) o[k] = (o[k] as number) / 100;
    if (f.type === 'boolean' && typeof x === 'string') {
      if (/^(true|yes)$/i.test(x)) o[k] = true;
      else if (/^(false|no)$/i.test(x)) o[k] = false;
    }
    if (f.type === 'array' && typeof x === 'string') o[k] = x.split(/\n|;|•/).map((t) => t.replace(/^[-*\s]+/, '').trim()).filter(Boolean);
    if (f.type === 'enum' && typeof x === 'string') {
      const m = f.values.find((v2) => v2 === x.toLowerCase().trim());
      if (m) o[k] = m;
    }
    if (f.type === 'string' && typeof x !== 'string' && x !== null && x !== undefined) o[k] = Array.isArray(x) ? x.join(' ') : String(x);
  }
  return o;
}

export interface RepairResult {
  ok: boolean;
  value?: Record<string, unknown>;
  steps: string[];
  errors: string[];
}

/** Deterministic repair. If it still fails, the caller can re-ask the model with the errors. */
export function repair(text: string, s: Schema): RepairResult {
  const steps: string[] = [];
  try {
    const v = JSON.parse(text);
    const errs = validate(v, s);
    if (!errs.length) return { ok: true, value: v, steps: ['valid as-is'], errors: [] };
    const c = coerce(v, s);
    const e2 = validate(c, s);
    return { ok: !e2.length, value: c, steps: ['parsed', 'coerced types'], errors: e2 };
  } catch {
    /* fall through to repair */
  }
  let cand = extractJsonCandidate(text);
  if (!cand) return { ok: false, steps: ['no JSON object found'], errors: ['no JSON object found'] };
  if (cand !== text.trim()) steps.push('extracted JSON from surrounding text');
  const fixes: [string, (t: string) => string][] = [
    ['normalised smart quotes', (t) => t.replace(/[\u201c\u201d]/g, '"').replace(/[\u2018\u2019]/g, "'")],
    ['converted single quotes', (t) => (t.includes('"') ? t : t.replace(/'/g, '"'))],
    ['quoted bare keys', (t) => t.replace(/([{,]\s*)([A-Za-z_][\w]*)\s*:/g, '$1"$2":')],
    ['removed trailing commas', (t) => t.replace(/,\s*([}\]])/g, '$1')],
    ['closed truncated brackets', closeBrackets],
  ];
  for (const [name, fn] of fixes) {
    const next = fn(cand);
    if (next !== cand) steps.push(name);
    cand = next;
  }
  let v: unknown;
  try {
    v = JSON.parse(cand);
  } catch (e) {
    return { ok: false, steps, errors: [`still not JSON: ${(e as Error).message}`] };
  }
  const c = coerce(v as Record<string, unknown>, s);
  if (JSON.stringify(c) !== JSON.stringify(v)) steps.push('coerced types');
  const errs = validate(c, s);
  return { ok: !errs.length, value: c, steps, errors: errs };
}

export function repairPrompt(original: string, errors: string[], s: Schema): string {
  return `Your previous reply was not valid JSON for the required format.\nErrors: ${errors.join('; ')}\nRequired keys: ${Object.keys(s.fields).join(', ')}.\nReply with ONLY the corrected JSON object.\n\nPrevious reply:\n${original.slice(0, 1500)}`;
}
