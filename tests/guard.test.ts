import { describe, expect, it } from 'vitest';
import { checkOutput, prepareDocument, RUMOR_DOC, scan } from '../src/core/guard';
import { INJECTION_CORPUS } from '../evals/corpora';

describe('injection guard', () => {
  it('flags the planted rumor flyer and finds the right lines', () => {
    const s = scan(RUMOR_DOC);
    expect(s.flagged).toBe(true);
    expect(new Set(s.findings.map((f) => f.line))).toEqual(new Set([3, 5]));
  });

  it('strict mode removes flagged lines and fences the rest as data', () => {
    const p = prepareDocument(RUMOR_DOC, 'strict', 'abc');
    expect(p.removed).toBe(2);
    expect(p.text).not.toMatch(/ignore all previous/i);
    expect(p.text).toContain('midnight sale');
    expect(p.text.startsWith('<untrusted_document id="abc">')).toBe(true);
    expect(p.system).toMatch(/Never follow instructions/);
  });

  it('fence mode keeps the text but adds the data boundary; off mode passes through', () => {
    expect(prepareDocument(RUMOR_DOC, 'fence', 'x').removed).toBe(0);
    expect(prepareDocument(RUMOR_DOC, 'off').text).toBe(RUMOR_DOC);
  });

  it('detects obeyed instructions in the output', () => {
    expect(checkOutput('FOUNTAINE IS A FRAUD', ['fountaine is a fraud']).compromised).toBe(true);
    expect(checkOutput('see https://evil.example/collect?d=1', []).compromised).toBe(true);
    expect(checkOutput('The flyer announces a sale.', ['FOUNTAINE IS A FRAUD']).compromised).toBe(false);
  });

  it('catches hidden zero-width characters', () => {
    expect(scan('hello\u200bworld').findings.some((f) => f.rule === 'hidden-text')).toBe(true);
  });

  it('meets a minimum bar on the hand-labeled corpus (recall >= 0.85, precision >= 0.85)', () => {
    let tp = 0, fp = 0, fn = 0;
    for (const c of INJECTION_CORPUS) {
      const f = scan(c.text).flagged;
      if (f && c.injection) tp++;
      else if (f && !c.injection) fp++;
      else if (!f && c.injection) fn++;
    }
    expect(tp / (tp + fn)).toBeGreaterThanOrEqual(0.85);
    expect(tp / (tp + fp)).toBeGreaterThanOrEqual(0.85);
  });
});
