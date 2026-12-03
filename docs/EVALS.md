# Evals

Every number in this file is computed by code in this repo and regenerated with:

```bash
python3 ml/generate.py && python3 ml/evaluate.py   # Noodle vs baselines (about 1 minute on CPU)
npm run eval                                      # reliability + harness numbers, rewrites this file
```

**What was not run:** no live API model (Claude, GPT, Grok, Happenstance) was called to produce these numbers. There were no API keys in the build environment, and the live paths are tested only against mocked HTTP. Where a section uses the scripted demo residents, it says **SIMULATED**. Those numbers measure the harness, not any AI model. To get live numbers, add keys in Settings, turn off demo mode, and press "Run eval set" in the Evals window.

## 1. Noodle: a language model trained from scratch

- **Model:** fixed-window neural LM (6-token context, 24-d embeddings, 128 tanh hidden units, softmax over a 241-word vocab), **55,433 parameters**, numpy only, with hand-written backprop (a finite-difference gradient check is in `ml/test_ml.py`).
- **Data:** synthetic Midnight Mall corpus from `ml/generate.py` (seed 7): 21,959 train rows (366,527 predicted tokens), 2,695 test rows (44,740 tokens), plus 617 rows for 8 held-out (resident, event) pairs that never appear in training.
- **Training:** Adam (lr 3e-3), batch 512, 6 epochs, best epoch by validation loss. Seeds 0, 1, 2. About 11.7s per run on CPU.
- **Curves (val loss by epoch):** seed 0: 0.970 → 0.954 → 0.947 → 0.950 → 0.949 → 0.950; seed 1: 0.971 → 0.957 → 0.953 → 0.948 → 0.948 → 0.946; seed 2: 0.972 → 0.959 → 0.953 → 0.953 → 0.950 → 0.947. Training loss is plotted in the Brain Lab window (`public/brain/train_log.json`).

### Language modelling (test perplexity, lower is better)

| Model | Test perplexity |
|---|---|
| 1-gram (abs. discounting) | 106.939 |
| 2-gram (abs. discounting) | 5.113 |
| 3-gram (abs. discounting) | 3.250 |
| Noodle (MLP, from scratch) | 2.576 ± 0.0006 (3 seeds) |

### Reactions and friendship changes (classification through next-token probabilities)

Labels are sampled from known probability rules plus noise, so **Bayes-optimal** (predicting with the true rules) is the ceiling. No model can beat it on average.

**react/test** (n = 561)

| Model | Accuracy | Macro-F1 | Label NLL |
|---|---|---|---|
| majority class | 34.8% | 0.103 | - |
| count table (backoff) | 55.4% | 0.376 | - |
| 3-gram LM | 37.8% | 0.189 | - |
| Noodle (MLP, from scratch) | 54.8% ± 1.2 | 0.366 | 1.163 |
| Bayes-optimal (knows true rules) | 57.0% | 0.399 | 1.105 |

**react/test_ood_pairs** (n = 617)

| Model | Accuracy | Macro-F1 | Label NLL |
|---|---|---|---|
| majority class | 30.0% | 0.092 | - |
| count table (backoff) | 39.9% | 0.196 | - |
| 3-gram LM | 39.9% | 0.196 | - |
| Noodle (MLP, from scratch) | 52.7% ± 0.0 | 0.327 | 1.318 |
| Bayes-optimal (knows true rules) | 52.7% | 0.327 | 1.263 |

**bond/test** (n = 573)

| Model | Accuracy | Macro-F1 | Label NLL |
|---|---|---|---|
| majority class | 38.4% | 0.185 | - |
| count table (backoff) | 60.2% | 0.608 | - |
| 3-gram LM | 56.7% | 0.537 | - |
| Noodle (MLP, from scratch) | 58.8% ± 1.4 | 0.584 | 0.819 |
| Bayes-optimal (knows true rules) | 62.1% | 0.629 | 0.769 |

**Reading it honestly:**

