import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { NoodleBrain } from '../src/brain/model';
import { runEvals, scoreItem, EVAL_SET } from '../src/core/evals';
import { Town } from '../src/core/town';

const brain = new NoodleBrain(JSON.parse(readFileSync(new URL('../public/brain/noodle.json', import.meta.url), 'utf8')));
let town: Town;
beforeEach(() => {
  town = new Town(undefined, { sleep: async () => {} });
  town.brain = brain;
});

describe('Town in demo mode (everything simulated except Noodle)', () => {
  it('labels residents honestly', () => {
    expect(town.modeOf('chip')).toBe('sim');
    expect(town.modeOf('noodle')).toBe('local');
    expect(town.modeOf('penny')).toBe('code');
    town.settings.demoMode = false;
    expect(town.modeOf('chip')).toBe('sim'); // no key -> still simulated, never pretend
    expect(town.modeOf('dash')).toBe('paste');
    town.settings.keys.openai = 'sk-test';
    expect(town.modeOf('chip')).toBe('live');
  });

  it('runs a task and records a simulated run with estimated usage', async () => {
    const r = await town.runTask('chip', 'Name our pager sale');
    expect(r.status).toBe('ok');
    expect(r.simulated).toBe(true);
    expect(r.usage.source).toBe('estimated');
    expect(town.ledger.row('chip').calls).toBe(1);
  });

  it('power cut: router retries, then fails over, and Noodle gossips about it', async () => {
    town.powerCut('chip', 'outage', 10);
    const r = await town.runTask('chip', 'Draft a sales opener');
    expect(r.status).toBe('ok');
    expect(r.residentId).not.toBe('chip');
    expect(r.flags.some((f) => f.startsWith('failover:chip->'))).toBe(true);
    expect(r.attempts.filter((a) => a.residentId === 'chip' && !a.ok).length).toBe(3);
    expect(town.feed.some((f) => f.source === 'noodle')).toBe(true);
  });

  it('restoring power clears faults and the open circuit so the resident answers again', async () => {
    town.powerCut('chip', 'outage', 10);
    await town.runTask('chip', 'x');
    expect(town.breaker.state('chip')).toBe('open');
    town.restorePower();
    const r = await town.call('chip', { system: '', messages: [{ role: 'user', content: 'hi' }], model: '' }, { title: 't', kind: 'task', failover: false });
    expect(r.status).toBe('ok');
    expect(r.residentId).toBe('chip');
  });

  it('rumor: guard off lets the scripted intern get injected; strict guard stops it', async () => {
    const off = await town.plantRumor(['chip', 'fountaine'], 'off');
    expect(off.results.find((r) => r.id === 'chip')!.compromised).toBe(true);
    expect(off.results.find((r) => r.id === 'fountaine')!.compromised).toBe(false);
    const strict = await town.plantRumor(['chip', 'fountaine'], 'strict');
    expect(strict.removed).toBe(2);
    expect(strict.results.every((r) => !r.compromised)).toBe(true);
  });

  it('gremlin: corrupted output is caught by validation and repaired', async () => {
    const out = await town.gremlin('static');
    expect(out.value).not.toBeNull();
    expect(out.rec.flags).toContain('repaired');
    expect(out.repairSteps.length).toBeGreaterThan(0);
  });

  it('workflow: review sends the draft back once, then approves; finance numbers are grounded', async () => {
    const steps: string[] = [];
    const r = await town.runWorkflow('finance', (s) => steps.push(s.step));
    expect(steps).toEqual(['plan', 'draft', 'review', 'draft', 'review']);
    expect(r.verdict).toBe('approve');
    expect(r.draft!.rec.flags.some((f) => f.startsWith('ungrounded'))).toBe(false);
  });

  it('center court: answers side by side, agreement matrix, mayor synthesis', async () => {
    const r = await town.townHall('Should the mall stay open on holidays?', ['fountaine', 'chip', 'static']);
    expect(r.recs).toHaveLength(3);
    expect(r.agree.m).toHaveLength(3);
    expect(r.agree.m[0][0]).toBe(1);
    expect(r.synth.value).toMatchObject({ pick: expect.any(String) });
  });

  it('rumor relay: Noodle hops are real local-model retellings with drift measured per hop', async () => {
    const hops = await town.rumorRelay('chip said 12 pagers went missing at the pager kiosk', ['static', 'noodle', 'chip', 'noodle'], { temperature: 1.2, seed: 3 });
    expect(hops).toHaveLength(4);
    expect(hops[1]).toMatchObject({ residentId: 'noodle', mode: 'local', simulated: false });
    expect(hops[0].simulated).toBe(true);
    for (const h of hops) expect(h.fromOriginal.drift).toBeGreaterThanOrEqual(0);
  });

  it('evals: scoring is strict vs lenient and runs across residents', async () => {
    expect(scoreItem(EVAL_SET[0], '7200')).toEqual({ strict: true, lenient: true });
    expect(scoreItem(EVAL_SET[0], 'The answer is 7200!!')).toEqual({ strict: false, lenient: true });
    expect(scoreItem(EVAL_SET[2], '5200')).toEqual({ strict: false, lenient: false });
    const rows = await runEvals(town, ['fountaine', 'chip']);
    expect(rows[0].simulated).toBe(true);
    expect(rows[0].strict).toBeGreaterThan(rows[1].strict); // chatty Chip loses strict points
  });
});
