"""
Honest evaluation of Noodle against simple baselines on held-out data.
  python3 ml/evaluate.py            -> ml/results/eval.json
Trains Noodle with 3 seeds (0, 1, 2) and reports mean and std.
No API models are run here (no keys, no network calls); see docs/EVALS.md.
"""
import json
import math
import os
from collections import Counter, defaultdict

import numpy as np

from brain import make_examples
from lexicon import BOND_LABELS, REACTIONS
from relay import drift, retell
from train import load, train

HERE = os.path.dirname(os.path.abspath(__file__))
SEEDS = [0, 1, 2]


class NGram:
    """Interpolated absolute-discounting n-gram LM (order 1..3) over the same token streams."""

    def __init__(self, Xtr, Ytr, V, order=3, d=0.75):
        self.V, self.order, self.d = V, order, d
        self.c = [defaultdict(Counter) for _ in range(order)]
        for x, y in zip(Xtr, Ytr):
            for n in range(order):
                h = tuple(x[len(x) - n:]) if n else ()
                self.c[n][h][int(y)] += 1

    def prob_vec(self, x):
        p = np.full(self.V, 1.0 / self.V)
        for n in range(self.order):
            h = tuple(x[len(x) - n:]) if n else ()
            cnt = self.c[n].get(h)
            if not cnt:
                continue
            tot = sum(cnt.values())
            lam = self.d * len(cnt) / tot
            q = np.zeros(self.V)
            for k, v in cnt.items():
                q[k] = max(v - self.d, 0) / tot
            p = q + lam * p
        return p / p.sum()


def macro_f1(y, yhat, labels):
    f1s = []
    for l in labels:
        tp = sum(1 for a, b in zip(y, yhat) if a == l and b == l)
        fp = sum(1 for a, b in zip(y, yhat) if a != l and b == l)
        fn = sum(1 for a, b in zip(y, yhat) if a == l and b != l)
        p = tp / (tp + fp) if tp + fp else 0.0
        r = tp / (tp + fn) if tp + fn else 0.0
        f1s.append(2 * p * r / (p + r) if p + r else 0.0)
    return float(np.mean(f1s))


def score(rows, preds, labels):
    y = [r["label"] for r in rows]
    return {"accuracy": round(float(np.mean([a == b for a, b in zip(y, preds)])), 4), "macro_f1": round(macro_f1(y, preds, labels), 4), "n": len(rows)}


def label_ctx(r, stoi, ctx):
    toks = r["tokens"][:-2]  # drop label and <eos>
    ids = [stoi.get(t, 1) for t in toks][-ctx:]
    return [0] * (ctx - len(ids)) + ids


def classify_with(probfn, rows, stoi, ctx, labels):
    lab_ids = [stoi[l] for l in labels]
    preds, nll = [], 0.0
    for r in rows:
        p = probfn(label_ctx(r, stoi, ctx))
        q = np.array([p[i] for i in lab_ids], dtype=np.float64)
        q = q / q.sum()
        preds.append(labels[int(np.argmax(q))])
        nll += -math.log(max(q[labels.index(r["label"])], 1e-12))
    return preds, nll / len(rows)


def count_table(train_rows, task, labels):
    """Lookup baseline: most common label for the exact condition; back off to event, then global."""
    full, by_event, glob = defaultdict(Counter), defaultdict(Counter), Counter()
    for r in train_rows:
        if r["task"] != task:
            continue
        cond = tuple(r["tokens"][1:-3])
        full[cond][r["label"]] += 1
        by_event[cond[-1]][r["label"]] += 1
        glob[r["label"]] += 1

    def predict(r):
        cond = tuple(r["tokens"][1:-3])
        for table in (full.get(cond), by_event.get(cond[-1]), glob):
            if table:
                return table.most_common(1)[0][0]

    return predict, glob.most_common(1)[0][0]


