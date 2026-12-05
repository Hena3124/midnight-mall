# Midnight Mall ✦ .exe

**Live demo:** [https://midnight-mall.netlify.app](https://midnight-mall.netlify.app) — opens in Demo mode with no API keys. Noodle (the from-scratch model) runs in your browser.

**Your AIs work the night shift.** Midnight Mall is a y2k pixel mall that doubles as one control panel for every AI and agent you use. Each AI runs a shop. You hand out tasks, chain them into workflows, ask them all the same question, and stress-test them with outages, poisoned documents and broken output. The mall also has a tiny brain of its own, **Noodle**, a language model trained from scratch in this repo that runs in your browser and drives the mall's gossip, moods and friendships.

![Midnight Mall desktop](docs/img/mall.png)

> **Lore.** In 1999 the Galleria Nova mall closed, but its security mainframe was never switched off. Now, every night after closing, your AIs clock in. Messages travel over the old mall intercom, and rumors on the intercom mutate as they hop from shop to shop.

## Why it exists

I use a lot of AI tools: ChatGPT, Claude, Grok, Instinct, Broadly AI, Muse and Happenstance. They live in separate tabs, never talk to each other, and I can't easily see which one is better at what, what they cost, or how they fail. Midnight Mall puts them in one place. It is also a working demo of the engineering that makes AI workflows dependable: routing, failover, guarding against prompt injection, schema repair, cost tracking and evals.

## The signature mechanic: Rumor Relay

Drop a rumor at the intercom and route it through a chain of residents, for example Static (Grok) → Noodle (local brain) → Chip (ChatGPT) → Noodle → Old Fountaine (Claude). Every hop retells the rumor. The trace view shows a word-level diff per hop and a **measured drift score**: ½·edit distance + ½·share of original facts lost. The chart then shows how far the story drifted from what you said. Noodle hops run the from-scratch model with copy-or-mutate decoding, and its temperature and copy-bias sliders set how fast a rumor mutates.

It's a playful version of a real question: **what happens to information as it passes through a chain of models?**

![Rumor relay](docs/img/rumor-relay.png)

Rumor Relay shows one route drifting once. **Drift Atlas** (`src/core/driftAtlas.ts`, the Drift Atlas window) turns that into a small controlled experiment: it runs a battery of named routes over a battery of fact-bearing rumors and several seeds each, ranks the routes by mean final drift with 95% intervals, and runs a paired bootstrap between neighbors in the ranking to say whether that ranking is real or just noise at the current sample size. `evals/run.ts` runs the same code headlessly and writes the result to `docs/DRIFT_ATLAS.md`, so the finding is reproducible, not just a UI demo.

## The cast

| Character | Stands for | Shop | Personality | How it connects |
|---|---|---|---|---|
| Old Fountaine | Claude | Wishing Fountain (Center Court) | Calm arbiter, weighs both sides, sums up Town Hall | Anthropic API, your key |
| Chip | ChatGPT | Pager Kiosk | Overconfident night-shift intern, great first drafts | OpenAI API, your key |
| Static | Grok | Static Records | Snarky intercom DJ, spicy critic | xAI API (OpenAI-compatible), your key |
| Rolo | Happenstance | Lost & Found | Walking rolodex, "I know a guy" | Happenstance people-search API (documented; browser CORS unverified) |
| Dash | Instinct | Courier Dock | Terse roller-skate courier, action over talk | **Paste-in** (no public API found) |
| Pip | Muse | Sticker Booth | Dreamy lava-lamp planner | **Paste-in** (no public API found) |
| Bea | Broadly AI | Guest Desk | Warm front desk, follow-ups and reviews | **Paste-in** (no public API confirmed; tool link editable) |
| Noodle | Local brain | Toy Store window | Tiny brain raised on mall chatter | **Trained from scratch** in `ml/`, runs offline in the browser |
| Penny | Guardrails (code) | Token Exchange | Stern change machine and auditor | Deterministic checks: schema, number grounding, cost ledger |
| Glitch | Chaos (code) | Arcade | Gremlin in a broken cabinet | Injects outages, rate limits and malformed output |

All characters and sprites are original pixel art drawn for this project. No brand logos or existing mascots are used.

## Try it: things you can poke (all computed live)

| Window | What you do | What's real |
|---|---|---|
| **Training Gym** | Drag sliders for hidden size, data size, learning rate and temperature, press Start, and watch a brand-new Noodle learn: the loss curve ticks down from ln(vocab) in real time and sample gossip lines go from word salad to coherent. One click plugs your model into the whole town. | Forward pass, hand-written backprop and Adam run in a Web Worker in your browser. A test checks the gradients against finite differences. |
| **Brain Lab** | Click a next-token probability bar to append that token and steer generation; change temperature and watch the distribution flatten. | Inference matches the numpy model to 1e-5 (parity test). |
| **Rumor Relay** | Edit the rumor, **drag the chain chips to reorder** the models, and watch the measured drift re-compute. Press the 20-seed sweep for a mean and confidence interval for that exact route. | Drift metric is computed per hop; Noodle hops are real model samples. Other hops are SIM unless you add keys. |
| **Drift Atlas** | Pick several routes and several rumors, run the sweep, and get a ranked table + chart of which routes protect a story best, with a paired-bootstrap check on whether each gap in the ranking is real. | Every number is computed live (bootstrap + t-intervals); the same code runs headlessly in `evals/run.ts` and writes `docs/DRIFT_ATLAS.md`. |
| **Router** | Cut power on a resident, send traffic, and watch retries with real backoff timers, the circuit breaker filling, opening and counting down, and failover. Tune retries and backoff live. | The router, breaker and failover are the same code path that protects live API calls. The outage is injected. |
| **Injection Arena** | Write your own flyer. The guard scores it line by line with reasons, then you slip it to the intern with the guard off and in strict mode. Try to find a bypass. | The guard is real code. The victim intern is scripted (SIM), so the arena finds gaps in the guard, not in any live model. |
| **Evals** | Score Noodle against baselines with bootstrap 95% intervals, run a rumor-drift study across seeds, or train fresh networks with several seeds and compare. | Everything is computed on the held-out data in your browser. |
| **Receipts** | Every claim in the UI, linked to the test or eval file behind it. Press one button to recompute six of them live. | A test fails if a link points at a file or test title that doesn't exist. |

![Training Gym](docs/img/training-gym.png)
![Router](docs/img/router.png)
![Injection Arena](docs/img/injection-arena.png)
![Receipts](docs/img/receipts.png)
![Evals with confidence intervals](docs/img/evals-ci.png)

## What's real and what's simulated

| Part | Status |
|---|---|
| Noodle (local model) | **Real.** Trained by `ml/train.py`; browser inference matches Python to within 1e-5 (tested). |
| Training Gym | **Real.** Trains a fresh network in the browser with hand-written gradients. Defaults are smaller than the shipped checkpoint so it is fast. |
| Injection Arena victim | **Simulated** (scripted intern). The guard it tests is real. |
| Router, retries, circuit breaker, failover | **Real code**, unit-tested. Blackouts are injected on purpose by Glitch. |
| Injection guard, schema repair, number grounding, cost ledger | **Real code**, unit-tested, with corpus evals in `docs/EVALS.md`. |
| OpenAI / Anthropic / xAI / custom / Happenstance adapters | **Real code**, tested against **mocked HTTP only**. No live calls were made while building this. |
| Paste-in residents | Real flow: you paste the tool's answer and it joins the logs and workflows. Nothing is automated against those tools. |
| AI residents in **Demo mode** (default) | **Simulated**: scripted, deterministic stand-ins labeled `SIM` everywhere. Not model output. |
| Sample prospect, marketing and finance data | Fictional and labeled `SAMPLE`. |

## What you can do

- **Buddy List.** See every resident, their status, mode badge (LIVE / SIM / PASTE-IN / LOCAL BRAIN / CODE), mood and friendships.
- **Task Board.** Hand a task to any resident.
- **Center Court (Town Hall).** Broadcast one question to everyone and see the answers side by side, with a computed agreement heatmap. The mayor synthesizes the answers, lists disagreements and picks one, and the synthesis is schema-validated.
- **Workflow cartridges.** Plan → draft → review pipelines for **Sales** (prospect → outreach), **Marketing** (weekly brief) and **Finance** (budget variance). Review can send a draft back. In Finance, the code computes the variances and Penny flags any number in the draft that isn't in the data.
- **Events = reliability engineering.**
  - ⚡ **Blackout**: a simulated 503 or 429 at a shop. The router retries with backoff, honours retry-after, opens a circuit breaker and fails over to another resident.
  - ✉ **Sketchy flyer**: a newsletter with a planted prompt injection. Choose guard `off` / `fence` / `strict` and see who obeys.
  - 👾 **Glitch**: corrupts the next structured output. Penny validates it and repairs it, re-asking the model if needed.
- **Rumor Relay.** The signature mechanic described above.
- **Brain Lab.** Noodle's training curve, report card against baselines, and a playground with a temperature slider and live, clickable next-token probabilities.
- **Training Gym, Router, Injection Arena, Receipts.** See the table above.
- **Evals Arcade.** A statistical runner (bootstrap and seed intervals), the same hand-built eval set run across residents (exact match vs lenient, latency, tokens, cost), and live reliability checks.
- **Run Log.** Full trace per call: system prompt, prompt, response, latency, tokens (API usage fields when live), cost, and every retry/failover attempt.
- **Token Exchange.** Calls, failures, tokens, cost and credits per resident.
- **Settings.** Bring your own keys (kept in this browser's localStorage only), pick models, rebind any resident, set rates.

![Finance workflow](docs/img/workflow.png)

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    UI[y2k window manager<br/>mall canvas + windows] --> Town[Town engine]
    Town --> Router[Router<br/>retry · backoff · circuit breaker · failover]
    Router --> Chaos[Chaos layer<br/>Glitch: outage / 429 / corrupt]
    Chaos --> A1[Anthropic adapter]
    Chaos --> A2[OpenAI adapter]
    Chaos --> A3[xAI adapter]
    Chaos --> A4[Custom OpenAI-compatible]
    Chaos --> A5[Happenstance search]
    Chaos --> A6[Paste-in broker]
    Chaos --> A7[Simulated demo provider]
    Town --> Guard[Injection guard<br/>scan · fence · canary check]
    Town --> Schema[Schema validate + repair + re-ask]
    Town --> Ledger[Token & cost ledger]
    Town --> Noodle[Noodle inference<br/>hand-rolled TS]
    Gym[Training Gym<br/>Web Worker: backprop + Adam] --> Noodle
    Gym --> Stats[Eval runner<br/>bootstrap + seed intervals]
    Noodle --> Social[gossip · moods · bonds]
    Noodle --> Relay[Rumor Relay + drift metric]
  end
  subgraph ml ["ml/ · Python, offline"]
    Gen[generate.py<br/>documented synthetic corpus] --> Train[train.py<br/>numpy MLP LM, hand-written backprop]
    Train --> W[public/brain/noodle.json]
    Train --> Eval[evaluate.py<br/>n-gram + count baselines, Bayes ceiling, drift]
  end
  W --> Noodle
```

## Run it

```bash
npm install
npm run dev            # open the printed localhost URL (Demo mode works with zero keys)
# or just open the live demo: https://midnight-mall.netlify.app
npm test               # 77 TypeScript tests (adapters, router + breaker, guard, schema, cost, town, parity, live trainer gradients, stats, receipts)
python3 -m unittest ml/test_ml.py   # 6 Python tests (determinism, gradient check, reproducible training)
npm run build          # static site in dist/, deployable to any static host
```

Retrain Noodle and regenerate the numbers (numpy only, about 1 minute on a laptop CPU):

```bash
python3 ml/generate.py --seed 7
python3 ml/train.py --seed 0       # writes public/brain/noodle.json + tests/fixtures/parity.json
python3 ml/evaluate.py             # 3 seeds vs baselines -> ml/results/eval.json
python3 ml/export_corpus.py        # public/brain/corpus.json: data for the Training Gym and Evals window
npm run eval                       # reliability numbers + rewrites docs/EVALS.md
```

Screenshots and a smoke test (fails on any console error, and on missing behaviour: the gym's loss must fall, the router must open a breaker, the arena and receipts must work): `npm run build && npx vite preview --port 4173 &` then `node scripts/shots.mjs http://localhost:4173/ ./shots`.

### Live mode

Open **Settings**, paste the keys you want, set model names your account can use, and untick Demo mode. Residents with a key go LIVE. Residents without one stay SIM, so nothing pretends to be live. Paste-in residents queue their prompts in the **Paste Inbox**. Keys are only sent to the provider you chose. Calling the Anthropic API from a browser uses its `anthropic-dangerous-direct-browser-access` header. Browser storage is not a vault, so use low-limit keys.

## Honest limitations

- **No live-model numbers yet.** The adapters were tested against mocked HTTP. No real API calls were made while building, so every live comparison is left for you to run in the Evals window.
- **Noodle is small on purpose.** It has 55k parameters and was trained on a synthetic, template-generated corpus with a 241-word vocabulary. It models this mall well and nothing else. Its strength is generalising to unseen resident/event pairs, which lookup baselines cannot do. See `docs/EVALS.md`.
- **The rule-based injection guard overfits.** It reaches 94% recall on the set it was tuned on but only 20% on a held-out set. Fencing and output canary checks are the backstop, and a learned classifier is future work.
- **The Training Gym is small on purpose.** Defaults (hidden 64, 6,000 rows) train in seconds; the shipped checkpoint (hidden 128, 21,959 rows, 6 epochs) is better. Short runs have wide seed-to-seed intervals, which the Evals window shows.
- **The arena victim is scripted.** Bypasses it finds are real gaps in the regex guard (documented in `docs/EVALS.md`), not jailbreaks of a live model.
- **Agreement is lexical.** The Center Court heatmap uses content-word overlap, which is cheap and transparent but not semantic.
- **Happenstance from the browser** may be blocked by CORS (unverified). Paste-in still works.
- Default model names are editable placeholders. Cost rates are example placeholders, not real pricing.
- Desktop-first layout (built for 1280px wide and up).

## Layout

```
ml/          generator, numpy model + training, baselines & eval, Python tests
public/brain noodle.json (weights), train_log.json, eval.json, corpus.json (for the gym + evals)
src/brain    TypeScript inference, live trainer + worker, copy-or-mutate retelling (mirrors ml/relay.py)
src/core     town engine, router, chaos, guard, schema, cost, workflows, evals, drift, driftAtlas, stats, live checks
src/providers adapters: anthropic, openaiCompat (OpenAI/xAI/custom), happenstance, paste, sim
src/ui       window manager, mall canvas, sprites, windows
evals/       corpora + eval runner that writes docs/EVALS.md
tests/       vitest suites + Python/TS parity fixture
```
