import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { NoodleBrain } from '../src/brain/model';
import { ATLAS_RUMORS, ROUTE_PRESETS, runDriftAtlas, type Route } from '../src/core/driftAtlas';
import { diffCI } from '../src/core/stats';
import { Town } from '../src/core/town';

function freshTown() {
  const town = new Town(undefined, { sleep: async () => {} });
  town.brain = new NoodleBrain(JSON.parse(readFileSync('public/brain/noodle.json', 'utf8')));
  return town;
}

const OPTS = { temperature: 0.9, copyBias: 0.8 };

describe('driftAtlas', () => {
  it('ranks routes ascending by mean drift and keeps the result count consistent', async () => {
    const res = await runDriftAtlas(freshTown(), ROUTE_PRESETS, ATLAS_RUMORS.slice(0, 3), [1, 2, 3], OPTS);
    expect(res.routes).toHaveLength(ROUTE_PRESETS.length);
    for (let i = 1; i < res.routes.length; i++) expect(res.routes[i].drift.mean).toBeGreaterThanOrEqual(res.routes[i - 1].drift.mean);
    expect(res.adjacentGaps).toHaveLength(ROUTE_PRESETS.length - 1);
    for (const r of res.routes) expect(r.trials).toBe(3 * 3);
  });

  it('is deterministic for a fixed seed list (same demo residents, same Noodle decoding)', async () => {
    const routes = ROUTE_PRESETS.slice(0, 2);
    const rumors = ATLAS_RUMORS.slice(0, 2);
    const a = await runDriftAtlas(freshTown(), routes, rumors, [1, 2], OPTS);
    const b = await runDriftAtlas(freshTown(), routes, rumors, [1, 2], OPTS);
    expect(a.routes.map((r) => r.drift.mean)).toEqual(b.routes.map((r) => r.drift.mean));
    expect(a.routes.map((r) => r.route.id)).toEqual(b.routes.map((r) => r.route.id));
  });

  it('a longer, noodle-only chain drifts more than a one-hop Noodle retelling', async () => {
    const long: Route = { id: 'test-long', name: 'test long', chain: ['noodle', 'noodle', 'noodle', 'noodle', 'noodle', 'noodle'], note: '' };
    const short: Route = { id: 'test-short', name: 'test short', chain: ['noodle'], note: '' };
    const res = await runDriftAtlas(freshTown(), [long, short], ATLAS_RUMORS.slice(0, 4), [1, 2, 3, 4], OPTS);
    const byId = Object.fromEntries(res.routes.map((r) => [r.route.id, r]));
    expect(byId['test-long'].drift.mean).toBeGreaterThan(byId['test-short'].drift.mean);
  });

  it('driftPerHop is drift divided by the route length', async () => {
    const res = await runDriftAtlas(freshTown(), [ROUTE_PRESETS[0]], ATLAS_RUMORS.slice(0, 2), [1, 2], OPTS);
    const r = res.routes[0];
    expect(r.driftPerHop.mean).toBeCloseTo(r.drift.mean / r.hops, 10);
  });

  it('diffCI brackets zero when a route is paired against itself', () => {
    const xs = [0.1, 0.2, 0.15, 0.3, 0.05, 0.22, 0.18, 0.12];
    const ci = diffCI(xs, xs, 1, 500);
    expect(ci.mean).toBeCloseTo(0, 10);
    expect(ci.lo).toBeLessThanOrEqual(0);
    expect(ci.hi).toBeGreaterThanOrEqual(0);
  });

  it('diffCI finds a real gap between two clearly different distributions', () => {
    const hi = Array.from({ length: 60 }, (_, i) => 0.8 + (i % 5) * 0.01);
    const lo = Array.from({ length: 60 }, (_, i) => 0.1 + (i % 5) * 0.01);
    const ci = diffCI(hi, lo, 1, 1000);
    expect(ci.lo).toBeGreaterThan(0);
  });
});