def main():
    data = os.path.join(HERE, "data")
    tr, te, ood = load("train", data), load("test", data), load("test_ood", data)
    results = {"seeds": SEEDS, "lm": {}, "tasks": {}, "drift": {}}
    seed_runs = []
    for s in SEEDS:
        brain, vocab, log = train(seed=s, verbose=False)
        seed_runs.append((brain, vocab, log))
    brain0, vocab, log0 = seed_runs[0]
    stoi = {w: i for i, w in enumerate(vocab)}
    ctx = brain0.ctx
    Xtr, Ytr = make_examples(tr, stoi, ctx)
    Xte, Yte = make_examples(te, stoi, ctx)
    results["sizes"] = {"train_rows": len(tr), "test_rows": len(te), "ood_rows": len(ood), "train_tokens": int(len(Ytr)), "test_tokens": int(len(Yte)), "vocab": len(vocab)}

    # --- language modelling: test perplexity ---
    ngrams = {f"{n}-gram (abs. discounting)": NGram(Xtr, Ytr, len(vocab), order=n) for n in (1, 2, 3)}
    for name, m in ngrams.items():
        nll = float(np.mean([-math.log(m.prob_vec(x)[y]) for x, y in zip(Xte, Yte)]))
        results["lm"][name] = {"test_ppl": round(math.exp(nll), 4)}
    ppls = [math.exp(b.nll(Xte, Yte)) for b, _, _ in seed_runs]
    results["lm"]["Noodle (MLP, from scratch)"] = {"test_ppl": round(float(np.mean(ppls)), 4), "std": round(float(np.std(ppls)), 4), "per_seed": [round(p, 4) for p in ppls]}

    # --- classification tasks: reactions and friendship changes ---
    for task, labels in (("react", REACTIONS), ("bond", BOND_LABELS)):
        for split_name, rows in (("test", [r for r in te if r["task"] == task]), ("test_ood_pairs", [r for r in ood if r["task"] == task])):
            if not rows:
                continue
            out = {}
            predict, majority = count_table(tr, task, labels)
            out["majority class"] = score(rows, [majority] * len(rows), labels)
            out["count table (backoff)"] = score(rows, [predict(r) for r in rows], labels)
            tri = ngrams["3-gram (abs. discounting)"]
            preds, _ = classify_with(tri.prob_vec, rows, stoi, ctx, labels)
            out["3-gram LM"] = score(rows, preds, labels)
            accs, f1s, nlls = [], [], []
            for b, v, _ in seed_runs:
                st = {w: i for i, w in enumerate(v)}
                preds, nll = classify_with(lambda x, b=b: b.probs(np.array([x]))[0], rows, st, ctx, labels)
                sc = score(rows, preds, labels)
                accs.append(sc["accuracy"]); f1s.append(sc["macro_f1"]); nlls.append(nll)
            out["Noodle (MLP, from scratch)"] = {"accuracy": round(float(np.mean(accs)), 4), "accuracy_std": round(float(np.std(accs)), 4),
                                                "macro_f1": round(float(np.mean(f1s)), 4), "label_nll": round(float(np.mean(nlls)), 4), "n": len(rows)}
            bayes = [labels[int(np.argmax(r["probs"]))] for r in rows]
            out["Bayes-optimal (knows true rules)"] = score(rows, bayes, labels)
            out["Bayes-optimal (knows true rules)"]["label_nll"] = round(float(np.mean([-math.log(r["probs"][labels.index(r["label"])]) for r in rows])), 4)
            results["tasks"][f"{task}/{split_name}"] = out

    # --- rumor drift: Noodle retelling a rumor 5 times in a row ---
    rumors = []
    for r in te:
        if r["task"] == "gossip":
            t = r["tokens"]
            rumors.append(" ".join(t[t.index(":") + 1:-1]))
        if len(rumors) >= 40:
            break
    for temp in (0.5, 0.9, 1.3):
        per_hop = [[] for _ in range(5)]
        for i, rumor in enumerate(rumors):
            cur = rumor
            for h in range(5):
                cur = retell(brain0, stoi, vocab, cur, temp=temp, copy_bias=0.8, seed=1000 * i + h + 1)
                per_hop[h].append(drift(rumor, cur))
        results["drift"][f"T={temp}"] = [{"hop": h + 1, "edit": round(float(np.mean([d["edit"] for d in ds])), 4),
                                          "retention": round(float(np.mean([d["retention"] for d in ds])), 4),
                                          "drift": round(float(np.mean([d["drift"] for d in ds])), 4)} for h, ds in enumerate(per_hop)]
    results["drift_n_rumors"] = len(rumors)
    results["train_curves"] = {str(s): {"val_loss": l["val_loss"], "best": l["best_val_loss"], "seconds": l["train_seconds"]} for s, (_, _, l) in zip(SEEDS, seed_runs)}
    with open(os.path.join(HERE, "results", "eval.json"), "w") as f:
        json.dump(results, f, indent=1)
    with open(os.path.join(os.path.dirname(HERE), "public", "brain", "eval.json"), "w") as f:
        json.dump(results, f)
    print(json.dumps({k: results[k] for k in ("lm", "tasks")}, indent=1))
    print(json.dumps(results["drift"]))


if __name__ == "__main__":
    main()
