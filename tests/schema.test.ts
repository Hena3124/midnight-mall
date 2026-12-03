import { describe, expect, it } from 'vitest';
import { corrupt } from '../src/core/chaos';
import { extractJsonCandidate, repair, STEP_SCHEMA, validate } from '../src/core/schema';
import { REPAIR_CORPUS } from '../evals/corpora';

const good = { summary: 'Sales up', bullets: ['a', 'b'], confidence: 0.8, needs_review: false };

describe('schema validation and repair', () => {
  it('accepts valid output untouched', () => {
    const r = repair(JSON.stringify(good), STEP_SCHEMA);
    expect(r).toMatchObject({ ok: true, steps: ['valid as-is'] });
  });

  it('reports precise errors', () => {
    expect(validate({ summary: 'x', bullets: 'nope', confidence: 3 }, STEP_SCHEMA)).toEqual(['missing "needs_review"', '"bullets" must be a list of strings', '"confidence" must be a number in [0, 1]']);
  });

  it('repairs every gremlin corruption of a valid object', () => {
    for (let s = 0; s < 4; s++) {
      const r = repair(corrupt(JSON.stringify(good), s), STEP_SCHEMA);
      expect(r.ok, `variant ${s}: ${r.errors.join(';')}`).toBe(true);
      expect(r.value!.summary).toBe('Sales up');
      expect(r.value!.confidence).toBeCloseTo(0.8);
    }
  });

  it('extracts JSON from prose and code fences', () => {
    expect(extractJsonCandidate('Sure! ```json\n{"a": 1}\n``` bye')).toBe('{"a": 1}');
    expect(extractJsonCandidate('note {"a": {"b": "}"}} tail')).toBe('{"a": {"b": "}"}}');
  });

  it('coerces percentages, yes/no and string lists', () => {
    const r = repair('{"summary": "x", "bullets": "one; two", "confidence": "80%", "needs_review": "yes"}', STEP_SCHEMA);
    expect(r.value).toEqual({ summary: 'x', bullets: ['one', 'two'], confidence: 0.8, needs_review: true });
  });

  it('gives up honestly when there is no JSON at all', () => {
    expect(repair('I cannot do that.', STEP_SCHEMA).ok).toBe(false);
  });

  it('repairs at least 80% of the hand-built malformed corpus correctly', () => {
    const fixed = REPAIR_CORPUS.filter((c) => {
      const r = repair(c.text, STEP_SCHEMA);
      return c.repairable ? r.ok && r.value!.summary === c.summary : !r.ok;
    }).length;
    expect(fixed / REPAIR_CORPUS.length).toBeGreaterThanOrEqual(0.8);
  });
});
