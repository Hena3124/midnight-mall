# Drift Atlas

Rumor Relay (see `docs/EVALS.md` section 1 and the Rumor Relay window) shows one route drifting once.
Drift Atlas runs every route in `src/core/driftAtlas.ts` over every rumor in its battery and several
seeds each, then ranks the routes by how little they let the story drift. Every number below is
computed by `evals/run.ts` (the same code the in-app Drift Atlas window runs) and regenerated with:

```bash
npm run eval   # rewrites this file along with docs/EVALS.md
```

6 routes × 8 rumors × 10 seeds = 480 relays, temperature 0.9, copy bias 0.8. All AI-persona hops are the **scripted demo residents** (SIMULATED, deterministic); Noodle hops run the real from-scratch model. Ranked by mean final drift after each route’s last hop (lower = the story survived better).

| # | Route | Hops | Mean drift [95% CI] | Drift / hop [95% CI] | Facts kept [95% CI] |
|---|---|---|---|---|---|
| 1 | Short and direct | 2 | 0.210 [0.190, 0.230] | 0.105 [0.095, 0.115] | 87.6% [85.4%–89.7%] |
| 2 | All hands, once each | 6 | 0.296 [0.275, 0.316] | 0.049 [0.046, 0.053] | 93.9% [91.1%–96.7%] |
| 3 | Long and noisy | 7 | 0.319 [0.301, 0.337] | 0.046 [0.043, 0.048] | 93.9% [91.1%–96.7%] |
| 4 | Noodle sandwich | 5 | 0.447 [0.421, 0.472] | 0.089 [0.084, 0.094] | 65.0% [61.8%–68.2%] |
| 5 | Noodle only ×5 | 5 | 0.490 [0.461, 0.519] | 0.098 [0.092, 0.104] | 50.9% [47.7%–54.1%] |
| 6 | Mixed telephone | 7 | 0.510 [0.481, 0.539] | 0.073 [0.069, 0.077] | 64.1% [60.1%–68.0%] |

### Is the ranking real, or just noise?

Paired bootstrap gap between each pair of neighbors in the ranking above (worse minus better, 1,000 resamples):

- **All hands, once each** vs **Short and direct**: +0.086 drift [0.066, 0.109] — distinguishable at this sample size.
- **Long and noisy** vs **All hands, once each**: +0.023 drift [0.018, 0.028] — distinguishable at this sample size.
- **Noodle sandwich** vs **Long and noisy**: +0.128 drift [0.099, 0.157] — distinguishable at this sample size.
- **Noodle only ×5** vs **Noodle sandwich**: +0.043 drift [0.010, 0.073] — distinguishable at this sample size.
- **Mixed telephone** vs **Noodle only ×5**: +0.020 drift [-0.019, 0.057] — not distinguishable from noise yet.

**Reading it honestly:**

- "Short and direct" comes out on top here (0.210 mean final drift) and "Mixed telephone" comes out worst (0.510), but check the adjacent gaps above before reading too much into the middle of the ranking: a gap whose interval crosses zero means this sample size cannot tell those two routes apart yet, and treating that order as fact would be overclaiming.
- Drift compounds with hop count, so raw drift mostly tracks chain length. Drift-per-hop is the fairer comparison between routes of different lengths; it is reported, not emphasized, because this project has not validated it as a better measure, only a plausible normalization.
- Every AI-persona hop here is the scripted SIM resident, not a live model (see the top of `docs/EVALS.md`). This atlas measures how chain shape interacts with Noodle’s own mutation behavior and the demo residents’ scripted retells — it says nothing about how Claude, GPT or Grok would actually retell a rumor. Add keys and turn off demo mode, then compare in the Drift Atlas window, for that measurement.
- The rumor battery is 8 hand-written sentences designed to each carry a few checkable facts (a number, a name, a negation). It is not a validated benchmark, and a differently-written battery could rank routes differently.
- Noodle’s decoding (copy-or-mutate, temperature 0.9, copy bias 0.8) was not tuned to make any particular route look better or worse; it is the same default used in the Rumor Relay window.
