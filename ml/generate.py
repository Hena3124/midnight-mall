"""
Documented generator for the Midnight Mall training corpus.

It writes three kinds of lines, all tokenised as lowercase words:
  <gossip> SPEAKER TARGET EVENT : free-text gossip line <eos>
  <react>  RESIDENT EVENT : REACTION <eos>
  <bond>   A B EVENT : up|down|same <eos>

Reactions and bond changes are SAMPLED from known probability rules over each
resident's hidden temperament (lexicon.TEMPERAMENT) plus noise. Because we know
the true distributions, we can also compute the Bayes-optimal accuracy, which is
the ceiling no model can beat on this data. That ceiling is reported in EVALS.md.

Held-out combinations: a fixed set of (resident, event) pairs never appears in
the training split of the react task, to test generalisation to unseen pairs.

Usage: python3 ml/generate.py --seed 7 --out ml/data
"""
import argparse
import json
import math
import os
import random

from lexicon import (BOND_LABELS, CLOSERS, EVENTS, INTENSIFIERS, NUMBERS, OBJECTS, OPENERS,
                     REACTIONS, RESIDENTS, SHOPS, TEMPERAMENT)

OOD_PAIRS = [("chip", "audit"), ("static", "karaoke"), ("penny", "spill"), ("pip", "blackout"),
             ("dash", "sale"), ("bea", "glitch"), ("noodle", "flyer"), ("rolo", "newstock")]


def softmax(xs):
    m = max(xs)
    e = [math.exp(x - m) for x in xs]
    s = sum(e)
    return [x / s for x in e]


def reaction_dist(resident, event):
    exc, kind, chaos = TEMPERAMENT[resident]
    val, inten, _ = EVENTS[event]
    # scores for calm, gasp, laugh, panic, shrug
    scores = [
        2.0 * (1 - exc) + 0.5 * (val >= 0),
        1.5 * exc * inten / 2 + 0.8 * (val < 0),
        2.0 * chaos + 1.2 * (val > 0) * exc,
        2.2 * exc * (val < 0) * inten / 2 - 1.0 * (1 - exc),
        1.2 * (1 - kind) + 0.4 * (inten == 1),
    ]
    return softmax([1.6 * s for s in scores])


def bond_dist(a, b, event):
    _, kind_a, chaos_a = TEMPERAMENT[a]
    exc_b, kind_b, chaos_b = TEMPERAMENT[b]
    val, inten, _ = EVENTS[event]
    affinity = kind_a * kind_b - abs(chaos_a - chaos_b) * 0.8
    up = 1.5 * affinity + 0.9 * val + 0.3 * inten * (val > 0)
    down = -1.2 * affinity - 0.9 * val + 0.6 * chaos_b * (val < 0)
    same = 0.6 + 0.3 * (inten == 1)
    return softmax([1.5 * up, 1.5 * down, 1.5 * same])


def sample(rng, labels, probs):
    r = rng.random()
    acc = 0.0
    for lab, p in zip(labels, probs):
        acc += p
        if r <= acc:
            return lab
    return labels[-1]


def gossip_line(rng, speaker, target, event):
    val, _, phrases = EVENTS[event]
    mood = "positive" if val > 0 else "negative" if val < 0 else "neutral"
    parts = [rng.choice(OPENERS[speaker]), target]
    if rng.random() < 0.4:
        parts.append(rng.choice(INTENSIFIERS))
    verb = rng.choice(["said", "saw that", "heard", "swears", "thinks"])
    parts += [verb, rng.choice(phrases)]
    if rng.random() < 0.5:
        parts += ["at the", SHOPS[target]]
    if rng.random() < 0.35:
        parts += ["and", rng.choice(NUMBERS), rng.choice(OBJECTS), rng.choice(["vanished", "sold out", "went missing", "showed up"])]
    parts += [",", rng.choice(CLOSERS[mood])]
    parts.append("!" if TEMPERAMENT[speaker][0] > 0.6 else ".")
    return " ".join(parts).split()


def generate(seed=7, n_gossip=16000, n_react=6000, n_bond=6000):
    rng = random.Random(seed)
    events = list(EVENTS)
    rows = []
    for _ in range(n_gossip):
        s, t = rng.sample(RESIDENTS, 2)
        e = rng.choice(events)
        rows.append({"task": "gossip", "tokens": ["<gossip>", s, t, e, ":"] + gossip_line(rng, s, t, e) + ["<eos>"]})
    for _ in range(n_react):
        r, e = rng.choice(RESIDENTS), rng.choice(events)
        p = reaction_dist(r, e)
        lab = sample(rng, REACTIONS, p)
        rows.append({"task": "react", "pair": [r, e], "probs": p, "label": lab,
                     "tokens": ["<react>", r, e, ":", lab, "<eos>"]})
    for _ in range(n_bond):
        a, b = rng.sample(RESIDENTS, 2)
        e = rng.choice(events)
        p = bond_dist(a, b, e)
        lab = sample(rng, BOND_LABELS, p)
        rows.append({"task": "bond", "probs": p, "label": lab, "tokens": ["<bond>", a, b, e, ":", lab, "<eos>"]})
    return rows


def split(rows, seed=7):
    rng = random.Random(seed + 1)
    ood = {tuple(p) for p in OOD_PAIRS}
    train, val, test, test_ood = [], [], [], []
    for r in rows:
        if r["task"] == "react" and tuple(r["pair"]) in ood:
            test_ood.append(r)
            continue
        x = rng.random()
        (train if x < 0.8 else val if x < 0.9 else test).append(r)
    return {"train": train, "val": val, "test": test, "test_ood": test_ood}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--seed", type=int, default=7)
    ap.add_argument("--out", default=os.path.join(os.path.dirname(__file__), "data"))
    a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)
    parts = split(generate(a.seed), a.seed)
    for k, v in parts.items():
        with open(os.path.join(a.out, f"{k}.jsonl"), "w") as f:
            for r in v:
                f.write(json.dumps(r) + "\n")
    print({k: len(v) for k, v in parts.items()})


if __name__ == "__main__":
    main()