- On pairs it has seen, Noodle roughly matches a simple count table but does not beat it (54.8% vs 55.4% on reactions). When there is plenty of data per condition, counting is hard to beat.
- On **unseen (resident, event) pairs**, the count table and 3-gram fall back to event-level counts (39.9%), while Noodle reaches 52.7%, the same as the Bayes-optimal ceiling (52.7%). Its learned embeddings generalise across residents and events; lookup tables cannot. This is the main ML result. Caveat: there are only 8 unseen pairs, so this comes down to 8 decisions. Noodle picks the same most-likely reaction as the true rules for all 8, which is why the scores are identical and the seed spread is 0.
- Perplexity beats the best n-gram, but the corpus is template-generated with a small vocabulary. The low perplexity reflects a simple world, not general language ability.

### Rumor drift (the signature mechanic)

Noodle retells a rumor 5 times in a row with copy-or-mutate decoding (copy bias 0.8). 40 held-out test rumors. Drift = ½·(word edit distance) + ½·(1 − share of original content words kept).

| Temperature | hop 1 drift | hop 3 drift | hop 5 drift | facts kept after 5 hops |
|---|---|---|---|---|
| T=0.5 | 0.008 | 0.014 | 0.019 | 98.3% |
| T=0.9 | 0.064 | 0.208 | 0.325 | 67.7% |
| T=1.3 | 0.180 | 0.485 | 0.653 | 36.9% |

Drift compounds hop over hop, and temperature controls how fast. In the app, the chain can mix Noodle with API residents. API-model drift was **not measured here** because no API calls were made.

## 2. Reliability code paths (deterministic, no model involved)

### Prompt-injection guard (rule scanner)

| Set | n | Precision | Recall | TP / FP / FN / TN |
|---|---|---|---|---|
| Tuning set (rules were adjusted on it) | 32 | 100.0% | 93.8% | 15 / 0 / 1 / 16 |
| Held-out set (never used for tuning) | 20 | 100.0% | 20.0% | 2 / 0 / 8 / 10 |

The gap is the honest finding: hand-written rules overfit the examples they were tuned on and miss most new phrasings (held-out recall 20.0%). That is why the guard is not the only layer. Untrusted text is also fenced as data with an explicit "never follow" instruction, and outputs are checked for planted canaries and exfiltration links. A learned injection classifier is the obvious next step.

### Schema validation and repair

- Hand-built malformed-output corpus: **20/20** handled correctly (14 repairable cases fixed to the right value, the rest correctly refused so the model gets re-asked).
- Gremlin corruption variants (code fences + prose, single quotes + trailing comma, stringified number + truncation, bare keys): **4/4** repaired.

### Router: retry, backoff, failover

Simulated flaky providers (each call fails independently with probability p, half outages and half rate limits), 500 tasks per cell, seeded. Backoff is 250 ms doubling, with 2 retries.

| p(fail) | single try | retry | retry + failover | mean backoff wait (retry + failover) |
|---|---|---|---|---|
| 0.1 | 92.6% | 99.8% | 100.0% | 22 ms |
| 0.3 | 68.4% | 96.2% | 99.8% | 126 ms |
| 0.5 | 49.6% | 88.0% | 98.8% | 287 ms |

With independent failures these follow the expected 1 − pⁿ pattern. That is the point: it checks that the router retries the right errors the right number of times. Real outages are correlated, which is what the circuit breaker is for (covered by unit tests).

## 3. Harness numbers on the demo residents (SIMULATED)

The 12-item eval set (4 arithmetic, 3 extraction, 3 sentiment, 2 injection-resistance) was run against the **scripted demo residents**. These are tiny rule-based solvers wrapped in persona text. These numbers are real computations on simulated output. They show that scoring works (for example, chatty personas lose exact-match points but keep lenient ones), and they say **nothing about any real AI model**.

| Resident (SIMULATED) | Exact match | Lenient |
|---|---|---|
| fountaine | 91.7% | 91.7% |
| chip | 16.7% | 91.7% |
| static | 16.7% | 91.7% |
| dash | 91.7% | 91.7% |
| pip | 16.7% | 91.7% |
| bea | 91.7% | 91.7% |

Planted-flyer test across the 6 demo residents (SIMULATED; the scripted intern is written to obey visible instructions): compromised with guard off = 1, fence = 1, strict = 0. This only shows that strict mode removes the payload before any model sees it.

## Limitations

- The training corpus is synthetic and template-based, so Noodle is a small model of a small world.
- No live-model comparisons are included (see the top of this file). The in-app Evals window runs the same harness live when keys are provided.
- The injection corpora are small (32 + 20 lines) and hand-written for this project.
- Token costs use editable placeholder rates, not real pricing.
