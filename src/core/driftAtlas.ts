import type { Town } from './town';
import { diffCI, meanCI, type Interval } from './stats';

/**
 * Drift Atlas: the Rumor Relay mechanic, scaled up from "watch one route drift once" into a
 * small controlled experiment across several routes and several rumors, using the same
 * bootstrap/t-interval machinery the Evals window already runs. The question it asks is the
 * one Rumor Relay only gestures at: which intercom routes actually protect a story, and is
 * that ranking real or just sampling noise at this sample size?
 */

export interface Route {
  id: string;
  name: string;
  chain: string[];
  note: string;
}

/** Fixed, named routes through the cast. Every id must be a chat-capable resident (Noodle or an AI persona). */
export const ROUTE_PRESETS: Route[] = [
  {
    id: 'noodle-only',
    name: 'Noodle only ×5',
    chain: ['noodle', 'noodle', 'noodle', 'noodle', 'noodle'],
    note: 'The local brain retells itself five times in a row. No other voice ever touches the story.',
  },
  {
    id: 'mixed-telephone',
    name: 'Mixed telephone',
    chain: ['static', 'noodle', 'chip', 'noodle', 'pip', 'noodle', 'fountaine'],
    note: "The app's own default route: API personas alternating with Noodle hops.",
  },
  {
    id: 'all-hands',
    name: 'All hands, once each',
    chain: ['static', 'chip', 'dash', 'pip', 'bea', 'fountaine'],
    note: 'Every persona hop exactly once, no repeats, no Noodle at all.',
  },
  {
    id: 'noodle-sandwich',
    name: 'Noodle sandwich',
    chain: ['chip', 'noodle', 'noodle', 'noodle', 'fountaine'],
    note: 'One hand-off in, three Noodle retellings in the middle, one hand-off out.',
  },
  {
    id: 'short-and-direct',
    name: 'Short and direct',
    chain: ['fountaine', 'noodle'],
    note: 'The shortest possible route: a single hand-off, then one Noodle retelling.',
  },
  {
    id: 'long-and-noisy',
    name: 'Long and noisy',
    chain: ['chip', 'static', 'dash', 'pip', 'bea', 'chip', 'static'],
    note: 'Seven persona-only hops with repeats, no Noodle. The stress test for raw chain length.',
  },
];

/**
 * A battery of rumors built to each carry a few concrete, checkable facts: a number, a name,
 * an order of events, or a negation. Those are exactly the kinds of detail that get lost or
 * flipped first when a story passes hand to hand, so they make the drift metric mean something
 * beyond word-shuffling.
 */
export const ATLAS_RUMORS: string[] = [
  'Chip said the lights died at the pager kiosk and exactly 12 pagers went missing before midnight',
  'Static swears a box of 40 holo stickers arrived for the toy store, not the record store',
  'Bea heard Penny ran a surprise audit on Tuesday and the ledger was short by 200 credits',
  'Our Q3 ad spend came in 18% over budget because one single campaign overspent, not the whole plan',
  'Dash delivered three packages to the Wishing Fountain before the karaoke started, not after',
  'Pip and Bea both agreed the new sale starts Friday at the Sticker Booth, but Static disagreed',
  'The circuit breaker opened twice tonight because of two separate outages, not just one',
  'Fountaine was the only resident who did not fall for the sketchy flyer during the drill',
];

export interface RouteResult {
  route: Route;
  hops: number;
  trials: number;
  /** Final drift from the original rumor, averaged over every (rumor, seed) trial. */
  drift: Interval;
  /** Final drift divided by hop count, so routes of different lengths can be compared fairly. */
  driftPerHop: Interval;
  retention: Interval;
  /** Raw per-trial final drift, in (rumor, seed) iteration order — needed for paired comparisons between routes. */
  driftTrials: number[];
}

export interface AdjacentGap {
  betterId: string;
  betterName: string;
  worseId: string;
  worseName: string;
  /** worse route's drift minus better route's drift, paired by trial. Positive means the ranking holds up. */
  gap: Interval;
  significant: boolean;
}

export interface AtlasResult {
  /** Ranked ascending by mean drift: index 0 preserved the story best. */
  routes: RouteResult[];
  rumors: string[];
  seeds: number[];
  /** One gap per pair of neighbors in the final ranking. */
  adjacentGaps: AdjacentGap[];
}

export interface AtlasOptions {
  temperature: number;
  copyBias: number;
}

/**
 * Runs every route over every (rumor × seed) pair and ranks the routes by how little they let
 * the story drift. Deterministic for a fixed seed list, since Noodle's decoding and the demo
 * residents' scripted replies are both seeded.
 */
export async function runDriftAtlas(town: Town, routes: Route[], rumors: string[], seeds: number[], o: AtlasOptions): Promise<AtlasResult> {
  const results: RouteResult[] = [];
  for (const route of routes) {
    const driftTrials: number[] = [];
    const retTrials: number[] = [];
    for (const rumor of rumors) {
      for (const seed of seeds) {
        const hops = await town.rumorRelay(rumor, route.chain, { temperature: o.temperature, copyBias: o.copyBias, seed, quiet: true });
        const last = hops[hops.length - 1];
        driftTrials.push(last.fromOriginal.drift);
        retTrials.push(last.fromOriginal.retention);
      }
    }
    const perHop = driftTrials.map((d) => d / route.chain.length);
    results.push({
      route,
      hops: route.chain.length,
      trials: driftTrials.length,
      drift: meanCI(driftTrials),
      driftPerHop: meanCI(perHop),
      retention: meanCI(retTrials),
      driftTrials,
    });
  }
  results.sort((a, b) => a.drift.mean - b.drift.mean);
  const adjacentGaps: AdjacentGap[] = [];
  for (let i = 0; i < results.length - 1; i++) {
    const better = results[i];
    const worse = results[i + 1];
    const gap = diffCI(worse.driftTrials, better.driftTrials, 7);
    adjacentGaps.push({
      betterId: better.route.id,
      betterName: better.route.name,
      worseId: worse.route.id,
      worseName: worse.route.name,
      gap,
      significant: gap.lo > 0 || gap.hi < 0,
    });
  }
  return { routes: results, rumors, seeds, adjacentGaps };
}
